function validBest(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 && n <= 9999999 ? n : 0;
}

export function readBest(key = 'glassbreath.best') {
  try {
    return validBest(globalThis.localStorage?.getItem(key));
  } catch (_) {
    return 0;
  }
}

export function writeBest(value, key = 'glassbreath.best') {
  try {
    globalThis.localStorage?.setItem(key, String(validBest(value)));
    return true;
  } catch (_) {
    return false;
  }
}
