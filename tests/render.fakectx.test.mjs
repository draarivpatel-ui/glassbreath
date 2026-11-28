import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/sim/game.js';
import { createRenderer } from '../src/render/renderer.js';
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
