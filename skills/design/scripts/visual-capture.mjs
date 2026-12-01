#!/usr/bin/env node
// Atelier visual check: render a page in a real browser and collect the evidence that
// references/84-visual-check.md asks for. Runs wherever the project allows code to run (local
// Playwright, the Docker image mcr.microsoft.com/playwright, CI). One dependency: playwright.
//
//   node visual-capture.mjs <url|file.html> [options]
//
//   --out <dir>          captures + report.json (default .atelier/captures)
//   --viewports <list>   mobile, desktop or WIDTHxHEIGHT, comma-separated (default mobile,desktop)
//   --checks <list>      extra checks: focus, reflow, zoom, or none (default focus,reflow,zoom)
//   --hero <css>         hero region for the still-frame test (default: the first screen)
//   --settle <ms>        wait after load before measuring (default 1200)
//   --tabs <n>           focus walk length (default 60); --focus-shots <n> focus captures (default 12)
//   --no-fail            exit 0 even when a flag is raised
//
// Exit code 2 when a flag is raised, 1 on a crash, 0 otherwise. Every flag carries a rule id;
// the reviewer assigns the priority with 52-review-evidence.md section 5.

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('playwright not found. Install it next to this script (same version as the Docker image tag).');
  process.exit(1);
}

const args = process.argv.slice(2);
const valued = new Set(['--out', '--hero', '--settle', '--viewports', '--checks', '--tabs', '--focus-shots']);
const opt = (k, d) => { const i = args.indexOf(k); return i === -1 ? d : args[i + 1]; };
const input = args.find((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
if (!input || args.includes('--help')) {
  console.error('usage: visual-capture.mjs <url|file.html> [--out dir] [--viewports mobile,desktop,WxH] [--checks focus,reflow,zoom|none] [--hero css] [--settle ms] [--tabs n] [--focus-shots n] [--no-fail]');
  process.exit(input ? 0 : 1);
}
const target = /^(https?|file):/.test(input) ? input : pathToFileURL(resolve(input)).href;
const out = resolve(opt('--out', '.atelier/captures'));
const heroSel = opt('--hero', null);
const settle = Number(opt('--settle', 1200));
const tabs = Number(opt('--tabs', 60));
const focusShots = Number(opt('--focus-shots', 12));
const checks = new Set(opt('--checks', 'focus,reflow,zoom').split(',').map((s) => s.trim()).filter((s) => s && s !== 'none'));
mkdirSync(out, { recursive: true });

const NAMED = {
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 } },
};
const VIEWPORTS = {};
for (const v of opt('--viewports', 'mobile,desktop').split(',').map((s) => s.trim()).filter(Boolean)) {
  const m = /^(\d+)x(\d+)$/.exec(v);
  if (NAMED[v]) VIEWPORTS[v] = NAMED[v];
  else if (m) VIEWPORTS[v] = { viewport: { width: Number(m[1]), height: Number(m[2]) } };
  else { console.error('unknown viewport: ' + v); process.exit(1); }
}
const MODES = {
  light: { colorScheme: 'light', reducedMotion: 'no-preference' },
  dark: { colorScheme: 'dark', reducedMotion: 'no-preference' },
  reduced: { colorScheme: 'light', reducedMotion: 'reduce' },
};

// Runs in the page before its own scripts: records layout shifts and the LCP candidate.
// hadRecentInput is ignored: this run sends no input before measuring, and Chromium's mobile
// emulation sets it on every shift, which would hide them all.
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

