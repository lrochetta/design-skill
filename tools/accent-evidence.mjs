#!/usr/bin/env node
// accent-evidence.mjs: capture the accent demos in Chromium and print compact evidence as JSON.
// Dev tool for the design-skill repo. Run it on a server in the Playwright image, never locally:
//   npm i playwright@1.49.0 @axe-core/playwright && node accent-evidence.mjs docs/demos/accents
// Modes: normal (motion allowed), reduced (prefers-reduced-motion: reduce), nojs (the server strips
// every <script>, so the page runs as with scripting off while the probes can still run).
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const dir = process.argv[2] ?? 'docs/demos/accents';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const OK = ['transform', 'translate', 'scale', 'rotate', 'opacity', 'clip-path', 'filter'];
const META = ['offset', 'computed-offset', 'easing', 'composite'];
// Same list as 82 §6: properties a named accent may animate beyond the composited set.
const WAIVERS = {
  A1: ['--glow-angle'],
  A7: ['stroke-dashoffset'],
  skeleton: ['background-position', 'background-position-x', 'background-position-y'],
  'edge-fade': ['--fade-top', '--fade-bottom'],
};
const MODES = {
  normal: { reducedMotion: 'no-preference', javaScriptEnabled: true },
  reduced: { reducedMotion: 'reduce', javaScriptEnabled: true },
  nojs: { reducedMotion: 'no-preference', javaScriptEnabled: false },
};
// Interactions that make the transitions exist (a transition is only visible while it runs).
const ACTIONS = {
  '03-pointer-spotlight.html': async (p) => { await p.hover('.spot'); },
  '06-shared-element.html': async (p) => {
    await p.click('.swatch-btn'); await p.waitForTimeout(700);
    await p.click('#back'); await p.waitForTimeout(700);
  },
  '07-icon-swap.html': async (p) => { await p.click('#copy'); },
  '09-no-cls-micro.html': async (p) => { await p.click('[role="tab"]:nth-of-type(2)'); },
};

const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    if (name.includes('..')) throw new Error('bad path');
    let body = await readFile(join(dir, name));
    if (req.url.includes('nojs=1')) body = String(body).replace(/<script[\s\S]*?<\/script>/g, '');
    res.writeHead(200, { 'content-type': extname(name) === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

const probe = (page) => page.evaluate(([ok, meta, waivers]) => document.getAnimations().map((a) => {
  const el = a.effect?.target, r = el?.getBoundingClientRect();
  const kebab = (p) => (p.startsWith('--') ? p : p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
  // Chromium leaves registered custom properties out of getKeyframes(): read the @keyframes rule too.
  const fromRule = (name) => [...document.styleSheets].flatMap((s) => [...s.cssRules])
    .filter((r) => r instanceof CSSKeyframesRule && r.name === name)
    .flatMap((r) => [...r.cssRules].flatMap((k) => [...k.style]));
  const props = [...new Set((a.transitionProperty ? [a.transitionProperty]
    : a.effect.getKeyframes().flatMap(Object.keys).concat(a.animationName ? fromRule(a.animationName) : []))
    .map(kebab))].filter((p) => !meta.includes(p));
  const waived = waivers[el?.closest('[data-motion-accent]')?.dataset.motionAccent] ?? [];
  return { loop: a.effect.getTiming().iterations === Infinity,
    inView: !!r && r.bottom > 0 && r.top < innerHeight,
    essential: !!el?.closest('[data-motion-essential]'),
    off: props.filter((p) => !ok.includes(p) && !waived.includes(p)),
    named: props.filter((p) => waived.includes(p)) };
}), [OK, META, WAIVERS]);

const browser = await chromium.launch();
const files = (await readdir(dir)).filter((f) => f.endsWith('.html')).sort();
const demos = {};
for (const file of files) {
  demos[file] = {};
  for (const [mode, opts] of Object.entries(MODES)) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: opts.reducedMotion });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const page = await context.newPage();
    const errors = [], external = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    page.on('request', (r) => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:')) external.push(u); });
    const cdp = await context.newCDPSession(page);
    let cls = 0;
    cdp.on('PerformanceTimeline.timelineEventAdded', ({ event }) => {
      const s = event.layoutShiftDetails;
      if (s && !s.hadRecentInput) cls += s.value;
    });
    await cdp.send('PerformanceTimeline.enable', { eventTypes: ['layout-shift'] });
    process.stderr.write(`${file} ${mode}\n`);
    await page.goto(`${origin}/${file}${opts.javaScriptEnabled ? '' : '?nojs=1'}`, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    const seen = [...await probe(page)];
    if (opts.javaScriptEnabled && ACTIONS[file]) { await ACTIONS[file](page); await page.waitForTimeout(150); seen.push(...await probe(page)); }
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 450; y < height; y += 450) {
      await page.mouse.wheel(0, 450); await page.waitForTimeout(350); seen.push(...await probe(page));
    }
    await page.waitForTimeout(1500);
    const axe = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const end = await probe(page);
    demos[file][mode] = {
      cls: Number(cls.toFixed(4)),
      consoleErrors: errors,
      externalRequests: external,
      axeViolations: axe.violations.map((v) => `${v.id} (${v.impact}, ${v.nodes.length})`),
      unwaivedProps: [...new Set(seen.concat(end).flatMap((a) => a.off))],
      waivedPropsSeen: [...new Set(seen.concat(end).flatMap((a) => a.named))],
      loopsInViewAtRest: end.filter((a) => a.loop && a.inView && !a.essential).length,
    };
    if (file === '09-no-cls-micro.html') demos[file][mode].checks = await page.evaluate(() => ({
      valueVisible: getComputedStyle(document.querySelector('.val')).visibility === 'visible',
      skeletonShown: getComputedStyle(document.querySelector('.skel')).display !== 'none',
      sweepRunning: document.getAnimations().some((a) => a.animationName === 'skel-sweep'),
      activeTabMarked: (() => {
        const tab = document.querySelector('[aria-selected="true"]');
        const mark = document.querySelector('.tab-mark');
        return getComputedStyle(tab).backgroundColor !== 'rgba(0, 0, 0, 0)'
          || (getComputedStyle(mark).display !== 'none' && mark.style.getPropertyValue('--w') !== '');
      })(),
    }));
    await context.close();
  }
}
const version = browser.version();
await browser.close();
server.close();
// Compact output: one line per demo and mode, so a diff shows exactly what changed.
const head = {
  generated: new Date().toISOString().slice(0, 10),
  image: process.env.PW_IMAGE ?? 'unknown',
  browser: `chromium ${version}`,
  viewport: '1440x900',
  modes: { normal: 'motion allowed', reduced: 'prefers-reduced-motion: reduce', nojs: 'every <script> removed' },
  axeTags: TAGS,
};
const lines = Object.entries(demos).map(([file, modes]) => `  ${JSON.stringify(file)}: {\n`
  + Object.entries(modes).map(([m, v]) => `    ${JSON.stringify(m)}: ${JSON.stringify(v)}`).join(',\n') + '\n  }');
process.stdout.write(JSON.stringify(head, null, 1).replace(/\n}$/, ',\n "demos": {\n') + lines.join(',\n') + '\n }\n}\n');
