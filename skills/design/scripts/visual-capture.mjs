#!/usr/bin/env node
// Atelier visual check: render a page in real browsers and capture the evidence that
// references/84-visual-check.md asks for. Runs on a server or in CI (Docker image
// mcr.microsoft.com/playwright), never assumed on a laptop. One dependency: playwright.
//
//   node visual-capture.mjs <url|file.html> [--out dir] [--hero css] [--settle ms] [--no-fail]
//
// Writes PNGs + report.json to --out and prints a summary. Exit code 2 when a mechanical flag
// is raised (console error, failed request, CLS > 0.1, horizontal scroll, low contrast,
// hero hidden at rest), 1 on a crash, 0 otherwise. --no-fail always exits 0 after a run.

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('playwright not found. Install it next to this script (same version as the Docker image tag).');
  process.exit(1);
}

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i === -1 ? d : args[i + 1]; };
const valued = new Set(['--out', '--hero', '--settle']);
const input = args.find((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
if (!input) { console.error('usage: visual-capture.mjs <url|file.html> [--out dir] [--hero css] [--settle ms] [--no-fail]'); process.exit(1); }
const target = /^(https?|file):/.test(input) ? input : pathToFileURL(resolve(input)).href;
const out = resolve(opt('--out', '.atelier/captures'));
const heroSel = opt('--hero', null);
const settle = Number(opt('--settle', 1200));
mkdirSync(out, { recursive: true });

const VIEWPORTS = {
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } },
};
const MODES = {
  light: { colorScheme: 'light', reducedMotion: 'no-preference' },
  dark: { colorScheme: 'dark', reducedMotion: 'no-preference' },
  reduced: { colorScheme: 'light', reducedMotion: 'reduce' },
};

// Runs in the page before its own scripts: records layout shifts and the LCP candidate.
// hadRecentInput is ignored: this run sends no input, and Chromium's mobile emulation sets it
// on every shift, which would hide them all.
function observe() {
  const m = (window.__atelier = { shifts: [], lcp: null });
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) m.shifts.push([e.startTime, e.value]); })
      .observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { const e = l.getEntries().at(-1); if (e) m.lcp = { t: Math.round(e.startTime), el: e.element ? e.element.tagName.toLowerCase() : null }; })
      .observe({ type: 'largest-contentful-paint', buffered: true });
  } catch { /* engine without these entry types: metrics stay empty */ }
}

// Still frame: no CSS animation or transition may run, ever, from the first paint.
function freeze() {
  const css = '*,*::before,*::after{animation:none!important;transition:none!important}';
  const add = () => { const s = document.createElement('style'); s.textContent = css; document.documentElement.append(s); };
  if (document.documentElement) add(); else document.addEventListener('readystatechange', add, { once: true });
}

// Measures in the page: CLS (largest session window), h-scroll, rendered contrast, hidden hero text.
function measure(heroSel) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList[0] ? '.' + el.classList[0] : '');
  const shown = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden'; };
  const opacity = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };

  // Background under an element: composite ancestor backgrounds over the canvas colour.
  const darkCanvas = getComputedStyle(document.documentElement).colorScheme.includes('dark') && matchMedia('(prefers-color-scheme: dark)').matches;
  const canvasBg = rgba(darkCanvas ? 'rgb(18 18 18)' : '#fff');
  const backdrop = (el) => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none') return null; // image or gradient: needs eyes, not maths
      const c = rgba(s.backgroundColor); if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    return layers.reverse().reduce((acc, c) => over(c, acc), canvasBg);
  };

  const texts = [...document.body.querySelectorAll('*')].filter((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && shown(el)).slice(0, 3000);
  const low = []; let unknown = 0;
  for (const el of texts) {
    const s = getComputedStyle(el); const bg = backdrop(el);
    if (!bg) { unknown++; continue; }
    const fg = rgba(s.color); const o = opacity(el);
    if (o < 0.1) continue; // invisible at rest: reported by the still-frame check, not as contrast
    fg[3] *= o;
    const size = parseFloat(s.fontSize); const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    const r = ratio(over(fg, bg), bg); const min = large ? 3 : 4.5;
    if (r < min) low.push({ el: name(el), text: el.textContent.trim().slice(0, 40), ratio: Math.round(r * 100) / 100, min });
  }

  let cls = 0, win = 0, start = -1, last = -1;
  for (const [t, v] of window.__atelier?.shifts || []) {
    if (t - last > 1000 || t - start > 5000) { win = 0; start = t; }
    win += v; last = t; cls = Math.max(cls, win);
  }

  const hero = heroSel ? document.querySelector(heroSel) : null;
  const box = hero ? hero.getBoundingClientRect() : { top: 0, left: 0, bottom: innerHeight, right: innerWidth };
  const hidden = texts.filter((el) => { const r = el.getBoundingClientRect(); return r.top < box.bottom && r.bottom > box.top && r.left < box.right && r.right > box.left; })
    .filter((el) => opacity(el) < 0.1 || ratio(rgba(getComputedStyle(el).color), backdrop(el) || canvasBg) < 1.5)
    .map((el) => ({ el: name(el), text: el.textContent.trim().slice(0, 40) }));
  const root = getComputedStyle(document.body);
  return {
    cls: Math.round(cls * 1000) / 1000, lcp: window.__atelier?.lcp || null,
    hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    colors: { background: root.backgroundColor, text: root.color },
    lowContrast: low.slice(0, 25), lowContrastCount: low.length, contrastNeedsEyes: unknown,
    hero: { found: heroSel ? !!hero : null, clip: hero && box.width > 0 && box.height > 0 ? { x: box.left + scrollX, y: box.top + scrollY, width: box.width, height: box.height } : null, hiddenText: hidden.slice(0, 25) },
    heading: !!document.querySelector('h1'),
  };
}

