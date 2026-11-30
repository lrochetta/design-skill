import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBudgets } from '../scripts/check-budgets.mjs';

test('every context-loaded file is within its size budget', () => {
  const rows = checkBudgets();
  assert.ok(rows.length > 40, 'expected the references to be scanned');
  const over = rows.filter((r) => r.over).map((r) => r.file + ' ' + r.bytes + '/' + r.budget + (r.lineBudget ? ' (' + r.lines + '/' + r.lineBudget + ' lines)' : ''));
  assert.deepEqual(over, [], 'over budget: trim the module or split it');
});
