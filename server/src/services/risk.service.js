export const RISK_DISCLAIMER =
  'Heuristic change-risk indicator based on deterministic file, patch, and dependency rules — not a statistical probability of deployment failure or root-cause diagnosis.';

const RISK_RULES = [
  {
    ruleId: 'DATABASE_MIGRATION',
    title: 'Database migration changes',
    points: 30,
    matches: (file) =>
      /(^|\/)(migrations?|migrate|prisma\/migrations|alembic|db\/migrate)(\/|$)/i.test(
        file.filename
      ) || /\.sql$/i.test(file.filename),
    reason: 'Database schema or migration files were modified.',
    recommendation:
      'Verify migration backward compatibility, lock impact, and rollback safety before promoting.',
  },
  {
    ruleId: 'AUTH_CHANGE',
    title: 'Authentication or authorization changes',
    points: 25,
    matches: (file) =>
      /(auth|oauth|jwt|session|passport|rbac|acl|permission|security)/i.test(
        file.filename
      ),
    reason: 'Authentication, session, or authorization logic was modified.',
    recommendation:
      'Review access-control boundaries and run authentication/authorization integration tests.',
  },
  {
    ruleId: 'DOCKER_CONFIG',
    title: 'Docker or container configuration changes',
    points: 20,
    matches: (file) =>
      /(^|\/)(Dockerfile|docker-compose[^/]*|\.dockerignore|compose\.ya?ml)$/i.test(
        file.filename
      ) || /(^|\/)(k8s|kubernetes|helm)(\/|$)/i.test(file.filename),
    reason: 'Container build or orchestration configuration changed.',
    recommendation:
      'Validate container build output, exposed ports, and runtime entrypoint configuration.',
  },
  {
    ruleId: 'CICD_WORKFLOW',
    title: 'CI/CD workflow changes',
    points: 20,
    matches: (file) =>
      /(^|\/)(\.github\/workflows|\.circleci|\.gitlab-ci\.yml|Jenkinsfile|azure-pipelines\.ya?ml)/i.test(
        file.filename
      ),
    reason: 'Build or deployment pipeline definitions were modified.',
    recommendation:
      'Inspect pipeline steps, environment secrets, and deployment triggers.',
  },
  {
    ruleId: 'ENV_CONFIG',
    title: 'Environment configuration changes',
    points: 20,
    matches: (file) =>
      /(^|\/)(\.env(\..*)?|config\/[^/]+|appsettings[^/]*|settings\.[^/]+)$/i.test(
        file.filename
      ) || /\.(config)\.(js|cjs|mjs|ts|json|ya?ml)$/i.test(file.filename),
    reason: 'Environment or runtime configuration files were modified.',
    recommendation:
      'Confirm required environment variables and configuration keys exist in target environments.',
  },
  {
    ruleId: 'API_ROUTE_CHANGE',
    title: 'API route changes',
    points: 15,
    matches: (file) =>
      /(^|\/)(routes?|controllers?|endpoints?|api|graphql)(\/|$)/i.test(
        file.filename
      ) || /(openapi|swagger)\.(json|ya?ml)$/i.test(file.filename),
    reason: 'API routes, controllers, or endpoint contracts changed.',
    recommendation:
      'Check request/response schema compatibility and run API regression tests.',
  },
];

function isDocumentationFile(filename) {
  return (
    /(^|\/)(docs?|documentation)(\/|$)/i.test(filename) ||
    /\.(md|mdx|txt|rst)$/i.test(filename) ||
    /(^|\/)(README|CHANGELOG|LICENSE|CONTRIBUTING)(\.[^/]+)?$/i.test(filename)
  );
}

export function classifyRiskLevel(score) {
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}

export function calculateRisk({ changedFiles = [], dependencyChanges = [] }) {
  const triggeredRules = [];
  let totalPoints = 0;

  for (const rule of RISK_RULES) {
    const affected = changedFiles
      .filter((file) => rule.matches(file))
      .map((file) => file.filename);

    if (affected.length > 0) {
      totalPoints += rule.points;
      triggeredRules.push({
        ruleId: rule.ruleId,
        title: rule.title,
        reason: rule.reason,
        points: rule.points,
        affectedFiles: affected,
        recommendation: rule.recommendation,
      });
    }
  }

  const majorUpgrades = dependencyChanges.filter(
    (dep) => dep.changeType === 'major_upgrade'
  );
  if (majorUpgrades.length > 0) {
    const names = majorUpgrades.map((d) => d.name).join(', ');
    totalPoints += 25;
    triggeredRules.push({
      ruleId: 'MAJOR_DEPENDENCY_UPGRADE',
      title: 'Major dependency version upgrade',
      reason: `Major version upgrade detected for: ${names}.`,
      points: 25,
      affectedFiles: ['package.json'],
      recommendation:
        'Review breaking changes in the upgraded packages and rerun integration tests.',
    });
  }

  if (changedFiles.length > 20) {
    totalPoints += 10;
    triggeredRules.push({
      ruleId: 'LARGE_CHANGESET',
      title: 'More than 20 changed files',
      reason: `${changedFiles.length} files changed in this deployment.`,
      points: 10,
      affectedFiles: changedFiles.slice(0, 10).map((f) => f.filename),
      recommendation:
        'Review change scope carefully and verify smoke tests across affected modules.',
    });
  }

  if (
    changedFiles.length > 0 &&
    changedFiles.every((file) => isDocumentationFile(file.filename)) &&
    triggeredRules.length === 0
  ) {
    triggeredRules.push({
      ruleId: 'DOCS_ONLY',
      title: 'Documentation-only changes',
      reason: 'Only documentation or text files were modified.',
      points: 0,
      affectedFiles: changedFiles.map((f) => f.filename),
      recommendation: 'No runtime code changes detected; standard sanity check is sufficient.',
    });
  }

  const riskScore = Math.min(100, totalPoints);
  const riskLevel = classifyRiskLevel(riskScore);

  return {
    riskScore,
    riskLevel,
    riskReasons: triggeredRules,
    disclaimer: RISK_DISCLAIMER,
  };
}
