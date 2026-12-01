#!/usr/bin/env node
// Atelier design-moodboard: turn direction specs (JSON) into self-contained HTML boards, check
// their contrast pairs, build a contact sheet from the captures, and write the chosen direction
// as a DESIGN.md. Zero dependencies, except "sheet", which screenshots with playwright when the
// package is installed. Runs wherever the project allows code to run (local, Docker or CI).
//
//   node moodboard.mjs check  <spec.json>...                      contrast + budget, exit 2 on a failure
//   node moodboard.mjs build  <spec.json>... --out dir [--font-root dir] [--allow-fail]
//   node moodboard.mjs current <evidence.json> --out spec.json [--name "Current site"] [--lang fr]
//   node moodboard.mjs sheet  <board-dir> [--captures dir]         contact-sheet.html (+ .png)
//   node moodboard.mjs design-md <spec.json> [--out DESIGN.md] [--product name] [--date YYYY-MM-DD]
//
// Spec format: ../references/direction-spec.md. Exit codes: 0 ok, 1 usage or crash, 2 a check failed.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, join, dirname, basename, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const BT = '\x60';

// ---- color: OKLCH -> sRGB (CSS Color 4 OKLab matrices) -> WCAG 2.2 contrast ----------
const OKLCH = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/i;

export function parseOklch(css) {
  const m = String(css).trim().match(OKLCH);
  if (!m) return null;
  const L = Number(m[1]) / (m[2] ? 100 : 1);
  const alpha = m[5] === undefined ? 1 : Number(m[5]) / (m[6] ? 100 : 1);
  return { L, C: Number(m[3]), H: Number(m[4]), alpha };
}

