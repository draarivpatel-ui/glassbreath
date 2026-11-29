import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEngine } from '../engine/audio.js';
import { createSynth } from '../src/audio/synth.js';
import { createAudioRouter } from '../src/audio/router.js';
import { resumeAudioContext, suspendAudioContext } from '../src/boot.js';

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

test('synchronous suspend and resume failures are isolated from frame scheduling', () => {
  const ctx = {
    suspend() { throw new Error('suspend failure'); },
    resume() { throw new Error('resume failure'); },
  };
  assert.doesNotThrow(() => suspendAudioContext(ctx));
  assert.doesNotThrow(() => resumeAudioContext(ctx));
});

test('rejected suspend and resume promises still receive rejection handlers', async () => {
  const ctx = {
    suspend() { return Promise.reject(new Error('suspend rejection')); },
    resume() { return Promise.reject(new Error('resume rejection')); },
  };
  assert.doesNotThrow(() => suspendAudioContext(ctx));
  assert.doesNotThrow(() => resumeAudioContext(ctx));
  await new Promise((resolve) => setImmediate(resolve));
});

test('a synchronous engine resume failure does not reject unlock', async () => {
  const gainNode = {
    gain: { value: 1 },
    connect() {},
  };
  const ctx = {
    state: 'suspended',
    destination: {},
    createGain() { return gainNode; },
    resume() { throw new Error('engine resume failure'); },
  };
  const audio = createAudioEngine({ context: ctx });
  await assert.doesNotReject(() => audio.unlock());
});

test('a synchronous master mute gain write failure is isolated', async () => {
  let throwOnWrite = false;
  let value = 1;
  const gainNode = {
    gain: {
      get value() { return value; },
      set value(next) {
        if (throwOnWrite) throw new Error('mute gain failure');
        value = next;
      },
    },
    connect() {},
  };
  const ctx = {
    state: 'running',
    destination: {},
    createGain() { return gainNode; },
  };
  const audio = createAudioEngine({ context: ctx });
  await audio.unlock();
  throwOnWrite = true;
  assert.doesNotThrow(() => audio.setMuted(true));
  assert.equal(audio.isMuted(), true);
});
