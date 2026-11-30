#!/usr/bin/env node
// Runs skills/design/scripts/visual-capture.mjs on each fixture and checks the flags it raises.
// Runs inside the official Playwright image (see run-docker.sh), never on a laptop.
//   node tests/visual-check/run.mjs <path to visual-capture.mjs> [scratch dir]
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = process.argv[2];
const scratch = process.argv[3] || '/tmp/atelier-visual-check';
if (!script) { console.error('usage: run.mjs <visual-capture.mjs> [scratch dir]'); process.exit(1); }

const has = (r, rule, where) => r.flags.some((f) => f.rule === rule && (!where || f.where.includes(where)));
const still = (r) => r.captures.filter((c) => c.mode === 'still-frame');
const whys = (r) => new Set(still(r).flatMap((c) => c.hero.hiddenText.map((h) => h.why)));
const noStill = (r) => !has(r, '84:still-frame');
const noContrast = (r) => !has(r, 'WCAG 1.4.3');
const eyes = (r) => still(r).every((c) => c.hero.needsEyes.length > 0);

const cases = [
  ['good.html', [], {
    'no flag at all': (r) => r.flags.length === 0,
    'nothing hidden at rest (sr-only text and a closed menu ignored)': (r) => whys(r).size === 0,
    'focus walk reached the controls': (r) => r.focus.every((f) => f.stops >= 4),
  }],
  ['gradient-hero.html', ['--viewports', 'desktop'], {
    'text on a gradient is not "hidden at rest"': noStill,
    'no contrast flag': noContrast,
    'hero text listed as needs eyes': eyes,
  }],
  ['photo-hero.html', ['--viewports', 'desktop'], {
    'text on a photo is not "hidden at rest"': noStill,
    'no contrast flag': noContrast,
    'hero text listed as needs eyes': eyes,
    'a page with no control raises no keyboard flag': (r) => r.flags.length === 0,
  }],
  ['autoalpha.html', ['--viewports', 'desktop', '--checks', 'none'], {
    'opacity 0 caught': (r) => whys(r).has('opacity'),
    'visibility hidden caught': (r) => whys(r).has('visibility'),
  }],
  ['scale0.html', ['--viewports', 'desktop', '--checks', 'none'], {
    'scale(0) caught': (r) => whys(r).has('scaled to zero'),
  }],
  ['fade-in.html', ['--viewports', 'desktop', '--checks', 'none', '--settle', '1500'], {
    'fade-in caught': (r) => whys(r).has('opacity'),
    'mask and clip-path reveals caught': (r) => whys(r).has('clipped'),
    'animated captures read fine': noContrast,
  }],
  ['focus-sticky.html', ['--viewports', 'desktop', '--checks', 'focus'], {
    'focus hidden under the sticky header (2.4.11)': (r) => has(r, 'WCAG 2.4.11'),
    'removed focus style caught (2.4.7)': (r) => r.focus[0].noIndicator.some((s) => s.el.includes('bare')),
    'skip link that stays off-screen caught (2.4.7)': (r) => r.focus[0].offscreen.some((s) => s.el.includes('skip')),
    'focus captures written': (r) => r.focus[0].walk.some((s) => s.file),
  }],
  ['overflow-320.html', ['--viewports', 'mobile', '--checks', 'reflow'], {
    'horizontal scroll at 320 caught (1.4.10)': (r) => has(r, 'WCAG 1.4.10'),
    'offending element named': (r) => r.reflow.offenders.some((o) => o.el.includes('wide')),
    'no horizontal scroll at 390': (r) => !has(r, '84:h-scroll'),
  }],
  ['zoom-clip.html', ['--viewports', 'desktop', '--checks', 'zoom'], {
    'text clipped at 200 % caught (1.4.4)': (r) => has(r, 'WCAG 1.4.4'),
    'both clipped boxes named': (r) => r.zoom[0].clipped.length >= 2,
  }],
];

let failed = 0; const rows = [];
for (const [fixture, extra, expect] of cases) {
  const out = join(scratch, fixture.replace('.html', ''));
  rmSync(out, { recursive: true, force: true });
  const t0 = Date.now();
  const run = spawnSync(process.execPath, [script, join(here, 'fixtures', fixture), '--out', out, '--no-fail', '--settle', '300', ...extra], { encoding: 'utf8' });
  const ms = Date.now() - t0;
  if (run.status !== 0) { failed++; rows.push(['FAIL', fixture, 'script exit ' + run.status + ': ' + (run.stderr || run.stdout).trim().split('\n').at(-1)]); continue; }
  const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
  for (const [label, check] of Object.entries(expect)) {
    let ok = false, note = ''; try { ok = !!check(report); } catch (e) { note = ' (' + e.message + ')'; }
    if (!ok) failed++;
    rows.push([ok ? 'ok  ' : 'FAIL', fixture, label + note]);
  }
  rows.push(['    ', fixture, (ms / 1000).toFixed(1) + ' s; flags: ' + (report.flags.map((f) => f.rule + ' ' + f.where).join(', ') || 'none')]);
}
for (const r of rows) console.log(r.join('  '));
console.log('\n' + (failed ? failed + ' expectation(s) failed' : 'all expectations met'));
process.exitCode = failed ? 1 : 0;
