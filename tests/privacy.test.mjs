import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function walk(dir, output = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'dist' || entry.name === 'shots') continue;
      walk(full, output);
    } else if (/\.(js|mjs|html|css|md|sh|json)$/.test(entry.name)) {
      output.push(full);
    }
  }
  return output;
}

test('repo source carries no home paths private emails or personal identifiers', () => {
  const emailLike = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  for (const file of walk(root)) {
    if (path.basename(file) === 'privacy.test.mjs') continue;
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(text.includes('/Users/'), false, `home path in ${path.relative(root, file)}`);
    assert.equal(emailLike.test(text), false, `email-like string in ${path.relative(root, file)}`);
  }
});

// index.html names its own page address and social preview image for link unfurlers. A browser
// never requests those three tags, so they are not runtime references. They are the only
// absolute URLs a production file may carry, and only as these exact lines. The pack script,
// the package verifier and the social card test allow the same three lines and nothing else.
const SOCIAL_PREVIEW_TAGS = [
  '<meta property="og:url" content="https://aariv.xyz/glassbreath/">',
  '<meta property="og:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">',
  '<meta name="twitter:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">',
];

function runtimeSource(file, text) {
  if (file !== path.join(root, 'index.html')) return text;
  return SOCIAL_PREVIEW_TAGS.reduce((rest, tag) => rest.split(tag).join(''), text);
}

test('package runtime has no network APIs or external references', () => {
  const production = [
    path.join(root, 'index.html'),
    ...walk(path.join(root, 'engine')),
    ...walk(path.join(root, 'src')).filter((file) => !file.includes(`${path.sep}dev${path.sep}`) && !file.endsWith('debug.js') && !file.endsWith('debug-main.js')),
  ];
  for (const file of production) {
    if (!/\.(js|html)$/.test(file)) continue;
    const text = runtimeSource(file, fs.readFileSync(file, 'utf8'));
    assert.equal(/(https?:\/\/|fetch\(|XMLHttpRequest|WebSocket)/.test(text), false, path.relative(root, file));
  }
});
