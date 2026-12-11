import { describe, expect, it } from 'vitest';
import { parseGitHubUrl } from '../../src/utils/githubUrl.js';

describe('parseGitHubUrl', () => {
  it('parses a standard GitHub repository URL', () => {
    const result = parseGitHubUrl('https://github.com/expressjs/express');
    expect(result).toEqual({
      owner: 'expressjs',
      name: 'express',
      fullName: 'expressjs/express',
      githubUrl: 'https://github.com/expressjs/express',
    });
  });

  it('strips trailing .git and extra path segments', () => {
    const result = parseGitHubUrl('https://github.com/facebook/react.git/');
    expect(result).toEqual({
      owner: 'facebook',
      name: 'react',
      fullName: 'facebook/react',
      githubUrl: 'https://github.com/facebook/react',
    });
  });

  it('rejects non-GitHub URLs', () => {
    expect(() => parseGitHubUrl('https://gitlab.com/owner/repo')).toThrow(
      /Only github\.com/
    );
  });

  it('rejects malformed URLs', () => {
    expect(() => parseGitHubUrl('not-a-url')).toThrow(/Invalid URL format/);
  });

  it('rejects URLs missing repository name', () => {
    expect(() => parseGitHubUrl('https://github.com/onlyowner')).toThrow(
      /both owner and repository/
    );
  });
});
