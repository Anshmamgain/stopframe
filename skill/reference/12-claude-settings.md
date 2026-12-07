# Claude settings, ultracode and Opus 5.5

How to set up Claude Code so a film comes out at the bar, and where to spend agents.

## Contents
1. The settings file
2. Model and effort per phase
3. Ultracode: what it is and when to use it
4. Agents: how many, for what
5. Prompts that work
6. Usage budget

---

## 1. The settings file

`claude/settings.json` in the repo is a ready file. Merge it into `~/.claude/settings.json` (all projects) or into `<film folder>/.claude/settings.json` (one film).

```json
{
  "model": "claude-opus-5-5",
  "effortLevel": "xhigh",
  "permissions": {
    "allow": ["Bash(ffmpeg *)", "Bash(ffprobe *)", "Bash(python3 *)", "Bash(node *)", "Bash(df -h)", "Bash(du -sh *)",
              "Read(~/.claude/skills/stopframe/**)"],
    "deny":  ["Read(~/.config/stopframe/.env)", "Read(./.env)", "Read(./**/.env)"]
  },
  "modelSettings": { "claude-opus-5-5": { "autoCompactWindow": 1000000 } }
}
```

What each line is for:
- **`model`**: Opus 5.5 writes the story and the scene code. Smaller models write clean code but weaker films.
- **`effortLevel: xhigh`**: the default for every phase. Film work is long chains of small judgments (which word a cut lands on, which layer is missing); more thinking per step pays back.
- **`permissions.allow`**: renders, encodes and checks run many commands. Without these, a 40-minute render stops on a prompt.
- **`permissions.deny`**: Claude never needs to read your keys. The scripts load them.
- **`modelSettings.autoCompactWindow`**: a film session reads contact sheets, timelines and logs. A large window keeps the director's notes and the bar in context. Remove it if your plan or version does not support it.

Also copy `claude/CLAUDE.md` into each film folder. It holds the order and the standing rules, so every new session starts with them.

## 2. Model and effort per phase

| Phase | Model | Effort | Why |
|---|---|---|---|
| 1. Script | Opus 5.5 | xhigh | Story is the hardest part; a weak script cannot be saved by pictures. |
| 2. First 30 seconds | Opus 5.5, main session | xhigh | Section A becomes the bar. Build it with the director, not in a background agent. |
| 3. Feedback loop | Opus 5.5, main session | xhigh | Fix only what the director pointed at; judgment, not volume. |
| 4. Whole film | Opus 5.5 scene builders | xhigh | Each builder must match section A. |
| 5. Critique | Opus 5.5 lenses; Opus 5.5 judge | xhigh; `max` for the judge if budget allows | The judge decides what must change and what must not. |
| Fix | Opus 5.5 fixers | xhigh | Same bar as the builders. |
| Mechanical checks | Any model | low to medium | Grep anchors, run QA scripts, list files. |

Set effort for a session with `/effort xhigh`, or start with `claude --model claude-opus-5-5 --effort xhigh`.

## 3. Ultracode: what it is and when to use it

Ultracode lets Claude run multi-agent **Workflows**: scripts that start many agents in parallel, check each other's work and resume after a crash. This skill ships three:

| Workflow | Phase | What it does |
|---|---|---|
| `workflows/shots.js` | 4. Whole film | One builder per part writes its scene file from the storyboard, then a checker reviews it. A final seam pass covers the hand-offs and a full-film QA scan. |
| `workflows/audit.js` | 5. Critique | Five dimension finders (story, captions, pauses, mix, emphasis) plus one animation and sync auditor per scene file. A skeptical verifier follows each finder. |
| `workflows/fix.js` | Fix | One fixer per scene part, each owning only its own files. Then an independent checker renders the range and fixes what is left. |

**Turn it on:**
- For one turn: write the word `ultracode` in your prompt. Example: "ultracode: run the shots workflow for parts A to E".
- For the whole session: `/effort ultracode`, or start Claude Code with `claude --effort ultracode`. `/effort xhigh` turns it off again.
- Without ultracode, ask for the same thing and Claude runs the same prompts one Agent at a time. Slower, same rules.

**Before you spend agents:**
1. Lock the audio: `web/timeline.json`, `web/LINES.txt` (`workflows/lines.py`).
2. Write the args JSON to `PROJ/work/<workflow>/args.json`. Ranges are anchors, never bare seconds.
3. Dry-run: `node workflows/dryrun.mjs shots.js "$(cat args.json)" --check-paths`. It prints every prompt and checks every path, with no agents spent.
4. Then run it. If the session dies, resume from the run id; finished agents return cached results.

**When not to use it:**
- Steps 1 to 3 (script, section A, feedback). These are a conversation with the director.
- A small fix the director pointed at. Do it in the main session.
- A second full audit when only one thing changed. Limit the audit to the changed dimensions.

## 4. Agents: how many, for what

- **4 or 5 scene parts** for a 3 to 5 minute film, split at section or clip boundaries.
- **On an 8 GB machine:** at most 2 background agents during heavy work, at most 6 render workers, and nothing else heavy at the same time. Seven sessions at once crashed one machine.
- **Shared files stay with the main session:** the engine, kits, the clips config, captions and story text. Parallel fixers own only their own scene files.
- **Every agent gets the bar:** section A's file names, its contact sheets and the scene rules verbatim.
- **Every agent returns evidence:** the sheets it rendered and looked at, not "looks good".

## 5. Prompts that work

- "Make a 3-minute explainer for <product> with the stopframe skill. Start with the brief and the script; show me the script before anything else."
- "Build section A only, render it at 60 fps and open it for me."
- "Here are my notes on section A: <notes>. Fix only these."
- "Section A is the bar. ultracode: build the rest with the shots workflow."
- "ultracode: run the critique on cut 2 and show me the must-fix list in under 100 words."

## 6. Usage budget

- **Show the cut first.** The biggest waste is agents improving something the director has not seen.
- **Run the critique once per full cut,** capped at about 20 minutes. A 7-hour, 20-agent audit loop once changed almost nothing.
- **Re-cut, do not remake.** When the script changes late, lift the scene blocks that still fit and re-anchor them.
- **Render small first:** a sweep at 1 s steps, then 0.5 s, then targeted 0.1 s renders of cuts and gags. Look at every sheet you render; do not render what you will not look at.
