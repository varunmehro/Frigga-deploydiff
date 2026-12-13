# DeployDiff

**Tagline:** Understand what changed. Investigate what broke.

DeployDiff is a developer-focused deployment intelligence and regression investigation platform built on the **MERN** stack (MongoDB, Express.js, React.js, Node.js). It connects to public GitHub repositories, tracks deployments (both GitHub Deployments API records and manually recorded releases), compares commit diffs and `package.json` dependency shifts between deployments, computes a deterministic heuristic change-risk score, and highlights potential rollback candidates for failed deployments.

---

## Problem Statement

When a deployment fails or regresses in production, engineers often have to jump between GitHub commit histories, raw `package.json` diffs, CI/CD logs, and deployment trackers to answer:
1. *What code, configuration, and dependencies actually changed between the last known-good release and this deployment?*
2. *Which changes carry elevated operational risk (migrations, auth, major dependency upgrades, container/CI/env config)?*
3. *Which earlier successful deployment in the same environment is the best rollback candidate to investigate?*

DeployDiff consolidates those workflows into a single, deterministic, inspectable workspace.

---

## Features

- **Overview Dashboard:** Live MongoDB-backed metrics (connected repositories, total/successful/failed deployments, success rate), Recharts deployment frequency & outcome charts, recent activity, and recent medium/high-risk comparisons.
- **GitHub Repository Integration:** Import public `github.com/owner/repo` repositories, prevent duplicates, inspect branches and recent commits, refresh metadata, and remove repositories with cascade cleanup.
- **Deployment Management:** Track deployments from both the **GitHub Deployments API** and **manual deployment records** (validated against repository commits), with environment/status filtering, search, and two-click comparison selection.
- **Deployment Comparison & Code Diff Viewer:** Powered by GitHub's Compare API (`base...head`), featuring a searchable changed-files sidebar, unified/split code diff viewer (`react-diff-view`), commit list, and graceful handling of binary/truncated/omitted patches.
- **Deterministic Risk Analysis Engine:** Pure rule-based scoring (`0–100`, Low/Medium/High) across 9 rules (database migrations, auth changes, major dependency upgrades, Docker/container config, CI/CD workflows, environment config, API routes, >20 files, docs-only).
- **Dependency Change Analysis:** Semver-based (`semver`) comparison of `package.json` (`dependencies` and `devDependencies`) classifying added, removed, major/minor/patch upgrades, downgrades, and non-semver/workspace ranges.
- **Rollback Recommendations:** Identifies the most recent earlier successful deployment in the same repository and environment for failed deployments, labelled as a candidate requiring developer verification.
- **Saved Analysis Reports:** Persist completed comparisons in MongoDB, search/filter by risk level, reopen in the Compare view, and export as **JSON** or **Markdown**.

---

## Technology Stack

- **Frontend:** React 19 (Vite), JavaScript (ES Modules), Tailwind CSS v4, Lucide React, React Router, TanStack Query, Recharts, `react-diff-view`, Sonner
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, Octokit (`@octokit` / `octokit`), Zod, `semver`, Helmet, CORS, Express Rate Limit, `dotenv`
- **Testing & Quality:** Vitest, Supertest, `mongodb-memory-server`, ESLint, Prettier

---

## Application Architecture

DeployDiff uses a modular monolith layout (`client/` + `server/` + `docs/`). See [docs/architecture.md](docs/architecture.md) for full details.

- **Controllers** validate HTTP payloads with Zod and delegate to pure/service modules.
- **Services** isolate GitHub API calls (`github.service.js`), deployment sync (`deployment.service.js`), dependency analysis (`dependency.service.js`), deterministic risk scoring (`risk.service.js`), rollback selection (`rollback.service.js`), and comparison orchestration (`comparison.service.js`).
- **Evaluation Mode Note:** The MVP runs as a single-user local evaluation workspace without authentication. If deployed publicly, protect write endpoints with authentication before exposing the service.

---

## Database Design

Three Mongoose collections:
1. **`Repository`**: `owner`, `name`, `fullName` (unique), `githubUrl`, `description`, `language`, `defaultBranch`, `githubId` (unique), `lastSyncedAt`.
2. **`Deployment`**: `repositoryId`, `version`, `commitSha`, `ref`, `environment` (`development|staging|production`), `status` (`pending|successful|failed|cancelled`), `source` (`github|manual`), `githubDeploymentId` (unique partial index per repo), `notes`, `deployedAt`.
3. **`Comparison`**: `repositoryId`, `baseDeploymentId`, `targetDeploymentId`, `baseCommitSha`, `targetCommitSha`, structured `summary`, `commits`, `changedFiles` (patches capped at 32 KB/file and 2 MB total), `dependencyChanges`, `riskScore`, `riskLevel`, `riskReasons`, `rollbackCandidate`, `isIncomplete`.

---

## Installation & Environment Variables

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure environment variables
Copy `.env.example` in both `server/` and `client/`:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

`server/.env`:
```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/deploydiff
CLIENT_URL=http://localhost:5173
GITHUB_TOKEN=
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=200
```

> **Note on `PORT`:** Default is `5001` to avoid conflicts with macOS AirPlay Receiver on port `5000`.
> **Note on `GITHUB_TOKEN`:** Optional personal access token (classic or fine-grained, public repo read-only) to raise GitHub REST API rate limits from 60/hr to 5,000/hr. Keep this exclusively on the backend.

---

## Local Development & Production Build

