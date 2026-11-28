import { CFG } from '../config.js';
import { jawAt, jawSegments, target } from '../sim/profile.js';
import { PALETTE, rgba } from './palette.js';

function nearestJaw(state) {
  const s = state.glass.s;
  const segments = jawSegments(state.piece);
  let best = null;
  for (const segment of segments) {
    const active = s >= segment.start && s <= segment.end;
    const distance = segment.start - s;
    const imminent = distance >= 0 && distance <= state.piece.S * 0.5 + 20;
    if (!active && !imminent) continue;
    const score = active ? -1 : distance;
    if (!best || score < best.score) best = { segment, active, distance, score };
  }
  return best;
}

export function drawTongs(ctx, state, time) {
  const info = nearestJaw(state);
  if (!info) return;
  const s = state.glass.s;
  const active = jawAt(state.piece, s) || info.active;
  const lead = Math.max(0, Math.min(1, active ? 1 : 1 - info.distance / (state.piece.S * 0.5 + 20)));
  const squeeze = active && state.simLevel;
  const y = CFG.HEAD_Y;
  const targetR = target(state.piece, Math.min(s, state.piece.len));
  const wall = Math.max(state.glass.r, targetR);
  const pinch = squeeze ? 8 : 0;
  const tipOffset = wall + 18 - pinch;
  const openOffset = 320 - lead * (320 - tipOffset);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const tipX = 360 + side * openOffset;
    const rootX = 360 + side * 520;
    const upperY = y - 54;
    const lowerY = y + 54;

    ctx.strokeStyle = '#282C30';
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(rootX, upperY - 26);
    ctx.lineTo(tipX + side * 14, upperY);
    ctx.lineTo(tipX, y - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rootX, lowerY + 26);
    ctx.lineTo(tipX + side * 14, lowerY);
    ctx.lineTo(tipX, y + 8);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.steel;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(rootX, upperY - 26);
    ctx.lineTo(tipX + side * 14, upperY);
    ctx.lineTo(tipX, y - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rootX, lowerY + 26);
    ctx.lineTo(tipX + side * 14, lowerY);
    ctx.lineTo(tipX, y + 8);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.steelHi;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rootX - side * 8, upperY - 31);
    ctx.lineTo(tipX + side * 9, upperY - 5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rootX - side * 8, lowerY + 21);
    ctx.lineTo(tipX + side * 9, lowerY - 5);
    ctx.stroke();

    ctx.fillStyle = squeeze ? PALETTE.steelHi : PALETTE.steel;
    ctx.beginPath();
    ctx.moveTo(tipX, y - 24);
    ctx.lineTo(tipX + side * 22, y - 13);
    ctx.lineTo(tipX + side * 22, y + 13);
    ctx.lineTo(tipX, y + 24);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1E2225';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  if (active) {
    ctx.strokeStyle = rgba(PALETTE.molten, squeeze ? 0.8 : 0.34);
    ctx.lineWidth = squeeze ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(360 - targetR, y);
    ctx.lineTo(360 + targetR, y);
    ctx.stroke();
  }
  ctx.restore();
}
