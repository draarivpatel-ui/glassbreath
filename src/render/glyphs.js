const G = {
  '0': [[[1,0],[3,0],[4,1],[4,5],[3,6],[1,6],[0,5],[0,1],[1,0]]],
  '1': [[[1,1],[2,0],[2,6]],[[1,6],[3,6]]],
  '2': [[[0,1],[1,0],[3,0],[4,1],[4,2],[0,6],[4,6]]],
  '3': [[[0,0],[4,0],[2,2.5],[3,2.5],[4,3.5],[4,5],[3,6],[1,6],[0,5]]],
  '4': [[[3,6],[3,0],[0,4],[4,4]]],
  '5': [[[4,0],[0,0],[0,2.5],[3,2.5],[4,3.5],[4,5],[3,6],[0,6]]],
  '6': [[[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5],[4,3.5],[3,2.5],[0,2.5]]],
  '7': [[[0,0],[4,0],[1.5,6]]],
  '8': [[[1,0],[3,0],[4,1],[4,2],[3,3],[1,3],[0,2],[0,1],[1,0]],[[1,3],[3,3],[4,4],[4,5],[3,6],[1,6],[0,5],[0,4],[1,3]]],
  '9': [[[4,3.5],[1,3.5],[0,2.5],[0,1],[1,0],[3,0],[4,1],[4,5],[3,6],[1,6]]],
  x: [[[0.5,2.5],[3.5,6]],[[3.5,2.5],[0.5,6]]],
  X: [[[0,0],[4,6]],[[4,0],[0,6]]],
  G: [[[4,1],[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5],[4,3.5],[2,3.5]]],
  L: [[[0,0],[0,6],[4,6]]],
  A: [[[0,6],[2,0],[4,6]],[[0.8,3.8],[3.2,3.8]]],
  S: [[[4,1],[3,0],[1,0],[0,1],[0,2],[1,3],[3,3],[4,4],[4,5],[3,6],[1,6],[0,5]]],
  B: [[[0,0],[0,6],[3,6],[4,5],[4,4],[3,3],[0,3]],[[0,0],[3,0],[4,1],[4,2],[3,3]]],
  R: [[[0,6],[0,0],[3,0],[4,1],[4,2],[3,3],[0,3]],[[2,3],[4,6]]],
  E: [[[4,0],[0,0],[0,6],[4,6]],[[0,3],[3,3]]],
  T: [[[0,0],[4,0]],[[2,0],[2,6]]],
  H: [[[0,0],[0,6]],[[4,0],[4,6]],[[0,3],[4,3]]],
  C: [[[4,1],[3,0],[1,0],[0,1],[0,5],[1,6],[3,6],[4,5]]],
  D: [[[0,0],[0,6],[3,6],[4,5],[4,1],[3,0],[0,0]]],
  F: [[[4,0],[0,0],[0,6]],[[0,3],[3,3]]],
  I: [[[1,0],[3,0]],[[2,0],[2,6]],[[1,6],[3,6]]],
  J: [[[4,0],[4,5],[3,6],[1,6],[0,5]]],
  K: [[[0,0],[0,6]],[[4,0],[0,3]],[[1.2,2.4],[4,6]]],
  M: [[[0,6],[0,0],[2,3],[4,0],[4,6]]],
  N: [[[0,6],[0,0],[4,6],[4,0]]],
  O: [[[1,0],[3,0],[4,1],[4,5],[3,6],[1,6],[0,5],[0,1],[1,0]]],
  P: [[[0,6],[0,0],[3,0],[4,1],[4,2.5],[3,3.5],[0,3.5]]],
  Q: [[[1,0],[3,0],[4,1],[4,5],[3,6],[1,6],[0,5],[0,1],[1,0]],[[2.4,4.4],[4,6]]],
  U: [[[0,0],[0,5],[1,6],[3,6],[4,5],[4,0]]],
  V: [[[0,0],[2,6],[4,0]]],
  W: [[[0,0],[0.7,6],[2,3],[3.3,6],[4,0]]],
  Y: [[[0,0],[2,3],[4,0]],[[2,3],[2,6]]],
  Z: [[[0,0],[4,0],[0,6],[4,6]]],
  '-': [[[0.6,3],[3.4,3]]],
  '+': [[[0.6,3],[3.4,3]],[[2,1.6],[2,4.4]]],
  '.': [[[1.7,5.6],[2.1,5.6]]],
  '/': [[[0,6],[4,0]]],
  ' ': [],
};
export const GLYPHS = Object.freeze(G);
export const GLYPH_ADVANCE = 5.6;

