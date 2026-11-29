import { CFG } from '../config.js';
import { jawAt } from './profile.js';

export function freshGlass(heat = 1) {
  return { r: CFG.R0, v: 0, s: 0, heat, strain: 0 };
}

export function clamp(value, min, max) {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? max : safeMin;
  const lower = Math.min(safeMin, safeMax);
  const upper = Math.max(safeMin, safeMax);
  if (Number.isNaN(value)) return lower;
  if (value === Infinity) return upper;
  if (value === -Infinity || !Number.isFinite(value)) return lower;
  return Math.max(lower, Math.min(upper, value));
}

export function stepGlass(piece, glass, hold, dt = CFG.DT) {
  const jaw = jawAt(piece, glass.s);
  if (jaw) {
    if (hold) glass.v -= CFG.PINCH * dt;
    glass.v -= CFG.JAW_DAMP * glass.v * dt;
  } else {
    const h = piece.heat ? glass.heat : 1;
    glass.v += (hold ? CFG.A * h : -CFG.B) * dt;
    glass.v -= CFG.DAMP * glass.v * dt;
  }
  if (piece.heat) {
    glass.heat = clamp(glass.heat + (hold ? -CFG.HEAT_DRAIN : CFG.HEAT_FILL) * dt, CFG.HEAT_MIN, 1);
  }
  glass.r = clamp(glass.r + glass.v * dt, CFG.RMIN, CFG.RMAX);
  if (glass.r === CFG.RMIN && glass.v < 0) glass.v = 0;
  if (glass.r === CFG.RMAX && glass.v > 0) glass.v = 0;
  glass.s += piece.S * dt;
  return glass;
}
