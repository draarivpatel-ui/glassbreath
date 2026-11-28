import { CFG } from '../config.js';

export function actFor(p) {
  return p < 3 ? 1 : p < 6 ? 2 : p < 9 ? 3 : p < 12 ? 4 : 5;
}

export function speedFor(p) {
  return Math.min(150 + 12 * p, 420);
}

export function toleranceFor(p) {
  if (p === 0) return 96;
  if (p === 1) return 84;
  if (p >= 3 && p <= 5) return 72;
  return Math.max(30, 72 - 3 * p);
}

export function lookaheadSecondsFor(p) {
  return CFG.LOOK_PX / speedFor(p);
}

export function makePiece(p, random) {
  const act = actFor(p);
  const S = speedFor(p);
  const upCapValues = [0.45, 0.55, 0.60, 0.65, 0.75];
  const dnCapValues = [0.40, 0.45, 0.50, 0.55, 0.60];
  const upCap = Math.min(upCapValues[act - 1], 0.8 * (CFG.A * 0.8 / CFG.DAMP) / S);
  const dnCap = Math.min(dnCapValues[act - 1], 0.8 * (CFG.B / CFG.DAMP) / S);
  const pinchCap = 0.7 * (CFG.PINCH / CFG.JAW_DAMP) / S;
  const knots = [{ s: 0, r: CFG.R0, jaw: false }];
  let s = 0;
  let r = CFG.R0;
  const nB = act === 1 ? 1 + (p % 2) : 2 + Math.floor(random() * 2) + (act === 5 ? 1 : 0);

  function push(nr, jaw = false) {
    const d = nr - r;
    const cap = d >= 0 ? upCap : (jaw ? pinchCap : dnCap);
    const ds = Math.max(40, (Math.PI / 2) * Math.abs(d) / cap) + (jaw ? 0 : random() * 40);
    s += ds;
    r = nr;
    knots.push({ s, r, jaw });
  }

  push(70 + random() * 30);
  for (let i = 0; i < nB; i += 1) {
    push(act === 1 ? 120 + random() * 60 : 130 + random() * 100);
    s += 30 + random() * 60;
    knots.push({ s, r, jaw: false });
    const jaw = act >= 4 && (act === 4 || random() < 0.5);
    push(act === 1 ? 60 + random() * 20 : 34 + random() * 26, jaw);
    s += 24 + random() * 30;
    knots.push({ s, r, jaw: false });
  }
  push(r + 30 + random() * 30);

  const beads = [];
  if (act >= 2) {
    const nb = act === 2 ? 3 : 2;
    let tries = 0;
    while (beads.length < nb && tries++ < 40) {
      const bs = 80 + random() * (s - 160);
      const tooClose = beads.some((bead) => Math.abs(bead.s - bs) < 120);
      const nearJaw = knots.some((knot, index) => {
        if (!knot.jaw || index === 0) return false;
        const prev = knots[index - 1];
        return bs >= prev.s - 8 - 40 && bs <= knot.s + 8 + 40;
      });
      if (!tooClose && !nearJaw) beads.push({ s: bs });
    }
    beads.sort((a, b) => a.s - b.s);
  }

  return {
    knots,
    beads,
    len: s,
    heat: act >= 3,
    act,
    S,
    tol: toleranceFor(p),
  };
}

export function target(piece, s) {
  const knots = piece.knots;
  if (s <= knots[0].s) return knots[0].r;
  for (let i = 1; i < knots.length; i += 1) {
    const b = knots[i];
    if (s <= b.s) {
      const a = knots[i - 1];
      const span = Math.max(1e-9, b.s - a.s);
      const t = Math.max(0, Math.min(1, (s - a.s) / span));
      return a.r + (b.r - a.r) * (1 - Math.cos(Math.PI * t)) / 2;
    }
  }
  return knots[knots.length - 1].r;
}

export function jawSegments(piece) {
  const segments = [];
  for (let i = 1; i < piece.knots.length; i += 1) {
    const knot = piece.knots[i];
    if (!knot.jaw) continue;
    const prev = piece.knots[i - 1];
    segments.push({ start: prev.s - 8, end: knot.s + 8, knotS: knot.s, prevS: prev.s });
  }
  return segments;
}

export function jawAt(piece, s) {
  for (let i = 1; i < piece.knots.length; i += 1) {
    const knot = piece.knots[i];
    if (!knot.jaw) continue;
    const prev = piece.knots[i - 1];
    if (s >= prev.s - 8 && s <= knot.s + 8) return true;
  }
  return false;
}

export function maxSegmentSlope(piece) {
  let maxSlope = 0;
  for (let i = 1; i < piece.knots.length; i += 1) {
    const a = piece.knots[i - 1];
    const b = piece.knots[i];
    const slope = (Math.PI / 2) * Math.abs(b.r - a.r) / Math.max(1e-9, b.s - a.s);
    maxSlope = Math.max(maxSlope, slope);
  }
  return maxSlope;
}

export function clonePiece(piece) {
  return {
    ...piece,
    knots: piece.knots.map((knot) => ({ ...knot })),
    beads: piece.beads.map((bead) => ({ ...bead })),
  };
}
