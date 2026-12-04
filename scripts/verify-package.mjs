import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startStaticServer, runBrowserSmoke } from './verify-smoke.mjs';

const execFileAsync = promisify(execFile);
const TEXT_EXTENSIONS = new Set(['.html', '.js', '.css']);
const DEVELOPER_REFERENCE = /(__jamHarnessStatus|__GB__|__glassbreathDebug|bots\.js|debug\.js|debug-main\.js|debug-e2e\.html|edgeProvider|onRuntime|startAtZone|startAtAct|triggerHide|forceResults|forceGameOver|debugController|createExpertBot|createMediocreBot|\?debug|debug=1|URLSearchParams|location\.search|roundRect|ctx\.filter|createConicGradient|OffscreenCanvas|letterSpacing|https?:\/\/|\/\/cdn)/;

// index.html names its own page address and social preview image for link unfurlers. A browser
// never requests those three tags, so they are the only absolute URLs the package may carry,
// and only as these exact lines.
const SOCIAL_PREVIEW_TAGS = [
  '<meta property="og:url" content="https://aariv.xyz/glassbreath/">',
  '<meta property="og:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">',
  '<meta name="twitter:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">',
];

async function walkFiles(dir) {
  const output = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) output.push(...await walkFiles(full));
    else if (entry.isFile()) output.push(full);
  }
  return output;
}

function insidePath(root, candidate) {
  const resolvedRoot = path.resolve(root);
  const resolvedCandidate = path.resolve(candidate);
  return resolvedCandidate === resolvedRoot || resolvedCandidate.startsWith(`${resolvedRoot}${path.sep}`);
}

function importRecords(source) {
  const records = [];
  const staticRe = /\b(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/gs;
  for (const match of source.matchAll(staticRe)) {
    records.push({ statement: match[0], specifier: match[1] });
  }
  const dynamicRe = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const match of source.matchAll(dynamicRe)) {
    records.push({ statement: match[0], specifier: match[1] });
  }
  return records;
}

