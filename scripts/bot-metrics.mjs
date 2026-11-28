import { runBotGame, runBotSet, summarizeRuns } from '../src/dev/bots.js';
import { CFG } from '../src/config.js';

const seeds = Array.from({ length: 40 }, (_, i) => 1000 + i);
const rows = {};
for (const [label, kind] of [['Beginner', 'novice'], ['Mediocre', 'mediocre'], ['Expert', 'expert']]) {
  rows[label] = summarizeRuns(runBotSet(kind, seeds, 600));
}
const ratioMean = rows.Expert.meanScore / rows.Mediocre.meanScore;
const ratioMedian = rows.Expert.medianScore / rows.Mediocre.medianScore;
const oracle = [];
for (const seed of [...Array.from({ length: 12 }, (_, i) => 1000 + i), ...Array.from({ length: 12 }, (_, i) => CFG.SEED_BASE + i)]) {
  const run = runBotGame('oracle', seed, { capSeconds: 600 });
  oracle.push({ seed, breaks: run.broken, pieces: run.pieces, perfectShare: run.perfectShare, score: run.score, ended: run.ended });
}
console.log(JSON.stringify({ rows, ratioMean, ratioMedian, oracleZeroBreaks: oracle.every((run) => run.breaks === 0), oracle }, null, 2));
