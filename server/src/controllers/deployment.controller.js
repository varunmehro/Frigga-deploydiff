import { Deployment } from '../models/Deployment.js';
import { Repository } from '../models/Repository.js';
import { syncGitHubDeploymentsForRepo } from '../services/deployment.service.js';
import { githubService } from '../services/github.service.js';
import { AppError } from '../utils/AppError.js';
import { validateObjectId } from '../utils/objectId.js';
import {
  createDeploymentSchema,
  updateDeploymentSchema,
} from '../validators/deployment.validator.js';

export function createDeploymentController(gh = githubService) {
  return {
    async list(req, res, next) {
      try {
        const filter = {};
        if (req.query.repositoryId) {
          validateObjectId(req.query.repositoryId, 'repository');
          filter.repositoryId = req.query.repositoryId;
        }
        if (req.query.environment) {
          filter.environment = req.query.environment;
        }
        if (req.query.status) {
          filter.status = req.query.status;
        }
        if (req.query.source) {
          filter.source = req.query.source;
        }
        if (typeof req.query.search === 'string' && req.query.search.trim()) {
          const escaped = req.query.search
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escaped, 'i');
          filter.$or = [{ version: regex }, { commitSha: regex }, { ref: regex }];
        }

        const deployments = await Deployment.find(filter)
          .populate('repositoryId', 'fullName owner name githubUrl')
          .sort({ deployedAt: -1, createdAt: -1 })
          .lean();

        res.status(200).json({
          success: true,
          data: deployments,
        });
      } catch (error) {
        next(error);
      }
    },

    async create(req, res, next) {
      try {
        const parsed = createDeploymentSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(
            parsed.error.issues[0]?.message || 'Invalid deployment payload',
            400,
            'VALIDATION_ERROR',
            parsed.error.flatten().fieldErrors
          );
        }

        validateObjectId(parsed.data.repositoryId, 'repository');
        const repository = await Repository.findById(parsed.data.repositoryId).lean();
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        // Verify the commit belongs to the associated repository
        const commit = await gh.fetchCommit(
          repository.owner,
          repository.name,
          parsed.data.commitSha
        );

        const deployment = await Deployment.create({
          repositoryId: repository._id,
          version: parsed.data.version,
          commitSha: commit.sha,
          ref: parsed.data.ref,
          environment: parsed.data.environment,
          status: parsed.data.status,
          source: 'manual',
          notes: parsed.data.notes,
          deployedAt: parsed.data.deployedAt || new Date(),
        });

        const populated = await Deployment.findById(deployment._id)
          .populate('repositoryId', 'fullName owner name githubUrl')
          .lean();

        res.status(201).json({
          success: true,
          data: populated,
        });
      } catch (error) {
        next(error);
      }
    },

    async getById(req, res, next) {
      try {
        validateObjectId(req.params.id, 'deployment');
        const deployment = await Deployment.findById(req.params.id)
          .populate('repositoryId', 'fullName owner name githubUrl')
          .lean();

        if (!deployment) {
          throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
        }

        res.status(200).json({
          success: true,
          data: deployment,
        });
      } catch (error) {
        next(error);
      }
    },

    async update(req, res, next) {
      try {
        validateObjectId(req.params.id, 'deployment');
        const parsed = updateDeploymentSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(
            parsed.error.issues[0]?.message || 'Invalid update payload',
            400,
            'VALIDATION_ERROR',
            parsed.error.flatten().fieldErrors
          );
        }

        const deployment = await Deployment.findById(req.params.id);
        if (!deployment) {
          throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
        }

        if (deployment.source !== 'manual') {
          throw new AppError(
            'Only manually recorded deployments can be edited',
            400,
            'CANNOT_MODIFY_GITHUB_DEPLOYMENT'
          );
        }

        if (
          parsed.data.commitSha &&
          parsed.data.commitSha !== deployment.commitSha
        ) {
          const repository = await Repository.findById(deployment.repositoryId).lean();
          if (!repository) {
            throw new AppError('Associated repository not found', 404, 'REPOSITORY_NOT_FOUND');
          }
          const commit = await gh.fetchCommit(
            repository.owner,
            repository.name,
            parsed.data.commitSha
          );
          deployment.commitSha = commit.sha;
        }

        if (parsed.data.version !== undefined) deployment.version = parsed.data.version;
        if (parsed.data.ref !== undefined) deployment.ref = parsed.data.ref;
        if (parsed.data.environment !== undefined) deployment.environment = parsed.data.environment;
        if (parsed.data.status !== undefined) deployment.status = parsed.data.status;
        if (parsed.data.notes !== undefined) deployment.notes = parsed.data.notes;
        if (parsed.data.deployedAt !== undefined) deployment.deployedAt = parsed.data.deployedAt;

        await deployment.save();

        const populated = await Deployment.findById(deployment._id)
          .populate('repositoryId', 'fullName owner name githubUrl')
          .lean();

        res.status(200).json({
          success: true,
          data: populated,
        });
      } catch (error) {
        next(error);
      }
    },

    async remove(req, res, next) {
      try {
        validateObjectId(req.params.id, 'deployment');
        const deployment = await Deployment.findById(req.params.id);
        if (!deployment) {
          throw new AppError('Deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
        }

        if (deployment.source !== 'manual') {
          throw new AppError(
            'Only manually recorded deployments can be deleted',
            400,
            'CANNOT_MODIFY_GITHUB_DEPLOYMENT'
          );
        }

        await deployment.deleteOne();

        res.status(200).json({
          success: true,
          data: {
            deletedDeploymentId: String(deployment._id),
          },
        });
      } catch (error) {
        next(error);
      }
    },

    async syncForRepository(req, res, next) {
      try {
        validateObjectId(req.params.id, 'repository');
        const repository = await Repository.findById(req.params.id).lean();
        if (!repository) {
          throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
        }

        const result = await syncGitHubDeploymentsForRepo(repository, gh);

        res.status(200).json({
          success: true,
          data: result,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
