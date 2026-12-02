import { mkdtempSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  startStaticServer,
  launchHeadlessChrome,
  createDebugTarget,
  CdpConnection,
  consoleErrorFromEvent,
} from './verify-smoke.mjs';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mark(label) {
  console.error(`e2e ${label}`);
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? result.exceptionDetails.exception?.description ?? 'evaluation failed');
  return result.result?.value;
}

async function waitFor(cdp, expression, timeoutMs = 8000, label = expression) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(cdp, expression)) return true;
    await delay(80);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function waitInPage(cdp, expression, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(cdp, expression)) return true;
    await delay(50);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function capture(cdp, file) {
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const buffer = Buffer.from(shot.data, 'base64');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buffer);
  return buffer.length;
}

async function touch(cdp, type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
  });
}

async function mouse(cdp, type, x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
}

const KEY_CODES = new Map([
  ['Space', 32],
  ['Enter', 13],
  ['Escape', 27],
  ['ArrowUp', 38],
  ['ArrowDown', 40],
  ['KeyM', 77],
  ['KeyP', 80],
  ['KeyX', 88],
]);

async function key(cdp, type, code, keyName, autoRepeat = false) {
  const virtualKeyCode = KEY_CODES.get(code) ?? 0;
  await cdp.send('Input.dispatchKeyEvent', {
    type,
    code,
    key: keyName,
    windowsVirtualKeyCode: virtualKeyCode,
    nativeVirtualKeyCode: virtualKeyCode,
    autoRepeat,
  });
}

