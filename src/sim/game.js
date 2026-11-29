import { CFG } from '../config.js';
import { mulberry32 } from './rng.js';
import { actFor, jawAt, makePiece, target } from './profile.js';
import { freshGlass, stepGlass } from './glass.js';
import { perfectShare, pieceQuality, pieceScore, ringBand, ringValue } from './score.js';

function runtimeBeads(piece) {
  return piece.beads.map((bead) => ({ s: bead.s, hit: false, perfect: false }));
}

function resetPieceRuntime(state) {
  const heat = state.glass ? state.glass.heat : 1;
  state.glass = freshGlass(heat);
  state.rings = [];
  state.nextRing = CFG.RING;
  state.pieceBeadPoints = 0;
  state.pieceBeadHits = 0;
  state.pieceBeadPerfects = 0;
  state.beads = runtimeBeads(state.piece);
}

function createRunState({ seed, runIndex = 0, bestScore = 0, startP = 0 } = {}) {
  const rng = mulberry32(seed);
  const piece = makePiece(startP, rng);
  const nextPiece = makePiece(startP + 1, rng);
  const state = {
    seed,
    runIndex,
    rng,
    mode: 'TITLE',
    step: 0,
    renderStep: 0,
    time: 0,
    runTime: 0,
    simLevel: false,
    releasedFor: 999,
    downTimes: [],
    p: startP,
    piece,
    nextPiece,
    glass: freshGlass(1),
    beads: [],
    rings: [],
    nextRing: CFG.RING,
    pieceBeadPoints: 0,
    pieceBeadHits: 0,
    pieceBeadPerfects: 0,
    score: 0,
    bestScore,
    hearts: CFG.HEARTS,
    streak: 0,
    longestStreak: 0,
    gap: 0,
    breakKind: null,
    resultsLock: 0,
    pieces: [],
    completionTimes: [],
    stats: {
      piecesCompleted: 0,
      piecesBroken: 0,
      rings: 0,
      perfectRings: 0,
      beadMarks: 0,
      beadHits: 0,
      beadPerfects: 0,
      breaksByAct: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      completedByAct: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      actArrival: {},
    },
    eventLog: [],
  };
  resetPieceRuntime(state);
  state.glass.heat = 1;
  state.stats.actArrival[piece.act] = 0;
  return state;
}

function logEvents(state, events) {
  if (!events.length) return;
  state.eventLog.push(...events.map((event) => ({ ...event, gameStep: state.step })));
  if (state.eventLog.length > 360) state.eventLog.splice(0, state.eventLog.length - 360);
}

function normalizeEdges(input) {
  if (Array.isArray(input)) return input.filter((edge) => edge === 'DOWN' || edge === 'UP');
  return input === 'DOWN' || input === 'UP' ? [input] : [];
}

export function clearSimLevel(state) {
  state.simLevel = false;
}

function applyEdges(state, edges) {
  const downs = [];
  let sawDown = false;
  for (const edge of edges) {
    if (edge === 'DOWN') {
      downs.push({ releasedFor: state.releasedFor, at: state.time });
      if (state.mode === 'FORM') {
        while (state.downTimes.length && state.downTimes[0] <= state.time - CFG.BEAD_MASH_WINDOW) state.downTimes.shift();
        state.downTimes.push(state.time);
      }
      state.simLevel = true;
      sawDown = true;
    } else if (edge === 'UP') {
      state.simLevel = false;
      state.releasedFor = 0;
    }
  }
  return {
    downs,
    sawDown,
    hold: state.simLevel || (sawDown && !state.simLevel),
  };
}

function updateBest(state, events) {
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    events.push({ type: 'best', score: state.bestScore, step: state.step });
  }
}

function pushRecent(list, value, limit = 8) {
  list.push(value);
  if (list.length > limit) list.splice(0, list.length - limit);
}

function recordVessel(state, broken, breakKind = null) {
  const rings = state.rings.map((ring) => ({ s: ring.s, r: ring.r }));
  rings.push({ s: Math.min(state.piece.len, state.glass.s), r: state.glass.r });
  return {
    p: state.p,
    act: state.piece.act,
    len: state.piece.len,
    rings,
    beads: state.beads.filter((bead) => bead.hit).map((bead) => ({ s: bead.s, perfect: bead.perfect })),
    masterwork: !broken && state.rings.length > 0 && perfectShare(state.rings) >= 0.8,
    broken,
    breakKind,
    score: broken ? 0 : pieceScore(state.rings, state.pieceBeadPoints),
  };
}

