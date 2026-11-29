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
  const glow = rgba(PALETTE.moltenWarm, 0.16);
  drawStrokeText(ctx, 'GLASS', 360 - glassWidth / 2, 348, unit, PALETTE.molten, 1, 'left', glow);
  drawStrokeText(ctx, 'BREATH', 360 - breathWidth / 2, 462, unit, PALETTE.moltenWarm, 1, 'left', glow);
  const phase = (time * 0.25) % 1;
  drawBreathIcon(ctx, 360, CFG.HEAD_Y, 74, rgba(PALETTE.molten, 0.6), phase);
  ctx.restore();
}

export function resultsStatLayout(state) {
  const row = 742;
  const iconY = row + 21;
  const unit = 7;
  const iconSlot = 46;
  const gap = 14;
  const defs = [
    { key: 'best', cx: 168, value: state.bestScore },
    { key: 'pieces', cx: 360, value: state.stats.piecesCompleted },
    { key: 'beads', cx: 552, value: state.stats.beadHits },
  ];
  const columns = defs.map((def) => {
    const text = String(Math.max(0, Math.floor(def.value)));
    const textWidth = measureStrokeText(text, unit);
    const width = iconSlot + gap + textWidth;
    const left = def.cx - width / 2;
    return {
      ...def,
      text,
      textWidth,
      width,
      left,
      right: left + width,
      iconX: left + iconSlot / 2,
      textX: left + iconSlot + gap,
      row,
      iconY,
    };
  });
  return { row, iconY, unit, iconSlot, gap, columns };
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
  const gap = Math.min(66, 520 / Math.max(1, vessels.length));
  const startX = 360 - (vessels.length - 1) * gap / 2;
  for (let i = 0; i < vessels.length; i += 1) {
    const x = startX + i * gap;
    drawVesselMini(ctx, vessels[i], x, 456, 48, 136, { samples: 48, alpha: 0.82 });
  }

  const scoreText = String(Math.max(0, Math.floor(state.score)));
  drawStrokeText(ctx, scoreText, 360, 610, 14, PALETTE.molten, 1, 'center');

  const statLayout = resultsStatLayout(state);
  const vesselIcon = { act: 2, len: 100, rings: [{ s: 0, r: 14 }, { s: 50, r: 30 }, { s: 100, r: 20 }], beads: [], masterwork: false, broken: false };
  for (const col of statLayout.columns) {
    if (col.key === 'best') {
      drawFlameIcon(ctx, col.iconX, col.iconY, 46, PALETTE.furnaceEdge);
    } else if (col.key === 'pieces') {
      drawVesselMini(ctx, vesselIcon, col.iconX, col.iconY, 30, 46, { alpha: 0.9 });
    } else {
      ctx.fillStyle = PALETTE.bead;
      ctx.beginPath();
      ctx.arc(col.iconX, col.iconY, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    drawStrokeText(ctx, col.text, col.textX, statLayout.row, statLayout.unit, PALETTE.ink, 1);
  }

  const pulse = 0.75 + 0.25 * Math.sin(time * 4);
  drawReplayIcon(ctx, 360, 940, 86, rgba(PALETTE.ink, state.resultsLock > 0 ? 0.25 : pulse));
  ctx.restore();
}
