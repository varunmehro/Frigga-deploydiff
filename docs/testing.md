# DeployDiff Testing Guide

## Automated Test Suite

Run all backend unit and integration tests from the repository root:

```bash
npm test
```

### Unit Tests (`server/tests/unit/`)
- `githubUrl.test.js`: GitHub URL parsing, `.git` suffix normalization, and rejection of non-GitHub/malformed URLs.
- `risk.test.js`: Documentation-only 0-point rule, single-contribution-per-rule deduplication, 100-point cap, and Low/Medium/High boundaries.
- `dependency.test.js`: `semver` classification (`added`, `removed`, `major_upgrade`, `minor_upgrade`, `patch_upgrade`, `downgrade`), malformed JSON handling, and non-semver `workspace:` ranges.
- `rollback.test.js`: Rollback candidate selection filtered by repository, environment, `successful` status, and earlier timestamp.

### Integration Tests (`server/tests/integration/`)
All integration tests run against an isolated `mongodb-memory-server` instance with mocked `githubService` calls:
- `health.test.js`: `GET /api/health` and 404 JSON error handling.
- `repositories.test.js`: Repository creation, duplicate 409 rejection, invalid URL 400 rejection, GitHub 404 propagation, sync, branches/commits listing, and cascade deletion.
- `deployments.test.js`: Manual deployment CRUD, validation errors, filtering/search, GitHub deployment sync deduplication, and protection against editing/deleting GitHub-sourced deployments.
- `comparisons.test.js`: Cross-repository comparison rejection, comparison persistence, report retrieval/deletion, and live dashboard stats/activity aggregation.

## Linting & Production Build

```bash
npm run lint
npm run build
```
