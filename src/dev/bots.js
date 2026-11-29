import { CFG } from '../config.js';
import { mulberry32, normal01 } from '../sim/rng.js';
import { jawAt, target } from '../sim/profile.js';
import { stepGlass } from '../sim/glass.js';
import { createGame } from '../sim/game.js';

const BOT_DEFS = Object.freeze({
  novice: { latency: 0.30, threshold: 14, lookahead: null, velocity: 0, beadRate: 0.40, beadSigma: 0.10, slip: 0.010, dwellMin: 0.05, dwellMax: 0.05 },
  beginner: { latency: 0.30, threshold: 14, lookahead: null, velocity: 0, beadRate: 0.40, beadSigma: 0.10, slip: 0.010, dwellMin: 0.05, dwellMax: 0.05 },
  mediocre: { latency: 0.25, threshold: 7, lookahead: 0.12, velocity: 0.08, beadRate: 0.45, beadSigma: 0.06, slip: 0.004, dwellMin: 0.05, dwellMax: 0.05 },
  expert: { latency: 0.10, threshold: 0, lookahead: 0, velocity: 0, beadRate: 0.90, beadSigma: 0.025, slip: 0.003, dwellMin: 0.07, dwellMax: 0.11 },
  oracle: { latency: 0, threshold: 0, lookahead: 0, velocity: 0, beadRate: 0.97, beadSigma: 0.025, slip: 0, dwellMin: 0, dwellMax: 0 },
  showcase: { latency: 0.09, threshold: 0, lookahead: 0, velocity: 0, beadRate: 1, beadSigma: 0, slip: 0, dwellMin: 0.06, dwellMax: 0.10 },
});

const PLANS = ['111', '110', '100', '000', '001', '011', '101'];
const TAP_PRESS_STEPS = 5;
const BEAD_RELEASE_LEAD = 0.16;

function observationFor(state) {
  return {
    mode: state.mode,
    piece: state.piece,
    r: state.glass.r,
    v: state.glass.v,
    s: state.glass.s,
    heat: state.glass.heat,
    strain: state.glass.strain,
  };
}

function chooseObservation(history, stepIndex, latencySteps) {
  const wanted = stepIndex - latencySteps;
  let chosen = history[0];
  for (const entry of history) {
    if (entry.index <= wanted) chosen = entry;
    else break;
  }
  return chosen?.obs ?? null;
}

function predictiveDesired(piece, obs, command, latencySteps) {
  const base = { r: obs.r, v: obs.v, s: obs.s, heat: obs.heat, strain: 0 };
  for (let i = 0; i < latencySteps; i += 1) {
    stepGlass(piece, base, command, CFG.DT);
  }
  let bestPlan = PLANS[0];
  let bestCost = Infinity;
  for (const plan of PLANS) {
    const sim = { ...base };
    let cost = 0;
    for (let step = 0; step < 18; step += 1) {
      const hold = plan[Math.floor(step / 6)] === '1';
      stepGlass(piece, sim, hold, CFG.DT);
      const err = sim.r - target(piece, Math.min(sim.s, piece.len));
      cost += err * err;
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestPlan = plan;
    }
  }
  return bestPlan[0] === '1';
}

