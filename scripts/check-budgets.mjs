#!/usr/bin/env node
// Size budget per context-loaded file (references, presets, steering verbs, SKILL.md,
// AGENTS.md). Run in CI: exit 1 when a file is over budget.
// Why: Agent Skills keep SKILL.md under 500 lines and load references on demand; Codex
// truncates AGENTS.md at 32 KiB. Budgets keep each module small enough to load 1-3 per task.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'scripts', 'budgets.json'), 'utf8'));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

export function checkBudgets() {
  const rows = [];
  const files = walk(join(root, 'skills')).filter((p) => p.endsWith('.md'));
  if (existsSync(join(root, 'AGENTS.md'))) files.push(join(root, 'AGENTS.md'));
  for (const p of files) {
    const rel = relative(root, p).split(sep).join('/');
    const text = readFileSync(p, 'utf8');
    const bytes = Buffer.byteLength(text);
    const lines = text.split('\n').length;
    let budget, lineBudget = null;
    if (rel === 'AGENTS.md') budget = cfg.defaults.agents;
    else if (rel.endsWith('/SKILL.md')) { budget = cfg.defaults.skill.bytes; lineBudget = cfg.defaults.skill.lines; }
    else if (rel.includes('/references/presets/')) budget = cfg.defaults.preset;
    else if (rel.includes('/references/steer/')) budget = cfg.defaults.steer;
    else budget = cfg.defaults.reference;
    if (cfg.files[rel] !== undefined) budget = cfg.files[rel];
    const over = bytes > budget || (lineBudget !== null && lines > lineBudget);
    rows.push({ file: rel, bytes, budget, lines, lineBudget, over });
  }
  return rows;
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invoked) {
  const rows = checkBudgets();
  const over = rows.filter((r) => r.over);
  for (const r of rows.sort((a, b) => b.bytes / b.budget - a.bytes / a.budget)) {
    const pct = Math.round((r.bytes / r.budget) * 100);
    process.stdout.write((r.over ? 'OVER ' : '     ') + String(pct).padStart(3) + '%  ' + String(r.bytes).padStart(6) + ' / ' + String(r.budget).padEnd(6) + (r.lineBudget ? ' ' + r.lines + '/' + r.lineBudget + ' lines ' : ' ') + r.file + '\n');
  }
  process.stdout.write('\n' + rows.length + ' files, ' + over.length + ' over budget.\n');
  process.exitCode = over.length ? 1 : 0;
}
