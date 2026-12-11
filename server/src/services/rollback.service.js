import { Deployment } from '../models/Deployment.js';

export function selectRollbackCandidateFromList(targetDeployment, deployments) {
  if (!targetDeployment || targetDeployment.status !== 'failed') {
    return null;
  }

  const targetTime = new Date(
    targetDeployment.deployedAt || targetDeployment.createdAt
  ).getTime();

  const candidates = deployments
    .filter((dep) => {
      if (String(dep._id) === String(targetDeployment._id)) return false;
      if (String(dep.repositoryId) !== String(targetDeployment.repositoryId)) {
        return false;
      }
      if (dep.environment !== targetDeployment.environment) return false;
      if (dep.status !== 'successful') return false;
      const depTime = new Date(dep.deployedAt || dep.createdAt).getTime();
      return depTime <= targetTime;
    })
    .sort((a, b) => {
      const timeB = new Date(b.deployedAt || b.createdAt).getTime();
      const timeA = new Date(a.deployedAt || a.createdAt).getTime();
      return timeB - timeA;
    });

  if (candidates.length === 0) {
    return null;
  }

  const best = candidates[0];
  return {
    deploymentId: best._id,
    version: best.version,
    commitSha: best.commitSha,
    ref: best.ref,
    environment: best.environment,
    deployedAt: best.deployedAt,
    reason: `Most recent earlier successful deployment in ${best.environment} prior to failed deployment ${targetDeployment.version}.`,
    label: 'Potential rollback candidate — requires developer verification',
  };
}

export async function findRollbackCandidate(targetDeployment, repository) {
  if (!targetDeployment || targetDeployment.status !== 'failed') {
    return null;
  }

  const earlierSuccessful = await Deployment.findOne({
    repositoryId: targetDeployment.repositoryId,
    environment: targetDeployment.environment,
    status: 'successful',
    _id: { $ne: targetDeployment._id },
    deployedAt: { $lte: targetDeployment.deployedAt },
  })
    .sort({ deployedAt: -1, createdAt: -1 })
    .lean();

  if (!earlierSuccessful) {
    return null;
  }

  return {
    deploymentId: earlierSuccessful._id,
    version: earlierSuccessful.version,
    commitSha: earlierSuccessful.commitSha,
    ref: earlierSuccessful.ref,
    environment: earlierSuccessful.environment,
    deployedAt: earlierSuccessful.deployedAt,
    githubCommitUrl: repository?.githubUrl
      ? `${repository.githubUrl}/commit/${earlierSuccessful.commitSha}`
      : null,
    reason: `Most recent earlier successful deployment in ${earlierSuccessful.environment} prior to failed deployment ${targetDeployment.version}.`,
    label: 'Potential rollback candidate — requires developer verification',
  };
}
