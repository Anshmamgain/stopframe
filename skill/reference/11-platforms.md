# Platforms: what each service does in a film, and how to use it well

A film touches about ten tools. This page says what each one is for, what to watch, and what to do when it fails. Keys live in environment variables or in the file named by `STOPFRAME_ENV` (default `~/.config/stopframe/.env`). Never put a key in a project folder, a script or a commit, and never print one.

## Contents
1. The map
2. Claude Code
3. Narration: Gemini TTS
4. Narration, music and SFX: ElevenLabs
5. Transcription and word timing: OpenAI, local Whisper
6. Meeting clips: tl;dv and other recorders
7. Rendering: Chromium, ffmpeg, the cloud renderer
8. Audio tools: demucs, librosa, the audio env
9. Delivery: where the film goes
10. Costs, quotas and what fails

---

## 1. The map

| Job | Platform | Needed? | Env var |
|---|---|---|---|
| Write, build, critique | Claude Code with Opus 5.5 | Yes | (Claude Code login) |
| Narration (default) | Gemini TTS, voice Iapetus | Yes, or ElevenLabs | `GEMINI_API_KEY` |
| Narration (paid), music, SFX | ElevenLabs | For music and new SFX | `ELEVENLABS_API_KEY` |
| Word timing, quote checks | OpenAI transcription | Yes, or local Whisper | `OPENAI_API_KEY` |
| Meeting clips | tl;dv (or your recorder's export) | Only for films with real calls | `TLDV_API_KEY` |
| Frames | Chromium via Playwright | Yes | none |
| Encode | ffmpeg | Yes | none |
| Stems, analysis | demucs, librosa | For music arranging and take scoring | `STOPFRAME_PY` (the Python that has them) |
| Long renders | The cloud renderer (separate repo) | Optional | see that repo |

`.env.example` in the repo lists every variable the scripts read.

## 2. Claude Code

- **The main session runs Opus 5.5 at `xhigh` effort.** It owns the story, the script, section A and every decision. See `12-claude-settings.md`.
- **Skills load on demand.** Install this one at `~/.claude/skills/stopframe` (the repo's `setup.sh` does it). Ask for a film in plain words; the skill drives the rest.
- **Workflows need ultracode.** `workflows/shots.js`, `audit.js` and `fix.js` run as multi-agent Workflows only when ultracode is on. Otherwise Claude runs the same prompts one Agent at a time.
- **Show cuts in the app.** Open the share copy so the director can watch it without leaving the session.

## 3. Narration: Gemini TTS

- **Default voice: Iapetus**, model `gemini-3.1-flash-tts-preview`, batched (about 1,500 characters or 10 lines per request), then re-tempoed to **1.2x**. Change tempo later from the saved batches with no new API calls (`scripts/voice/gemini_tts.py --from-batches`).
- **The style instruction must never be spoken.** On models that take speech metadata, put it there; otherwise as a prefix the model does not read. The aligner's content check catches a spoken prompt.
- **Free-tier quotas are small and per key, per model.** A 429 that says "quota exceeded" is a daily request cap, not an empty wallet. Read the 429 body. Batch about 10 lines per request, resume the next day, or move to a paid tier. Stay within your provider's terms.
- **Names:** generate 2 or 3 pronunciations of the first line that has a name, and let the director pick.

## 4. Narration, music and SFX: ElevenLabs

- **Narration:** a stock voice with `eleven_multilingual_v2` works when credits are confirmed. Diff the spoken text against the intended text before every call, so unchanged lines are never re-recorded. Keep superseded takes.
- **Music:** `POST /v1/music` with sections. Each section must be 3,000 ms or longer. Keep any intro to 4 bars inside a generation and build longer intros in post. Never put vocal negatives in the global style. Generate several takes, score them, arrange the winner to the picture (`04-music-and-voice.md`).
- **SFX:** `POST /v1/sound-generation` for new sounds (0.5 s or longer). The kit in `assets/sfx/` (dot, tick, whoosh, riser, hit, shimmer, keys, door) covers most films.
- **Check credits before scripting.** A film can need 10,000 characters of narration; one film ran out at 3,000 left.
- **Formats:** TTS returns `mp3_44100_128`; music accepts 192 kbps. Allow 2 concurrent requests, with retries.

## 5. Transcription and word timing: OpenAI, local Whisper

- **Word timing:** `whisper-1` with word timestamps drives captions and anchors. `gpt-4o-transcribe` gives a cleaner reading for quotes.
- **When two models disagree** on a quote, take the reading that is grammatical and matches the original meeting transcript.
- **Score music takes on the separated vocal stem,** never the full mix: Whisper hallucinates the prompt on music.
- **Canonicalise numbers** (words and digits) on both sides before matching lyrics or lines.
- **Offline fallback:** `scripts/sources/local_tx.py` runs a local Whisper (mlx on Apple Silicon) when the API is out.
- **Check every voiced line** before it goes in the build, and the final mix before delivery.

## 6. Meeting clips: tl;dv and other recorders

- `scripts/sources/tldv.py` lists, transcribes and downloads meetings; `cut_clips.py` cuts on exact words; `find_quote.py` checks that a quote really appears.
- **Camera on vs audio only:** build a call table first. On camera: use the video, cropped to the speaker. Audio only: the voice-only layout with the speaker's real photo, labelled "<date> call · audio only".
- **Never one call's audio under another call's picture.**
- **Recorders that export audio only:** their media URLs often expire. Download once, keep the file.
- **Consent:** use a person's clip only if they agreed to be in the film.

## 7. Rendering: Chromium, ffmpeg, the cloud renderer

- **Frames:** every scene is an HTML page with a deterministic `seek(t)`. `scripts/render/render.py` drives headless Chromium through Playwright and writes one JPEG per frame. Same input, same frames.
- **Encode:** `scripts/render/encode.py`: a master at CRF 17, a share copy, and a 720p chat copy under 16 MB for short films.
- **Disk:** about 1 GB of frames per film minute at 60 fps, plus 2 to 3 GB for the master. Check `df -h` first.
- **Long films render best in the cloud.** The Lambda renderer is its own repo (see `08-render-qa-delivery.md`). Never mix frames from two machines in one frames folder: fonts rasterise differently.
- **Web pages the film shows:** `scripts/sources/capture.py` captures desktop and mobile, fold and full page, into `sources/shots/`.

## 8. Audio tools: demucs, librosa, the audio env

- Make one Python environment for audio work (librosa, soundfile, scipy, demucs, torch) and point `STOPFRAME_PY` at its `python`. `setup.sh` can create it.
- **demucs** splits a music take into vocals, drums, bass and other, so the build can loop stems, carve the bed under clips and score vocals.
- `scripts/audio/selftest.py` checks the environment before the first build.
- demucs and torch are heavy. On an 8 GB machine, run them alone.

## 9. Delivery: where the film goes

- **Chat apps:** the 720p copy under 16 MB. For films over about 3 minutes, send a link instead.
- **Long films:** a static HLS page on your own site (hls.js, absolute paths, a poster, `noindex` for private films). Test it in a browser before you send it. File hosts and shared drives either block large files or look cheap.
- **Social:** export the master; let each platform transcode from the best file you have.
- **Keep the master,** or the frames it was made from.
- **Nothing goes to the client** until the director says yes to the exact message.

## 10. Costs, quotas and what fails

| Failure | What it looks like | Fix |
|---|---|---|
| TTS quota | 429 "quota exceeded" | Read the body; batch more lines per request; wait for the reset or use a paid tier. |
| TTS credits | ElevenLabs refuses mid-film | Check credits before scripting; switch to Gemini Iapetus. |
| Spoken style prompt | The narrator reads your instructions | Move the style to metadata or a prefix; rerun the aligner. |
| Short music section | 422 from the music API | Every section 3,000 ms or longer. |
| Hallucinated lyrics | Transcript contains the prompt | Score on the vocal stem. |
| Hung frame | Render stops at one frame | The renderer retries 4 times; resume with `--skip-existing`. |
| Shell time limit | A long render dies at 30 minutes | Run it in the background with a long timeout. |
| Disk full | Render or encode fails late | Budget 1 GB per film minute at 60 fps. |
| Expired media URLs | Clip downloads fail | Download recordings once and keep them. |
