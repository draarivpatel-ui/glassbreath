import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { runBotGame, runBotSet, summarizeRuns } from '../src/dev/bots.js';

const enabled = process.env.BALANCE === '1';
const seeds = Array.from({ length: 40 }, (_, i) => 1000 + i);

test('ported balance lands inside the design acceptance bands', { skip: !enabled, timeout: 180000 }, () => {
  const novice = summarizeRuns(runBotSet('novice', seeds, 600));
  const mediocre = summarizeRuns(runBotSet('mediocre', seeds, 600));
  const expert = summarizeRuns(runBotSet('expert', seeds, 600));
  const metrics = { novice, mediocre, expert, meanRatio: expert.meanScore / mediocre.meanScore, medianRatio: expert.medianScore / mediocre.medianScore };
  console.log(JSON.stringify(metrics, null, 2));

  assert.ok(novice.threePieceShare >= 0.95, `novice three piece share ${novice.threePieceShare}`);
  assert.ok(novice.meanRun >= 28 && novice.meanRun <= 40, `novice mean run ${novice.meanRun}`);
  assert.ok(mediocre.firstPieceMean <= 9, `mediocre first piece ${mediocre.firstPieceMean}`);
  assert.ok(mediocre.pieces15 >= 0.95, `mediocre pieces by fifteen ${mediocre.pieces15}`);
  assert.ok(mediocre.pieces45 >= 3.3 && mediocre.pieces45 <= 4.2, `mediocre pieces by forty five ${mediocre.pieces45}`);
  assert.ok(mediocre.meanRun >= 100 && mediocre.meanRun <= 170, `mediocre mean run ${mediocre.meanRun}`);
  assert.ok(expert.meanRun >= 250 && expert.meanRun <= 420, `expert mean run ${expert.meanRun}`);
  assert.ok(expert.perfectShare >= 0.80 && expert.perfectShare <= 0.92, `expert perfect share ${expert.perfectShare}`);
  assert.ok(mediocre.perfectShare >= 0.20 && mediocre.perfectShare <= 0.35, `mediocre perfect share ${mediocre.perfectShare}`);
  assert.ok(expert.beadHitRate >= 0.45 && expert.beadHitRate <= 0.63, `expert bead hit rate ${expert.beadHitRate}`);
  assert.ok(mediocre.beadHitRate >= 0.20 && mediocre.beadHitRate <= 0.35, `mediocre bead hit rate ${mediocre.beadHitRate}`);
  assert.ok(metrics.meanRatio >= 2.5 && metrics.meanRatio <= 3.5, `mean ratio ${metrics.meanRatio}`);
  assert.ok(metrics.medianRatio >= 2.5 && metrics.medianRatio <= 3.5, `median ratio ${metrics.medianRatio}`);
});

test('oracle finishes six hundred seconds with zero breaks on probe and shipped seeds', { skip: !enabled, timeout: 120000 }, () => {
  const probeSeeds = Array.from({ length: 12 }, (_, i) => 1000 + i);
  const shippedSeeds = Array.from({ length: 12 }, (_, i) => CFG.SEED_BASE + i);
  for (const seed of [...probeSeeds, ...shippedSeeds]) {
    const run = runBotGame('oracle', seed, { capSeconds: 600 });
    assert.equal(run.broken, 0, `oracle seed ${seed} broke ${run.broken} times`);
    assert.equal(run.state.mode === 'RESULTS', false, `oracle seed ${seed} reached results`);
  }
});
