<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo-dark.svg">
    <img src="brand/logo-light.svg" alt="Stopframe" width="360">
  </picture>
</p>

<h3 align="center">A brief in. A studio-grade film out.</h3>

<p align="center">
  A Claude Code skill that writes, voices, scores and renders narrated films:<br>
  script, voice, music, sound effects, scenes and a frame-exact 60 fps render.
</p>

<p align="center">
  <a href="#set-it-up-in-one-paste"><b>Set it up</b></a> ·
  <a href="#the-results">Results</a> ·
  <a href="#how-a-film-gets-made">How it works</a> ·
  <a href="skill/reference/01-principles.md">Principles</a> ·
  <a href="#faq">FAQ</a>
</p>

<p align="center">
  <img alt="Claude Code skill" src="https://img.shields.io/badge/Claude%20Code-skill-FF5A1F?style=flat">
  <img alt="1920x1080 at 60 fps" src="https://img.shields.io/badge/render-1920x1080%20%C2%B7%2060%20fps-16130F?style=flat">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-16130F?style=flat"></a>
</p>

<p align="center">
  <img src="brand/demo.gif" alt="Ten seconds of a sales film made with Stopframe: a boardroom seen from above in a cut-paper look, CEO and CFO name cards, a sample coach's profile, captions timed to the narrator" width="100%">
  <br>
  <sub>10 seconds of a 3:26 sales film made with Stopframe. <a href="brand/demo.mp4">Watch it with sound</a>.</sub>
</p>

---

## The problem

