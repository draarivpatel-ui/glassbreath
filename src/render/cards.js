import { CFG } from '../config.js';
import { PALETTE, rgba } from './palette.js';
import { drawRoundedRectPath } from './path.js';
import { drawBreathIcon, drawFlameIcon, drawReplayIcon, drawStrokeText, measureStrokeText } from './glyphs.js';
import { drawVesselMini } from './vessel.js';

function cardPath(ctx, x, y, w, h) {
  ctx.beginPath();
  drawRoundedRectPath(ctx, x, y, w, h, 28);
  ctx.fillStyle = PALETTE.card;
  ctx.fill();
  ctx.strokeStyle = PALETTE.cardEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawTitleCard(ctx, state, time) {
  if (state.mode !== 'TITLE') return;
  ctx.save();
  cardPath(ctx, 60, 300, 600, 320);
  const unit = 16;
  const glassWidth = measureStrokeText('GLASS', unit);
  const breathWidth = measureStrokeText('BREATH', unit);
  drawStrokeText(ctx, 'GLASS', 360 - glassWidth / 2, 348, unit, PALETTE.molten, 1);
  drawStrokeText(ctx, 'BREATH', 360 - breathWidth / 2, 462, unit, PALETTE.moltenWarm, 1);
  const phase = (time * 1.2) % 1;
  drawBreathIcon(ctx, 360, CFG.HEAD_Y, 74, PALETTE.molten, phase);
  ctx.restore();
}

export function drawResultsCard(ctx, state, time) {
  if (state.mode !== 'RESULTS') return;
  ctx.save();
  cardPath(ctx, 48, 220, 624, 840);

  ctx.strokeStyle = rgba(PALETTE.wood, 1);
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(92, 526);
  ctx.lineTo(628, 526);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.30)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(92, 533);
  ctx.lineTo(628, 533);
  ctx.stroke();

  const vessels = state.pieces.slice(-8);
  const startX = 108;
  for (let i = 0; i < vessels.length; i += 1) {
    const x = startX + i * 66;
    drawVesselMini(ctx, vessels[i], x, 456, 48, 136, { samples: 48, alpha: 0.82 });
  }

  const scoreText = String(Math.max(0, Math.floor(state.score)));
  drawStrokeText(ctx, scoreText, 360, 610, 14, PALETTE.molten, 1, 'center');
  drawFlameIcon(ctx, 196, 790, 54, PALETTE.furnaceEdge);
  drawStrokeText(ctx, String(Math.max(0, Math.floor(state.bestScore))), 232, 764, 8, PALETTE.ink, 1);

  const piecesText = String(state.stats.piecesCompleted);
  drawStrokeText(ctx, `${piecesText}x`, 478, 764, 8, PALETTE.ink, 1);
  for (let i = 0; i < Math.min(3, state.stats.piecesCompleted); i += 1) {
    ctx.strokeStyle = PALETTE.bead;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(486 + i * 20, 820, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  const pulse = 0.75 + 0.25 * Math.sin(time * 4);
  drawReplayIcon(ctx, 360, 940, 86, rgba(PALETTE.ink, state.resultsLock > 0 ? 0.25 : pulse));
  ctx.restore();
}
