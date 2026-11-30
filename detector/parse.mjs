// Atelier detector: light, dependency-free source readers.
// Not a full parser: enough structure (CSS blocks and declarations, markup tags and
// attributes, class lists) for mechanical design checks across plain HTML/CSS, JSX, Vue,
// Svelte, Astro and server templates (PHP, Jinja, Twig, ERB, Handlebars, Liquid).

import { extname } from 'node:path';

export const CSS_EXT = new Set(['.css', '.scss', '.less', '.pcss', '.postcss']);
export const MARKUP_EXT = new Set([
  '.html', '.htm', '.xhtml', '.vue', '.svelte', '.astro', '.php', '.erb', '.twig', '.njk',
  '.hbs', '.handlebars', '.liquid', '.jinja', '.jinja2', '.j2', '.mdx', '.jsx', '.tsx', '.js',
  '.mjs', '.cjs', '.ts', '.cshtml', '.razor',
]);
const SLASH_COMMENT_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.vue', '.svelte', '.astro', '.scss', '.less', '.mdx']);
const SCRIPT_EXT = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);

export function kindOf(path) {
  const lower = path.toLowerCase();
  if (/\.min\.(css|js)$/.test(lower)) return null;
  const ext = extname(lower);
  if (CSS_EXT.has(ext)) return { ext, lang: 'css' };
  if (MARKUP_EXT.has(ext)) return { ext, lang: 'markup', script: SCRIPT_EXT.has(ext) };
  return null;
}

const blank = (s) => s.replace(/[^\n]/g, ' ');

// Comments become spaces so offsets and line numbers stay true.
export function stripComments(raw, ext, lang) {
  let t = raw.replace(/\/\*[\s\S]*?\*\//g, blank);
  if (lang === 'markup') {
    t = t
      .replace(/<!--[\s\S]*?-->/g, blank)
      .replace(/\{#[\s\S]*?#\}/g, blank)
      .replace(/<%#[\s\S]*?%>/g, blank)
      .replace(/\{\{!--[\s\S]*?--\}\}/g, blank)
      .replace(/\{\{--[\s\S]*?--\}\}/g, blank);
  }
  if (SLASH_COMMENT_EXT.has(ext)) {
    t = t.replace(/(^|[\s;{}])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)));
  }
  return t;
}

// ---- positions ------------------------------------------------------------------
export function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (idx) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= idx) lo = mid; else hi = mid - 1;
    }
    return { line: lo + 1, column: idx - starts[lo] + 1 };
  };
}

// ---- CSS ------------------------------------------------------------------------
// Fills blocks ({head, index, decls, parent}) and declarations ({prop, value, index, block,
// selector, at}). Nesting (SCSS, LESS, native CSS nesting) is followed with a block stack.
export function parseCss(text, base = 0, into = { decls: [], blocks: [] }) {
  const stack = [];
  let start = 0, depth = 0;
  const top = () => stack[stack.length - 1] || null;
  const selectorOf = () => {
    for (let k = stack.length - 1; k >= 0; k--) if (!stack[k].head.startsWith('@')) return stack[k].head;
    return '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      const j = text.indexOf(c, i + 1);
      if (j !== -1 && !text.slice(i, j).includes('\n')) i = j;
      continue;
    }
    if (c === '(') { depth++; continue; }
    if (c === ')') { if (depth > 0) depth--; continue; }
    if (depth > 0) continue;
    if (c === '{') {
      const seg = text.slice(start, i);
      const lead = seg.length - seg.trimStart().length;
      const block = { head: seg.trim().replace(/\s+/g, ' '), index: base + start + lead, decls: [], parent: top() };
      into.blocks.push(block);
      stack.push(block);
      start = i + 1;
    } else if (c === ';' || c === '}') {
      const seg = text.slice(start, i);
      const m = /^(\s*)([-\w]+)\s*:(?!:)([\s\S]*)$/.exec(seg);
      if (m && !seg.trim().startsWith('@')) {
        const d = {
          prop: m[2].toLowerCase(),
          value: m[3].trim(),
          index: base + start + m[1].length,
          block: top(),
          selector: selectorOf(),
          at: stack.filter((b) => b.head.startsWith('@')).map((b) => b.head.toLowerCase()),
        };
        into.decls.push(d);
        if (top()) top().decls.push(d);
      }
      if (c === '}') stack.pop();
      start = i + 1;
    }
  }
  return into;
}

// CSS reachable from a markup or script file: <style> blocks, style="" attributes and
// CSS-in-JS tagged templates (styled.x, css, createGlobalStyle, keyframes).
export function collectCss(text, kind) {
  const out = { decls: [], blocks: [] };
  if (kind.lang === 'css') return parseCss(text, 0, out);
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) {
    parseCss(m[1], m.index + m[0].indexOf('>') + 1, out);
  }
  for (const m of text.matchAll(/\sstyle\s*=\s*(["'])([^"']*)\1/gi)) {
    const vstart = m.index + m[0].indexOf(m[1]) + 1;
    const inner = parseCss('{' + m[2] + '}', vstart - 1, { decls: [], blocks: [] });
    for (const d of inner.decls) { d.selector = '[style]'; d.inline = true; out.decls.push(d); }
  }
  const cssInJs = /\b(?:styled(?:\.[\w$]+|\([^)]*\))(?:\.attrs\([^)]*\))?|css|createGlobalStyle|injectGlobal|keyframes)\s*\x60([^\x60]*)\x60/g;
  for (const m of text.matchAll(cssInJs)) {
    const body = m[1].replace(/\$\{[^}]*\}/g, (s) => 'x'.repeat(s.length));
    const off = m.index + m[0].indexOf('\x60') + 1;
    if (/^\s*(?:@|[^{};]*\{)/.test(body)) parseCss(body, off, out);
    else {
      const inner = parseCss('{' + body + '}', off - 1, { decls: [], blocks: [] });
      for (const d of inner.decls) { d.selector = '[css-in-js]'; out.decls.push(d); }
      for (const b of inner.blocks) out.blocks.push(b);
    }
  }
  return out;
}

