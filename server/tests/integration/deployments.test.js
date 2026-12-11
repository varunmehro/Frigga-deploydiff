import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { Repository } from '../../src/models/Repository.js';

describe('Deployments API', () => {
  let mongoServer;
  let mockGitHubService;
  let app;
  let repo;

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

    repo = await Repository.create({
      owner: 'acme',
      name: 'api',
      fullName: 'acme/api',
      githubUrl: 'https://github.com/acme/api',
      description: 'Acme API',
      language: 'JavaScript',
      defaultBranch: 'main',
      githubId: 1001,
    });

    mockGitHubService = {
      fetchCommit: vi.fn().mockResolvedValue({
        sha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        message: 'Deploy commit',
        authorName: 'Dev',
        date: '2026-01-01T00:00:00Z',
        url: 'https://github.com/acme/api/commit/a1b2c3d',
      }),
      fetchDeployments: vi.fn().mockResolvedValue([
        {
          githubDeploymentId: 9001,
          commitSha: '1111111222222233333334444444555555566666',
          ref: 'main',
          environment: 'production',
          state: 'success',
          description: 'GitHub Actions deploy',
          createdAt: '2026-01-02T00:00:00Z',
        },
      ]),
    };

    app = createApp({ githubService: mockGitHubService });
  });

  it('creates, filters, updates, and deletes a manual deployment', async () => {
    const createRes = await request(app).post('/api/deployments').send({
      repositoryId: String(repo._id),
      version: 'v1.2.0',
      commitSha: 'a1b2c3d',
      ref: 'main',
      environment: 'production',
      status: 'successful',
      notes: 'Initial release',
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.source).toBe('manual');
    const depId = createRes.body.data._id;

    const listRes = await request(app)
      .get('/api/deployments')
      .query({ environment: 'production', search: 'v1.2' });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    const patchRes = await request(app)
      .patch(`/api/deployments/${depId}`)
      .send({ status: 'failed', notes: 'Rolled back due to latency' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('failed');

    const delRes = await request(app).delete(`/api/deployments/${depId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedDeploymentId).toBe(depId);
  });

  it('rejects invalid deployment data with 400', async () => {
    const res = await request(app).post('/api/deployments').send({
      repositoryId: String(repo._id),
      version: '',
      commitSha: 'not-a-sha',
      ref: 'main',
      environment: 'invalid-env',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('syncs GitHub deployments without creating duplicates and blocks manual deletion of GitHub deployments', async () => {
    const sync1 = await request(app).post(`/api/repositories/${repo._id}/deployments/sync`);
    expect(sync1.status).toBe(200);
    expect(sync1.body.data.importedCount).toBe(1);

    const sync2 = await request(app).post(`/api/repositories/${repo._id}/deployments/sync`);
    expect(sync2.status).toBe(200);
    expect(sync2.body.data.importedCount).toBe(0);

    const listRes = await request(app).get('/api/deployments');
    expect(listRes.body.data).toHaveLength(1);
    const ghDepId = listRes.body.data[0]._id;

    const delRes = await request(app).delete(`/api/deployments/${ghDepId}`);
    expect(delRes.status).toBe(400);
    expect(delRes.body.error.code).toBe('CANNOT_MODIFY_GITHUB_DEPLOYMENT');
  });
});
