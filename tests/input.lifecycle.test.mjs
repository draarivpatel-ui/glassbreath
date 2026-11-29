import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputManager } from '../engine/input.js';
import { createButtonLatch } from '../src/sim/button.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause, resumeOnFinalCatchupStep } from '../src/platform/controls.js';

function createTarget() {
  const listeners = new Map();
  return {
    ownerDocument: null,
    captureThrows: false,
    captureCalls: [],
    releaseCalls: [],
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) {
      listeners.get(type)?.delete(handler);
    },
    dispatch(type, event = {}) {
      const wrapped = {
        cancelable: true,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        ...event,
      };
      for (const handler of [...(listeners.get(type) ?? [])]) handler(wrapped);
      return wrapped;
    },
    setPointerCapture(pointerId) {
      this.captureCalls.push(pointerId);
      if (this.captureThrows) throw new Error('capture failed');
    },
    releasePointerCapture(pointerId) {
      this.releaseCalls.push(pointerId);
    },
  };
}

function createHarness(options = {}) {
  const keyboardTarget = createTarget();
  const pointerTarget = createTarget();
  const windowTarget = createTarget();
  pointerTarget.ownerDocument = { defaultView: windowTarget };
  const input = createInputManager({
    keyboardTarget,
    pointerTarget,
    usePointerEvents: options.usePointerEvents ?? true,
    bindings: { ArrowLeft: null, KeyA: null, ArrowRight: null, KeyD: null, ArrowDown: null, KeyS: null, KeyW: null, KeyZ: null, KeyX: null, Escape: null, KeyP: null, ArrowUp: null, KeyM: null, Space: 'primary', Enter: 'primary' },
    mapPoint: options.mapPoint ?? ((x, y) => ({ x, y })),
    pointerAction: actionForPointer,
  });
  const latch = createButtonLatch();
  const mute = { count: 0 };
  const drain = () => drainInputEdges(input, latch, () => { mute.count += 1; });
  return { keyboardTarget, pointerTarget, windowTarget, input, latch, mute, drain };
}

function keyDown(target, code = 'Space', key = ' ') {
  target.dispatch('keydown', { code, key, repeat: false });
}

function keyUp(target, code = 'Space', key = ' ') {
  target.dispatch('keyup', { code, key });
}

function pointerDown(target, pointerId, x, y, extras = {}) {
  target.dispatch('pointerdown', { type: 'pointerdown', pointerId, clientX: x, clientY: y, pointerType: 'touch', button: 0, isPrimary: true, ...extras });
}

function pointerMove(target, pointerId, x, y, extras = {}) {
  target.dispatch('pointermove', { type: 'pointermove', pointerId, clientX: x, clientY: y, pointerType: 'touch', button: -1, isPrimary: true, ...extras });
}

function mouseMove(target, x, y, extras = {}) {
  target.dispatch('pointermove', { type: 'pointermove', pointerId: 90, clientX: x, clientY: y, pointerType: 'mouse', button: -1, isPrimary: true, ...extras });
}

function pointerUp(target, pointerId, x, y, extras = {}) {
  target.dispatch('pointerup', { type: 'pointerup', pointerId, clientX: x, clientY: y, pointerType: 'touch', button: 0, isPrimary: true, ...extras });
}

function mouseDown(target, x, y, button, extras = {}) {
  target.dispatch('pointerdown', { type: 'pointerdown', pointerId: 90, clientX: x, clientY: y, pointerType: 'mouse', button, isPrimary: true, ...extras });
}

function mouseUp(target, x, y, button, extras = {}) {
  target.dispatch('pointerup', { type: 'pointerup', pointerId: 90, clientX: x, clientY: y, pointerType: 'mouse', button, isPrimary: true, ...extras });
}

function fallbackTouch(target, type, changedTouches, activeTouches = changedTouches) {
  const makeTouches = (entries) => entries.map(([identifier, clientX, clientY]) => ({ identifier, clientX, clientY }));
  target.dispatch(type, {
    type,
    changedTouches: makeTouches(changedTouches),
    touches: makeTouches(activeTouches),
  });
}

