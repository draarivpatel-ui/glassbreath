import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { findChromeExecutable, startStaticServer } from '../scripts/verify-smoke.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function tempChrome(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'glassbreath-chrome-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'chrome');
  fs.writeFileSync(bin, '#!/bin/sh\nexit 0\n');
  fs.chmodSync(bin, 0o755);
  return { dir, bin };
}

test('Chrome lookup accepts explicit configuration and PATH entries', async (t) => {
  const { dir, bin } = tempChrome(t);
  assert.equal(await findChromeExecutable([], { GLASSBREATH_CHROME: bin, PATH: '' }), bin);
  assert.equal(await findChromeExecutable([], { PATH: dir }), bin);
  await assert.rejects(
    () => findChromeExecutable([], { GLASSBREATH_CHROME: path.join(dir, 'missing'), PATH: '' }),
    /not executable/
  );
});

test('browser verification wiring exposes Chrome overrides', () => {
  const smoke = fs.readFileSync(path.join(root, 'scripts/verify-smoke.mjs'), 'utf8');
  const e2e = fs.readFileSync(path.join(root, 'scripts/e2e-portrait.mjs'), 'utf8');
  assert.match(smoke, /GLASSBREATH_CHROME/);
  assert.match(smoke, /CHROME_PATH/);
  assert.match(e2e, /--chrome/);
  assert.match(e2e, /chromePath: args\.chromePath/);
});

test('verification static server rejects a symlink outside its root', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'glassbreath-static-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const webRoot = path.join(dir, 'web');
  const outside = path.join(dir, 'outside.txt');
  fs.mkdirSync(webRoot);
  fs.writeFileSync(path.join(webRoot, 'index.html'), '<h1>ok</h1>');
  fs.writeFileSync(outside, 'outside the web root');
  fs.symlinkSync(outside, path.join(webRoot, 'linked-secret'), 'file');
  const server = await startStaticServer(webRoot);
  t.after(() => server.close());
  const response = await fetch(new URL('linked-secret', server.url));
  assert.equal(response.status, 403);
});
