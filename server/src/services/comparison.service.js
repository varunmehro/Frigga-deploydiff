import { Deployment } from '../models/Deployment.js';
import { Repository } from '../models/Repository.js';
import { AppError } from '../utils/AppError.js';
import { validateObjectId } from '../utils/objectId.js';
import { analyzeDependencyChanges } from './dependency.service.js';
import { calculateRisk, RISK_DISCLAIMER } from './risk.service.js';
import { findRollbackCandidate } from './rollback.service.js';

const MAX_PATCH_BYTES_PER_FILE = 32_768;
const MAX_TOTAL_PATCH_BYTES = 2_000_000;

function sanitizeFilesForStorage(files) {
  let totalPatchBytes = 0;
  let isIncomplete = files.length >= 300;

  const sanitized = files.map((file) => {
    let patch = file.patch ?? null;
    let isPatchTruncated = false;

    if (patch === null && file.changes > 0) {
      isIncomplete = true;
    }

    if (typeof patch === 'string') {
      if (patch.length > MAX_PATCH_BYTES_PER_FILE) {
        patch = patch.slice(0, MAX_PATCH_BYTES_PER_FILE);
        isPatchTruncated = true;
        isIncomplete = true;
      }
      if (totalPatchBytes + patch.length > MAX_TOTAL_PATCH_BYTES) {
        patch = null;
        isPatchTruncated = true;
        isIncomplete = true;
      } else {
        totalPatchBytes += patch.length;
      }
    }

    return {
      filename: file.filename,
      previousFilename: file.previousFilename || null,
      status: file.status,
      additions: file.additions || 0,
      deletions: file.deletions || 0,
      changes: file.changes || 0,
      patch,
      isPatchTruncated,
    };
  });

  return { changedFiles: sanitized, isIncomplete };
}

export async function runDeploymentComparison(
  { repositoryId, baseDeploymentId, targetDeploymentId },
  gh
) {
  validateObjectId(repositoryId, 'repository');
  validateObjectId(baseDeploymentId, 'base deployment');
  validateObjectId(targetDeploymentId, 'target deployment');

  const [repository, baseDeployment, targetDeployment] = await Promise.all([
    Repository.findById(repositoryId).lean(),
    Deployment.findById(baseDeploymentId).lean(),
    Deployment.findById(targetDeploymentId).lean(),
  ]);

  if (!repository) {
    throw new AppError('Repository not found', 404, 'REPOSITORY_NOT_FOUND');
  }
  if (!baseDeployment) {
    throw new AppError('Base deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }
  if (!targetDeployment) {
    throw new AppError('Target deployment not found', 404, 'DEPLOYMENT_NOT_FOUND');
  }

  if (
    String(baseDeployment.repositoryId) !== String(repository._id) ||
    String(targetDeployment.repositoryId) !== String(repository._id)
  ) {
    throw new AppError(
      'Base and target deployments must belong to the selected repository',
      400,
      'CROSS_REPOSITORY_COMPARISON'
    );
  }

  const rollbackCandidate = await findRollbackCandidate(
    targetDeployment,
    repository
  );

  // Handle identical commits cleanly without unnecessary diff work
  if (baseDeployment.commitSha === targetDeployment.commitSha) {
    return {
      repositoryId: repository._id,
      baseDeploymentId: baseDeployment._id,
      targetDeploymentId: targetDeployment._id,
      baseCommitSha: baseDeployment.commitSha,
      targetCommitSha: targetDeployment.commitSha,
      repository,
      baseDeployment,
      targetDeployment,
      summary: {
        totalCommits: 0,
        changedFilesCount: 0,
        totalAdditions: 0,
        totalDeletions: 0,
        addedFiles: 0,
        modifiedFiles: 0,
        deletedFiles: 0,
        renamedFiles: 0,
        compareStatus: 'identical',
        dependencyWarnings: [],
        disclaimer: RISK_DISCLAIMER,
      },
      commits: [],
      changedFiles: [],
      dependencyChanges: [],
      riskScore: 0,
      riskLevel: 'low',
      riskReasons: [],
      rollbackCandidate,
      isIncomplete: false,
    };
  }

  const compareData = await gh.compareCommits(
    repository.owner,
    repository.name,
    baseDeployment.commitSha,
    targetDeployment.commitSha
  );

  const packageJsonChanged = compareData.files.some((f) =>
    /(^|\/)package\.json$/.test(f.filename)
  );

  let dependencyAnalysis = { changes: [], warnings: [] };
  if (packageJsonChanged) {
    const [basePkg, targetPkg] = await Promise.all([
      gh.fetchFileContent(
        repository.owner,
        repository.name,
        'package.json',
        baseDeployment.commitSha
      ),
      gh.fetchFileContent(
        repository.owner,
        repository.name,
        'package.json',
        targetDeployment.commitSha
      ),
    ]);
    dependencyAnalysis = analyzeDependencyChanges(basePkg, targetPkg);
  }

  const { changedFiles, isIncomplete } = sanitizeFilesForStorage(
    compareData.files
  );

  const risk = calculateRisk({
    changedFiles,
    dependencyChanges: dependencyAnalysis.changes,
  });

  const summary = {
    totalCommits: compareData.totalCommits,
    changedFilesCount: changedFiles.length,
    totalAdditions: changedFiles.reduce((acc, f) => acc + f.additions, 0),
    totalDeletions: changedFiles.reduce((acc, f) => acc + f.deletions, 0),
    addedFiles: changedFiles.filter((f) => f.status === 'added').length,
    modifiedFiles: changedFiles.filter((f) => f.status === 'modified').length,
    deletedFiles: changedFiles.filter((f) => f.status === 'removed').length,
    renamedFiles: changedFiles.filter((f) => f.status === 'renamed').length,
    compareStatus: compareData.status || 'ahead',
    dependencyWarnings: dependencyAnalysis.warnings,
    disclaimer: risk.disclaimer,
  };

  return {
    repositoryId: repository._id,
    baseDeploymentId: baseDeployment._id,
    targetDeploymentId: targetDeployment._id,
    baseCommitSha: baseDeployment.commitSha,
    targetCommitSha: targetDeployment.commitSha,
    repository,
    baseDeployment,
    targetDeployment,
    summary,
    commits: compareData.commits,
    changedFiles,
    dependencyChanges: dependencyAnalysis.changes,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    riskReasons: risk.riskReasons,
    rollbackCandidate,
    isIncomplete,
  };
}
