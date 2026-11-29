import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { mulberry32 } from '../src/sim/rng.js';
import { makePiece } from '../src/sim/profile.js';
import { clamp, freshGlass, stepGlass } from '../src/sim/glass.js';

function flatPiece(overrides = {}) {
  return {
    knots: [{ s: 0, r: 100, jaw: false }, { s: 10000, r: 100, jaw: false }],
    beads: [],
    len: 10000,
    heat: false,
    act: 1,
    S: 0,
    tol: 96,
    ...overrides,
  };
}

function terminalVelocity(piece, hold, seconds = 2) {
  const glass = freshGlass(1);
  glass.r = 100;
  for (let i = 0; i < seconds / CFG.DT; i += 1) {
    stepGlass(piece, glass, hold);
    glass.r = 100;
  }
  return glass.v;
}

test('terminal blow settle and squeeze velocities match the exact ordered fixed step', () => {
  const open = flatPiece();
  assert.ok(Math.abs(terminalVelocity(open, true) - 225) < 1);
  assert.ok(Math.abs(terminalVelocity(open, false) + 135) < 1);
  const jawed = flatPiece({ knots: [{ s: 0, r: 100, jaw: false }, { s: 1, r: 40, jaw: true }, { s: 10000, r: 40, jaw: false }] });
  assert.ok(Math.abs(terminalVelocity(jawed, true) + 210) < 1);
});

test('jaw release damps velocity below one pixel per second within 0.35 seconds', () => {
  const jawed = flatPiece({ knots: [{ s: 0, r: 100, jaw: false }, { s: 1, r: 40, jaw: true }, { s: 10000, r: 40, jaw: false }] });
  const glass = freshGlass(1);
  glass.v = 300;
  for (let i = 0; i < Math.ceil(0.35 / CFG.DT); i += 1) stepGlass(jawed, glass, false);
  assert.ok(Math.abs(glass.v) < 1);
});

test('radius floor and ceiling clamp and zero outward velocity', () => {
  const piece = flatPiece();
  const glass = freshGlass(1);
  glass.r = CFG.RMIN;
  glass.v = -30;
  stepGlass(piece, glass, false);
  assert.equal(glass.r, CFG.RMIN);
  assert.equal(glass.v, 0);
  glass.r = CFG.RMAX;
  glass.v = 30;
  stepGlass(piece, glass, true);
  assert.equal(glass.r, CFG.RMAX);
  assert.equal(glass.v, 0);
});

test('heat drains while held and refills while released in heat acts', () => {
  const piece = flatPiece({ heat: true, act: 3 });
  const glass = freshGlass(1);
  for (let i = 0; i < 60; i += 1) stepGlass(piece, glass, true);
  assert.ok(glass.heat < 1);
  const afterHold = glass.heat;
  for (let i = 0; i < 60; i += 1) stepGlass(piece, glass, false);
  assert.ok(glass.heat > afterHold);
  for (let i = 0; i < 600; i += 1) stepGlass(piece, glass, true);
  assert.equal(glass.heat, CFG.HEAT_MIN);
});

test('tap disturbance while settling peaks near twenty four pixels for a 0.06 second press', () => {
  const piece = makePiece(0, mulberry32(1000));
  const base = freshGlass(1);
  const tap = freshGlass(1);
  base.r = 130; tap.r = 130;
  base.v = 0; tap.v = 0;
  let peak = 0;
  for (let i = 0; i < 90; i += 1) {
    stepGlass(piece, base, false);
    stepGlass(piece, tap, i < 4);
    peak = Math.max(peak, tap.r - base.r);
  }
  assert.ok(Math.abs(peak - 23.9) < 0.6, `peak ${peak}`);
});

test('clamp sanitizes NaN and non-finite inputs instead of propagating them', () => {
  assert.equal(clamp(Number.NaN, CFG.RMIN, CFG.RMAX), CFG.RMIN);
  assert.equal(clamp(Infinity, CFG.RMIN, CFG.RMAX), CFG.RMAX);
  assert.equal(clamp(-Infinity, CFG.RMIN, CFG.RMAX), CFG.RMIN);
  assert.equal(clamp(undefined, CFG.RMIN, CFG.RMAX), CFG.RMIN);
  assert.equal(clamp(100, CFG.RMIN, CFG.RMAX), 100);
});