async function runE2E(options = {}) {
  const root = options.root ?? path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const outDir = options.outDir ?? path.join(root, 'shots');
  const errors = [];
  const externalRequests = [];
  const report = { checks: {}, screenshots: {}, timings: {} };
  let serverInfo = null;
  let chrome = null;
  let cdp = null;
  let chromeProfileDir = null;

  try {
    serverInfo = await startStaticServer(root);
    chromeProfileDir = mkdtempSync(path.join(os.tmpdir(), 'glassbreath-e2e-'));
    chrome = await launchHeadlessChrome({ timeoutMs: 12000, windowWidth: 720, windowHeight: 1280, profileDir: chromeProfileDir, chromePath: options.chromePath });
    async function attachTarget() {
      const target = await createDebugTarget(chrome.browserWebSocketUrl, 'about:blank');
      cdp = await CdpConnection.connect(target.webSocketDebuggerUrl, 60000);
      for (const method of ['Runtime.exceptionThrown', 'Runtime.consoleAPICalled', 'Log.entryAdded']) {
        cdp.on(method, (params) => {
          const error = consoleErrorFromEvent(method, params);
          if (error) errors.push(error);
        });
      }
      cdp.on('Network.requestWillBeSent', (params) => {
        const url = params.request?.url ?? '';
        if (/^https?:/.test(url) && !url.startsWith(serverInfo.url)) externalRequests.push(url);
      });
      cdp.on('Network.responseReceived', (params) => {
        const status = params.response?.status ?? 0;
        if (status >= 400) errors.push(`network ${status}: ${params.response?.url ?? 'unknown URL'}`);
      });
      cdp.on('Network.loadingFailed', (params) => {
        if (!params.canceled) errors.push(`network failed: ${params.errorText ?? 'unknown error'}`);
      });
      await cdp.send('Runtime.enable');
      await cdp.send('Page.enable');
      await cdp.send('Log.enable');
      await cdp.send('Network.enable');
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `try { delete CanvasRenderingContext2D.prototype.roundRect; } catch (_) {}`,
      });
    }
    await attachTarget();

    async function navigate(query, metrics = { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true }) {
      await cdp.send('Emulation.setDeviceMetricsOverride', metrics);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: metrics.mobile === true });
      const loaded = cdp.waitForEvent('Page.loadEventFired', 10000, cdp.eventLog.length);
      await cdp.send('Page.navigate', { url: `${serverInfo.url}debug-e2e.html${query}` });
      await loaded.catch(() => {});
      await waitFor(cdp, 'window.__jamHarnessStatus && window.__jamHarnessStatus().ready === true', 10000, 'harness ready');
      await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }).catch(() => {});
    }

    mark('mobile navigate');
    await navigate('?seed=7', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    report.checks.mobileLayout = await evaluate(cdp, `(() => {
      const c = document.getElementById('game');
      const r = c.getBoundingClientRect();
      return { aspect: r.width / r.height, inside: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, w: r.width, h: r.height, left: r.left, top: r.top };
    })()`);
    if (Math.abs(report.checks.mobileLayout.aspect - 0.5625) > 0.01) errors.push('mobile canvas aspect mismatch');
    if (!report.checks.mobileLayout.inside) errors.push('mobile canvas escapes viewport');

    mark('title capture');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    await delay(300);
    await capture(cdp, path.join(outDir, '01-title.png'));
    report.checks.roundRectRemoved = await evaluate(cdp, `CanvasRenderingContext2D.prototype.roundRect === undefined`);
    if (!report.checks.roundRectRemoved) errors.push('native rounded rectangle primitive still exists in the e2e browser');

    mark('mute test');
    await touch(cdp, 'touchStart', 700, 30);
    await delay(40);
    await touch(cdp, 'touchMove', 120, 640);
    await delay(40);
    await touch(cdp, 'touchEnd', 120, 640);
    await delay(180);
    const muteOn = await evaluate(cdp, `({ muted: window.__GB__.audioState().muted, mode: window.__GB__.state().mode })`);
    await touch(cdp, 'touchStart', 700, 30);
    await delay(50);
    await touch(cdp, 'touchEnd', 700, 30);
    await delay(180);
    const muteOff = await evaluate(cdp, `({ muted: window.__GB__.audioState().muted, mode: window.__GB__.state().mode })`);
    report.checks.muteGesture = { muteOn, muteOff };
    if (!muteOn.muted || muteOn.mode !== 'TITLE') errors.push('speaker drag did not mute without starting the run');
    if (muteOff.muted || muteOff.mode !== 'TITLE') errors.push('second speaker tap did not unmute without starting the run');

    mark('letterbox test');
    await navigate('?seed=8', { width: 1000, height: 704, deviceScaleFactor: 1, mobile: true });
    const box = await evaluate(cdp, `(() => { const r = document.getElementById('game').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }; })()`);
    await touch(cdp, 'touchStart', box.right, box.top + 30);
    await touch(cdp, 'touchEnd', box.right, box.top + 30);
    await delay(180);
    const outside = await evaluate(cdp, 'window.__GB__.state().mode');
    await touch(cdp, 'touchStart', box.cx, box.cy);
    await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }).catch(() => {});
    await delay(150);
    const inside = await evaluate(cdp, `({ mode: window.__GB__.state().mode, r: window.__GB__.state().r })`);
    await touch(cdp, 'touchEnd', box.cx, box.cy);
    report.checks.letterboxBox = box;
    report.checks.letterbox = { outside, inside };
    if (outside !== 'TITLE') errors.push('float-rounded right edge press entered the game');
    if (inside.mode !== 'FORM' || !(inside.r > 40)) errors.push('in-canvas press did not start blowing');

    mark('act one');
    await navigate('?seed=7', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    await touch(cdp, 'touchStart', 360, 640);
    await waitFor(cdp, `window.__GB__.state().mode === 'FORM'`, 1500, 'touch start form');
    await delay(950);
    const blowing = await evaluate(cdp, `({ r: window.__GB__.state().r, mode: window.__GB__.state().mode, audio: window.__GB__.audioState() })`);
    report.checks.blowing = blowing;
    if (!(blowing.r > 40)) errors.push('first press did not swell the gather');
    if (!blowing.audio.created) errors.push('audio context was not created after gesture');
    await touch(cdp, 'touchEnd', 360, 640);

    mark('keyboard test');
    await navigate('?seed=11', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    const keyboardBefore = await evaluate(cdp, `({ mode: window.__GB__.state().mode, simLevel: window.__GB__.state().simLevel, muted: window.__GB__.audioState().muted })`);
    for (const [code, keyName] of [['KeyX', 'x'], ['Escape', 'Escape'], ['KeyP', 'p'], ['ArrowDown', 'ArrowDown'], ['ArrowUp', 'ArrowUp'], ['KeyM', 'm']]) {
      await key(cdp, 'keyDown', code, keyName);
      await delay(30);
      await key(cdp, 'keyUp', code, keyName);
    }
    await delay(180);
    const keyboardAfter = await evaluate(cdp, `({ mode: window.__GB__.state().mode, simLevel: window.__GB__.state().simLevel, muted: window.__GB__.audioState().muted })`);
    report.checks.keyboardAllowlist = { before: keyboardBefore, after: keyboardAfter };
    if (keyboardAfter.mode !== keyboardBefore.mode || keyboardAfter.simLevel !== keyboardBefore.simLevel) {
      errors.push('ArrowUp or another forbidden key triggered gameplay');
    }
    if (keyboardAfter.muted !== keyboardBefore.muted) errors.push('KeyM toggled mute');
    await key(cdp, 'keyDown', 'Space', ' ');
    await delay(40);
    await key(cdp, 'keyUp', 'Space', ' ');
    await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }).catch(() => {});
    await waitFor(cdp, `window.__GB__.state().mode === 'FORM'`, 1500, 'Space starts gameplay');

    mark('pause test');
    await evaluate(cdp, 'window.__GB__.forceHide()');
    await waitFor(cdp, 'window.__GB__.pauseInfo().paused', 1200, 'visibility hidden pause');
    const frozenStep = await evaluate(cdp, 'window.__GB__.state().step');
    const frozenRun = await evaluate(cdp, 'window.__GB__.state().runTime');
    await delay(420);
    const frozenStep2 = await evaluate(cdp, 'window.__GB__.state().step');
    const hiddenRun = await evaluate(cdp, 'window.__GB__.state().runTime');
    report.checks.pause = { frozenStep, frozenStep2, frozenRun, hiddenRun, paused: await evaluate(cdp, 'window.__GB__.pauseInfo().paused') };
    if (!report.checks.pause.paused || frozenStep !== frozenStep2 || hiddenRun !== frozenRun) errors.push('visibility pause did not freeze the sim');
    await evaluate(cdp, 'true');
    await key(cdp, 'keyDown', 'Space', ' ');
    await delay(50);
    await key(cdp, 'keyUp', 'Space', ' ');
    await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }).catch(() => {});
    await delay(240);
    const resumedRun = await evaluate(cdp, 'window.__GB__.state().runTime');
    report.checks.pauseResumed = !(await evaluate(cdp, 'window.__GB__.pauseInfo().paused')) && resumedRun > hiddenRun;
    if (!report.checks.pauseResumed) errors.push('fresh physical input did not resume from pause');

    cdp.close();
    await attachTarget();

    mark('shot 02 oracle vessel');
    await navigate('?seed=7&bot=oracle');
    try {
      await waitInPage(cdp, `(() => {
        const s = window.__GB__.state();
        return s.mode === 'FORM' && s.p === 1 && s.s / s.len >= 0.55 && s.s / s.len <= 0.75 && s.simLevel && window.__GB__.fit() < 0.35 * s.tol;
      })()`, 45000, 'seed seven oracle glowing vessel');
    } catch (error) {
      report.checks.shot02Debug = await evaluate(cdp, `({ search: location.search, href: location.href, harness: window.__jamHarnessStatus?.(), state: window.__GB__?.state?.(), fit: window.__GB__?.fit?.(), target: window.__GB__?.target?.() })`);
      throw error;
    }
    await capture(cdp, path.join(outDir, '02-act1-blowing.png'));

    mark('shot 03 showcase bead');
    await navigate('?seed=9&startAtAct=2&bot=showcase');
    try {
      report.checks.beadShowcase = await waitInPage(cdp, `(() => {
        const s = window.__GB__.state();
        const fresh = window.__GB__.events().some(e => e.type === 'bead' && e.gameStep >= s.step - 18);
        const next = window.__GB__.beads().some(b => !b.hit && b.s - s.s > 60 && b.s - s.s < 400);
        return s.mode === 'FORM' && fresh && next;
      })()`, 18000, 'bead showcase');
    } catch (error) {
      report.checks.beadShowcase = false;
      report.checks.actTwoDebug = await evaluate(cdp, `({ search: location.search, harness: window.__jamHarnessStatus?.(), state: window.__GB__?.state?.() })`);
      throw error;
    }
    report.checks.beadFused = true;
    await capture(cdp, path.join(outDir, '03-act2-bead-and-shelf.png'));

    mark('shot 04 oracle tongs');
    await navigate('?seed=12&startAtAct=4&bot=oracle');
    await waitInPage(cdp, `(() => {
      const s = window.__GB__.state();
      return s.mode === 'FORM' && window.__GB__.jaw() && s.simLevel && s.s > 260 && window.__GB__.target() < 75 && window.__GB__.fit() < 12;
    })()`, 15000, 'oracle tongs clamped on a neck');
    report.checks.squeezeHeld = true;
    await capture(cdp, path.join(outDir, '04-act4-tongs-squeeze.png'));

    await evaluate(cdp, `window.__GB__.bot('off')`);
    await evaluate(cdp, 'window.__GB__.forceResults()');
    await delay(900);
    await capture(cdp, path.join(outDir, '05-gameover-results.png'));
    report.checks.resultsStats = await evaluate(cdp, `(() => {
      const layout = window.__GB__.resultsStats();
      const cols = layout.columns;
      return {
        row: layout.row,
        columns: cols.map(c => ({ key: c.key, left: c.left, right: c.right, text: c.text })),
        gaps: [cols[1].left - cols[0].right, cols[2].left - cols[1].right],
      };
    })()`);
    if (report.checks.resultsStats.gaps.some((gap) => gap <= 0)) errors.push('results stat columns overlap');

    mark('font specimen');
    await evaluate(cdp, 'window.__GB__.fontSpecimen()');
    await delay(180);
    await capture(cdp, path.join(outDir, '06-font-specimen.png'));
    await evaluate(cdp, `document.getElementById('font-specimen-overlay')?.remove()`);

    mark('cover capture');
    await evaluate(cdp, 'window.__GB__.cover()');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 630, height: 500, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await delay(250);
    await capture(cdp, path.join(outDir, 'cover-630x500.png'));
    await evaluate(cdp, `document.getElementById('cover-overlay')?.remove()`);

    const harnessEnd = await evaluate(cdp, 'window.__jamHarnessStatus()');
    report.timings.harnessEnd = harnessEnd;
    if (harnessEnd.p95Frame >= 20) errors.push(`p95 frame ${harnessEnd.p95Frame} ms exceeded 20 ms`);

    for (const [name, file] of Object.entries({
      title: '01-title.png',
      act1: '02-act1-blowing.png',
      act2: '03-act2-bead-and-shelf.png',
      act4: '04-act4-tongs-squeeze.png',
      results: '05-gameover-results.png',
      font: '06-font-specimen.png',
      cover: 'cover-630x500.png',
    })) {
      const full = path.join(outDir, file);
      const stat = await fs.stat(full).catch(() => null);
      report.screenshots[name] = { path: full, bytes: stat?.size ?? 0 };
      if (!stat || stat.size < 10000) errors.push(`screenshot missing or too small: ${file}`);
    }
    if (externalRequests.length) errors.push(`external requests: ${externalRequests.join(', ')}`);
    report.ok = errors.length === 0;
    report.errors = errors;
    report.externalRequests = externalRequests;
    return report;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    report.ok = false;
    report.errors = errors;
    report.externalRequests = externalRequests;
    return report;
  } finally {
    if (cdp) cdp.close();
    if (chrome) {
      chrome.child.kill('SIGTERM');
      await delay(500);
      if (chrome.child.exitCode === null) chrome.child.kill('SIGKILL');
    }
    if (chromeProfileDir) {
      await fs.rm(chromeProfileDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
    }
    if (serverInfo) await serverInfo.close();
  }
}

function parseArgs(argv) {
  const options = { outDir: null, chromePath: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--out') options.outDir = argv[++i];
    else if (argv[i] === '--chrome') options.chromePath = argv[++i];
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  return options;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const report = await runE2E({ root, outDir: args.outDir ? path.resolve(root, args.outDir) : path.join(root, 'shots'), chromePath: args.chromePath });
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

const invokedAs = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;
if (import.meta.url === invokedAs) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
