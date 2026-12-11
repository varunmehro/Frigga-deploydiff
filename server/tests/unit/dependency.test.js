import { describe, expect, it } from 'vitest';
import { analyzeDependencyChanges } from '../../src/services/dependency.service.js';

describe('analyzeDependencyChanges', () => {
  it('classifies added, removed, major, minor, patch, and downgrade changes via semver', () => {
    const basePkg = JSON.stringify({
      dependencies: {
        express: '^4.18.2',
        lodash: '^4.17.20',
        zod: '^3.22.0',
        oldpkg: '^1.0.0',
        helmet: '^8.0.0',
      },
      devDependencies: {
        vitest: '^2.0.0',
      },
    });

    const targetPkg = JSON.stringify({
      dependencies: {
        express: '^5.0.0',
        lodash: '^4.17.21',
        zod: '^3.24.0',
        helmet: '^7.0.0',
        cors: '^2.8.5',
      },
      devDependencies: {
        vitest: '^2.1.0',
      },
    });

    const { changes, warnings } = analyzeDependencyChanges(basePkg, targetPkg);
    expect(warnings).toHaveLength(0);

    const byName = Object.fromEntries(changes.map((c) => [c.name, c]));
    expect(byName.express.changeType).toBe('major_upgrade');
    expect(byName.zod.changeType).toBe('minor_upgrade');
    expect(byName.lodash.changeType).toBe('patch_upgrade');
    expect(byName.helmet.changeType).toBe('downgrade');
    expect(byName.cors.changeType).toBe('added');
    expect(byName.oldpkg.changeType).toBe('removed');
    expect(byName.vitest.changeType).toBe('minor_upgrade');
  });

  it('handles missing or malformed manifests gracefully', () => {
    const { changes, warnings } = analyzeDependencyChanges(
      '{bad json',
      JSON.stringify({ dependencies: { express: '^4.21.2' } })
    );

    expect(warnings).toHaveLength(1);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      name: 'express',
      changeType: 'added',
    });
  });

  it('classifies non-semver workspace/git ranges as changed without crashing', () => {
    const basePkg = JSON.stringify({
      dependencies: { shared: 'workspace:^1.0.0' },
    });
    const targetPkg = JSON.stringify({
      dependencies: { shared: 'workspace:*' },
    });

    const { changes } = analyzeDependencyChanges(basePkg, targetPkg);
    expect(changes).toHaveLength(1);
    expect(changes[0].changeType).toBe('changed');
    expect(changes[0].isRangeOnly).toBe(true);
  });
});
