import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Comparison } from '../models/Comparison.js';
import { Deployment } from '../models/Deployment.js';
import { Repository } from '../models/Repository.js';
import { analyzeDependencyChanges } from '../services/dependency.service.js';
import { calculateRisk } from '../services/risk.service.js';
import { selectRollbackCandidateFromList } from '../services/rollback.service.js';

async function seed() {
  const db = await connectDatabase(env.MONGODB_URI);
  if (!db.connected) {
    console.error(`[seed] Could not connect to MongoDB: ${db.error}`);
    process.exit(1);
  }

  console.log('[seed] Seeding sample DeployDiff data (clearly labelled as sample)...');

  const existing = await Repository.findOne({ fullName: 'sample-org/deploydiff-demo' });
  if (existing) {
    console.log('[seed] Sample repository already exists. Skipping duplicate seed.');
    await disconnectDatabase();
    return;
  }

  const repo = await Repository.create({
    owner: 'sample-org',
    name: 'deploydiff-demo',
    fullName: 'sample-org/deploydiff-demo',
    githubUrl: 'https://github.com/sample-org/deploydiff-demo',
    description: '[SAMPLE DATA] Demo service for evaluating DeployDiff workflows',
    language: 'JavaScript',
    defaultBranch: 'main',
    githubId: 999999001,
    lastSyncedAt: new Date(),
  });

  const now = Date.now();
  const dep1 = await Deployment.create({
    repositoryId: repo._id,
    version: 'v1.0.0-sample',
    commitSha: '1111111111111111111111111111111111111111',
    ref: 'main',
    environment: 'production',
    status: 'successful',
    source: 'manual',
    notes: '[SAMPLE DATA] Initial production baseline release',
    deployedAt: new Date(now - 3 * 24 * 60 * 60 * 1000),
  });

  const dep2 = await Deployment.create({
    repositoryId: repo._id,
    version: 'v1.1.0-sample',
    commitSha: '2222222222222222222222222222222222222222',
    ref: 'main',
    environment: 'production',
    status: 'successful',
    source: 'manual',
    notes: '[SAMPLE DATA] Added health metrics and rate limiting',
    deployedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
  });

  const dep3 = await Deployment.create({
    repositoryId: repo._id,
    version: 'v1.2.0-sample',
    commitSha: '3333333333333333333333333333333333333333',
    ref: 'main',
    environment: 'production',
    status: 'failed',
    source: 'manual',
    notes: '[SAMPLE DATA] Failed rollout after Express 5 upgrade and auth middleware refactor',
    deployedAt: new Date(now - 1 * 24 * 60 * 60 * 1000),
  });

  const basePkg = JSON.stringify({
    dependencies: { express: '^4.18.2', zod: '^3.22.0' },
  });
  const targetPkg = JSON.stringify({
    dependencies: { express: '^5.0.0', zod: '^3.24.0' },
  });
  const { changes: dependencyChanges, warnings } = analyzeDependencyChanges(
    basePkg,
    targetPkg
  );

  const changedFiles = [
    {
      filename: 'package.json',
      previousFilename: null,
      status: 'modified',
      additions: 2,
      deletions: 2,
      changes: 4,
      patch:
        '@@ -2,4 +2,4 @@\n   "dependencies": {\n-    "express": "^4.18.2",\n-    "zod": "^3.22.0"\n+    "express": "^5.0.0",\n+    "zod": "^3.24.0"\n   }',
      isPatchTruncated: false,
    },
    {
      filename: 'config/production.json',
      previousFilename: null,
      status: 'modified',
      additions: 1,
      deletions: 1,
      changes: 2,
      patch: '@@ -1,3 +1,3 @@\n {\n-  "sessionTtlSeconds": 3600\n+  "sessionTtlSeconds": 900\n }',
      isPatchTruncated: false,
    },
    {
      filename: 'src/auth/jwtMiddleware.js',
      previousFilename: null,
      status: 'modified',
      additions: 4,
      deletions: 2,
      changes: 6,
      patch:
        '@@ -10,4 +10,6 @@ export function verifyToken(req, res, next) {\n-  const token = req.headers.authorization;\n+  const header = req.headers.authorization || "";\n+  const token = header.startsWith("Bearer ") ? header.slice(7) : null;\n   if (!token) return res.status(401).json({ error: "Unauthorized" });\n   next();\n }',
      isPatchTruncated: false,
    },
  ];

  const risk = calculateRisk({ changedFiles, dependencyChanges });
  const rollbackCandidate = selectRollbackCandidateFromList(dep3, [dep1, dep2, dep3]);

  await Comparison.create({
    repositoryId: repo._id,
    baseDeploymentId: dep2._id,
    targetDeploymentId: dep3._id,
    baseCommitSha: dep2.commitSha,
    targetCommitSha: dep3.commitSha,
    summary: {
      totalCommits: 3,
      changedFilesCount: changedFiles.length,
      totalAdditions: 7,
      totalDeletions: 5,
      addedFiles: 0,
      modifiedFiles: 3,
      deletedFiles: 0,
      renamedFiles: 0,
      compareStatus: 'ahead',
      dependencyWarnings: warnings,
      disclaimer: risk.disclaimer,
    },
    commits: [
      {
        sha: dep3.commitSha,
        message: '[SAMPLE] Upgrade express to v5 and tighten bearer token parsing',
        authorName: 'Sample Engineer',
        date: new Date(now - 25 * 60 * 60 * 1000).toISOString(),
        url: 'https://github.com/sample-org/deploydiff-demo',
      },
    ],
    changedFiles,
    dependencyChanges,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    riskReasons: risk.riskReasons,
    rollbackCandidate: rollbackCandidate
      ? {
          ...rollbackCandidate,
          githubCommitUrl: `${repo.githubUrl}/commit/${rollbackCandidate.commitSha}`,
        }
      : null,
    isIncomplete: false,
  });

  console.log('[seed] Sample repository, 3 deployments, and 1 comparison report created.');
  await disconnectDatabase();
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
