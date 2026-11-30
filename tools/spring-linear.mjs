#!/usr/bin/env node
// spring-linear.mjs: turn a spring (visual duration + bounce) into a CSS linear() easing
// plus a cubic-bezier() fallback. Our own formulation (damped harmonic oscillator, closed form).
// Dev tool for the design-skill repo: run it on the VPS, publish the CSS it prints.
//
// Model
//   damping ratio  zeta = 1 - bounce            (bounce 0 = critically damped, no overshoot)
//   natural freq   w0   = 2*PI / visualDuration (a no-bounce spring has covered ~98.6% of the
//                                               way when the visual duration ends)
//   rest time      first t after which |1 - x(t)| stays below REST_EPSILON
// The CSS duration to pair with the linear() curve is the rest time, not the visual duration.
//
// Usage
//   node tools/spring-linear.mjs                         print the default token set
//   node tools/spring-linear.mjs --name ui --visual 250 --bounce 0.1 [--points 18]
//                                [--context product|marketing]

export const REST_EPSILON = 0.001;
export const BOUNCE_LIMIT = { product: 0.15, marketing: 0.25 };
export const MIN_POINTS = 16;
export const MAX_POINTS = 20;

export function position(t, visualMs, bounce) {
  const T = visualMs / 1000;
  const w0 = (2 * Math.PI) / T;
  const zeta = 1 - bounce;
  if (zeta >= 1) return 1 - (1 + w0 * t) * Math.exp(-w0 * t);
  const wd = w0 * Math.sqrt(1 - zeta * zeta);
  const decay = Math.exp(-zeta * w0 * t);
  return 1 - decay * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
}

export function restTimeMs(visualMs, bounce) {
  const T = visualMs / 1000;
  const dt = T / 4000;
  let last = 0;
  for (let t = 0; t <= 30 * T; t += dt) {
    if (Math.abs(1 - position(t, visualMs, bounce)) >= REST_EPSILON) last = t;
  }
  return Math.ceil((last * 1000) / 10) * 10; // round up to 10 ms
}

const round = (v, d = 4) => Number(v.toFixed(d));

export function linearStops(visualMs, bounce, points = 18) {
  if (!Number.isInteger(points) || points < MIN_POINTS || points > MAX_POINTS) {
    throw new RangeError(`points must be an integer from ${MIN_POINTS} to ${MAX_POINTS}`);
  }
  const rest = restTimeMs(visualMs, bounce) / 1000;
  const stops = [];
  for (let i = 0; i < points; i++) {
    const t = (rest * i) / (points - 1);
    stops.push(i === 0 ? 0 : i === points - 1 ? 1 : round(position(t, visualMs, bounce)));
  }
  return stops;
}

// cubic-bezier(x1, y1, x2, y2) evaluated as y at progress x, as CSS does.
function bezierAt(x, x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  let lo = 0, hi = 1, s = x;
  for (let i = 0; i < 30; i++) {
    const xs = ((ax * s + bx) * s + cx) * s;
    if (Math.abs(xs - x) < 1e-6) break;
    if (xs < x) lo = s; else hi = s;
    s = (lo + hi) / 2;
  }
  return ((ay * s + by) * s + cy) * s;
}

// Least-squares fit of a cubic-bezier to the spring over its rest time (coarse grid, then refine).
export function fitCubicBezier(visualMs, bounce) {
  const rest = restTimeMs(visualMs, bounce) / 1000;
  const samples = [];
  for (let i = 1; i < 40; i++) samples.push([i / 40, position((rest * i) / 40, visualMs, bounce)]);
  const err = (p) => samples.reduce((acc, [x, y]) => acc + (bezierAt(x, ...p) - y) ** 2, 0);
  const yMax = bounce === 0 ? 1 : 2; // a spring without bounce gets a fallback without overshoot
  let best = [0.2, 0.8, 0.2, 1], bestErr = err(best);
  const search = (centre, step, span) => {
    const [cx1, cy1, cx2, cy2] = centre;
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++)
      for (let c = -span; c <= span; c++) for (let d = -span; d <= span; d++) {
        const p = [cx1 + a * step, cy1 + b * step, cx2 + c * step, cy2 + d * step];
        if (p[0] < 0 || p[0] > 1 || p[2] < 0 || p[2] > 1 || p[1] < 0 || p[1] > yMax || p[3] < 0 || p[3] > yMax) continue;
        const e = err(p);
        if (e < bestErr) { bestErr = e; best = p; }
      }
  };
  search([0.5, 1, 0.5, 1], 0.1, 5);
  search(best, 0.02, 4);
  search(best, 0.005, 3);
  return best.map((v) => round(v, 3));
}

export function springToken({ name, visualMs, bounce, points = 18, context = 'product' }) {
  if (!(name && /^[a-z][a-z0-9-]*$/.test(name))) throw new TypeError('name must be kebab-case');
  if (!(visualMs > 0)) throw new RangeError('visual duration must be > 0 ms');
  const limit = BOUNCE_LIMIT[context];
  if (limit === undefined) throw new RangeError('context must be product or marketing');
  if (!(bounce >= 0 && bounce <= limit)) throw new RangeError(`bounce must be 0..${limit} on ${context} surfaces`);
  const stops = linearStops(visualMs, bounce, points);
  return {
    name, visualMs, bounce, context,
    restMs: restTimeMs(visualMs, bounce),
    linear: `linear(${stops.join(', ')})`,
    cubic: `cubic-bezier(${fitCubicBezier(visualMs, bounce).join(', ')})`,
  };
}

export const DEFAULT_SET = [
  { name: 'press', visualMs: 150, bounce: 0, context: 'product' },
  { name: 'ui', visualMs: 250, bounce: 0.1, context: 'product' },
  { name: 'pop', visualMs: 400, bounce: 0.25, context: 'marketing' },
];

export function toCss(tokens) {
  const head = tokens.map((t) =>
    `  --spring-${t.name}-duration: ${t.restMs}ms; /* looks done at ${t.visualMs}ms, bounce ${t.bounce} (${t.context}) */\n  --spring-${t.name}: ${t.cubic};`).join('\n');
  const upgrade = tokens.map((t) => `    --spring-${t.name}: ${t.linear};`).join('\n');
  return `:root {\n${head}\n}\n@supports (transition-timing-function: linear(0, 1)) {\n  :root {\n${upgrade}\n  }\n}\n`;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, '');
    if (!key || argv[i + 1] === undefined) throw new TypeError(`missing value for ${argv[i]}`);
    out[key] = argv[i + 1];
  }
  return out;
}

const isMain = import.meta.url === new URL(process.argv[1], 'file://').href
  || import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') ?? '\0');
if (isMain) {
  try {
    const a = parseArgs(process.argv.slice(2));
    const tokens = a.name
      ? [springToken({ name: a.name, visualMs: Number(a.visual), bounce: Number(a.bounce ?? 0),
          points: Number(a.points ?? 18), context: a.context ?? 'product' })]
      : DEFAULT_SET.map(springToken);
    process.stdout.write(toCss(tokens));
  } catch (e) {
    process.stderr.write(`spring-linear: ${e.message}\n`);
    process.exit(1);
  }
}
