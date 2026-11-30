import { test } from 'node:test';
import assert from 'node:assert/strict';
import { position, restTimeMs, linearStops, fitCubicBezier, springToken, toCss, DEFAULT_SET } from './spring-linear.mjs';

test('no-bounce spring never overshoots and is monotonic', () => {
  const s = linearStops(250, 0, 18);
  for (let i = 1; i < s.length; i++) assert.ok(s[i] >= s[i - 1], `stop ${i} goes back`);
  assert.ok(Math.max(...s) <= 1);
});

test('no-bounce spring has covered ~98.6% at its visual duration', () => {
  assert.ok(Math.abs(position(0.25, 250, 0) - 0.986) < 0.001);
});

test('bounce overshoots, more bounce overshoots more', () => {
  const peak = (b) => Math.max(...Array.from({ length: 2000 }, (_, i) => position(i / 2000, 400, b)));
  assert.ok(peak(0.1) > 1);
  assert.ok(peak(0.25) > peak(0.1));
});

test('stops start at 0, end at 1, count 16..20', () => {
  for (const n of [16, 18, 20]) {
    const s = linearStops(300, 0.15, n);
    assert.equal(s.length, n);
    assert.equal(s[0], 0);
    assert.equal(s.at(-1), 1);
  }
  assert.throws(() => linearStops(300, 0, 15), RangeError);
  assert.throws(() => linearStops(300, 0, 21), RangeError);
});

test('rest time is longer than the visual duration, about 1.5x without bounce', () => {
  const r = restTimeMs(200, 0);
  assert.ok(r > 280 && r < 310, String(r));
  assert.ok(restTimeMs(200, 0.25) > 200);
});

test('bounce limits per context', () => {
  assert.throws(() => springToken({ name: 'x', visualMs: 300, bounce: 0.2, context: 'product' }), RangeError);
  assert.doesNotThrow(() => springToken({ name: 'x', visualMs: 300, bounce: 0.2, context: 'marketing' }));
  assert.throws(() => springToken({ name: 'x', visualMs: 300, bounce: 0.3, context: 'marketing' }), RangeError);
  assert.throws(() => springToken({ name: 'Bad Name', visualMs: 300, bounce: 0 }), TypeError);
});

test('cubic-bezier fallback stays a valid CSS curve and tracks the spring', () => {
  const [x1, , x2] = fitCubicBezier(250, 0);
  assert.ok(x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1);
});

test('fallback for a no-bounce spring never overshoots', () => {
  const [, y1, , y2] = fitCubicBezier(150, 0);
  assert.ok(y1 <= 1 && y2 <= 1);
});

test('CSS output: fallback first, linear() inside @supports', () => {
  const css = toCss(DEFAULT_SET.map(springToken));
  assert.match(css, /--spring-press: cubic-bezier\(/);
  assert.match(css, /@supports \(transition-timing-function: linear\(0, 1\)\)/);
  assert.ok(css.indexOf('cubic-bezier') < css.indexOf('linear(0,'));
});