function completePiece(state, events) {
  const q = pieceQuality(state.rings);
  const share = perfectShare(state.rings);
  const score = pieceScore(state.rings, state.pieceBeadPoints);
  const masterwork = state.rings.length > 0 && share >= 0.8;
  const vessel = recordVessel(state, false);
  pushRecent(state.pieces, vessel);
  state.score += score;
  state.stats.piecesCompleted += 1;
  pushRecent(state.completionTimes, state.runTime);
  state.stats.completedByAct[state.piece.act] += 1;
  state.stats.beadMarks += state.piece.beads.length;
  state.mode = 'CRACKOFF';
  state.gap = CFG.GAP;
  events.push({
    type: 'crackoff',
    p: state.p,
    act: state.piece.act,
    q,
    perfectShare: share,
    score,
    beadPoints: state.pieceBeadPoints,
    masterwork,
    step: state.step,
  });
  if (masterwork) events.push({ type: 'masterwork', p: state.p, step: state.step });
  updateBest(state, events);
}

function breakPiece(state, events) {
  const kind = state.glass.r > target(state.piece, state.glass.s) ? 'shatter' : 'slump';
  state.hearts = Math.max(0, state.hearts - 1);
  state.stats.piecesBroken += 1;
  state.stats.breaksByAct[state.piece.act] += 1;
  state.stats.beadMarks += state.piece.beads.length;
  state.breakKind = kind;
  pushRecent(state.pieces, recordVessel(state, true, kind));
  state.mode = 'BREAK';
  state.gap = CFG.GAP;
  state.streak = 0;
  events.push({ type: 'break', kind, hearts: state.hearts, p: state.p, act: state.piece.act, step: state.step });
}

function sampleRings(state, events, previousS) {
  while (state.nextRing <= state.glass.s && state.nextRing <= state.piece.len) {
    const ringS = state.nextRing;
    const targetR = target(state.piece, ringS);
    const d = Math.abs(state.glass.r - targetR);
    const band = ringBand(d, state.piece.tol);
    const value = ringValue(band);
    if (band === 'perfect') {
      state.streak += 1;
      state.stats.perfectRings += 1;
    } else if (band !== 'good') {
      state.streak = 0;
    }
    state.longestStreak = Math.max(state.longestStreak, state.streak);
    state.stats.rings += 1;
    const ring = { s: ringS, r: state.glass.r, target: targetR, d, band, value, streak: state.streak };
    state.rings.push(ring);
    events.push({ type: 'ring', ...ring, step: state.step });
    state.nextRing += CFG.RING;
  }
  return previousS;
}

function attemptBead(state, downInfo, events) {
  if (state.mode !== 'FORM') return;
  if (jawAt(state.piece, state.glass.s)) return;
  if (downInfo.releasedFor + 1e-9 < CFG.BEAD_RELEASE_MIN) return;
  if (state.downTimes.length > CFG.BEAD_MASH_MAX) return;
  let chosen = null;
  for (const bead of state.beads) {
    if (bead.hit) continue;
    const offset = Math.abs(bead.s - state.glass.s) / state.piece.S;
    if (offset <= CFG.BEAD_WIN + 1e-12) {
      chosen = { bead, offset };
      break;
    }
  }
  if (!chosen) return;
  chosen.bead.hit = true;
  chosen.bead.perfect = chosen.offset <= CFG.BEAD_PERFECT + 1e-12;
  const points = chosen.bead.perfect ? 15 : 10;
  state.pieceBeadPoints += points;
  state.pieceBeadHits += 1;
  if (chosen.bead.perfect) state.pieceBeadPerfects += 1;
  state.stats.beadHits += 1;
  if (chosen.bead.perfect) state.stats.beadPerfects += 1;
  events.push({
    type: 'bead',
    s: chosen.bead.s,
    offset: chosen.offset,
    perfect: chosen.bead.perfect,
    points,
    step: state.step,
  });
}

function stepForm(state, hold, events) {
  state.time += CFG.DT;
  state.runTime += CFG.DT;
  state.step += 1;
  const previousS = state.glass.s;
  stepGlass(state.piece, state.glass, hold, CFG.DT);
  sampleRings(state, events, previousS);

  const targetR = target(state.piece, Math.min(state.glass.s, state.piece.len));
  const d = Math.abs(state.glass.r - targetR);
  if (d > state.piece.tol) {
    state.glass.strain += CFG.DT;
  } else {
    state.glass.strain = Math.max(0, state.glass.strain - CFG.STRAIN_DECAY * CFG.DT);
  }

  if (state.glass.s >= state.piece.len) {
    completePiece(state, events);
  } else if (state.piece.act > 1 && state.glass.strain > CFG.STRAIN_MAX) {
    breakPiece(state, events);
  }
}

