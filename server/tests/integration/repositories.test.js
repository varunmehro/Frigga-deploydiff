import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/utils/AppError.js';

describe('Repositories API', () => {
  let mongoServer;
  let mockGitHubService;
  let app;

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

    mockGitHubService = {
      fetchRepository: vi.fn().mockResolvedValue({
        owner: 'expressjs',
        name: 'express',
        fullName: 'expressjs/express',
        githubUrl: 'https://github.com/expressjs/express',
        description: 'Fast, unopinionated, minimalist web framework for node.',
        language: 'JavaScript',
        defaultBranch: 'master',
        githubId: 237159,
      }),
      fetchBranches: vi.fn().mockResolvedValue([
        { name: 'master', commitSha: 'abc1234', protected: true },
      ]),
      fetchCommits: vi.fn().mockResolvedValue([
        {
          sha: 'abc1234',
          message: 'Release 5.0.0',
          authorName: 'Maintainer',
          date: '2026-01-01T00:00:00Z',
          url: 'https://github.com/expressjs/express/commit/abc1234',
        },
      ]),
    };

    app = createApp({ githubService: mockGitHubService });
  });

  it('creates a repository from a valid GitHub URL and persists it', async () => {
    const res = await request(app)
      .post('/api/repositories')
      .send({ url: 'https://github.com/expressjs/express' });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.fullName).toBe('expressjs/express');
    expect(res.body.data.deploymentCount).toBe(0);

    const listRes = await request(app).get('/api/repositories');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
  });

  it('rejects duplicate repository imports with 409', async () => {
    await request(app)
      .post('/api/repositories')
      .send({ url: 'https://github.com/expressjs/express' });

    const dupRes = await request(app)
      .post('/api/repositories')
      .send({ url: 'https://github.com/expressjs/express' });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.success).toBe(false);
    expect(dupRes.body.error.code).toBe('DUPLICATE_REPOSITORY');
  });

  it('rejects invalid repository URLs with 400', async () => {
    const res = await request(app)
      .post('/api/repositories')
      .send({ url: 'https://gitlab.com/foo/bar' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_GITHUB_URL');
  });

  it('propagates GitHub API errors cleanly', async () => {
    mockGitHubService.fetchRepository.mockRejectedValueOnce(
      new AppError('Repository not found on GitHub', 404, 'GITHUB_NOT_FOUND')
    );

    const res = await request(app)
      .post('/api/repositories')
      .send({ url: 'https://github.com/nonexistent/repo-xyz' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('GITHUB_NOT_FOUND');
  });

  it('syncs, fetches commits/branches, and deletes a repository', async () => {
    const createRes = await request(app)
      .post('/api/repositories')
      .send({ url: 'https://github.com/expressjs/express' });

    const id = createRes.body.data._id;

    const syncRes = await request(app).post(`/api/repositories/${id}/sync`);
    expect(syncRes.status).toBe(200);

    const branchesRes = await request(app).get(`/api/repositories/${id}/branches`);
    expect(branchesRes.status).toBe(200);
    expect(branchesRes.body.data).toHaveLength(1);

    const commitsRes = await request(app).get(`/api/repositories/${id}/commits`);
    expect(commitsRes.status).toBe(200);
    expect(commitsRes.body.data).toHaveLength(1);

    const delRes = await request(app).delete(`/api/repositories/${id}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedRepositoryId).toBe(id);
  });
});