const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// Gamma-encoded sRGB in 0..1 (clipped), the alpha, and whether the color was out of gamut.
export function oklchToSrgb(css) {
  const c = typeof css === 'string' ? parseOklch(css) : css;
  if (!c) return null;
  const h = (c.H * Math.PI) / 180;
  const a = c.C * Math.cos(h), b = c.C * Math.sin(h);
  const l = (c.L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (c.L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (c.L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const outOfGamut = lin.some((v) => v < -0.001 || v > 1.001);
  const rgb = lin.map((v) => toGamma(Math.min(1, Math.max(0, v))));
  return { rgb, alpha: c.alpha, outOfGamut };
}

const luminance = (rgb) => { const [r, g, b] = rgb.map(toLinear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const over = (top, alpha, under) => top.map((v, i) => v * alpha + under[i] * (1 - alpha));

// WCAG 2.2 contrast ratio of fg over bg (a translucent bg is first composited over white).
export function contrast(fgCss, bgCss) {
  const fg = oklchToSrgb(fgCss), bg = oklchToSrgb(bgCss);
  if (!fg || !bg) return null;
  const base = over(bg.rgb, bg.alpha, [1, 1, 1]);
  const top = over(fg.rgb, fg.alpha, base);
  const x = luminance(top), y = luminance(base);
  return Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100;
}

// ---- the spec: required roles, the pairs every direction must pass ------------------
export const COLOR_ROLES = ['surface', 'surface-raised', 'surface-sunken', 'text', 'text-muted', 'border',
  'border-strong', 'primary', 'on-primary', 'focus', 'danger', 'success', 'warning'];
export const TYPE_ROLES = ['display', 'heading', 'body', 'label', 'numeric'];
export const PAIRS = [
  ['text', 'surface', 4.5, 'body text'],
  ['text', 'surface-raised', 4.5, 'text on cards and fields'],
  ['text', 'surface-sunken', 4.5, 'table header, wells'],
  ['text-muted', 'surface', 4.5, 'secondary text'],
  ['text-muted', 'surface-raised', 4.5, 'hints and meta on cards'],
  ['primary', 'surface', 4.5, 'links, secondary button label'],
  ['primary', 'surface-raised', 4.5, 'links on cards'],
  ['on-primary', 'primary', 4.5, 'primary button label'],
  ['border-strong', 'surface-raised', 3, 'field boundary (1.4.11)'],
  ['focus', 'surface', 3, 'focus ring (1.4.11, 2.4.13)'],
  ['focus', 'surface-raised', 3, 'focus ring on cards'],
  ['danger', 'surface-raised', 4.5, 'error message text'],
  ['success', 'surface-raised', 3, 'status icon and rail'],
  ['warning', 'surface-raised', 3, 'status icon and rail'],
];
export const ACCENT_SLOTS = ['cta', 'headline', 'card', 'success'];
const DIM = /^-?[\d.]+(px|rem|em)$/;

export function checkSpec(spec) {
  const errors = [], warnings = [], pairs = [];
  const current = spec.kind === 'current';
  const need = (cond, msg) => { if (!cond) errors.push(msg); };
  need(/^[a-z0-9-]+$/.test(spec.id || ''), 'id: lowercase letters, digits and dashes');
  need(spec.name, 'name is required');
  need(spec.lang, 'lang is required (BCP 47, e.g. fr)');
  const themes = [['light', spec.colors || {}]];
  if (spec.colors && spec.colors.dark) themes.push(['dark', { ...spec.colors, ...spec.colors.dark }]);
  for (const [theme, colors] of themes) {
    for (const role of COLOR_ROLES) {
      const v = colors[role];
      if (v == null) { if (!current) errors.push(theme + ': colors.' + role + ' missing'); continue; }
      const rgb = oklchToSrgb(v);
      if (!rgb) { errors.push(theme + ': colors.' + role + ' is not oklch(L C H): ' + v); continue; }
      if (rgb.outOfGamut) warnings.push(theme + ': colors.' + role + ' is outside sRGB; browsers will map it, lower the chroma');
    }
    for (const [fg, bg, min, use] of PAIRS) {
      if (!parseOklch(colors[fg] || '') || !parseOklch(colors[bg] || '')) continue;
      const ratio = contrast(colors[fg], colors[bg]);
      const pass = ratio >= min;
      pairs.push({ theme, fg, bg, ratio, min, use, pass });
      if (!pass) (current ? warnings : errors).push(theme + ': ' + fg + ' on ' + bg + ' = ' + ratio + ':1, needs ' + min + ':1 (' + use + ')');
    }
  }
  if (!current) {
    for (const role of TYPE_ROLES) need(spec.typography && spec.typography[role] && spec.typography[role].fontFamily, 'typography.' + role + '.fontFamily missing');
    for (const g of ['rounded', 'spacing']) {
      need(spec[g] && Object.keys(spec[g]).length, g + ' is required');
      for (const [k, v] of Object.entries(spec[g] || {})) need(DIM.test(v), g + '.' + k + ': dimension with px, rem or em');
    }
    need(spec.dials && [spec.dials.variance, spec.dials.motion, spec.dials.density].every((n) => Number.isInteger(n) && n >= 1 && n <= 10), 'dials: variance, motion, density as integers 1-10');
    need(spec.differs, 'differs: one line on what sets this direction apart');
    need(spec.imagery, 'imagery: the image direction, in words');
    for (const k of ['headline', 'lead', 'button', 'secondary', 'error', 'empty', 'emptyAction']) need(spec.voice && spec.voice[k], 'voice.' + k + ' missing');
    for (const k of ['card', 'field', 'table', 'alerts', 'figures']) need(spec.content && spec.content[k], 'content.' + k + ' missing (real content from the brief, no placeholder)');
  }
  const acc = spec.accent;
  if (acc) {
    need(ACCENT_SLOTS.includes(acc.slot), 'accent.slot must be one of ' + ACCENT_SLOTS.join(', '));
    need(/^A[1-8]$/.test(acc.id || '') && acc.why, 'accent: id (a card of 43-accents, A1-A8) and why (one sentence)');
    need(spec.dials && spec.dials.motion >= 4, 'accent: MOTION dial is ' + (spec.dials && spec.dials.motion) + '; the budget is 0 accents at MOTION <= 3 (43-accents)');
    const css = acc.css || '';
    // A glowing card is never the only cue (43-accents A1): it carries a visible word too.
    if (acc.id === 'A1' && acc.slot === 'card') need(spec.content && spec.content.card && spec.content.card.badge, 'accent A1 on the card: add content.card.badge, a visible word such as "Recommended" (the ring is never the only cue)');
    need(/prefers-reduced-motion/.test(css), 'accent.css: no prefers-reduced-motion branch; write the reduced variant first');
    need(!/@import|url\(\s*['"]?(https?:)?\/\//i.test(css), 'accent.css: no external request');
    need(!/infinite/.test(css), 'accent.css: no infinite loop (WCAG 2.2.2); run once, under 5 s');
    need(!literalTiming(css), 'accent.css: duration, delay and easing must be tokens (var(--dur), var(--ease), or a custom property set in :root), not ' + literalTiming(css) + ' (PF-MOTION-TOKENS)');
  }
  for (const [k, m] of Object.entries(spec.motion || {})) need(motionOk(m), 'motion.' + k + ': duration as a CSS time (140ms, 0.2s) and timingFunction as an easing (cubic-bezier(…), linear(…), ease-out…)');
  for (const f of spec.fonts || []) need(f.family && f.src, 'fonts[]: family and src (a local woff2 path)');
  return { ok: errors.length === 0, errors, warnings, pairs };
}

// ---- board rendering -----------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cssVal = (v) => String(v).replace(/[<>{};]/g, '');
// Quote every family name that is not a generic keyword: an unquoted name with a token that is
// not an identifier ("Source Sans 3") invalidates the whole declaration and the page falls back.
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong']);
export const fontStack = (stack) => String(stack).split(',').map((f) => f.trim().replace(/^["']|["']$/g, '')).filter(Boolean)
  .map((f) => (GENERIC.has(f.toLowerCase()) ? f : '"' + f.replace(/["\\<>{};]/g, '') + '"')).join(', ');

function typeCss(name, t) {
  if (!t) return '';
  const p = [];
  for (const [k, css] of [['fontFamily', 'font-family'], ['fontSize', 'font-size'], ['fontWeight', 'font-weight'], ['lineHeight', 'line-height'], ['letterSpacing', 'letter-spacing'], ['textTransform', 'text-transform']]) {
    if (t[k] != null) p.push(css + ':' + (k === 'fontFamily' ? fontStack(t[k]) : cssVal(t[k])));
  }
  if (name === 'numeric') p.push('font-variant-numeric:tabular-nums lining-nums');
  return '.t-' + name + '{' + p.join(';') + '}';
}

function fontFaces(spec, fontRoot, baseDir, warnings) {
  const out = [];
  for (const f of spec.fonts || []) {
    const path = [fontRoot && join(fontRoot, f.src), resolve(baseDir, f.src)].filter(Boolean).find((p) => existsSync(p));
    if (!path) { warnings.push('font file not found, the board shows the fallback: ' + f.src); continue; }
    out.push('@font-face{font-family:"' + cssVal(f.family) + '";src:url(data:font/woff2;base64,' + readFileSync(path).toString('base64') + ') format("woff2");font-weight:' +
      cssVal(f.weight || 400) + ';font-style:' + cssVal(f.style || 'normal') + ';font-display:block}');
  }
  return out.join('\n');
}

const ICONS = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  success: '<circle cx="12" cy="12" r="9"/><path class="mb-check" pathLength="1" d="M8 12.5l2.6 2.6L16 9.5"/>',
  warning: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  danger: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
};
const icon = (k) => '<svg class="mb-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">' + ICONS[k] + '</svg>';

const motionOk = (m) => !!m && /^\d+(?:\.\d+)?m?s$/.test(String(m.duration)) &&
  /^(?:linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|(?:cubic-bezier|linear|steps)\([\d.,\s%a-z-]*\))$/.test(String(m.timingFunction).trim());

// First literal time or easing in an animation/transition declaration, or null. Custom property
// definitions (where token values live) and var() references are allowed.
export function literalTiming(css) {
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[;{\s])(?:animation|transition)(?:-[a-z-]+)?\s*:\s*([^;}]*)/g)) {
    const v = m[1].replace(/var\([^)]*\)/g, '');
    const hit = v.match(/(?:^|[\s,])(-?[\d.]+m?s)\b|cubic-bezier\([^)]*\)|steps\([^)]*\)|\bease(?:-in|-out|-in-out)?\b/);
    if (hit) return (hit[1] || hit[0]).trim();
  }
  return null;
}

export function renderBoard(spec, { fontRoot = null, baseDir = '.', check = checkSpec(spec) } = {}) {
  const warnings = [];
  const c = spec.colors || {};
  const dark = c.dark || null;
  const isCurrent = spec.kind === 'current';
  const vars = (set) => COLOR_ROLES.filter((r) => set[r]).map((r) => '--c-' + r + ':' + cssVal(set[r])).join(';');
  const dims = (g, pre) => Object.entries(spec[g] || {}).map(([k, v]) => '--' + pre + '-' + k + ':' + cssVal(v)).join(';');
  const r = spec.rounded || {}, sp = spec.spacing || {};
  const rad = (k, d) => (r[k] ? 'var(--r-' + k + ')' : d);
  const gap = (k, d) => (sp[k] ? 'var(--s-' + k + ')' : d);
  const elev = spec.elevation || {};
  const quick = spec.motion && spec.motion.quick ? spec.motion.quick : { duration: '150ms', timingFunction: 'ease-out' };
  const acc = spec.accent || null;
  // Ends the class value and adds the paint waiver id read by the runtime probe (82 §6); every
  // call site closes the attribute with its own quote.
  const slot = (name) => (acc && acc.slot === name ? ' mb-accent" data-motion-accent="' + esc(acc.id) : '');
  const fmt = (f) => {
    try { return new Intl.NumberFormat(spec.lang, f.currency ? { style: 'currency', currency: f.currency } : {}).format(f.value); } catch { return String(f.value); }
  };
  const content = spec.content || {};
  const voice = spec.voice || {};
  const card = content.card || {}, field = content.field || {}, table = content.table || { columns: [], rows: [] };
  const alerts = content.alerts || {};
  const figures = content.figures || [];
  const numeric = new Set(table.numeric || []);
  const missing = (role) => (isCurrent && !c[role] ? ' <em class="mb-missing">not found</em>' : '');

  const css = [
    fontFaces(spec, fontRoot, baseDir, warnings),
    ':root{' + vars(c) + ';' + dims('rounded', 'r') + ';' + dims('spacing', 's') + ';--e-raised:' + cssVal(elev.raised || 'none') +
      ';--dur:' + cssVal(quick.duration) + ';--ease:' + cssVal(quick.timingFunction) + ';color-scheme:' + (dark ? 'light dark' : 'light') + '}',
    dark ? '@media (prefers-color-scheme: dark){:root{' + vars(dark) + ';--e-raised:' + cssVal(elev['raised-dark'] || elev.raised || 'none') + '}}' : '',
    '*,*::before,*::after{box-sizing:border-box}',
    'body{margin:0;background:var(--c-surface,#fff);color:var(--c-text,#111);-webkit-text-size-adjust:100%;font-family:' + fontStack(((spec.typography || {}).body || {}).fontFamily || 'system-ui, sans-serif') + '}',
    TYPE_ROLES.map((n) => typeCss(n, (spec.typography || {})[n])).join(''),
    '.mb{max-width:76rem;margin:0 auto;padding:' + gap('lg', '1.5rem') + ' ' + gap('md', '1rem') + ' 4rem}',
    '.mb-head{border-bottom:1px solid var(--c-border);padding-bottom:' + gap('lg', '1.5rem') + ';margin-bottom:' + gap('lg', '1.5rem') + '}',
    '.mb-head h1{margin:.25rem 0 .5rem}.mb-head p{margin:.25rem 0;max-width:70ch}',
    '.mb-dials{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;margin:.75rem 0 0;padding:0;list-style:none}',
    '.mb-kicker,.mb-meta,.mb-hint{color:var(--c-text-muted)}',
    'h2.t-heading{margin:0 0 ' + gap('md', '1rem') + '}',
    '.mb-section{margin:0 0 ' + gap('xl', '3rem') + '}',
    '.mb-grid{display:grid;gap:' + gap('md', '1rem') + ';grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))}',
    '.mb-hero{padding:' + gap('xl', '2.5rem') + ' 0;border-bottom:1px solid var(--c-border);margin-bottom:' + gap('xl', '2.5rem') + '}',
    '.mb-hero h2{margin:0 0 ' + gap('md', '1rem') + '}.mb-hero .t-display{margin:0 0 ' + gap('md', '1rem') + ';max-width:18ch;text-wrap:balance}',
    '.mb-hero .mb-lead{max-width:60ch;margin:0 0 ' + gap('lg', '1.5rem') + '}',
    '.mb-actions{display:flex;flex-wrap:wrap;gap:' + gap('sm', '.5rem') + ';align-items:center}',
    '.btn{font:inherit;font-weight:600;min-height:44px;padding:.625rem 1.125rem;border-radius:' + rad('md', '6px') + ';border:1px solid transparent;cursor:pointer;transition:background-color var(--dur) var(--ease),border-color var(--dur) var(--ease)}',
    '.btn-primary{background:var(--c-primary);color:var(--c-on-primary)}',
    '.btn-secondary{background:transparent;color:var(--c-primary);border-color:var(--c-primary)}',
    '.btn-ghost{background:transparent;color:var(--c-text)}',
    '.btn:focus-visible,input:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--c-focus);outline-offset:2px}',
    '.mb-swatches{display:grid;gap:' + gap('sm', '.5rem') + ';grid-template-columns:repeat(auto-fill,minmax(10.5rem,1fr));list-style:none;margin:0 0 ' + gap('lg', '1.5rem') + ';padding:0}',
    '.mb-swatch{display:flex;gap:.625rem;align-items:center}.mb-chip{flex:none;width:2.75rem;height:2.75rem;border-radius:' + rad('sm', '4px') + ';border:1px solid var(--c-border)}',
    '.mb-swatch code{display:block;font-size:.75rem;color:var(--c-text-muted)}',
    '.mb-scroll{overflow-x:auto;max-width:100%}.mb-pairs summary{cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center}',
    'table{border-collapse:collapse;width:100%}th,td{text-align:start;padding:' + gap('sm', '.5rem') + ' ' + gap('md', '.75rem') + ';border-bottom:1px solid var(--c-border)}',
    'thead th{background:var(--c-surface-sunken);font-weight:600}caption{text-align:start;padding:0 0 .5rem;color:var(--c-text-muted)}',
    'td.num,th.num{text-align:end}.ok{font-weight:600}.ko{color:var(--c-danger);font-weight:700}',
    '.mb-card{background:var(--c-surface-raised);border:1px solid var(--c-border);border-radius:' + rad('lg', '8px') + ';box-shadow:var(--e-raised);padding:' + gap('lg', '1.25rem') + '}',
    '.mb-card h3,.mb-empty h3{margin:0 0 .375rem}.mb-card p{margin:.375rem 0}',
    '.mb-card .mb-badge{display:inline-block;margin:0 0 .5rem;padding:.125rem .5rem;border:1px solid var(--c-primary);border-radius:' + rad('sm', '4px') + ';color:var(--c-primary)}',
    '.mb-figures{display:flex;flex-wrap:wrap;gap:' + gap('md', '1rem') + ' ' + gap('lg', '1.5rem') + ';margin:' + gap('md', '1rem') + ' 0 0;padding:0;list-style:none}.mb-figures b{display:block;font-size:1.5rem}',
    'label{display:block;font-weight:600;margin-bottom:.25rem}',
    'input{font:inherit;width:100%;min-height:44px;padding:.5rem .75rem;color:var(--c-text);background:var(--c-surface-raised);border:1px solid var(--c-border-strong);border-radius:' + rad('sm', '4px') + '}',
    '.mb-field{margin-bottom:' + gap('md', '1rem') + '}.mb-hint{font-size:.875rem;margin:.25rem 0 0}',
    '.mb-field.is-error input{border-color:var(--c-danger);border-width:2px}.mb-error{color:var(--c-danger);font-weight:600;font-size:.875rem;margin:.25rem 0 0}',
    '.mb-alert{display:flex;gap:.75rem;align-items:flex-start;background:var(--c-surface-raised);border:1px solid var(--c-border);border-inline-start:4px solid var(--tone);border-radius:' + rad('sm', '4px') + ';padding:.75rem 1rem;margin:0 0 .5rem}',
    '.mb-alert p{margin:0}.mb-icon{flex:none;fill:none;stroke:var(--tone);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.mb-check{stroke-dasharray:1}',
    '.tone-info{--tone:var(--c-primary)}.tone-success{--tone:var(--c-success)}.tone-warning{--tone:var(--c-warning)}.tone-danger{--tone:var(--c-danger)}',
    '.mb-empty{border:1px dashed var(--c-border-strong);border-radius:' + rad('lg', '8px') + ';padding:' + gap('xl', '2rem') + ' ' + gap('lg', '1.25rem') + ';text-align:center}',
    '.mb-empty p{margin:0 0 1rem}',
    '.mb-scale{display:grid;gap:.5rem;margin:0;padding:0;list-style:none}.mb-scale li{display:flex;gap:.75rem;align-items:center}.mb-bar{height:.75rem;background:var(--c-primary);border-radius:2px}',
    '.mb-shapes{display:flex;flex-wrap:wrap;gap:1rem;list-style:none;margin:0;padding:0}.mb-shapes li{width:7rem;height:5rem;display:grid;place-items:center;background:var(--c-surface-raised);border:1px solid var(--c-border-strong);font-size:.875rem;text-align:center}',
    '.mb-voice dt{font-weight:600;margin-top:.75rem}.mb-voice dd{margin:0}',
    '.mb-missing{color:var(--c-danger,#b00);font-style:normal;font-weight:600}',
    '.mb-foot{border-top:1px solid var(--c-border);padding-top:1rem;font-size:.875rem;color:var(--c-text-muted)}',
    '@media (prefers-reduced-motion: reduce){.btn{transition:none}}',
    // A current-state board only knows the promoted roles: never paint text with a fill color.
    isCurrent ? '.btn-secondary{color:var(--c-text,#111);border-color:currentColor}' : '',
  ].join('\n');

  const swatches = COLOR_ROLES.map((role) => '<li class="mb-swatch"><span class="mb-chip" style="background:var(--c-' + role + ',transparent)"></span><span>' + esc(role) + missing(role) +
    '<code>' + esc(c[role] || '-') + '</code>' + (dark && dark[role] ? '<code>dark ' + esc(dark[role]) + '</code>' : '') + '</span></li>').join('');
  const pairRows = check.pairs.map((p) => '<tr><td>' + esc(p.theme) + '</td><td>' + esc(p.fg) + ' / ' + esc(p.bg) + '</td><td>' + esc(p.use) + '</td><td class="num t-numeric">' +
    p.ratio.toFixed(2) + ':1</td><td class="num t-numeric">' + p.min + ':1</td><td class="' + (p.pass ? 'ok' : 'ko') + '">' + (p.pass ? 'pass' : 'FAIL') + '</td></tr>').join('');
  const typeRows = TYPE_ROLES.map((n) => {
    const t = (spec.typography || {})[n];
    const sample = n === 'display' ? voice.headline : n === 'heading' ? card.title : n === 'numeric' ? figures.map(fmt).join(' · ') : n === 'label' ? field.label : voice.lead;
    return '<div><p class="mb-meta">' + esc(n) + (t ? ' · ' + esc([t.fontFamily && t.fontFamily.split(',')[0], t.fontSize, t.fontWeight].filter(Boolean).join(' / ')) : missing(n) || ' · not set') +
      '</p><p class="t-' + n + '" style="margin:.25rem 0 1rem">' + esc(sample) + '</p></div>';
  }).join('');
  const scale = Object.entries(sp).map(([k, v]) => '<li><span class="mb-meta t-numeric" style="width:6rem">' + esc(k) + ' ' + esc(v) + '</span><span class="mb-bar" style="width:' + cssVal(v) + '"></span></li>').join('');
  const shapes = Object.entries(r).map(([k, v]) => '<li style="border-radius:' + cssVal(v) + '">rounded.' + esc(k) + '<br>' + esc(v) + '</li>').join('') +
    Object.entries(elev).filter(([k]) => !k.endsWith('-dark')).map(([k, v]) => '<li style="border-color:transparent;box-shadow:' + cssVal(v) + '">elevation.' + esc(k) + '</li>').join('');
  const words = alerts.words || {};
  const alertList = ['info', 'success', 'warning', 'danger'].filter((k) => alerts[k]).map((k) =>
    '<div class="mb-alert tone-' + k + (k === 'success' ? slot('success') : '') + '">' + icon(k) + '<p><strong>' + esc(words[k] || k) + '.</strong> ' + esc(alerts[k]) + '</p></div>').join('');
  const fontsDeclared = [...new Set((spec.fonts || []).map((f) => f.family))];
  // The board's own labels are English: mark them so a screen reader of a non-English board
  // switches voice (WCAG 3.1.2) instead of reading them with the content's pronunciation.
  const EN = /^en\b/i.test(spec.lang || '') ? '' : ' lang="en"';

  const html = '<!doctype html>\n<html lang="' + esc(spec.lang) + '">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; font-src data:; img-src data:; script-src \'unsafe-inline\'">\n' +
    '<meta name="color-scheme" content="' + (dark ? 'light dark' : 'light') + '">\n<title>' + esc((isCurrent ? 'Current state' : 'Direction ' + spec.id.toUpperCase()) + ' · ' + spec.name) + '</title>\n' +
    '<style>\n' + css + '\n</style>\n' + (acc && acc.css ? '<style data-accent="' + esc(acc.id) + '">\n' + acc.css.replace(/<\/style/gi, '') + '\n</style>\n' : '') + '</head>\n<body>\n<div class="mb">\n' +
    '<header class="mb-head">\n<p class="mb-kicker t-label"' + EN + '>' + esc(isCurrent ? 'Current state, reconstructed from the live site' : 'Moodboard · direction ' + spec.id.toUpperCase()) + '</p>\n' +
    '<h1 class="t-heading">' + esc(spec.name) + '</h1>\n' + (spec.read ? '<p>' + esc(spec.read) + '</p>\n' : '') + (spec.differs ? '<p><strong' + EN + '>What sets it apart:</strong> ' + esc(spec.differs) + '</p>\n' : '') +
    (spec.dials ? '<ul class="mb-dials t-numeric"' + EN + '><li>VARIANCE ' + esc(spec.dials.variance) + '</li><li>MOTION ' + esc(spec.dials.motion) + '</li><li>DENSITY ' + esc(spec.dials.density) + '</li><li>Accent: ' +
      (acc ? esc(acc.id) + ' on ' + esc(acc.slot) : 'none') + '</li></ul>\n' : '') + '</header>\n<main>\n' +
    '<section class="mb-hero" aria-labelledby="h-sample">\n<h2 id="h-sample" class="t-label mb-kicker"' + EN + '>Hero sample</h2>\n<p class="t-display' + slot('headline') + '">' + esc(voice.headline) + '</p>\n' +
    '<p class="mb-lead">' + esc(voice.lead) + '</p>\n<div class="mb-actions"><button type="button" class="btn btn-primary' + slot('cta') + '">' + esc(voice.button) + '</button><button type="button" class="btn btn-secondary">' + esc(voice.secondary) + '</button></div>\n</section>\n' +
    '<section class="mb-section" aria-labelledby="h-color">\n<h2 id="h-color" class="t-heading"' + EN + '>Color</h2>\n<ul class="mb-swatches">' + swatches + '</ul>\n' +
    '<details class="mb-pairs"' + EN + (check.pairs.every((x) => x.pass) ? '' : ' open') + '><summary>' + check.pairs.filter((x) => x.pass).length + '/' + check.pairs.length + ' contrast pairs pass' +
      (check.pairs.some((x) => !x.pass) ? ': ' + esc(check.pairs.filter((x) => !x.pass).map((x) => x.theme + ' ' + x.fg + '/' + x.bg + ' ' + x.ratio + ':1').join(', ')) : '') + '</summary>' +
    '<div class="mb-scroll" tabindex="0" role="region" aria-label="Contrast pairs"><table><caption>Contrast pairs, computed from the tokens (WCAG 2.2 ratio)</caption><thead><tr><th scope="col">Theme</th><th scope="col">Pair</th><th scope="col">Used for</th><th scope="col" class="num">Ratio</th><th scope="col" class="num">Needs</th><th scope="col">Result</th></tr></thead><tbody>' + pairRows + '</tbody></table></div></details>\n</section>\n' +
    '<section class="mb-section" aria-labelledby="h-type">\n<h2 id="h-type" class="t-heading"' + EN + '>Type</h2>\n' + typeRows + '</section>\n' +
    '<section class="mb-section" aria-labelledby="h-comp">\n<h2 id="h-comp" class="t-heading"' + EN + '>Components</h2>\n<div class="mb-grid">\n' +
    '<article class="mb-card' + slot('card') + '">' + (card.badge ? '<p class="mb-badge t-label">' + esc(card.badge) + '</p>' : '') + '<h3 class="t-heading">' + esc(card.title) + '</h3><p class="mb-meta">' + esc(card.meta) + '</p><p>' + esc(card.body) + '</p>' +
    '<ul class="mb-figures">' + figures.map((f) => '<li><b class="t-numeric">' + esc(fmt(f)) + '</b><span class="mb-meta">' + esc(f.label) + '</span></li>').join('') + '</ul>' +
    '<div class="mb-actions" style="margin-top:1rem"><button type="button" class="btn btn-primary">' + esc(card.action || voice.button) + '</button><button type="button" class="btn btn-ghost">' + esc(card.secondary || voice.secondary) + '</button></div></article>\n' +
    '<form class="mb-card" action="#" aria-labelledby="h-form"><h3 id="h-form" class="t-heading">' + esc(field.title || field.label) + '</h3>' +
    '<div class="mb-field"><label for="f1">' + esc(field.label) + '</label><input id="f1" type="' + esc(field.type || 'text') + '" value="' + esc(field.value || '') + '" aria-describedby="f1-hint"><p id="f1-hint" class="mb-hint">' + esc(field.hint) + '</p></div>' +
    '<div class="mb-field is-error"><label for="f2">' + esc(field.label) + ' (' + esc(field.errorTag || 'error') + ')</label><input id="f2" type="text" value="' + esc(field.invalid || '') + '" aria-invalid="true" aria-describedby="f2-err"><p id="f2-err" class="mb-error">' + esc(voice.error) + '</p></div></form>\n' +
    '</div>\n<div class="mb-scroll" tabindex="0" role="region" aria-label="' + esc(table.caption) + '" style="margin-top:1rem"><table><caption>' + esc(table.caption) + '</caption><thead><tr>' +
    (table.columns || []).map((h, i) => '<th scope="col"' + (numeric.has(i) ? ' class="num"' : '') + '>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    (table.rows || []).map((row) => '<tr>' + row.map((v, i) => '<td' + (numeric.has(i) ? ' class="num t-numeric"' : '') + '>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>\n' +
    '<div class="mb-grid" style="margin-top:1rem"><div>' + alertList + '</div>' +
    '<div class="mb-empty"><h3 class="t-heading">' + esc(voice.empty) + '</h3><p class="mb-meta">' + esc(content.emptyHint || '') + '</p><button type="button" class="btn btn-primary">' + esc(voice.emptyAction) + '</button></div></div>\n</section>\n' +
    '<section class="mb-section" aria-labelledby="h-sys">\n<h2 id="h-sys" class="t-heading"' + EN + '>Space, shape, depth</h2>\n<div class="mb-grid"><ul class="mb-scale">' + scale + '</ul><ul class="mb-shapes">' + shapes + '</ul></div>\n</section>\n' +
    '<section class="mb-section" aria-labelledby="h-voice">\n<h2 id="h-voice" class="t-heading"' + EN + '>Imagery and voice</h2>\n<dl class="mb-voice"><dt>Imagery direction (words only, no image on the board)</dt><dd>' + esc(spec.imagery) + '</dd>' +
    (voice.tone ? '<dt' + EN + '>Tone</dt><dd>' + esc(voice.tone) + '</dd>' : '') + '<dt' + EN + '>Headline</dt><dd>' + esc(voice.headline) + '</dd><dt>Button</dt><dd>' + esc(voice.button) + '</dd><dt>Error message</dt><dd>' + esc(voice.error) + '</dd>' +
    (acc ? '<dt' + EN + '>Accent</dt><dd>' + esc(acc.id) + ' on ' + esc(acc.slot) + ': ' + esc(acc.why) + '</dd>' : '') + '</dl>\n</section>\n</main>\n' +
    '<footer class="mb-foot"' + EN + '><p id="mb-fonts">Fonts: ' + esc(fontsDeclared.length ? fontsDeclared.join(', ') : 'system stacks only') + '</p><p>Built by Atelier design-moodboard from spec <code>' + esc(spec.id) + '</code>. Self-contained: no network request.</p></footer>\n</div>\n' +
    '<script>document.fonts.ready.then(function(){var o=[];document.fonts.forEach(function(f){o.push(f.family.replace(/"/g,"")+" "+f.weight+" "+f.status)});' +
    'if(o.length)document.getElementById("mb-fonts").textContent="Fonts: "+o.join(", ");});</script>\n</body>\n</html>\n';
  return { html, warnings };
}

// ---- current state: an extract-url evidence file -> a spec (redesign mode) ------------
export function specFromEvidence(ev, { name = 'Current site', lang = 'en' } = {}) {
  const pick = (role, prop) => (ev.candidates || []).filter((x) => x.role === role && x.property === prop && x.promoted)
    .sort((a, b) => b.recurrence.elements - a.recurrence.elements)[0];
  const col = (role, prop) => { const x = pick(role, prop); return x && x.oklch && !x.oklch.includes('/') ? x.oklch : undefined; };
  const font = (role) => {
    const fam = pick(role, 'font-family'); if (!fam) return undefined;
    const t = { fontFamily: fam.value };
    for (const [p, k] of [['font-size', 'fontSize'], ['font-weight', 'fontWeight'], ['line-height', 'lineHeight']]) { const v = pick(role, p); if (v) t[k] = v.value; }
    return t;
  };
  const muted = col('text', 'color');
  const colors = {
    surface: col('page', 'background-color'), 'surface-raised': col('surface', 'background-color'), text: col('page', 'color'),
    'text-muted': muted !== col('page', 'color') ? muted : undefined, border: col('surface', 'border-top-color'),
    'border-strong': col('field', 'border-top-color'), primary: col('button', 'background-color') || col('link', 'color'), 'on-primary': col('button', 'color'),
  };
  for (const k of Object.keys(colors)) if (!colors[k]) delete colors[k];
  const radius = (role) => { const x = pick(role, 'border-radius'); return x && /^[\d.]+px$/.test(x.value) ? x.value : undefined; };
  const rounded = Object.fromEntries([['sm', radius('field')], ['md', radius('button')], ['lg', radius('surface')]].filter(([, v]) => v));
  const shadow = pick('surface', 'box-shadow');
  return {
    format: 1, id: 'current', kind: 'current', name, lang,
    read: 'Reconstructed from ' + ((ev.basis && ev.basis.urls) || []).join(', ') + ' on ' + String(ev.captured || '').slice(0, 10) + '; promoted values only.',
    colors, typography: { display: font('heading-1'), heading: font('heading-2'), body: font('text') || font('page'), label: font('button'), numeric: font('text') },
    rounded, spacing: {}, elevation: shadow ? { raised: shadow.value } : {},
    voice: { headline: 'Headline sample', lead: 'Copy is not extracted: read the live pages for voice.', button: 'Primary action', secondary: 'Secondary', error: 'Error sample', empty: 'Empty state', emptyAction: 'Action' },
    content: { card: { title: 'Card title', meta: 'meta', body: 'Card body' }, field: { label: 'Field', hint: 'Hint' }, table: { caption: 'Table sample', columns: ['A', 'B'], rows: [['1', '2']] }, alerts: {}, figures: [] },
    imagery: 'Not extracted: look at the live pages.',
  };
}

// ---- DESIGN.md from the chosen spec (design-memory schema, mode: decided) -------------
const code = (s) => BT + s + BT;
export function toDesignMd(spec, { product = spec.name, date = new Date().toISOString().slice(0, 10), source = 'moodboard/' + spec.id + '.json' } = {}) {
  if (spec.kind === 'current') throw new Error('a current-state spec is evidence, not a decision: write DESIGN.md with design-memory URL mode');
  const y = ['---', 'version: alpha', 'name: ' + JSON.stringify(product), 'description: ' + JSON.stringify(spec.brief || spec.read || ''), 'colors:'];
  const ledger = [];
  const row = (tok, role, value, scope) => ledger.push('| ' + tok + ' | ' + role + ' | ' + value + ' | ' + source + ' (direction ' + spec.id + ', chosen ' + date + ') | ' + scope + ' | 0, not yet in code | decided |');
  for (const r of COLOR_ROLES) if (spec.colors[r]) { y.push('  ' + r + ': ' + JSON.stringify(spec.colors[r])); row('colors.' + r, r.replace(/-/g, ' '), spec.colors[r], 'global'); }
  if (spec.colors.dark) {
    y.push('  dark:');
    for (const r of COLOR_ROLES) if (spec.colors.dark[r]) { y.push('    ' + r + ': ' + JSON.stringify(spec.colors.dark[r])); row('colors.dark.' + r, r.replace(/-/g, ' ') + ' (dark)', spec.colors.dark[r], 'theme:dark'); }
  }
  y.push('typography:');
  for (const n of TYPE_ROLES) {
    const t = spec.typography[n]; if (!t) continue;
    y.push('  ' + n + ':');
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']) if (t[k] != null) y.push('    ' + k + ': ' + (typeof t[k] === 'number' ? t[k] : JSON.stringify(String(t[k]))));
    row('typography.' + n, n + ' text', [t.fontFamily.split(',')[0], t.fontSize, t.fontWeight].filter(Boolean).join(' '), 'global');
  }
  const rk = Object.keys(spec.rounded);
  const rSm = spec.rounded.sm ? 'sm' : rk[0], rMd = spec.rounded.md ? 'md' : rk[0], rLg = spec.rounded.lg ? 'lg' : rk.at(-1);
  for (const g of ['rounded', 'spacing']) {
    y.push(g + ':');
    for (const [k, v] of Object.entries(spec[g])) { y.push('  ' + k + ': ' + v); row(g + '.' + k, g === 'rounded' ? 'corner radius ' + k : 'space step ' + k, v, 'global'); }
  }
  if (spec.motion && Object.keys(spec.motion).length) {
    y.push('motion:');
    for (const [k, m] of Object.entries(spec.motion)) {
      if (!motionOk(m)) throw new Error('motion.' + k + ': invalid duration or timingFunction, refusing to write DESIGN.md');
      y.push('  ' + k + ':', '    duration: ' + m.duration, '    timingFunction: ' + JSON.stringify(m.timingFunction)); row('motion.' + k, k + ' transition', m.duration + ' ' + m.timingFunction, 'global'); }
  }
  if (!spec.elevation || !Object.keys(spec.elevation).length) y.push('omitted:', '  - section: Elevation & Depth', '    reason: Flat direction, no shadow tokens');
  y.push('components:', '  button-primary:', '    backgroundColor: "{colors.primary}"', '    textColor: "{colors.on-primary}"', '    rounded: "{rounded.' + rMd + '}"',
    '  card:', '    backgroundColor: "{colors.surface-raised}"', '    textColor: "{colors.text}"', '    rounded: "{rounded.' + rLg + '}"', '---', '');
  const ck = checkSpec(spec);
  const fails = ck.pairs.filter((p) => !p.pass);
  const fonts = [...new Set((spec.fonts || []).map((f) => f.family + ' ' + (f.weight || 400)))];
  const body = [
    '## Overview', '', 'Chosen from an Atelier moodboard on ' + date + ': direction ' + spec.id.toUpperCase() + ', "' + spec.name + '". ' + (spec.read || ''), '',
    'What sets it apart: ' + (spec.differs || '') + ' Dials: VARIANCE ' + spec.dials.variance + ', MOTION ' + spec.dials.motion + ', DENSITY ' + spec.dials.density + '.', '',
    '## Colors', '', code('primary') + ' is kept for the one main action per view and for links; ' + code('on-primary') + ' is its label. ' + code('text-muted') + ' is for meta and hints, never body copy. ' +
    code('border-strong') + ' outlines fields; ' + code('border') + ' separates. Status uses ' + code('success') + ', ' + code('warning') + ', ' + code('danger') + ' with an icon and a word, never color alone.' +
    (spec.colors.dark ? ' The dark theme is its own set (' + code('colors.dark') + '), not an inversion.' : ''), '',
    '## Typography', '', code('display') + ' for the one headline per page, ' + code('heading') + ' for section and card titles, ' + code('body') + ' for running text, ' + code('label') + ' for labels, ' +
    code('numeric') + ' for figures (always tabular). Font files: ' + (fonts.join(', ') || 'system stacks') + '. Check each licence before shipping.', '',
    '## Layout', '', 'Spacing uses the ' + code('spacing') + ' steps only. DENSITY ' + spec.dials.density + ': ' + (spec.dials.density >= 6 ? 'compact rows, tight rhythm.' : 'generous rhythm; space builds hierarchy.'), '',
  ];
  if (spec.elevation && Object.keys(spec.elevation).length) {
    body.push('## Elevation & Depth', '', 'Shadows have no header key, so they live here as CSS:', '', BT + BT + BT + 'css', ...Object.entries(spec.elevation).map(([k, v]) => '--elevation-' + k + ': ' + v + ';'), BT + BT + BT, '');
    for (const [k, v] of Object.entries(spec.elevation)) row('elevation.' + k + ' (prose)', 'shadow ' + k, v.replace(/\|/g, '/'), k.endsWith('-dark') ? 'theme:dark' : 'global');
  }
  body.push('## Shapes', '', 'Fields use ' + code('rounded.' + rSm) + ', buttons ' + code('rounded.' + rMd) + ', cards ' + code('rounded.' + rLg) + '. Nested corners stay concentric.', '');
  body.push('## Motion', '', (spec.accent ? 'One accent, from ' + code('43-accents') + ': ' + spec.accent.id + ' on ' + spec.accent.slot + ' (' + spec.accent.why + '). Reduced motion shows its rest state.' : 'No accent (MOTION ' + spec.dials.motion + ').') + ' Transitions use the ' + code('motion') + ' tokens.', '');
  body.push('## Voice & Content Strategy', '', spec.voice.tone || '', '', '- Headline: ' + spec.voice.headline, '- Button: ' + spec.voice.button, '- Error: ' + spec.voice.error, '- Empty state: ' + spec.voice.empty, '');
  body.push('## Components', '', code('button-primary') + ' and ' + code('card') + ' are in the header; the direction\'s board (' + spec.id + '.html, kept with the moodboard) shows field, table row, alert and empty state.', '');
  body.push("## Do's and Don'ts", '', '- Images: ' + spec.imagery, fails.length ? '- Known contrast failures: ' + fails.map((p) => p.theme + ' ' + p.fg + '/' + p.bg + ' ' + p.ratio + ':1').join('; ') : '- Every documented contrast pair passes (' + ck.pairs.length + ' pairs, light' + (spec.colors.dark ? ' and dark' : '') + ').', '');
  body.push('## Evidence', '', '- Mode: decided (moodboard): intent chosen by the user, not yet observed in code', '- Basis: ' + source + ', chosen ' + date, '- Watched sources: none yet; the first build adds them and re-rates every row', '- Product context: PRODUCT.md', '',
    '| Token | Role | Value | Source | Scope | Recurrence | Confidence |', '|---|---|---|---|---|---|---|', ...ledger, '');
  return y.join('\n') + '\n' + body.join('\n');
}

// ---- contact sheet ----------------------------------------------------------------------
export const SHEET_SHOTS = [['desktop-light', 'Desktop 1440, light'], ['desktop-dark', 'Desktop 1440, dark'], ['mobile-light', 'Mobile 390, light'], ['mobile-dark', 'Mobile 390, dark'], ['mobile-still', 'Hero still frame, 390']];
export function renderSheet(boards, capturesRel) {
  const head = boards.map((b) => '<th scope="col"><span>' + esc(b.kind === 'current' ? 'Current' : 'Direction ' + b.id.toUpperCase()) + '</span><b>' + esc(b.name) + '</b><small>' + esc(b.differs || b.read || '') + '</small><small>' +
    esc(b.pairs ? b.pairs.filter((p) => p.pass).length + '/' + b.pairs.length + ' contrast pairs pass' : '') + '</small></th>').join('');
  const rows = SHEET_SHOTS.map(([f, label]) => '<tr><th scope="row">' + esc(label) + '</th>' + boards.map((b) => '<td><img src="' + esc(capturesRel + '/' + b.id + '/' + f + '.png') + '" alt="' + esc(label + ', ' + b.name) + '"></td>').join('') + '</tr>').join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moodboard contact sheet</title><style>' +
    'body{margin:0;padding:24px;font:14px/1.4 system-ui,sans-serif;background:#f4f4f2;color:#1c1c1c}h1{font-size:20px;margin:0 0 16px}table{border-collapse:separate;border-spacing:12px;table-layout:fixed;width:100%}' +
    'th{vertical-align:top;text-align:start}thead th span{display:block;color:#555}thead th b{display:block;font-size:18px}thead th small{display:block;color:#444;margin-top:4px}tbody th{width:110px;color:#444;font-weight:600}' +
    'td{vertical-align:top;background:#fff;border:1px solid #d6d6d2;padding:6px}img{display:block;width:100%;height:auto}tr:nth-child(n+3) img{max-width:320px;margin:auto}thead td{background:none;border:0}</style></head><body>' +
    '<h1>Moodboard contact sheet: ' + boards.length + ' boards, same captures, side by side</h1><table><thead><tr><td></td>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></body></html>';
}

// ---- CLI ------------------------------------------------------------------------------------
const VALUED = new Set(['--out', '--font-root', '--name', '--lang', '--captures', '--product', '--date']);
const arg = (args, k, d) => { const i = args.indexOf(k); return i === -1 ? d : args[i + 1]; };
const positional = (args) => args.filter((a, i) => !a.startsWith('--') && !VALUED.has(args[i - 1]));
const load = (p) => JSON.parse(readFileSync(p, 'utf8'));
function report(file, ck) {
  console.log((ck.ok ? 'ok   ' : 'FAIL ') + file + '  (' + ck.pairs.filter((p) => p.pass).length + '/' + ck.pairs.length + ' contrast pairs pass)');
  for (const e of ck.errors) console.log('  error: ' + e);
  for (const w of ck.warnings) console.log('  warn:  ' + w);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const files = positional(args);
  if (cmd === 'check' || cmd === 'build') {
    if (!files.length) throw new Error('give at least one spec.json');
    const out = cmd === 'build' ? resolve(arg(args, '--out', '.atelier/moodboard')) : null;
    if (out) mkdirSync(out, { recursive: true });
    const allowFail = args.includes('--allow-fail');
    let failed = false; const ids = new Set();
    for (const f of files) {
      const spec = load(f);
      const ck = checkSpec(spec);
      if (ids.has(spec.id)) { ck.errors.push('duplicate id ' + spec.id); ck.ok = false; }
      ids.add(spec.id);
      report(f, ck);
      if (!ck.ok) failed = true;
      if (out && (ck.ok || spec.kind === 'current' || allowFail)) {
        const fontRoot = arg(args, '--font-root', null);
        const { html, warnings } = renderBoard(spec, { fontRoot: fontRoot && resolve(fontRoot), baseDir: dirname(resolve(f)), check: ck });
        for (const w of warnings) console.log('  warn:  ' + w);
        writeFileSync(join(out, spec.id + '.html'), html);
        writeFileSync(join(out, spec.id + '.json'), JSON.stringify(spec, null, 2) + '\n');
        writeFileSync(join(out, spec.id + '.check.json'), JSON.stringify({ id: spec.id, name: spec.name, kind: spec.kind || 'direction', read: spec.read, differs: spec.differs, ...ck }, null, 2) + '\n');
        console.log('  -> ' + join(out, spec.id + '.html') + ' (' + Math.round(html.length / 1024) + ' KB)');
      }
    }
    process.exitCode = failed && !allowFail ? 2 : 0;
  } else if (cmd === 'current') {
    if (!files[0]) throw new Error('give the evidence.json written by design-memory/scripts/extract-url.mjs');
    const spec = specFromEvidence(load(files[0]), { name: arg(args, '--name', 'Current site'), lang: arg(args, '--lang', 'en') });
    const out = arg(args, '--out', 'current.json');
    writeFileSync(out, JSON.stringify(spec, null, 2) + '\n');
    console.log('current-state spec -> ' + out + ' (' + Object.keys(spec.colors).length + '/' + COLOR_ROLES.length + ' color roles found)');
  } else if (cmd === 'sheet') {
    const dir = resolve(files[0] || '.atelier/moodboard');
    const caps = resolve(arg(args, '--captures', join(dir, 'captures')));
    const boards = readdirSync(dir).filter((f) => f.endsWith('.check.json')).map((f) => load(join(dir, f)));
    if (!boards.length) throw new Error('no *.check.json in ' + dir + ': run build first');
    boards.sort((a, b) => (a.kind === 'current' ? -1 : b.kind === 'current' ? 1 : a.id.localeCompare(b.id)));
    const missing = boards.flatMap((b) => SHEET_SHOTS.map(([f]) => join(caps, b.id, f + '.png')).filter((p) => !existsSync(p)));
    if (missing.length) console.log('warn: missing captures (run visual-capture.mjs per board):\n  ' + missing.join('\n  '));
    const sheet = join(dir, 'contact-sheet.html');
    writeFileSync(sheet, renderSheet(boards, relative(dir, caps).replace(/\\/g, '/') || '.'));
    console.log('contact sheet -> ' + sheet);
    let chromium = null;
    try { ({ chromium } = await import('playwright')); } catch { console.log('playwright not installed: open the HTML; no PNG written'); }
    if (chromium) {
      const browser = await chromium.launch();
      const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
      await page.goto(pathToFileURL(sheet).href, { waitUntil: 'load' });
      await page.screenshot({ path: join(dir, 'contact-sheet.png'), fullPage: true });
      await browser.close();
      console.log('contact sheet -> ' + join(dir, 'contact-sheet.png'));
    }
  } else if (cmd === 'design-md') {
    if (!files[0]) throw new Error('give the chosen spec.json');
    const spec = load(files[0]);
    const ck = checkSpec(spec);
    report(files[0], ck);
    if (!ck.ok || spec.kind === 'current') { process.exitCode = 2; if (spec.kind === 'current') console.log('a current-state spec is evidence, not a decision: use design-memory URL mode'); return; }
    const md = toDesignMd(spec, { product: arg(args, '--product', spec.name), date: arg(args, '--date', undefined), source: 'moodboard/' + basename(files[0]) });
    const out = arg(args, '--out', null);
    if (out) { writeFileSync(out, md); console.log('DESIGN.md -> ' + out); } else process.stdout.write(md);
  } else {
    console.error('usage: moodboard.mjs check|build|current|sheet|design-md ... (see the header of this file)');
    process.exitCode = 1;
  }
}

// realpath: an npm bin is a symlink, and import.meta.url is the resolved file.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((e) => { console.error('moodboard: ' + e.message); process.exit(1); });
}
