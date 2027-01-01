# YouTube Workout V9 timing handoff

Transfer structured V9 routine metadata to an **unsaved** draft in the Fitness
Tracker without copying or opening audio, media, or speech-generation cache.

## 1. Create a local normalized timing file

From `Fitness-Tracker-Workout-Planner/backend`:

```sh
node scripts/importRoutine.js "/path/to/day.v9.json" "/path/to/day_actual_timeline.csv" > day-normalized.json
```

Choose the script JSON and corresponding rendered timeline CSV for the same day
from your own YouTube Workout V9 folder. Do not overwrite either source file.
Use a new output path. The importer returns nonzero on validation errors and
does not generate or access audio, credentials, or remote services. The original
script JSON and renderer CSV are not modified.

A wholly synthetic example is included:

```sh
node scripts/importRoutine.js scripts/fixtures/synthetic.v9.json scripts/fixtures/synthetic_actual_timeline.csv > synthetic-normalized.json
```

The two source file types are intentionally explicit. The V9 adapter accepts
the 30-minute script's `day`, `day_name`, `title`, `subtitle`,
`target_duration_sec`, `blocks` (`start_sec`, `end_sec`, `heading`, `style`,
`summary`) and `cues` (`id`, `start_sec`, `section`, `text`). The matching
actual timeline has columns
`cue_id,section,start,actual_voice_sec,from_cache,billed_header,text`. Its timing
convention is MM:SS.xx or MM:SS.xxx. Cache and billing columns are not exported.

The normalized JSON envelope is schema version 1, source format
`youtube-workout-v9`, exact millisecond times, ordered blocks, original cue
text and rendered voice intervals, a 30-minute planned workout draft, and a
validation summary. An adapter is needed for a different source format or
duration; it is not silently guessed.

## 2. Review in Workout Planner

Start the existing local tracker and log in. In **Workout Planner**, choose
**Import V9 timing export (JSON)** and select the generated file. The browser
validates the export locally and shows block and cue previews; it sends no file
or cue text to the API. Import replaces the unsaved title, description and
duration, clears previous exercise/calorie fields, and makes no database changes.

Select actual exercises from your own tracker exercise library, review the draft
and optional date, and explicitly click Create Workout. The tracker saves its
existing standard planned-workout fields only, not the full timing metadata.
Keep the separate normalized JSON for full cue and timing review. The importer
does not invent exercise-library IDs, completion status or calorie estimates.

## Timing checks and limitations

- The declared 30-minute duration, contiguous positive-duration blocks, ordered
  unique cue IDs, and exact text/section match across the two files are checked.
- Renderer start times must match planned metadata to within 10 ms (the source
  CSV reports hundredths of a second). Positive voice durations must not overlap
  or cross a block/session boundary. All normalized times are integer milliseconds.
- Voice end and remaining time before the declared target describe metadata
  only. They do not prove actual audio length, silence, playback alignment,
  intelligibility, or exercise execution. No media is read.
- Repetition wording stays verbatim in cue text. Numeric mentions such as
  “4 reps” are merely marked as review hints; no rep count is inferred from
  unstructured natural language, and no cadence or suitability is certified.
- The metadata and export are local, user-supplied/untrusted input. Validation
  detects structural inconsistencies, not authenticity. Review the workout and
  cues yourself. This tool is not exercise, medical or physiological advice.
- Importing from the browser does not perform a full original-file comparison:
  that requires running the CLI on the script and renderer CSV. Browser
  validation checks the resulting envelope and timing ranges before prefilling.

`npm test` in backend includes the synthetic parser, timing validation, CLI and
browser data-adapter tests, and the existing CI builds the React frontend.
No proprietary routine text or audio from your private workout repository is
included in this public repository's fixtures.
