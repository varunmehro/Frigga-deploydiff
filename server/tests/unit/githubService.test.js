import { describe, expect, it, vi } from 'vitest';
import { createGitHubService } from '../../src/services/github.service.js';

describe('createGitHubService', () => {
  it('rejects invalid owner or repo identifiers before calling Octokit', async () => {
    const getMock = vi.fn();
    const gh = createGitHubService({ rest: { repos: { get: getMock } } });

    await expect(gh.fetchRepository('../bad', 'repo')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_GITHUB_REPO',
    });
    await expect(gh.fetchRepository('owner', 'bad/repo')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_GITHUB_REPO',
    });
    expect(getMock).not.toHaveBeenCalled();
  });

  it('clamps perPage between 1 and 100 and forwards page on list methods', async () => {
    const listBranches = vi.fn().mockResolvedValue({ data: [] });
    const listCommits = vi.fn().mockResolvedValue({ data: [] });
    const listDeployments = vi.fn().mockResolvedValue({ data: [] });

    const gh = createGitHubService({
      rest: {
        repos: {
          listBranches,
          listCommits,
          listDeployments,
        },
      },
    });

    await gh.fetchBranches('acme', 'app', 500, 2);
    expect(listBranches).toHaveBeenCalledWith({
      owner: 'acme',
      repo: 'app',
      per_page: 100,
      page: 2,
    });

    await gh.fetchCommits('acme', 'app', { perPage: 0, page: 3 });
    expect(listCommits).toHaveBeenCalledWith({
      owner: 'acme',
      repo: 'app',
      per_page: 1,
      page: 3,
    });

    await gh.fetchDeployments('acme', 'app', 250, 4);
    expect(listDeployments).toHaveBeenCalledWith({
      owner: 'acme',
      repo: 'app',
      per_page: 100,
      page: 4,
    });
  });

  it('retries transient 502/503 errors and succeeds when upstream recovers', async () => {
    const getMock = vi
      .fn()
      .mockRejectedValueOnce({ status: 502, message: 'Bad Gateway' })
      .mockResolvedValueOnce({
        data: {
          id: 42,
          name: 'app',
          full_name: 'acme/app',
          html_url: 'https://github.com/acme/app',
          default_branch: 'main',
          owner: { login: 'acme' },
        },
      });

    const gh = createGitHubService({ rest: { repos: { get: getMock } } });
    const repo = await gh.fetchRepository('acme', 'app');

    expect(getMock).toHaveBeenCalledTimes(2);
    expect(repo.fullName).toBe('acme/app');
  });

  it('maps 429 rate-limit responses to GITHUB_RATE_LIMIT without retrying', async () => {
    const getMock = vi.fn().mockRejectedValue({
      status: 429,
      message: 'API rate limit exceeded',
    });

    const gh = createGitHubService({ rest: { repos: { get: getMock } } });

    await expect(gh.fetchRepository('acme', 'app')).rejects.toMatchObject({
      statusCode: 429,
      code: 'GITHUB_RATE_LIMIT',
    });
    expect(getMock).toHaveBeenCalledTimes(1);
  });
});
