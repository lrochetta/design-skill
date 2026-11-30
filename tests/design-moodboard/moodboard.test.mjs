// Tests for skills/design-moodboard/scripts/moodboard.mjs. Pure Node, no browser:
//   node --test tests/design-moodboard/   (on the VPS or in CI, node:20 image)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  contrast, oklchToSrgb, parseOklch, checkSpec, renderBoard, specFromEvidence, toDesignMd, renderSheet, PAIRS, literalTiming,
} from '../../skills/design-moodboard/scripts/moodboard.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, '../../skills/design-moodboard/scripts/moodboard.mjs');
const sample = (id) => JSON.parse(readFileSync(join(here, 'sample', 'direction-' + id + '.json'), 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

test('OKLCH to sRGB and WCAG contrast match known values', () => {
  assert.equal(contrast('oklch(0 0 0)', 'oklch(1 0 0)'), 21);
  assert.equal(contrast('oklch(1 0 0)', 'oklch(1 0 0)'), 1);
  // #767676 is the classic 4.54:1 grey on white; in OKLCH it is oklch(0.5657 0 0)
  const r = contrast('oklch(0.5657 0 0)', 'oklch(1 0 0)');
  assert.ok(r >= 4.52 && r <= 4.56, 'grey 767676 ~4.54, got ' + r);
  const red = oklchToSrgb('oklch(0.628 0.2577 29.23)').rgb.map((v) => Math.round(v * 255));
  assert.deepEqual(red, [255, 0, 0]);
  assert.equal(oklchToSrgb('oklch(0.7 0.35 150)').outOfGamut, true);
  assert.equal(parseOklch('oklch(52% 0.17 262 / 50%)').alpha, 0.5);
  assert.equal(parseOklch('#2f5bd3'), null);
  // translucent text is composited over its background before the ratio
  assert.ok(contrast('oklch(0 0 0 / 0.5)', 'oklch(1 0 0)') < 4.5);
});

test('the three sample directions pass every pair, in light and dark', () => {
  for (const id of ['a', 'b', 'c']) {
    const ck = checkSpec(sample(id));
    assert.deepEqual(ck.errors, [], id);
    assert.equal(ck.pairs.length, PAIRS.length * 2, id + ' checks both themes');
    assert.ok(ck.pairs.every((p) => p.pass), id);
  }
});

test('the three samples really differ (at least 4 of 6 axes)', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(sample);
  const axes = (s) => [s.colors.primary.split(' ')[2], s.typography.display.fontFamily.split(',')[0], s.rounded.md, s.dials.density, s.dials.motion, !!s.accent];
  for (const [x, y] of [[a, b], [a, c], [b, c]]) {
    const diff = axes(x).filter((v, i) => v !== axes(y)[i]).length;
    assert.ok(diff >= 4, x.id + ' vs ' + y.id + ' differ on ' + diff + ' axes');
  }
});

test('a failing pair, a missing role or placeholder content blocks the direction', () => {
  const s = clone(sample('b'));
  s.colors['text-muted'] = 'oklch(0.75 0.01 250)';
  delete s.colors.focus;
  delete s.content.table;
  const ck = checkSpec(s);
  assert.equal(ck.ok, false);
  assert.ok(ck.errors.some((e) => e.startsWith('light: text-muted on surface')));
  assert.ok(ck.errors.some((e) => e.includes('colors.focus missing')));
  assert.ok(ck.errors.some((e) => e.includes('content.table missing')));
  const hex = clone(sample('b')); hex.colors.primary = '#2f5bd3';
  assert.ok(checkSpec(hex).errors.some((e) => e.includes('not oklch')));
});

test('accent budget: none at MOTION <= 3, reduced-motion branch, no loop, no network', () => {
  const s = clone(sample('a'));
  s.dials.motion = 3;
  assert.ok(checkSpec(s).errors.some((e) => e.includes('budget is 0 accents')));
  const t = clone(sample('c'));
  t.accent.css = '.mb-accent::before{animation:spin 2s infinite} @import url(https://x.test/a.css);';
  const errs = checkSpec(t).errors.join('\n');
  assert.match(errs, /prefers-reduced-motion/);
  assert.match(errs, /infinite/);
  assert.match(errs, /external request/);
  const u = clone(sample('c')); u.accent.slot = 'table';
  assert.ok(checkSpec(u).errors.some((e) => e.startsWith('accent.slot')));
});

test('accents follow their 43 card: catalogue id, tokens only, paint waiver on the element', async () => {
  for (const [id, card] of [['a', 'A7'], ['c', 'A1']]) {
    const s = sample(id);
    assert.equal(s.accent.id, card);
    assert.deepEqual(checkSpec(s).errors, []);
    const { html } = renderBoard(s, { baseDir: here });
    assert.match(html, new RegExp('class="[^"]*mb-accent" data-motion-accent="' + card + '"'));
    const dir = mkdtempSync(join(tmpdir(), 'mb-acc-'));
    const page = join(dir, 'board.html');
    writeFileSync(page, html);
    const { scan } = await import('../../detector/engine.mjs');
    const motion = scan([{ path: page }], { root: dir, today: '2026-12-01' }).findings
      .filter((f) => ['missing-reduced-motion', 'layout-animation', 'animation-debug-markers'].includes(f.check));
    assert.deepEqual(motion.map((f) => f.check + ': ' + f.message), [], 'detector motion findings on board ' + id);
  }
  const bad = clone(sample('c'));
  bad.accent.id = 'glow-border';
  assert.ok(checkSpec(bad).errors.some((e) => e.startsWith('accent: id')));
  for (const css of ['.mb-accent{animation:x 420ms var(--ease) 1}', '.mb-accent{transition:opacity var(--dur) cubic-bezier(.2,0,0,1)}',
    '.mb-accent{animation:x var(--dur) ease-out 300ms}']) {
    const t = clone(sample('c')); t.accent.css = '@media (prefers-reduced-motion: no-preference){' + css + '}';
    assert.ok(checkSpec(t).errors.some((e) => e.includes('PF-MOTION-TOKENS')), css);
  }
  assert.equal(literalTiming(':root{--accent-glow-turn:3600ms}.a{animation:t var(--accent-glow-turn) linear 1}'), null);
});

test('a board is self-contained, semantic, and escapes content', () => {
  const s = clone(sample('c'));
  s.voice.headline = '<script>alert(1)</script> & co';
  const { html } = renderBoard(s, { baseDir: here });
  assert.match(html, /<html lang="fr">/);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
  assert.ok(!html.includes('<script>alert'), 'content is escaped');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; co/);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  const external = html.match(/(?:src|href)=["']?(?:https?:)?\/\/|url\(\s*['"]?(?:https?:)?\/\/|@import/gi);
  assert.equal(external, null, 'no external request');
  assert.match(html, /prefers-color-scheme: dark/);
  assert.match(html, /class="mb-card mb-accent"/);
  assert.match(html, /<label for="f2">[^<]+<\/label><input id="f2"[^>]+aria-invalid="true" aria-describedby="f2-err"/);
  assert.match(html, /<th scope="col" class="num">Places<\/th>/);
  assert.match(html, /50,00\s€/); // Intl in the board's language
});

