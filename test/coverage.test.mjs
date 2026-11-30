// Every rule id in the reference files is either detected by a check or marked manual
// with a reason; every id the detector claims exists in the catalog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checks } from '../detector/rules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const refs = join(root, 'skills', 'design', 'references');
const catalog = JSON.parse(readFileSync(join(root, 'detector', 'catalog.json'), 'utf8')).rules;
const ID_RE = /<!--\s*id:\s*((?:AD|PF)-[A-Z0-9-]+)\s*-->/g;
const idsIn = (f) => [...readFileSync(join(refs, f), 'utf8').matchAll(ID_RE)].map((m) => m[1]);
const refIds = [...idsIn('80-preflight.md'), ...idsIn('81-anti-defaults.md')];
const claimed = new Set(checks.flatMap((c) => c.refs));

test('rule ids in the references are unique', () => {
  assert.equal(new Set(refIds).size, refIds.length, 'duplicate rule id in 80/81');
});

test('every rule id in 80/81 is detected or marked manual', () => {
  const unknown = refIds.filter((id) => !catalog[id]);
  assert.deepEqual(unknown, [], 'add these ids to detector/catalog.json as detected or manual');
  for (const id of refIds) {
    const e = catalog[id];
    if (e.mode === 'detected') assert.ok(claimed.has(id), id + ' is marked detected but no check lists it in refs');
    else assert.ok(e.mode === 'manual' && e.reason, id + ' is manual without a reason');
  }
});

test('catalog and checks agree', () => {
  for (const [id, e] of Object.entries(catalog)) {
    assert.match(id, /^(?:AD|PF)-[A-Z0-9-]+$/);
    assert.ok(e.mode === 'detected' || (e.mode === 'manual' && e.reason), id);
    if (e.mode === 'detected') assert.ok(claimed.has(id), id + ' is detected but no check lists it');
  }
  for (const id of claimed) assert.equal(catalog[id]?.mode, 'detected', 'check ref ' + id + ' must be a detected catalog entry');
});

test('catalog ids exist in the references, except proposed ones', (t) => {
  if (refIds.length === 0) {
    t.diagnostic('80/81 carry no <!-- id: ... --> comments yet; expected: ' + Object.keys(catalog).filter((id) => !catalog[id].proposed).join(' '));
    return;
  }
  const missing = Object.keys(catalog).filter((id) => !catalog[id].proposed && !refIds.includes(id));
  assert.deepEqual(missing, [], 'catalog ids absent from 80/81: rename them in catalog.json or add the id comment');
  const landed = Object.keys(catalog).filter((id) => catalog[id].proposed && refIds.includes(id));
  if (landed.length) t.diagnostic('now present in 80, drop "proposed": ' + landed.join(' '));
  const pending = Object.keys(catalog).filter((id) => catalog[id].proposed && !refIds.includes(id));
  if (pending.length) t.diagnostic('proposed ids for 80 items without an id yet: ' + pending.join(' '));
});
