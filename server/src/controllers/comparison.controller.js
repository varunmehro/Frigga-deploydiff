import { Comparison } from '../models/Comparison.js';
import { runDeploymentComparison } from '../services/comparison.service.js';
import { githubService } from '../services/github.service.js';
import { AppError } from '../utils/AppError.js';
import { validateObjectId } from '../utils/objectId.js';
import { analyzeComparisonSchema } from '../validators/comparison.validator.js';

export function createComparisonController(gh = githubService) {
  return {
    async analyze(req, res, next) {
      try {
        const parsed = analyzeComparisonSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(
            parsed.error.issues[0]?.message || 'Invalid comparison request',
            400,
            'VALIDATION_ERROR',
            parsed.error.flatten().fieldErrors
          );
        }

        const analysis = await runDeploymentComparison(parsed.data, gh);
        res.status(200).json({
          success: true,
          data: analysis,
        });
      } catch (error) {
        next(error);
      }
    },

    async create(req, res, next) {
      try {
        const parsed = analyzeComparisonSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(
            parsed.error.issues[0]?.message || 'Invalid comparison request',
            400,
            'VALIDATION_ERROR',
            parsed.error.flatten().fieldErrors
          );
        }

        const analysis = await runDeploymentComparison(parsed.data, gh);
        const saved = await Comparison.create({
          repositoryId: analysis.repositoryId,
          baseDeploymentId: analysis.baseDeploymentId,
          targetDeploymentId: analysis.targetDeploymentId,
          baseCommitSha: analysis.baseCommitSha,
          targetCommitSha: analysis.targetCommitSha,
          summary: analysis.summary,
          commits: analysis.commits,
          changedFiles: analysis.changedFiles,
          dependencyChanges: analysis.dependencyChanges,
          riskScore: analysis.riskScore,
          riskLevel: analysis.riskLevel,
          riskReasons: analysis.riskReasons,
          rollbackCandidate: analysis.rollbackCandidate,
          isIncomplete: analysis.isIncomplete,
        });

        const populated = await Comparison.findById(saved._id)
          .populate('repositoryId', 'fullName owner name githubUrl')
          .populate('baseDeploymentId', 'version commitSha environment status deployedAt')
          .populate('targetDeploymentId', 'version commitSha environment status deployedAt')
          .lean();

        res.status(201).json({
          success: true,
          data: populated,
        });
      } catch (error) {
        next(error);
      }
    },

    async list(req, res, next) {
      try {
        const filter = {};
        if (req.query.repositoryId) {
          validateObjectId(req.query.repositoryId, 'repository');
          filter.repositoryId = req.query.repositoryId;
        }
        if (req.query.riskLevel) {
          filter.riskLevel = req.query.riskLevel;
        }
        if (typeof req.query.search === 'string' && req.query.search.trim()) {
          const escaped = req.query.search
            .trim()
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escaped, 'i');
          filter.$or = [{ baseCommitSha: regex }, { targetCommitSha: regex }];
        }

        const reports = await Comparison.find(filter)
          .select('-changedFiles.patch')
          .populate('repositoryId', 'fullName owner name githubUrl')
          .populate('baseDeploymentId', 'version commitSha environment status deployedAt')
          .populate('targetDeploymentId', 'version commitSha environment status deployedAt')
          .sort({ createdAt: -1 })
          .lean();

        res.status(200).json({
          success: true,
          data: reports,
        });
      } catch (error) {
        next(error);
      }
    },

    async getById(req, res, next) {
      try {
        validateObjectId(req.params.id, 'comparison');
        const report = await Comparison.findById(req.params.id)
          .populate('repositoryId', 'fullName owner name githubUrl')
          .populate('baseDeploymentId', 'version commitSha environment status deployedAt')
          .populate('targetDeploymentId', 'version commitSha environment status deployedAt')
          .lean();

        if (!report) {
          throw new AppError('Comparison report not found', 404, 'COMPARISON_NOT_FOUND');
        }

        res.status(200).json({
          success: true,
          data: report,
        });
      } catch (error) {
        next(error);
      }
    },

    async remove(req, res, next) {
      try {
        validateObjectId(req.params.id, 'comparison');
        const deleted = await Comparison.findByIdAndDelete(req.params.id);
        if (!deleted) {
          throw new AppError('Comparison report not found', 404, 'COMPARISON_NOT_FOUND');
        }

        res.status(200).json({
          success: true,
          data: {
            deletedComparisonId: String(deleted._id),
          },
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
