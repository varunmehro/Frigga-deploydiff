# CodeZero (Code0) Development Experience Log

This log documents genuine development activities performed using the **CodeZero (`frigga.code0`)** VS Code / Antigravity IDE extension during the build and review of **DeployDiff**.

---

## Activity 1 — GitHub API Integration Review & Hardening
- **Development task:** Audit `server/src/services/github.service.js` for edge cases in rate limiting, pagination, and timeout handling without breaking the existing service contract.
- **Prompt provided to Code0:**
  > *"Review `server/src/services/github.service.js` for edge cases in rate limiting, pagination, and timeout handling. Suggest concrete improvements without breaking the existing service contract."*
- **Code0 suggestions:**
  - Add `owner`/`repo` regex validation (`validateOwnerRepo`).
  - Clamp `perPage` (`1..100`) and support an optional `page` parameter on `fetchBranches`, `fetchCommits`, and `fetchDeployments`.
  - Add exponential-backoff retries (`retry`) for transient `502`/`503`/`504` and network timeout errors, plus `userAgent: 'deploydiff/1.0'`.
  - Add proactive `octokit.hook.after` sleep until `x-ratelimit-reset`, and change `fetchFileContent` / `compareCommits` return shapes (`{ content, reason }` / omitting `patch` by default).
- **Changes accepted or rejected:**
  - **Accepted:** `validateOwnerRepo`, `perPage` clamping + `page` parameter, `userAgent: 'deploydiff/1.0'`, and transient exponential-backoff `retry` (Code0 began applying these edits to `github.service.js` before interrupting mid-edit with a duplicate `createGitHubService` block, which was cleaned up).
  - **Rejected:** Sleeping until `x-ratelimit-reset` inside an HTTP request hook (would hang Express requests for up to an hour instead of failing fast with `429 GITHUB_RATE_LIMIT`), and changing `fetchFileContent` / `compareCommits` return shapes (would break `comparison.service.js` and the diff viewer).
- **Independent verification:**
  - Added unit tests in `server/tests/unit/githubService.test.js` covering invalid `owner`/`repo` rejection, `perPage` clamping, `502` retry recovery, and `429` fast-fail mapping.
  - Ran `npm test` (all 30/30 tests passing at that stage) and `npm run lint` (0 errors).
- **Actual outcome:** `github.service.js` gained safer input validation, bounded pagination, and transient-failure resilience while keeping its public contract intact.
- **Screenshot or evidence reference:** Commit `6503c79` (`fix(github): add owner/repo validation, pagination clamping, retry backoff, and unit tests`).

---

## Activity 2 — Risk Engine Implementation and Review
- **Development task:** Audit the deterministic heuristic risk scoring engine in `server/src/services/risk.service.js`.
- **Prompt provided to Code0:**
  > *"Audit `server/src/services/risk.service.js` for regex false positives/negatives, single-trigger-per-rule behavior, and classification boundaries (0–29, 30–59, 60–100)."*
- **Code0 suggestions:**
  - Confirmed `classifyRiskLevel` thresholds (`0–29` low, `30–59` medium, `60–100` high), `Math.min(100, totalPoints)` cap, single-trigger-per-rule deduplication, and `DOCS_ONLY` 0-point rule all matched `server/tests/unit/risk.test.js`.
  - Noted a minor heuristic false-positive possibility in `AUTH_CHANGE` (matching substring `author`), concluding it was acceptable for a heuristic indicator and no code changes were needed.
- **Changes accepted or rejected:**
  - **Accepted:** Kept `risk.service.js` unchanged based on the verified audit.
- **Independent verification:**
  - Executed Vitest against `server/tests/unit/risk.test.js` and `server/tests/unit/githubService.test.js` (8/8 unit tests passed).
- **Actual outcome:** Verified rule-based scoring behavior, boundary conditions, and deduplication with zero regressions.
- **Screenshot or evidence reference:** `server/tests/unit/risk.test.js`.

---

## Activity 3 — MongoDB Schema & Index Review
- **Development task:** Audit Mongoose schemas (`Repository.js`, `Deployment.js`, `Comparison.js`) against actual controller queries (`dashboard.controller.js`, `comparison.controller.js`) for index coverage and document-size safety.
- **Prompt provided to Code0:**
  > *"Review `server/src/models/Repository.js`, `server/src/models/Deployment.js`, and `server/src/models/Comparison.js` against the queries in `server/src/controllers/dashboard.controller.js` and `server/src/controllers/comparison.controller.js`. Check index coverage and document-size safety."*
- **Code0 suggestions:**
  - Add `deploymentSchema.index({ deployedAt: -1, createdAt: -1 })` in `Deployment.js` to cover the dashboard's recent deployments sort.
  - Add `comparisonSchema.index({ createdAt: -1 })` in `Comparison.js` to cover unfiltered `GET /api/comparisons` sorting.
  - Flagged `changedFiles.patch` size and proposed stripping `-changedFiles.patch` from `GET /api/comparisons/:id` as well as `list`.
- **Changes accepted or rejected:**
  - **Accepted:** Added both missing sort indexes in `Deployment.js` and `Comparison.js`.
  - **Rejected:** Stripping `-changedFiles.patch` from `GET /api/comparisons/:id` (rejected because `ComparePage.jsx` needs patches when reopening saved reports; `comparison.service.js` already caps patches at 32 KB/file and 2 MB total).
- **Independent verification:**
  - Inspected `git diff server/src/models/` and ran `npm test` + `npm run lint` + `npm run build` (all passing).
- **Actual outcome:** Eliminated unindexed sort paths on recent deployments and comparison report listings.
- **Screenshot or evidence reference:** Commit `516a7a7` (`perf(models): add missing sort indexes on Deployment and Comparison schemas`).

---

## Activity 4 — Error Handling and Debugging *(Optional — Not Yet Run in Code0)*
- **Development task:**
- **Prompt provided to Code0:**
- **Code0 suggestions:**
- **Changes accepted or rejected:**
- **Independent verification:**
- **Actual outcome:**
- **Screenshot or evidence reference:**

---

## Activity 5 — Test Generation and Refactoring *(Optional — Not Yet Run in Code0)*
- **Development task:**
- **Prompt provided to Code0:**
- **Code0 suggestions:**
- **Changes accepted or rejected:**
- **Independent verification:**
- **Actual outcome:**
- **Screenshot or evidence reference:**
