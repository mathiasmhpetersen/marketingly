import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnder, buildPath } from '../src/lib/allowlist.mjs';

const AKTIVE = '1-UaEsOZm9yhZzThbkAai36AUA-kjdtgA'; // Aktive kunder
const MANUS = '1wc2ijWQPDt0kUBsmbwUZH9CB3WnqlysP'; // Manuskripter og videoer
const GROK = '19g50ikhF3DmJOkB6Q8Z86TBkcpHhxnOj'; // Claude - klar til Grok (UDEN FOR allowlisten)
const allow = new Set([AKTIVE, MANUS]);

// Syntetisk parent-graf der ligner den rigtige Drev-struktur.
const parents = {
  fileA: ['sub1'],
  sub1: [AKTIVE],
  [AKTIVE]: ['rootpersonal'],
  fileB: [MANUS],
  [MANUS]: ['rootpersonal'],
  fileX: ['andenmappe'],
  andenmappe: ['rootpersonal'],
  [GROK]: ['1HyqQygpNXstp6zaQkZJTHQY3z3g65xDW'],
  '1HyqQygpNXstp6zaQkZJTHQY3z3g65xDW': ['rootpersonal'],
  rootpersonal: [],
};
const fetchParents = async (id) => parents[id] ?? [];

test('fil dybt under en tilladt mappe accepteres', async () => {
  assert.equal(await isUnder('fileA', allow, fetchParents), true);
});

test('fil direkte i en tilladt mappe accepteres', async () => {
  assert.equal(await isUnder('fileB', allow, fetchParents), true);
});

test('selve den tilladte mappe accepteres', async () => {
  assert.equal(await isUnder(AKTIVE, allow, fetchParents), true);
});

test('fil uden for allowlisten AFVISES', async () => {
  assert.equal(await isUnder('fileX', allow, fetchParents), false);
});

test('"Claude - klar til Grok" (uden for allowlisten) AFVISES', async () => {
  assert.equal(await isUnder(GROK, allow, fetchParents), false);
});

test('ukendt id uden parents afvises', async () => {
  assert.equal(await isUnder('findes-ikke', allow, fetchParents), false);
});

test('cyklus i parent-grafen giver ikke uendelig løkke', async () => {
  const cyc = { a: ['b'], b: ['a'] };
  assert.equal(await isUnder('a', allow, async (id) => cyc[id] ?? []), false);
});

test('buildPath bygger sti op gennem parents', async () => {
  const meta = {
    fileA: { name: 'video.mp4', parents: ['sub1'] },
    sub1: { name: 'Kunde X', parents: [AKTIVE] },
    [AKTIVE]: { name: 'Aktive kunder', parents: ['rootpersonal'] },
    rootpersonal: { name: 'My Drive', parents: [] },
  };
  const path = await buildPath('fileA', 'video.mp4', async (id) => meta[id] ?? null);
  assert.equal(path, '/My Drive/Aktive kunder/Kunde X/video.mp4');
});
