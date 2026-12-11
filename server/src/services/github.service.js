import { Octokit } from 'octokit';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const REQUEST_TIMEOUT_MS = 10_000;

function createOctokitClient() {
  return new Octokit({
    ...(env.GITHUB_TOKEN ? { auth: env.GITHUB_TOKEN } : {}),
    request: {
      timeout: REQUEST_TIMEOUT_MS,
    },
  });
}

function mapGitHubError(error, contextMessage = 'GitHub API request failed') {
  if (error instanceof AppError) {
    return error;
  }

  const status = error?.status;
  const remaining = error?.response?.headers?.['x-ratelimit-remaining'];

  if (status === 404) {
    return new AppError(
      `${contextMessage}: resource not found on GitHub`,
      404,
      'GITHUB_NOT_FOUND'
    );
  }

  if (status === 401) {
    return new AppError(
      'GitHub authentication failed. Check GITHUB_TOKEN configuration.',
      401,
      'GITHUB_AUTH_ERROR'
    );
  }

  if (status === 429 || (status === 403 && remaining === '0')) {
    return new AppError(
      'GitHub API rate limit exceeded. Configure GITHUB_TOKEN to increase limits.',
      429,
      'GITHUB_RATE_LIMIT'
    );
  }

  if (status === 403) {
    return new AppError(
      `${contextMessage}: access forbidden by GitHub API`,
      403,
      'GITHUB_FORBIDDEN'
    );
  }

  if (status === 422) {
    return new AppError(
      `${contextMessage}: invalid Git reference or comparison`,
      422,
      'GITHUB_UNPROCESSABLE'
    );
  }

  return new AppError(
    `${contextMessage}: ${error?.message || 'network or upstream failure'}`,
    502,
    'GITHUB_UPSTREAM_ERROR'
  );
}

export function createGitHubService(octokitOverride = null) {
  const getClient = () => octokitOverride || createOctokitClient();

  return {
    async fetchRepository(owner, repo) {
      try {
        const { data } = await getClient().rest.repos.get({ owner, repo });
        return {
          owner: data.owner?.login || owner,
          name: data.name || repo,
          fullName: (data.full_name || `${owner}/${repo}`).toLowerCase(),
          githubUrl: data.html_url || `https://github.com/${owner}/${repo}`,
          description: data.description || '',
          language: data.language || 'Unknown',
          defaultBranch: data.default_branch || 'main',
          githubId: data.id,
        };
      } catch (error) {
        throw mapGitHubError(error, `Failed to fetch repository ${owner}/${repo}`);
      }
    },

    async fetchBranches(owner, repo, perPage = 50) {
      try {
        const { data } = await getClient().rest.repos.listBranches({
          owner,
          repo,
          per_page: perPage,
        });
        return data.map((branch) => ({
          name: branch.name,
          commitSha: branch.commit?.sha || '',
          protected: Boolean(branch.protected),
        }));
      } catch (error) {
        throw mapGitHubError(error, `Failed to fetch branches for ${owner}/${repo}`);
      }
    },

    async fetchCommits(owner, repo, { sha, perPage = 30 } = {}) {
      try {
        const { data } = await getClient().rest.repos.listCommits({
          owner,
          repo,
          ...(sha ? { sha } : {}),
          per_page: perPage,
        });
        return data.map((item) => ({
          sha: item.sha,
          message: item.commit?.message || '',
          authorName: item.commit?.author?.name || item.author?.login || 'Unknown',
          date: item.commit?.author?.date || null,
          url: item.html_url,
        }));
      } catch (error) {
        throw mapGitHubError(error, `Failed to fetch commits for ${owner}/${repo}`);
      }
    },

    async fetchCommit(owner, repo, ref) {
      try {
        const { data } = await getClient().rest.repos.getCommit({
          owner,
          repo,
          ref,
        });
        return {
          sha: data.sha,
          message: data.commit?.message || '',
          authorName: data.commit?.author?.name || data.author?.login || 'Unknown',
          date: data.commit?.author?.date || null,
          url: data.html_url,
        };
      } catch (error) {
        throw mapGitHubError(error, `Commit ${ref} not found in ${owner}/${repo}`);
      }
    },

    async fetchDeployments(owner, repo, perPage = 30) {
      try {
        const client = getClient();
        const { data: deployments } = await client.rest.repos.listDeployments({
          owner,
          repo,
          per_page: perPage,
        });

        const enriched = await Promise.all(
          deployments.map(async (dep) => {
            let latestState = 'pending';
            try {
              const { data: statuses } =
                await client.rest.repos.listDeploymentStatuses({
                  owner,
                  repo,
                  deployment_id: dep.id,
                  per_page: 1,
                });
              if (statuses.length > 0) {
                latestState = statuses[0].state;
              }
            } catch {
              latestState = 'pending';
            }

            return {
              githubDeploymentId: dep.id,
              commitSha: dep.sha,
              ref: dep.ref || dep.sha,
              environment: dep.environment || 'production',
              state: latestState,
              description: dep.description || '',
              createdAt: dep.created_at,
            };
          })
        );

        return enriched;
      } catch (error) {
        throw mapGitHubError(
          error,
          `Failed to fetch deployments for ${owner}/${repo}`
        );
      }
    },

    async compareCommits(owner, repo, base, head) {
      try {
        const { data } = await getClient().rest.repos.compareCommitsWithBasehead({
          owner,
          repo,
          basehead: `${base}...${head}`,
        });

        return {
          status: data.status,
          aheadBy: data.ahead_by || 0,
          behindBy: data.behind_by || 0,
          totalCommits: data.total_commits || 0,
          commits: (data.commits || []).map((c) => ({
            sha: c.sha,
            message: c.commit?.message || '',
            authorName: c.commit?.author?.name || c.author?.login || 'Unknown',
            date: c.commit?.author?.date || null,
            url: c.html_url,
          })),
          files: (data.files || []).map((f) => ({
            filename: f.filename,
            previousFilename: f.previous_filename || null,
            status: f.status,
            additions: f.additions || 0,
            deletions: f.deletions || 0,
            changes: f.changes || 0,
            patch: typeof f.patch === 'string' ? f.patch : null,
          })),
        };
      } catch (error) {
        throw mapGitHubError(
          error,
          `Failed to compare ${base}...${head} in ${owner}/${repo}`
        );
      }
    },

    async fetchFileContent(owner, repo, path, ref) {
      try {
        const { data } = await getClient().rest.repos.getContent({
          owner,
          repo,
          path,
          ref,
        });

        if (Array.isArray(data) || data.type !== 'file' || !data.content) {
          return null;
        }

        return Buffer.from(data.content, data.encoding || 'base64').toString('utf8');
      } catch (error) {
        if (error?.status === 404) {
          return null;
        }
        throw mapGitHubError(
          error,
          `Failed to fetch ${path} at ${ref} in ${owner}/${repo}`
        );
      }
    },
  };
}

export const githubService = createGitHubService();