function importedNames(statement) {
  const match = statement.match(/\{([\s\S]*?)\}\s*from\s*['"]/);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.replace(/\s+as\s+[A-Za-z_$][\w$]*$/, '').trim())
    .filter(Boolean);
}

function exportedNames(source) {
  const names = new Set();
  const directRe = /\bexport\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g;
  for (const match of source.matchAll(directRe)) names.add(match[1]);
  const listRe = /\bexport\s*\{([\s\S]*?)\}\s*;?/g;
  for (const match of source.matchAll(listRe)) {
    for (const part of match[1].split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const alias = trimmed.match(/\s+as\s+([A-Za-z_$][\w$]*)$/);
      names.add(alias ? alias[1] : trimmed);
    }
  }
  return names;
}

async function validateLocalReference(tempDir, baseFile, reference, errors) {
  const clean = reference.split('#')[0].split('?')[0];
  if (!clean || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(clean)) return false;
  if (clean.startsWith('/')) {
    errors.push(`absolute package reference in ${path.relative(tempDir, baseFile)}: ${reference}`);
    return true;
  }
  const base = clean.startsWith('.') ? path.dirname(baseFile) : tempDir;
  const resolved = path.resolve(base, clean);
  if (!insidePath(tempDir, resolved)) {
    errors.push(`package reference escapes root in ${path.relative(tempDir, baseFile)}: ${reference}`);
    return true;
  }
  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat?.isFile()) {
    errors.push(`missing package reference in ${path.relative(tempDir, baseFile)}: ${reference}`);
  }
  return true;
}

async function validatePackageContents(tempDir) {
  const errors = [];
  const files = await walkFiles(tempDir);
  const exportCache = new Map();
  let localReferences = 0;
  let namedImports = 0;

  async function exportsFor(file) {
    const resolved = path.resolve(file);
    if (!exportCache.has(resolved)) {
      exportCache.set(resolved, exportedNames(await fs.readFile(resolved, 'utf8')));
    }
    return exportCache.get(resolved);
  }

  for (const file of files) {
    const relative = path.relative(tempDir, file);
    const extension = path.extname(file).toLowerCase();
    if (!TEXT_EXTENSIONS.has(extension)) continue;
    const source = await fs.readFile(file, 'utf8');
    const scannable = extension === '.html'
      ? SOCIAL_PREVIEW_TAGS.reduce((rest, tag) => rest.split(tag).join(''), source)
      : source;
    const developerMatch = scannable.match(DEVELOPER_REFERENCE);
    if (developerMatch) {
      errors.push(`developer or external reference in ${relative}: ${developerMatch[1]}`);
    }

    if (extension === '.html') {
      const htmlRefRe = /\b(?:src|href)\s*=\s*['"]([^'"]+)['"]/gi;
      for (const match of source.matchAll(htmlRefRe)) {
        if (await validateLocalReference(tempDir, file, match[1], errors)) localReferences += 1;
      }
    }

    if (extension !== '.js') continue;
    const urlRefRe = /\burl\(\s*['"]?([^'")]+)['"]?\s*\)/g;
    for (const match of source.matchAll(urlRefRe)) {
      if (await validateLocalReference(tempDir, file, match[1], errors)) localReferences += 1;
    }

    for (const record of importRecords(source)) {
      const specifier = record.specifier;
      if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
        errors.push(`nonlocal module specifier in ${relative}: ${specifier}`);
        continue;
      }
      localReferences += 1;
      const resolved = path.resolve(path.dirname(file), specifier);
      if (!insidePath(tempDir, resolved)) {
        errors.push(`module specifier escapes root in ${relative}: ${specifier}`);
        continue;
      }
      const stat = await fs.stat(resolved).catch(() => null);
      if (!stat?.isFile()) {
        errors.push(`missing module in ${relative}: ${specifier}`);
        continue;
      }
      if (path.extname(resolved).toLowerCase() !== '.js') continue;
      const names = importedNames(record.statement);
      if (!names.length) continue;
      const available = await exportsFor(resolved);
      for (const name of names) {
        namedImports += 1;
        if (!available.has(name)) {
          errors.push(`missing named export ${name} required by ${relative} from ${path.relative(tempDir, resolved)}`);
        }
      }
    }
  }

  return { errors, files: files.length, localReferences, namedImports };
}

async function gitOutput(root, args, encoding = 'utf8') {
  return execFileAsync('git', args, { cwd: root, encoding, maxBuffer: 32 * 1024 * 1024 });
}

function expectedProductionPaths(headFiles) {
  return headFiles.filter((name) => {
    if (name === 'index.html' || name === 'LICENSE') return true;
    if (/^engine\/[^/]+\.js$/.test(name)) return true;
    if (!/^src\/.+\.js$/.test(name)) return false;
    if (name.startsWith('src/dev/')) return false;
    if (name === 'src/platform/debug.js' || name === 'src/platform/debug-main.js') return false;
    if (name === 'src/sim/snapshot.js') return false;
    return true;
  }).sort();
}

async function validateZipAgainstHead(root, tempDir, archiveEntries, errors) {
  let head = null;
  try {
    head = (await gitOutput(root, ['rev-parse', 'HEAD'])).stdout.trim();
    const listed = await gitOutput(root, ['ls-tree', '-r', '--name-only', 'HEAD']);
    const expected = expectedProductionPaths(listed.stdout.split('\n').filter(Boolean));
    const actual = archiveEntries.filter((name) => !name.endsWith('/')).sort();
    const missing = expected.filter((name) => !actual.includes(name));
    const extra = actual.filter((name) => !expected.includes(name));
    if (missing.length) errors.push(`zip missing HEAD files: ${missing.join(', ')}`);
    if (extra.length) errors.push(`zip has files outside production HEAD set: ${extra.join(', ')}`);
    for (const name of expected) {
      if (!actual.includes(name)) continue;
      const headBytes = (await gitOutput(root, ['show', `HEAD:${name}`], 'buffer')).stdout;
      const zipBytes = await fs.readFile(path.join(tempDir, name));
      if (!headBytes.equals(zipBytes)) errors.push(`zip content differs from HEAD: ${name}`);
    }
    return { checked: true, head, expectedFiles: expected.length };
  } catch (error) {
    errors.push(`could not verify zip file-for-file against HEAD: ${error instanceof Error ? error.message : String(error)}`);
    return { checked: false, head, expectedFiles: 0 };
  }
}