export function createBot(kind = 'expert', seed = 1000) {
  const key = kind === 'beginner' ? 'novice' : kind;
  const def = BOT_DEFS[key] ?? BOT_DEFS.expert;
  const random = mulberry32((seed * 7 + 1) >>> 0);
  const latencySteps = Math.round(def.latency / CFG.DT);
  const beadPlans = new WeakMap();
  const history = [];
  let stepIndex = 0;
  let command = false;
  let lastSwitch = -999;
  let dwell = def.dwellMin;
  let beadTap = null;

  function beadPlanFor(piece) {
    let plans = beadPlans.get(piece);
    if (!plans) {
      plans = piece.beads.map((bead) => {
        const attempt = random() < def.beadRate;
        const error = normal01(random) * def.beadSigma;
        return {
          s: bead.s,
          triggerS: bead.s + error * piece.S - (key === 'showcase' ? piece.S * CFG.DT * 0.5 : 0),
          attempt,
          done: false,
        };
      });
      beadPlans.set(piece, plans);
    }
    return plans;
  }

  function policyStep(state) {
    const obs = chooseObservation(history, stepIndex, latencySteps) ?? observationFor(state);
    if (key === 'expert' || key === 'oracle' || key === 'showcase') {
      return predictiveDesired(obs.piece, obs, command, key === 'oracle' ? 0 : latencySteps);
    }
    const latencyLook = def.latency + (def.lookahead ?? 0);
    const errRaw = target(obs.piece, obs.s + obs.piece.S * latencyLook) - obs.r;
    const err = errRaw - obs.v * def.velocity;
    const jaw = jawAt(obs.piece, obs.s);
    let desired = command;
    if (!jaw) {
      if (err > def.threshold) desired = true;
      else if (err < -def.threshold) desired = false;
    } else {
      if (err < -def.threshold) desired = true;
      else if (err > 0) desired = false;
    }
    return desired;
  }

  function startBeadTap(state, plan) {
    plan.done = true;
    beadTap = { phase: 'prepare', triggerS: plan.triggerS, stepsLeft: 0 };
    if (command) {
      command = false;
      lastSwitch = stepIndex;
    }
  }

  function beadTapStep(state) {
    if (!beadTap) return null;
    if (beadTap.phase === 'prepare') {
      command = false;
      if (state.glass.s >= beadTap.triggerS) {
        beadTap.phase = 'press';
        beadTap.stepsLeft = TAP_PRESS_STEPS - 1;
        command = true;
        lastSwitch = stepIndex;
        return true;
      }
      return false;
    }
    if (beadTap.phase === 'press') {
      beadTap.stepsLeft -= 1;
      if (beadTap.stepsLeft <= 0) beadTap.phase = 'release';
      command = true;
      return true;
    }
    command = false;
    lastSwitch = stepIndex;
    beadTap = null;
    return false;
  }

  function oracleQuietPlan(state) {
    if (key !== 'oracle' || state.mode !== 'FORM' || state.piece.act < 2 || state.piece.act >= 4) return null;
    for (const plan of beadPlanFor(state.piece)) {
      if (plan.done || !plan.attempt) continue;
      const until = plan.triggerS - state.glass.s;
      if (until < -state.piece.S * CFG.BEAD_WIN) continue;
      if (until >= 0 && until <= state.piece.S * 1.05) return plan;
      return null;
    }
    return null;
  }

  function beadTapEndError(state) {
    const sim = {
      r: state.glass.r,
      v: state.glass.v,
      s: state.glass.s,
      heat: state.glass.heat,
      strain: state.glass.strain,
    };
    for (let i = 0; i < Math.round(BEAD_RELEASE_LEAD / CFG.DT); i += 1) stepGlass(state.piece, sim, false, CFG.DT);
    for (let i = 0; i < TAP_PRESS_STEPS; i += 1) stepGlass(state.piece, sim, true, CFG.DT);
    return Math.abs(sim.r - target(state.piece, Math.min(sim.s, state.piece.len)));
  }

  function scheduleBeadTap(state) {
    if (beadTap || state.mode !== 'FORM' || state.piece.act < 2 || (key === 'oracle' && state.piece.act >= 4)) return false;
    const plans = beadPlanFor(state.piece);
    for (const plan of plans) {
      if (plan.done || !plan.attempt) continue;
      if (state.glass.s > plan.triggerS + state.piece.S * CFG.BEAD_WIN) {
        plan.done = true;
        continue;
      }
      const leadS = BEAD_RELEASE_LEAD * state.piece.S;
      if (state.glass.s >= plan.triggerS - leadS) {
        if (key === 'showcase' || beadTapEndError(state) <= state.piece.tol * 0.70) {
          startBeadTap(state, plan);
          return true;
        }
        plan.done = true;
      }
      break;
    }
    return false;
  }

  return {
    get command() { return command; },
    debug() {
      return { stepIndex, command, beadTap, dwell, historyLength: history.length };
    },
    step(state) {
      history.push({ index: stepIndex, obs: observationFor(state) });
      const keep = Math.max(12, latencySteps + 30);
      while (history.length > keep) history.shift();

      if (state.mode === 'TITLE') {
        command = true;
        stepIndex += 1;
        return true;
      }

      const tapCommand = beadTapStep(state);
      if (tapCommand !== null) {
        stepIndex += 1;
        return tapCommand;
      }
      if (scheduleBeadTap(state)) {
        stepIndex += 1;
        return command;
      }

      let desired = policyStep(state);
      if (def.slip > 0 && random() < def.slip) desired = !command;
      const dwellSteps = Math.max(0, Math.round(dwell / CFG.DT));
      const quietPlan = oracleQuietPlan(state);
      const requiredDwellSteps = quietPlan ? Math.ceil(0.08 / CFG.DT) : dwellSteps;
      if (desired !== command && stepIndex - lastSwitch >= requiredDwellSteps) {
        command = desired;
        lastSwitch = stepIndex;
        if (key === 'expert' || key === 'showcase') {
          dwell = def.dwellMin + random() * (def.dwellMax - def.dwellMin);
        }
      }

      stepIndex += 1;
      return command;
    },
  };
}

