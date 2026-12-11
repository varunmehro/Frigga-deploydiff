import { Comparison } from '../models/Comparison.js';
import { Deployment } from '../models/Deployment.js';
import { Repository } from '../models/Repository.js';

export async function getDashboardStats(_req, res, next) {
  try {
    const [totalRepositories, deploymentCounts, frequencyRaw] = await Promise.all([
      Repository.countDocuments(),
      Deployment.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      Deployment.aggregate([
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$deployedAt' },
            },
            total: { $sum: 1 },
            successful: {
              $sum: { $cond: [{ $eq: ['$status', 'successful'] }, 1, 0] },
            },
            failed: {
              $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 30 },
      ]),
    ]);

    const statusMap = {
      successful: 0,
      failed: 0,
      pending: 0,
      cancelled: 0,
    };

    for (const item of deploymentCounts) {
      if (item._id in statusMap) {
        statusMap[item._id] = item.count;
      }
    }

    const totalDeployments =
      statusMap.successful +
      statusMap.failed +
      statusMap.pending +
      statusMap.cancelled;

    const successRate =
      totalDeployments > 0
        ? Math.round((statusMap.successful / totalDeployments) * 1000) / 10
        : 0;

    res.status(200).json({
      success: true,
      data: {
        totalRepositories,
        totalDeployments,
        successfulDeployments: statusMap.successful,
        failedDeployments: statusMap.failed,
        pendingDeployments: statusMap.pending,
        cancelledDeployments: statusMap.cancelled,
        successRate,
        deploymentFrequency: frequencyRaw.map((d) => ({
          date: d._id,
          total: d.total,
          successful: d.successful,
          failed: d.failed,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getDashboardActivity(_req, res, next) {
  try {
    const [recentDeployments, highRiskComparisons] = await Promise.all([
      Deployment.find()
        .populate('repositoryId', 'fullName owner name')
        .sort({ deployedAt: -1, createdAt: -1 })
        .limit(8)
        .lean(),
      Comparison.find({ riskLevel: { $in: ['medium', 'high'] } })
        .select('-changedFiles.patch')
        .populate('repositoryId', 'fullName owner name')
        .populate('baseDeploymentId', 'version environment')
        .populate('targetDeploymentId', 'version environment status')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: {
        recentDeployments,
        highRiskComparisons,
      },
    });
  } catch (error) {
    next(error);
  }
}