// ---- markup -----------------------------------------------------------------------
const BRACES = /\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/.source;
const ATTR_VAL = '(?:"[^"]*"|\'[^\']*\'|' + BRACES + '|[^\\s"\'<>]+)';
const TAG_RE = new RegExp('<([a-zA-Z][\\w.-]*)((?:\\s+(?:\\{\\.\\.\\.[^}]*\\}|[^\\s"\'<>\\/=]+(?:\\s*=\\s*' + ATTR_VAL + ')?))*)\\s*(\\/?)>', 'g');
const ATTR_RE = new RegExp('(\\{\\.\\.\\.[^}]*\\})|([^\\s"\'<>\\/=]+)(?:\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|(' + BRACES + ')|([^\\s"\'<>]+)))?', 'g');

export function parseAttrs(s) {
  const attrs = new Map();
  let spread = false;
  for (const m of s.matchAll(ATTR_RE)) {
    if (m[1]) { spread = true; continue; }
    let name = m[2].toLowerCase();
    let dynamic = m[5] !== undefined;
    if (name.startsWith(':') || name.startsWith('v-bind:')) { name = name.replace(/^(v-bind)?:/, ''); dynamic = true; }
    if (name.startsWith('bind:')) { name = name.slice(5); dynamic = true; }
    const value = m[3] ?? m[4] ?? m[5] ?? m[6] ?? true;
    attrs.set(name, { value, dynamic });
  }
  return { attrs, spread };
}

export function scanTags(text) {
  const tags = [];
  for (const m of text.matchAll(TAG_RE)) {
    const { attrs, spread } = parseAttrs(m[2] || '');
    tags.push({ name: m[1], lname: m[1].toLowerCase(), attrs, spread, index: m.index, end: m.index + m[0].length, selfClosing: m[3] === '/' });
  }
  return tags;
}

// Content between an opening tag and its matching close (same-name nesting aware).
export function innerOf(text, tag, limit = 4000) {
  if (tag.selfClosing) return '';
  const re = new RegExp('<(/?)' + tag.name.replace(/[.]/g, '\\.') + '\\b[^>]*?(/?)>', 'g');
  re.lastIndex = tag.end;
  let depth = 1, m;
  while ((m = re.exec(text))) {
    if (m.index - tag.end > limit) return null;
    if (m[1] === '/') { if (--depth === 0) return text.slice(tag.end, m.index); }
    else if (m[2] !== '/') depth++;
  }
  return null;
}

export function visibleText(html) {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// True when content is produced at run time (JSX, Vue, Svelte expressions, template tags).
export const isDynamic = (s) => /\{[^}]*\}|<\?|<%|\{\{|\{%/.test(s);

export function attrValue(tag, name) {
  const a = tag.attrs.get(name);
  if (!a) return undefined;
  if (a.value === true) return '';
  return String(a.value).replace(/^\{\s*["'\x60]?|["'\x60]?\s*\}$/g, '');
}

// ---- class lists ------------------------------------------------------------------
const LITERAL_RE = /(["'\x60])((?:(?!\1)[^\\]|\\.)*)\1/g;
const CLASS_ATTR_RE = new RegExp('(?:\\bclass|\\bclassName|:class|\\bclass:list|\\bclassList)\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|(' + BRACES + '))', 'g');

export function classLists(text) {
  const out = [];
  for (const m of text.matchAll(CLASS_ATTR_RE)) {
    if (m[1] !== undefined || m[2] !== undefined) out.push({ value: m[1] ?? m[2], index: m.index });
    else if (/\b(?:cn|clsx|classnames|classNames|cva|twMerge|twJoin|tv)\s*\(/.test(m[3])) continue;
    else out.push({ value: [...m[3].matchAll(LITERAL_RE)].map((l) => l[2]).join(' '), index: m.index });
  }
  const call = /\b(?:cn|clsx|classnames|classNames|cva|twMerge|twJoin|tv)\s*\(/g;
  for (const m of text.matchAll(call)) {
    let depth = 0, end = m.index + m[0].length - 1;
    for (let i = end; i < Math.min(text.length, end + 3000); i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')' && --depth === 0) { end = i; break; }
    }
    // One list per call: cn('outline-none', 'focus-visible:ring-2') is one element's classes.
    out.push({ value: [...text.slice(m.index, end).matchAll(LITERAL_RE)].map((l) => l[2]).join(' '), index: m.index });
  }
  for (const m of text.matchAll(/@apply\s+([^;{}]+)/g)) out.push({ value: m[1], index: m.index });
  return out.map((c) => ({ ...c, tokens: c.value.split(/\s+/).map(cleanToken).filter(Boolean) }));
}

function cleanToken(t) {
  return t.replace(/^[{(\[,'":]+(?=[\w!-])/, '').replace(/[,'":})]+$/, '');
}

// Tailwind utility without its variants: "md:hover:!bg-blue-500" -> "bg-blue-500".
export function twBase(tok) {
  let depth = 0, cut = 0;
  for (let i = 0; i < tok.length; i++) {
    const c = tok[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ':' && depth === 0) cut = i + 1;
  }
  return tok.slice(cut).replace(/^!|!$/g, '');
}
export function twVariants(tok) {
  return tok.slice(0, tok.length - twBase(tok).length).split(':').filter((v) => v && v !== '!');
}