test('font stacks are quoted so a name with a digit stays valid CSS', async () => {
  const { fontStack } = await import('../../skills/design-moodboard/scripts/moodboard.mjs');
  assert.equal(fontStack('Source Sans 3, Segoe UI, sans-serif'), '"Source Sans 3", "Segoe UI", sans-serif');
  assert.equal(fontStack("'Fraunces', Georgia, serif"), '"Fraunces", "Georgia", serif');
  assert.match(renderBoard(sample('c'), { baseDir: here }).html, /\.t-body\{font-family:"Source Sans 3", "Segoe UI", sans-serif/);
});

test('a missing font file is a warning and the board still builds with the fallback', () => {
  const { html, warnings } = renderBoard(sample('b'), { baseDir: here, fontRoot: '/nonexistent' });
  assert.ok(warnings.length >= 1 && warnings[0].includes('font file not found'));
  assert.ok(!html.includes('@font-face'));
});

test('current state: promoted evidence only, missing roles shown, never a decision', () => {
  const ev = { captured: '2026-11-30T10:00:00Z', basis: { urls: ['https://example.org/'] }, candidates: [
    { role: 'page', property: 'background-color', value: 'rgb(255, 255, 255)', oklch: 'oklch(1 0 0)', promoted: true, recurrence: { elements: 6 } },
    { role: 'page', property: 'color', value: 'rgb(34, 34, 34)', oklch: 'oklch(0.264 0 0)', promoted: true, recurrence: { elements: 6 } },
    { role: 'button', property: 'background-color', value: 'rgb(200, 0, 0)', oklch: 'oklch(0.523 0.214 29.2)', promoted: false, recurrence: { elements: 1 } },
    { role: 'link', property: 'color', value: 'rgb(0, 80, 170)', oklch: 'oklch(0.453 0.155 256.6)', promoted: true, recurrence: { elements: 9 } },
    { role: 'text', property: 'font-family', value: 'Georgia, serif', promoted: true, recurrence: { elements: 12 } },
  ] };
  const s = specFromEvidence(ev, { name: 'Site actuel', lang: 'fr' });
  assert.equal(s.kind, 'current');
  assert.equal(s.colors.primary, 'oklch(0.453 0.155 256.6)', 'unpromoted button color is ignored');
  assert.equal(s.colors.focus, undefined);
  const ck = checkSpec(s);
  assert.equal(ck.ok, true, 'missing roles do not block a current-state board');
  assert.match(renderBoard(s).html, /not found/);
  assert.throws(() => toDesignMd(s));
});

test('DESIGN.md from the chosen direction follows the design-memory schema', () => {
  const md = toDesignMd(sample('a'), { product: 'Halle', date: '2026-11-30', source: 'moodboard/direction-a.json' });
  const header = md.split('\n---\n')[0];
  const top = header.split('\n').filter((l) => /^[a-z]/.test(l)).map((l) => l.split(':')[0]);
  const allowed = ['version', 'name', 'description', 'colors', 'typography', 'rounded', 'spacing', 'motion', 'components', 'omitted'];
  assert.deepEqual(top.filter((k) => !allowed.includes(k)), []);
  assert.equal(new Set(top).size, top.length, 'each top-level key once');
  assert.match(header, /^---\nversion: alpha\nname: "Halle"/);
  assert.match(header, /  primary: "oklch\(0\.43 0\.1 152\)"/);
  assert.match(header, /  dark:\n    surface: "oklch/);
  const order = ['## Overview', '## Colors', '## Typography', '## Layout', '## Shapes', '## Motion', '## Voice & Content Strategy', '## Components', "## Do's and Don'ts", '## Evidence'];
  const idx = order.map((h) => md.indexOf(h));
  assert.ok(idx.every((i) => i > 0) && idx.every((v, i) => i === 0 || v > idx[i - 1]), 'canonical section order');
  // every header token has exactly one ledger row
  const tokens = [];
  let group = null, sub = null;
  for (const l of header.split('\n').slice(1)) {
    const m0 = l.match(/^([a-z]+):\s*$/); if (m0) { group = m0[1]; sub = null; continue; }
    if (/^[a-z]/.test(l)) { group = null; continue; }
    const m1 = l.match(/^  ([\w-]+):\s*(.*)$/);
    if (m1 && group && group !== 'components') { if (m1[2] === '') sub = m1[1]; else { sub = null; tokens.push(group + '.' + m1[1]); } if (m1[2] === '' && group !== 'colors') tokens.push(group + '.' + m1[1]); continue; }
    const m2 = l.match(/^    ([\w-]+):/);
    if (m2 && group === 'colors' && sub === 'dark') tokens.push('colors.dark.' + m2[1]);
  }
  const rows = md.split('## Evidence')[1].split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Token')).map((l) => l.split('|')[1].trim());
  for (const t of tokens) assert.equal(rows.filter((r) => r === t).length, 1, 'one ledger row for ' + t);
  assert.match(md, /Mode: decided \(moodboard\)/);
  assert.match(header, /omitted:\n  - section: Elevation & Depth/, 'a flat direction lists the missing section');
  assert.ok(!md.includes('## Elevation & Depth'));
  assert.ok(rows.length >= tokens.length);
});

test('contact sheet lists every board and capture, current state first', () => {
  const html = renderSheet([{ id: 'current', kind: 'current', name: 'Now', pairs: [] }, { id: 'a', name: 'A', differs: 'x', pairs: [{ pass: true }] }], 'captures');
  assert.match(html, /Current<\/span><b>Now/);
  assert.match(html, /src="captures\/a\/desktop-dark\.png"/);
  assert.equal((html.match(/<img /g) || []).length, 10);
});

test('CLI: build writes boards, check exits 2 on a failing spec', () => {
  const out = mkdtempSync(join(tmpdir(), 'mb-'));
  execFileSync(process.execPath, [script, 'build', ...['a', 'b', 'c'].map((id) => join(here, 'sample', 'direction-' + id + '.json')), '--out', out]);
  assert.deepEqual(readdirSync(out).filter((f) => f.endsWith('.html')).sort(), ['a.html', 'b.html', 'c.html']);
  const bad = join(out, 'bad.json');
  const s = clone(sample('b')); s.colors.primary = 'oklch(0.8 0.05 245)';
  execFileSync(process.execPath, ['-e', 'require("fs").writeFileSync(process.argv[1], process.argv[2])', bad, JSON.stringify(s)]);
  let code = 0;
  try { execFileSync(process.execPath, [script, 'check', bad], { stdio: 'pipe' }); } catch (e) { code = e.status; }
  assert.equal(code, 2);
});
