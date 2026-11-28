import { CFG } from '../config.js';

export function ringBand(distance, tolerance) {
  if (distance <= CFG.TOL_P) return 'perfect';
  if (distance <= CFG.TOL_G) return 'good';
  if (distance <= tolerance) return 'rough';
  return 'miss';
}

export function ringValue(band) {
  return band === 'perfect' ? 1 : band === 'good' ? 0.6 : band === 'rough' ? 0.25 : 0;
}

export function pieceQuality(rings) {
  if (!rings.length) return 0;
  return rings.reduce((sum, ring) => sum + ring.value, 0) / rings.length;
}

export function perfectShare(rings) {
  if (!rings.length) return 0;
  return rings.filter((ring) => ring.band === 'perfect').length / rings.length;
}

export function pieceScore(rings, beadPoints) {
  return Math.round(70 + 30 * pieceQuality(rings)) + beadPoints;
}
