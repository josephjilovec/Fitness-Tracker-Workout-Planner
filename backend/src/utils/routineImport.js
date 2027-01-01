/** Offline adapter for V9 timed workout script JSON + renderer timeline CSV.
 * Only metadata and user-authored cue text; does not open or analyze media.
 */
const SCHEMA_VERSION = 1;
const MAX_BYTES = 1_000_000;
const MAX_ROWS = 2000;
const TARGET_MS = 1800 * 1000;

function fail(message) {
  throw new Error(message);
}

function text(value, field, max = 500) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail(`${field} must be nonblank text (max ${max})`);
  return value;
}

function object(value, field) {
  if (!value || Array.isArray(value) || typeof value !== 'object') fail(`${field} must be an object`);
  return value;
}

function millis(seconds, field) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0 || seconds > 1800) {
    fail(`${field} must be numeric seconds in [0,1800]`);
  }
  const ms = Math.round(seconds * 1000);
  if (Math.abs(ms - seconds * 1000) > 1e-6) fail(`${field} exceeds millisecond precision`);
  return ms;
}

function timestamp(value, field) {
  const match = /^(\d{2}):([0-5]\d)\.(\d{2,3})$/.exec(value);
  if (!match) fail(`${field} must be MM:SS.xx or MM:SS.xxx`);
  const ms = (Number(match[1]) * 60 + Number(match[2])) * 1000 + Number(match[3].padEnd(3, '0'));
  if (ms > TARGET_MS) fail(`${field} exceeds target duration`);
  return ms;
}

// Strict, bounded CSV parser: BOM, quoted commas, escaped quotes and CRLF/LF,
// including multiline quoted cue text. No spreadsheet evaluation or execution.
function parseCsv(input) {
  if (typeof input !== 'string' || Buffer.byteLength(input, 'utf8') > MAX_BYTES) fail('Timeline CSV exceeds 1 MB or is not text');
  const source = input.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let state = 'start';
  const pushCell = () => { row.push(cell); cell = ''; state = 'start'; };
  const pushRow = () => {
    pushCell();
    rows.push(row);
    row = [];
    if (rows.length > MAX_ROWS + 1) fail('Timeline CSV contains too many rows');
  };
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (state === 'quoted') {
      if (ch === '"') {
        if (source[i + 1] === '"') { cell += '"'; i += 1; }
        else state = 'closed';
      } else cell += ch;
      continue;
    }
    if (ch === ',') { pushCell(); continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      pushRow();
      continue;
    }
    if (state === 'closed') fail('Unexpected text after closing CSV quote');
    if (ch === '"') {
      if (state !== 'start') fail('Unexpected quote in unquoted CSV field');
      state = 'quoted';
    } else { cell += ch; state = 'unquoted'; }
  }
  if (state === 'quoted') fail('Unterminated quoted CSV field');
  if (row.length || state !== 'start' || cell.length) pushRow();
  return rows;
}

