# stopframe workflows

These are multi-agent Workflow scripts for the three heavy phases of a film:

- **building the scenes** (`shots.js`);
- **auditing a render** (`audit.js`);
- **applying the audit** (`fix.js`).

There are also four small tools around them. All of them come from a real client film, where one audit → fix pass took a cut the client called "slop, unnatural pauses" to one they called "wonderful". The prompts, checklists, verifier instructions and schemas are the ones that ran then. Only the paths and the film-specific facts are now arguments.

> **Opt-in only.** Run these as Workflow scripts only when the user types "ultracode" or asks for a workflow. Otherwise run the same prompts through the Agent tool, one agent per part or dimension.

| File | What it is |
|---|---|
| `shots.js` | Parallel shot builders. Each part writes its own `film_<letter>.js` from a storyboard, then a checker reviews it. A final seam pass covers the hand-offs and a full-film QA scan. |
| `audit.js` | Five dimension finders (story, captions, pauses, mix, emphasis), plus one animation+sync auditor per scene file. Each finder is followed by a skeptical verifier, which drops false findings and adds the ones the finder missed. |
| `fix.js` | One fixer per scene part, each owning only its own files. Then an independent checker renders the range with clips and captions, and fixes what is left. |
| `collect.py` | Rebuilds the audit result from the run journal (partial runs included) and writes it to disk. Then it splits the findings into `fix_<letter>.json` (for `fix.js`), `audio.json` and `shared.json` (for you). |
| `lines.py` | Writes `web/LINES.txt`, the human-readable timeline every agent plans from, using `web/timeline.json`. Run it after every audio build. |
| `dryrun.mjs` | Runs any Workflow script offline with stubbed hooks. It checks meta, phases and the determinism rules, prints every prompt, and can verify that every path in the prompts exists. Run it before spending an hour of agents. |

Paths below use `SKILL=~/.claude/skills/stopframe` and `PROJ=` the project root, e.g. `~/films/acme-explainer`. All scripts assume the `new_project.py` layout: `PROJ/web`, `PROJ/audio`, `PROJ/sources`, `PROJ/sfx`, `PROJ/out`. Scratch files go to `PROJ/work/` by default, never a temp folder.

## The loop, and when to run what

```
audio/build.py ──► lines.py ──► shots.js ──► full render + qa.py ──► audit.js ──► collect.py
                                                                                     │
                   ◄── re-render + qa.py ◄── fix.js  ◄── fix_<letter>.json ◄─────────┤
                   ◄── audio/build.py    ◄── you apply audio.json + shared.json ◄────┘
```

1. **After every audio build:** `python3 $SKILL/workflows/lines.py --proj $PROJ`. The agents also refresh `LINES.txt` themselves when it is stale.
2. **`shots.js`**, once the audio is built (`web/timeline.json`, `data.js`, `final_mix.wav`) and `PROJ/STORYBOARD.md` is written (`reference/07-storyboard-and-shots.md`).
   - Split the film into 4-5 parts at clip boundaries.
   - Give every range as **anchors**, never bare seconds.
3. **Full render + QA:**

   ```
   python3 $SKILL/scripts/render/render.py --proj $PROJ --workers 4
   python3 $SKILL/scripts/render/qa.py $PROJ/web/frames 30
   ```

4. **`audit.js`**, on that fresh render, before the client sees anything.
   - Pass the client's or director's latest notes verbatim in `notes`.
   - Save the args JSON to `PROJ/work/audit/args.json` first. `collect.py --args` reads the parts from it.
5. **`collect.py`**, as soon as the audit returns, or while it is still running, to act on the finder output. See "Reading the results" below.
6. **Apply `audio.json` and `shared.json` yourself**, in the main session and immediately (lesson E6):
   - `audio.json` holds the audio findings: `audio/build.py`, `emph.py`, `lyrics.py`, clip cuts.
   - `shared.json` holds cross-file items: `engine.js`, `kit.js`, `shotkit.js`, `film_clips.js`, `clips.config.js`, `display.py` captions, story/lyric text.
   - Never hand shared files to parallel fixers.
   - Ask the client only questions that change the film: roster, literal promises, private numbers.
7. **`fix.js`** with the `fix_<letter>.json` files.
   - If the audio was re-timed since the audit, pass `retimed`.
   - Then rebuild the audio if it changed, re-render, run `qa.py`, and watch the result yourself.
