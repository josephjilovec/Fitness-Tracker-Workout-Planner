const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { importV9, parseCsv } = require('../../src/utils/routineImport');

const root = path.resolve(__dirname, '../..');
const scriptPath = path.join(root, 'scripts/fixtures/synthetic.v9.json');
const csvPath = path.join(root, 'scripts/fixtures/synthetic_actual_timeline.csv');
const scriptText = fs.readFileSync(scriptPath, 'utf8');
const csvText = fs.readFileSync(csvPath, 'utf8');
const normalize = () => importV9(scriptText, csvText);
const alterScript = change => { const script = JSON.parse(scriptText); change(script); return JSON.stringify(script); };

describe('Offline V9 workout routine adapter', () => {
  it('imports synthetic script and actual timeline without inventing measurements', () => {
    const result = normalize();
    assert.equal(result.schemaVersion, 1);
    assert.equal(result.targetDurationMs, 1800000);
    assert.deepEqual(result.workoutDraft, {
      title: 'Synthetic timing example',
      description: 'Illustrative text cues only, not an exercise prescription.',
      duration: 30,
    });
    assert.equal(result.cues[0].text, 'Example, "ready".');
    assert.equal(result.cues[1].renderedStartMs, 300250);
    assert.equal(result.cues[1].voiceDurationMs, 4315);
    assert.equal(result.cues[1].endMs, 304565);
    assert.deepEqual(result.cues[1].numericRepMentions, ['4 reps']);
    assert.equal(result.validation.numericRepCueHintCount, 1);
    assert.equal(result.validation.remainingAfterLastVoiceMs, 8000);
    assert.ok(!('caloriesBurned' in result.workoutDraft));
    assert.ok(!('exercises' in result.workoutDraft));
    assert.ok(!('from_cache' in result.cues[0]));
  });
  it('parses BOM, CRLF, quoted commas, multiline fields and escaped quotes', () => {
    assert.deepEqual(parseCsv('\uFEFFa,b\r\n1,"two,\r\nthree ""quoted"""\r\n'), [
      ['a', 'b'], ['1', 'two,\r\nthree "quoted"'],
    ]);
    assert.throws(() => parseCsv('a,"unfinished'), /Unterminated/);
    assert.throws(() => parseCsv('a,"closed"bad'), /Unexpected/);
    assert.throws(() => parseCsv('a,b"bad'), /Unexpected/);
  });
  it('rejects wrong duration, invalid block sequence and out-of-range cue', () => {
    assert.throws(() => importV9(alterScript(s => { s.target_duration_sec=1799; }), csvText), /target_duration_sec/);
    assert.throws(() => importV9(alterScript(s => { s.blocks[1].start_sec=301; }), csvText), /contiguous/);
    assert.throws(() => importV9(alterScript(s => { s.cues[2].start_sec=1800; }), csvText), /ordered/);
  });
  it('rejects missing, reordered, duplicated or different-text renderer rows', () => {
    assert.throws(() => importV9(scriptText, csvText.split('\n').slice(0, -2).join('\n')), /exactly one/);
    assert.throws(() => importV9(scriptText, csvText.replace('cue_2,middle','cue_1,middle')), /does not match/);
    assert.throws(() => importV9(scriptText, csvText.replace('4 reps','5 reps')), /does not match/);
    assert.throws(() => importV9(alterScript(s => { s.cues[1].id=s.cues[0].id; }), csvText), /Duplicate/);
  });
  it('rejects invalid time, voice overlap, and voice outside the block or session', () => {
    assert.throws(() => importV9(scriptText, csvText.replace('05:00.25','05:99.25')), /MM:SS/);
    assert.throws(() => importV9(scriptText, csvText.replace('05:00.25','05:00.35')), /disagrees/);
    assert.throws(() => importV9(scriptText, csvText.replace('3.300','302.000')), /block boundary/);
    assert.throws(() => importV9(scriptText, csvText.replace('2.000','11.000')), /exceeds target/);
    const overlappingPlan = alterScript(s => { s.cues[1].start_sec=1; });
    const overlapCsv = csvText.replace('05:00.25','00:01.00');
    assert.throws(() => importV9(overlappingPlan, overlapCsv), /overlap/);
  });
  it('runs the CLI end-to-end and returns non-zero for bad inputs', () => {
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/importRoutine.js'), scriptPath, csvPath], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), normalize());
    const bad = spawnSync(process.execPath, [path.join(root, 'scripts/importRoutine.js'), csvPath, csvPath], { encoding: 'utf8' });
    assert.notEqual(bad.status, 0);
    assert.equal(bad.stdout, '');
  });
  it('prefills only an unsaved planner draft and verifies normalized timing in browser adapter', async () => {
    const { readRoutineDraft } = await import('../../../frontend/src/utils/routineDraft.mjs');
    const result = normalize();
    const preview = readRoutineDraft(result);
    assert.deepEqual(preview.formData, { ...result.workoutDraft, duration: '30', caloriesBurned: '' });
    assert.equal(preview.cues.length, 3);
    assert.equal(preview.blocks[2].endMs, 1800000);
    result.cues[1].endMs = 99999999;
    assert.throws(() => readRoutineDraft(result), /Invalid workout timing export/);
  });
});
