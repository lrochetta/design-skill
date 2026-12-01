// The package as npm users get it: pack the repository, install the tarball in a scratch
// project, and run each bin through node_modules/.bin (a symlink on POSIX), so a main-module
// guard that compares the symlink with the real file is caught. Needs npm; runs offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const npm = spawnSync('npm', ['--version'], { encoding: 'utf8' });
const skip = process.platform === 'win32' ? 'POSIX bin symlinks only' : npm.status !== 0 ? 'npm not available' : false;

test('packed bins run their main and exit 2 on a bad input', { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-bins-'));
  const pack = spawnSync('npm', ['pack', '--silent', '--pack-destination', dir], { cwd: root, encoding: 'utf8' });
  assert.equal(pack.status, 0, pack.stderr);
  const tarball = join(dir, pack.stdout.trim().split('\n').pop());
  const app = join(dir, 'app');
  spawnSync('mkdir', [app]);
  writeFileSync(join(app, 'package.json'), '{"name":"bins-check","version":"1.0.0","private":true}\n');
  const inst = spawnSync('npm', ['i', '--offline', '--no-audit', '--no-fund', '--ignore-scripts', tarball], { cwd: app, encoding: 'utf8' });
  assert.equal(inst.status, 0, inst.stderr);
  const bin = (name, args) => spawnSync(join(app, 'node_modules', '.bin', name), args, { cwd: app, encoding: 'utf8' });

  writeFileSync(join(app, 'bad.css'), 'button:focus { outline: none; }\n');
  const det = bin('design-skill-detect', ['bad.css']);
  assert.equal(det.status, 2, 'design-skill-detect: ' + det.stdout + det.stderr);
  assert.match(det.stdout, /focus-outline-removed/);
  const via = bin('design-skill', ['detect', 'bad.css']);
  assert.equal(via.status, 2, 'design-skill detect: ' + via.stdout + via.stderr);

  const spec = JSON.parse(readFileSync(join(root, 'tests', 'design-moodboard', 'sample', 'direction-b.json'), 'utf8'));
  spec.colors.text = spec.colors.surface; // text on its own background: a contrast failure
  writeFileSync(join(app, 'bad-spec.json'), JSON.stringify(spec));
  const mb = bin('design-skill-moodboard', ['check', 'bad-spec.json']);
  assert.equal(mb.status, 2, 'design-skill-moodboard: ' + mb.stdout + mb.stderr);

  const ex = bin('design-skill-extract', ['file:///etc/passwd']);
  assert.equal(ex.status, 1, 'design-skill-extract ran nothing: ' + ex.stdout + ex.stderr);
  assert.match(ex.stderr, /only http/);
  const cap = bin('design-skill-capture', []);
  assert.notEqual(cap.status, 0, 'design-skill-capture ran nothing');
  assert.match(cap.stderr, /playwright not found|usage:/);
});
