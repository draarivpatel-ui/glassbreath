import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/sim/game.js';
import { createRenderer } from '../src/render/renderer.js';
import { createFx, fxEvents } from '../src/render/fx.js';
import { resultsStatLayout } from '../src/render/cards.js';
import { CFG } from '../src/config.js';

function fakeContext() {
  const calls = [];
  const gradient = { addColorStop() {} };
  const ctx = {
    calls,
    canvas: null,
    globalAlpha: 1,
    lineWidth: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, clip() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    arc() {}, arcTo() {}, ellipse() {}, rect() {},
    fill() { calls.push('fill'); }, stroke() { calls.push('stroke'); },
    fillRect() { calls.push('fillRect'); }, strokeRect() {}, clearRect() {}, drawImage() {},
    setLineDash() {}, setTransform() {},
    createLinearGradient() { return gradient; },
    createRadialGradient() { return gradient; },
  };
  return new Proxy(ctx, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'fillText' || prop === 'roundRect') return undefined;
      return target[prop];
    },
    set(target, prop, value) {
      if (prop === 'shadowBlur' && value) throw new Error('shadowBlur used');
      if (prop === 'filter' && value && value !== 'none') throw new Error('filter used');
      target[prop] = value;
      return true;
    },
  });
}

function fakeCanvas(ctx) {
  return {
    width: CFG.W,
    height: CFG.H,
    getContext() { return ctx; },
  };
}

const scaler = { applyTransform(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); } };

test('one frame of every state renders without native round rectangle text shadows or filters', () => {
  const ctx = fakeContext();
  const renderer = createRenderer({ canvas: fakeCanvas(ctx), scaler, reduced: false });
  const game = createGame({ seed: 1000 });
  for (const mode of ['TITLE', 'FORM', 'CRACKOFF', 'BREAK', 'RESULTS']) {
    game.state.mode = mode;
    game.state.resultsLock = 0;
    renderer.render(game.state, 0, CFG.STEP, { paused: false, muted: false });
    renderer.render(game.state, 0, CFG.STEP, { paused: true, muted: true });
  }
  assert.equal(ctx.fillText, undefined);
  assert.equal(ctx.roundRect, undefined);
  assert.ok(ctx.calls.includes('fill'));
  assert.ok(ctx.calls.includes('stroke'));
});

test('restart clears particles flashes flying vessels and shake from the prior run', () => {
  const fx = createFx();
  fx.particles.push({ x: 1, y: 2, vx: 0, vy: 0, age: 0, life: 1, size: 2, color: '#fff', spin: 0, spinV: 0 });
  fx.flashes.push({ x: 1, y: 2, r: 3, age: 0, life: 1, color: '#fff' });
  fx.flying = { vessel: {}, age: 0, life: 1, targetX: 100 };
  fx.shake = 4;
  fxEvents(fx, [{ type: 'restart' }], { pieces: [] });
  assert.equal(fx.particles.length, 0);
  assert.equal(fx.flashes.length, 0);
  assert.equal(fx.flying, null);
  assert.equal(fx.shake, 0);
});

test('results stat columns keep positive gaps at large scores and piece counts', () => {
  const state = {
    bestScore: 10000,
    stats: { piecesCompleted: 100, beadHits: 100 },
  };
  const layout = resultsStatLayout(state);
  const gaps = [layout.columns[1].left - layout.columns[0].right, layout.columns[2].left - layout.columns[1].right];
  assert.ok(gaps.every((gap) => gap >= layout.columnGap), `gaps ${gaps}`);

  const wider = resultsStatLayout({
    bestScore: 99999,
    stats: { piecesCompleted: 999, beadHits: 999 },
  });
  const widerGaps = [wider.columns[1].left - wider.columns[0].right, wider.columns[2].left - wider.columns[1].right];
  assert.ok(widerGaps.every((gap) => gap >= wider.columnGap), `wider gaps ${widerGaps}`);
});
