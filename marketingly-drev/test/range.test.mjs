import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRange, rangeIsFull } from '../src/lib/range.mjs';

test('ingen range = fuld levering', () => assert.equal(rangeIsFull(undefined, 1000), true));
test('bytes=0- = fuld', () => assert.equal(rangeIsFull('bytes=0-', 1000), true));
test('bytes=0-999 af 1000 = fuld', () => assert.equal(rangeIsFull('bytes=0-999', 1000), true));
test('bytes=0-499 = delvis', () => assert.equal(rangeIsFull('bytes=0-499', 1000), false));
test('bytes=500- = delvis', () => assert.equal(rangeIsFull('bytes=500-', 1000), false));
test('suffix bytes=-200 = fuld (rammer EOF)', () => assert.equal(rangeIsFull('bytes=-200', 1000), true));
test('ukendt størrelse = delvis', () => assert.equal(rangeIsFull('bytes=0-10', null), false));
test('multi-range = delvis', () => assert.equal(rangeIsFull('bytes=0-10,20-30', 1000), false));

test('parseRange på normal range', () => assert.deepEqual(parseRange('bytes=10-20'), { start: 10, end: 20 }));
test('parseRange på suffix', () => assert.deepEqual(parseRange('bytes=-500'), { start: null, end: 500 }));
test('parseRange på open-ended', () => assert.deepEqual(parseRange('bytes=100-'), { start: 100, end: null }));
test('parseRange på ugyldigt = null', () => assert.equal(parseRange('junk'), null));
