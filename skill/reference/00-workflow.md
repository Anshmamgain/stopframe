# The workflow: script, first 30 seconds, feedback, whole film, critique

This is the order every film follows. It exists because building the whole film before the director saw the story, or before one short section was right, wasted days. The order is the director's, not the agent's.

```
1 script ──► 2 first 30 s ──► 3 feedback (repeat 2-3 until yes) ──► 4 whole film ──► 5 critique ──► fix ──► 60 fps render ──► yes ──► deliver
                                    ▲
                     6 Claude settings and 7 ultracode + Opus 5.5 run under all of it
```

## Contents
1. Create the script
2. Build the first 30 seconds
3. Give feedback
4. Build the whole film
5. Run the critique agent
6. Claude settings
7. Ultracode and Opus 5.5
8. After the critique: fix, render, deliver

---

## 1. Create the script

Nothing is built, voiced or scored before the director says yes to the words.

1. **Name the film type and what "yes" means** (`02-brief-and-sources.md`). A pitch, a roadmap, a report, a receipt short, an explainer and a sales film (VSL) are different films. Write it in `FILM-BRIEF.md`.
2. **Collect the sources.** Calls, transcripts, documents, the product, the numbers. Build a quote file of exact words, a truth table, and a do-not-use list (`02-brief-and-sources.md`).
3. **Write one canonical table** before any line: order, dates, prices, names. Every later line is checked against it.
4. **Write the storyboard as text**, section by section: what is said, what is seen, what is heard (`07-storyboard-and-shots.md`). The director reads it and says yes.
5. **Write the script** (`03-story-and-script.md`):
   - teach first; the offer is the end of the lesson;
   - long joined sentences for narration: join thoughts with "because", "but", "so", "and"; the music and the picture turn on the joining word (`01-principles.md` §2);
   - every line true on render day; numbers that survive division;
   - jokes and pauses written into the copy;
   - no em dashes; captions use numerals, spoken text spells numbers.
6. **Humanize it:** a de-slop pass, a humanizer pass with the film's context, then a hand pass for metaphors, reveal pauses, "not X but Y" and verbless lines (`03-story-and-script.md`).
7. **The director reads the full script.** Only then voice it (`04-music-and-voice.md`).

## 2. Build the first 30 seconds

Build section A only: the opening, about 15 to 30 seconds. It sets the bar for every later frame.

1. Voice the section, build its music and SFX, build its audio (`05-audio-build-and-mix.md`). Run `workflows/lines.py` after every audio build.
2. Build the scenes (`06-visual-system.md`, `07-storyboard-and-shots.md`, and `reference/vox/` for the paper look). Study the bar first: the director's reference film, its sheets and its scene code.
3. Render section A **at 60 fps**. Motion is never judged at a lower frame rate.
4. Run QA on it: frame-diff holds, edge scan, text scan, contact sheets (`08-render-qa-delivery.md`).
5. **Show it.** Open the cut for the director before you start anything else.

## 3. Give feedback

1. The director watches and gives notes. Save them verbatim in `NOTES-<date>.md` in the film folder.
2. **Fix only what the director points at.** Do not redesign what they did not mention.
3. Re-render the range, show it again. Repeat steps 2 and 3 until the director says yes.
4. Turn each note into a rule for the rest of the film, in `BUILDERS.md` (for example: "a new layout on a spoken word every 1 to 2 s", "labels are 4 words or fewer"). These rules go to every scene builder.
5. **Section A is now the bar.** It is never rebuilt.

## 4. Build the whole film

1. Voice every remaining line and build the full audio. The audio locks before the pictures: `web/timeline.json`, `web/LINES.txt`.
2. Split the film into 4 or 5 parts at section or clip boundaries. Give every range as **anchors** (word ids, clip ends), never bare seconds.
3. One scene builder per part. Each gets: the updated brief, its storyboard rows, its anchors, the scene rules verbatim, `BUILDERS.md`, and section A as the bar. Run them with `workflows/shots.js` (ultracode) or one Agent per part.
4. Each builder checks its own range at 1 s, then 0.5 s, then targeted 0.1 s renders of cuts and gags. A checker renders the part with clips and captions.
5. Do the seam pass yourself: every hand-off between parts at 0.1 s.
6. Full render at 60 fps, QA, then watch it yourself before anyone else does.

## 5. Run the critique agent

Once per full cut, capped, and only on the director's go (`09-critique-loop.md`).

1. Inputs: 1 fps contact sheets, a still every 2 s, `LINES.txt`, the director's notes verbatim, the brief, the canonical table.
2. Seven lenses, each its own agent: viewer, script, concepts, order, craft, clips, client. About 20 minutes in total.
3. A judge merges them into `CHANGES.md`: a score, at most 25 ranked items, the canonical table, and **what must not change**.
4. With ultracode on, `workflows/audit.js` runs five dimension finders (story, captions, pauses, mix, emphasis) plus one animation and sync auditor per scene file, each followed by a skeptical verifier. `workflows/collect.py` splits the findings for the fixers.
5. Show the director the verdict and the must-fix list in under 100 words. The director decides what gets fixed.

## 6. Claude settings

Set these once, before the first film. Full detail and a copy-paste file: `12-claude-settings.md` and `claude/settings.json` in the repo.

- Model: Opus 5.5 (`claude-opus-5-5`) for the main session.
- Effort: `xhigh` for scripting, building and fixing; `max` for the critique judge if you can afford it.
- Long context: keep the auto-compact window large, because a film session reads many sheets and logs.
- Permissions: allow `ffmpeg`, `ffprobe`, `python3`, `node` and the skill's scripts, so renders and checks do not stop on prompts.
- Keys: in `~/.config/stopframe/.env` (or env vars), never in the project, never printed.

## 7. Ultracode and Opus 5.5

- **Opus 5.5 does the thinking:** story, script, scene code, the critique judge. Use it for the main session and for scene builders.
- **Ultracode lets Claude run multi-agent Workflows.** This skill ships three: `workflows/shots.js` (parallel scene builders), `workflows/audit.js` (critique finders and verifiers), `workflows/fix.js` (parallel fixers with an independent checker).
  - Turn it on for one turn by writing the word `ultracode` in your prompt.
  - Turn it on for the session with `/effort ultracode` (or start with `claude --effort ultracode`).
  - Without it, Claude runs the same prompts one Agent at a time. Slower, same rules.
- **Spend agents where they pay:** parallel scene builds (step 4) and the critique (step 5). Never for step 2 or 3: section A is built in the main session with the director.
- **Dry-run every workflow first:** `node workflows/dryrun.mjs audit.js "$(cat args.json)" --check-paths` checks the script, prints every prompt and checks every path, with no agents spent.
- On a small machine (8 GB), at most 2 background agents during heavy work and at most 6 render workers.

Full detail: `12-claude-settings.md`.

## 8. After the critique: fix, render, deliver

1. Fix in this order: voice and clips, then the audio build, then one fixer per scene part (`workflows/fix.js`), checkers, the seam pass.
2. Grep the anchors on every changed line. Render at 60 fps with `--strict`, resume with `--skip-existing`. Patch only the fixed shots.
3. QA again: holds, edges, text, a transcription check on the final mix. Frame 0 shows a title.
4. Encode a master (CRF 17) and a share copy. Short films also get a 720p copy under 16 MB for chat apps (`08-render-qa-delivery.md`).
5. **Keep the master**, or the frames it was made from.
6. Nothing goes to the client until the director says yes to the exact message.