8. **Optional:** a second `audit.js` limited to the dimensions that changed, e.g. `"dims": ["pauses", "captions"]` with no `film_files`.

## Invocations (Workflow tool)

Pass `args` as a real JSON object, not a string. The examples below use a fictional project, `~/films/acme-explainer`: a 5:40 Acme Robotics film with five scene parts and clips named `budget`, `onboarding`, `ops`, `review` and `close`. Replace every path, range and id with your film's. `scriptPath` must be absolute: expand `~` to your home folder.

### audit.js

```json
{
  "scriptPath": "~/.claude/skills/stopframe/workflows/audit.js",
  "args": {
    "proj": "~/films/acme-explainer",
    "film_files": [
      {"file": "film_a.js", "range": [0, 62]},
      {"file": "film_b.js", "range": [60, 149], "also": "components/chat.js"},
      {"file": "film_c.js", "range": [148, 221], "also": "components/flowgraph.js"},
      {"file": "film_d.js", "range": [219, 293], "also": "components/pricing.js, chat.js"},
      {"file": "film_e.js", "range": [292, 341], "also": "components/results.js"}
    ],
    "video": "out/acme-explainer-v3.mp4",
    "facts": "~/films/acme-explainer/sources/brief.md",
    "brief": "A 5:40 film for <name> (COO of <company>) that explains how Acme Robotics' order desk answers every order within a minute, and asks for a pilot. Narrated intro, beat drop, rap with 5 real meeting clips cut in, terms read by the narrator, end card.",
    "notes": "look for errors and problems: story, animation problems, captions, unnatural pauses (the most)"
  }
}
```

**Arguments:**

| Argument | Meaning | Default |
|---|---|---|
| `proj` | Project root. **Required.** | none |
| `film_files` | One animation+sync auditor per entry. `range` is `[t0, t1]` in seconds, overlapping the neighbours by about 1 s, or an anchor string. `also` adds extra files to that auditor's scope. | none |
| `dims` | Which dimension finders run. | all five |
| `video` | The rendered mp4. | none |
| `frames` | Folder of rendered frames. | `web/frames` |
| `facts` | Source-of-truth doc(s). | `FILM-BRIEF.md` + `sources/` |
| `brief` | One paragraph on what the film is and who it is for. | "What this is" in `FILM-BRIEF.md` |
| `notes` | The reviewer's notes on this cut, verbatim. | none |
| `scratch` | Scratch folder. | `PROJ/work` |
| `skill` | Skill folder. | `~/.claude/skills/stopframe` |
| `render` | Render command. | `python3 SKILL/scripts/render/render.py --proj PROJ` |
| `python` | Python for the audio tools. | `$STOPFRAME_PY`, else `python3` |
| `fps` | Frame rate. | `30` |

**Returns:** `[{key, summary, kept[], missed[], dropped[], unverified[]}]`.

- `unverified` holds findings the verifier never ruled on, because it died or skipped them. Fixers treat them as "verify first".

**Prerequisite:** a full render in `web/frames` that is newer than `timeline.json` and every `film_*.js`. Auditors fall back to rendering what they need, but that is slower.

### fix.js

```json
{
  "scriptPath": "~/.claude/skills/stopframe/workflows/fix.js",
  "args": {
    "proj": "~/films/acme-explainer",
    "retimed": "re-timed from 6:11 to 5:39: pauses cut, lines V1.6/V1.7 REMOVED, clips re-cut",
    "parts": [
      {"letter": "a", "files": "film_a.js", "range": "0 → sec('clip:onboarding').start",
       "findings_file": "work/audit/fix_a.json",
       "extra": "S12 illustrated V1.6/V1.7, which no longer exist: remove it and extend S11 into the onboarding clip."},
      {"letter": "b", "files": ["film_b.js", "components/chat.js"],
       "range": "CLIPBY.onboarding.end → sec('clip:ops').start, excluding the review clip window",
       "findings_file": "work/audit/fix_b.json"},
      {"letter": "c", "files": ["film_c.js", "components/flowgraph.js"],
       "range": "CLIPBY.ops.end → sec('V7').start + .1", "findings_file": "work/audit/fix_c.json"},
      {"letter": "d", "files": ["film_d.js", "components/pricing.js"],
       "range": "sec('V7').start - .1 → sec('clip:close').start", "findings_file": "work/audit/fix_d.json",
       "extra": "film_b also uses UI_ChatDesk mode 'asis': keep that mode working."},
      {"letter": "e", "files": ["film_e.js", "components/results.js"], "range": "CLIPBY.close.end → end of film",
       "findings_file": "work/audit/fix_e.json",
       "extra": "Lines awaiting the client's decision: do NOT change the o2 promise."}
    ]
  }
}
```

