import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const developmentFiles = new Set([
  path.join(root, 'src/dev/bots.js'),
  path.join(root, 'src/platform/debug.js'),
  path.join(root, 'src/platform/debug-main.js'),
]);

function walk(dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, output);
    else if (/\.(js|mjs|html|css)$/.test(entry.name)) output.push(full);
  }
  return output;
}

const productionFiles = [
  path.join(root, 'index.html'),
  ...walk(path.join(root, 'engine')),
  ...walk(path.join(root, 'src')),
].filter((file) => !developmentFiles.has(file) && !file.includes(`${path.sep}src${path.sep}dev${path.sep}`));

test('production runtime carries no harness file reference global or query hook', () => {
  const forbidden = /(__jamHarnessStatus|__GB__|__glassbreathDebug|bots\.js|debug\.js|debug-main\.js|debug-e2e\.html|edgeProvider|onRuntime|startAtZone|startAtAct|triggerHide|forceResults|forceGameOver|debugController|createExpertBot|createMediocreBot|\?debug|debug=1|URLSearchParams|location\.search)/;
  for (const file of productionFiles) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(forbidden.test(text), false, `developer harness reference in ${path.relative(root, file)}`);
  }
});

test('production boot is parameter free and imports no development module', () => {
  const boot = fs.readFileSync(path.join(root, 'src/boot.js'), 'utf8');
  assert.equal(/(bots\.js|src\/dev|\.\.\/dev|edgeProvider|onRuntime|startAtZone|startAtAct|triggerHide|forceResults|forceGameOver|debugController)/.test(boot), false);
  assert.match(boot, /export async function bootGame\(\)/);
  assert.equal(/(startAt:|bot:\s|events:\s*\(\)|state:\s*\(\)|forceHide|audioState)/.test(boot), false);
});

test('production entrypoint is separate from the local browser harness entrypoint', () => {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const debugPage = fs.readFileSync(path.join(root, 'debug-e2e.html'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  assert.match(index, /\.\/src\/main\.js/);
  assert.match(debugPage, /\.\/src\/platform\/debug-main\.js/);
  assert.equal(main.includes('platform/debug'), false);
});

test('production source never calls the native rounded rectangle primitive or canvas text', () => {
  for (const file of walk(path.join(root, 'src')).filter((name) => !developmentFiles.has(name) && !name.includes(`${path.sep}src${path.sep}dev${path.sep}`))) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(text.includes('roundRect'), false, path.relative(root, file));
    assert.equal(text.includes('fillText'), false, path.relative(root, file));
    for (const forbiddenApi of ['ctx.filter', 'createConicGradient', 'OffscreenCanvas', 'letterSpacing']) {
      assert.equal(text.includes(forbiddenApi), false, `${path.relative(root, file)} uses ${forbiddenApi}`);
    }
  }
});

test('itch pack script excludes development files and rejects every production hook', () => {
  const pack = fs.readFileSync(path.join(root, 'scripts/pack-itch.sh'), 'utf8');
  for (const needle of ['bots\\.js', 'debug\\.js', 'debug-main\\.js', 'debug-e2e\\.html', 'edgeProvider', 'onRuntime', 'startAtZone', 'startAtAct', 'triggerHide', 'forceResults', 'debugController', 'roundRect', 'ctx\\.filter', 'createConicGradient', 'OffscreenCanvas', 'letterSpacing', 'fetch\\(', 'XMLHttpRequest', 'WebSocket']) {
    assert.ok(pack.includes(needle), `pack script missing ${needle}`);
  }
  assert.ok(pack.includes('cp "$ROOT/LICENSE" "$STAGING/LICENSE"'), 'pack script does not stage LICENSE');
  assert.ok(pack.includes('rm -f "$STAGING/src/sim/snapshot.js"'), 'pack script does not exclude the unreferenced snapshot module');
  assert.ok(pack.includes('cp -R "$ROOT/src/." "$STAGING/src/"'), 'pack script does not copy src contents portably');
});

test('package verifier rejects developer files harness references external urls and validates imports and crcs', () => {
  const verify = fs.readFileSync(path.join(root, 'scripts/verify-package.mjs'), 'utf8');
  for (const needle of ['bots\\.js', 'debug\\.js', 'debug-main\\.js', 'debug-e2e\\.html', 'edgeProvider', 'onRuntime', 'startAtZone', 'startAtAct', 'triggerHide', 'forceResults', 'debugController', 'ctx\\.filter', 'createConicGradient', 'OffscreenCanvas', 'letterSpacing', 'https?:\\/\\/', 'crcValid', 'namedImports', 'headCheck']) {
    assert.ok(verify.includes(needle), `package verifier missing ${needle}`);
  }
  assert.ok(verify.includes("name === 'index.html' || name === 'LICENSE'"), 'package verifier does not require LICENSE');
  assert.ok(verify.includes("name === 'src/sim/snapshot.js'"), 'package verifier does not exclude the unreferenced snapshot module');
  assert.ok(verify.includes('mkdtempSync'), 'package verifier does not allocate an exclusive smoke directory');
  assert.ok(verify.includes('glassbreath-smoke-'), 'package verifier smoke directory does not use the exclusive prefix');
  assert.ok(verify.includes('rmSync'), 'package verifier does not clean the exclusive smoke directory');
});
