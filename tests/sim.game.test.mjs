import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { clearSimLevel, createGame, stepGame } from '../src/sim/game.js';

function flatPiece({ act = 2, len = 1200, speed = 100, jaw = false, heat = false } = {}) {
  return {
    knots: jaw
      ? [{ s: 0, r: 100, jaw: false }, { s: 500, r: 50, jaw: true }, { s: len, r: 50, jaw: false }]
      : [{ s: 0, r: 100, jaw: false }, { s: len, r: 100, jaw: false }],
    beads: [],
    len,
    heat,
    act,
    S: speed,
    tol: 50,
  };
}

function installPiece(state, piece, beads = []) {
  state.piece = piece;
  state.nextPiece = flatPiece({ act: piece.act, len: 1200, speed: piece.S });
  state.glass = { r: 100, v: 0, s: 0, heat: 1, strain: 0 };
  state.rings = [];
  state.nextRing = CFG.RING;
  state.pieceBeadPoints = 0;
  state.pieceBeadHits = 0;
  state.pieceBeadPerfects = 0;
  state.beads = beads.map((bead) => ({ s: bead.s ?? bead, hit: false, perfect: false }));
}

function startedGame(options = {}) {
  const game = createGame({ seed: 1000, ...options });
  game.state.mode = 'FORM';
  return game;
}

test('the first title DOWN starts the run and breathes on that same step', () => {
  const game = createGame({ seed: 1000 });
  const events = game.step(['DOWN']);
  assert.equal(game.state.mode, 'FORM');
  assert.ok(events.some((event) => event.type === 'start'));
  assert.ok(game.state.glass.r > CFG.R0);
});

test('act one is unbreakable and guarantees three pieces under degenerate input', () => {
  for (const held of [true, false]) {
    const game = createGame({ seed: 1000 });
    game.step(['DOWN']);
    if (!held) game.step(['UP']);
    for (let i = 0; i < 60 * 40 && game.state.stats.piecesCompleted < 3; i += 1) game.step([]);
    assert.equal(game.state.stats.piecesBroken, 0);
    assert.ok(game.state.stats.piecesCompleted >= 3, `held ${held}`);
    assert.ok(game.state.runTime < 40);
  }
});

test('degenerate hold and release keep radius inside clamp bounds across acts', () => {
  for (const startP of [0, 3, 6, 9, 12]) {
    for (const held of [true, false]) {
      const game = createGame({ seed: 1000, startP });
      game.step(['DOWN']);
      if (!held) game.step(['UP']);
      for (let i = 0; i < 60 * 20; i += 1) {
        game.step([]);
        assert.ok(game.state.glass.r >= CFG.RMIN && game.state.glass.r <= CFG.RMAX);
        assert.ok(360 - game.state.glass.r >= 30 && 360 + game.state.glass.r <= 690);
      }
    }
  }
});

test('strain over the limit breaks in act two but never in act one', () => {
  const game = startedGame({ startP: 3 });
  installPiece(game.state, flatPiece({ act: 2 }));
  game.state.glass.r = 300;
  for (let i = 0; i < 30; i += 1) game.step([]);
  assert.equal(game.state.mode, 'BREAK');
  assert.equal(game.state.hearts, CFG.HEARTS - 1);

  const safe = startedGame({ startP: 0 });
  installPiece(safe.state, flatPiece({ act: 1 }));
  safe.state.glass.r = 300;
  for (let i = 0; i < 60; i += 1) safe.step([]);
  assert.notEqual(safe.state.mode, 'BREAK');
  assert.equal(safe.state.hearts, CFG.HEARTS);
});

test('a break does not advance the ramp but a completion does', () => {
  const game = startedGame({ startP: 3 });
  installPiece(game.state, flatPiece({ act: 2 }));
  game.state.glass.r = 300;
  for (let i = 0; i < 30; i += 1) game.step([]);
  assert.equal(game.state.mode, 'BREAK');
  const pAtBreak = game.state.p;
  for (let i = 0; i < Math.ceil(CFG.GAP / CFG.DT) + 2; i += 1) game.step([]);
  assert.equal(game.state.mode, 'FORM');
  assert.equal(game.state.p, pAtBreak);

  game.state.glass.s = game.state.piece.len - 1;
  game.step([]);
  assert.equal(game.state.mode, 'CRACKOFF');
  for (let i = 0; i < Math.ceil(CFG.GAP / CFG.DT) + 2; i += 1) game.step([]);
  assert.equal(game.state.p, pAtBreak + 1);
});

test('perfect hit hit-window miss-window and one bead per press rules hold', () => {
  const game = startedGame({ startP: 3 });
  installPiece(game.state, flatPiece({ act: 2 }), [{ s: 103.5 }, { s: 106 }]);
  game.state.glass.s = 100;
  game.state.releasedFor = 999;
  let events = game.step(['DOWN']);
  assert.equal(events.filter((event) => event.type === 'bead').length, 1);
  assert.equal(events[0].perfect, true);
  assert.equal(game.state.beads[0].hit, true);
  assert.equal(game.state.beads[1].hit, false);

  installPiece(game.state, flatPiece({ act: 2 }), [{ s: 107 }]);
  game.state.glass.s = 100;
  game.state.releasedFor = 999;
  events = stepGame(game.state, ['UP', 'DOWN'].slice(1));
  assert.equal(events.find((event) => event.type === 'bead')?.perfect, false);

  installPiece(game.state, flatPiece({ act: 2 }), [{ s: 107.11 }]);
  game.state.glass.s = 100;
  game.state.releasedFor = 999;
  events = game.step(['DOWN']);
  assert.equal(events.some((event) => event.type === 'bead'), false);
});

