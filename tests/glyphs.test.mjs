import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS } from '../src/render/glyphs.js';

test('every glyph coordinate stays inside the four by six grid', () => {
  for (const [char, lines] of Object.entries(GLYPHS)) {
    for (const line of lines) {
      for (const [x, y] of line) {
        assert.ok(x >= 0 && x <= 4, `${char} x ${x}`);
        assert.ok(y >= 0 && y <= 6, `${char} y ${y}`);
      }
    }
  }
});

test('orientation probes keep seven L nine six and four right side up', () => {
  assert.equal(GLYPHS['7'][0][0][1], 0);
  assert.equal(GLYPHS['7'][0][1][1], 0);
  assert.equal(GLYPHS.L[0].at(-1)[1], 6);
  const nineLoop = GLYPHS['9'][0].slice(0, 7);
  assert.ok(nineLoop.every((point) => point[1] <= 3.5));
  assert.equal(GLYPHS['9'][0].at(-1)[1], 6);
  const sixLoop = GLYPHS['6'][0].slice(3);
  assert.ok(sixLoop.some((point) => point[1] >= 3.5));
  assert.equal(GLYPHS['6'][0].at(-1)[1], 2.5);
  assert.ok(GLYPHS['4'][0].some((point) => point[1] === 4));
});

test('required alphabet digits and HUD glyphs exist as strokes only', () => {
  for (const char of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789x') {
    assert.ok(GLYPHS[char], `missing ${char}`);
    assert.ok(Array.isArray(GLYPHS[char]));
  }
  assert.equal(GLYPHS[' '].length, 0);
});
