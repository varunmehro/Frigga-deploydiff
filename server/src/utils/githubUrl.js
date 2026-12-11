import { AppError } from './AppError.js';

const OWNER_REPO_SEGMENT = /^[A-Za-z0-9_.-]+$/;

export function parseGitHubUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new AppError('GitHub repository URL is required', 400, 'INVALID_GITHUB_URL');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AppError(
      'Invalid URL format. Expected https://github.com/owner/repository',
      400,
      'INVALID_GITHUB_URL'
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AppError(
      'Only HTTP(S) GitHub repository URLs are allowed',
      400,
      'INVALID_GITHUB_URL'
    );
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== 'github.com' && hostname !== 'www.github.com') {
    throw new AppError(
      'Only github.com repository URLs are supported',
      400,
      'INVALID_GITHUB_URL'
    );
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new AppError(
      'GitHub URL must include both owner and repository name',
      400,
      'INVALID_GITHUB_URL'
    );
  }

  const owner = segments[0];
  const rawRepo = segments[1].replace(/\.git$/i, '');

  if (
    !OWNER_REPO_SEGMENT.test(owner) ||
    !OWNER_REPO_SEGMENT.test(rawRepo) ||
    owner === '.' ||
    owner === '..' ||
    rawRepo === '.' ||
    rawRepo === '..'
  ) {
    throw new AppError(
      'Invalid GitHub owner or repository name',
      400,
      'INVALID_GITHUB_URL'
    );
  }

  return {
    owner,
    name: rawRepo,
    fullName: `${owner}/${rawRepo}`.toLowerCase(),
    githubUrl: `https://github.com/${owner}/${rawRepo}`,
  };
}