async function shoot(browser, vp, mode, still) {
  const ctx = await browser.newContext({ ...VIEWPORTS[vp], ...MODES[mode] });
  const page = await ctx.newPage();
  const consoleErrors = [], failed = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => consoleErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', (r) => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url() + ' ' + r.status()); });
  await page.addInitScript(observe);
  if (still) await page.addInitScript(freeze);
  await page.goto(target, { waitUntil: 'load', timeout: 45000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(settle); // late content lands while the page sits at the top, as for a visitor
  if (!still) { // walk the page once so lazy content and scroll-triggered shifts happen
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
  } else {
    await page.evaluate(() => document.getAnimations().forEach((a) => a.cancel())); // script-driven motion too
  }
  await page.waitForTimeout(300);
  const m = await page.evaluate(measure, heroSel);
  const base = vp + '-' + (still ? 'still' : mode);
  const files = [join(out, base + '.png')];
  if (still && m.hero.clip) await page.screenshot({ path: files[0], clip: m.hero.clip, caret: 'hide' });
  else await page.screenshot({ path: files[0], caret: 'hide' });
  if (!still && mode === 'light') { files.push(join(out, base + '-full.png')); await page.screenshot({ path: files[1], fullPage: true, caret: 'hide' }); }
  await ctx.close();
  return { name: base, viewport: vp, mode: still ? 'still-frame' : mode, files, consoleErrors, failedRequests: failed, ...m };
}

const browser = await chromium.launch();
const captures = [];
try {
  for (const vp of Object.keys(VIEWPORTS)) {
    for (const mode of Object.keys(MODES)) captures.push(await shoot(browser, vp, mode, false));
    captures.push(await shoot(browser, vp, 'reduced', true));
  }
} catch (e) { console.error('capture failed:', e.message); await browser.close(); process.exit(1); }
const version = browser.version();
await browser.close();

const flags = [];
for (const c of captures) {
  const f = (k, d) => flags.push(c.name + ': ' + k + (d ? ' (' + d + ')' : ''));
  if (c.consoleErrors.length) f('console errors', c.consoleErrors.length);
  if (c.failedRequests.length) f('failed requests', c.failedRequests.length);
  if (c.mode !== 'still-frame' && c.cls > 0.1) f('CLS above 0.1', c.cls);
  if (c.hScroll) f('horizontal scroll');
  if (c.lowContrastCount) f('text below contrast minimum', c.lowContrastCount);
  if (c.mode === 'still-frame' && c.hero.hiddenText.length) f('hero text hidden at rest', c.hero.hiddenText.length);
  if (c.mode === 'still-frame' && heroSel && !c.hero.found) f('hero selector matched nothing', heroSel);
}
const report = { target, date: new Date().toISOString(), browser: 'chromium ' + version, captures, flags };
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log('Atelier visual check: ' + target + '\n');
for (const c of captures) console.log([c.name.padEnd(16), 'cls ' + c.cls, 'lcp ' + (c.lcp ? c.lcp.t + 'ms ' + c.lcp.el : '-'), 'console ' + c.consoleErrors.length, 'contrast ' + c.lowContrastCount + (c.contrastNeedsEyes ? '/+' + c.contrastNeedsEyes + ' eyes' : '')].join('  '));
console.log('\n' + (flags.length ? 'FLAGS\n- ' + flags.join('\n- ') : 'No mechanical flag.') + '\nCaptures and report.json in ' + out);
process.exitCode = flags.length && !args.includes('--no-fail') ? 2 : 0;
