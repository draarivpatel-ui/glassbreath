import { CFG } from '../config.js';
import { PALETTE, actColor, mixRgba, rgba } from './palette.js';

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function vesselSamples(state) {
  const samples = [{ s: 0, r: CFG.R0 }];
  for (const ring of state.rings) samples.push({ s: ring.s, r: ring.r });
  if (!samples.length || samples[samples.length - 1].s < state.glass.s) {
    samples.push({ s: state.glass.s, r: state.glass.r });
  }
  let lastS = -Infinity;
  return samples.filter((sample) => {
    if (!Number.isFinite(sample.s) || sample.s <= lastS) return false;
    lastS = sample.s;
    return true;
  });
}

function traceSmoothSide(ctx, pts, k, cx) {
  ctx.moveTo(cx + k * pts[0].r, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    ctx.quadraticCurveTo(cx + k * a.r, a.y, cx + k * (a.r + b.r) / 2, (a.y + b.y) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(cx + k * last.r, last.y);
}

function traceProfile(ctx, pts, capH, cx) {
  ctx.moveTo(cx - pts[0].r, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    ctx.quadraticCurveTo(cx - a.r, a.y, cx - (a.r + b.r) / 2, (a.y + b.y) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(cx - last.r, last.y);
  ctx.ellipse(cx, last.y, last.r, capH, 0, Math.PI, 0, true);
  const reversed = [...pts].reverse();
  for (let i = 1; i < reversed.length; i += 1) {
    const a = reversed[i - 1];
    const b = reversed[i];
    ctx.quadraticCurveTo(cx + a.r, a.y, cx + (a.r + b.r) / 2, (a.y + b.y) / 2);
  }
  ctx.lineTo(cx + pts[0].r, pts[0].y);
  ctx.closePath();
}

function strokeOffset(ctx, pts, k, cx) {
  ctx.beginPath();
  traceSmoothSide(ctx, pts, k, cx);
  ctx.stroke();
}

function heatKFor(state) {
  if (!state.piece.heat) return 1;
  return clamp01((state.glass.heat - CFG.HEAT_MIN) / (1 - CFG.HEAT_MIN));
}

function fillHeatGradient(ctx, base, hot, headY, fadeTopY, capH, outline = false) {
  const y0 = headY + capH;
  const span = Math.max(1, y0 - fadeTopY);
  const at = (y) => clamp01((y0 - y) / span);
  const heat = ctx.createLinearGradient(0, y0, 0, fadeTopY);
  if (outline) {
    heat.addColorStop(0, rgba('#FFF8E6', 0.55 + 0.35 * hot));
    heat.addColorStop(at(headY - 10), mixRgba('#FFD98A', base, 0.6 * (1 - hot), 0.78));
    heat.addColorStop(at(headY - 90), mixRgba('#FFA040', base, 0.7 * (1 - hot), 0.68));
    heat.addColorStop(at(headY - 220), mixRgba(base, '#FF7A2A', 0.35 * hot, 0.58));
    heat.addColorStop(at(headY - 380), rgba(base, 0.44));
    heat.addColorStop(at(fadeTopY + 112), rgba(base, 0.34));
    heat.addColorStop(1, rgba(base, 0));
  } else {
    heat.addColorStop(0, rgba('#FFF8E6', 0.35 + 0.61 * hot));
    heat.addColorStop(at(headY - 10), mixRgba('#FFD98A', base, 0.6 * (1 - hot), 0.92));
    heat.addColorStop(at(headY - 90), mixRgba('#FFA040', base, 0.7 * (1 - hot), 0.80));
    heat.addColorStop(at(headY - 220), mixRgba(base, '#FF7A2A', 0.35 * hot, 0.62));
    heat.addColorStop(at(headY - 380), rgba(base, 0.46));
    heat.addColorStop(at(fadeTopY + 112), rgba(base, 0.40));
    heat.addColorStop(1, rgba(base, 0));
  }
  return heat;
}

export function drawMoltenProfile(ctx, pts, options = {}) {
  if (!pts || pts.length < 2) return false;
  const cx = options.cx ?? 360;
  const headY = options.headY ?? CFG.HEAD_Y;
  const fadeTopY = options.fadeTopY ?? 120;
  const base = options.base ?? PALETTE.act1;
  const heatK = clamp01(options.heatK ?? 1);
  const time = options.time ?? 0;
  const reduced = options.reduced === true;
  const strain = options.strain ?? 0;
  const act = options.act ?? 1;
  const rNow = options.rNow ?? pts[pts.length - 1].r;
  const capH = options.capH ?? Math.max(10, rNow * 0.30);
  const maxR = Math.max(...pts.map((point) => point.r), 50);

  ctx.save();
  ctx.beginPath();
  traceProfile(ctx, pts, capH, cx);
  ctx.fillStyle = fillHeatGradient(ctx, base, heatK, headY, fadeTopY, capH, false);
  ctx.fill();

  ctx.save();
  ctx.clip();
  const vol = ctx.createLinearGradient(cx - maxR, 0, cx + maxR, 0);
  vol.addColorStop(0, 'rgba(255,236,200,0.20)');
  vol.addColorStop(0.2, 'rgba(0,0,0,0)');
  vol.addColorStop(0.5, 'rgba(12,4,2,0.16)');
  vol.addColorStop(0.8, 'rgba(0,0,0,0)');
  vol.addColorStop(1, 'rgba(255,236,200,0.20)');
  ctx.fillStyle = vol;
  ctx.fillRect(cx - maxR, fadeTopY, maxR * 2, headY + capH - fadeTopY);

  const upper = pts.filter((point) => point.y < headY - 14);
  if (upper.length > 1) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const spec = ctx.createLinearGradient(0, headY, 0, fadeTopY);
    spec.addColorStop(0, 'rgba(255,250,235,0.42)');
    spec.addColorStop(0.6, 'rgba(255,250,235,0.18)');
    spec.addColorStop(1, 'rgba(255,250,235,0)');
    ctx.strokeStyle = spec;
    ctx.lineWidth = Math.min(7, Math.max(2, maxR * 0.045));
    strokeOffset(ctx, upper, -0.58, cx);
    ctx.lineWidth = 1.5;
    strokeOffset(ctx, upper, 0.90, cx);
    ctx.globalCompositeOperation = 'source-over';

    ctx.strokeStyle = rgba('#FFFFFF', 0.14);
    ctx.lineWidth = 1.3;
    strokeOffset(ctx, upper, -0.86, cx);
    strokeOffset(ctx, upper, 0.86, cx);
  }
  ctx.restore();

  const strainOn = strain > 0 && act > 1;
  const flicker = reduced ? 1 : (Math.sin(time * 42) > -0.2 ? 1 : 0.25);
  ctx.beginPath();
  traceProfile(ctx, pts, capH, cx);
  if (strainOn) {
    ctx.strokeStyle = rgba(PALETTE.strain, 0.85 * flicker);
    ctx.lineWidth = 3;
  } else {
    ctx.strokeStyle = fillHeatGradient(ctx, base, heatK, headY, fadeTopY, capH, true);
    ctx.lineWidth = 2;
  }
  ctx.stroke();

  if (strainOn) {
    const amount = Math.min(1, strain / CFG.STRAIN_MAX);
    ctx.strokeStyle = rgba(PALETTE.strain, 0.72);
    ctx.lineWidth = 1.4;
    const cracks = Math.floor(3 + amount * 7);
    for (let i = 0; i < cracks; i += 1) {
      const point = upper[(i * 3 + 1) % Math.max(1, upper.length)] ?? pts[0];
      const side = i % 2 ? 1 : -1;
      const x = cx + side * point.r * (0.55 + (i % 3) * 0.12);
      ctx.beginPath();
      ctx.moveTo(x, point.y - 8);
      ctx.lineTo(x + side * (5 + i), point.y + 4 + amount * 8);
      ctx.lineTo(x - side * 3, point.y + 12 + amount * 11);
      ctx.stroke();
    }
  }

  const rr = Math.min(380, rNow * 1.6 + 30) * (0.6 + 0.4 * heatK) * (options.radianceScale ?? 1);
  if (rr > 1) {
    const g = ctx.createRadialGradient(cx, headY - capH * 0.2, 2, cx, headY, rr);
    g.addColorStop(0, rgba('#FFFFFF', 0.55 * heatK + 0.15));
    g.addColorStop(0.22, rgba('#FFD27A', 0.36));
    g.addColorStop(0.6, rgba('#FF6A1A', 0.12));
    g.addColorStop(1, 'rgba(255,106,26,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(cx - rr, headY - rr, rr * 2, rr * 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  if (options.collar !== false) {
    ctx.beginPath();
    ctx.ellipse(cx, pts[0].y, pts[0].r + 4, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,20,22,0.92)';
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.steelHi, 0.5);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
  return true;
}

function pointsForState(state, headY, fadeTopY) {
  const currentS = state.glass.s;
  return vesselSamples(state)
    .map((sample) => ({ s: sample.s, r: sample.r, y: headY + sample.s - currentS }))
    .filter((point) => point.y > fadeTopY - 150 && point.y < headY + 95);
}

export function drawGlassBody(ctx, state, time, reduced = false, geometry = {}) {
  const cx = geometry.cx ?? 360;
  const headY = geometry.headY ?? CFG.HEAD_Y;
  const fadeTopY = geometry.fadeTopY ?? 120;
  const pts = pointsForState(state, headY, fadeTopY);
  if (pts.length < 2) return false;
  return drawMoltenProfile(ctx, pts, {
    cx,
    headY,
    fadeTopY,
    base: actColor(state.piece.act),
    heatK: heatKFor(state),
    time,
    reduced,
    strain: state.glass.strain,
    act: state.piece.act,
    rNow: state.glass.r,
  });
}

export function drawGather(ctx, state, time, reduced = false, geometry = {}) {
  const cx = geometry.cx ?? 360;
  const headY = geometry.headY ?? CFG.HEAD_Y;
  const fadeTopY = geometry.fadeTopY ?? 120;
  const R = state.mode === 'TITLE'
    ? CFG.R0 * (1 + 0.14 * 0.5 * (1 - Math.cos(2 * Math.PI * time * 0.25)))
    : Math.max(CFG.R0, state.glass.r);
  const pts = [
    { y: headY - R * 1.15, r: 9 },
    { y: headY - R * 0.80, r: R * 0.55 },
    { y: headY - R * 0.35, r: R * 0.92 },
    { y: headY, r: R },
  ];
  return drawMoltenProfile(ctx, pts, {
    cx,
    headY,
    fadeTopY,
    base: actColor(state.piece.act),
    heatK: heatKFor(state),
    time,
    reduced,
    strain: state.glass.strain,
    act: state.piece.act,
    rNow: R,
    capH: R * 0.85,
  });
}

export function drawGlassVessel(ctx, state, time, reduced = false, geometry = {}) {
  if (!['TITLE', 'FORM'].includes(state.mode)) return;
  const drewBody = drawGlassBody(ctx, state, time, reduced, geometry);
  if (!drewBody) drawGather(ctx, state, time, reduced, geometry);

  if (state.piece.act === 3) {
    const cx = geometry.cx ?? 360;
    const headY = geometry.headY ?? CFG.HEAD_Y;
    ctx.save();
    ctx.strokeStyle = rgba('#CFE8F2', 0.16 + 0.18 * (1 - heatKFor(state)));
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx, headY, state.glass.r + 9 + i * 8 + Math.sin(time * 3 + i) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawBlowpipe(ctx, geometry = {}) {
  const cx = geometry.cx ?? 360;
  const headY = geometry.headY ?? CFG.HEAD_Y;
  ctx.save();
  const pipe = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0);
  pipe.addColorStop(0, '#34383C');
  pipe.addColorStop(0.45, PALETTE.steelHi);
  pipe.addColorStop(1, '#45494D');
  ctx.fillStyle = pipe;
  ctx.fillRect(cx - 8, 0, 16, headY + 8);
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  ctx.fillRect(cx + 4, 0, 4, headY + 8);

  const warm = ctx.createLinearGradient(0, headY - 140, 0, headY);
  warm.addColorStop(0, 'rgba(255,140,50,0)');
  warm.addColorStop(1, 'rgba(255,170,80,0.45)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = warm;
  ctx.fillRect(cx - 8, headY - 140, 16, 140);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}
