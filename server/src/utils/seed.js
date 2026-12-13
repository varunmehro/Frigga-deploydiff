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

  console.log('[seed] Refreshing [SAMPLE DATA] single-repository demo...');

  // Clean up only previous sample-org records so user-imported repos stay intact
  const existingSampleRepos = await Repository.find({ owner: 'sample-org' }).lean();
  if (existingSampleRepos.length > 0) {
    const sampleIds = existingSampleRepos.map((r) => r._id);
    await Promise.all([
      Deployment.deleteMany({ repositoryId: { $in: sampleIds } }),
      Comparison.deleteMany({ repositoryId: { $in: sampleIds } }),
      Repository.deleteMany({ _id: { $in: sampleIds } }),
    ]);
  }

  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  // 1. Single rich sample repository
  const repo = await Repository.create({
    owner: 'sample-org',
    name: 'deploydiff-demo',
    fullName: 'sample-org/deploydiff-demo',
    githubUrl: 'https://github.com/sample-org/deploydiff-demo',
    description:
      '[SAMPLE DATA] Full-stack checkout & auth platform demo with multi-release history',
    language: 'JavaScript',
    defaultBranch: 'main',
    githubId: 999999001,
    lastSyncedAt: new Date(now - 10 * 60 * 1000),
  });

  // 2. Multiple production, staging, and development deployments
  const deployments = await Deployment.create([
    {
      repositoryId: repo._id,
      version: 'v2.2.0-sample',
      commitSha: '1010101010101010101010101010101010101010',
      ref: 'main',
      environment: 'production',
      status: 'successful',
      source: 'manual',
      notes: '[SAMPLE DATA] Baseline production release (auth + billing API)',
      deployedAt: new Date(now - 6 * day),
    },
    {
      repositoryId: repo._id,
      version: 'v2.3.0-sample',
      commitSha: '2020202020202020202020202020202020202020',
      ref: 'main',
      environment: 'production',
      status: 'failed',
      source: 'manual',
      notes: '[SAMPLE DATA] Redis connection pool exhaustion during JWT refresh',
      deployedAt: new Date(now - 4 * day),
    },
    {
      repositoryId: repo._id,
      version: 'v2.3.1-sample',
      commitSha: '3030303030303030303030303030303030303030',
      ref: 'hotfix/redis-pool',
      environment: 'production',
      status: 'successful',
      source: 'manual',
      notes: '[SAMPLE DATA] Hotfix: pooled Redis client + updated runbook',
      deployedAt: new Date(now - 3 * day),
    },
    {
      repositoryId: repo._id,
      version: 'v2.4.0-sample',
      commitSha: '4040404040404040404040404040404040404040',
      ref: 'main',
      environment: 'production',
      status: 'successful',
      source: 'manual',
      notes: '[SAMPLE DATA] Added idempotency key validation and retry metrics',
      deployedAt: new Date(now - 2 * day),
    },
    {
      repositoryId: repo._id,
      version: 'v2.4.1-rc1-sample',
      commitSha: '4545454545454545454545454545454545454545',
      ref: 'release/2.4.1',
      environment: 'staging',
      status: 'successful',
      source: 'manual',
      notes: '[SAMPLE DATA] Staging soak test passed',
      deployedAt: new Date(now - 1 * day),
    },
    {
      repositoryId: repo._id,
      version: 'v2.4.1-sample',
      commitSha: '5050505050505050505050505050505050505050',
      ref: 'main',
      environment: 'production',
      status: 'failed',
      source: 'manual',
      notes: '[SAMPLE DATA] 502 spike after Express v5 upgrade, SQL migration, and Stripe timeout config',
      deployedAt: new Date(now - 4 * hour),
    },
    {
      repositoryId: repo._id,
      version: 'v2.5.0-dev-sample',
      commitSha: '6060606060606060606060606060606060606060',
      ref: 'feat/circuit-breaker',
      environment: 'development',
      status: 'pending',
      source: 'manual',
      notes: '[SAMPLE DATA] Testing Stripe timeout circuit breaker in dev',
      deployedAt: new Date(now - 1 * hour),
    },
  ]);

  // Report 1 (Medium Risk): v2.2.0 -> v2.3.0 (failed prod)
  const medFiles = [
    {
      filename: 'src/routes/tokenRoutes.js',
      previousFilename: null,
      status: 'modified',
      additions: 5,
      deletions: 2,
      changes: 7,
      patch:
        '@@ -18,4 +18,7 @@ router.post("/refresh", async (req, res) => {\n-  const session = await redis.get(req.body.token);\n+  const client = await redisPool.acquire();\n+  const session = await client.get(req.body.token);\n   return res.json({ session });\n });',
      isPatchTruncated: false,
    },
    {
      filename: '.github/workflows/deploy.yml',
      previousFilename: null,
      status: 'modified',
      additions: 2,
      deletions: 1,
      changes: 3,
      patch:
        '@@ -22,2 +22,3 @@\n     steps:\n       - run: npm ci\n+      - run: npm run db:verify',
      isPatchTruncated: false,
    },
  ];
  const medRisk = calculateRisk({ changedFiles: medFiles, dependencyChanges: [] });
  const medRollback = selectRollbackCandidateFromList(deployments[1], deployments);

  // Report 2 (Low Risk): v2.3.1 -> v2.4.0 (docs/metrics release)
  const lowFiles = [
    {
      filename: 'README.md',
      previousFilename: null,
      status: 'modified',
      additions: 3,
      deletions: 1,
      changes: 4,
      patch:
        '@@ -1,3 +1,5 @@\n # DeployDiff Demo Service\n-Handles checkout and auth.\n+Handles checkout, auth, and idempotency metrics.\n+See docs/runbook.md for rollback procedures.',
      isPatchTruncated: false,
    },
  ];
  const lowRisk = calculateRisk({ changedFiles: lowFiles, dependencyChanges: [] });

  // Report 3 (High Risk): v2.4.0 -> v2.4.1 (failed prod)
  const basePkg = JSON.stringify({
    dependencies: { express: '^4.18.2', stripe: '^14.10.0', zod: '^3.22.0' },
  });
  const targetPkg = JSON.stringify({
    dependencies: { express: '^5.0.0', stripe: '^15.0.0', zod: '^3.24.0' },
  });
  const depAnalysis = analyzeDependencyChanges(basePkg, targetPkg);
  const highFiles = [
    {
      filename: 'migrations/20261210_add_payment_intent_idx.sql',
      previousFilename: null,
      status: 'added',
      additions: 4,
      deletions: 0,
      changes: 4,
      patch:
        '@@ -0,0 +1,4 @@\n+CREATE INDEX CONCURRENTLY idx_payment_intents_order_id\n+  ON payment_intents (order_id);\n+ALTER TABLE payment_intents\n+  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;',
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
    {
      filename: 'config/production.json',
      previousFilename: null,
      status: 'modified',
      additions: 2,
      deletions: 2,
      changes: 4,
      patch:
        '@@ -1,4 +1,4 @@\n {\n-  "stripeTimeoutMs": 10000,\n-  "sessionTtlSeconds": 3600\n+  "stripeTimeoutMs": 1500,\n+  "sessionTtlSeconds": 900\n }',
      isPatchTruncated: false,
    },
    {
      filename: 'Dockerfile',
      previousFilename: null,
      status: 'modified',
      additions: 1,
      deletions: 1,
      changes: 2,
      patch: '@@ -1,2 +1,2 @@\n-FROM node:20-alpine\n+FROM node:22-alpine',
      isPatchTruncated: false,
    },
    {
      filename: 'package.json',
      previousFilename: null,
      status: 'modified',
      additions: 3,
      deletions: 3,
      changes: 6,
      patch:
        '@@ -2,5 +2,5 @@\n   "dependencies": {\n-    "express": "^4.18.2",\n-    "stripe": "^14.10.0",\n-    "zod": "^3.22.0"\n+    "express": "^5.0.0",\n+    "stripe": "^15.0.0",\n+    "zod": "^3.24.0"\n   }',
      isPatchTruncated: false,
    },
  ];
  const highRisk = calculateRisk({
    changedFiles: highFiles,
    dependencyChanges: depAnalysis.changes,
  });
  const highRollback = selectRollbackCandidateFromList(deployments[5], deployments);

  await Comparison.create([
    {
      repositoryId: repo._id,
      baseDeploymentId: deployments[0]._id,
      targetDeploymentId: deployments[1]._id,
      baseCommitSha: deployments[0].commitSha,
      targetCommitSha: deployments[1].commitSha,
      summary: {
        totalCommits: 2,
        changedFilesCount: medFiles.length,
        totalAdditions: 7,
        totalDeletions: 3,
        addedFiles: 0,
        modifiedFiles: 2,
        deletedFiles: 0,
        renamedFiles: 0,
        compareStatus: 'ahead',
        dependencyWarnings: [],
        disclaimer: medRisk.disclaimer,
      },
      commits: [
        {
          sha: deployments[1].commitSha,
          message: '[SAMPLE] Switch token refresh to pooled Redis client',
          authorName: 'Sample Engineer',
          date: new Date(now - 4 * day - hour).toISOString(),
          url: repo.githubUrl,
        },
      ],
      changedFiles: medFiles,
      dependencyChanges: [],
      riskScore: medRisk.riskScore,
      riskLevel: medRisk.riskLevel,
      riskReasons: medRisk.riskReasons,
      rollbackCandidate: medRollback
        ? {
            ...medRollback,
            githubCommitUrl: `${repo.githubUrl}/commit/${medRollback.commitSha}`,
          }
        : null,
      isIncomplete: false,
    },
    {
      repositoryId: repo._id,
      baseDeploymentId: deployments[2]._id,
      targetDeploymentId: deployments[3]._id,
      baseCommitSha: deployments[2].commitSha,
      targetCommitSha: deployments[3].commitSha,
      summary: {
        totalCommits: 1,
        changedFilesCount: lowFiles.length,
        totalAdditions: 3,
        totalDeletions: 1,
        addedFiles: 0,
        modifiedFiles: 1,
        deletedFiles: 0,
        renamedFiles: 0,
        compareStatus: 'ahead',
        dependencyWarnings: [],
        disclaimer: lowRisk.disclaimer,
      },
      commits: [
        {
          sha: deployments[3].commitSha,
          message: '[SAMPLE] Document rollback procedures in README',
          authorName: 'Sample SRE',
          date: new Date(now - 2 * day - hour).toISOString(),
          url: repo.githubUrl,
        },
      ],
      changedFiles: lowFiles,
      dependencyChanges: [],
      riskScore: lowRisk.riskScore,
      riskLevel: lowRisk.riskLevel,
      riskReasons: lowRisk.riskReasons,
      rollbackCandidate: null,
      isIncomplete: false,
    },
    {
      repositoryId: repo._id,
      baseDeploymentId: deployments[3]._id,
      targetDeploymentId: deployments[5]._id,
      baseCommitSha: deployments[3].commitSha,
      targetCommitSha: deployments[5].commitSha,
      summary: {
        totalCommits: 5,
        changedFilesCount: highFiles.length,
        totalAdditions: 14,
        totalDeletions: 8,
        addedFiles: 1,
        modifiedFiles: 4,
        deletedFiles: 0,
        renamedFiles: 0,
        compareStatus: 'ahead',
        dependencyWarnings: depAnalysis.warnings,
        disclaimer: highRisk.disclaimer,
      },
      commits: [
        {
          sha: deployments[5].commitSha,
          message: '[SAMPLE] Upgrade express & stripe, add SQL index migration, lower Stripe timeout',
          authorName: 'Sample SRE',
          date: new Date(now - 5 * hour).toISOString(),
          url: repo.githubUrl,
        },
      ],
      changedFiles: highFiles,
      dependencyChanges: depAnalysis.changes,
      riskScore: highRisk.riskScore,
      riskLevel: highRisk.riskLevel,
      riskReasons: highRisk.riskReasons,
      rollbackCandidate: highRollback
        ? {
            ...highRollback,
            githubCommitUrl: `${repo.githubUrl}/commit/${highRollback.commitSha}`,
          }
        : null,
      isIncomplete: false,
    },
  ]);

  console.log(
    '[seed] Created 1 [SAMPLE DATA] repository (sample-org/deploydiff-demo), 7 deployments, and 3 comparison reports.'
  );
  await disconnectDatabase();
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
