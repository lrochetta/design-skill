import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checks } from '../detector/rules.mjs';
import { scan, listFiles } from '../detector/engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const FIX = join(here, 'fixtures');
const CLI = join(here, '..', 'detector', 'cli.mjs');
const scanOne = (path) => scan([{ path }], { root: dirname(path), today: '2026-11-30' });

test('check ids are unique and every check has refs and a severity', () => {
  const ids = checks.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(checks.length >= 25 && checks.length <= 30, 'between 25 and 30 checks, got ' + checks.length);
  for (const c of checks) {
    assert.ok(c.refs.length > 0, c.id + ' has no refs');
    assert.ok(['error', 'warning'].includes(c.severity), c.id);
    assert.ok(typeof c.run === 'function' || typeof c.project === 'function', c.id);
  }
});

for (const c of checks) {
  test(c.id + ': bad fixture is caught, good fixture is clean', () => {
    const dir = join(FIX, c.id);
    assert.ok(existsSync(dir), 'missing fixtures for ' + c.id);
    const files = readdirSync(dir);
    const bad = files.filter((f) => f.startsWith('bad.'));
    const good = files.filter((f) => f.startsWith('good.'));
    assert.ok(bad.length && good.length, c.id + ' needs bad.* and good.*');
    for (const f of bad) {
      const r = scanOne(join(dir, f));
      assert.ok(r.findings.some((x) => x.check === c.id), c.id + ' missed ' + f);
    }
    for (const f of good) {
      const r = scanOne(join(dir, f));
      assert.deepEqual(r.findings.filter((x) => x.check === c.id).map((x) => x.line + ': ' + x.message), [], c.id + ' false positive in ' + f);
    }
  });
}

test('waivers: reasoned waiver suppresses, stale/expired/invalid are reported', () => {
  const r = scanOne(join(FIX, '_waivers', 'waived.css'));
  const byStatus = (s) => r.waivers.filter((w) => w.status === s).map((w) => w.ids.join(','));
  assert.deepEqual(byStatus('active'), ['inter-default']);
  assert.deepEqual(byStatus('stale'), ['raw-color']);
  assert.deepEqual(byStatus('expired'), ['PF-COLOR-TOKENS']);
  assert.deepEqual(byStatus('invalid'), ['layout-animation']);
  assert.ok(r.suppressed.some((f) => f.check === 'inter-default' && /brand guide/.test(f.waiver.reason)));
  assert.ok(!r.findings.some((f) => f.check === 'inter-default'));
  assert.ok(r.findings.some((f) => f.check === 'raw-color'), 'expired waiver must not suppress');
  assert.ok(r.findings.some((f) => f.check === 'layout-animation'), 'reasonless waiver must not suppress');
});

test('waivers: file-scope waiver by reference id', () => {
  const r = scanOne(join(FIX, '_waivers', 'file-waiver.html'));
  assert.equal(r.findings.filter((f) => f.check === 'tailwind-raw-palette').length, 0);
  assert.equal(r.suppressed.filter((f) => f.check === 'tailwind-raw-palette').length, 2);
});

function run(args) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd: join(here, '..') });
}

test('CLI: exit 2 on findings, 0 when clean, 1 on usage error', () => {
  assert.equal(run([join(FIX, 'document-basics', 'bad.html')]).status, 2);
  assert.equal(run([join(FIX, 'document-basics', 'good.html')]).status, 0);
  assert.equal(run(['--format', 'xml', join(FIX, 'document-basics', 'good.html')]).status, 1);
  assert.equal(run(['--fail-on', 'error', join(FIX, 'inter-default', 'bad.css')]).status, 0);
});

test('CLI: --strict-waivers fails on stale waivers', () => {
  const p = join(FIX, '_waivers', 'file-waiver.html');
  assert.equal(run([p]).status, 0);
  assert.equal(run(['--strict-waivers', '--today', '2026-11-30', join(FIX, '_waivers', 'waived.css')]).status, 2);
});

