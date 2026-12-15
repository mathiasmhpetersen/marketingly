import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBearer } from '../src/lib/auth.mjs';

const T = 'supersecrettoken1234567890';

test('korrekt token accepteres', () => assert.equal(checkBearer(`Bearer ${T}`, T), true));
test('korrekt token, case-insensitivt præfiks', () => assert.equal(checkBearer(`bearer ${T}`, T), true));
test('forkert token afvises', () => assert.equal(checkBearer('Bearer forkert', T), false));
test('manglende header afvises', () => assert.equal(checkBearer(undefined, T), false));
test('uden Bearer-præfiks afvises', () => assert.equal(checkBearer(T, T), false));
test('forskellig længde afvises', () => assert.equal(checkBearer('Bearer kort', T), false));
test('tomt expected afvises', () => assert.equal(checkBearer(`Bearer ${T}`, ''), false));
