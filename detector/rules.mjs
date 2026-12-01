// Atelier detector: the checks. Each check maps to the rule ids of the reference files
// (81-anti-defaults: AD-*, 80-preflight: PF-*) through "refs". A check reports facts it can
// see in source; anything that needs a rendered page or a brief stays manual (catalog.json).
//
// Check shape: { id, refs, severity: 'error'|'warning', title, help, run(ctx) | project(ctxs) }
// ctx: { path, kind, raw, text, css: {decls, blocks}, tags(), classes(), inner(tag), report(index, msg) }

import { posix } from 'node:path';
import { twBase, visibleText, isDynamic, attrValue } from './parse.mjs';

// ---- shared helpers -----------------------------------------------------------------
const short = (s, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const stripVarAndUrl = (v) => v.replace(/url\([^)]*\)/gi, '').replace(/var\((?:[^()]|\([^()]*\))*\)/gi, '');
const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i;
const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const TW_COLOR_UTIL = new RegExp('^(?:bg|text|border(?:-[xytrblse])?|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|decoration|shadow)-(?:' + PALETTE + ')-(?:50|[1-9]00|950)(?:\\/\\d+)?$');
const GENERIC_FAMILIES = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong', 'inherit', 'initial', 'unset', 'revert', 'revert-layer']);
const SYSTEM_STACK = /^(?:-apple-system|blinkmacsystemfont|segoe ui|system-ui)$/;
const isMono = (f) => /mono|code|courier|consolas|menlo/.test(f);
const firstFamily = (v) => {
  const f = v.split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
  return f.replace(/\s*!important$/, '');
};
const LAYOUT_PROP = /^(?:(?:min-|max-)?(?:width|height)|top|left|right|bottom|inset(?:-[\w-]+)?|margin(?:-[\w-]+)?|padding(?:-[\w-]+)?|border(?:-\w+)?-width|font-size|gap|grid-template-\w+)$/;
const TIMING_TOKEN = /^(?:-?[\d.]+m?s|ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|allow-discrete|normal|cubic-bezier\(.*|steps\(.*|linear\(.*|var\(.*|initial|inherit|unset)$/i;
const INTERACTIVE_ROLES = /^(?:button|link|checkbox|radio|switch|tab|menuitem|menuitemcheckbox|menuitemradio|option|treeitem|gridcell|slider|spinbutton|combobox)$/;
const EMOJI = /(?![★☆✓✗])[\u{1F000}-\u{1FAFF}☀-➿⭐⭕]/u;

function lengthsPx(s) {
  const out = [];
  for (const m of s.matchAll(/(-?\d*\.?\d+)(px|rem|em)?\b/g)) {
    const n = parseFloat(m[1]);
    out.push(m[2] === 'rem' || m[2] === 'em' ? n * 16 : n);
  }
  return out;
}
function splitTop(value, sep = ',') {
  const parts = [];
  let depth = 0, cur = '';
  for (const c of value) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === sep && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
  }
  parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}
const hasAttr = (tag, ...names) => names.some((n) => tag.attrs.has(n));
// Files of the scan that ctx pulls in: <link href>, <script src>, @import, import '…'. A page
// and the stylesheets and scripts it loads are judged together; nothing else is.
function linked(ctx, ctxs) {
  const byPath = new Map(ctxs.map((c) => [c.path, c]));
  const out = [ctx];
  const refs = ctx.text.matchAll(/<(?:link|script)\b[^>]*?\b(?:href|src)=["']([^"'#?]+)|@import\s+(?:url\()?["']([^"']+)|\bimport\s+(?:[^'"]*?\s+from\s+)?["']([^"']+)["']/gi);
  for (const m of refs) {
    const ref = m[1] || m[2] || m[3];
    if (!ref || /^(?:[a-z]+:)?\/\//i.test(ref)) continue;
    const c = byPath.get(posix.normalize(ref.startsWith('/') ? ref.slice(1) : posix.join(posix.dirname(ctx.path), ref)));
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
}
const classTokens = (tag) => String(tag.attrs.get('class')?.value ?? tag.attrs.get('classname')?.value ?? '').split(/\s+/).map(twBase);

// ---- checks ---------------------------------------------------------------------------
export const checks = [
  // ===== color =====
  {
    id: 'raw-color', refs: ['PF-COLOR-TOKENS'], severity: 'warning',
    title: 'Raw color literal used where a token belongs',
    help: 'Components should read colors from semantic custom properties; raw hex/rgb/hsl belongs only in token definitions (11, 10).',
    run(ctx) {
      for (const d of ctx.css.decls) {
        if (d.prop.startsWith('--') || d.at.some((a) => a.startsWith('@font-face') || a.startsWith('@property'))) continue;
        if (/^(?:-webkit-)?mask(?:-image|-border(?:-source)?)?$/.test(d.prop)) continue; // alpha masks: only opacity counts
        if (COLOR_LITERAL.test(stripVarAndUrl(d.value))) ctx.report(d.index, '"' + d.prop + ': ' + short(d.value) + '" hard-codes a color; point it at a semantic token, for example var(--color-text).');
      }
      for (const m of ctx.text.matchAll(/style=\{\{([\s\S]*?)\}\}/g)) {
        const lit = /(["'\x60])(#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([^)]*\))\1/.exec(m[1]);
        if (lit) ctx.report(m.index, 'Inline style object hard-codes ' + lit[2] + '; use a token (CSS custom property) instead.');
      }
      for (const c of ctx.classes()) {
        const bad = c.tokens.map(twBase).filter((t) => /^[a-z-]+-\[(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\(.*\))\]$/.test(t) && !t.includes('var('));
        if (bad.length) ctx.report(c.index, 'Arbitrary color utility ' + bad.join(' ') + ' bypasses the token set.');
      }
    },
  },
  {
    id: 'tailwind-raw-palette', refs: ['AD-COLOR-RAW-PALETTE'], severity: 'warning',
    title: 'Stock Tailwind palette step used directly',
    help: 'bg-blue-500 / text-gray-400 style classes skip the project palette. Map semantic names (bg-primary, text-muted-foreground) to OKLCH tokens (11).',
    run(ctx) {
      for (const c of ctx.classes()) {
        const bad = [...new Set(c.tokens.map(twBase).filter((t) => TW_COLOR_UTIL.test(t)))];
        if (bad.length) ctx.report(c.index, 'Stock palette classes ' + short(bad.join(' '), 80) + '; use semantic token classes instead.');
      }
    },
  },
  {
    id: 'gradient-overuse', refs: ['AD-COLOR-GRADIENT-EVERYWHERE'], severity: 'warning',
    title: 'Gradient text or gradients piled up',
    help: 'Gradient text and many gradients per file stand in for a real palette. Use gradients only when the brief asks for them (81).',
    run(ctx) {
      const spots = [];
      for (const b of ctx.css.blocks) {
        const clipText = b.decls.some((d) => /^(?:-webkit-)?background-clip$/.test(d.prop) && /\btext\b/.test(d.value));
        const grad = b.decls.some((d) => /gradient\(/i.test(d.value));
        if (clipText && grad) ctx.report(b.index, 'Gradient text ("background-clip: text" over a gradient). Use a solid token color.');
      }
      for (const d of ctx.css.decls) for (const m of d.value.matchAll(/(?:linear|radial|conic)-gradient\(/gi)) spots.push(d.index + 0 * m.index);
      for (const c of ctx.classes()) {
        const t = c.tokens.map(twBase);
        if (t.includes('bg-clip-text') && t.some((x) => /^bg-(?:gradient-to|linear|radial|conic)/.test(x))) ctx.report(c.index, 'Gradient text (bg-clip-text over a gradient). Use a solid token color.');
        for (const x of t) if (/^bg-(?:gradient-to|linear|radial|conic)/.test(x)) spots.push(c.index);
      }
      if (spots.length > 3) ctx.report(spots.sort((a, b) => a - b)[3], spots.length + ' gradients in one file. Keep at most a few, and only when the brief calls for them.');
    },
  },
  // ===== typography =====
  {
    id: 'inter-default', refs: ['AD-TYPE-DEFAULT-SANS'], severity: 'warning',
    title: 'Inter or Geist set as the main face',
    help: 'The most common unconsidered default. Pick the face from the brief; if Inter is the brief\'s choice, waive with that reason (12).',
    run(ctx) {
      const FACE = /^(?:inter|geist)(?: variable| display| sans)?$/;
      for (const d of ctx.css.decls) {
        if ((d.prop === 'font-family' || /^--font/.test(d.prop)) && !d.at.some((a) => a.startsWith('@font-face')) && FACE.test(firstFamily(d.value))) ctx.report(d.index, 'Main font family is ' + firstFamily(d.value) + '. Choose it from the brief, or waive with the reason.');
      }
      const pats = [
        /fonts\.googleapis\.com\/css2?\?[^"'\s>]*family=(?:Inter|Geist)\b/g,
        /import\s*\{[^}]*\b(?:Inter|Geist)\b[^}]*\}\s*from\s*["']next\/font\/google["']/g,
        /from\s*["']geist\/font[\w/]*["']/g,
        /["']@fontsource(?:-variable)?\/(?:inter|geist)["']/g,
        /\bsans\s*:\s*\[\s*["'](?:Inter|Geist)\b/g,
      ];
      for (const re of pats) for (const m of ctx.text.matchAll(re)) ctx.report(m.index, 'Inter/Geist loaded as a main face. Choose it from the brief, or waive with the reason.');
    },
  },
  {
    id: 'font-family-count', refs: ['AD-TYPE-TOO-MANY-FAMILIES', 'PF-TYPE-DISCIPLINE'], severity: 'warning',
    title: 'More than two font families',
    help: 'One display face plus one text face, or one family in several weights. A monospace for code does not count (12).',
    project(ctxs) {
      // Per page: a file with the files it loads. A file loaded by a page is judged with it.
      const loaded = new Set(ctxs.flatMap((c) => linked(c, ctxs).slice(1)));
      const done = new Set();
      for (const page of ctxs.filter((c) => !loaded.has(c))) {
        const seen = new Map();
        for (const ctx of linked(page, ctxs)) for (const d of ctx.css.decls) {
          if (!(d.prop === 'font-family' || /^--font-(?!size|weight)/.test(d.prop)) || d.at.some((a) => a.startsWith('@font-face'))) continue;
          let f = firstFamily(d.value);
          if (!f || f.startsWith('var(') || GENERIC_FAMILIES.has(f) || isMono(f)) continue;
          if (SYSTEM_STACK.test(f)) f = 'system stack';
          if (!seen.has(f)) seen.set(f, { ctx, index: d.index });
        }
        if (seen.size <= 2) continue;
        const [third] = [...seen.values()].slice(2);
        const key = third.ctx.path + ':' + third.index;
        if (done.has(key)) continue;
        done.add(key);
        third.ctx.report(third.index, seen.size + ' font families on ' + page.path + ' (' + [...seen.keys()].join(', ') + '). Keep two at most.');
      }
    },
  },
  // ===== space and shape =====
  {
    id: 'off-scale-spacing', refs: ['PF-SPACE-SCALE'], severity: 'warning',
    title: 'Spacing off the 4px scale, or space-* utilities',
    help: 'Margins, paddings and gaps come from the 4px scale; flex/grid children are spaced with gap, not space-x/space-y (13).',
    run(ctx) {
      for (const d of ctx.css.decls) {
        if (!/^(?:margin|padding|gap|row-gap|column-gap|grid-gap|grid-row-gap|grid-column-gap|margin-[\w-]+|padding-[\w-]+)$/.test(d.prop)) continue;
        const off = [...d.value.matchAll(/(-?\d*\.?\d+)px\b/g)].map((m) => Math.abs(parseFloat(m[1]))).filter((n) => n > 2 && n % 4 !== 0);
        if (off.length) ctx.report(d.index, '"' + d.prop + ': ' + short(d.value) + '" is off the 4px scale (' + off.join('px, ') + 'px).');
      }
      for (const c of ctx.classes()) {
        const t = c.tokens.map(twBase);
        const arb = t.filter((x) => { const m = /^-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y)-\[(-?\d*\.?\d+)px\]$/.exec(x); return m && Math.abs(parseFloat(m[1])) % 4 !== 0; });
        if (arb.length) ctx.report(c.index, 'Arbitrary spacing ' + arb.join(' ') + ' is off the 4px scale.');
        const sp = t.filter((x) => /^-?space-[xy]-(?!reverse)/.test(x));
        if (sp.length) ctx.report(c.index, sp.join(' ') + ': space children with gap on the flex or grid parent instead.');
      }
    },
  },
  {
    id: 'heavy-shadow', refs: ['AD-COMP-HEAVY-SHADOW'], severity: 'warning',
    title: 'Heavy shadows or maximal radii everywhere',
    help: 'Keep to three elevation levels with soft shadows, and radii from the scale (14).',
    run(ctx) {
      // A named accent (43 card, data-motion-accent) carries its own glow; its card states the cost.
      const accentClasses = ctx.tags().filter((t) => t.attrs.has('data-motion-accent')).flatMap(classTokens).filter(Boolean);
      const isAccent = (sel) => /data-motion-accent/.test(sel) || accentClasses.some((c) => new RegExp('\\.' + c.replace(/[^\w-]/g, '\\$&') + '(?![\\w-])').test(sel));
      for (const d of ctx.css.decls) {
        if (d.prop !== 'box-shadow' || isAccent(d.selector || '')) continue;
        for (const sh of splitTop(d.value)) {
          const lens = lengthsPx(sh.replace(/\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix|color|var)\((?:[^()]|\([^()]*\))*\)/gi, ''));
          if (lens.length >= 3 && lens[2] >= 40) { ctx.report(d.index, 'box-shadow blur of ' + lens[2] + 'px reads as heavy; use an elevation token.'); break; }
        }
      }
      const count = (re) => { const hits = []; for (const c of ctx.classes()) for (const t of c.tokens) if (re.test(twBase(t))) hits.push(c.index); return hits; };
      const big = count(/^shadow-2xl$/);
      if (big.length >= 3) ctx.report(big[2], 'shadow-2xl used ' + big.length + ' times; keep heavy elevation for one overlay level.');
      const round = count(/^rounded-(?:3xl|\[(?:3[2-9]|[4-9]\d)px\])$/);
      if (round.length >= 3) ctx.report(round[2], 'Very large radius used ' + round.length + ' times; take radii from the scale.');
    },
  },
  // ===== decoration and imagery =====
  {
    id: 'traffic-light-chrome', refs: ['AD-IMG-DIV-MOCKUP'], severity: 'warning',
    title: 'Fake window chrome drawn with elements',
    help: 'Three red/yellow/green dots signal a browser or app window built from divs. Show the real product in a real screenshot (30, 81).',
    run(ctx) {
      for (const c of ctx.classes()) {
        const t = c.tokens.map(twBase);
        if (!(t.includes('rounded-full') && t.some((x) => /^bg-red-\d+/.test(x)))) continue;
        const win = ctx.text.slice(c.index, c.index + 700);
        if (/bg-(?:yellow|amber)-\d+/.test(win) && /bg-(?:green|emerald|lime)-\d+/.test(win)) { ctx.report(c.index, 'Red, yellow and green dots: window chrome drawn with elements.'); return; }
      }
      const hex = new Set([...ctx.text.matchAll(/#(ff5f57|ff5f56|ff605c|febc2e|ffbd2e|ffbd44|28c840|27c93f|28ca41|00ca4e)\b/gi)].map((m) => m[1].toLowerCase()));
      if (hex.size >= 2) {
        const m = /#(ff5f57|ff5f56|ff605c|febc2e|ffbd2e|ffbd44|28c840|27c93f|28ca41|00ca4e)\b/i.exec(ctx.text);
        ctx.report(m.index, 'Window-control colors found: window chrome drawn with elements.');
      }
    },
  },
  {
    id: 'blur-orbs', refs: ['AD-IMG-BLOB-FILLER'], severity: 'warning',
    title: 'Blurred decorative orbs',
    help: 'Large blurred circles placed behind content are filler. Use imagery or color that carries meaning (30, 81).',
    run(ctx) {
      for (const c of ctx.classes()) {
        const t = c.tokens.map(twBase);
        const blur = t.some((x) => /^blur-(?:2xl|3xl)$/.test(x) || (/^blur-\[(\d+)px\]$/.test(x) && parseInt(x.slice(6), 10) >= 32));
        if (blur && t.includes('rounded-full') && (t.includes('absolute') || t.includes('fixed'))) ctx.report(c.index, 'Absolutely placed, blurred, round shape: decorative orb.');
      }
      for (const b of ctx.css.blocks) {
        const f = b.decls.find((d) => d.prop === 'filter' && /blur\(\s*(\d+)px/.test(d.value) && parseInt(/blur\(\s*(\d+)px/.exec(d.value)[1], 10) >= 32);
        const round = b.decls.some((d) => d.prop === 'border-radius' && /^(?:50%|100%|9{3,}px)$/.test(d.value.trim()));
        if (f && round) ctx.report(b.index, 'Round shape with filter: blur(' + /blur\(\s*(\d+)px/.exec(f.value)[1] + 'px): decorative orb.');
      }
    },
  },
  {
    id: 'placeholder-imagery', refs: ['AD-IMG-STOCK-FILLER'], severity: 'warning',
    title: 'Placeholder image service',
    help: 'Placeholder services ship filler pictures that say nothing. Use the real image, or a sized, labelled slot (16).',
    run(ctx) {
      const re = /(?:https?:)?\/\/(?:[\w-]+\.)*(?:placehold\.co|placeholder\.com|picsum\.photos|dummyimage\.com|placekitten\.com|loremflickr\.com|fakeimg\.pl|source\.unsplash\.com|placeimg\.com|placebear\.com)\b/gi;
      for (const m of ctx.text.matchAll(re)) ctx.report(m.index, 'Placeholder image from ' + m[0].replace(/^(?:https?:)?\/\//, '') + '.');
    },
  },
  {
    id: 'emoji-icons', refs: ['AD-COMP-EMOJI-ICONS', 'PF-ICON-SET'], severity: 'warning',
    title: 'Emoji used as interface icons',
    help: 'Emoji render differently per platform and read badly with screen readers. Use one SVG icon set (15).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        const iconish = /\bicon\b/i.test(String(tag.attrs.get('class')?.value ?? tag.attrs.get('classname')?.value ?? ''));
        if (!/^(?:button|a|li|h[1-6]|th|dt|summary|label)$/.test(tag.lname) && !iconish) continue;
        const inner = ctx.inner(tag);
        const txt = inner ? visibleText(inner) : '';
        const lead = new RegExp('^\\s*' + EMOJI.source, 'u');
        if (txt && (lead.test(txt) || (iconish && EMOJI.test(txt)))) ctx.report(tag.index, '<' + tag.lname + '> uses an emoji as an icon: "' + short(visibleText(inner), 30) + '".');
      }
    },
  },
  {
    id: 'icon-font', refs: ['PF-ICON-SET'], severity: 'warning',
    title: 'Icon font instead of SVG icons',
    help: 'Icon fonts fail when fonts are blocked, are announced as letters, and blur at odd sizes. Use inline or sprite SVG (15).',
    run(ctx) {
      const link = /(?:href|@import)\s*=?\s*(?:url\()?["']?[^"'\s)]*(?:font-?awesome|fonts\.googleapis\.com\/(?:icon|css2?)\?family=Material\+(?:Icons|Symbols)|bootstrap-icons[^"'\s)]*\.css|ionicons[^"'\s)]*\.css)/i.exec(ctx.text);
      if (link) { ctx.report(link.index, 'Icon font stylesheet loaded.'); return; }
      for (const c of ctx.classes()) {
        const t = c.tokens;
        const fa = t.some((x) => /^fa[srlbd]?$|^fa-(?:solid|regular|light|brands|duotone)$/.test(x)) && t.some((x) => /^fa-[\w-]+$/.test(x));
        const other = t.some((x) => /^(?:material-icons(?:-\w+)?|material-symbols-\w+|glyphicon|icofont-[\w-]+)$/.test(x)) || (t.includes('bi') && t.some((x) => /^bi-[\w-]+$/.test(x)));
        if (fa || other) { ctx.report(c.index, 'Icon font classes ' + short(c.value.trim(), 50) + '.'); return; }
      }
    },
  },
  // ===== motion =====
  {
    id: 'scroll-reveal-overuse', refs: ['AD-MOTION-REVEAL-EVERYTHING'], severity: 'warning',
    title: 'Everything animates in on scroll',
    help: 'Uniform reveal-on-scroll delays reading and adds no meaning. Keep motion for state change and feedback (40).',
    run(ctx) {
      const re = /\bdata-aos\s*=|\bwhileInView\b|\bdata-sal\s*=|\bdata-scroll-reveal\b|\bScrollReveal\(\)|\banimate__(?:fadeIn|slideIn|zoomIn)\w*/g;
      const hits = [...ctx.text.matchAll(re)];
      if (hits.length >= 4) ctx.report(hits[3].index, hits.length + ' scroll-reveal animations in one file. Reveal only what the story needs.');
    },
  },
  {
    id: 'autoplay-carousel', refs: ['AD-MOTION-AUTOPLAY-PARALLAX'], severity: 'warning',
    title: 'Carousel that advances on its own',
    help: 'Auto-advancing slides move content away from readers and need a pause control (WCAG 2.2.2, 23).',
    run(ctx) {
      const re = /\bautoplay\s*:\s*(?:true|\{|\d)|\bautoPlay\s*[:=]\s*\{?\s*true|\bdata-(?:bs-)?ride\s*=\s*["']carousel["']|\bdata-autoplay\b(?!\s*=\s*["'](?:false|0)["'])|\bAutoplay\s*\(|<swiper-container\b[^>]*\bautoplay|\bautoplaySpeed\b/g;
      const lines = new Set();
      for (const m of ctx.text.matchAll(re)) {
        const line = ctx.pos(m.index).line;
        if (!lines.has(line)) { lines.add(line); ctx.report(m.index, 'Carousel autoplay. Let people advance it, or add a visible pause and stop it under reduced motion.'); }
      }
    },
  },
  {
    id: 'missing-reduced-motion', refs: ['PF-MOTION-REDUCED'], severity: 'error',
    title: 'Animation without a reduced-motion path',
    help: 'Non-essential motion must stop or soften under prefers-reduced-motion: reduce (WCAG 2.3.3, 23).',
    project(ctxs) {
      // Judged per animating file, with the files it loads and the pages that load it (and what
      // those pages load); a
      // Motion <MotionConfig reducedMotion> provider covers the whole app.
      const handled = /prefers-reduced-motion|\bmotion-(?:reduce|safe):|useReducedMotion|reducedMotion\s*[=:]/;
      if (ctxs.some((c) => /<MotionConfig\b[^>]*reducedMotion/.test(c.text))) return;
      for (const ctx of ctxs) {
        const group = new Set(linked(ctx, ctxs));
        for (const c of ctxs) { const l = linked(c, ctxs); if (l.includes(ctx)) l.forEach((x) => group.add(x)); }
        if ([...group].some((c) => handled.test(c.text))) continue;
        const kf = ctx.css.blocks.find((b) => /^@(?:-webkit-)?keyframes\b/i.test(b.head));
        const anim = ctx.css.decls.find((d) => (/^animation(?:-name)?$/.test(d.prop) && !/^none\b/.test(d.value)) || (d.prop === 'scroll-behavior' && d.value.includes('smooth')));
        let idx = kf ? kf.index : anim ? anim.index : -1;
        if (idx < 0) for (const c of ctx.classes()) if (c.tokens.some((t) => /^animate-(?!none\b)/.test(twBase(t)))) { idx = c.index; break; }
        if (idx < 0) {
          const js = /\bfrom\s*["'](?:framer-motion|motion\/react|motion|gsap|animejs|aos|lottie-web)["']|\.animate\(\s*\[|\bgsap\.(?:to|from|fromTo|timeline)\(|<script[^>]+src=["'][^"']*(?:gsap|aos|anime)[^"']*["']/.exec(ctx.text);
          if (js) idx = js.index;
        }
        if (idx >= 0) ctx.report(idx, 'Motion found but no prefers-reduced-motion handling in this file or the files it loads.');
      }
    },
  },
  {
    id: 'layout-animation', refs: ['PF-MOTION-PROPS'], severity: 'warning',
    title: 'Transition or keyframes on layout properties, or transition: all',
    help: 'Animate transform and opacity; layout properties repaint and reflow every frame. Name the properties you transition (40).',
    run(ctx) {
      for (const d of ctx.css.decls) {
        if (d.prop !== 'transition' && d.prop !== 'transition-property') continue;
        if (/^(?:none|var\()/.test(d.value)) continue;
        for (const item of splitTop(d.value)) {
          const toks = item.split(/\s+/);
          const prop = d.prop === 'transition-property' ? toks[0] : toks.find((t) => !TIMING_TOKEN.test(t));
          if (!prop || prop === 'all') { ctx.report(d.index, '"' + d.prop + ': ' + short(d.value) + '" transitions every property; list transform/opacity explicitly.'); break; }
          if (LAYOUT_PROP.test(prop)) { ctx.report(d.index, 'Transition on "' + prop + '" forces layout each frame; animate transform or opacity.'); break; }
        }
      }
      for (const b of ctx.css.blocks) {
        if (!/^@(?:-webkit-)?keyframes\b/i.test(b.head)) continue;
        const frames = ctx.css.blocks.filter((x) => x.parent === b);
        const hit = frames.flatMap((f) => f.decls).find((d) => LAYOUT_PROP.test(d.prop));
        if (hit) ctx.report(b.index, 'Keyframes animate "' + hit.prop + '"; animate transform or opacity.');
      }
      for (const c of ctx.classes()) if (c.tokens.some((t) => twBase(t) === 'transition-all')) ctx.report(c.index, 'transition-all animates layout properties too; use transition-transform / transition-opacity / transition-colors.');
    },
  },
  {
    id: 'animation-debug-markers', refs: ['PF-MOTION-DEBUG', 'AD-MOTION-DEBUG-MARKERS'], severity: 'warning',
    title: 'Animation debug helpers left in the source',
    help: 'Scroll markers, timeline scrubbers and animation devtools belong in development builds only (81, 82).',
    run(ctx) {
      if (ctx.kind.lang === 'css') return;
      const re = /\bmarkers\s*:\s*(?:true|\{)|\bGSDevTools\b|\bshowMarkers\b|\baddIndicators\s*\(|\bdebug\s*:\s*true\b(?=[^\n]*(?:scroll|lenis|locomotive))/g;
      for (const m of ctx.text.matchAll(re)) ctx.report(m.index, 'Animation debug helper "' + m[0].trim() + '" left in; load it only in development.');
    },
  },
  // ===== content =====
  {
    id: 'generic-button-label', refs: ['AD-COPY-GENERIC-ACTION', 'PF-COPY-ACTION-LABELS'], severity: 'warning',
    title: 'Button named "Submit" / "OK"',
    help: 'Name the action and its object ("Create account", "Save changes") (60).',
    run(ctx) {
      const GENERIC = /^(?:submit|ok|okay|click here|click|go|soumettre|valider|cliquez ici)$/i;
      for (const tag of ctx.tags()) {
        if (tag.lname === 'button') {
          const inner = ctx.inner(tag);
          if (inner && !isDynamic(inner) && GENERIC.test(visibleText(inner))) ctx.report(tag.index, 'Button label "' + visibleText(inner) + '" does not name the action.');
        } else if (tag.lname === 'input' && !tag.spread) {
          const type = (attrValue(tag, 'type') || '').toLowerCase();
          if (type !== 'submit' && type !== 'button') continue;
          const v = attrValue(tag, 'value');
          if ((v === undefined && type === 'submit') || (v !== undefined && GENERIC.test(v.trim()))) ctx.report(tag.index, 'Submit control labelled "' + (v || 'Submit') + '"; name the action.');
        }
      }
    },
  },
  {
    id: 'filler-copy', refs: ['AD-COPY-VAGUE-PROOF'], severity: 'warning',
    title: 'Placeholder text or vague social proof',
    help: 'Lorem ipsum and "trusted by thousands" claims tell the reader nothing; use real, checkable copy (60).',
    run(ctx) {
      if (ctx.kind.lang === 'css') return;
      const re = /\blorem ipsum\b|\bdolor sit amet\b|\btrusted by (?:thousands|millions|hundreds)\b|\b(?:join|loved by|used by) (?:thousands|millions)\b|\bdes (?:milliers|millions) de (?:clients|utilisateurs|entreprises)\b/gi;
      let n = 0;
      for (const m of ctx.text.matchAll(re)) { if (n++ >= 5) break; ctx.report(m.index, 'Filler copy: "' + m[0] + '".'); }
    },
  },
  {
    id: 'vague-link-text', refs: ['PF-COPY-LINK-TEXT'], severity: 'warning',
    title: 'Link text that does not say where it goes',
    help: '"Click here", "Read more" out of context fail people scanning links (WCAG 2.4.4, 60).',
    run(ctx) {
      const VAGUE = /^(?:click here|here|read more|learn more|more|this link|link|cliquez ici|ici|en savoir plus|lire la suite|plus)$/i;
      for (const tag of ctx.tags()) {
        if (tag.lname !== 'a' && tag.name !== 'Link') continue;
        if (hasAttr(tag, 'aria-label', 'aria-labelledby')) continue;
        const inner = ctx.inner(tag);
        if (inner && !isDynamic(inner) && VAGUE.test(visibleText(inner))) ctx.report(tag.index, 'Link text "' + visibleText(inner) + '" does not name its destination.');
      }
    },
  },
  // ===== accessibility =====
  {
    id: 'clickable-non-control', refs: ['PF-A11Y-SEMANTIC'], severity: 'error',
    title: 'Click handler on a non-interactive element',
    help: 'Use <button> or <a href>. A div with a click handler is not focusable nor operable by keyboard (WCAG 2.1.1, 21).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        if (!/^(?:div|span|li|td|tr|p|img|section|article|svg|i)$/.test(tag.lname)) continue;
        const keys = [...tag.attrs.keys()];
        const click = keys.some((k) => /^(?:onclick|@click(?:\..+)?|v-on:click(?:\..+)?|on:click(?:\|.+)?|x-on:click(?:\..+)?)$/.test(k));
        const hx = keys.some((k) => /^hx-(?:get|post|put|patch|delete)$/.test(k)) && (!tag.attrs.has('hx-trigger') || /click/.test(attrValue(tag, 'hx-trigger')));
        if (!click && !hx) continue;
        const role = attrValue(tag, 'role') || '';
        const keyHandler = keys.some((k) => /^(?:onkey(?:down|up)|@key(?:down|up)(?:\..+)?|v-on:key(?:down|up).*|on:key(?:down|up).*|x-on:key(?:down|up).*)$/.test(k));
        if (INTERACTIVE_ROLES.test(role) && tag.attrs.has('tabindex') && keyHandler) continue;
        ctx.report(tag.index, '<' + tag.lname + '> handles clicks but is not a control; use <button> or <a href>.');
      }
    },
  },
  {
    id: 'positive-tabindex', refs: ['PF-A11Y-KEYBOARD'], severity: 'error',
    title: 'Positive tabindex',
    help: 'tabindex above 0 reorders focus away from reading order. Use 0, -1, or DOM order (WCAG 2.4.3, 22).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        const v = attrValue(tag, 'tabindex');
        if (v !== undefined && /^\s*[1-9]\d*\s*$/.test(v)) ctx.report(tag.index, 'tabindex="' + v.trim() + '" overrides the natural focus order.');
      }
    },
  },
  {
    id: 'focus-outline-removed', refs: ['PF-A11Y-KEYBOARD'], severity: 'error',
    title: 'Focus indicator removed without a replacement',
    help: 'Removing the outline needs a visible :focus-visible style in its place (WCAG 2.4.7, 22).',
    project(ctxs) {
      const removes = (d) => (d.prop === 'outline' && /^(?:none|0(?:px)?)\b/.test(d.value)) || (d.prop === 'outline-style' && /^none\b/.test(d.value)) || (d.prop === 'outline-width' && /^0(?:px)?\b/.test(d.value));
      const replacement = ctxs.some((ctx) => ctx.css.decls.some((d) => /:focus-visible|:focus-within|:focus\b/.test(d.selector) && !removes(d) && /^(?:outline|outline-color|outline-style|outline-width|box-shadow|border|border-color)$/.test(d.prop) && !/^none\b/.test(d.value)));
      for (const ctx of ctxs) {
        for (const d of ctx.css.decls) {
          if (!removes(d) || /:focus:not\(:focus-visible\)/.test(d.selector)) continue;
          const shadowOnly = ctx.css.decls.some((x) => x.selector === d.selector && x.prop === 'box-shadow' && !/^none\b/.test(x.value));
          if (shadowOnly) ctx.report(d.index, '"' + d.prop + ': ' + d.value + '" on "' + short(d.selector, 40) + '" leaves a box-shadow ring, which forced-colors mode removes: keep an outline (outline: 2px solid transparent beside the shadow, or a real outline with offset).');
          else if (/:focus-visible/.test(d.selector) || !replacement) ctx.report(d.index, '"' + d.prop + ': ' + d.value + '" on "' + short(d.selector, 40) + '" hides the focus ring with no visible replacement.');
        }
        for (const c of ctx.classes()) {
          const removed = c.tokens.some((t) => twBase(t) === 'outline-none');
          const restored = c.tokens.some((t) => /^(?:focus|focus-visible|focus-within|group-focus|peer-focus)[\w-]*:(?:!?)(?:ring(?!-0)|outline(?!-none)|shadow|border)/.test(t));
          if (removed && !restored) ctx.report(c.index, 'outline-none without a focus-visible ring (add focus-visible:ring-* or focus-visible:outline-*).');
        }
      }
    },
  },
  {
    id: 'input-without-label', refs: ['PF-A11Y-NAMES'], severity: 'error',
    title: 'Form field without a label',
    help: 'Each field needs a <label for>, a wrapping <label>, or aria-label/aria-labelledby. A placeholder is not a label (WCAG 1.3.1, 3.3.2, 33).',
    run(ctx) {
      const tags = ctx.tags();
      const fors = new Set(); let dynamicFor = false;
      const ranges = [];
      for (const t of tags) {
        if (t.lname !== 'label') continue;
        const f = t.attrs.get('for') || t.attrs.get('htmlfor');
        if (f) { if (f.dynamic) dynamicFor = true; else fors.add(String(f.value)); }
        const inner = ctx.inner(t);
        if (inner != null) ranges.push([t.end, t.end + inner.length]);
      }
      for (const t of tags) {
        if (!/^(?:input|select|textarea)$/.test(t.name) || t.spread) continue;
        const type = (attrValue(t, 'type') || 'text').toLowerCase();
        if (/^(?:hidden|submit|button|reset|image)$/.test(type)) continue;
        if (hasAttr(t, 'aria-label', 'aria-labelledby', 'title')) continue;
        const id = t.attrs.get('id');
        if (id && (id.dynamic ? dynamicFor : fors.has(String(id.value)))) continue;
        if (ranges.some(([a, b]) => t.index >= a && t.index < b)) continue;
        ctx.report(t.index, '<' + t.name + (type !== 'text' ? ' type="' + type + '"' : '') + '> has no label' + (t.attrs.has('placeholder') ? ' (the placeholder does not count)' : '') + '.');
      }
    },
  },
  {
    id: 'icon-button-unnamed', refs: ['PF-A11Y-NAMES'], severity: 'error',
    title: 'Icon-only button or link without an accessible name',
    help: 'Give icon-only controls aria-label or visually hidden text (WCAG 4.1.2, 15).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        if (tag.lname !== 'button' && !(tag.lname === 'a' && tag.attrs.has('href'))) continue;
        if (tag.spread || hasAttr(tag, 'aria-label', 'aria-labelledby', 'title')) continue;
        const inner = ctx.inner(tag);
        if (inner == null || visibleText(inner) || /\{[^}]*\}|\{\{|<\?|<%/.test(inner.replace(/<[^>]*>/g, ''))) continue;
        if (!/<(?:svg|img|i|span|[A-Z]\w*)\b/.test(inner)) continue;
        if (/sr-only|visually-hidden|screen-reader|<title>\s*\S/.test(inner) || /<img\b[^>]*\balt\s*=\s*["'][^"']+["']/.test(inner) || /aria-label\s*=/.test(inner)) continue;
        ctx.report(tag.index, 'Icon-only <' + tag.lname + '> has no accessible name; add aria-label.');
      }
    },
  },
  {
    id: 'document-basics', refs: ['PF-A11Y-DOCUMENT'], severity: 'error',
    title: 'Image without alt, or document without a language',
    help: 'Every <img> has alt (a description, or alt="" when decorative; WCAG 1.1.1) and <html> has lang (WCAG 3.1.1) (16, 20).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        if ((tag.lname === 'img' || tag.name === 'Image') && !tag.spread && !tag.attrs.has('alt')) ctx.report(tag.index, '<' + tag.name + '> has no alt attribute.');
        if (tag.lname === 'html' && !tag.spread && !hasAttr(tag, 'lang', 'xml:lang')) ctx.report(tag.index, '<html> has no lang attribute.');
      }
    },
  },
  {
    id: 'viewport-zoom-locked', refs: ['PF-A11Y-REFLOW'], severity: 'error',
    title: 'Zoom disabled in the viewport',
    help: 'user-scalable=no or maximum-scale=1 stops people from zooming (WCAG 1.4.4, 38).',
    run(ctx) {
      const LOCK = /user-scalable\s*=\s*(?:no|0)\b|maximum-scale\s*=\s*(?:1(?:\.0+)?|0?\.\d+)(?![\d.])/i;
      for (const tag of ctx.tags()) if (tag.lname === 'meta' && /viewport/i.test(attrValue(tag, 'name') || '') && LOCK.test(attrValue(tag, 'content') || '')) ctx.report(tag.index, 'Viewport meta blocks zoom: "' + attrValue(tag, 'content') + '".');
      for (const m of ctx.text.matchAll(/\buserScalable\s*:\s*false\b|\bmaximumScale\s*:\s*1(?![\d.])/g)) ctx.report(m.index, 'Viewport config blocks zoom (' + m[0] + ').');
    },
  },
  {
    id: 'img-unsized', refs: ['PF-IMPL-CLS'], severity: 'warning',
    title: 'Image without intrinsic size',
    help: 'width and height (or aspect-ratio) reserve space and prevent layout shift (CLS, 16, 71).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        if (tag.lname !== 'img' || tag.spread) continue;
        if (hasAttr(tag, 'width') && hasAttr(tag, 'height')) continue;
        const style = attrValue(tag, 'style') || '';
        if (/aspect-ratio/.test(style) || (/\bwidth\s*:/.test(style) && /\bheight\s*:/.test(style))) continue;
        const t = classTokens(tag);
        if (t.some((x) => /^(?:aspect-|size-)/.test(x)) || (t.some((x) => /^w-/.test(x)) && t.some((x) => /^h-/.test(x)))) continue;
        ctx.report(tag.index, '<img> has no width/height or aspect-ratio; it will shift layout when it loads.');
      }
    },
  },
  {
    id: 'font-face-no-display', refs: ['PF-IMPL-CLS'], severity: 'warning',
    title: 'Web font without font-display',
    help: 'Set font-display (optional or swap with metric overrides) so text renders and does not shift (71).',
    run(ctx) {
      for (const b of ctx.css.blocks) if (/^@font-face\b/i.test(b.head) && !b.decls.some((d) => d.prop === 'font-display')) ctx.report(b.index, '@font-face has no font-display.');
      for (const m of ctx.text.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'\s>)]*/g)) if (!/[?&]display=/.test(m[0]) && !/Material\+(?:Icons|Symbols)/.test(m[0])) ctx.report(m.index, 'Google Fonts URL without &display=.');
    },
  },
  // ===== ethics =====
  {
    id: 'prechecked-consent', refs: ['PF-ETHICS-CONSENT'], severity: 'error',
    title: 'Pre-ticked marketing or consent box',
    help: 'Consent must be an active choice: marketing, partner and tracking boxes start unticked (GDPR art. 4(11), 83).',
    run(ctx) {
      for (const tag of ctx.tags()) {
        if (tag.lname !== 'input' || (attrValue(tag, 'type') || '').toLowerCase() !== 'checkbox') continue;
        const c = tag.attrs.get('checked') || tag.attrs.get('defaultchecked');
        if (!c || /^\{?\s*false\s*\}?$/.test(String(c.value))) continue;
        const around = ctx.text.slice(tag.index, tag.end) + ctx.text.slice(tag.end, tag.end + 200).split(/<input\b|<\/label>|\n/)[0];
        if (/newsletter|marketing|consent|offers|partners?\b|promo|tracking|cookies?|subscribe|partenaires|offres|publicit|consentement/i.test(around)) ctx.report(tag.index, 'Checkbox for marketing/consent is ticked by default.');
      }
    },
  },
];