// Shared page helpers, installed once per page (functions passed to evaluate must be self-contained).
function helpers() {
  if (window.__at) return;
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList[0] ? '.' + el.classList[0] : '');
  const label = (el) => (el.innerText || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const opacity = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const meet = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
  const all = [...document.body.querySelectorAll('*')];
  const MEDIA = /^(IMG|PICTURE|VIDEO|CANVAS|IFRAME|OBJECT|EMBED|svg)$/;
  const media = all.filter((n) => MEDIA.test(n.tagName) || getComputedStyle(n).backgroundImage !== 'none');
  const darkCanvas = getComputedStyle(document.documentElement).colorScheme.includes('dark') && matchMedia('(prefers-color-scheme: dark)').matches;
  const canvasBg = rgba(darkCanvas ? 'rgb(18 18 18)' : '#fff');
  // Solid colour under the text, or null when an image, a gradient, a media element or
  // gradient-clipped text is involved: those need eyes on a capture, not arithmetic.
  const backdrop = (el) => {
    const layers = []; let floor = null;
    for (let n = el, k = 0; n; n = n.parentElement, k++) {
      const s = getComputedStyle(n);
      if (k < 4 && (s.backgroundClip === 'text' || s.webkitBackgroundClip === 'text')) return null;
      if (s.backgroundImage !== 'none') return null;
      const c = rgba(s.backgroundColor); if (c[3] > 0) layers.push(c);
      if (c[3] === 1) { floor = n; break; }
    }
    const r = el.getBoundingClientRect(); const area = Math.max(r.width * r.height, 1);
    for (const m of media) {
      if (m === el || el.contains(m) || m.contains(el) || (floor && !floor.contains(m))) continue;
      const b = m.getBoundingClientRect();
      const w = Math.min(r.right, b.right) - Math.max(r.left, b.left), h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
      if (w > 0 && h > 0 && (w * h) / area >= 0.25) return null;
    }
    return layers.reverse().reduce((acc, c) => over(c, acc), canvasBg);
  };
  const fg = (el) => { const s = getComputedStyle(el); const c = rgba(s.webkitTextFillColor || s.color); c[3] *= opacity(el); return c; };
  window.__at = { rgba, over, ratio, name, label, ownText, opacity, meet, all, backdrop, fg };
}

// Contrast, CLS, h-scroll, and what the first screen (or --hero) shows at rest.
function measure(heroSel) {
  const { ratio, over, name, ownText, opacity, meet, all, backdrop, fg } = window.__at;
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
  const texts = all.filter((el) => ownText(el) && shown(el)).slice(0, 3000);
  const low = []; let eyes = 0;
  for (const el of texts) {
    const s = getComputedStyle(el); const bg = backdrop(el);
    if (!bg) { eyes++; continue; }
    if (opacity(el) < 0.1) continue; // invisible at rest: the still-frame test reports it
    const size = parseFloat(s.fontSize); const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    const r = ratio(over(fg(el), bg), bg); const min = large ? 3 : 4.5;
    if (r < min) low.push({ el: name(el), text: el.textContent.trim().slice(0, 40), ratio: Math.round(r * 100) / 100, min });
  }

  let cls = 0, win = 0, start = -1, last = -1;
  for (const [t, v] of window.__atelier?.shifts || []) {
    if (t - last > 1000 || t - start > 5000) { win = 0; start = t; }
    win += v; last = t; cls = Math.max(cls, win);
  }

  // Hidden at rest: opacity ~0, visibility hidden, collapsed by a transform, clipped away, or
  // painted in the colour of a solid backdrop. Text over an image or gradient is "needs eyes".
  // Closed menus, dialogs, popovers and aria-hidden or visually-hidden (1 px) text are skipped.
  const hero = heroSel ? document.querySelector(heroSel) : null;
  const box = hero ? hero.getBoundingClientRect() : { top: 0, left: 0, bottom: innerHeight, right: innerWidth, width: innerWidth, height: innerHeight };
  const SKIP = 'nav,[role=menu],[role=menubar],[role=listbox],[role=tooltip],[role=dialog],dialog,[popover],[aria-hidden="true"],[hidden],[inert],details:not([open])>:not(summary)';
  const inBox = (r) => r.width < 1 || r.height < 1 ? r.left >= box.left && r.left <= box.right && r.top >= box.top && r.top <= box.bottom : meet(r, box);
  const insetGone = (n, s) => {
    const m = /^inset\(([^)]*?)(?:\sround[^)]*)?\)/.exec(s.clipPath); const b = n.getBoundingClientRect();
    if (/^circle\(0(px|%)?[\s)]/.test(s.clipPath)) return true;
    if (!m) return false;
    const v = m[1].trim().split(/\s+/); const [t, r = t, bo = t, l = r] = v;
    const px = (x, d) => x.endsWith('%') ? (parseFloat(x) / 100) * d : parseFloat(x) || 0;
    const w = n.offsetWidth || b.width, h = n.offsetHeight || b.height;
    return px(t, h) + px(bo, h) >= h - 0.5 || px(l, w) + px(r, w) >= w - 0.5;
  };
  const why = (el) => {
    if (el.offsetWidth <= 1 && el.offsetHeight <= 1) return null; // visually-hidden utility or empty
    const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (opacity(el) < 0.1) return 'opacity';
    if (s.visibility === 'hidden') return 'visibility';
    if ((r.width < 1 || r.height < 1) && el.offsetWidth > 1 && el.offsetHeight > 1) return 'scaled to zero';
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const ns = getComputedStyle(n);
      if (ns.clipPath !== 'none' && insetGone(n, ns)) return 'clipped';
      if (/^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(ns.clip)) return 'clipped';
      if (n !== el && /hidden|clip/.test(ns.overflowX + ns.overflowY) && !meet(r, n.getBoundingClientRect()) && r.width >= 1) return 'clipped';
    }
    const bg = backdrop(el);
    if (!bg) return 'eyes';
    if (ratio(over(fg(el), bg), bg) < 1.1) return 'same colour as backdrop';
    return null;
  };
  const hidden = [], heroEyes = [];
  for (const el of all) {
    if (!ownText(el) || el.closest(SKIP) || !el.getClientRects().length || !inBox(el.getBoundingClientRect())) continue;
    const w = why(el); if (!w) continue;
    const item = { el: name(el), text: el.textContent.trim().slice(0, 40) };
    if (w === 'eyes') heroEyes.push(item); else hidden.push({ ...item, why: w });
  }
  const root = getComputedStyle(document.body);
  return {
    cls: Math.round(cls * 1000) / 1000, lcp: window.__atelier?.lcp || null,
    hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    colors: { background: root.backgroundColor, text: root.color },
    lowContrast: low.slice(0, 25), lowContrastCount: low.length, contrastNeedsEyes: eyes,
    hero: { found: heroSel ? !!hero : null, clip: hero && box.width > 0 && box.height > 0 ? { x: box.left, y: box.top, width: box.width, height: box.height } : null, hiddenText: hidden.slice(0, 25), needsEyes: heroEyes.slice(0, 25) },
    heading: !!document.querySelector('h1'),
  };
}