### Development (runs Express API + Vite frontend together)
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5001`

### Production Build
```bash
npm run build
```

### Linting
```bash
npm run lint
```

---

## API Documentation

All endpoints return `{ "success": true, "data": ... }` on success or `{ "success": false, "error": { "code": "...", "message": "..." } }` on error.

- **Health:** `GET /api/health`
- **Dashboard:** `GET /api/dashboard/stats`, `GET /api/dashboard/activity`
- **Repositories:** `POST /api/repositories`, `GET /api/repositories`, `GET /api/repositories/:id`, `DELETE /api/repositories/:id`, `POST /api/repositories/:id/sync`, `GET /api/repositories/:id/commits`, `GET /api/repositories/:id/branches`
- **Deployments:** `GET /api/deployments`, `POST /api/deployments`, `GET /api/deployments/:id`, `PATCH /api/deployments/:id`, `DELETE /api/deployments/:id`, `POST /api/repositories/:id/deployments/sync`
- **Comparisons:** `POST /api/comparisons/analyze`, `POST /api/comparisons`, `GET /api/comparisons`, `GET /api/comparisons/:id`, `DELETE /api/comparisons/:id`

---

## Testing Instructions

```bash
npm test
```
See [docs/testing.md](docs/testing.md) for unit/integration coverage and test execution results.

---

## Risk Scoring Methodology

Each rule contributes its points **at most once** per comparison, capped at `100`:

| Risk Condition | Points |
|---|---:|
| Database migration changes | 30 |
| Authentication or authorization changes | 25 |
| Major dependency version upgrade | 25 |
| Docker or container configuration changes | 20 |
| CI/CD workflow changes | 20 |
| Environment configuration changes | 20 |
| API route changes | 15 |
| More than 20 changed files | 10 |
| Documentation-only changes | 0 |

- **0–29:** Low risk · **30–59:** Medium risk · **60–100:** High risk
- **Important:** This score is a **heuristic change-risk indicator**, not a statistical probability of deployment failure or a root-cause diagnosis.

---

## Demo Instructions (Optional Sample Dataset)

To evaluate every DeployDiff workflow locally without waiting for live production incidents, run the optional seed script:

```bash
npm run seed
```

This populates a clearly labelled `[SAMPLE DATA]` repository (`sample-org/deploydiff-demo`) in MongoDB without modifying any real GitHub repositories you have imported:

- **Repository:** `sample-org/deploydiff-demo`
- **7 Sample Deployments** across `production`, `staging`, and `development` (including `v2.2.0-sample` successful, `v2.3.0-sample` failed, `v2.3.1-sample` hotfix, `v2.4.0-sample` successful, `v2.4.1-rc1-sample` staging, `v2.4.1-sample` failed prod, and `v2.5.0-dev-sample` pending dev).
- **3 Saved Comparison Reports:**
  - **High Risk (`100/100`):** `v2.4.0` → `v2.4.1` (SQL migration, auth middleware, `express` & `stripe` major upgrades, `Dockerfile`, `config/production.json`, and rollback candidate `v2.4.0-sample`).
  - **Medium Risk (`35/100`):** `v2.2.0` → `v2.3.0` (route + `.github/workflows/deploy.yml` changes and rollback candidate `v2.2.0-sample`).
  - **Low Risk (`0/100`):** `v2.3.1` → `v2.4.0` (`DOCS_ONLY` `README.md` update).

Select **`sample-org/deploydiff-demo`** from the **Project** dropdown on the Overview page to inspect its scoped metrics, charts, topology, and reports.

---

## Screenshots

### Production Overview & Services Topology
![DeployDiff Production Overview](docs/screenshots/overview.jpg)

---

## Known Limitations

- Requires a running MongoDB instance (`MONGODB_URI`) for persistent storage when running the app locally (`mongod` is not bundled).
- Dependency analysis currently inspects root `package.json` (`dependencies` and `devDependencies`) rather than lockfiles (`package-lock.json` / `pnpm-lock.yaml`).
- GitHub Compare API truncates or omits patches for very large diffs (>300 files or large files), which DeployDiff flags via `isIncomplete: true`.
- Single-user local evaluation mode without authentication.

---

## Future Improvements

- Lockfile-aware dependency resolution (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`) and monorepo workspace scanning.
- Webhook ingestion for automated GitHub Deployment status events.
- Role-based authentication for multi-user team deployments.

---

## AI Development Experience

DeployDiff was built and reviewed using the **CodeZero (`frigga.code0`)** VS Code / Antigravity IDE extension across three documented engineering activities (full logs in [docs/code0-experience.md](docs/code0-experience.md)):

1. **GitHub API Integration Review (`github.service.js`):** Audited rate limiting, pagination, and timeout handling; accepted `owner`/`repo` validation, `perPage` clamping (`1..100`) with `page` support, `userAgent`, and transient `502`–`504` exponential-backoff retries, while rejecting blocking `x-ratelimit-reset` sleeps and breaking return-shape changes. Verified with `githubService.test.js`.
2. **Risk Engine Audit (`risk.service.js`):** Verified deterministic `0–29` / `30–59` / `60–100` classification boundaries, single-trigger-per-rule deduplication, 100-point cap, and regex heuristics against `risk.test.js`.
3. **MongoDB Schema & Index Review (`Repository.js`, `Deployment.js`, `Comparison.js`):** Identified missing sort indexes for `dashboard.controller.js` (`{ deployedAt: -1, createdAt: -1 }`) and unfiltered `GET /api/comparisons` (`{ createdAt: -1 }`) and applied both while keeping `GET /api/comparisons/:id` patches intact for reopening saved diff reports.