function adoptNextPiece(state, events) {
  state.p += 1;
  const previousAct = state.piece.act;
  state.piece = state.nextPiece;
  state.nextPiece = makePiece(state.p + 1, state.rng);
  resetPieceRuntime(state);
  if (!(state.piece.act in state.stats.actArrival)) {
    state.stats.actArrival[state.piece.act] = state.runTime;
  }
  events.push({ type: 'pieceStart', p: state.p, act: state.piece.act, step: state.step });
  if (state.piece.act !== previousAct) {
    events.push({ type: 'act', act: state.piece.act, step: state.step });
  }
}

function regenerateBrokenPiece(state, events) {
  state.piece = makePiece(state.p, state.rng);
  state.nextPiece = makePiece(state.p + 1, state.rng);
  resetPieceRuntime(state);
  events.push({ type: 'pieceStart', p: state.p, act: state.piece.act, retry: true, step: state.step });
}

function enterResults(state, events) {
  state.mode = 'RESULTS';
  state.resultsLock = CFG.RESULTS_LOCK;
  events.push({
    type: 'gameover',
    score: state.score,
    pieces: state.stats.piecesCompleted,
    runTime: state.runTime,
    bestScore: state.bestScore,
    step: state.step,
  });
}

function resetRunInPlace(state, finalLevel) {
  const nextRunIndex = state.runIndex + 1;
  const bestScore = Math.max(state.bestScore, state.score);
  const fresh = createRunState({
    seed: CFG.SEED_BASE + nextRunIndex,
    runIndex: nextRunIndex,
    bestScore,
  });
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, fresh);
  state.mode = 'FORM';
  state.simLevel = finalLevel;
}

function advanceGap(state, events) {
  state.time += CFG.DT;
  state.runTime += CFG.DT;
  state.step += 1;
  state.gap -= CFG.DT;
  if (state.gap > 0) return;
  if (state.mode === 'CRACKOFF') {
    state.mode = 'FORM';
    adoptNextPiece(state, events);
    return;
  }
  if (state.hearts <= 0) {
    enterResults(state, events);
    return;
  }
  state.mode = 'FORM';
  regenerateBrokenPiece(state, events);
}

export function stepGame(state, input = [], options = {}) {
  const edges = normalizeEdges(input);
  const events = [];
  state.renderStep += 1;
  const edgeState = applyEdges(state, edges);

  if (state.mode === 'TITLE') {
    state.time += CFG.DT;
    if (edgeState.sawDown) {
      state.mode = 'FORM';
      events.push({ type: 'start', step: state.step });
      stepForm(state, edgeState.hold, events);
    }
  } else if (state.mode === 'RESULTS') {
    state.time += CFG.DT;
    if (state.resultsLock > 0) {
      state.resultsLock = Math.max(0, state.resultsLock - CFG.DT);
    } else if (edgeState.sawDown) {
      const finalLevel = state.simLevel;
      resetRunInPlace(state, finalLevel);
      events.push({ type: 'restart', step: state.step }, { type: 'start', step: state.step });
      stepForm(state, edgeState.hold, events);
    }
  } else if (state.mode === 'CRACKOFF' || state.mode === 'BREAK') {
    advanceGap(state, events);
  } else if (state.mode === 'FORM') {
    if (!options.suppressBeads) {
      for (const downInfo of edgeState.downs) {
        attemptBead(state, downInfo, events);
      }
    }
    stepForm(state, edgeState.hold, events);
  }

  if (!state.simLevel) state.releasedFor += CFG.DT;
  logEvents(state, events);
  return events;
}

export function createGame(options = {}) {
  const runIndex = options.runIndex ?? 0;
  const seed = options.seed ?? CFG.SEED_BASE + runIndex;
  const state = createRunState({
    seed,
    runIndex,
    bestScore: options.bestScore ?? 0,
    startP: options.startP ?? 0,
  });
  return {
    state,
    step(input = [], options = {}) {
      return stepGame(state, input, options);
    },
  };
}

export function summarizeState(state) {
  return {
    mode: state.mode,
    simLevel: state.simLevel,
    step: state.step,
    time: state.time,
    runTime: state.runTime,
    p: state.p,
    act: state.piece.act,
    s: state.glass.s,
    r: state.glass.r,
    v: state.glass.v,
    heat: state.glass.heat,
    strain: state.glass.strain,
    len: state.piece.len,
    tol: state.piece.tol,
    speed: state.piece.S,
    score: state.score,
    bestScore: state.bestScore,
    hearts: state.hearts,
    streak: state.streak,
    piecesCompleted: state.stats.piecesCompleted,
    piecesBroken: state.stats.piecesBroken,
    beadHits: state.stats.beadHits,
    beadMarks: state.stats.beadMarks,
    rings: state.stats.rings,
    perfectRings: state.stats.perfectRings,
    stats: JSON.parse(JSON.stringify(state.stats)),
  };
}
