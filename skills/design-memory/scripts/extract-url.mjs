#!/usr/bin/env node
// Atelier design-memory: URL evidence extractor.
//
// Renders public pages in Chromium, samples elements by role, and records for each
// (role, property, computed value) how often it recurs and whether a stylesheet the page loaded
// declares a value the browser resolves to the same computed value ("agreement").
// The JSON it writes is the evidence ledger for a DESIGN.md built in URL mode
// (see ../references/evidence.md for the promotion rules it applies).
//
// Runs inside the official Playwright image (a disposable container or CI), because it loads
// untrusted pages:
//   docker run --rm -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.49.0-noble \
//     sh -c 'npm i --no-save playwright@1.49.0 && node skills/design-memory/scripts/extract-url.mjs \
//            https://example.com https://example.com/pricing --out evidence.json'
//
// Options:
//   --out <file>            write JSON there (default: stdout)
//   --viewports <list>      default 390x844,1440x900
//   --scheme light|dark     prefers-color-scheme for the run (default light)
//   --exclude <selectors>   extra elements to ignore (added to the third-party defaults)
//   --max <n>               max sampled elements per role per page (default 40)
//   --allow-private         also fetch localhost and private, link-local or reserved addresses
//                           (tests, intranet review); refused by default
//
// Only http(s) URLs are read. Every host, of the pages and of each request they make, is
// resolved first and refused when it lands on a loopback, private, link-local, CGNAT or
// reserved address, so a page cannot steer the browser into the host's network. DNS can still
// change between the check and the fetch: run it in the throwaway container above, never on a
// host that holds secrets.

import { writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const DEFAULT_EXCLUDE = [
  'iframe', '[id*="cookie" i]', '[class*="cookie" i]', '[id*="consent" i]', '[class*="consent" i]',
  '[id*="chat-widget" i]', '[class*="intercom" i]', '[aria-hidden="true"]',
];

// Role -> selector + the properties that carry design decisions for that role.
const ROLES = {
  page: { sel: 'body', props: ['background-color', 'color', 'font-family', 'font-size', 'line-height'] },
  'heading-1': { sel: 'h1', props: ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing'] },
  'heading-2': { sel: 'h2', props: ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing'] },
  'heading-3': { sel: 'h3', props: ['color', 'font-family', 'font-size', 'font-weight', 'line-height'] },
  text: { sel: 'p, li, dd', props: ['color', 'font-family', 'font-size', 'font-weight', 'line-height'] },
  link: { sel: 'a[href]', props: ['color', 'text-decoration-line'] },
  button: {
    sel: 'button, [role="button"], input[type="submit"], input[type="button"], a[class*="btn" i], a[class*="button" i]',
    props: ['background-color', 'color', 'border-radius', 'padding-top', 'padding-left', 'font-size', 'font-weight', 'border-top-color'],
  },
  field: {
    sel: 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), select, textarea',
    props: ['background-color', 'color', 'border-top-color', 'border-top-width', 'border-radius', 'padding-left', 'font-size'],
  },
  chrome: { sel: 'header, nav, footer', props: ['background-color', 'color', 'border-bottom-color'] },
  surface: { sel: 'main section, article, aside, [class*="card" i]', props: ['background-color', 'border-radius', 'box-shadow', 'border-top-color'] },
};

// ---- args -------------------------------------------------------------------
function parseArgs(argv) {
  const o = { urls: [], out: null, viewports: '390x844,1440x900', scheme: 'light', exclude: '', max: 40, allowPrivate: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') o.out = argv[++i];
    else if (a === '--viewports') o.viewports = argv[++i];
    else if (a === '--scheme') o.scheme = argv[++i];
    else if (a === '--exclude') o.exclude = argv[++i];
    else if (a === '--max') o.max = Number(argv[++i]);
    else if (a === '--allow-private') o.allowPrivate = true;
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else o.urls.push(a);
  }
  if (o.urls.length === 0) throw new Error('give at least one URL');
  for (const u of o.urls) {
    let p; try { p = new URL(u); } catch { throw new Error(`not a URL: ${u}`); }
    if (!['http:', 'https:'].includes(p.protocol)) throw new Error(`only http(s) URLs are read, not ${p.protocol} (${u})`);
  }
  if (o.urls.length > 3) throw new Error('sample at most 3 pages (distinct templates)');
  if (!['light', 'dark'].includes(o.scheme)) throw new Error('--scheme must be light or dark');
  o.viewports = o.viewports.split(',').map((v) => {
    const [width, height] = v.split('x').map(Number);
    if (!width || !height) throw new Error(`bad viewport ${v}`);
    return { width, height };
  });
  return o;
}

// ---- network guard ----------------------------------------------------------------
// True for addresses a public page has no business reaching: loopback, private, link-local,
// CGNAT, unspecified, multicast/reserved, unique-local and IPv4-mapped forms of those.
export function isPrivateAddress(ip) {
  let a = String(ip).toLowerCase().replace(/^\[|\]$/g, '');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (mapped) a = mapped[1];
  if (isIP(a) === 4) {
    const [x, y] = a.split('.').map(Number);
    return x === 0 || x === 10 || x === 127 || x >= 224 || (x === 169 && y === 254) || (x === 172 && y >= 16 && y <= 31) ||
      (x === 192 && y === 168) || (x === 100 && y >= 64 && y <= 127) || (x === 192 && y === 0) || (x === 198 && (y === 18 || y === 19));
  }
  if (isIP(a) === 6) return a === '::' || a === '::1' || /^f[cd]/.test(a) || /^fe[89ab]/.test(a) || /^ff/.test(a) || /^::ffff:/.test(a) || /^64:ff9b:/.test(a);
  return true; // not an address: refuse
}

// Resolves the host of url and throws when it is not public (cached per host).
const verdicts = new Map();
export async function assertPublic(url, { allowPrivate = false, resolve = lookup } = {}) {
  const u = new URL(url);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error(`only http(s) is fetched, not ${u.protocol}`);
  if (allowPrivate) return;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!verdicts.has(host)) {
    verdicts.set(host, (async () => {
      if (/^localhost$|\.localhost$/i.test(host)) return 'localhost';
      const addrs = isIP(host) ? [{ address: host }] : await resolve(host, { all: true, verbatim: true });
      const bad = addrs.find((x) => isPrivateAddress(x.address));
      return bad ? bad.address : null;
    })().catch((e) => 'unresolvable (' + e.code + ')'));
  }
  const bad = await verdicts.get(host);
  if (bad) throw new Error(`${host} resolves to ${bad}, not a public address; pass --allow-private to read it on purpose`);
}

// ---- color: CSS rgb() -> OKLCH (CSS Color 4, OKLab) ---------------------------
const round = (n, d) => Number(n.toFixed(d));
export function toOklch(css) {
  if (/^oklch\(/i.test(css)) return css;
  const m = css.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i);
  if (!m) return null;
  const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [m[1], m[2], m[3]].map(Number).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mm = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * mm - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s;
  const C = Math.hypot(A, B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  const alpha = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1);
  const hue = C < 0.0005 ? 0 : round(H, 1);
  return `oklch(${round(L, 3)} ${round(C, 3)} ${hue}${alpha < 1 ? ` / ${round(alpha, 3)}` : ''})`;
}

// ---- in-page collectors (serialized into the page; must stay self-contained) --
function listUnreadableSheets() {
  const out = [];
  for (const s of document.styleSheets) {
    try { void s.cssRules; } catch { if (s.href) out.push(s.href); }
  }
  return out;
}

function collect({ roles, exclude, external, max }) {
  const INHERITED = new Set(['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing']);
  const SHORTHANDS = {
    'padding-top': ['padding'], 'padding-left': ['padding', 'padding-inline'],
    'border-top-color': ['border-color', 'border-top', 'border'], 'border-top-width': ['border-width', 'border-top', 'border'],
    'border-bottom-color': ['border-color', 'border-bottom', 'border'], 'background-color': ['background'],
    'font-family': ['font'], 'font-size': ['font'], 'font-weight': ['font'], 'line-height': ['font'],
    'border-radius': [], 'text-decoration-line': ['text-decoration'],
  };
  const rules = [];
  const custom = [];
  const walk = (list, sheet) => {
    for (const r of list) {
      if (r instanceof CSSStyleRule) {
        rules.push({ r, sheet });
        if (/(^|,)\s*(:root|html)\s*(,|$)/.test(r.selectorText)) {
          for (const p of r.style) if (p.startsWith('--')) custom.push({ name: p, value: r.style.getPropertyValue(p).trim(), sheet });
        }
        if (r.cssRules && r.cssRules.length) walk(r.cssRules, sheet);
      } else if (r instanceof CSSMediaRule) {
        if (matchMedia(r.conditionText).matches) walk(r.cssRules, sheet);
      } else if (r instanceof CSSSupportsRule) {
        if (CSS.supports(r.conditionText)) walk(r.cssRules, sheet);
      } else if (r.cssRules) {
        walk(r.cssRules, sheet); // @layer, @container, @scope: approximated as applying
      }
    }
  };
  for (const s of document.styleSheets) {
    try { walk(s.cssRules, s.href || 'inline <style>'); } catch { /* cross-origin: read from `external` */ }
  }
  for (const { href, text } of external) {
    try { const cs = new CSSStyleSheet(); cs.replaceSync(text); walk(cs.cssRules, href); } catch { /* unparsable */ }
  }

  const matches = (el, sel) => { try { return el.matches(sel); } catch { return false; } };
  const excluded = (el) => exclude && el.closest(exclude);
  const visible = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const inlineSet = (el, prop) => [prop, ...(SHORTHANDS[prop] || [])].some((p) => el.style.getPropertyValue(p));

  // Declarations that apply to `el` for `prop` (longhand first, then its shorthands).
  const declsFor = (el, prop) => {
    const found = [];
    for (const { r, sheet } of rules) {
      if (!matches(el, r.selectorText)) continue;
      for (const p of [prop, ...(SHORTHANDS[prop] || [])]) {
        const v = r.style.getPropertyValue(p);
        if (v) { found.push({ prop: p, value: v.trim(), sheet, selector: r.selectorText }); break; }
      }
    }
    return found;
  };
  // The browser resolves a declaration in place: a shallow clone in the same parent inherits the
  // same custom properties and font context, so its computed value is the ground truth.
  const resolvesTo = (owner, decl, prop) => {
    const probe = owner.cloneNode(false);
    probe.removeAttribute('id');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = '';
    probe.style.setProperty(decl.prop, decl.value, 'important');
    (owner.parentElement || document.documentElement).appendChild(probe);
    const v = getComputedStyle(probe).getPropertyValue(prop);
    probe.remove();
    return v;
  };

  const rows = [];
  for (const [role, { sel, props }] of Object.entries(roles)) {
    const els = [...document.querySelectorAll(sel)].filter((el) => !excluded(el) && visible(el)).slice(0, max);
    for (const el of els) {
      const cs = getComputedStyle(el);
      for (const prop of props) {
        const value = cs.getPropertyValue(prop).trim();
        if (!value || value === 'none' || value === 'normal' || value === 'rgba(0, 0, 0, 0)' || value === '0px') continue;
        if (/^border-(top|bottom)-color$/.test(prop) && cs.getPropertyValue(prop.replace('color', 'width')) === '0px') continue;
        if (inlineSet(el, prop)) { rows.push({ role, prop, value, inline: true }); continue; }
        let owner = el;
        let decls = declsFor(el, prop);
        while (!decls.length && INHERITED.has(prop) && owner.parentElement) {
          owner = owner.parentElement;
          decls = declsFor(owner, prop);
        }
        const agreeing = decls.filter((d) => resolvesTo(owner, d, prop) === value);
        rows.push({
          role, prop, value, inline: false,
          agreed: agreeing.length > 0,
          sources: agreeing.map((d) => `${d.sheet} ${d.selector}`),
          vars: [...new Set(agreeing.flatMap((d) => [...d.value.matchAll(/var\(\s*(--[\w-]+)/g)].map((x) => x[1])))],
        });
      }
    }
  }
  return { rows, custom };
}

// ---- aggregate + promote ---------------------------------------------------------
export function aggregate(samples) {
  const byKey = new Map();
  const customProperties = new Map();
  for (const { page, viewport, rows, custom } of samples) {
    for (const c of custom) if (!customProperties.has(c.name)) customProperties.set(c.name, { ...c, used: false });
    for (const r of rows) {
      const key = `${r.role}|${r.prop}|${r.value}`;
      if (!byKey.has(key)) {
        byKey.set(key, { role: r.role, property: r.prop, value: r.value, elements: 0, inlineOnly: true, pages: new Set(), viewports: new Set(), agreed: 0, sources: new Set(), vars: new Set() });
      }
      const a = byKey.get(key);
      if (r.inline) continue; // inline styles are one-offs: never counted as evidence
      a.inlineOnly = false;
      a.elements++;
      a.pages.add(page);
      a.viewports.add(viewport);
      if (r.agreed) a.agreed++;
      r.sources.forEach((s) => a.sources.add(s));
      r.vars.forEach((v) => a.vars.add(v));
    }
  }
  const candidates = [...byKey.values()].map((a) => {
    const agreement = a.agreed > 0;
    const recurrence = a.elements >= 3 && (a.pages.size >= 2 || a.viewports.size >= 2);
    a.vars.forEach((v) => { if (customProperties.has(v)) customProperties.get(v).used = true; });
    const promoted = agreement || recurrence;
    return {
      role: a.role,
      property: a.property,
      value: a.value,
      oklch: /color/.test(a.property) ? toOklch(a.value) : undefined,
      recurrence: { elements: a.elements, pages: a.pages.size, viewports: a.viewports.size },
      agreement: { elements: a.agreed, sources: [...a.sources].slice(0, 3), customProperties: [...a.vars] },
      promoted,
      confidence: promoted ? (agreement && recurrence ? 'medium' : 'low') : null,
      reason: a.inlineOnly ? 'inline style only' : promoted
        ? [agreement && 'agreement', recurrence && 'recurrence'].filter(Boolean).join(' + ')
        : 'neither agreement nor recurrence',
    };
  });
  candidates.sort((x, y) => Number(y.promoted) - Number(x.promoted) || y.recurrence.elements - x.recurrence.elements);
  return { candidates, customProperties: [...customProperties.values()] };
}

// ---- main ------------------------------------------------------------------------
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  for (const url of opts.urls) await assertPublic(url, opts);
  let chromium;
  try { ({ chromium } = await import('playwright')); } catch {
    throw new Error('playwright is not installed: run this in mcr.microsoft.com/playwright with "npm i --no-save playwright@<image version>"');
  }
  const exclude = [...DEFAULT_EXCLUDE, ...(opts.exclude ? [opts.exclude] : [])].join(', ');
  const browser = await chromium.launch();
  const samples = [];
  const warnings = [];
  try {
    for (const vp of opts.viewports) {
      const context = await browser.newContext({ viewport: vp, colorScheme: opts.scheme, reducedMotion: 'reduce' });
      await context.route('**/*', async (route) => {
        const u = route.request().url();
        if (/^(?:data|blob):/.test(u)) return route.continue();
        try { await assertPublic(u, opts); return route.continue(); } catch (e) { warnings.push(`blocked ${u}: ${e.message}`); return route.abort('blockedbyclient'); }
      });
      for (const url of opts.urls) {
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'load', timeout: 45000 });
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => warnings.push(`${url}: network never idle`));
        await page.evaluate(() => document.fonts.ready);
        const external = [];
        for (const href of await page.evaluate(listUnreadableSheets)) {
          try {
            await assertPublic(href, opts);
            const res = await page.request.get(href);
            if (res.ok()) external.push({ href, text: await res.text() });
            else warnings.push(`${href}: HTTP ${res.status()}`);
          } catch (e) { warnings.push(`${href}: ${e.message}`); }
        }
        const { rows, custom } = await page.evaluate(collect, { roles: ROLES, exclude, external, max: opts.max });
        samples.push({ page: url, viewport: `${vp.width}x${vp.height}`, rows, custom });
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }
  const result = {
    tool: 'atelier/design-memory/extract-url',
    format: 1,
    captured: new Date().toISOString(),
    basis: { urls: opts.urls, viewports: opts.viewports.map((v) => `${v.width}x${v.height}`), scheme: opts.scheme },
    ...aggregate(samples),
    warnings,
  };
  const json = JSON.stringify(result, null, 2);
  if (opts.out) writeFileSync(opts.out, json + '\n'); else process.stdout.write(json + '\n');
}

// realpath: an npm bin is a symlink, and import.meta.url is the resolved file.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((e) => { process.stderr.write(`extract-url: ${e.message}\n`); process.exit(1); });
}
