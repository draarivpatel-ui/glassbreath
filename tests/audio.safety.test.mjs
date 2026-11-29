import test from 'node:test';
import assert from 'node:assert/strict';
import { createSynth } from '../src/audio/synth.js';
import { createAudioRouter } from '../src/audio/router.js';

function throwingParam() {
  return {
    setTargetAtTime() { throw new Error('audio param failure'); },
  };
}

test('a synchronous bus construction failure returns silence without throwing', () => {
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    createGain() { throw new Error('createGain failure'); },
  };
  const audio = {
    getContext: () => ctx,
    getMasterGain: () => ({}),
  };
  const synth = createSynth(audio);
  assert.equal(synth.ready(), true);
  assert.equal(synth.ring(4), false);
});

test('router isolates throwing audio parameters and event voices from the game loop', () => {
  const breath = {
    gain: { gain: throwingParam() },
    filter: { frequency: throwingParam() },
    stop() {},
  };
  const sing = {
    osc: { frequency: throwingParam() },
    gain: {},
    stop() {},
  };
  const synth = {
    ready: () => true,
    now: () => 0,
    startFurnace: () => null,
    startBreath: () => breath,
    startOscillator: () => sing,
    jacksClamp() {},
    heartbeat() {},
    ring() { throw new Error('voice failure'); },
    bead() {},
    crackoff() {},
    masterwork() {},
    shatter() {},
    slump() {},
    actChange() {},
  };
  const router = createAudioRouter(synth);
  const state = {
    mode: 'FORM',
    simLevel: true,
    piece: { knots: [{ s: 0, r: 100, jaw: false }, { s: 1000, r: 100, jaw: false }] },
    glass: { s: 0, r: 100, v: 0, strain: 0 },
    time: 0,
  };
  assert.doesNotThrow(() => router.update(state, false));
  assert.doesNotThrow(() => router.handleEvents([{ type: 'ring', band: 'perfect', streak: 4 }], state));
});