export async function verifyPackage(options = {}) {
  const root = options.root ?? path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const zipPath = options.zipPath ?? path.join(root, 'dist', 'glassbreath-itch.zip');
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'glassbreath-package-'));
  let serverInfo = null;
  try {
    const errors = [];
    const listing = await execFileAsync('unzip', ['-Z1', zipPath]);
    const archiveEntries = listing.stdout.split('\n').filter(Boolean);
    const forbiddenEntries = archiveEntries.filter((name) => (
      /(^|\/)(bots\.js|debug[^/]*\.js|debug[^/]*\.html)$/.test(name)
      || /^(tests|scripts|tools)(\/|$)/.test(name)
    ));
    const unsafeEntries = archiveEntries.filter((name) => name.startsWith('/') || name.split('/').includes('..'));
    if (forbiddenEntries.length) errors.push(`development entries in archive: ${forbiddenEntries.join(', ')}`);
    if (unsafeEntries.length) errors.push(`unsafe entries in archive: ${unsafeEntries.join(', ')}`);

    let crcValid = false;
    try {
      await execFileAsync('unzip', ['-t', zipPath]);
      crcValid = true;
    } catch (error) {
      const detail = String(error?.stderr ?? error?.message ?? error).trim().split('\n').filter(Boolean).at(-1) ?? 'unzip test failed';
      errors.push(`zip CRC validation failed: ${detail}`);
    }

    await execFileAsync('unzip', ['-q', zipPath, '-d', tempDir]);
    const content = await validatePackageContents(tempDir);
    errors.push(...content.errors);
    const headCheck = await validateZipAgainstHead(root, tempDir, archiveEntries, errors);

    const indexStat = await fs.stat(path.join(tempDir, 'index.html')).catch(() => null);
    if (!indexStat?.isFile()) {
      errors.push('root index.html missing from package');
    }

    let report = { errors: [] };
    if (indexStat?.isFile()) {
      serverInfo = await startStaticServer(tempDir);
      const url = new URL('index.html?e2epkg=1', serverInfo.url).toString();
      report = await runBrowserSmoke({ url, timeoutMs: options.timeoutMs ?? 15000, screenshotPath: options.screenshotPath });
      errors.push(...(report.errors ?? []));
    }

    return {
      ...report,
      errors,
      ok: errors.length === 0,
      zipPath,
      archiveEntries: archiveEntries.length,
      unpackedFiles: archiveEntries.filter((name) => !name.endsWith('/')).length,
      packagedFiles: content.files,
      localReferences: content.localReferences,
      namedImports: content.namedImports,
      crcValid,
      headCheck,
    };
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)], zipPath };
  } finally {
    if (serverInfo) await serverInfo.close();
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
  }
}

async function main() {
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const smokeDir = fsSync.mkdtempSync(path.join(os.tmpdir(), 'glassbreath-smoke-'));
  try {
    const report = await verifyPackage({ root, screenshotPath: path.join(smokeDir, 'smoke.png') });
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  } finally {
    try {
      fsSync.rmSync(smokeDir, { recursive: true, force: true });
    } catch {
    }
  }
}

const invokedAs = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;
if (import.meta.url === invokedAs) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
