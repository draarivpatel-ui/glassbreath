import { CFG } from '../config.js';
import { PALETTE, rgba } from './palette.js';
import { drawHeartVessel, drawSpeaker, drawStrokeText } from './glyphs.js';
import { drawVesselMini } from './vessel.js';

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

  drawStrokeText(ctx, String(Math.max(0, Math.floor(state.score))), 24, 20, 7.4, PALETTE.ink, 1);
  for (let i = 0; i < CFG.HEARTS; i += 1) {
    drawHeartVessel(ctx, 42 + i * 30, 84, 22, i < state.hearts ? PALETTE.ink : rgba(PALETTE.strain, 0.8), i >= state.hearts);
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

  if (state.piece.act >= 2) {
    const fused = state.pieceBeadHits;
    for (let i = 0; i < Math.min(3, state.piece.beads.length); i += 1) {
      ctx.strokeStyle = i < fused ? PALETTE.bead : rgba(PALETTE.ink, 0.28);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(540 + i * 18, 30, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawSpeaker(ctx, 664, 56, 48, PALETTE.ink, muted);
  if (state.mode === 'FORM' && state.piece.act >= 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(238, 18, 112, 10);
    ctx.fillStyle = state.glass.heat > 0.7 ? PALETTE.furnaceCore : PALETTE.act3;
    ctx.fillRect(238, 18, 112 * state.glass.heat, 10);
    ctx.strokeStyle = rgba(PALETTE.ink, 0.35);
    ctx.lineWidth = 1;
    ctx.strokeRect(238, 18, 112, 10);
  }
  ctx.restore();
}
