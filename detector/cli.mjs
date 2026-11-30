#!/usr/bin/env node
// Atelier detector CLI. Meant for CI and servers (it reads files, it renders nothing).
//
//   design-skill-detect [paths...] [--format text|json|sarif] [--output file]
//                       [--fail-on warning|error] [--strict-waivers] [--ignore <substr>]...
//                       [--today YYYY-MM-DD] [--list-rules]
//
// Exit codes: 0 clean; 2 findings (or stale/expired/invalid waivers with --strict-waivers);
// 1 usage or internal error.

import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checks } from './rules.mjs';
import { listFiles, scan } from './engine.mjs';
import { toJson, toSarif, toText, summary } from './report.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const version = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8')).version;

export function main(argv) {
  const opts = { paths: [], format: 'text', output: null, failOn: 'warning', strictWaivers: false, ignore: [], today: undefined, list: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { const v = argv[++i]; if (v === undefined) throw new Error(a + ' needs a value'); return v; };
    if (a === '--format') opts.format = val();
    else if (a === '--output' || a === '-o') opts.output = val();
    else if (a === '--fail-on') opts.failOn = val();
    else if (a === '--strict-waivers') opts.strictWaivers = true;
    else if (a === '--ignore') opts.ignore.push(val());
    else if (a === '--today') opts.today = val();
    else if (a === '--list-rules') opts.list = true;
    else if (a === '--help' || a === '-h') { process.stdout.write(usage()); return 0; }
    else if (a.startsWith('-')) throw new Error('unknown option ' + a);
    else opts.paths.push(a);
  }
  if (!['text', 'json', 'sarif'].includes(opts.format)) throw new Error('--format must be text, json or sarif');
  if (!['warning', 'error'].includes(opts.failOn)) throw new Error('--fail-on must be warning or error');
  if (opts.list) {
    process.stdout.write(checks.map((c) => c.id.padEnd(24) + c.severity.padEnd(8) + c.refs.join(',').padEnd(44) + c.title).join('\n') + '\n');
    return 0;
  }
  const paths = opts.paths.length ? opts.paths : ['.'];
  const files = listFiles(paths.map((p) => resolve(p)), { ignore: opts.ignore });
  const result = scan(files.map((path) => ({ path })), { root: process.cwd(), today: opts.today });
  const failing = result.findings.filter((f) => opts.failOn === 'warning' || f.severity === 'error');
  const s = summary(result);
  const badWaivers = s.staleWaivers + s.expiredWaivers + s.invalidWaivers;
  const exitCode = failing.length || (opts.strictWaivers && badWaivers) ? 2 : 0;
  const meta = { version, exitCode };
  const out = opts.format === 'json' ? toJson(result, meta) : opts.format === 'sarif' ? toSarif(result, meta, checks) : toText(result);
  if (opts.output) writeFileSync(opts.output, out + '\n');
  else process.stdout.write(out + '\n');
  if (opts.output && opts.format !== 'text') process.stderr.write(toText(result).split('\n').pop() + '\n');
  return exitCode;
}

function usage() {
  return [
    'Atelier detector: mechanical design checks mapped to 80-preflight / 81-anti-defaults rule ids.',
    '',
    '  design-skill-detect [paths...] [options]',
    '',
    '  --format text|json|sarif   output format (default text)',
    '  --output, -o <file>        write the report to a file',
    '  --fail-on warning|error    lowest severity that fails the run (default warning)',
    '  --strict-waivers           stale, expired or invalid waivers also fail the run',
    '  --ignore <substring>       skip paths containing it (repeatable)',
    '  --today YYYY-MM-DD         date used for waiver expiry',
    '  --list-rules               print the checks and their rule ids',
    '',
    'Waive in a comment: atelier-ignore <id>[,<id>] [until=YYYY-MM-DD] -- <reason>',
    'Exit: 0 clean, 2 findings, 1 usage error.',
    '',
  ].join('\n');
}

// realpath: an npm bin is a symlink, and import.meta.url is the resolved file.
const invoked = process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url);
if (invoked) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { process.stderr.write('atelier-detect: ' + e.message + '\n'); process.exitCode = 1; }
}
