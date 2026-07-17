import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PATTERNS,
  cycleLength,
  phaseAt,
  fullnessAt,
  dotAt,
  dayKey,
  streak,
  fmtClock,
  loadSessions,
  saveSession,
} from '../app.js';

test('cycleLength sums phases', () => {
  assert.equal(cycleLength([4, 4, 4, 4]), 16);
  assert.equal(cycleLength([4, 7, 8, 0]), 19);
  assert.equal(cycleLength([5.5, 0, 5.5, 0]), 11);
});

test('phaseAt walks box phases in order and wraps cycles', () => {
  const p = [4, 4, 4, 4];
  assert.deepEqual(phaseAt(p, 0), { index: 0, progress: 0, cycle: 0 });
  assert.equal(phaseAt(p, 2).index, 0);
  assert.equal(phaseAt(p, 2).progress, 0.5);
  assert.equal(phaseAt(p, 5).index, 1);
  assert.equal(phaseAt(p, 9).index, 2);
  assert.equal(phaseAt(p, 13).index, 3);
  assert.deepEqual(phaseAt(p, 16), { index: 0, progress: 0, cycle: 1 });
  assert.equal(phaseAt(p, 37).cycle, 2);
});

test('phaseAt skips zero-length phases', () => {
  const relax = PATTERNS.relax.phases; // 4, 7, 8, 0
  assert.equal(phaseAt(relax, 18.9).index, 2); // exhale runs to cycle end
  assert.equal(phaseAt(relax, 19).index, 0); // wraps straight to inhale
  const coherent = PATTERNS.coherent.phases; // 5.5, 0, 5.5, 0
  assert.equal(phaseAt(coherent, 5.4).index, 0);
  assert.equal(phaseAt(coherent, 5.6).index, 2); // no top hold
});

test('fullnessAt ramps in, holds, ramps out', () => {
  assert.equal(fullnessAt(0, 0.25), 0.25);
  assert.equal(fullnessAt(1, 0.9), 1);
  assert.equal(fullnessAt(2, 0.25), 0.75);
  assert.equal(fullnessAt(3, 0.5), 0);
});

test('dotAt traces the perimeter one edge per phase, corners continuous', () => {
  assert.deepEqual(dotAt(0, 0), { x: 0, y: 0 });
  assert.deepEqual(dotAt(0, 1), { x: 0, y: 1 });
  assert.deepEqual(dotAt(1, 0), { x: 0, y: 1 }); // same corner — no jump
  assert.deepEqual(dotAt(1, 1), { x: 1, y: 1 });
  assert.deepEqual(dotAt(2, 0), { x: 1, y: 1 });
  assert.deepEqual(dotAt(2, 1), { x: 1, y: 0 });
  assert.deepEqual(dotAt(3, 0), { x: 1, y: 0 });
  assert.deepEqual(dotAt(3, 1), { x: 0, y: 0 }); // back to start
});

test('streak counts consecutive days ending today or yesterday', () => {
  const today = new Date(2026, 6, 16);
  const d = (n) => dayKey(new Date(2026, 6, n));
  assert.equal(streak([], today), 0);
  assert.equal(streak([d(16)], today), 1);
  assert.equal(streak([d(14), d(15), d(16)], today), 3);
  assert.equal(streak([d(14), d(15)], today), 2); // yesterday keeps it alive
  assert.equal(streak([d(13), d(14)], today), 0); // two quiet days breaks it
  assert.equal(streak([d(10), d(11), d(15), d(16)], today), 2); // gap resets
});

test('streak crosses month boundaries', () => {
  const today = new Date(2026, 7, 1); // Aug 1
  const days = [dayKey(new Date(2026, 6, 30)), dayKey(new Date(2026, 6, 31)), dayKey(new Date(2026, 7, 1))];
  assert.equal(streak(days, today), 3);
});

test('fmtClock renders m:ss and clamps negatives', () => {
  assert.equal(fmtClock(180), '3:00');
  assert.equal(fmtClock(45), '0:45');
  assert.equal(fmtClock(61), '1:01');
  assert.equal(fmtClock(-3), '0:00');
});

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('sessions round-trip through storage; corrupt data degrades to empty', () => {
  const storage = fakeStorage();
  assert.deepEqual(loadSessions(storage), []);
  saveSession(storage, { day: '2026-07-16', seconds: 180, pattern: 'box' });
  saveSession(storage, { day: '2026-07-16', seconds: 60, pattern: 'relax' });
  assert.equal(loadSessions(storage).length, 2);
  assert.deepEqual(loadSessions(fakeStorage({ 'stillpoint.sessions': '{not json' })), []);
  assert.deepEqual(loadSessions(fakeStorage({ 'stillpoint.sessions': '"a string"' })), []);
});

test('saveSession survives a throwing storage quota', () => {
  const storage = {
    getItem: () => '[]',
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  assert.doesNotThrow(() => saveSession(storage, { day: 'x', seconds: 1, pattern: 'box' }));
});
