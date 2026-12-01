// Tests for skills/design-memory/scripts/extract-url.mjs.
// Unit part runs anywhere Node 20 runs (VPS). The browser part needs the Playwright image:
//   docker run --rm -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.49.0-noble \
//     sh -c 'npm i --no-save playwright@1.49.0 && node --test tests/design-memory/extract-url.test.mjs'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { toOklch, aggregate, isPrivateAddress, assertPublic } from '../../skills/design-memory/scripts/extract-url.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '../../skills/design-memory/scripts/extract-url.mjs');

test('network guard: only public http(s) hosts unless --allow-private', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])
    assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['93.184.215.14', '172.32.0.1', '2606:4700::1111']) assert.equal(isPrivateAddress(ip), false, ip);
  const fake = (addr) => async () => [{ address: addr }];
  await assert.rejects(assertPublic('http://localhost:8080/'), /not a public address/);
  await assert.rejects(assertPublic('http://intranet.test/', { resolve: fake('10.0.0.5') }), /10\.0\.0\.5/);
  await assert.rejects(assertPublic('file:///etc/passwd'), /only http\(s\)/);
  await assertPublic('http://public.test/', { resolve: fake('93.184.215.14') });
  await assertPublic('http://127.0.0.1/', { allowPrivate: true });
  for (const args of [['file:///etc/passwd'], ['http://127.0.0.1:9/']]) {
    const r = await promisify(execFile)(process.execPath, [script, ...args]).then(() => ({ code: 0, stderr: '' }), (e) => ({ code: e.code, stderr: e.stderr }));
    assert.equal(r.code, 1, args[0]);
    assert.match(r.stderr, /only http|not a public address/);
  }
});

test('toOklch converts sRGB with CSS Color 4 OKLab math', () => {
  assert.equal(toOklch('rgb(255, 255, 255)'), 'oklch(1 0 0)');
  assert.equal(toOklch('rgb(0, 0, 0)'), 'oklch(0 0 0)');
  assert.equal(toOklch('rgb(255, 0, 0)'), 'oklch(0.628 0.258 29.2)');
  assert.equal(toOklch('rgba(0, 0, 255, 0.5)'), 'oklch(0.452 0.313 264.1 / 0.5)');
  assert.equal(toOklch('oklch(0.5 0.1 200)'), 'oklch(0.5 0.1 200)');
  assert.equal(toOklch('color(display-p3 1 0 0)'), null);
});

test('aggregate promotes on agreement or recurrence, never on inline styles', () => {
  const row = (o) => ({ inline: false, agreed: false, sources: [], vars: [], ...o });
  const samples = [
    { page: 'a', viewport: '390x844', custom: [{ name: '--x', value: 'red', sheet: 's' }], rows: [
      row({ role: 'button', prop: 'background-color', value: 'rgb(1, 2, 3)', agreed: true, sources: ['s .b'], vars: ['--x'] }),
      row({ role: 'heading-3', prop: 'font-weight', value: '700' }),
      row({ role: 'heading-3', prop: 'font-weight', value: '700' }),
      row({ role: 'text', prop: 'color', value: 'rgb(9, 9, 9)', inline: true }),
      row({ role: 'text', prop: 'font-size', value: '13px' }),
    ] },
    { page: 'b', viewport: '390x844', custom: [], rows: [row({ role: 'heading-3', prop: 'font-weight', value: '700' })] },
  ];
  const { candidates, customProperties } = aggregate(samples);
  const find = (role, prop) => candidates.find((c) => c.role === role && c.property === prop);
  assert.equal(find('button', 'background-color').promoted, true);
  assert.equal(find('button', 'background-color').confidence, 'low');
  assert.equal(find('heading-3', 'font-weight').reason, 'recurrence');
  assert.equal(find('text', 'color').promoted, false);
  assert.equal(find('text', 'color').reason, 'inline style only');
  assert.equal(find('text', 'font-size').promoted, false);
  assert.equal(customProperties.find((c) => c.name === '--x').used, true);
});

// Needs both the package and its browser (present in the Playwright image, absent elsewhere).
let hasPlaywright = false;
try {
  const { chromium } = await import('playwright');
  hasPlaywright = existsSync(chromium.executablePath());
} catch { /* not installed */ }

test('extracts evidence from rendered pages (Playwright)', { skip: !hasPlaywright && 'playwright or its browser not installed' }, async () => {
  const fixture = (name) => readFileSync(join(here, 'fixture', name), 'utf8');
  const cdn = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/css' });
    res.end(fixture('cdn.css'));
  });
  await new Promise((r) => cdn.listen(0, '127.0.0.1', r));
  const cdnBase = `http://127.0.0.1:${cdn.address().port}`;
  const site = createServer((req, res) => {
    const name = req.url === '/' ? 'index.html' : req.url.slice(1);
    if (!['index.html', 'about.html', 'site.css'].includes(name)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': name.endsWith('.css') ? 'text/css' : 'text/html' });
    res.end(fixture(name).replaceAll('CDN/', `${cdnBase}/`));
  });
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${site.address().port}`;
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [script, '--allow-private', `${base}/`, `${base}/about.html`]);
    const out = JSON.parse(stdout);
    const find = (role, prop, value) => out.candidates.find((c) => c.role === role && c.property === prop && (!value || c.value === value));

    const btn = find('button', 'background-color', 'rgb(36, 83, 214)');
    assert.ok(btn, 'button fill sampled');
    assert.equal(btn.promoted, true);
    assert.equal(btn.confidence, 'medium');
    assert.deepEqual(btn.agreement.customProperties, ['--brand']);
    assert.match(btn.oklch, /^oklch\(/);
    assert.equal(find('button', 'border-radius', '8px').reason, 'agreement + recurrence');

    // Media query applies per viewport: both sizes agree with a loaded declaration.
    assert.equal(find('heading-1', 'font-size', '32px').reason, 'agreement');
    assert.equal(find('heading-1', 'font-size', '48px').reason, 'agreement');

    // Cross-origin stylesheet is fetched and still yields agreement.
    const h2 = find('heading-2', 'color', 'rgb(120, 20, 60)');
    assert.equal(h2.agreement.elements > 0, true);
    assert.ok(h2.agreement.sources[0].includes('cdn.css'));

    // Inherited body colour agrees through the ancestor that declares it.
    assert.equal(find('text', 'color', 'rgb(29, 35, 48)').promoted, true);

    // Browser default weight recurs without any author declaration.
    assert.equal(find('heading-3', 'font-weight', '700').reason, 'recurrence');

    // Inline one-off never promoted; third-party banner never sampled.
    assert.equal(find('text', 'color', 'rgb(0, 170, 0)').promoted, false);
    assert.equal(find('text', 'color', 'rgb(18, 52, 86)'), undefined);
    assert.equal(find('button', 'background-color', 'rgb(255, 0, 0)'), undefined);

    const props = Object.fromEntries(out.customProperties.map((c) => [c.name, c.used]));
    assert.equal(props['--brand'], true);
    assert.equal(props['--unused'], false);
    assert.deepEqual(out.basis.viewports, ['390x844', '1440x900']);
  } finally {
    site.close();
    cdn.close();
  }
});