async function open(browser, ctxOpts, still) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const log = { consoleErrors: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => log.consoleErrors.push(String(e).slice(0, 300)));
  page.on('requestfailed', (r) => log.failedRequests.push(r.url().slice(0, 200) + ' ' + (r.failure()?.errorText || '')));
  page.on('response', (r) => { if (r.status() >= 400) log.failedRequests.push(r.url().slice(0, 200) + ' ' + r.status()); });
  await page.addInitScript(observe);
  if (still) await page.addInitScript(freeze);
  await page.goto(target, { waitUntil: 'load', timeout: 45000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(settle); // late content lands while the page sits at the top, as for a visitor
  return { ctx, page, log };
}

async function shoot(browser, vp, mode, still) {
  const { ctx, page, log } = await open(browser, { ...VIEWPORTS[vp], ...MODES[mode] }, still);
  if (!still) { // walk the page once so lazy content and scroll-triggered shifts happen
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
  } else {
    await page.evaluate(() => document.getAnimations().forEach((a) => a.cancel())); // script-driven motion too
  }
  await page.waitForTimeout(300);
  await page.evaluate(helpers);
  const m = await page.evaluate(measure, heroSel);
  const base = vp + '-' + (still ? 'still' : mode);
  const files = [join(out, base + '.png')];
  if (still && m.hero.clip) await page.screenshot({ path: files[0], clip: m.hero.clip, caret: 'hide' });
  else await page.screenshot({ path: files[0], caret: 'hide' });
  if (!still && mode === 'light') { files.push(join(out, base + '-full.png')); await page.screenshot({ path: files[1], fullPage: true, caret: 'hide' }); }
  await ctx.close();
  return { name: base, viewport: vp, mode: still ? 'still-frame' : mode, files, ...log, ...m };
}

// Keyboard walk: Tab forward, then Shift+Tab back, recording at each stop whether the focus
// indicator changes anything visible and whether author content (a sticky header, a cookie bar)
// covers the focused element.
function focusBaseline() {
  const sel = 'a[href],button,input,select,textarea,summary,iframe,[tabindex],[contenteditable=""],[contenteditable=true]';
  const props = (el) => {
    const s = getComputedStyle(el), a = getComputedStyle(el, '::after'), b = getComputedStyle(el, '::before');
    const ring = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && window.__at.rgba(s.outlineColor)[3] > 0 ? s.outlineStyle + s.outlineWidth + s.outlineColor : '';
    return [ring, s.boxShadow, s.borderTopColor, s.borderBottomColor, s.borderLeftColor, s.borderTopWidth, s.backgroundColor, s.color, s.textDecorationLine, s.transform,
      a.content, a.boxShadow, a.opacity, a.backgroundColor, b.content, b.boxShadow, b.opacity, b.backgroundColor,
      el.parentElement ? getComputedStyle(el.parentElement).boxShadow + getComputedStyle(el.parentElement).outlineStyle : ''].join('|');
  };
  const base = new Map(); for (const el of document.querySelectorAll(sel)) base.set(el, props(el));
  window.__focus = { base, props };
  return base.size;
}
function focusStop() {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const { name, label } = window.__at; const { base, props } = window.__focus;
  const r = el.getBoundingClientRect();
  const before = base.get(el);
  const changed = before === undefined ? null : before !== props(el);
  const pts = [[0.5, 0.5], [0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]].map(([fx, fy]) => [r.left + r.width * fx, r.top + r.height * fy]);
  const inView = pts.filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
  const covered = inView.filter(([x, y]) => { const h = document.elementFromPoint(x, y); return h && h !== el && !el.contains(h) && !h.contains(el); });
  const where = r.width < 1 && r.height < 1 ? 'no box' : !inView.length ? 'off-screen' : covered.length === inView.length ? 'fully covered' : covered.length ? 'partly covered' : 'clear';
  const cover = covered.length ? name(document.elementFromPoint(...covered[0])) : null;
  return { el: name(el), text: label(el), docY: Math.round(r.top + scrollY), indicatorChange: changed, where, cover, clip: { x: Math.max(r.left - 12, 0), y: Math.max(r.top - 12, 0), width: Math.min(r.width + 24, innerWidth), height: Math.min(r.height + 24, innerHeight) } };
}
async function focusWalk(browser, vp) {
  const { ctx, page, log } = await open(browser, { ...VIEWPORTS[vp], ...MODES.light }, false);
  await page.evaluate(helpers);
  const focusable = await page.evaluate(focusBaseline);
  const stops = []; let shots = 0;
  for (const key of ['Tab', 'Shift+Tab']) {
    let first = null, lastKey = null, got = 0, empty = 0;
    for (let i = 0; i < tabs; i++) {
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
      const s = await page.evaluate(focusStop);
      if (!s) { if (got || ++empty > 2) break; continue; } // focus left the page: end of this direction
      const id = s.el + '|' + s.text + '|' + s.docY;
      if (id === first || id === lastKey) break; // wrapped around, or stuck (a trap)
      first ??= id; lastKey = id; got++;
      s.direction = key;
      if (shots < focusShots || s.where !== 'clear' || s.indicatorChange === false) {
        s.file = join(out, vp + '-focus-' + String(stops.length + 1).padStart(2, '0') + '.png');
        await page.screenshot({ path: s.file, clip: s.clip, caret: 'hide' }).catch(() => { s.file = null; });
        shots++;
      }
      delete s.clip; delete s.docY; stops.push(s);
    }
  }
  await ctx.close();
  const seen = new Map(); for (const s of stops) { const k = s.el + '|' + s.text; if (!seen.has(k) || s.where !== 'clear') seen.set(k, s); }
  const uniq = [...seen.values()];
  return {
    viewport: vp, focusable, stops: stops.length, consoleErrors: log.consoleErrors,
    noIndicator: uniq.filter((s) => s.indicatorChange === false),
    obscured: uniq.filter((s) => s.where === 'fully covered'),
    offscreen: uniq.filter((s) => s.where === 'off-screen'),
    partlyCovered: uniq.filter((s) => s.where === 'partly covered'),
    walk: stops,
  };
}

// Reflow: 320 CSS px wide (WCAG 1.4.10), no mobile emulation, no horizontal scroll allowed.
function overflowers() {
  const { name } = window.__at; const W = document.documentElement.clientWidth; const res = [];
  const scrolls = (n) => { for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(s.overflowX)) return true; } return false; };
  for (const el of window.__at.all) {
    const r = el.getBoundingClientRect();
    if (r.right <= W + 1 || r.width < 1 || scrolls(el)) continue;
    const p = el.parentElement; if (p && p !== document.body && p.getBoundingClientRect().right > W + 1 && !scrolls(p)) continue;
    res.push({ el: name(el), right: Math.round(r.right) });
    if (res.length >= 10) break;
  }
  return { hScroll: document.documentElement.scrollWidth > W, scrollWidth: document.documentElement.scrollWidth, width: W, offenders: res };
}
async function reflow(browser) {
  const { ctx, page } = await open(browser, { viewport: { width: 320, height: 640 }, ...MODES.light }, false);
  await page.evaluate(helpers);
  const r = await page.evaluate(overflowers);
  r.file = join(out, 'reflow-320.png'); await page.screenshot({ path: r.file, fullPage: true, caret: 'hide' });
  await ctx.close(); return r;
}

