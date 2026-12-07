# Film project rules (copy into the film folder as CLAUDE.md)

This folder is one film made with the stopframe skill. Read `~/.claude/skills/stopframe/SKILL.md` first.

- The order is fixed: script, first 30 seconds, feedback until yes, whole film, critique, fix, 60 fps render, delivery.
- Nothing is voiced before the director says yes to the script. Nothing is built past section A before the director says yes to section A.
- Show first. Open the newest cut before you start any new work. Fix only what the director points at.
- Updates stay under 100 words: what is built, what is not, one ask.
- Every edge is anchored to words. Run `workflows/lines.py` after every audio build.
- Judge motion only at 60 fps.
- Keys come from the environment or `~/.config/stopframe/.env`. Never print a key, never copy one into this folder.
- Nothing goes to the client until the director says yes to the exact message.
- Build here, never in a temp folder. Keep the master.
