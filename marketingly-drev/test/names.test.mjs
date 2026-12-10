import test from 'node:test';
import assert from 'node:assert/strict';
import { versionedName, splitName } from '../src/lib/names.mjs';

test('ingen konflikt → navnet er uændret', () => {
  assert.equal(versionedName('a.mp4', () => false), 'a.mp4');
});

test('konflikt → _v2', () => {
  const have = new Set(['a.mp4']);
  assert.equal(versionedName('a.mp4', (n) => have.has(n)), 'a_v2.mp4');
});

test('flere konflikter → _v3', () => {
  const have = new Set(['a.mp4', 'a_v2.mp4']);
  assert.equal(versionedName('a.mp4', (n) => have.has(n)), 'a_v3.mp4');
});

test('filnavn uden extension', () => {
  const have = new Set(['arkiv']);
  assert.equal(versionedName('arkiv', (n) => have.has(n)), 'arkiv_v2');
});

test('dotfile behandles som uden extension', () => {
  assert.deepEqual(splitName('.env'), { base: '.env', ext: '' });
});

test('aldrig overskrivning: resultatet findes aldrig i forvejen', () => {
  const have = new Set(['v.mov', 'v_v2.mov', 'v_v3.mov']);
  const out = versionedName('v.mov', (n) => have.has(n));
  assert.equal(have.has(out), false);
  assert.equal(out, 'v_v4.mov');
});