// Text at 200 % (WCAG 1.4.4): double the root font size, then list text that becomes clipped or
// truncated and was not before, and text that did not grow (sized in px).
function clippedNow() {
  const { name, ownText, all, meet } = window.__at; const res = new Map();
  for (const el of all) {
    if (!ownText(el) || el.offsetWidth <= 1) continue;
    const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    let cut = (/hidden|clip/.test(s.overflowX + s.overflowY) || s.textOverflow === 'ellipsis') && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
    for (let p = el.parentElement; !cut && p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p); if (!/hidden|clip/.test(ps.overflowX + ps.overflowY)) continue;
      const b = p.getBoundingClientRect(); cut = r.bottom > b.bottom + 1 || r.right > b.right + 1 || !meet(r, b);
    }
    if (cut) res.set(el, name(el) + ' "' + el.textContent.trim().slice(0, 30) + '"');
  }
  return res;
}
async function zoom(browser, vp) {
  const { ctx, page } = await open(browser, { ...VIEWPORTS[vp], ...MODES.light }, false);
  await page.evaluate(helpers);
  await page.evaluate('window.__clipped = ' + clippedNow.toString()); // CDP evaluation: no page CSP involved
  const r = await page.evaluate(async () => {
    const clipped = window.__clipped;
    const before = clipped(); const { all, ownText, name } = window.__at;
    const size0 = new Map(all.filter(ownText).map((el) => [el, parseFloat(getComputedStyle(el).fontSize)]));
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
    document.documentElement.style.setProperty('font-size', root * 2 + 'px', 'important');
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const after = clipped();
    const fixed = [...size0].filter(([el, s]) => el.offsetWidth > 1 && parseFloat(getComputedStyle(el).fontSize) < s * 1.5).map(([el]) => name(el));
    return { clipped: [...after].filter(([el]) => !before.has(el)).map(([, v]) => v).slice(0, 15), fixedPx: [...new Set(fixed)].slice(0, 15), fixedPxCount: fixed.length };
  });
  r.viewport = vp; r.file = join(out, vp + '-zoom200.png');
  await page.screenshot({ path: r.file, fullPage: true, caret: 'hide' });
  await ctx.close(); return r;
}