**Arguments:**

- `files`: the only files that fixer may edit, as an array or a comma list. `film_<letter>.js` is always added. Two parts may never share a file; the script refuses to start if they do.
- `findings`: instead of `findings_file`, an inline array.
- `frozen`: overrides the default list of files nobody may edit. The default is `engine.js`, `kit.js`, `common.js`, `shotkit.js`, `ui.css`, `index.html`, `film.config.js`, `film_clips.js`, `clips.config.js`, `data.js`/`timeline.json` and the audio.

**Returns:** `[{part, fix, check}]`, the fixer and checker reports.

### shots.js

```json
{
  "scriptPath": "~/.claude/skills/stopframe/workflows/shots.js",
  "args": {
    "proj": "~/films/acme-explainer",
    "brief": "A 5:40 film for <name> ...",
    "parts": [
      {"letter": "a", "range": "0 → sec('clip:onboarding').start", "storyboard": "STORYBOARD.md rows n1-V1.5"},
      {"letter": "b", "range": "CLIPBY.onboarding.end → sec('clip:ops').start (the review clip window stays empty)",
       "storyboard": "STORYBOARD.md rows V2.0-V4.4", "files": ["components/chat.js"]},
      {"letter": "c", "range": "CLIPBY.ops.end → sec('V7').start + .1", "storyboard": "STORYBOARD.md rows H1.0-V5.7"},
      {"letter": "d", "range": "sec('V7').start - .1 → sec('clip:close').start", "storyboard": "STORYBOARD.md rows V7.0-V9.4",
       "files": ["components/crm.js"], "extra": "Build UI_CRM (1760x960) in components/crm.js for V9.3."},
      {"letter": "e", "range": "CLIPBY.close.end → end of film", "storyboard": "STORYBOARD.md rows V10.0-o2"}
    ]
  }
}
```

**The `storyboard` argument** accepts three forms:

- a path, optionally followed by a note (`"STORYBOARD.md rows V2.0-V4.4"`);
- the storyboard text itself;
- a JSON object.

It defaults to `PROJ/STORYBOARD.md`, using the rows inside the part's range.

**Other arguments:**

- `files`: extra files the part owns, such as a new component (array or comma list; `film_<letter>.js` is always owned).
- `seams: false`: skips the final seam pass.

**Phases:**

1. **Prep** (one cheap agent):
   - lists the part files and new components in `web/film.config.js` (or `index.html` in older projects);
   - creates stub files;
   - resolves every anchor range to seconds (lines, clip windows and punchline slams inside it) and hands them to the builders.
2. **Build → Check:** runs per part as a pipeline.
3. **Seams:**
   - checks every part boundary and clip edge at 0.1 s spacing;
   - renders the full film and runs `qa.py`;
   - tiles the film at 1 fps;
   - fixes the hand-offs. It is the only agent editing at that point.

**Returns:** `{prep, parts: [{part, build, check}], seams}`.

## Cost and time (measured on a 6:11 client film)

| Run | Agents | Wall clock | Output tokens | Result |
|---|---|---|---|---|
| `audit.js`: 5 dims + 5 parts on a 6:11 film | 20 (26 with the restarts after a crash) | ~65 min: finders ~35, verifiers ~30 | ~1.6 M, plus ~230 M cache-read input | 190 found: 176 kept, 14 dropped, plus 34 added by the verifiers |
| `fix.js`: 5 parts | 10 | ~48 min | ~0.9 M, plus ~225 M cache-read input | fixed film re-rendered as the next cut |
| `shots.js`: 5 parts (estimate; the builders ran as Agent-tool calls with the same prompts) | 1 + 10 + 1 | ~60-75 min: builders ~25-40, checkers ~15-20, seams ~20 | ~1 M (estimate) | n/a |

