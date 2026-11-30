// Atelier detector: output formats (text, JSON, SARIF 2.1.0).

const LEVEL = { error: 'error', warning: 'warning' };

export function toJson(result, meta) {
  return JSON.stringify({
    tool: { name: 'atelier-detector', version: meta.version },
    summary: summary(result),
    findings: result.findings,
    suppressed: result.suppressed,
    waivers: waiverReport(result),
  }, null, 2);
}

export function summary(r) {
  const by = (s) => r.findings.filter((f) => f.severity === s).length;
  return {
    files: r.files, findings: r.findings.length, errors: by('error'), warnings: by('warning'),
    suppressed: r.suppressed.length,
    staleWaivers: r.waivers.filter((w) => w.status === 'stale').length,
    expiredWaivers: r.waivers.filter((w) => w.status === 'expired').length,
    invalidWaivers: r.waivers.filter((w) => w.status === 'invalid').length,
  };
}

export function waiverReport(r) {
  const pick = (s) => r.waivers.filter((w) => w.status === s).map(({ file, line, ids, until, reason, used }) => ({ file, line, ids, until, reason, used }));
  return { active: pick('active'), stale: pick('stale'), expired: pick('expired'), invalid: pick('invalid') };
}

export function toSarif(result, meta, checks) {
  const index = new Map(checks.map((c, i) => [c.id, i]));
  const result1 = (f) => ({
    ruleId: f.check,
    ruleIndex: index.get(f.check),
    level: LEVEL[f.severity] || 'warning',
    message: { text: f.message },
    locations: [{ physicalLocation: { artifactLocation: { uri: f.file, uriBaseId: '%SRCROOT%' }, region: { startLine: f.line, startColumn: f.column } } }],
    partialFingerprints: { atelierFinding: [f.check, f.file, f.line, f.message].join('|') },
    properties: { refs: f.refs },
    ...(f.waiver ? { suppressions: [{ kind: 'inSource', justification: f.waiver.reason }] } : {}),
  });
  const notes = result.waivers.filter((w) => w.status !== 'active').map((w) => ({
    level: w.status === 'stale' ? 'note' : 'warning',
    message: { text: w.status + ' waiver for ' + w.ids.join(', ') + (w.status === 'stale' ? ': it suppresses nothing, remove it' : w.status === 'expired' ? ': past ' + w.until : ': a reason after "--" is required') },
    locations: [{ physicalLocation: { artifactLocation: { uri: w.file, uriBaseId: '%SRCROOT%' }, region: { startLine: w.line } } }],
  }));
  return JSON.stringify({
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: {
        driver: {
          name: 'atelier-detector',
          version: meta.version,
          informationUri: 'https://github.com/lrochetta/design-skill',
          rules: checks.map((c) => ({
            id: c.id,
            shortDescription: { text: c.title },
            fullDescription: { text: c.help },
            defaultConfiguration: { level: LEVEL[c.severity] },
            properties: { tags: c.refs, refs: c.refs },
          })),
        },
      },
      invocations: [{ executionSuccessful: true, exitCode: meta.exitCode, toolExecutionNotifications: notes }],
      results: [...result.findings, ...result.suppressed].map(result1),
      properties: { waivers: waiverReport(result) },
    }],
  }, null, 2);
}

export function toText(result) {
  const lines = [];
  for (const f of result.findings) lines.push(f.file + ':' + f.line + ':' + f.column + '  ' + f.severity.padEnd(7) + ' ' + f.check + ' [' + f.refs.join(', ') + ']  ' + f.message);
  const w = waiverReport(result);
  for (const [k, list] of Object.entries({ stale: w.stale, expired: w.expired, invalid: w.invalid })) {
    for (const x of list) lines.push(x.file + ':' + x.line + '  waiver  ' + k + ' (' + x.ids.join(', ') + ')' + (k === 'invalid' ? ': add a reason after "--"' : k === 'expired' ? ': until ' + x.until : ': suppresses nothing'));
  }
  const s = summary(result);
  lines.push('', s.files + ' files, ' + s.findings + ' findings (' + s.errors + ' errors, ' + s.warnings + ' warnings), ' + s.suppressed + ' waived; waivers: ' + s.staleWaivers + ' stale, ' + s.expiredWaivers + ' expired, ' + s.invalidWaivers + ' invalid.');
  return lines.join('\n');
}
