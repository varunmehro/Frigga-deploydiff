# DeployDiff Progress Log

## Completed Phases
- **Phase 1 — Foundation:** Monorepo (`client/`, `server/`, `docs/`), Express + Mongoose setup, Zod env validation, Helmet/CORS/rate limiting, `GET /api/health`, React + Vite + Tailwind CSS v4 shell with Catppuccin dark/light theme.
- **Phase 2 — Repository Integration:** `Repository` schema with unique indexes, `parseGitHubUrl`, Octokit `githubService` with timeouts & error mapping, `/api/repositories` CRUD/sync/commits/branches, unit & integration tests.
- **Phase 3 — Deployment Management:** `Deployment` schema with environment/status/source enums and duplicate-GitHub-deployment prevention, manual CRUD with commit validation, GitHub Deployments API sync, integration tests.
- **Phase 4 — Comparison, Risk, Dependency & Rollback Engines:** `Comparison` schema with patch size caps, `dependency.service.js` (`semver`), `risk.service.js` (9 deterministic rules, 0–100 cap), `rollback.service.js`, `/api/comparisons` & `/api/dashboard` endpoints, unit & integration tests, and optional `seed.js` script.
- **Phase 5 — Frontend Integration:** Full `OverviewPage` (KPIs + Recharts), `RepositoriesPage`, `DeploymentsPage`, `ComparePage` (`DiffViewer` with `react-diff-view`, 5 tabs, rollback card, save report), `ReportsPage` (search, filter, JSON/Markdown export, delete), and `SettingsPage`.
- **Phase 6 — Quality Assurance:** Full ESLint (`npm run lint`), Vite production build (`npm run build`), and backend test suite (`npm test` — 8 test files, 26 tests).
- **Phase 7 — Documentation:** Completed `README.md`, `docs/architecture.md`, `docs/testing.md`, and `docs/code0-experience.md` template.

## Key Architectural Decisions
- Default backend port set to `5001` (avoiding macOS AirPlay Receiver conflict on `5000`).
- `createApp(deps)` accepts an optional `githubService` dependency so integration tests can mock Octokit cleanly against `mongodb-memory-server`.
- Patches exceeding 32 KB per file or 2 MB total are truncated/omitted in MongoDB and flagged with `isIncomplete: true` to respect MongoDB document size limits.

## Known Issues / Notes
- `mongod` is not installed locally on this machine; persistent local runs require either a MongoDB Atlas `MONGODB_URI` in `server/.env` or installing `mongodb-community`.
- Manual end-to-end testing in a live browser against a real public GitHub repository with MongoDB connected is pending user environment setup (`MONGODB_URI`).
