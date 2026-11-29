import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { mulberry32 } from '../src/sim/rng.js';
import { actFor, descentRateNear, jawAt, jawSegments, makePiece, maxSegmentSlope, speedFor, target, toleranceFor } from '../src/sim/profile.js';

test('same seed produces byte identical knots and beads', () => {
  const a = makePiece(7, mulberry32(1000));
  const b = makePiece(7, mulberry32(1000));
  assert.deepEqual(a, b);
});

test('act speed and tuned tolerance tables match the shipping ramp', () => {
  assert.equal(actFor(0), 1);
  assert.equal(actFor(2), 1);
  assert.equal(actFor(3), 2);
  assert.equal(actFor(5), 2);
  assert.equal(actFor(6), 3);
  assert.equal(actFor(9), 4);
  assert.equal(actFor(12), 5);
  assert.equal(speedFor(0), 150);
  assert.equal(speedFor(22), 414);
  assert.equal(speedFor(40), 420);
  assert.equal(toleranceFor(0), 96);
  assert.equal(toleranceFor(1), 84);
  assert.equal(toleranceFor(3), 72);
  assert.equal(toleranceFor(5), 72);
  assert.equal(toleranceFor(6), 54);
  assert.equal(toleranceFor(15), 27);
  assert.equal(toleranceFor(18), 18);
  assert.equal(toleranceFor(22), 12);
});

test('profile cosine interpolation hits knot endpoints and stays inside canvas radii', () => {
  const piece = makePiece(9, mulberry32(1000));
  for (const knot of piece.knots) {
    assert.ok(Math.abs(target(piece, knot.s) - knot.r) < 1e-8);
    assert.ok(knot.r >= 20 && knot.r <= 310);
  }
  assert.ok(target(piece, -10) === piece.knots[0].r);
  assert.ok(target(piece, piece.len + 10) === piece.knots.at(-1).r);
});

test('generated slopes respect blow settle and squeeze reachability caps', () => {
  for (let p = 0; p < 25; p += 1) {
    const piece = makePiece(p, mulberry32(1000));
    const blowTerminal = (1 - CFG.DAMP * CFG.DT) * (CFG.A * 0.8 / CFG.DAMP);
    const settleTerminal = (1 - CFG.DAMP * CFG.DT) * (CFG.B / CFG.DAMP);
    const pinchTerminal = (1 - CFG.JAW_DAMP * CFG.DT) * (CFG.PINCH / CFG.JAW_DAMP);
    const upCap = Math.min([.45,.55,.60,.65,.75][piece.act - 1], 0.8 * blowTerminal / piece.S);
    const dnCap = Math.min([.40,.45,.50,.55,.60][piece.act - 1], 0.8 * settleTerminal / piece.S);
    const pinchCap = 0.7 * pinchTerminal / piece.S;
    assert.ok(maxSegmentSlope(piece) <= Math.max(upCap, dnCap, pinchCap) + 1e-9, `p ${p}`);
    for (let i = 1; i < piece.knots.length; i += 1) {
      const a = piece.knots[i - 1];
      const b = piece.knots[i];
      const slope = (Math.PI / 2) * Math.abs(b.r - a.r) / Math.max(1e-9, b.s - a.s);
      const cap = b.r >= a.r ? upCap : (b.jaw ? pinchCap : dnCap);
      assert.ok(slope <= cap + 1e-9, `p ${p} segment ${i} slope ${slope} cap ${cap}`);
    }
  }
});

test('beads are spaced away from each other and jaw segments', () => {
  for (let p = 3; p < 20; p += 1) {
    const piece = makePiece(p, mulberry32(1000));
    const jaws = jawSegments(piece);
    for (let i = 0; i < piece.beads.length; i += 1) {
      for (let j = i + 1; j < piece.beads.length; j += 1) {
        assert.ok(Math.abs(piece.beads[i].s - piece.beads[j].s) >= 120);
      }
      for (const jaw of jaws) {
        assert.ok(piece.beads[i].s < jaw.start - 40 || piece.beads[i].s > jaw.end + 40);
      }
    }
  }
});

test('act five beads avoid descents too steep for a safe tap', () => {
  for (let p = 12; p < 30; p += 1) {
    const piece = makePiece(p, mulberry32(1000 + p));
    for (const bead of piece.beads) {
      assert.ok(descentRateNear(piece.knots, piece.S, bead.s) <= 50 + 1e-9, `p ${p} bead ${bead.s}`);
    }
  }
});

test('jawAt uses the transition into jaw knots with the eight pixel margin', () => {
  const piece = makePiece(9, mulberry32(1000));
  const jaw = jawSegments(piece)[0];
  assert.ok(jaw, 'seeded act four piece has a jaw');
  assert.equal(jawAt(piece, jaw.start), true);
  assert.equal(jawAt(piece, jaw.end), true);
  assert.equal(jawAt(piece, jaw.start - 0.01), false);
  assert.equal(jawAt(piece, jaw.end + 0.01), false);
});
