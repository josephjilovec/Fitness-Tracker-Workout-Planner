#!/usr/bin/env node
// Offline import. JSON goes to stdout; use a new destination file.
const fs = require('node:fs');
const { importV9 } = require('../src/utils/routineImport');

function readBounded(path) {
  const info = fs.statSync(path);
  if (!info.isFile() || info.size > 1_000_000) throw new Error('Input must be a text file at most 1 MB');
  return new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(path));
}

try {
  const [script, timeline, ...extra] = process.argv.slice(2);
  if (!script || !timeline || extra.length) throw new Error('Usage: node scripts/importRoutine.js day.v9.json day_actual_timeline.csv');
  const result = importV9(readBounded(script), readBounded(timeline));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} catch (error) {
  process.stderr.write(`Routine import failed: ${error.message}\n`);
  process.exitCode = 1;
}
