# Brief and sources: context, transcripts, recordings, clips, assets

Everything the film says and shows starts here. Load it all before you write a word.

## Contents

1. [Context to load](#1-context-to-load-always-before-writing-a-word)
2. [tl;dv recordings](#2-tldv-recordings)
3. [Finding the exact moment](#3-finding-the-exact-moment)
4. [Cutting clips](#4-cutting-clips-scriptssourcescut_clipspy)
5. [Real logos](#5-real-logos-wikimedia-commons)
6. [Photos and data, the truth table, the data audit](#6-photos-and-data)
7. [The director on camera](#7-the-director-on-camera-recording-and-preparing-the-takes)

Paths: `SKILL=~/.claude/skills/stopframe`, `PROJ` = your film folder. Keys come from env vars or the file named by `STOPFRAME_ENV` (default `~/.config/stopframe/.env`).

## 1. Context to load (always, before writing a word)

| Source | Where | Use |
|---|---|---|
| Strategy note for this client | your own notes | The argument, the ask, the findings, the no-go list |
| Client facts file | your own notes | Voice, facts, embargo list, private numbers |
| Case file or operations map | your own notes | Every fact cited to a transcript segment |
| Meeting transcripts | `PROJ/sources/transcripts/*.txt` (`[n] mm:ss Speaker: text`) | Quotes, timestamps, stated no-gos |
| tl;dv recordings | the tl;dv API (§2) | Real footage for clips |
| Fireflies calls | the Fireflies API or MCP | The newest calls (one film's latest call existed only in Fireflies). **Audio only, no video.** Download the audio at once: its URLs expire |
| Chat group with the client | read only | Their asks, and their own written words (a line with no audio can go on screen as their message) |
| Social or product data | the platform's API or an export | Real stats for the "what we already did" line |
| Photos | the client's site, their profiles, photos they sent | Real people, buildings, events. Never AI faces |
| Logos | Wikimedia Commons (§5) | Every product named on screen |

### Before writing, build these four files in `PROJ/` (about 20 min, in parallel)

1. **`QUOTES.md`:** every usable line from the client and their team, **verbatim**.
   - Each has a source (`file [n] mm:ss`) and is machine-checked as an exact substring of its transcript. One 15-minute film had 77 quotes, 40 of them core.
   - A line not found in any transcript is not theirs and is never attributed to them. (A line the team "remembered" the client saying was not found, so it was not used.)
2. **Call table:** for each call, the date, the platform, who spoke, and **camera on or audio only** (and from when). It decides each clip's treatment (§4). Example for Acme Robotics:
   - 12 Mar, Fireflies: audio only.
   - 4 Mar, tl;dv: audio until about 23:28 (the CEO was driving), then camera on.
   - 2 Mar, the ops lead: camera off.
3. **`PSYCH.md`:** what the client really wants, line by line, from every call.
   - Run 5 to 6 readers, each capped at about 12 min, plus a synthesis capped at about 6 min. All agents together stay under about 20 min.
   - It catches what reads badly to them. For one client, "foundation first" sounded like "later", and "I don't sleep" worried them instead of impressing them.
4. **Truth table** (§6): what the director wants said, what is true today, what the film will say.

Also:
- Collect the client's **asks from the latest call, numbered and verbatim**.
- Make a **do-not-use list** of passages never to clip: asides naming your own team, two vendors in one breath, private remarks.

## 2. tl;dv recordings

- **Setup:** env keys `TLDV_API_KEY` and `TLDV_BASE_URL` (`https://pasta.tldv.io/v1alpha1`). Header `x-api-key`. **A browser User-Agent is required**: Cloudflare returns error 1010 without it.
- `GET /meetings` lists meetings (paged). `GET /meetings/{id}` returns detail.
- `GET /meetings/{id}/download` answers **302** to a signed download URL (open it with a no-redirect handler and read `Location`).
  - Some recordings allow ffmpeg `-ss` seeking directly on the URL.
  - Others are **streamed without range support** (ffprobe shows about 2 s duration). Download those fully with `curl -A "<UA>"`: 70 to 230 MB per hour of meeting, a few seconds each.
- `/recording` and `/video` return 404. Don't bother.
- Transcript times match video times.
- **Long recordings can die mid-download.** One stopped at about 190 MB four times, with curl exit 92 ("HTTP/2 stream … not closed cleanly"), and the server ignored Range requests.
  - Retry with `curl --http1.1 -A "<UA>"`.
  - `tldv.py` has no HTTP/1.1 fallback yet.

Tool: `$SKILL/scripts/sources/tldv.py` (keys from the project's env file; `--proj`, else the current folder):

```bash
tldv.py list --search "Acme" [--all]                # id, date, minutes, name
tldv.py notes <id>                                  # tl;dv's AI notes with mm:ss: the fastest way to find story beats
tldv.py transcript <id> --name <slug>               # -> PROJ/sources/transcripts/<date>_<slug>.txt ('[n] mm:ss Speaker: text')
                                                    #    + raw .json + .meta.json (meeting id, so find_quote prints a cut command)
tldv.py download <id> --name <alias>                # full mp4 -> PROJ/sources/recordings/<alias>.mp4 (duration verified)
tldv.py cut <alias|id|path> --start 67:15 --dur 45 --name <clip-id>   # -> PROJ/sources/raw/<clip-id>.mp4 (crf 17, aac 192k)
tldv.py cut --batch windows.json                    # [{"name","source","start","dur"}, ...], 5 workers
```

Exit code 2 from `transcript` means tl;dv has none: download the recording and run `transcribe.py` on it.

## 3. Finding the exact moment

1. `$SKILL/scripts/sources/find_quote.py "<phrase>"` searches `PROJ/sources/transcripts/` plus `project.json` `"transcripts"` (a path or a list). `--dir` adds folders, `--speaker Priya` filters, `--top`/`--context` widen. Numbers match in any form ("top ten" = "Top 10"). It prints score, file, `[n]`, mm:ss, speaker, the estimated start of the phrase and a ready `tldv.py cut … --start <mm:ss − 15 s> --dur 45` command.
2. Cut that 45 s window (`tldv.py cut`). Whisper it for exact word times: `transcribe.py sources/raw/<clip-id>.mp4 sources/raw/<clip-id>_tx.json --prompt "<names, brands, jargon>"` (whisper-1 verbose_json, word and segment timestamps; `--ref "<expected text>"` prints word accuracy).
3. **Whisper gotchas:**
   - It can skip quiet or phone-quality speakers entirely: use `--loudnorm --chunk 15` and a neutral prompt ("A sales rep explains when customers send inquiries.").
   - Prompts can leak into the output. A transcript that echoes names from your prompt ("I'm a big fan of Acme Robotics…") is a hallucination: shorten or neutralise the prompt.
   - For a disputed phrase, get a second opinion with `--model gpt-4o-transcribe` (cleaner text, no word times). When the two disagree, take the reading that makes grammatical sense and matches the original tl;dv transcript.
4. Choose the segments: start at the first word of the kept sentence, cut false starts, remove fillers or self-corrections with a jump cut, and end right after the last meaningful word. The segs are **seconds inside the file named by `src`** (the 45 s window), not meeting time.

## 4. Cutting clips (`scripts/sources/cut_clips.py`)

### The treatment rules (decided per clip from the call table)

1. **Where they said it on camera, use their video, never a still.** A director's note: whenever the client speaks, show their video, not their image.
   - If a line exists only as audio, look for the same meaning said on camera in another call, and swap it in. One film swapped 4 of 10 audio-only lines this way.
2. **Never put audio from one call under video from another call**, not even a still of their tile from another day.
   - One film laid a call's audio over a still of the speaker's camera-off tile from a different call: a pink letter tile, shown 9 times. It read as a placeholder and was killed.
3. **An audio-only clip gets the speaker's real portrait,** labelled with the truth: "<date> call · audio only".
   - It also gets a waveform from the clip's **real** RMS, and a slow 2% push.
   - Use two layouts in alternation (photo card left, or quote full-screen over the dimmed photo), so 14 quotes don't share one look.
   - Use their **current** photo. A report film was caught with an outdated stage photo.
   - Scene spec: `06-visual-system.md` §8.
4. **A film that must show no faces** (forwardable, or private calls) gets the voice-only layout for every clip. Keep the extracted frames outside `web/` so they never go out with the film.
5. **Dark footage:** brighten per clip (`GRADE[id]`; a night car clip used ×1.52 = +0.6 EV).
6. **Trim to the point.**
   - About 10 s or less: start on the first word of the kept sentence, jump-cut fillers ("you know", "uh") and long pauses.
   - Cut false starts from the restart. A false start once left a speaker-view frame of the wrong person.
   - Fix reversed splices: segment order must follow the speech order.
   - A cut that hides words is marked on screen with "…", and the quote stays honest.

### The spec

- **`PROJ/sources/clips.json`**, one entry per clip id:

  ```json
  "buy": {"src": "raw/buy.mp4", "segs": [[13.703, 18.123]], "who": "Dana Ortiz", "role": "CEO, Acme Robotics",
          "date": "4 Mar 2026", "text": "I'm not against the number, I just need to know what I get for it.",
          "denoise": false, "prompt": "", "snap_ms": 0, "crop": [968, 70, 302, 530]}
  ```

  `src` is relative to `PROJ/sources/` (or `recordings/<alias>.mp4`, or absolute). Several `segs` are joined in order (jump cuts). `text` is the **verbatim** caption; `who/role/date/text` flow into `TL.clips` and the clip scene. Optional: `denoise` (afftdn, for noisy laptop mics), `prompt` (whisper), `snap_ms` (0 keeps hand-tuned segs exactly), `crop` (for the lag check).
- **Run:** `cut_clips.py [--only buy,ops] [--snap-ms 80] [--no-tx] [--workers 3]`. `cut_clips.py --check [--only buy]` redoes only the speaker check (no cutting, no API).
- **Cut points:** snap each boundary to the quietest 10 ms within ±80 ms, then apply 12 ms fades. Jump cuts are fine: they read as reel editing.
- **Video:** libx264 crf 16, 30 fps, per segment, then concatenated. Frames export as JPEG q3 to `web/assets/clips/<id>/f0001.jpg…`. Clip frames stay at 30 fps in a 60 fps film (each shows for 2 frames). This is proven.
- **Audio chain:**
  - `highpass=100`, `equalizer 300Hz −5dB`, `equalizer 3kHz +3dB`;
  - `afftdn=nr=12:nf=-40` for noisy speakers;
  - `acompressor thr −28dB 2.5:1 8/120ms makeup 2`;
  - `loudnorm I=-16 TP=-9 LRA=7`, writing `sources/clips/<id>_norm.wav` (what the audio build uses).
- Then 16 kHz mono and whisper, writing `sources/clips/<id>.json` word times (these drive the karaoke). It prints word accuracy against `text`. **Below 0.9, the cut misses words or the text is wrong. Fix it before you build on it.**
- **Outputs to look at:** `sources/clips/speaker_check.jpg` (first, middle and last frame per clip: the named speaker must be on screen from frame 1), `first_frames.json` (dark lead-in, layout change > 15, `first_good_frame`), `manifest.json`.
- **Framing (`web/clips.config.js`, `window.CLIPS_CONFIG`):**
  - `crop: {<id>: [x, y, w, h]}`: the speaker's tile in recording px (tl;dv Meet recordings are 1280×720; per-clip sizes go in `size`). Measure it on `web/assets/clips/<id>/f0030.jpg`. A camera-on speaker in a gallery layout **must** have a crop.
  - `video: [ids]` get the camera-on scene. `voice: [ids]` get the voice-only quote-hero layout (camera off, an avatar letter); add them to `avatar` too.
  - `meet: {<id>: '<real meeting title>'}`, `key: {<id>: ['exact', 'caption', 'tokens.']}` (the words that turn accent; copy them from `LINES.txt`, punctuation included), plus `platform` (logo name), `label`, `meetDefault`. The file's header holds a full example.
  - **Speaker-view lag check:** with a crop set, `cut_clips.py --check` correlates the tile in the first 40 frames with a mid-clip tile. A `first_good_frame` other than 1 means the meeting view switched late: move the cut, or hold that frame.

## 5. Real logos (Wikimedia Commons)

Generic icons get rejected. Every product named on screen shows its real logo.

```
search:    https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=<name> logo svg&srnamespace=6&format=json
file url:  https://commons.wikimedia.org/w/api.php?action=query&titles=File:<title>&prop=imageinfo&iiprop=url&format=json
```

- Send a User-Agent with contact details, for example `AcmeFilm/1.0 (you@example.com)`.
- Save logos to `PROJ/web/assets/logos/<name>.svg` and use them as `LG('<name>', h)`.
- A wordmark SVG (some product logos are wordmarks) must be cropped to the icon at small sizes.
- The client's own logo goes in `web/assets/img/` and `film.config.js` `client`.
- Render a contact sheet of any new logo and look at it before you use it.

## 6. Photos and data

- Use real photos only: team, building, events. Before you use a site screenshot, check it for rows of vendor logos.
- Shoot the web pages a film shows with `$SKILL/scripts/sources/capture.py` (desktop and mobile, fold and full page, scroll strips; see `08-render-qa-delivery.md` §1).
- Platform stats come from the platform's API or an export. Keep per-day values, so charts are real.
- A world map plots only the countries the client really serves.
- Extra data files are not in the skill. Write your own `window.X = {...}` file into `PROJ/web/` and list it in `film.config.js` `data`, so it loads right after `data.js`.
- **Whisper fallback:** when the OpenAI API returns 429 (no credit), use local whisper with word times: `$SKILL/scripts/sources/local_tx.py --proj PROJ` (mlx `whisper-large-v3-turbo` on Apple silicon).

### The truth table and the data audit (before any number goes on screen)

- **Truth table** (`PROJ/facts/FACTS.md`), three columns: what the director wants said | what is true today | what the film will say.
  - Example: "fully autonomous" became "runs a shift on its own; a person signs off each new route".
  - Example: "live from 1 April" was not true on render day, so it was not said.
- **Truth gates with ready alternates.**
  - Each claim that depends on something happening by render day (a system live, a record verified) gets a gate and a pre-written alternate line.
  - In one film the "system live" gate failed, so the alternates went out. Nothing on screen says sent, liked or live unless it happened.
- **Audit the data source itself, not just the arithmetic.**
  - One brand workbook had matched about 22 to 26% of vendors to the wrong LinkedIn companies: a short vendor name had matched a bigger company with a similar name.
  - Rule: a match is suspect when its LinkedIn industry is not the client's sector, or the page name does not start with the vendor name as a whole word.
  - The corrected total was about 28% lower. The wrong number had already been sent, so a written correction went out.
- **One source-of-truth JSON per fact set** (schedule, counts) feeds the film, the PDF, the run-sheet and the messages. The builder stops on any mismatch. One film contradicted a PDF sent the same day; re-check the film whenever a sibling document changes.
- **Never style a number you computed as a platform's analytics.** Use your own label, with date and method ("counted 29 Sep · each post's own counter"). No platform logo on your numbers.
- **Absolute dates only** on screen. "16 days ago" is wrong by the day someone watches it.
- **Label numbers exactly as sourced.** A headcount is not a customer count. Never nest numbers the client gave separately, and never invent a split between them.

## 7. The director on camera: recording and preparing the takes

The director's own face is the strongest trust signal in a film otherwise voiced by a narrator. One director asked to record a clip because the fully narrated film "looks completely AI-generated". Another film ran 16 minutes with no human from the sender's side, and a narrator answered the client's biggest trust question over empty cards. Keep it short.

- **Script.** The director decides what they say. Give them talking points with evidence, not a speech.
  - 50 to 60 words in total. 100 at most.
  - Only at the start (setting the stage) and the close.
  - An example close for Acme: "I'll be on every weekly call for the first 90 days. See you on day one."
- **Placement is the director's decision, per film.** Offer it; never assume.
  - In one film the opening take, shown full-frame, was cut: the director said it looked very bad and asked to remove it.
  - The close was kept as a framed card with visual overlays and captions, not full-screen.
- **Recording tips to send:**
  - chest-up, soft light in front at 45°, exposure and white balance locked;
  - 4K at 30 or 60 fps, and 10 s of room tone;
  - several takes of each part.
- **Pick the take.**
  - Get whisper word times for every take, and mark pauses over .35 s.
  - Make a contact sheet of face frames.
  - Cut from the cleanest take: start after "Okay,", stop before any slip, end on a natural smile, before repeated words.
  - **Show the director the cut clips before they go into the film.** No one wants to find a stumble in the final cut.
- **Flip and master.** Laptop camera apps (Photo Booth, for one) record mirrored. The exact chain:

  ```bash
  ffmpeg -i take.mov -ss <in> -to <out> \
    -vf "hflip,crop=1620:911:0:40,scale=1920:1080:flags=lanczos,eq=brightness=0.025:contrast=1.04:saturation=1.04" \
    -af "highpass=f=85,afftdn=nf=-28:nr=10:tn=1,equalizer=f=220:t=q:w=1.2:g=-3,equalizer=f=3500:t=q:w=1.4:g=2.5,highshelf=f=9000:g=1.5,\
  deesser=i=0.35,acompressor=threshold=-21dB:ratio=3:attack=6:release=90:makeup=3,loudnorm=I=-16:TP=-1.5:LRA=9:<pass-1 measured values>:linear=true" \
    -c:v libx264 -crf 16 -preset slow -r 30 -c:a pcm_s16le director_A.mov
  ```

  - Run loudnorm in two passes: measure, then apply with `linear=true`.
  - The −16 LUFS result sits level with the narration after the build's auto-level.
  - Replace the clip's `sources/clips/<id>_norm.wav` with the mastered audio. To the audio build it is an ordinary clip.
- **Before the takes arrive,** keep the film moving with a slate placeholder clip. Give it digital silence, not room tone: loudnorm would pump room tone up to −16 LUFS.
- **Show it in a framed card with captions, never full-frame:** `06-visual-system.md` §8.
