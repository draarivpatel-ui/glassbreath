import { CFG } from '../config.js';
import { PALETTE } from './palette.js';
import { createStudioCache, drawStudio } from './studio.js';
import { drawMould } from './mould.js';
import { drawBlowpipe, drawGlassVessel } from './glass.js';
import { drawTongs } from './tongs.js';
import { drawHud } from './hud.js';
import { drawResultsCard, drawTitleCard } from './cards.js';
import { createFx, fxEvents } from './fx.js';
import { drawPauseIcon } from './glyphs.js';

function makeVignette() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = CFG.W;
  canvas.height = CFG.H;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(360, 600, 250, 360, 640, 820);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.30)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  return canvas;
}

export function createRenderer({ canvas, scaler, reduced = false } = {}) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const studioCache = createStudioCache();
  const vignette = makeVignette();
  const fx = createFx();
  let timeSeconds = 0;
  let frames = 0;

  return {
    fx,
    get frames() { return frames; },
    handleEvents(events, state) {
      fxEvents(fx, events, state, reduced);
    },
    render(state, alpha = 0, frameTime = CFG.STEP, extras = {}) {
      frames += 1;
      const dt = Math.max(0.001, Math.min(0.1, frameTime || CFG.STEP));
      timeSeconds += dt;
      fx.update(dt, extras.paused === true);

      scaler.applyTransform(ctx);
      ctx.clearRect(0, 0, CFG.W, CFG.H);
      ctx.save();
      if (fx.shake > 0 && !reduced) {
        const amount = Math.min(4, fx.shake);
        ctx.translate(Math.sin(timeSeconds * 91) * amount, Math.cos(timeSeconds * 83) * amount);
      }

      drawStudio(ctx, studioCache, state, timeSeconds, reduced);
      if (state.mode !== 'RESULTS') drawMould(ctx, state, timeSeconds);
      drawBlowpipe(ctx);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 112, CFG.W, CFG.H - 112);
      ctx.clip();
      drawGlassVessel(ctx, state, timeSeconds, reduced);
      ctx.restore();
      if (state.mode !== 'RESULTS') drawTongs(ctx, state, timeSeconds);
      fx.draw(ctx);
      ctx.restore();

      if (vignette) ctx.drawImage(vignette, 0, 0);
      if (state.mode === 'RESULTS') {
        ctx.fillStyle = 'rgba(5,2,2,0.55)';
        ctx.fillRect(0, 0, CFG.W, CFG.H);
      }
      drawHud(ctx, state, extras.muted === true, timeSeconds);
      drawTitleCard(ctx, state, timeSeconds);
      drawResultsCard(ctx, state, timeSeconds);

      if (extras.paused) {
        ctx.save();
        ctx.fillStyle = 'rgba(5,2,2,0.58)';
        ctx.fillRect(0, 0, CFG.W, CFG.H);
        drawPauseIcon(ctx, 360, 640, 110, PALETTE.ink);
        ctx.restore();
      }
      return { frames, timeSeconds };
    },
  };
}