An agency studio quotes **$3,000 to $8,000 and 2 to 4 weeks** for one animated explainer ([Motion The Agency, 2026](https://www.motiontheagency.com/blog/explainer-video-cost-what-drives-the-price)). A template tool is cheap, but the result looks like a template, and viewers can tell.

## The fix

Stopframe turns Claude Code into the whole studio. You give it a brief and approve each step. It writes the script, voices it, makes the music, places a sound on every cut, builds every scene as code, has a panel of agents critique the cut, and renders it frame by frame.

## The results

| Film | Made in | What happened |
|---|---|---|
| [**Snowball sales film (VSL)**](examples/vsl) · 3:26, cut-paper look | 1 day | **$3,000 in sales on launch day** |
| [**Pitch films for Manish Keshwani**](examples/pitch-film) · a pitch and a 15-minute roadmap | 3 films, Sep to Oct 2026 | A cold "what am I buying?" became **a written counter at $12,000 a month**. The deal did not close in the end. |

## Set it up in one paste

Paste this into Claude Code:

```text
Set up https://github.com/Anshmamgain/stopframe for me.
Clone it, run ./setup.sh, and ask me for my Gemini and OpenAI keys when you need them.
Then read skill/SKILL.md.
```

Or do it by hand:

```bash
git clone https://github.com/Anshmamgain/stopframe.git
cd stopframe && ./setup.sh
```

`setup.sh` checks ffmpeg, node and Python, installs Playwright with Chromium, copies the skill to `~/.claude/skills/stopframe`, and creates `~/.config/stopframe/.env` from [`.env.example`](.env.example). Bring your own keys:

| Key | For | Needed? |
|---|---|---|
| `GEMINI_API_KEY` | Narration (Gemini TTS, voice Iapetus) | Yes |
| `OPENAI_API_KEY` | Word timing and quote checks | Yes, or local Whisper |
| `ELEVENLABS_API_KEY` | Music, new sound effects, paid narration | For music |
| `TLDV_API_KEY` | Clips from recorded calls | Only with real calls |

## Make your first film

```text
Use the stopframe skill. Here is my brief: examples/sample-brief/BRIEF.md.
Start with the script and the storyboard as text, and show me before you voice anything.
```

The [sample brief](examples/sample-brief/BRIEF.md) is a 75-second explainer for a made-up robot company. Swap in your own.

## What it does

- **Writes the script** from your sources, with one table of facts every line is checked against, then de-slops and humanizes it.
- **Voices it** with Gemini Iapetus at 1.2x by default, and checks every line with a transcription model.
- **Makes the music** for the cut: generates takes, scores them on the vocal stem, and arranges the winner to the picture.
- **Puts a sound on every landing**, ducks the music under the voice, and masters to -14 LUFS.
- **Builds every scene as HTML**, in a cut-paper look (paper cut-outs, hard shadows, tape, pen marks, 12 fps stepped landings) or with real software screens.
- **Anchors every cut to a spoken word**, so re-timing the voice never breaks the picture.
- **Critiques the cut** with 7 lenses and a judge, and fixes it with parallel agents.
- **Renders frame-exact** at 1920x1080, 60 fps, then encodes a master, a share copy and a chat-size copy.

## How a film gets made

Seven steps, always in this order. You approve the script, the first 30 seconds and the final cut.

| Step | What happens |
|---|---|
| **1. Script** | Words first. Nothing is voiced before you say yes. |
| **2. First 30 seconds** | Section A, rendered at 60 fps. It becomes the bar for every later frame. |
| **3. Feedback** | You give notes. Claude fixes only what you pointed at, until you say yes. |
| **4. Whole film** | Parallel scene builders, each held to section A. |
| **5. Critique** | 7 lenses and a judge write a ranked list of changes, and what must not change. |
| **6. Claude settings** | Opus 5.5 at `xhigh` effort, render commands allowed, keys unreadable ([settings](claude/settings.json)). |
| **7. Ultracode** | Turn it on (`/effort ultracode`) and the scene builds, audit and fixes run as multi-agent workflows. |

Full detail: [`00-workflow.md`](skill/reference/00-workflow.md) and [`12-claude-settings.md`](skill/reference/12-claude-settings.md).

## The bar

Every rule here exists because a cut was rejected without it. A few of them:

- **A new picture on a spoken word every 1 to 2 seconds.** No hold longer than 0.6 s unless the script plans it.
- **Three layers in every frame**: the ground, a real object, and a signal (a label, a pen mark, a number landing).
- **On-screen text is a label of 4 words or fewer**, never the sentence.
- **The beat never stops**, even under a real clip. Sound effects land on the same word as the picture.
- **Long joined sentences** in the narration. The music and the cut turn on "because", "but" and "so".
- **Only what is true on render day.** Every claim has a source; mock data is labelled.
- **Motion is judged only at 60 fps.**

All of it: [principles](skill/reference/01-principles.md) and [lessons](skill/reference/10-lessons.md).

## What is inside

| Path | What |
|---|---|
| [`skill/SKILL.md`](skill/SKILL.md) | The skill: the order, an 11-phase checklist, commands |
| [`skill/reference/`](skill/reference) | Principles, workflow, lessons, platforms, Claude settings and the deep references |
| [`skill/reference/vox/`](skill/reference/vox) | The cut-paper look: its laws, motion, components and film rules |
| `skill/scripts/` | Sources, voice, music, audio, render, QA and encode |
| `skill/template/` | A new film project: the scene engine and the audio build |
| `skill/workflows/` | Multi-agent workflows: scene builds, audit, fix |
| `skill/kit/` | The paper kit: CSS, JS, fonts and a film demo |
| [`examples/`](examples) | The two films and a sample brief |

## FAQ

**Do I need to know how to code?**
No. You talk to Claude Code in plain words. It writes and edits the scenes itself. You approve the script, the first 30 seconds and the final cut.

**What does a film cost to make?**
Your Claude plan, plus the APIs you choose. Gemini TTS has a free tier; batched at about 10 lines a request, it covers a short film's narration. ElevenLabs is only needed for music and new sound effects.

**How long does it take?**
The Snowball sales film went from a voice-note brief to the final 3:26 cut in one day. Most of the time is your review of the script and the first 30 seconds.

**Can it match my brand?**
Yes. The paper look re-skins with 5 colour tokens ([`look.md`](skill/reference/vox/look.md), part 13). Real software screens keep their own colours.

**What machine do I need?**
A Mac or Linux machine with ffmpeg, node and Python. 8 GB of RAM works: keep to 2 background agents and 6 render workers. Long films render faster on a cloud machine.

**Is it a template?**
No. It is the learnings from many rejected cuts, written as rules and checklists. Every film gets its own story, timing and shots.

**Why do I have to approve each step?**
Because the most expensive mistake is building a whole film on a script nobody signed off. Three short approvals save days.

## License

MIT. Fonts are under the SIL Open Font License ([`skill/assets/fonts/`](skill/assets/fonts), [`brand/fonts/`](brand/fonts)).

---

<p align="center">
  <img src="brand/logo-mark.svg" alt="" width="40"><br>
  <b>Built by <a href="https://anshmamgain.com">Ansh Mamgain</a></b><br>
  <sub>Also by me: <a href="https://github.com/Anshmamgain/inboxkiln">Inboxkiln</a> · <a href="https://github.com/Anshmamgain/alfredos">AlfredOS</a> · <a href="https://github.com/Anshmamgain/firmloop">Firmloop</a></sub>
</p>
