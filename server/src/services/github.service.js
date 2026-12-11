import { Octokit } from 'octokit';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

// Timeout for individual GitHub API requests.
const REQUEST_TIMEOUT_MS = 10_000;

// Retry configuration: up to 3 retries with exponential backoff
// (500ms, 1s, 2s) for transient failures only (502/503/504, network timeouts).
const RETRY_MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 500;

function isRetryableError(error) {
  if (!error) return false;
  const status = error?.status;
  return (status >= 502 && status <= 504) ||
         error?.code === 'ECONNRESET' ||
         error?.code === 'ETIMEDOUT';
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function retry(fn, { retries = RETRY_MAX_ATTEMPTS, baseDelay = RETRY_BASE_DELAY_MS } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isRetryableError(err) || attempt === retries) {
        throw err;
      }
      await delay(baseDelay * 2 ** attempt);
    }
  }
  throw lastError;
}

// --- Validation helpers ---

function validateOwnerRepo(owner, repo) {
  const identifierPattern = /^[a-zA-Z0-9_.-]+$/;
  if (typeof owner !== 'string' || !identifierPattern.test(owner)) {
    throw new AppError('Invalid GitHub owner', 400, 'INVALID_GITHUB_REPO');
  }
  if (typeof repo !== 'string' || !identifierPattern.test(repo)) {
    throw new AppError('Invalid GitHub repo', 400, 'INVALID_GITHUB_REPO');
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(min, value), max);
}

// --- Octokit client factory ---

function createOctokitClient() {
  return new Octokit({
    ...(env.GITHUB_TOKEN ? { auth: env.GITHUB_TOKEN } : {}),
    request: {
      timeout: REQUEST_TIMEOUT_MS,
    },
    userAgent: 'deploydiff/1.0',
  });
}

// --- Error mapping ---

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

// --- Service factory ---

export function createGitHubService(octokitOverride = null) {
  const getClient = () => octokitOverride || createOctokitClient();

  return {
    async fetchRepository(owner, repo) {
      validateOwnerRepo(owner, repo);
      try {
        const client = getClient();
        const response = await retry(() => client.rest.repos.get({ owner, repo }));
        const data = response.data;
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

    async fetchBranches(owner, repo, perPage = 50, page = 1) {
      validateOwnerRepo(owner, repo);
      const clampedPerPage = clamp(perPage, 1, 100);
      try {
        const client = getClient();
        const response = await retry(() =>
          client.rest.repos.listBranches({
            owner,
            repo,
            per_page: clampedPerPage,
            page,
          })
        );
        return response.data.map((branch) => ({
          name: branch.name,
          commitSha: branch.commit?.sha || '',
          protected: Boolean(branch.protected),
        }));
      } catch (error) {
        throw mapGitHubError(error, `Failed to fetch branches for ${owner}/${repo}`);
      }
    },

    async fetchCommits(owner, repo, { sha, perPage = 30, page = 1 } = {}) {
      validateOwnerRepo(owner, repo);
      const clampedPerPage = clamp(perPage, 1, 100);
      try {
        const client = getClient();
        const params = {
          owner,
          repo,
          per_page: clampedPerPage,
          page,
        };
        if (sha) params.sha = sha;
        const response = await retry(() => client.rest.repos.listCommits(params));
        return response.data.map((item) => ({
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
      validateOwnerRepo(owner, repo);
      try {
        const client = getClient();
        const response = await retry(() =>
          client.rest.repos.getCommit({
            owner,
            repo,
            ref,
          })
        );
        return {
          sha: response.data.sha,
          message: response.data.commit?.message || '',
          authorName: response.data.commit?.author?.name || response.data.author?.login || 'Unknown',
          date: response.data.commit?.author?.date || null,
          url: response.data.html_url,
        };
      } catch (error) {
        throw mapGitHubError(error, `Commit ${ref} not found in ${owner}/${repo}`);
      }
    },

    async fetchDeployments(owner, repo, perPage = 30, page = 1) {
      validateOwnerRepo(owner, repo);
      const clampedPerPage = clamp(perPage, 1, 100);
      try {
        const client = getClient();
        const response = await retry(() =>
          client.rest.repos.listDeployments({
            owner,
            repo,
            per_page: clampedPerPage,
            page,
          })
        );

        const enriched = await Promise.all(
          response.data.map(async (dep) => {
            let latestState = 'pending';
            try {
              const { data: statuses } = await retry(() =>
                client.rest.repos.listDeploymentStatuses({
                  owner,
                  repo,
                  deployment_id: dep.id,
                  per_page: 1,
                })
              );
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
      validateOwnerRepo(owner, repo);
      try {
        const client = getClient();
        const response = await retry(() =>
          client.rest.repos.compareCommitsWithBasehead({
            owner,
            repo,
            basehead: `${base}...${head}`,
          })
        );

        return {
          status: response.data.status,
          aheadBy: response.data.ahead_by || 0,
          behindBy: response.data.behind_by || 0,
          totalCommits: response.data.total_commits || 0,
          commits: (response.data.commits || []).map((c) => ({
            sha: c.sha,
            message: c.commit?.message || '',
            authorName: c.commit?.author?.name || c.author?.login || 'Unknown',
            date: c.commit?.author?.date || null,
            url: c.html_url,
          })),
          files: (response.data.files || []).map((f) => ({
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
      validateOwnerRepo(owner, repo);
      try {
        const client = getClient();
        const response = await retry(() =>
          client.rest.repos.getContent({
            owner,
            repo,
            path,
            ref,
          })
        );

        if (Array.isArray(response.data) || response.data.type !== 'file' || !response.data.content) {
          return null;
        }

        return Buffer.from(response.data.content, response.data.encoding || 'base64').toString('utf8');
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
