import { describe, expect, it } from 'vitest';
import { selectRollbackCandidateFromList } from '../../src/services/rollback.service.js';

describe('selectRollbackCandidateFromList', () => {
  const repoId = 'repo1';

  it('returns null when target deployment is not failed', () => {
    const target = {
      _id: 'd2',
      repositoryId: repoId,
      environment: 'production',
      status: 'successful',
      deployedAt: '2026-01-02T00:00:00Z',
    };

    expect(selectRollbackCandidateFromList(target, [target])).toBeNull();
  });

  it('selects the most recent earlier successful deployment in the same repository and environment', () => {
    const deployments = [
      {
        _id: 'd1',
        repositoryId: repoId,
        version: 'v1.0.0',
        commitSha: '1111111',
        ref: 'main',
        environment: 'production',
        status: 'successful',
        deployedAt: '2026-01-01T00:00:00Z',
      },
      {
        _id: 'd2',
        repositoryId: repoId,
        version: 'v1.1.0',
        commitSha: '2222222',
        ref: 'main',
        environment: 'production',
        status: 'successful',
        deployedAt: '2026-01-02T00:00:00Z',
      },
      {
        _id: 'd3',
        repositoryId: repoId,
        version: 'v1.2.0-staging',
        commitSha: '3333333',
        ref: 'main',
        environment: 'staging',
        status: 'successful',
        deployedAt: '2026-01-03T00:00:00Z',
      },
      {
        _id: 'd4',
        repositoryId: repoId,
        version: 'v1.3.0',
        commitSha: '4444444',
        ref: 'main',
        environment: 'production',
        status: 'failed',
        deployedAt: '2026-01-04T00:00:00Z',
      },
    ];

    const candidate = selectRollbackCandidateFromList(deployments[3], deployments);
    expect(candidate).not.toBeNull();
    expect(candidate.version).toBe('v1.1.0');
    expect(candidate.commitSha).toBe('2222222');
  });
});
