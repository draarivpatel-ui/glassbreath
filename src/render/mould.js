import { CFG } from '../config.js';
import { target } from '../sim/profile.js';
import { PALETTE, rgba } from './palette.js';

export function profileY(profileS, currentS) {
  return CFG.HEAD_Y + profileS - currentS;
}

export function combinedTarget(state, d) {
  if (d <= state.piece.len) return target(state.piece, Math.max(0, d));
  return target(state.nextPiece, Math.max(0, Math.min(state.nextPiece.len, d - state.piece.len)));
}

export function combinedTolerance(state, d) {
  return d <= state.piece.len ? state.piece.tol : state.nextPiece.tol;
}

function visibleRange(state, extraAbove = 30) {
  const start = Math.max(0, state.glass.s - extraAbove);
  const end = Math.min(state.piece.len + state.nextPiece.len, state.glass.s + CFG.LOOK_PX + 30);
  return [start, end];
}

export function drawMould(ctx, state, time) {
  const [start, end] = visibleRange(state);
  const currentS = state.glass.s;
  const step = 8;
  ctx.save();

  ctx.beginPath();
  let first = true;
  for (let d = start; d <= end; d += step) {
    const y = profileY(d, currentS);
    if (y < 104 || y > CFG.H + 20) continue;
    const x = 360 - (combinedTarget(state, d) + combinedTolerance(state, d));
    if (first) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    first = false;
  }
  for (let d = end; d >= start; d -= step) {
    const y = profileY(d, currentS);
    if (y < 104 || y > CFG.H + 20) continue;
    const x = 360 + combinedTarget(state, d) + combinedTolerance(state, d);
    ctx.lineTo(x, y);
  }
  if (!first) {
    ctx.closePath();
    ctx.fillStyle = rgba(PALETTE.tolBand, 0.08 + 0.015 * Math.sin(time * 2.4));
    ctx.fill();
  }

  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = rgba(PALETTE.mould, 0.45);
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let open = false;
    for (let d = start; d <= end; d += step) {
      const y = profileY(d, currentS);
      if (y < 104 || y > CFG.H + 20) {
        open = false;
        continue;
      }
      const x = 360 + side * combinedTarget(state, d);
      if (!open) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      open = true;
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  drawBeadMarks(ctx, state, currentS, time);
  drawShapingLine(ctx, time);
  ctx.restore();
}

function drawBeadMarks(ctx, state, currentS, time) {
  const beads = state.beads.map((bead) => ({ ...bead, d: bead.s }));
  for (const bead of state.nextPiece.beads) {
    beads.push({ s: bead.s, hit: false, d: bead.s + state.piece.len });
  }
  for (const bead of beads) {
    const d = bead.d;
    const y = profileY(d, currentS);
    if (y < 112 || y > CFG.H) continue;
    const rTarget = combinedTarget(state, d);
    const pulse = bead.hit ? 1 : 0.75 + 0.25 * Math.sin(time * 8 + bead.s);
    ctx.strokeStyle = rgba(PALETTE.bead, 0.78 * pulse);
    ctx.lineWidth = bead.hit ? 4 : 2.5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(360 + side * rTarget, y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!bead.hit) {
      const u = (d - currentS) / state.piece.S;
      if (u >= 0 && u <= 0.30) {
        const t = u / 0.30;
        const lift = u >= 0.07 && u <= 0.17;
        ctx.strokeStyle = rgba(lift ? '#FFFFFF' : PALETTE.bead, 0.6 * (1 - t));
        ctx.lineWidth = 2;
        const radius = 9 + 22 * t;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(360 + side * rTarget, y, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }
}

export function drawShapingLine(ctx, time) {
  const y = CFG.HEAD_Y;
  const glow = ctx.createLinearGradient(0, y - 4, 0, y + 4);
  glow.addColorStop(0, 'rgba(255,194,90,0)');
  glow.addColorStop(0.5, rgba(PALETTE.moltenWarm, 0.32 + 0.06 * Math.sin(time * 5)));
  glow.addColorStop(1, 'rgba(255,194,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(64, y - 4, CFG.W - 128, 8);
  ctx.strokeStyle = rgba(PALETTE.molten, 0.7);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, y);
  ctx.lineTo(CFG.W - 72, y);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.steelHi;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = 360 + side * 326;
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x, y + 14);
    ctx.moveTo(x, y);
    ctx.lineTo(x - side * 6, y);
    ctx.stroke();
  }
}