const browser = await chromium.launch();
const captures = [], focus = [], zooms = []; let reflowResult = null;
try {
  for (const vp of Object.keys(VIEWPORTS)) {
    for (const mode of Object.keys(MODES)) captures.push(await shoot(browser, vp, mode, false));
    captures.push(await shoot(browser, vp, 'reduced', true));
    if (checks.has('focus')) focus.push(await focusWalk(browser, vp));
    if (checks.has('zoom')) zooms.push(await zoom(browser, vp));
  }
  if (checks.has('reflow')) reflowResult = await reflow(browser);
} catch (e) { console.error('capture failed:', e.message); await browser.close(); process.exit(1); }
const version = browser.version();
await browser.close();

const flags = [];
const flag = (where, check, rule, items, detail) => flags.push({ where, check, rule, count: Array.isArray(items) ? items.length : items, detail: detail ?? null, items: Array.isArray(items) ? items.slice(0, 10) : undefined });
for (const c of captures) {
  if (c.consoleErrors.length) flag(c.name, 'console errors', '84:console', c.consoleErrors);
  if (c.failedRequests.length) flag(c.name, 'failed requests', '84:requests', c.failedRequests);
  if (c.mode !== 'still-frame' && c.cls > 0.1) flag(c.name, 'CLS above 0.1', '82:cls', 1, c.cls);
  if (c.hScroll) flag(c.name, 'horizontal scroll', '84:h-scroll', 1);
  if (c.lowContrastCount) flag(c.name, 'text below contrast minimum', 'WCAG 1.4.3', c.lowContrast);
  if (c.mode === 'still-frame' && c.hero.hiddenText.length) flag(c.name, 'hero text hidden at rest', '84:still-frame', c.hero.hiddenText);
  if (c.mode === 'still-frame' && heroSel && !c.hero.found) flag(c.name, 'hero selector matched nothing', '84:hero-selector', 1, heroSel);
}
for (const f of focus) {
  if (f.focusable && f.stops === 0) flag(f.viewport + '-focus', 'keyboard reaches nothing', 'WCAG 2.1.1', 1);
  if (f.noIndicator.length) flag(f.viewport + '-focus', 'focus indicator changes nothing visible', 'WCAG 2.4.7', f.noIndicator);
  if (f.offscreen.length) flag(f.viewport + '-focus', 'focused element off-screen', 'WCAG 2.4.7', f.offscreen);
  if (f.obscured.length) flag(f.viewport + '-focus', 'focused element hidden by author content', 'WCAG 2.4.11', f.obscured);
}
if (reflowResult?.hScroll) flag('reflow-320', 'horizontal scroll at 320 CSS px', 'WCAG 1.4.10', reflowResult.offenders, reflowResult.scrollWidth + 'px wide');
for (const z of zooms) if (z.clipped.length) flag(z.viewport + '-zoom200', 'text clipped at 200 %', 'WCAG 1.4.4', z.clipped);

