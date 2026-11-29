export const PALETTE = Object.freeze({
  studio: '#120B09',
  brick: '#1E1411',
  furnaceCore: '#FFB347',
  furnaceEdge: '#FF6A1A',
  molten: '#FFF2C4',
  moltenWarm: '#FFC25A',
  act1: '#CFE8F2',
  act2: '#E8A23A',
  act3: '#2F5DD8',
  act4: '#1FA37A',
  act5: '#C2183F',
  mould: '#8FB8D8',
  tolBand: '#FF6A1A',
  strain: '#FF3B2F',
  steel: '#6E7378',
  steelHi: '#C9CED3',
  bead: '#FFE08A',
  ink: '#F4E9DC',
  card: '#1A110E',
  cardEdge: '#3A2A22',
  wood: '#4A2818',
});

export function actColor(act) {
  return PALETTE[`act${Math.max(1, Math.min(5, act))}`] ?? PALETTE.act1;
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function mixRgba(a, b, t, alpha) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const u = Math.max(0, Math.min(1, t));
  const r = Math.round(ca.r + (cb.r - ca.r) * u);
  const g = Math.round(ca.g + (cb.g - ca.g) * u);
  const bl = Math.round(ca.b + (cb.b - ca.b) * u);
  return `rgba(${r},${g},${bl},${alpha})`;
}

export function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const u = Math.max(0, Math.min(1, t));
  const r = Math.round(ca.r + (cb.r - ca.r) * u);
  const g = Math.round(ca.g + (cb.g - ca.g) * u);
  const bl = Math.round(ca.b + (cb.b - ca.b) * u);
  return `rgb(${r},${g},${bl})`;
}
