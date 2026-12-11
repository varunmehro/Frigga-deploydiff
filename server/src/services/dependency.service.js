import semver from 'semver';

function parseManifest(rawJson) {
  if (!rawJson || typeof rawJson !== 'string') {
    return { ok: false, dependencies: {}, error: 'Missing manifest' };
  }

  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, dependencies: {}, error: 'Invalid package.json object' };
    }

    const merged = {};
    for (const section of ['dependencies', 'devDependencies']) {
      const group = parsed[section];
      if (group && typeof group === 'object' && !Array.isArray(group)) {
        for (const [name, version] of Object.entries(group)) {
          if (typeof version === 'string') {
            merged[name] = { version, section };
          }
        }
      }
    }

    return { ok: true, dependencies: merged, error: null };
  } catch {
    return { ok: false, dependencies: {}, error: 'Malformed package.json' };
  }
}

function safeMinVersion(range) {
  try {
    if (!semver.validRange(range)) {
      return null;
    }
    return semver.minVersion(range);
  } catch {
    return null;
  }
}

function classifyVersionChange(baseRange, targetRange) {
  if (baseRange === targetRange) {
    return null;
  }

  const baseMin = safeMinVersion(baseRange);
  const targetMin = safeMinVersion(targetRange);

  if (!baseMin || !targetMin) {
    return {
      changeType: 'changed',
      isRangeOnly: true,
    };
  }

  const cmp = semver.compare(targetMin, baseMin);
  if (cmp === 0) {
    return {
      changeType: 'changed',
      isRangeOnly: true,
    };
  }

  if (cmp < 0) {
    return {
      changeType: 'downgrade',
      isRangeOnly: !semver.valid(baseRange) || !semver.valid(targetRange),
    };
  }

  let changeType = 'patch_upgrade';
  if (targetMin.major > baseMin.major) {
    changeType = 'major_upgrade';
  } else if (targetMin.minor > baseMin.minor) {
    changeType = 'minor_upgrade';
  }

  return {
    changeType,
    isRangeOnly: !semver.valid(baseRange) || !semver.valid(targetRange),
  };
}

export function analyzeDependencyChanges(baseRawJson, targetRawJson) {
  const baseParsed = parseManifest(baseRawJson);
  const targetParsed = parseManifest(targetRawJson);

  if (!baseParsed.ok && !targetParsed.ok) {
    return {
      changes: [],
      warnings: [
        baseParsed.error !== 'Missing manifest' ? `Base: ${baseParsed.error}` : null,
        targetParsed.error !== 'Missing manifest' ? `Target: ${targetParsed.error}` : null,
      ].filter(Boolean),
    };
  }

  const warnings = [];
  if (!baseParsed.ok && baseParsed.error !== 'Missing manifest') {
    warnings.push(`Base manifest skipped: ${baseParsed.error}`);
  }
  if (!targetParsed.ok && targetParsed.error !== 'Missing manifest') {
    warnings.push(`Target manifest skipped: ${targetParsed.error}`);
  }

  const baseDeps = baseParsed.dependencies;
  const targetDeps = targetParsed.dependencies;
  const allNames = new Set([...Object.keys(baseDeps), ...Object.keys(targetDeps)]);
  const changes = [];

  for (const name of [...allNames].sort()) {
    const baseEntry = baseDeps[name];
    const targetEntry = targetDeps[name];

    if (!baseEntry && targetEntry) {
      changes.push({
        name,
        section: targetEntry.section,
        baseVersion: null,
        targetVersion: targetEntry.version,
        changeType: 'added',
        isRangeOnly: !semver.valid(targetEntry.version),
      });
      continue;
    }

    if (baseEntry && !targetEntry) {
      changes.push({
        name,
        section: baseEntry.section,
        baseVersion: baseEntry.version,
        targetVersion: null,
        changeType: 'removed',
        isRangeOnly: !semver.valid(baseEntry.version),
      });
      continue;
    }

    const classification = classifyVersionChange(
      baseEntry.version,
      targetEntry.version
    );

    if (classification) {
      changes.push({
        name,
        section: targetEntry.section,
        baseVersion: baseEntry.version,
        targetVersion: targetEntry.version,
        changeType: classification.changeType,
        isRangeOnly: classification.isRangeOnly,
      });
    }
  }

  return { changes, warnings };
}