const report = { target, date: new Date().toISOString(), browser: 'chromium ' + version, viewports: Object.keys(VIEWPORTS), checks: [...checks], captures, focus, reflow: reflowResult, zoom: zooms, flags };
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log('Atelier visual check: ' + target + '\n');
for (const c of captures) console.log([c.name.padEnd(16), 'cls ' + c.cls, 'lcp ' + (c.lcp ? c.lcp.t + 'ms ' + c.lcp.el : '-'), 'console ' + c.consoleErrors.length, 'contrast ' + c.lowContrastCount + (c.contrastNeedsEyes ? '/+' + c.contrastNeedsEyes + ' eyes' : '')].join('  '));
for (const f of focus) console.log((f.viewport + '-focus').padEnd(16) + '  stops ' + f.stops + '  no-indicator ' + f.noIndicator.length + '  covered ' + f.obscured.length + '  partly ' + f.partlyCovered.length);
if (reflowResult) console.log('reflow-320'.padEnd(16) + '  width ' + reflowResult.scrollWidth + '/' + reflowResult.width);
for (const z of zooms) console.log((z.viewport + '-zoom200').padEnd(16) + '  clipped ' + z.clipped.length + '  px-sized text ' + z.fixedPxCount);
console.log('\n' + (flags.length ? 'FLAGS\n- ' + flags.map((f) => f.where + ': ' + f.check + ' [' + f.rule + '] (' + (f.detail ?? f.count) + ')').join('\n- ') : 'No mechanical flag.') + '\nCaptures and report.json in ' + out);
process.exitCode = flags.length && !args.includes('--no-fail') ? 2 : 0;
