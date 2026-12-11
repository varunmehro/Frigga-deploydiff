import mongoose from 'mongoose';
import { Repository } from '../models/Repository.js';
import { githubService } from '../services/github.service.js';
import { AppError } from '../utils/AppError.js';
import { parseGitHubUrl } from '../utils/githubUrl.js';
import { validateObjectId } from '../utils/objectId.js';
import { createRepositorySchema } from '../validators/repository.validator.js';

async function attachDeploymentStats(repositories) {
  const DeploymentModel = mongoose.models.Deployment;
  if (!DeploymentModel || repositories.length === 0) {
    return repositories.map((repo) => ({
      ...repo,
      deploymentCount: 0,
      latestDeploymentStatus: null,
    }));
  }

  const repoIds = repositories.map((r) => r._id);
  const stats = await DeploymentModel.aggregate([
    { $match: { repositoryId: { $in: repoIds } } },
    { $sort: { deployedAt: -1, createdAt: -1 } },
    {
      $group: {
        _id: '$repositoryId',
        deploymentCount: { $sum: 1 },
        latestDeploymentStatus: { $first: '$status' },
      },
    },
  ]);

  const statsMap = new Map(stats.map((s) => [String(s._id), s]));

  return repositories.map((repo) => {
    const stat = statsMap.get(String(repo._id));
    return {
      ...repo,
      deploymentCount: stat?.deploymentCount || 0,
      latestDeploymentStatus: stat?.latestDeploymentStatus || null,
    };
  });
}

export function createRepositoryController(gh = githubService) {
  return {
    async create(req, res, next) {
      try {
        const parsedBody = createRepositorySchema.safeParse(req.body);
        if (!parsedBody.success) {
          throw new AppError(
            parsedBody.error.issues[0]?.message || 'Invalid request payload',
            400,
            'VALIDATION_ERROR',
            parsedBody.error.flatten().fieldErrors
          );
        }

        const { owner, name, fullName } = parseGitHubUrl(parsedBody.data.url);

        const existing = await Repository.findOne({ fullName }).lean();
        if (existing) {
          throw new AppError(
            `Repository ${owner}/${name} is already imported`,
            409,
            'DUPLICATE_REPOSITORY'
          );
        }

        const metadata = await gh.fetchRepository(owner, name);

        const existingById = await Repository.findOne({
          $or: [{ githubId: metadata.githubId }, { fullName: metadata.fullName }],
        }).lean();
        if (existingById) {
          throw new AppError(
            `Repository ${metadata.fullName} is already imported`,
            409,
            'DUPLICATE_REPOSITORY'
          );
        }

        const repository = await Repository.create({
          ...metadata,
          lastSyncedAt: new Date(),
        });

        res.status(201).json({
          success: true,
          data: {
            ...repository.toObject(),
            deploymentCount: 0,
            latestDeploymentStatus: null,
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async list(_req, res, next) {
      try {
        const repositories = await Repository.find()
          .sort({ updatedAt: -1 })
          .lean();
        const enriched = await attachDeploymentStats(repositories);

        res.status(200).json({
          success: true,
          data: enriched,
        });
      } catch (error) {
        next(error);
      }
    },

    async getById(req, res, next) {
      try {
        validateObjectId(req.params.id, 'repository');
        const repository = await Repository.findById(req.params.id).lean();
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        const [enriched] = await attachDeploymentStats([repository]);
        res.status(200).json({
          success: true,
          data: enriched,
        });
      } catch (error) {
        next(error);
      }
    },

    async sync(req, res, next) {
      try {
        validateObjectId(req.params.id, 'repository');
        const repository = await Repository.findById(req.params.id);
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        const metadata = await gh.fetchRepository(
          repository.owner,
          repository.name
        );

        repository.owner = metadata.owner;
        repository.name = metadata.name;
        repository.fullName = metadata.fullName;
        repository.githubUrl = metadata.githubUrl;
        repository.description = metadata.description;
        repository.language = metadata.language;
        repository.defaultBranch = metadata.defaultBranch;
        repository.lastSyncedAt = new Date();
        await repository.save();

        const [enriched] = await attachDeploymentStats([repository.toObject()]);
        res.status(200).json({
          success: true,
          data: enriched,
        });
      } catch (error) {
        next(error);
      }
    },

    async remove(req, res, next) {
      try {
        validateObjectId(req.params.id, 'repository');
        const repository = await Repository.findById(req.params.id);
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        const DeploymentModel = mongoose.models.Deployment;
        const ComparisonModel = mongoose.models.Comparison;

        const [deletedDeployments, deletedComparisons] = await Promise.all([
          DeploymentModel
            ? DeploymentModel.deleteMany({ repositoryId: repository._id })
            : Promise.resolve({ deletedCount: 0 }),
          ComparisonModel
            ? ComparisonModel.deleteMany({ repositoryId: repository._id })
            : Promise.resolve({ deletedCount: 0 }),
        ]);

        await repository.deleteOne();

        res.status(200).json({
          success: true,
          data: {
            deletedRepositoryId: String(repository._id),
            deletedDeploymentsCount: deletedDeployments.deletedCount || 0,
            deletedComparisonsCount: deletedComparisons.deletedCount || 0,
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async listCommits(req, res, next) {
      try {
        validateObjectId(req.params.id, 'repository');
        const repository = await Repository.findById(req.params.id).lean();
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        const sha = typeof req.query.sha === 'string' ? req.query.sha.trim() : undefined;
        const perPage = Math.min(
          100,
          Math.max(1, Number.parseInt(req.query.perPage, 10) || 30)
        );

        const commits = await gh.fetchCommits(repository.owner, repository.name, {
          sha,
          perPage,
        });

        res.status(200).json({
          success: true,
          data: commits,
        });
      } catch (error) {
        next(error);
      }
    },

    async listBranches(req, res, next) {
      try {
        validateObjectId(req.params.id, 'repository');
        const repository = await Repository.findById(req.params.id).lean();
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        const branches = await gh.fetchBranches(repository.owner, repository.name);

        res.status(200).json({
          success: true,
          data: branches,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
