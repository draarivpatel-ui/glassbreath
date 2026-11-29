import { summarizeState } from '../sim/game.js';
import { jawAt, target } from '../sim/profile.js';
import { drawBreathIcon, drawFlameIcon, drawHeartVessel, drawPauseIcon, drawReplayIcon, drawSpeaker, drawStrokeText } from '../render/glyphs.js';
import { PALETTE } from '../render/palette.js';
import { drawRoundedRectPath } from '../render/path.js';
import { resultsStatLayout } from '../render/cards.js';
import { showCoverOverlay } from '../dev/cover.js';

export function createDebugController({ game, audio, renderer, pauseGame, resumeGame, pausedRef, setBot }) {
  function forceResults() {
    game.state.mode = 'RESULTS';
    game.state.hearts = 0;
    game.state.resultsLock = 0.8;
    game.state.bestScore = Math.max(game.state.bestScore, game.state.score);
    game.state.eventLog.push({ type: 'gameover', score: game.state.score, gameStep: game.state.step, step: game.state.step });
  }

  function fontSpecimen() {
    const old = document.getElementById('font-specimen-overlay');
    old?.remove();
    const canvas = document.createElement('canvas');
    canvas.id = 'font-specimen-overlay';
    canvas.width = 720;
    canvas.height = 1280;
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:20;background:#120B09;';
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#120B09';
    ctx.fillRect(0, 0, 720, 1280);
    ctx.beginPath();
    drawRoundedRectPath(ctx, 34, 34, 652, 1212, 28);
    ctx.fillStyle = '#1A110E';
    ctx.fill();
    ctx.strokeStyle = '#3A2A22';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawStrokeText(ctx, 'GLASSBREATH', 360, 82, 9, PALETTE.molten, 1, 'center');
    drawStrokeText(ctx, '0123456789', 360, 190, 10, PALETTE.ink, 1, 'center');
    drawStrokeText(ctx, 'ABCDEFGHIJKLM', 360, 310, 8, PALETTE.ink, 1, 'center');
    drawStrokeText(ctx, 'NOPQRSTUVWXYZ', 360, 410, 8, PALETTE.ink, 1, 'center');
    drawStrokeText(ctx, 'GLASS', 360, 540, 16, PALETTE.molten, 1, 'center');
    drawStrokeText(ctx, 'BREATH', 360, 660, 16, PALETTE.moltenWarm, 1, 'center');
    drawStrokeText(ctx, '0123456789', 360, 820, 11, PALETTE.act2, 1, 'center');
    drawSpeaker(ctx, 180, 970, 60, PALETTE.ink, false);
    drawSpeaker(ctx, 300, 970, 60, PALETTE.ink, true);
    drawHeartVessel(ctx, 420, 970, 58, PALETTE.ink, false);
    drawHeartVessel(ctx, 510, 970, 58, PALETTE.strain, true);
    drawBreathIcon(ctx, 180, 1100, 70, PALETTE.molten, 0.35);
    drawReplayIcon(ctx, 320, 1100, 76, PALETTE.ink);
    drawFlameIcon(ctx, 460, 1100, 76, PALETTE.furnaceEdge);
    drawPauseIcon(ctx, 580, 1100, 76, PALETTE.ink);
    document.body.appendChild(canvas);
    return true;
  }

  return {
    state: () => summarizeState(game.state),
    rawState: () => game.state,
    events: () => game.state.eventLog.map((event) => ({ ...event })),
    audioState: () => audio.getState(),
    pauseInfo: () => ({ paused: pausedRef() }),
    forceHide: () => pauseGame('debug'),
    resume: () => resumeGame(),
    forceResults,
    bot: (kind) => setBot(kind),
    jaw: () => jawAt(game.state.piece, game.state.glass.s),
    fit: () => Math.abs(game.state.glass.r - target(game.state.piece, Math.min(game.state.glass.s, game.state.piece.len))),
    target: () => target(game.state.piece, Math.min(game.state.glass.s, game.state.piece.len)),
    resultsStats: () => resultsStatLayout(game.state),
    cover: () => showCoverOverlay(),
    beads: () => game.state.beads.map((bead) => ({ ...bead })),
    jumpToBead: () => {
      const bead = game.state.beads.find((item) => !item.hit && item.s > game.state.glass.s + 20)
        || game.state.beads.find((item) => !item.hit);
      if (bead) {
        game.state.glass.s = Math.max(0, bead.s - game.state.piece.S * 0.03);
        game.state.glass.r = target(game.state.piece, game.state.glass.s);
        game.state.glass.v = 0;
        game.state.releasedFor = 999;
        game.state.downTimes.length = 0;
        game.state.rings = [];
        for (let ringS = 0; ringS <= game.state.glass.s; ringS += 8) {
          const ringTarget = target(game.state.piece, ringS);
          game.state.rings.push({ s: ringS, r: ringTarget, target: ringTarget, d: 0, band: 'perfect', value: 1, streak: 0 });
        }
        game.state.nextRing = Math.floor(game.state.glass.s / 8) * 8 + 8;
      }
      return Boolean(bead);
    },
    jumpToJaw: () => {
      const knots = game.state.piece.knots;
      for (let i = 1; i < knots.length; i += 1) {
        if (!knots[i].jaw) continue;
        const start = knots[i - 1].s - 8;
        if (start > game.state.glass.s || (game.state.glass.s >= start && game.state.glass.s <= knots[i].s + 8)) {
          game.state.glass.s = Math.max(0, start + 4);
          game.state.glass.r = target(game.state.piece, game.state.glass.s) + 24;
          game.state.glass.v = 0;
          game.state.rings = [];
          for (let ringS = 0; ringS <= game.state.glass.s; ringS += 8) {
            const ringTarget = target(game.state.piece, ringS);
            game.state.rings.push({ s: ringS, r: ringTarget, target: ringTarget, d: 0, band: 'perfect', value: 1, streak: 0 });
          }
          game.state.nextRing = Math.floor(game.state.glass.s / 8) * 8 + 8;
          return true;
        }
      }
      return false;
    },
    fontSpecimen,
  };
}