export function edgesForLevel(previous, next) {
  if (previous === next) return [];
  return [next ? 'DOWN' : 'UP'];
}

export function runBotGame(kind, seed, options = {}) {
  const capSeconds = options.capSeconds ?? 600;
  const game = createGame({ seed, startP: options.startP ?? 0 });
  const bot = createBot(kind, seed);
  const completionTimes = [];
  let level = false;
  const maxSteps = Math.ceil(capSeconds / CFG.DT);
  for (let i = 0; i < maxSteps; i += 1) {
    const next = bot.step(game.state);
    const edges = edgesForLevel(level, next);
    level = next;
    const events = game.step(edges);
    if (events.some((event) => event.type === 'crackoff')) completionTimes.push(game.state.runTime);
    if (game.state.mode === 'RESULTS' && game.state.resultsLock < CFG.RESULTS_LOCK - 0.1) break;
  }
  const state = game.state;
  const gameover = [...state.eventLog].reverse().find((event) => event.type === 'gameover') ?? null;
  return {
    kind,
    seed,
    score: state.score,
    runTime: gameover?.runTime ?? state.runTime,
    pieces: state.stats.piecesCompleted,
    broken: state.stats.piecesBroken,
    perfectShare: state.stats.rings ? state.stats.perfectRings / state.stats.rings : 0,
    meanQ: null,
    beadHitRate: state.stats.beadMarks ? state.stats.beadHits / state.stats.beadMarks : 0,
    beadHits: state.stats.beadHits,
    beadMarks: state.stats.beadMarks,
    stats: JSON.parse(JSON.stringify(state.stats)),
    completionTimes,
    ended: Boolean(gameover),
    state,
  };
}

export function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

export function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function runBotSet(kind, seeds = Array.from({ length: 40 }, (_, i) => 1000 + i), capSeconds = 600) {
  return seeds.map((seed) => runBotGame(kind, seed, { capSeconds }));
}

export function summarizeRuns(runs) {
  const timedPieces = (seconds) => mean(runs.map((run) => (
    (run.completionTimes ?? []).filter((time) => time <= seconds).length
  )));
  return {
    count: runs.length,
    meanRun: mean(runs.map((run) => run.runTime)),
    medianRun: median(runs.map((run) => run.runTime)),
    meanPieces: mean(runs.map((run) => run.pieces)),
    pieces15: timedPieces(15),
    pieces45: timedPieces(45),
    perfectShare: mean(runs.map((run) => run.perfectShare)),
    beadHitRate: mean(runs.map((run) => run.beadHitRate)),
    meanScore: mean(runs.map((run) => run.score)),
    medianScore: median(runs.map((run) => run.score)),
    threePieceShare: runs.filter((run) => run.pieces >= 3).length / Math.max(1, runs.length),
    firstPieceMean: mean(runs.map((run) => (run.completionTimes?.[0] ?? Infinity))),
  };
}
