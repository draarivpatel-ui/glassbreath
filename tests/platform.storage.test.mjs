import test from 'node:test';
import assert from 'node:assert/strict';
import { readBest, writeBest } from '../src/platform/storage.js';

function withLocalStorage(store, run) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
  try {
    return run();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
}

test('stored best is a finite safe nonnegative integer within the display cap', () => {
  const values = new Map([
    ['glassbreath.best', '1234'],
  ]);
  const store = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  withLocalStorage(store, () => {
    assert.equal(readBest(), 1234);
    for (const invalid of ['1e+21', '10.5', '-1', '10000000', 'NaN', 'Infinity']) {
      values.set('glassbreath.best', invalid);
      assert.equal(readBest(), 0, invalid);
    }
    values.set('glassbreath.best', '9999999');
    assert.equal(readBest(), 9999999);
  });
});

test('writeBest sanitizes exponent and fractional input before storage', () => {
  const values = new Map();
  const store = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  withLocalStorage(store, () => {
    assert.equal(writeBest(123), true);
    assert.equal(values.get('glassbreath.best'), '123');
    assert.equal(writeBest(1e21), true);
    assert.equal(values.get('glassbreath.best'), '0');
    assert.equal(writeBest(12.5), true);
    assert.equal(values.get('glassbreath.best'), '0');
  });
});
