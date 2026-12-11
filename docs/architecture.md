# DeployDiff Architecture

## Overview
DeployDiff is structured as a modular monolith with a React/Vite single-page application (`client/`) communicating over REST JSON with an Express/Mongoose backend (`server/`).

## Backend Layers (`server/src/`)
- **`config/`**: Zod-validated environment configuration (`env.js`) and graceful MongoDB connection management (`db.js`).
- **`models/`**: Mongoose schemas and indexes for `Repository`, `Deployment`, and `Comparison`.
- **`validators/`**: Zod request body schemas for repositories, deployments, and comparisons.
- **`services/`**:
  - `github.service.js`: Octokit wrapper with 10s request timeouts and normalized error mapping (404, 401, 429 rate limits, network errors).
  - `deployment.service.js`: Maps GitHub Deployments API statuses/environments and prevents duplicate imports.
  - `dependency.service.js`: Pure `semver`-based diffing of `package.json` `dependencies` and `devDependencies`.
  - `risk.service.js`: Pure deterministic rule-based heuristic risk engine.
  - `rollback.service.js`: Selects the most recent earlier successful deployment in the same repository and environment.
  - `comparison.service.js`: Orchestrates commit comparison, dependency parsing, risk scoring, rollback lookup, and patch size capping.
- **`controllers/` & `routes/`**: Thin HTTP handlers delegating to services and forwarding errors to `middleware/errorHandler.js`.

## Frontend Layers (`client/src/`)
- **`services/api.js`**: Typed fetch wrapper enforcing the `{ success, data, error }` API contract.
- **`context/ThemeContext.jsx`**: Persisted dark-first Catppuccin theme with optional light mode.
- **`components/layout/AppLayout.jsx`**: Persistent collapsible sidebar and breadcrumb header.
- **`components/comparison/DiffViewer.jsx`**: Escaped-text unified/split diff viewer built on `react-diff-view`.
- **`pages/`**: `OverviewPage`, `RepositoriesPage`, `DeploymentsPage`, `ComparePage`, `ReportsPage`, and `SettingsPage` backed by TanStack Query.
