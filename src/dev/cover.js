import { PALETTE, rgba } from '../render/palette.js';
import { createStudioCache } from '../render/studio.js';
import { drawBlowpipe, drawMoltenProfile } from '../render/glass.js';
import { drawStrokeText } from '../render/glyphs.js';

export function showCoverOverlay() {
  const old = document.getElementById('cover-overlay');
  old?.remove();
  const canvas = document.createElement('canvas');
  canvas.id = 'cover-overlay';
  canvas.width = 630;
  canvas.height = 500;
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:22;background:#120B09;';
  const ctx = canvas.getContext('2d');

  const cache = createStudioCache();
  if (cache) ctx.drawImage(cache, 0, 0, 630, 1120);
  else {
    ctx.fillStyle = PALETTE.studio;
    ctx.fillRect(0, 0, 630, 500);
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(315, 520, 12, 315, 520, 330);
  glow.addColorStop(0, rgba(PALETTE.molten, 0.95));
  glow.addColorStop(0.22, rgba(PALETTE.furnaceCore, 0.58));
  glow.addColorStop(0.58, rgba(PALETTE.furnaceEdge, 0.25));
  glow.addColorStop(1, 'rgba(255,106,26,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 210, 630, 290);
  ctx.globalCompositeOperation = 'source-over';

  ctx.fillStyle = '#090403';
  ctx.beginPath();
  ctx.ellipse(315, 526, 226, 104, 0, 0, Math.PI * 2);
  ctx.fill();
  const mouth = ctx.createRadialGradient(315, 518, 8, 315, 518, 174);
  mouth.addColorStop(0, PALETTE.molten);
  mouth.addColorStop(0.30, PALETTE.furnaceCore);
  mouth.addColorStop(0.76, PALETTE.furnaceEdge);
  mouth.addColorStop(1, '#2A0802');
  ctx.fillStyle = mouth;
  ctx.beginPath();
  ctx.ellipse(315, 520, 172, 72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3A2118';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.ellipse(315, 522, 188, 84, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawBlowpipe(ctx, { cx: 315, headY: 330 });
  drawMoltenProfile(ctx, [
    { y: 210, r: 18 },
    { y: 245, r: 70 },
    { y: 300, r: 40 },
    { y: 360, r: 95 },
    { y: 400, r: 60 },
  ], {
    cx: 315,
    headY: 400,
    fadeTopY: -200,
    base: PALETTE.act2,
    heatK: 1,
    rNow: 60,
    capH: 30,
    radianceScale: 1.6,
    time: 0,
  });

  const glowText = rgba(PALETTE.moltenWarm, 0.16);
  drawStrokeText(ctx, 'GLASS', 315, 34, 9, PALETTE.molten, 1, 'center', glowText);
  drawStrokeText(ctx, 'BREATH', 315, 98, 9, PALETTE.moltenWarm, 1, 'center', glowText);

  document.body.appendChild(canvas);
  return true;
}