test('JSON output carries findings, suppressed and the waiver report', () => {
  const r = run(['--format', 'json', '--today', '2026-11-30', join(FIX, '_waivers', 'waived.css')]);
  const j = JSON.parse(r.stdout);
  assert.equal(j.tool.name, 'atelier-detector');
  assert.ok(Array.isArray(j.findings) && Array.isArray(j.suppressed));
  assert.equal(j.waivers.stale.length, 1);
  assert.equal(j.summary.suppressed, 1);
});

test('SARIF 2.1.0 output is well formed', () => {
  const r = run(['--format', 'sarif', '--today', '2026-11-30', join(FIX, '_waivers', 'waived.css'), join(FIX, 'document-basics', 'bad.html')]);
  assert.equal(r.status, 2);
  const s = JSON.parse(r.stdout);
  assert.equal(s.version, '2.1.0');
  const run0 = s.runs[0];
  assert.equal(run0.tool.driver.name, 'atelier-detector');
  assert.equal(run0.tool.driver.rules.length, checks.length);
  for (const res of run0.results) {
    assert.ok(run0.tool.driver.rules[res.ruleIndex].id === res.ruleId);
    assert.ok(['error', 'warning', 'note'].includes(res.level));
    const loc = res.locations[0].physicalLocation;
    assert.ok(loc.artifactLocation.uri && loc.region.startLine >= 1);
    assert.ok(!loc.artifactLocation.uri.includes('\\'));
  }
  assert.ok(run0.results.some((x) => x.suppressions && x.suppressions[0].kind === 'inSource'));
  assert.ok(run0.invocations[0].toolExecutionNotifications.length >= 3);
});

test('file walker skips node_modules and minified files', () => {
  const files = listFiles([FIX]);
  assert.ok(files.length > 50);
  assert.ok(files.every((f) => !/node_modules|\.min\./.test(f)));
});

test('the whole fixture tree runs without throwing', () => {
  const files = listFiles([FIX]);
  const r = scan(files.map((path) => ({ path })), { root: FIX, today: '2026-11-30' });
  assert.ok(r.findings.length > 0);
  JSON.stringify(r);
});

test('missing-reduced-motion is judged per animating file and the files it loads', () => {
  const root = '/proj';
  const src = (p, text) => ({ path: root + '/' + p, text });
  const anim = '@keyframes rise { to { opacity: 1; } }\n.card { animation: rise var(--duration-base) var(--ease-out) both; }\n';
  const guard = '@media (prefers-reduced-motion: reduce) { .card { animation: none; } }\n';
  const hits = (sources) => scan(sources, { root, today: '2026-12-01' }).findings.filter((f) => f.check === 'missing-reduced-motion').map((f) => f.file);
  assert.deepEqual(hits([src('a.css', anim), src('b.css', guard)]), ['a.css'], 'a guard in an unrelated file does not cover a.css');
  assert.deepEqual(hits([src('index.html', '<link rel="stylesheet" href="css/motion.css"><link rel="stylesheet" href="css/guard.css">'), src('css/motion.css', anim), src('css/guard.css', guard)]), [], 'a page loading both files is covered');
  assert.deepEqual(hits([src('Card.jsx', "import './card.css';\nexport const Card = () => null;\n"), src('card.css', anim + guard)]), []);
});

test('font-family-count is per page, not summed over the project', () => {
  const root = '/proj';
  const page = (fam) => ({ path: root + '/' + fam + '.css', text: 'body { font-family: ' + fam + ', sans-serif; } h1 { font-family: Fraunces, serif; }\n' });
  const r = scan([page('Lora'), page('Inter'), page('Karla')], { root, today: '2026-12-01' });
  assert.deepEqual(r.findings.filter((f) => f.check === 'font-family-count'), []);
  const three = { path: root + '/p.css', text: 'body { font-family: Lora; } h1 { font-family: Fraunces; } code { font-family: Karla; }\n' };
  assert.equal(scan([three], { root, today: '2026-12-01' }).findings.filter((f) => f.check === 'font-family-count').length, 1);
});

test('focus-outline-removed names the forced-colors problem when only a box-shadow is left', () => {
  const r = scanOne(join(FIX, 'focus-outline-removed', 'bad-shadow.css'));
  assert.match(r.findings.find((f) => f.check === 'focus-outline-removed').message, /forced-colors/);
});