function importV9(scriptJson, timelineCsv) {
  if (typeof scriptJson !== 'string' || Buffer.byteLength(scriptJson, 'utf8') > MAX_BYTES) fail('Routine script exceeds 1 MB or is not text');
  let script;
  try { script = JSON.parse(scriptJson.replace(/^\uFEFF/, '')); } catch { fail('Routine script is not valid JSON'); }
  object(script, 'script');
  if (script.target_duration_sec !== 1800) fail('V9 routines must declare target_duration_sec = 1800');
  const day = text(script.day, 'day', 50);
  const dayName = text(script.day_name, 'day_name', 50);
  const title = text(script.title, 'title', 100);
  if (title.trim().length < 3) fail('Title must contain at least 3 characters');
  const description = text(script.subtitle, 'subtitle', 500);
  if (!Array.isArray(script.blocks) || !script.blocks.length || script.blocks.length > MAX_ROWS) fail('Invalid block list');
  let lastEnd = 0;
  const blocks = script.blocks.map((raw, i) => {
    object(raw, `block ${i + 1}`);
    const startMs = millis(raw.start_sec, 'block start');
    const endMs = millis(raw.end_sec, 'block end');
    if (startMs !== lastEnd || endMs <= startMs) fail('Blocks must form a contiguous, positive-duration sequence');
    lastEnd = endMs;
    return { startMs, endMs, heading: text(raw.heading, 'block heading'), style: text(raw.style, 'block style'), summary: text(raw.summary, 'block summary', 2000) };
  });
  if (lastEnd !== TARGET_MS) fail('Blocks must end at exactly 30 minutes');
  if (!Array.isArray(script.cues) || !script.cues.length || script.cues.length > MAX_ROWS) fail('Invalid cue list');

  const seenIds = new Set();
  let priorStart = -1;
  const planned = script.cues.map((raw) => {
    object(raw, 'cue');
    const id = text(raw.id, 'cue ID', 100);
    if (seenIds.has(id)) fail('Duplicate planned cue ID');
    seenIds.add(id);
    const plannedStartMs = millis(raw.start_sec, 'cue start');
    if (plannedStartMs <= priorStart || plannedStartMs >= TARGET_MS) fail('Planned cues must be strictly ordered inside duration');
    priorStart = plannedStartMs;
    return { id, plannedStartMs, section: text(raw.section, 'cue section', 100), text: text(raw.text, 'cue text', 4000) };
  });

  const [header, ...rows] = parseCsv(timelineCsv);
  const expectedHeader = ['cue_id','section','start','actual_voice_sec','from_cache','billed_header','text'];
  if (!header || header.length !== expectedHeader.length || header.some((v, i) => v !== expectedHeader[i])) fail('Unexpected renderer CSV header (expected V9 actual timeline)');
  if (rows.length !== planned.length) fail('Renderer CSV must contain exactly one row per planned cue');
  let voiceEnd = 0;
  let repCueHintCount = 0;
  const cues = planned.map((cue, index) => {
    const row = rows[index];
    if (row.length !== expectedHeader.length) fail('Malformed renderer CSV row');
    const [id, section, start, duration, , , cueText] = row;
    if (id !== cue.id || section !== cue.section || cueText !== cue.text) fail(`Rendered cue does not match plan at row ${index + 2}`);
    const renderedStartMs = timestamp(start, 'rendered cue start');
    // Renderer format reports hundredths of seconds; allow at most 10 ms difference.
    if (Math.abs(renderedStartMs - cue.plannedStartMs) > 10) fail('Rendered cue start disagrees with plan');
    if (!/^\d+(?:\.\d{1,3})?$/.test(duration)) fail('Rendered voice duration must be decimal seconds');
    const voiceDurationMs = millis(Number(duration), 'rendered voice duration');
    if (voiceDurationMs <= 0) fail('Rendered voice duration must be positive');
    const endMs = renderedStartMs + voiceDurationMs;
    if (renderedStartMs < voiceEnd) fail('Rendered voice cues overlap');
    if (endMs > TARGET_MS) fail('Rendered voice cue exceeds target duration');
    const blockIndex = blocks.findIndex((block) => block.startMs <= renderedStartMs && renderedStartMs < block.endMs);
    if (blockIndex < 0 || endMs > blocks[blockIndex].endMs) fail('Rendered voice cue crosses a block boundary');
    voiceEnd = endMs;
    // A numeric mention is only a review hint; it is not a prescription or a count
    // of completed reps. Text-only counts remain verbatim without inferred values.
    const numericRepMentions = [...cue.text.matchAll(/\b\d+\s+(?:reps?|repetitions?)\b/gi)].map(m => m[0]);
    if (numericRepMentions.length) repCueHintCount += 1;
    return { ...cue, renderedStartMs, voiceDurationMs, endMs, blockIndex, numericRepMentions };
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    sourceFormat: 'youtube-workout-v9',
    sourceDay: day,
    dayName,
    targetDurationMs: TARGET_MS,
    workoutDraft: { title, description, duration: 30 },
    blocks,
    cues,
    validation: {
      cueCount: cues.length, blockCount: blocks.length, finalVoiceEndMs: voiceEnd,
      remainingAfterLastVoiceMs: TARGET_MS - voiceEnd,
      numericRepCueHintCount: repCueHintCount,
      limitations: [
        'Only timing metadata was checked; rendered audio duration and content were not measured.',
        'Numeric rep mentions are unverified review hints. Other repetition cues remain in original text.',
        'No exercises, calories, completion status, or training suitability are inferred.',
      ],
    },
  };
}

module.exports = { importV9, parseCsv };
