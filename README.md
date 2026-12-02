# Glassbreath

A mobile portrait one button HTML5 game built for Slapjam 3.

Hold to blow molten glass wider. Release and it settles inward. Tap on a gold bead mark to fuse a bead. When the steel jacks close, the same press squeezes the neck instead of blowing. Play with Space, Enter, a click or a touch. The speaker icon mutes.

## Run

Open `index.html` through any static file server. The production game has no external assets, fonts, network calls or build step.

## Verify

Use Node 26 or newer. Browser verification needs Chrome or Chromium, and package verification needs the `zip` and `unzip` commands. If the browser is not on `PATH`, set `GLASSBREATH_CHROME` or `CHROME_PATH` to its executable.

```sh
npm test
npm run balance
npm run smoke
npm run e2e
npm run pack
npm run verify-package
```

`debug-e2e.html` is a local inspection harness only. It is excluded from the packaged zip.
