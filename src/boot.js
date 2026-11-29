import { createCanvasScaler, createFixedTimestepLoop } from '../engine/loop.js';
import { createInputManager } from '../engine/input.js';
import { createAudioEngine as createKitAudioEngine } from '../engine/audio.js';
import { CFG } from './config.js';
import { clearSimLevel, createGame } from './sim/game.js';
import { createButtonLatch } from './sim/button.js';
import { createRenderer } from './render/renderer.js';
import { createSynth } from './audio/synth.js';
import { createAudioRouter } from './audio/router.js';
import { readBest, writeBest } from './platform/storage.js';
import { installVisibilityPause } from './platform/visibility.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause, resumeOnFinalCatchupStep } from './platform/controls.js';

const GAME_BINDINGS = Object.freeze({
  ArrowLeft: null,
  KeyA: null,
  ArrowRight: null,
  KeyD: null,
  ArrowDown: null,
  KeyS: null,
  KeyW: null,
  KeyZ: null,
  KeyX: null,
  Escape: null,
  KeyP: null,
  ArrowUp: null,
  KeyM: null,
  Space: 'primary',
  Enter: 'primary',
});

function guardAudioSync(operation) {
  try {
    const result = operation();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
    return result;
  } catch {
    return null;
  }
}

export function suspendAudioContext(ctx) {
  return guardAudioSync(() => (
    ctx && typeof ctx.suspend === 'function' ? ctx.suspend() : null
  ));
}

export function resumeAudioContext(ctx) {
  return guardAudioSync(() => (
    ctx && typeof ctx.resume === 'function' ? ctx.resume() : null
  ));
}

export async function bootGame() {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const scaler = createCanvasScaler(canvas, {
    width: CFG.W,
    height: CFG.H,
    maxDevicePixelRatio: 2,
  });

  const game = createGame({ seed: CFG.SEED_BASE, bestScore: readBest() });
  const latch = createButtonLatch();
  const audio = createKitAudioEngine();
  try {
    if ('audioSession' in navigator) navigator.audioSession.type = 'playback';
  } catch (_) {
  }
  guardAudioSync(() => audio.armUnlock(window));
  const synth = createSynth(audio);
  const router = createAudioRouter(synth);
  const renderer = createRenderer({ canvas, scaler, reduced: reducedMotion });

  let paused = false;
  let resumeSuppress = false;

  function mapPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const viewport = scaler.getViewport();
    return mapClientPointToLogical(clientX, clientY, rect, viewport.scale);
  }

  const input = createInputManager({
    keyboardTarget: window,
    pointerTarget: stage,
    bindings: GAME_BINDINGS,
    mapPoint,
    pointerAction: actionForPointer,
  });

  function toggleMute() {
    guardAudioSync(() => audio.toggleMute());
  }

  function latchInput() {
    drainInputEdges(input, latch, toggleMute);
  }

  function pauseGame() {
    paused = true;
    resetInputForPause(input, latch);
    clearSimLevel(game.state);
    router.stopSustained();
    const ctx = guardAudioSync(() => audio.getContext());
    suspendAudioContext(ctx);
  }

  installVisibilityPause({ onHide: pauseGame });

  function resumeGame() {
    if (!paused) return;
    paused = false;
    resumeSuppress = true;
    const ctx = guardAudioSync(() => audio.getContext());
    resumeAudioContext(ctx);
  }

  function persistBest(events) {
    for (const event of events) {
      if (event.type === 'best' || event.type === 'gameover') writeBest(game.state.bestScore);
    }
  }

  function update(dt, stepIndex, frameResult) {
    latchInput();
    if (paused) {
      discardStalePauseUps(latch);
      if (latch.peek() !== 'DOWN') return;
      if (!resumeOnFinalCatchupStep(stepIndex, frameResult)) return;
      resumeGame();
    }

    const edges = latch.consumeAll();
    const suppress = resumeSuppress;
    resumeSuppress = false;
    const events = game.step(edges, { suppressBeads: suppress });
    renderer.handleEvents(events, game.state);
    router.handleEvents(events, game.state);
    persistBest(events);
  }

  function render(alpha, frameTime) {
    renderer.render(game.state, alpha, frameTime, {
      paused,
      muted: audio.isMuted(),
    });
    router.update(game.state, paused);
  }

  const loop = createFixedTimestepLoop({
    update,
    render,
    step: CFG.STEP,
    maxFrameTime: 0.25,
  });
  loop.start();
}