test('pause reset with hands off accepts a fresh press and release cleanly', () => {
  const { pointerTarget, input, latch, drain } = createHarness();
  resetInputForPause(input, latch);
  pointerDown(pointerTarget, 1, 360, 640);
  pointerUp(pointerTarget, 1, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(latch.prevLevel, false);
});

test('blur clears a queued UP so the next press is not blocked', () => {
  const { keyboardTarget, input, latch, drain } = createHarness();
  keyDown(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  keyUp(keyboardTarget);
  drain();
  assert.equal(latch.peek(), 'UP');
  keyboardTarget.dispatch('blur');
  resetInputForPause(input, latch);
  assert.equal(latch.length, 0);
  keyDown(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), null);
});

test('speaker press dragged outside the box toggles mute and emits no breath input', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  pointerDown(pointerTarget, 7, 700, 30);
  pointerMove(pointerTarget, 7, 120, 640);
  pointerUp(pointerTarget, 7, 120, 640);
  drain();
  assert.equal(mute.count, 1);
  assert.equal(latch.length, 0);
});

test('pointer tap while Space is held emits no false UP or DOWN pair', () => {
  const { keyboardTarget, pointerTarget, latch, drain } = createHarness();
  keyDown(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerDown(pointerTarget, 3, 360, 640);
  pointerUp(pointerTarget, 3, 360, 640);
  drain();
  assert.equal(latch.length, 0);
  keyUp(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('a second gameplay pointer does not release the button while the first stays down', () => {
  const { pointerTarget, latch, drain } = createHarness();
  pointerDown(pointerTarget, 11, 300, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerDown(pointerTarget, 12, 420, 640);
  pointerUp(pointerTarget, 12, 420, 640);
  drain();
  assert.equal(latch.length, 0);
  pointerUp(pointerTarget, 11, 300, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('letterbox pointer presses emit neither mute nor breath input', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  for (const [pointerId, x, y] of [[21, -24, 640], [22, 744, 640], [23, 360, -24], [24, 360, 1304]]) {
    pointerDown(pointerTarget, pointerId, x, y);
    pointerUp(pointerTarget, pointerId, x, y);
  }
  drain();
  assert.equal(mute.count, 0);
  assert.equal(latch.length, 0);
});

test('a letterbox pointerdown is neither tracked nor captured beside an active gameplay pointer', () => {
  const { pointerTarget, input, latch, drain } = createHarness();
  mouseDown(pointerTarget, -24, 640, 0);
  assert.equal(input.snapshot().activePointers, 0);
  assert.deepEqual(pointerTarget.captureCalls, []);

  pointerDown(pointerTarget, 25, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(input.snapshot().activePointers, 1);
  assert.deepEqual(pointerTarget.captureCalls, [25]);

  mouseUp(pointerTarget, -24, 640, 0);
  assert.equal(input.snapshot().activePointers, 1);
  pointerUp(pointerTarget, 25, 360, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(input.snapshot().activePointers, 0);
  assert.deepEqual(pointerTarget.captureCalls, [25]);
});

test('a letterbox touch released only on window does not block later primary touches', () => {
  const { pointerTarget, windowTarget, input, latch, drain } = createHarness();
  pointerDown(pointerTarget, 31, -24, 640);
  assert.equal(input.snapshot().activePointers, 0);
  assert.deepEqual(pointerTarget.captureCalls, []);
  pointerUp(windowTarget, 31, -24, 640);
  drain();
  assert.equal(latch.length, 0);

  pointerDown(pointerTarget, 32, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(input.snapshot().activePointers, 1);
  pointerUp(pointerTarget, 32, 360, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(input.snapshot().activePointers, 0);
});

test('an ignored second touch released only on window clears and unblocks later touches', () => {
  const { pointerTarget, windowTarget, latch, drain } = createHarness();
  pointerDown(pointerTarget, 85, 360, 640);
  pointerDown(pointerTarget, 86, 420, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerUp(pointerTarget, 85, 360, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);

  pointerUp(windowTarget, 86, 420, 640);
  drain();
  assert.equal(latch.length, 0);

  pointerDown(pointerTarget, 87, 360, 640);
  pointerUp(pointerTarget, 87, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('exact right and bottom canvas edges emit neither mute nor breath input', () => {
  const rect = { left: 320, right: 680, top: 0, bottom: 640 };
  const scale = 0.5;
  const rightEdge = mapClientPointToLogical(680, 30, rect, scale);
  const bottomEdge = mapClientPointToLogical(500, 640, rect, scale);
  assert.equal(rightEdge.x, 720);
  assert.equal(rightEdge.y, 60);
  assert.equal(rightEdge.insideCanvas, false);
  assert.equal(bottomEdge.x, 360);
  assert.equal(bottomEdge.y, 1280);
  assert.equal(bottomEdge.insideCanvas, false);

  const { pointerTarget, latch, mute, drain } = createHarness({
    mapPoint: (x, y) => mapClientPointToLogical(x, y, rect, scale),
  });
  for (const [pointerId, x, y] of [[31, 680, 30], [32, 500, 640]]) {
    pointerDown(pointerTarget, pointerId, x, y);
    pointerUp(pointerTarget, pointerId, x, y);
  }
  drain();
  assert.equal(mute.count, 0);
  assert.equal(latch.length, 0);
});

function assertPhysicalPressInert(rect, scale, pointerId, x, y) {
  const harness = createHarness({
    mapPoint: (clientX, clientY) => mapClientPointToLogical(clientX, clientY, rect, scale),
  });
  pointerDown(harness.pointerTarget, pointerId, x, y);
  pointerUp(harness.pointerTarget, pointerId, x, y);
  harness.drain();
  assert.equal(harness.mute.count, 0);
  assert.equal(harness.latch.length, 0);
}

test('float-rounded physical right edge emits neither mute nor breath input', () => {
  const rect = { left: 302, right: 698, top: 0, bottom: 704 };
  const scale = 0.55;
  const edge = mapClientPointToLogical(698, 30, rect, scale);
  assert.equal(edge.x, 719.9999999999999);
  assert.equal(edge.y, 54.54545454545454);
  assert.equal(edge.insideCanvas, false);
  assertPhysicalPressInert(rect, scale, 41, 698, 30);
});

test('float-rounded physical bottom edge emits neither mute nor breath input', () => {
  const rect = { left: 0, right: 375, top: 0, bottom: 666.65625 };
  const scale = 375 / 720;
  const edge = mapClientPointToLogical(187.5, 666.65625, rect, scale);
  assert.equal(edge.x, 360);
  assert.equal(edge.y, 1279.98);
  assert.equal(edge.insideCanvas, false);
  assertPhysicalPressInert(rect, scale, 42, 187.5, 666.65625);
});

test('33 rapid transitions while paused cannot trap a fresh resume press behind a stale UP', () => {
  const { keyboardTarget, input, latch, drain } = createHarness();
  resetInputForPause(input, latch);
  for (let i = 0; i < 16; i += 1) {
    keyDown(keyboardTarget);
    keyUp(keyboardTarget);
  }
  keyDown(keyboardTarget);
  assert.equal(input.snapshot().actions.primary.edges[0], 'DOWN');
  drain();
  keyUp(keyboardTarget);
  keyDown(keyboardTarget);
  drain();
  discardStalePauseUps(latch);
  assert.equal(latch.peek(), 'DOWN');
  assert.equal(latch.consume(), 'DOWN');
});

test('paused resume discards a leading stale UP before a fresh DOWN', () => {
  const latch = createButtonLatch();
  latch.pushEdge('UP');
  latch.pushEdge('DOWN');
  assert.equal(discardStalePauseUps(latch), 1);
  assert.equal(latch.peek(), 'DOWN');
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), null);
});

test('only Space and Enter are live keyboard bindings', () => {
  const { keyboardTarget, latch, mute, drain } = createHarness();
  for (const [code, key] of [['KeyZ', 'z'], ['KeyX', 'x'], ['Escape', 'Escape'], ['KeyP', 'p'], ['ArrowDown', 'ArrowDown'], ['ArrowUp', 'ArrowUp'], ['KeyM', 'm']]) {
    keyDown(keyboardTarget, code, key);
    keyUp(keyboardTarget, code, key);
  }
  drain();
  assert.equal(latch.length, 0);
  assert.equal(mute.count, 0);
  keyDown(keyboardTarget, 'Space', ' ');
  keyUp(keyboardTarget, 'Space', ' ');
  keyDown(keyboardTarget, 'Enter', 'Enter');
  keyUp(keyboardTarget, 'Enter', 'Enter');
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(mute.count, 0);
});

test('NumpadEnter is rejected even when its key value is Enter', () => {
  const { keyboardTarget, latch, drain } = createHarness();
  keyDown(keyboardTarget, 'NumpadEnter', 'Enter');
  keyUp(keyboardTarget, 'NumpadEnter', 'Enter');
  drain();
  assert.equal(latch.length, 0);

  keyDown(keyboardTarget, 'Enter', 'Enter');
  keyUp(keyboardTarget, 'Enter', 'Enter');
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('empty keyboard codes use the Space key fallback while NumpadEnter stays rejected', () => {
  const { keyboardTarget, latch, drain } = createHarness();
  keyDown(keyboardTarget, '', ' ');
  keyUp(keyboardTarget, '', ' ');
  keyDown(keyboardTarget, '', 'Spacebar');
  keyUp(keyboardTarget, '', 'Spacebar');
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);

  keyDown(keyboardTarget, 'NumpadEnter', 'Enter');
  keyUp(keyboardTarget, 'NumpadEnter', 'Enter');
  drain();
  assert.equal(latch.length, 0);
});

test('secondary and middle mouse clicks cannot start play or toggle mute', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  for (const button of [1, 2]) {
    mouseDown(pointerTarget, 360, 640, button);
    mouseUp(pointerTarget, 360, 640, button);
    mouseDown(pointerTarget, 700, 30, button);
    mouseUp(pointerTarget, 700, 30, button);
  }
  drain();
  assert.equal(latch.length, 0);
  assert.equal(mute.count, 0);

  mouseDown(pointerTarget, 360, 640, 0);
  mouseUp(pointerTarget, 360, 640, 0);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('a pen barrel button cannot start play or toggle mute', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  pointerDown(pointerTarget, 64, 360, 640, { pointerType: 'pen', button: 2 });
  pointerUp(pointerTarget, 64, 360, 640, { pointerType: 'pen', button: 2 });
  pointerDown(pointerTarget, 65, 700, 30, { pointerType: 'pen', button: 2 });
  pointerUp(pointerTarget, 65, 700, 30, { pointerType: 'pen', button: 2 });
  drain();
  assert.equal(latch.length, 0);
  assert.equal(mute.count, 0);

  pointerDown(pointerTarget, 66, 360, 640, { pointerType: 'pen', button: 0 });
  pointerUp(pointerTarget, 66, 360, 640, { pointerType: 'pen', button: 0 });
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('simultaneous mouse and touch pointers cannot both own play', () => {
  const { pointerTarget, latch, drain } = createHarness();
  mouseDown(pointerTarget, 360, 640, 0);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerDown(pointerTarget, 67, 420, 640);
  pointerUp(pointerTarget, 67, 420, 640);
  drain();
  assert.equal(latch.length, 0);
  mouseUp(pointerTarget, 360, 640, 0);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);

  pointerDown(pointerTarget, 68, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  mouseDown(pointerTarget, 420, 640, 0);
  mouseUp(pointerTarget, 420, 640, 0);
  drain();
  assert.equal(latch.length, 0);
  pointerUp(pointerTarget, 68, 360, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('a non-primary pointer cannot start play or toggle mute', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  pointerDown(pointerTarget, 61, 360, 640, { isPrimary: false });
  pointerUp(pointerTarget, 61, 360, 640, { isPrimary: false });
  pointerDown(pointerTarget, 62, 700, 30, { isPrimary: false });
  pointerUp(pointerTarget, 62, 700, 30, { isPrimary: false });
  drain();
  assert.equal(latch.length, 0);
  assert.equal(mute.count, 0);

  pointerDown(pointerTarget, 63, 360, 640);
  pointerUp(pointerTarget, 63, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('left release during a left right mouse chord releases play on pointermove', () => {
  const { pointerTarget, input, latch, drain } = createHarness();
  mouseDown(pointerTarget, 360, 640, 0);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  mouseDown(pointerTarget, 360, 640, 2);
  mouseMove(pointerTarget, 360, 640, { buttons: 2 });
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(input.snapshot().activePointers, 0);
  mouseUp(pointerTarget, 360, 640, 2);
  drain();
  assert.equal(latch.length, 0);
});

test('window pointermove releases play when capture fails and the primary bit clears outside the stage', () => {
  const { pointerTarget, windowTarget, input, latch, drain } = createHarness();
  pointerTarget.captureThrows = true;
  mouseDown(pointerTarget, 360, 640, 0);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(input.snapshot().activePointers, 1);

  windowTarget.dispatch('pointermove', { type: 'pointermove', pointerId: 90, clientX: -40, clientY: 640, pointerType: 'mouse', button: -1, buttons: 2, isPrimary: true });
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(input.snapshot().activePointers, 0);
});

test('window terminal pointer events accept a tracked final chord release with button two and zero buttons', () => {
  for (const type of ['pointerup', 'pointercancel']) {
    const { pointerTarget, windowTarget, input, latch, drain } = createHarness();
    pointerTarget.captureThrows = true;
    mouseDown(pointerTarget, 360, 640, 0);
    drain();
    assert.equal(latch.consume(), 'DOWN');
    assert.equal(input.snapshot().activePointers, 1);

    windowTarget.dispatch(type, { type, pointerId: 90, clientX: -40, clientY: 640, pointerType: 'mouse', button: 2, buttons: 0, isPrimary: true });
    drain();
    assert.equal(latch.consume(), 'UP');
    assert.equal(latch.consume(), null);
    assert.equal(input.snapshot().activePointers, 0);
  }
});

test('a second simultaneous touch cannot tap mute or prolong a hold', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  pointerDown(pointerTarget, 71, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerDown(pointerTarget, 72, 700, 30);
  pointerUp(pointerTarget, 72, 700, 30);
  drain();
  assert.equal(mute.count, 0);
  assert.equal(latch.length, 0);
  pointerUp(pointerTarget, 71, 360, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('an ignored live touch blocks fresh contacts until every finger leaves', () => {
  const { pointerTarget, latch, drain } = createHarness();
  pointerDown(pointerTarget, 81, 360, 640);
  pointerDown(pointerTarget, 82, 420, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerUp(pointerTarget, 81, 360, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);

  pointerDown(pointerTarget, 83, 360, 640);
  drain();
  assert.equal(latch.length, 0);
  pointerUp(pointerTarget, 82, 420, 640);
  pointerUp(pointerTarget, 83, 360, 640);
  drain();
  assert.equal(latch.length, 0);

  pointerDown(pointerTarget, 84, 360, 640);
  pointerUp(pointerTarget, 84, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('the touch fallback admits exactly one total contact and rejects simultaneous extras', () => {
  const { pointerTarget, latch, mute, drain } = createHarness({ usePointerEvents: false });
  fallbackTouch(pointerTarget, 'touchstart', [[91, 360, 640]], [[91, 360, 640]]);
  drain();
  assert.equal(latch.consume(), 'DOWN');

  fallbackTouch(pointerTarget, 'touchstart', [[92, 700, 30]], [[91, 360, 640], [92, 700, 30]]);
  drain();
  assert.equal(mute.count, 0);
  assert.equal(latch.length, 0);

  fallbackTouch(pointerTarget, 'touchend', [[91, 360, 640]], [[92, 700, 30]]);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);

  fallbackTouch(pointerTarget, 'touchstart', [[93, 360, 640]], [[92, 700, 30], [93, 360, 640]]);
  drain();
  assert.equal(latch.length, 0);
  fallbackTouch(pointerTarget, 'touchend', [[92, 700, 30], [93, 360, 640]], []);
  drain();
  assert.equal(latch.length, 0);
  assert.equal(mute.count, 0);

  fallbackTouch(pointerTarget, 'touchstart', [[94, 360, 640]], [[94, 360, 640]]);
  fallbackTouch(pointerTarget, 'touchend', [[94, 360, 640]], []);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);

  fallbackTouch(pointerTarget, 'touchstart', [[95, 360, 640], [96, 700, 30]], [[95, 360, 640], [96, 700, 30]]);
  drain();
  assert.equal(latch.length, 0);
  assert.equal(mute.count, 0);
  fallbackTouch(pointerTarget, 'touchend', [[95, 360, 640], [96, 700, 30]], []);
});

test('the touch fallback rejects a post-reset touch while an old finger remains down', () => {
  for (const [x, y, pointerId] of [[360, 640, 102], [700, 30, 112]]) {
    const harness = createHarness({ usePointerEvents: false });
    fallbackTouch(harness.pointerTarget, 'touchstart', [[101, 300, 640]], [[101, 300, 640]]);
    harness.drain();
    assert.equal(harness.latch.consume(), 'DOWN');
    resetInputForPause(harness.input, harness.latch);

    fallbackTouch(harness.pointerTarget, 'touchstart', [[pointerId, x, y]], [[101, 300, 640], [pointerId, x, y]]);
    harness.drain();
    assert.equal(harness.latch.length, 0);
    assert.equal(harness.mute.count, 0);
    assert.equal(harness.input.snapshot().activePointers, 0);
  }
});

test('paused catchup frames resume only on the final queued sim step', () => {
  assert.equal(resumeOnFinalCatchupStep(0, { steps: 15 }), false);
  assert.equal(resumeOnFinalCatchupStep(13, { steps: 15 }), false);
  assert.equal(resumeOnFinalCatchupStep(14, { steps: 15 }), true);
  assert.equal(resumeOnFinalCatchupStep(0, undefined), true);
});