test('anti-mash release dwell blocks rapid spam but allows a deliberate repress', () => {
  const game = startedGame({ startP: 3 });
  installPiece(game.state, flatPiece({ act: 2 }), [{ s: 100 }]);
  game.state.glass.s = 100;
  game.state.releasedFor = CFG.BEAD_RELEASE_MIN - 0.001;
  let events = game.step(['DOWN']);
  assert.equal(events.some((event) => event.type === 'bead'), false);

  installPiece(game.state, flatPiece({ act: 2 }), [{ s: 100 }]);
  game.state.glass.s = 100;
  game.state.releasedFor = CFG.BEAD_RELEASE_MIN;
  events = game.step(['DOWN']);
  assert.equal(events.some((event) => event.type === 'bead'), true);
});

test('a one tick press with six released ticks cannot farm every bead', () => {
  const game = startedGame({ startP: 3 });
  installPiece(game.state, flatPiece({ act: 1, len: 5000 }), Array.from({ length: 8 }, (_, i) => ({ s: 100 + i * (8 / 60) * 100 })));
  game.state.glass.s = 100;
  game.state.releasedFor = 999;
  for (let cycle = 0; cycle < 24; cycle += 1) {
    game.step(['DOWN']);
    game.step(['UP']);
    for (let i = 0; i < 6; i += 1) game.step([]);
  }
  assert.equal(game.state.pieceBeadHits, 7, `spam rhythm fused ${game.state.pieceBeadHits} beads`);
});

test('presses inside jaws and during the crackoff gap never fuse beads', () => {
  const game = startedGame({ startP: 9 });
  installPiece(game.state, flatPiece({ act: 4, jaw: true }), [{ s: 500 }]);
  game.state.glass.s = 500;
  game.state.releasedFor = 999;
  let events = game.step(['DOWN']);
  assert.equal(events.some((event) => event.type === 'bead'), false);

  installPiece(game.state, flatPiece({ act: 2 }), [{ s: 100 }]);
  game.state.mode = 'CRACKOFF';
  game.state.gap = CFG.GAP;
  game.state.glass.s = 100;
  game.state.releasedFor = 999;
  events = game.step(['DOWN']);
  assert.equal(events.some((event) => event.type === 'bead'), false);
});

test('same step DOWN UP holds for exactly one step while final level is up', () => {
  const game = startedGame();
  installPiece(game.state, flatPiece({ act: 1, speed: 0 }));
  game.state.glass.v = 0;
  game.state.releasedFor = 999;
  const before = game.state.glass.v;
  game.step(['DOWN', 'UP']);
  assert.ok(game.state.glass.v > before);
  const afterTap = game.state.glass.v;
  game.step([]);
  assert.ok(game.state.glass.v < afterTap);
});

test('pause cleanup clears a held simulated level', () => {
  const game = startedGame();
  game.step(['DOWN']);
  assert.equal(game.state.simLevel, true);
  clearSimLevel(game.state);
  assert.equal(game.state.simLevel, false);
  game.step([]);
  assert.equal(game.state.simLevel, false);
});

test('vessel and completion histories keep only the last eight while counters survive', () => {
  const game = startedGame();
  let guard = 0;
  while (game.state.stats.piecesCompleted < 10 && guard < 2000) {
    guard += 1;
    if (game.state.mode === 'FORM') {
      game.state.piece = flatPiece({ act: 1, len: 20, speed: 100 });
      game.state.glass.s = 19;
      game.state.glass.r = 100;
      game.state.glass.v = 0;
      game.state.glass.strain = 0;
    }
    game.step([]);
  }
  assert.equal(game.state.stats.piecesCompleted, 10);
  assert.equal(game.state.pieces.length, 8);
  assert.equal(game.state.completionTimes.length, 8);
  assert.ok(game.state.completionTimes.every((time) => Number.isFinite(time) && time > 0));
});

test('results restart requires lockout then a fresh DOWN and starts with breath honored', () => {
  const game = startedGame();
  game.state.mode = 'RESULTS';
  game.state.resultsLock = CFG.RESULTS_LOCK;
  game.state.score = 500;
  game.state.bestScore = 500;
  game.step(['DOWN']);
  assert.equal(game.state.mode, 'RESULTS');
  for (let i = 0; i < 60; i += 1) game.step([]);
  const oldSeed = game.state.seed;
  game.step(['UP']);
  game.step(['DOWN']);
  assert.equal(game.state.mode, 'FORM');
  assert.notEqual(game.state.seed, oldSeed);
  assert.equal(game.state.bestScore, 500);
  assert.ok(game.state.glass.r >= CFG.R0);
});
