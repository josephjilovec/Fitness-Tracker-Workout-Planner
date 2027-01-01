/** Validate the offline importer envelope before populating an unsaved form.
 * This browser-side check does not authenticate the original source files.
 */
export function readRoutineDraft(plan) {
  const reject = () => { throw new Error('Invalid workout timing export. Re-run the V9 timing importer.'); };
  const ms = n => Number.isSafeInteger(n) && n >= 0 && n <= 1800000;
  const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max;
  if (!plan || plan.schemaVersion !== 1 || plan.sourceFormat !== 'youtube-workout-v9' ||
      plan.targetDurationMs !== 1800000 || plan.workoutDraft?.duration !== 30 ||
      !text(plan.workoutDraft.title, 100) || plan.workoutDraft.title.trim().length < 3 ||
      !text(plan.workoutDraft.description, 500) ||
      !Array.isArray(plan.blocks) || !plan.blocks.length || plan.blocks.length > 2000 ||
      !Array.isArray(plan.cues) || !plan.cues.length || plan.cues.length > 2000) reject();
  let end = 0;
  const blocks = plan.blocks.map(block => {
    if (!block || !ms(block.startMs) || !ms(block.endMs) || block.startMs !== end ||
        block.endMs <= block.startMs || !text(block.heading, 500)) reject();
    end = block.endMs;
    return { startMs: block.startMs, endMs: block.endMs, heading: block.heading };
  });
  if (end !== 1800000) reject();
  const seen = new Set();
  let voiceEnd = 0;
  let lastPlanStart = -1;
  const cues = plan.cues.map(cue => {
    if (!cue || !text(cue.id, 100) || seen.has(cue.id) || !text(cue.text, 4000) ||
        !ms(cue.plannedStartMs) || cue.plannedStartMs <= lastPlanStart ||
        !ms(cue.renderedStartMs) || Math.abs(cue.plannedStartMs - cue.renderedStartMs) > 10 ||
        !ms(cue.voiceDurationMs) || cue.voiceDurationMs <= 0 ||
        !ms(cue.endMs) || cue.endMs !== cue.renderedStartMs + cue.voiceDurationMs ||
        cue.renderedStartMs < voiceEnd ||
        !Number.isInteger(cue.blockIndex) || !blocks[cue.blockIndex] ||
        cue.renderedStartMs < blocks[cue.blockIndex].startMs || cue.endMs > blocks[cue.blockIndex].endMs) reject();
    seen.add(cue.id);
    voiceEnd = cue.endMs;
    lastPlanStart = cue.plannedStartMs;
    return { id: cue.id, text: cue.text, renderedStartMs: cue.renderedStartMs, endMs: cue.endMs };
  });
  return {
    formData: {
      title: plan.workoutDraft.title,
      description: plan.workoutDraft.description,
      duration: '30',
      caloriesBurned: '',
    },
    blocks,
    cues,
  };
}
