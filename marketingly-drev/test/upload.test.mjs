import test from 'node:test';
import assert from 'node:assert/strict';
import { parseContentRange } from '../src/lib/upload.mjs';

test('chunk med total', () => {
  assert.deepEqual(parseContentRange('bytes 0-4194303/30000000'), {
    kind: 'chunk', start: 0, end: 4194303, total: 30000000,
  });
});

test('chunk med ukendt total (*)', () => {
  assert.deepEqual(parseContentRange('bytes 0-4194303/*'), {
    kind: 'chunk', start: 0, end: 4194303, total: null,
  });
});

test('statusforespørgsel (probe)', () => {
  assert.deepEqual(parseContentRange('bytes */30000000'), {
    kind: 'probe', start: null, end: null, total: 30000000,
  });
});

test('manglende header = null', () => assert.equal(parseContentRange(undefined), null));
test('ugyldig = null', () => assert.equal(parseContentRange('bytes abc'), null));
test('end < start = null', () => assert.equal(parseContentRange('bytes 100-50/200'), null));
test('ekstra whitespace tolereres', () => {
  assert.equal(parseContentRange('  bytes 0-9/10  ').kind, 'chunk');
});
