import { CFG } from '../config.js';
import { PALETTE, actColor, rgba } from './palette.js';
import { profileY } from './mould.js';
import { drawVesselMini } from './vessel.js';

export function createFx() {
  return {
    particles: [],
    flashes: [],
    flying: null,
    shake: 0,
    update(dt, paused = false) {
      if (paused) return;
      for (const p of this.particles) {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.gravity ?? 600) * dt;
        p.spin += p.spinV * dt;
      }
      this.particles = this.particles.filter((p) => p.age < p.life).slice(-400);
      for (const flash of this.flashes) flash.age += dt;
      this.flashes = this.flashes.filter((flash) => flash.age < flash.life);
      if (this.flying) {
        this.flying.age += dt;
        if (this.flying.age > this.flying.life) this.flying = null;
      }
      this.shake = Math.max(0, this.shake - dt * 9);
    },
    spawn(particle) {
      this.particles.push(particle);
      if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
    },
    draw(ctx) {
      ctx.save();
      for (const flash of this.flashes) {
        const t = flash.age / flash.life;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = flash.color;
        ctx.lineWidth = 2 + 3 * (1 - t);
        ctx.beginPath();
        ctx.arc(flash.x, flash.y, flash.r + t * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const p of this.particles) {
        const t = p.age / p.life;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        if (p.shard) {
          ctx.beginPath();
          ctx.moveTo(-p.size, -p.size * 0.5);
          ctx.lineTo(p.size, -p.size * 0.2);
          ctx.lineTo(p.size * 0.2, p.size);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (this.flying) {
        const f = this.flying;
        const t = Math.min(1, f.age / f.life);
        const ease = 1 - (1 - t) * (1 - t);
        const x = 360 + (f.targetX - 360) * ease;
        const y = CFG.HEAD_Y - 80 + (92 - (CFG.HEAD_Y - 80)) * ease - Math.sin(t * Math.PI) * 130;
        const scale = 1 - ease * 0.72;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        drawVesselMini(ctx, f.vessel, 0, 0, 80, 150, { samples: 32, alpha: 0.86 });
        ctx.restore();
      }
      ctx.restore();
    },
  };
}

function burst(fx, x, y, color, count, speed, shard = false, reduced = false) {
  const n = Math.max(1, Math.floor(count * (reduced ? 0.5 : 1)));
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + Math.sin(i * 17.3) * 0.4;
    const v = speed * (0.35 + ((i * 37) % 100) / 130);
    fx.spawn({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.25,
      age: 0,
      life: 0.55 + ((i * 19) % 100) / 180,
      size: shard ? 5 + (i % 5) : 2 + (i % 3),
      color,
      shard,
      spin: 0,
      spinV: -5 + (i % 11),
      gravity: shard ? 760 : 260,
    });
  }
}

export function clearRunFx(fx) {
  fx.particles.length = 0;
  fx.flashes.length = 0;
  fx.flying = null;
  fx.shake = 0;
}

export function fxEvents(fx, events, state, reduced = false) {
  for (const event of events) {
    if (event.type === 'restart') {
      clearRunFx(fx);
    } else if (event.type === 'ring' && event.band === 'perfect' && event.streak > 0 && event.streak % 4 === 0) {
      const y = profileY(event.s, state.glass.s);
      fx.flashes.push({ x: 360 - event.r, y, r: 8, age: 0, life: 0.08, color: 'rgba(255,255,255,0.9)' });
      fx.flashes.push({ x: 360 + event.r, y, r: 8, age: 0, life: 0.08, color: 'rgba(255,255,255,0.9)' });
    } else if (event.type === 'bead') {
      const y = profileY(event.s, state.glass.s);
      burst(fx, 360 - state.glass.r, y, PALETTE.bead, event.perfect ? 18 : 10, 130, false, reduced);
      burst(fx, 360 + state.glass.r, y, PALETTE.bead, event.perfect ? 18 : 10, 130, false, reduced);
      fx.flashes.push({ x: 360 - state.glass.r, y, r: 8, age: 0, life: 0.20, color: PALETTE.bead });
      fx.flashes.push({ x: 360 + state.glass.r, y, r: 8, age: 0, life: 0.20, color: PALETTE.bead });
    } else if (event.type === 'break') {
      const color = actColor(state.piece.act);
      if (event.kind === 'shatter') {
        burst(fx, 360, CFG.HEAD_Y - 40, color, 24, 330, true, reduced);
        burst(fx, 360, CFG.HEAD_Y - 30, PALETTE.furnaceCore, 40, 260, false, reduced);
        fx.shake = reduced ? 0 : 4;
      } else {
        burst(fx, 360, CFG.HEAD_Y - 20, color, 18, 90, true, reduced);
      }
    } else if (event.type === 'crackoff') {
      const vessel = state.pieces[state.pieces.length - 1];
      if (vessel) {
        fx.flying = { vessel, age: 0, life: 0.5, targetX: 265 + Math.min(6, state.pieces.length - 1) * 48 };
      }
    } else if (event.type === 'masterwork') {
      fx.flashes.push({ x: 360, y: CFG.HEAD_Y - 80, r: 60, age: 0, life: 0.5, color: PALETTE.bead });
    } else if (event.type === 'act') {
      fx.flashes.push({ x: 360, y: 1160, r: 130, age: 0, life: 0.8, color: actColor(event.act) });
    }
  }
}
