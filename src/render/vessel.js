import { actColor, rgba, PALETTE } from './palette.js';

export function resampleVesselRings(vessel, count = 48) {
  const rings = vessel.rings ?? [];
  if (!rings.length) return [];
  const out = [];
  const len = Math.max(1, vessel.len ?? rings[rings.length - 1].s);
  for (let i = 0; i < count; i += 1) {
    const s = (i / (count - 1)) * len;
    let a = rings[0];
    let b = rings[rings.length - 1];
    for (let j = 1; j < rings.length; j += 1) {
      if (rings[j].s >= s) {
        a = rings[j - 1];
        b = rings[j];
        break;
      }
    }
    const span = Math.max(1e-9, b.s - a.s);
    const t = Math.max(0, Math.min(1, (s - a.s) / span));
    out.push({ s, r: Math.max(2, a.r + (b.r - a.r) * t) });
  }
  return out;
}

export function drawVesselMini(ctx, vessel, x, y, w, h, options = {}) {
  const color = actColor(vessel.act ?? 1);
  ctx.save();
  ctx.translate(x, y);
  if (vessel.broken) {
    ctx.strokeStyle = rgba(color, 0.72);
    ctx.lineWidth = Math.max(1, w * 0.08);
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i += 1) {
      const sx = -w * 0.35 + i * w * 0.17;
      const sy = (i % 2) * h * 0.16 - h * 0.08;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + w * 0.13, sy + h * 0.20);
      ctx.lineTo(sx + w * 0.03, sy + h * 0.34);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const samples = resampleVesselRings(vessel, options.samples ?? 48);
  if (!samples.length) {
    ctx.restore();
    return;
  }
  const maxR = Math.max(...samples.map((sample) => sample.r), 1);
  const sx = w / (maxR * 2.15);
  const sy = h / Math.max(1, vessel.len ?? samples[samples.length - 1].s);
  const scale = Math.min(sx, sy);
  const height = (vessel.len ?? samples[samples.length - 1].s) * scale;
  const top = -height / 2;

  ctx.beginPath();
  samples.forEach((sample, index) => {
    const px = -sample.r * scale;
    const py = top + sample.s * scale;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const sample = samples[i];
    ctx.lineTo(sample.r * scale, top + sample.s * scale);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(color, options.alpha ?? 0.72);
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.molten, 0.55);
  ctx.lineWidth = Math.max(1, scale * 2);
  ctx.stroke();
  if (vessel.masterwork) {
    ctx.strokeStyle = PALETTE.bead;
    ctx.lineWidth = Math.max(1.5, w * 0.05);
    const lip = samples[samples.length - 1];
    ctx.beginPath();
    ctx.ellipse(0, top + lip.s * scale, Math.max(3, lip.r * scale), Math.max(2, lip.r * scale * 0.16), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const bead of vessel.beads ?? []) {
    const sample = samples[Math.min(samples.length - 1, Math.max(0, Math.round((bead.s / Math.max(1, vessel.len)) * (samples.length - 1))))];
    ctx.fillStyle = PALETTE.bead;
    ctx.beginPath();
    ctx.arc(sample.r * scale, top + sample.s * scale, Math.max(1.5, w * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
