import { Deployment, DEPLOYMENT_ENVIRONMENTS } from '../models/Deployment.js';

export function mapGitHubDeploymentState(state) {
  const normalized = String(state || '').toLowerCase();
  if (normalized === 'success') return 'successful';
  if (normalized === 'failure' || normalized === 'error') return 'failed';
  if (normalized === 'inactive' || normalized === 'cancelled' || normalized === 'canceled') {
    return 'cancelled';
  }
  return 'pending';
}

export function normalizeGitHubEnvironment(envName) {
  const normalized = String(envName || '').toLowerCase();
  if (DEPLOYMENT_ENVIRONMENTS.includes(normalized)) {
    return normalized;
  }
  if (normalized.includes('prod')) return 'production';
  if (normalized.includes('stag') || normalized.includes('qa') || normalized.includes('preprod')) {
    return 'staging';
  }
  return 'development';
}

export async function syncGitHubDeploymentsForRepo(repository, gh) {
  const remoteDeployments = await gh.fetchDeployments(
    repository.owner,
    repository.name
  );

  let importedCount = 0;
  let updatedCount = 0;

  for (const item of remoteDeployments) {
    const mappedStatus = mapGitHubDeploymentState(item.state);
    const mappedEnv = normalizeGitHubEnvironment(item.environment);
    const existing = await Deployment.findOne({
      repositoryId: repository._id,
      githubDeploymentId: item.githubDeploymentId,
    });

    if (existing) {
      let changed = false;
      if (existing.status !== mappedStatus) {
        existing.status = mappedStatus;
        changed = true;
      }
      if (changed) {
        await existing.save();
        updatedCount += 1;
      }
      continue;
    }

    await Deployment.create({
      repositoryId: repository._id,
      version: `gh-${item.githubDeploymentId}`,
      commitSha: item.commitSha,
      ref: item.ref,
      environment: mappedEnv,
      status: mappedStatus,
      source: 'github',
      githubDeploymentId: item.githubDeploymentId,
      notes: item.description || `Synced from GitHub Deployments API (${item.environment})`,
      deployedAt: item.createdAt ? new Date(item.createdAt) : new Date(),
    });
    importedCount += 1;
  }

  return {
    totalFetched: remoteDeployments.length,
    importedCount,
    updatedCount,
  };
}
