import { describe, expect, it } from 'vitest';
import { calculateRisk, classifyRiskLevel } from '../../src/services/risk.service.js';

describe('calculateRisk', () => {
  it('scores documentation-only changes at 0 (low risk)', () => {
    const result = calculateRisk({
      changedFiles: [
        { filename: 'README.md' },
        { filename: 'docs/architecture.md' },
      ],
      dependencyChanges: [],
    });

    expect(result.riskScore).toBe(0);
    expect(result.riskLevel).toBe('low');
    expect(result.riskReasons.map((r) => r.ruleId)).toContain('DOCS_ONLY');
  });

  it('applies each rule only once even if multiple files match', () => {
    const result = calculateRisk({
      changedFiles: [
        { filename: 'migrations/001_init.sql' },
        { filename: 'migrations/002_users.sql' },
        { filename: 'db/migrate/003.js' },
      ],
      dependencyChanges: [],
    });

    expect(result.riskScore).toBe(30);
    expect(result.riskLevel).toBe('medium');
    expect(result.riskReasons).toHaveLength(1);
    expect(result.riskReasons[0].affectedFiles).toHaveLength(3);
  });

  it('caps riskScore at 100', () => {
    const manyFiles = Array.from({ length: 22 }, (_, i) => ({
      filename: `src/routes/route${i}.js`,
    }));
    const result = calculateRisk({
      changedFiles: [
        ...manyFiles,
        { filename: 'migrations/001.sql' },
        { filename: 'src/auth/jwt.js' },
        { filename: 'Dockerfile' },
        { filename: '.github/workflows/deploy.yml' },
        { filename: '.env.production' },
      ],
      dependencyChanges: [{ name: 'express', changeType: 'major_upgrade' }],
    });

    expect(result.riskScore).toBe(100);
    expect(result.riskLevel).toBe('high');
  });

  it('classifies risk boundaries accurately', () => {
    expect(classifyRiskLevel(0)).toBe('low');
    expect(classifyRiskLevel(29)).toBe('low');
    expect(classifyRiskLevel(30)).toBe('medium');
    expect(classifyRiskLevel(59)).toBe('medium');
    expect(classifyRiskLevel(60)).toBe('high');
    expect(classifyRiskLevel(100)).toBe('high');
  });
});
