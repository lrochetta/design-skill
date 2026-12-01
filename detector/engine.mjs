// Atelier detector: engine. Reads sources, runs the checks, applies inline waivers.
//
// Waiver syntax (any comment style: /* */, //, <!-- -->, {# #}, {{!-- --}}):
//   atelier-ignore <id>[,<id>...] [until=YYYY-MM-DD] -- <reason>
//   atelier-ignore-file <id>[,<id>...] [until=YYYY-MM-DD] -- <reason>
// <id> is a check id (raw-color) or a reference rule id (AD-TYPE-DEFAULT-SANS, PF-A11Y-NAMES).
// A line waiver covers its own line and the next one. A reason is required; a waiver
// without one, or past its "until" date, suppresses nothing and is reported.
// A valid waiver that suppressed nothing is "stale" and is reported too.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { kindOf, stripComments, lineIndex, collectCss, scanTags, classLists, innerOf } from './parse.mjs';
import { checks as ALL_CHECKS } from './rules.mjs';

export const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.output', 'coverage', 'vendor', '.turbo', '.cache', '.vercel', '.astro']);
const MAX_BYTES = 1024 * 1024;

const WAIVER_RE = /atelier-ignore(-file)?[ \t]+([A-Za-z0-9_-]+(?:[ \t]*,[ \t]*[A-Za-z0-9_-]+)*)(?:[ \t]+until=(\d{4}-\d{2}-\d{2}))?[ \t]*(?:(?:--(?!>)|:)[ \t]*(.*?))?[ \t]*(?:\*\/|-->|--\}\}|#\}|%>|\}|$)/gm;

export function listFiles(paths, { ignore = [] } = {}) {
  const out = [];
  const skip = (p) => ignore.some((s) => p.replace(/\\/g, '/').includes(s));
  const walk = (p) => {
    if (skip(p)) return;
    let st;
    try { st = statSync(p); } catch { return; }
    if (st.isDirectory()) {
      for (const name of readdirSync(p).sort()) if (!SKIP_DIRS.has(name)) walk(join(p, name));
    } else if (st.isFile() && st.size <= MAX_BYTES && kindOf(p)) out.push(p);
  };
  for (const p of paths) walk(p);
  return out;
}

export function parseWaivers(raw, pos) {
  const out = [];
  for (const m of raw.matchAll(WAIVER_RE)) {
    const reason = (m[4] || '').trim();
    out.push({
      scope: m[1] ? 'file' : 'line',
      ids: m[2].split(',').map((s) => s.trim()).filter(Boolean),
      until: m[3] || null,
      reason,
      line: pos(m.index).line,
      used: 0,
    });
  }
  return out;
}

function makeContext(path, raw, root) {
  const kind = kindOf(path);
  const text = stripComments(raw, kind.ext, kind.lang);
  const pos = lineIndex(raw);
  const rel = relative(root, path).split(sep).join('/') || path;
  const ctx = { path: rel, kind, raw, text, pos, findings: [] };
  let tags, classes;
  ctx.css = collectCss(text, kind);
  ctx.tags = () => (tags ??= kind.lang === 'markup' ? scanTags(text) : []);
  ctx.classes = () => (classes ??= classLists(text));
  const inners = new Map();
  ctx.inner = (tag) => { if (!inners.has(tag)) inners.set(tag, innerOf(text, tag)); return inners.get(tag); };
  ctx.waivers = parseWaivers(raw, pos);
  return ctx;
}

// sources: [{ path, text? }]. Returns { findings, suppressed, waivers, files }.
export function scan(sources, { root = process.cwd(), checks = ALL_CHECKS, today = new Date().toISOString().slice(0, 10) } = {}) {
  const ctxs = sources.map((s) => makeContext(s.path, s.text ?? readFileSync(s.path, 'utf8'), root));
  for (const check of checks) {
    const bind = (ctx) => {
      ctx.report = (index, message) => {
        const { line, column } = ctx.pos(Math.max(0, index));
        ctx.findings.push({ check: check.id, refs: check.refs, severity: check.severity, file: ctx.path, line, column, message });
      };
    };
    if (check.run) for (const ctx of ctxs) { bind(ctx); check.run(ctx); }
    if (check.project) { ctxs.forEach(bind); check.project(ctxs); }
  }
  const findings = [], suppressed = [], waivers = [];
  for (const ctx of ctxs) {
    const seen = new Set();
    for (const w of ctx.waivers) {
      w.file = ctx.path;
      w.status = !w.reason ? 'invalid' : w.until && w.until < today ? 'expired' : 'active';
      waivers.push(w);
    }
    for (const f of ctx.findings.sort((a, b) => a.line - b.line || a.column - b.column)) {
      const key = f.check + ':' + f.line + ':' + f.column + ':' + f.message;
      if (seen.has(key)) continue;
      seen.add(key);
      const w = ctx.waivers.find((w) => w.status === 'active'
        && w.ids.some((id) => id === f.check || f.refs.includes(id))
        && (w.scope === 'file' || f.line === w.line || f.line === w.line + 1));
      if (w) { w.used++; suppressed.push({ ...f, waiver: { reason: w.reason, line: w.line, until: w.until } }); }
      else findings.push(f);
    }
  }
  for (const w of waivers) if (w.status === 'active' && w.used === 0) w.status = 'stale';
  return { findings, suppressed, waivers, files: ctxs.length };
}

export const knownIds = (checks = ALL_CHECKS) => new Set(checks.flatMap((c) => [c.id, ...c.refs]));