function strokeLines(ctx, lines, unit, width, style, ox = 0, oy = 0) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const line of lines) {
    if (!line.length) continue;
    ctx.beginPath();
    line.forEach((point, index) => {
      const x = ox + point[0] * unit;
      const y = oy + point[1] * unit;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

export function drawGlyph(ctx, char, x, y, unit, color, alpha = 1, glow = null) {
  const lines = GLYPHS[char] ?? GLYPHS[char?.toUpperCase?.()] ?? [];
  if (!lines.length) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    strokeLines(ctx, lines, unit, unit * 2.2, glow, x, y);
    ctx.globalCompositeOperation = 'source-over';
  }
  strokeLines(ctx, lines, unit, unit * 0.9, 'rgba(0,0,0,0.5)', x, y);
  strokeLines(ctx, lines, unit, unit * 0.6, color, x, y);
  strokeLines(ctx, lines, unit, unit * 0.18, 'rgba(255,255,255,0.6)', x - unit * 0.12, y - unit * 0.12);
  ctx.restore();
}

export function measureStrokeText(text, unit) {
  if (!text.length) return 0;
  return text.length * GLYPH_ADVANCE * unit - (GLYPH_ADVANCE - 4) * unit;
}

export function drawStrokeText(ctx, text, x, y, unit, color, alpha = 1, align = 'left', glow = null) {
  let startX = x;
  const width = measureStrokeText(text, unit);
  if (align === 'center') startX -= width / 2;
  if (align === 'right') startX -= width;
  for (let i = 0; i < text.length; i += 1) {
    drawGlyph(ctx, text[i], startX + i * GLYPH_ADVANCE * unit, y, unit, color, alpha, glow);
  }
  return width;
}

export function drawSpeaker(ctx, x, y, size, color, muted = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * 0.09;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, -size * 0.12);
  ctx.lineTo(-size * 0.20, -size * 0.12);
  ctx.lineTo(size * 0.04, -size * 0.34);
  ctx.lineTo(size * 0.04, size * 0.34);
  ctx.lineTo(-size * 0.20, size * 0.12);
  ctx.lineTo(-size * 0.42, size * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = 'round';
  if (muted) {
    ctx.beginPath();
    ctx.moveTo(size * 0.16, -size * 0.26);
    ctx.lineTo(size * 0.50, size * 0.26);
    ctx.moveTo(size * 0.50, -size * 0.26);
    ctx.lineTo(size * 0.16, size * 0.26);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(size * 0.10, 0, size * 0.30, -0.8, 0.8);
    ctx.arc(size * 0.10, 0, size * 0.48, -0.7, 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHeartVessel(ctx, x, y, size, color, lost = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.11;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!lost) {
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, -size * 0.48);
    ctx.bezierCurveTo(-size * 0.48, -size * 0.20, -size * 0.36, size * 0.34, 0, size * 0.42);
    ctx.bezierCurveTo(size * 0.36, size * 0.34, size * 0.48, -size * 0.20, size * 0.12, -size * 0.48);
    ctx.stroke();
  } else {
    ctx.beginPath();
    for (const [sx, sy, a] of [[-0.22, 0.05, -0.5], [0.05, -0.16, 0.3], [0.24, 0.16, 0.8]]) {
      ctx.moveTo(Math.cos(a) * size * 0.05 + sx * size, Math.sin(a) * size * 0.05 + sy * size);
      ctx.lineTo(Math.cos(a) * size * 0.28 + sx * size, Math.sin(a) * size * 0.28 + sy * size);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBreathIcon(ctx, x, y, size, color, phase = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.10, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 2; i += 1) {
    const t = (phase + i * 0.5) % 1;
    ctx.globalAlpha = Math.max(0, 1 - t) * 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, size * (0.20 + t * 0.36), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawReplayIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.38, -0.25, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.28, -size * 0.34);
  ctx.lineTo(size * 0.47, -size * 0.35);
  ctx.lineTo(size * 0.39, -size * 0.16);
  ctx.stroke();
  ctx.restore();
}

export function drawFlameIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.09;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.48);
  ctx.bezierCurveTo(size * 0.28, -size * 0.18, size * 0.38, size * 0.02, size * 0.18, size * 0.30);
  ctx.bezierCurveTo(size * 0.05, size * 0.48, -size * 0.20, size * 0.42, -size * 0.28, size * 0.18);
  ctx.bezierCurveTo(-size * 0.34, -size * 0.02, -size * 0.12, -size * 0.18, 0, -size * 0.48);
  ctx.stroke();
  ctx.restore();
}

export function drawPauseIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-size * 0.18, -size * 0.42);
  ctx.lineTo(-size * 0.18, size * 0.42);
  ctx.moveTo(size * 0.18, -size * 0.42);
  ctx.lineTo(size * 0.18, size * 0.42);
  ctx.stroke();
  ctx.restore();
}
