import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { Deployment } from '../../src/models/Deployment.js';
import { Repository } from '../../src/models/Repository.js';

describe('Comparisons & Dashboard API', () => {
  let mongoServer;
  let mockGitHubService;
  let app;
  let repoA;
  let repoB;
  let baseDep;
  let targetDep;
  let otherRepoDep;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    const collections = mongoose.connection.collections;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }

    repoA = await Repository.create({
      owner: 'acme',
      name: 'web',
      fullName: 'acme/web',
      githubUrl: 'https://github.com/acme/web',
      githubId: 201,
    });
    repoB = await Repository.create({
      owner: 'acme',
      name: 'worker',
      fullName: 'acme/worker',
      githubUrl: 'https://github.com/acme/worker',
      githubId: 202,
    });

    baseDep = await Deployment.create({
      repositoryId: repoA._id,
      version: 'v1.0.0',
      commitSha: 'aaaaaaa',
      ref: 'main',
      environment: 'production',
      status: 'successful',
      source: 'manual',
      deployedAt: new Date('2026-01-01T10:00:00Z'),
    });

    targetDep = await Deployment.create({
      repositoryId: repoA._id,
      version: 'v1.1.0',
      commitSha: 'bbbbbbb',
      ref: 'main',
      environment: 'production',
      status: 'failed',
      source: 'manual',
      deployedAt: new Date('2026-01-02T10:00:00Z'),
    });

    otherRepoDep = await Deployment.create({
      repositoryId: repoB._id,
      version: 'v0.1.0',
      commitSha: 'ccccccc',
      ref: 'main',
      environment: 'production',
      status: 'successful',
      source: 'manual',
      deployedAt: new Date('2026-01-02T11:00:00Z'),
    });

    mockGitHubService = {
      compareCommits: vi.fn().mockResolvedValue({
        status: 'ahead',
        aheadBy: 2,
        behindBy: 0,
        totalCommits: 2,
        commits: [
          {
            sha: 'bbbbbbb',
            message: 'Upgrade express and update auth middleware',
            authorName: 'Dev',
            date: '2026-01-02T09:00:00Z',
            url: 'https://github.com/acme/web/commit/bbbbbbb',
          },
        ],
        files: [
          {
            filename: 'src/auth/middleware.js',
            previousFilename: null,
            status: 'modified',
            additions: 12,
            deletions: 4,
            changes: 16,
            patch: '@@ -1,3 +1,5 @@\n+const verify = true;',
          },
          {
            filename: 'package.json',
            previousFilename: null,
            status: 'modified',
            additions: 1,
            deletions: 1,
            changes: 2,
            patch: '@@ -2,1 +2,1 @@\n-"express": "^4.18.0"\n+"express": "^5.0.0"',
          },
        ],
      }),
      fetchFileContent: vi
        .fn()
        .mockResolvedValueOnce(JSON.stringify({ dependencies: { express: '^4.18.0' } }))
        .mockResolvedValueOnce(JSON.stringify({ dependencies: { express: '^5.0.0' } })),
    };

    app = createApp({ githubService: mockGitHubService });
  });

  it('rejects cross-repository comparisons with 400', async () => {
    const res = await request(app).post('/api/comparisons/analyze').send({
      repositoryId: String(repoA._id),
      baseDeploymentId: String(baseDep._id),
      targetDeploymentId: String(otherRepoDep._id),
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CROSS_REPOSITORY_COMPARISON');
  });

  it('creates, retrieves, lists, and deletes a comparison report and updates dashboard stats', async () => {
    const createRes = await request(app).post('/api/comparisons').send({
      repositoryId: String(repoA._id),
      baseDeploymentId: String(baseDep._id),
      targetDeploymentId: String(targetDep._id),
    });

    expect(createRes.status).toBe(201);
    const report = createRes.body.data;
    expect(report.riskScore).toBe(50); // auth (25) + major upgrade (25)
    expect(report.riskLevel).toBe('medium');
    expect(report.dependencyChanges[0].changeType).toBe('major_upgrade');
    expect(report.rollbackCandidate.version).toBe('v1.0.0');

    const getRes = await request(app).get(`/api/comparisons/${report._id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.changedFiles).toHaveLength(2);

    const listRes = await request(app).get('/api/comparisons');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const statsRes = await request(app).get('/api/dashboard/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalRepositories).toBe(2);
    expect(statsRes.body.data.totalDeployments).toBe(3);
    expect(statsRes.body.data.successfulDeployments).toBe(2);
    expect(statsRes.body.data.failedDeployments).toBe(1);

    const activityRes = await request(app).get('/api/dashboard/activity');
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.data.highRiskComparisons).toHaveLength(1);

    const filteredStatsRes = await request(app)
      .get('/api/dashboard/stats')
      .query({ repositoryId: String(repoA._id) });
    expect(filteredStatsRes.status).toBe(200);
    expect(filteredStatsRes.body.data.totalRepositories).toBe(1);
    expect(filteredStatsRes.body.data.totalDeployments).toBe(2);
    expect(filteredStatsRes.body.data.totalComparisons).toBe(1);

    const delRes = await request(app).delete(`/api/comparisons/${report._id}`);
    expect(delRes.status).toBe(200);
  });

  it('handles identical-commit comparisons cleanly without calling GitHub compare', async () => {
    const res = await request(app).post('/api/comparisons/analyze').send({
      repositoryId: String(repoA._id),
      baseDeploymentId: String(baseDep._id),
      targetDeploymentId: String(baseDep._id),
    });

    expect(res.status).toBe(200);
    expect(res.body.data.riskScore).toBe(0);
    expect(res.body.data.summary.compareStatus).toBe('identical');
    expect(res.body.data.changedFiles).toHaveLength(0);
    expect(mockGitHubService.compareCommits).not.toHaveBeenCalled();
  });
});
