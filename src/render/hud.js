import { CFG } from '../config.js';
import { PALETTE, rgba } from './palette.js';
import { drawHeartVessel, drawSpeaker, drawStrokeText } from './glyphs.js';
import { drawVesselMini } from './vessel.js';
import { drawRoundedRectPath } from './path.js';

export function drawHud(ctx, state, muted, time) {
  ctx.save();
  const band = ctx.createLinearGradient(0, 0, 0, 112);
  band.addColorStop(0, 'rgba(10,5,4,0.92)');
  band.addColorStop(1, 'rgba(10,5,4,0.58)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, CFG.W, 112);
  ctx.strokeStyle = 'rgba(244,233,220,0.08)';
  ctx.beginPath();
  ctx.moveTo(0, 111.5);
  ctx.lineTo(CFG.W, 111.5);
  ctx.stroke();

  drawSpeaker(ctx, 664, 56, 48, PALETTE.ink, muted);
  if (state.mode === 'TITLE' || state.mode === 'RESULTS') {
    ctx.restore();
    return;
  }

  drawStrokeText(ctx, String(Math.max(0, Math.floor(state.score))), 24, 20, 7.4, PALETTE.ink, 1);
  for (let i = 0; i < CFG.HEARTS; i += 1) {
    drawHeartVessel(ctx, 42 + i * 30, 84, 22, i < state.hearts ? PALETTE.ink : rgba(PALETTE.strain, 0.8), i >= state.hearts);
  }

  if (state.piece.act >= 2) {
    const fused = state.pieceBeadHits;
    const n = Math.min(3, state.piece.beads.length);
    for (let i = 0; i < n; i += 1) {
      const x = 150 + i * 20;
      ctx.beginPath();
      ctx.arc(x, 84, 6, 0, Math.PI * 2);
      if (i < fused) {
        ctx.fillStyle = PALETTE.bead;
        ctx.fill();
      } else {
        ctx.strokeStyle = rgba(PALETTE.bead, 0.35);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  ctx.strokeStyle = rgba(PALETTE.wood, 0.92);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(238, 88);
  ctx.lineTo(592, 88);
  ctx.stroke();
  const shelf = state.pieces.slice(-7);
  for (let i = 0; i < shelf.length; i += 1) {
    const x = 258 + i * 48;
    drawVesselMini(ctx, shelf[i], x, 62, 34, 48, { samples: 20, alpha: 0.8 });
  }

  if (state.piece.act >= 3) {
    ctx.beginPath();
    drawRoundedRectPath(ctx, 238, 98, 354, 4, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.ink, 0.16);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    drawRoundedRectPath(ctx, 238, 98, Math.max(4, 354 * state.glass.heat), 4, 2);
    ctx.fillStyle = state.glass.heat > 0.7 ? PALETTE.furnaceCore : PALETTE.act3;
    ctx.fill();
  }
  ctx.restore();
}
