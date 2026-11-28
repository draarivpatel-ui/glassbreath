import { CFG } from '../config.js';
import { PALETTE, actColor, mixHex, rgba } from './palette.js';
import { profileY } from './mould.js';

function vesselSamples(state) {
  const samples = [{ s: 0, r: CFG.R0 }];
  for (const ring of state.rings) samples.push({ s: ring.s, r: ring.r });
  if (!samples.length || samples[samples.length - 1].s < state.glass.s) {
    samples.push({ s: state.glass.s, r: state.glass.r });
  }
  return samples.filter((sample, index) => index === 0 || sample.s >= samples[index - 1].s);
}

function traceSmoothSide(ctx, points, side) {
  if (!points.length) return;
  ctx.moveTo(360 + side * points[0].r, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const point = points[i];
    const x = 360 + side * point.r;
    const px = 360 + side * prev.r;
    const mx = (px + x) / 2;
    const my = (prev.y + point.y) / 2;
    ctx.quadraticCurveTo(px, prev.y, mx, my);
    if (i === points.length - 1) ctx.quadraticCurveTo(x, point.y, x, point.y);
  }
}

export function drawGlassVessel(ctx, state, time, reduced = false) {
  if (!['TITLE', 'FORM'].includes(state.mode)) return;
  const currentS = state.glass.s;
  const samples = vesselSamples(state)
    .map((sample) => ({ ...sample, y: profileY(sample.s, currentS) }))
    .filter((sample) => sample.y > -90 && sample.y < CFG.HEAD_Y + 95);
  if (samples.length < 2) return;

  const base = actColor(state.piece.act);
  const heatDim = state.piece.heat ? 0.62 + 0.38 * state.glass.heat : 1;
  const color = mixHex(base, PALETTE.moltenWarm, state.piece.act === 1 ? 0.16 : 0.08);
  const maxR = Math.max(...samples.map((sample) => sample.r), 50);

  ctx.save();
  ctx.beginPath();
  traceSmoothSide(ctx, samples, -1);
  const bottom = samples[samples.length - 1];
  const top = samples[0];
  ctx.lineTo(360 + bottom.r, bottom.y);
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const sample = samples[i];
    ctx.lineTo(360 + sample.r, sample.y);
  }
  ctx.closePath();

  const fill = ctx.createLinearGradient(360 - maxR, 0, 360 + maxR, 0);
  fill.addColorStop(0, rgba(color, 0.34 * heatDim));
  fill.addColorStop(0.22, rgba(color, 0.68 * heatDim));
  fill.addColorStop(0.34, rgba(PALETTE.molten, 0.50 * heatDim));
  fill.addColorStop(0.50, rgba(color, 0.42 * heatDim));
  fill.addColorStop(0.66, rgba(PALETTE.molten, 0.42 * heatDim));
  fill.addColorStop(0.84, rgba(color, 0.64 * heatDim));
  fill.addColorStop(1, rgba(color, 0.30 * heatDim));
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(360 - maxR * 0.38, -80, Math.max(5, maxR * 0.055), CFG.HEAD_Y + 170);
  ctx.fillRect(360 + maxR * 0.18, -80, Math.max(4, maxR * 0.04), CFG.HEAD_Y + 170);
  ctx.globalAlpha = 1;
  ctx.restore();

  const strainOn = state.glass.strain > 0 && state.piece.act > 1;
  const flicker = reduced ? 1 : (Math.sin(time * 42) > -0.2 ? 1 : 0.25);
  ctx.strokeStyle = strainOn ? rgba(PALETTE.strain, 0.85 * flicker) : rgba(PALETTE.molten, 0.66);
  ctx.lineWidth = strainOn ? 3 : 2;
  ctx.stroke();

  ctx.strokeStyle = rgba('#FFFFFF', 0.22);
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let open = false;
    for (const sample of samples) {
      const x = 360 + side * sample.r * 0.86;
      if (!open) ctx.moveTo(x, sample.y);
      else ctx.lineTo(x, sample.y);
      open = true;
    }
    ctx.stroke();
  }

  if (strainOn) {
    const amount = Math.min(1, state.glass.strain / CFG.STRAIN_MAX);
    ctx.strokeStyle = rgba(PALETTE.strain, 0.72);
    ctx.lineWidth = 1.4;
    const cracks = Math.floor(3 + amount * 7);
    for (let i = 0; i < cracks; i += 1) {
      const sample = samples[(i * 3 + 1) % samples.length];
      const side = i % 2 ? 1 : -1;
      const x = 360 + side * sample.r * (0.55 + (i % 3) * 0.12);
      ctx.beginPath();
      ctx.moveTo(x, sample.y - 8);
      ctx.lineTo(x + side * (5 + i), sample.y + 4 + amount * 8);
      ctx.lineTo(x - side * 3, sample.y + 12 + amount * 11);
      ctx.stroke();
    }
  }

  const gatherY = profileY(state.glass.s, currentS);
  const glow = ctx.createRadialGradient(360, gatherY, 4, 360, gatherY, Math.max(24, state.glass.r * 1.25));
  glow.addColorStop(0, rgba(PALETTE.molten, 0.55 * heatDim));
  glow.addColorStop(0.55, rgba(PALETTE.moltenWarm, 0.18 * heatDim));
  glow.addColorStop(1, 'rgba(255,194,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(360, gatherY, Math.max(24, state.glass.r * 1.25), 0, Math.PI * 2);
  ctx.fill();

  if (state.piece.act === 3) {
    ctx.strokeStyle = rgba('#CFE8F2', 0.16 + 0.18 * (1 - state.glass.heat));
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(360, gatherY, state.glass.r + 9 + i * 8 + Math.sin(time * 3 + i) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawBlowpipe(ctx) {
  ctx.save();
  const pipe = ctx.createLinearGradient(352, 0, 368, 0);
  pipe.addColorStop(0, '#34383C');
  pipe.addColorStop(0.45, PALETTE.steelHi);
  pipe.addColorStop(1, '#45494D');
  ctx.fillStyle = pipe;
  ctx.fillRect(352, 0, 16, CFG.HEAD_Y + 8);
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.fillRect(364, 0, 4, CFG.HEAD_Y + 8);
  ctx.restore();
}
