import { createCanvasScaler, createFixedTimestepLoop } from '../../engine/loop.js';
import { createInputManager } from '../../engine/input.js';
import { createAudioEngine as createKitAudioEngine } from '../../engine/audio.js';
import { CFG } from '../config.js';
import { clearSimLevel, createGame } from '../sim/game.js';
import { createButtonLatch } from '../sim/button.js';
import { createRenderer } from '../render/renderer.js';
import { createSynth } from '../audio/synth.js';
import { createAudioRouter } from '../audio/router.js';
import { installVisibilityPause } from './visibility.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause, resumeOnFinalCatchupStep } from './controls.js';
import { createBot } from '../dev/bots.js';
import { createDebugController } from './debug.js';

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

function params() {
  return new URLSearchParams(window.location.search);
}

function startPFromQuery(query) {
  if (query.has('p')) return Math.max(0, Number(query.get('p')) || 0);
  const act = Math.max(1, Math.min(5, Number(query.get('startAtAct') ?? query.get('act') ?? 1) || 1));
  return [0, 0, 3, 6, 9, 12][act];
}

function synthesizeVessel(p, act) {
  const rings = [];
  const len = 760 + (p % 3) * 130;
  for (let s = 0; s <= len; s += Math.max(8, len / 47)) {
    const t = s / len;
    const r = 42 + 108 * Math.sin(Math.PI * t) ** 1.4 - 34 * Math.sin(Math.PI * 2 * t) ** 2 + (t > 0.86 ? (t - 0.86) * 160 : 0);
    rings.push({ s, r: Math.max(24, r) });
  }
  return { p, act, len, rings, beads: [], masterwork: p % 4 === 0, broken: false, score: 90 };
}

async function bootDebug() {
  const query = params();
  const seed = Number(query.get('seed') ?? CFG.SEED_BASE) || CFG.SEED_BASE;
  const startP = startPFromQuery(query);
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const scaler = createCanvasScaler(canvas, { width: CFG.W, height: CFG.H, maxDevicePixelRatio: 2 });
  const game = createGame({ seed, startP });
  if (startP > 0) {
    game.state.pieces = Array.from({ length: startP }, (_, i) => synthesizeVessel(i, i < 3 ? 1 : i < 6 ? 2 : i < 9 ? 3 : 4));
    game.state.stats.piecesCompleted = startP;
    game.state.score = startP * 91;
  }
  const latch = createButtonLatch();
  const audio = createKitAudioEngine();
  audio.armUnlock(window);
  const synth = createSynth(audio);
  const router = createAudioRouter(synth);
  const renderer = createRenderer({ canvas, scaler, reduced: reducedMotion });
  let paused = false;
  let resumeSuppress = false;
  let bot = null;
  let botKind = 'off';
  let botLevel = false;
  const botOwner = {};
  const frameTimes = [];

  function mapPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return mapClientPointToLogical(clientX, clientY, rect, scaler.getViewport().scale);
  }

  const input = createInputManager({
    keyboardTarget: window,
    pointerTarget: stage,
    bindings: GAME_BINDINGS,
    mapPoint,
    pointerAction: actionForPointer,
  });

  function setBot(kind) {
    botKind = kind || 'off';
    bot = botKind && botKind !== 'off' ? createBot(botKind, seed) : null;
    if (botLevel) {
      input.injectRelease('primary', 'bot', botOwner);
      botLevel = false;
    }
    return botKind;
  }

  function toggleMute() { audio.toggleMute(); }
  function latchInput() { drainInputEdges(input, latch, toggleMute); }
  function pauseGame() {
    paused = true;
    resetInputForPause(input, latch);
    clearSimLevel(game.state);
    botLevel = false;
    router.stopSustained();
    const ctx = audio.getContext();
    if (ctx?.suspend) ctx.suspend().catch(() => {});
  }
  function resumeGame() {
    if (!paused) return;
    paused = false;
    resumeSuppress = true;
    const ctx = audio.getContext();
    if (ctx?.resume) ctx.resume().catch(() => {});
  }
  installVisibilityPause({ onHide: pauseGame });

  function update(dt, stepIndex, frameResult) {
    if (bot) {
      const next = bot.step(game.state);
      if (next !== botLevel) {
        if (next) input.injectPress('primary', 'bot', botOwner);
        else input.injectRelease('primary', 'bot', botOwner);
        botLevel = next;
      }
    }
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
  }

  function render(alpha, frameTime) {
    const started = performance.now();
    renderer.render(game.state, alpha, frameTime, { paused, muted: audio.isMuted() });
    router.update(game.state, paused);
    frameTimes.push(performance.now() - started);
    if (frameTimes.length > 240) frameTimes.shift();
  }

  const controller = createDebugController({
    game,
    audio,
    renderer,
    pauseGame,
    resumeGame,
    pausedRef: () => paused,
    setBot,
  });
  window.__GB__ = controller;
  window.__jamHarnessStatus = () => ({
    ready: true,
    frames: renderer.frames,
    mode: game.state.mode,
    act: game.state.piece.act,
    p: game.state.p,
    score: game.state.score,
    pieces: game.state.stats.piecesCompleted,
    s: game.state.glass.s,
    r: game.state.glass.r,
    p95Frame: (() => {
      if (!frameTimes.length) return 0;
      const sorted = [...frameTimes].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    })(),
  });

  if (query.has('bot')) setBot(query.get('bot'));
  const loop = createFixedTimestepLoop({ update, render, step: CFG.STEP, maxFrameTime: 0.25 });
  loop.start();
}

await bootDebug();