**Time drivers:**

- **Frame review.** Every agent looks at contact sheets.
- **Renders.** Keep to 4 render workers (fewer on a machine with 8 GB of RAM); more run out of RAM while other agents render too.

A full 30 fps render of 5:40 takes about 5-6 minutes with 4 workers on a recent laptop.

## Reading the results

- The **Workflow tool result** carries:
  - the return value;
  - the `runId` (`wf_xxxxxxxx-xxx`);
  - the transcript directory `~/.claude/projects/<project-slug>/<session-id>/subagents/workflows/<runId>/`.
- **`journal.jsonl`**, in that directory, has one JSON object per line:
  - `{"type":"launched"}`;
  - `{"type":"started","agentId","label","phase"}` for each agent. Labels are `find:<key>`, `verify:<key>`, `fix:<letter>`, `check:<letter>`, `prep`, `build:<letter>` or `seams`.
  - `{"type":"result","agentId","result"}` for each finished agent. `result` is the schema object, or the agent's text.
  - Join `started` and `result` on `agentId`. A resumed or restarted agent appears twice; the last result wins.
- **`agent-<agentId>.jsonl`** holds each agent's full transcript, including the frames it looked at and the commands it ran. Read it when a finding or report needs checking.
- **`collect.py` does the join and the split:**

  ```
  python3 $SKILL/workflows/collect.py --proj $PROJ --run wf_xxxxxxxx-xxx --args <the audit args saved as JSON>
  #   or: --parts "a:0-62,b:60-149,c:148-221,d:219-293,e:292-341"   or: --result saved_return_value.json
  ```

  It writes these files to `PROJ/work/audit/`:
  - `audit.json`: everything.
  - `fix_<letter>.json`: the input to `fix.js`.
  - `audio.json` and `shared.json`: yours.

  It prints the counts: kept, added, dropped and unverified per dimension, and critical/major/minor per file.

- **Severity:**
  - Fix every `critical` and `major` finding.
  - `minor` findings go to the fixers too; they skip the ones that are wrong or no longer apply, and say so.
  - `--min-severity major` trims the fix files.
- **Resume after a crash or kill:** `Workflow({scriptPath, args, resumeFromRunId: "wf_..."})` with the same args. Finished agents return cached results instantly. The findings are safe on disk once `collect.py` has run.

## Checking a script before running it

```
node $SKILL/workflows/dryrun.mjs $SKILL/workflows/audit.js "$(cat args.json)" --check-paths --ignore $PROJ/work
node $SKILL/workflows/dryrun.mjs $SKILL/workflows/shots.js "$(cat args.json)" --full        # every prompt in full
```

A run prints `DRYRUN OK` when all of the following hold:

- `meta` is a pure literal;
- every phase used is declared;
- no `Date` or `Math.random` is used;
- the script runs to completion with stub agents;
- (with `--check-paths`) every path named in a prompt exists.

Always run it after editing a workflow or when starting a new project layout.

## Rules baked into the prompts (do not strip them when editing)

- **Auditors are read-only.** They write only to `PROJ/work/audit/<label>/`. An audio rebuild inside an audit must pass `--out` and `--work` into scratch, because the defaults overwrite `web/final_mix.wav`.
- **Every finding is concrete:** exact seconds, observed evidence (frame numbers, measured numbers), and an implementable fix naming a file, a scene or an audio operation.
- **Verifiers default to skepticism.** They re-check against the real frames and audio, sharpen the fix, and add what the finder missed.
- **Scene timing comes only from anchors** (`LID`, `WT`, `sec`, `CLIPBY`). Agents grep for bare numbers > 20 before every render.
- **The standing reasons for rejecting a draft** are in every audit context:
  - unnatural pauses (#1);
  - slop animation;
  - vague sentences;
  - fake logos;
  - conveying nothing;
  - music not moving with the voice;
  - unclear sound;
  - punchlines that don't hit.
- **The mix auditor judges against the proven chain:**
  - duck -6/-1 dB;
  - the EQ carve;
  - the vocal chain;
  - vocals at -16 LUFS;
  - two-pass linear loudnorm at -14 LUFS / -1.5 dBTP.

  It must never propose single-pass dynamic loudnorm.
- **One owner per file** in `fix.js` and `shots.js`. Shared files belong to the main session.
