import { CFG } from '../config.js';
import { PALETTE, rgba } from './palette.js';

export function createStudioCache() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = CFG.W;
  canvas.height = CFG.H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = PALETTE.studio;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  ctx.fillStyle = PALETTE.brick;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (let y = 0; y < CFG.H; y += 54) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CFG.W, y);
    ctx.stroke();
    const offset = (Math.floor(y / 54) % 2) * 58;
    for (let x = -offset; x < CFG.W; x += 116) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 54);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,120,40,0.025)';
  for (let i = 0; i < 80; i += 1) {
    const x = (i * 97) % CFG.W;
    const y = (i * 181) % CFG.H;
    ctx.fillRect(x, y, 2 + (i % 5), 1 + (i % 3));
  }
  return canvas;
}

function drawFurnace(ctx, time, act) {
  const pulse = 0.88 + 0.12 * Math.sin(time * Math.PI * 0.6);
  let glow = ctx.createRadialGradient(360, 1270, 30, 360, 1270, 510 * pulse);
  glow.addColorStop(0, rgba(PALETTE.furnaceCore, 0.72));
  glow.addColorStop(0.32, rgba(PALETTE.furnaceEdge, 0.30));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 760, CFG.W, 520);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const column = ctx.createLinearGradient(0, 760, 0, 1200);
  column.addColorStop(0, 'rgba(255,140,50,0)');
  column.addColorStop(1, 'rgba(255,150,60,0.16)');
  ctx.fillStyle = column;
  ctx.fillRect(210, 760, 300, 520);
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  ctx.save();
  ctx.translate(360, 1218);
  ctx.fillStyle = '#090403';
  ctx.beginPath();
  ctx.ellipse(0, 30, 260, 128, 0, Math.PI, 0);
  ctx.lineTo(260, 150);
  ctx.lineTo(-260, 150);
  ctx.closePath();
  ctx.fill();
  const mouth = ctx.createRadialGradient(0, 28, 12, 0, 28, 210);
  mouth.addColorStop(0, PALETTE.molten);
  mouth.addColorStop(0.28, PALETTE.furnaceCore);
  mouth.addColorStop(0.72, PALETTE.furnaceEdge);
  mouth.addColorStop(1, '#2A0802');
  ctx.fillStyle = mouth;
  ctx.beginPath();
  ctx.ellipse(0, 28, 196, 92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3A2118';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.ellipse(0, 30, 214, 108, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(PALETTE.furnaceCore, 0.16);
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i += 1) {
    const x = 180 + i * 45 + Math.sin(time * 1.7 + i) * 9;
    const h = 36 + 28 * Math.sin(time * 2.1 + i * 1.9) ** 2;
    ctx.beginPath();
    ctx.moveTo(x, 1268);
    ctx.quadraticCurveTo(x - 12, 1260 - h * 0.5, x + 4, 1268 - h);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

function drawAmbience(ctx, state, time, reduced) {
  const act = state.piece.act;
  const countScale = reduced ? 0.45 : 1;
  ctx.save();
  if (act === 1) {
    ctx.fillStyle = 'rgba(244,233,220,0.14)';
    const n = Math.floor(28 * countScale);
    for (let i = 0; i < n; i += 1) {
      const x = (i * 173 + Math.sin(time * 0.27 + i) * 28 + 720) % 720;
      const y = 120 + ((i * 97 + time * 8) % 620);
      ctx.fillRect(x, y, 2, 2);
    }
  }
  if (act === 1 || act === 2) {
    const density = act === 1 ? 0.5 : 1;
    ctx.fillStyle = rgba(act === 1 ? PALETTE.furnaceCore : PALETTE.act2, 0.34);
    const n = Math.floor(34 * countScale * density);
    for (let i = 0; i < n; i += 1) {
      const x = (i * 137 + Math.sin(i * 7) * 90 + 720) % 720;
      const y = 1280 - ((time * (28 + i % 17) + i * 71) % 620);
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + (i % 3) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (act === 3) {
    ctx.fillStyle = rgba('#A8CFFF', 0.25);
    const n = Math.floor(30 * countScale);
    for (let i = 0; i < n; i += 1) {
      const x = (i * 151 + Math.sin(time * 0.6 + i) * 34 + 720) % 720;
      const y = 1280 - ((time * (18 + i % 13) + i * 61) % 680);
      ctx.fillRect(x, y, 2, 5);
    }
  } else if (act === 4) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(200, 1150, 320, 112);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#5CFFC4', 0.30);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const n = Math.floor(12 * countScale);
    for (let i = 0; i < n; i += 1) {
      const x = 170 + i * 35;
      const y = 1260 - ((time * 34 + i * 47) % 160);
      ctx.beginPath();
      ctx.moveTo(x, y + 20);
      ctx.quadraticCurveTo(x + 10, y, x - 4, y - 22);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 34; i += 1) {
      const x = 52 + (i * 61) % 610;
      const y = 24 + (i * 37) % 120;
      ctx.globalAlpha = 0.25 + 0.45 * Math.sin(time * 1.3 + i) ** 2;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(30,40,70,0.72)';
    ctx.lineWidth = 8;
    ctx.strokeRect(44, 14, 632, 150);
    ctx.strokeStyle = 'rgba(120,140,190,0.20)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 18, 624, 142);
  }
  ctx.restore();
}

export function drawStudio(ctx, cache, state, time, reduced = false) {
  if (cache) ctx.drawImage(cache, 0, 0);
  else {
    ctx.fillStyle = PALETTE.studio;
    ctx.fillRect(0, 0, CFG.W, CFG.H);
  }
  drawFurnace(ctx, time, state.piece.act);
  drawAmbience(ctx, state, time, reduced);
}
