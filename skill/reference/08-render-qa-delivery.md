# Machine, project, render, QA, encode, delivery

## Contents

0. [The machine](#0-the-machine-read-before-any-heavy-step)
1. [New project](#1-new-project)
2. [Render](#2-render) (and [rendering in the cloud](#rendering-in-the-cloud))
3. [Cutting a segment without re-rendering](#3-cutting-a-segment-without-re-rendering-frame-reuse)
4. [QA](#4-qa-always-before-anyone-sees-it)
5. [Critique and fix](#5-critique-and-fix)
6. [Encode](#6-encode)
7. [Deliver](#7-deliver)
8. [Timing reference](#8-timing-reference)

Paths: `SKILL=~/.claude/skills/stopframe`, `PROJ` = your film folder, `PY=${STOPFRAME_PY:-python3}`.

## 0. The machine (read before any heavy step)

- **Size the work to the RAM.** On an 8 GB machine:
  - never run Docker/Colima above 2 GB;
  - use at most 6 render workers;
  - never render alongside other heavy sessions;
  - run at most 2 background agents during heavy work.
  - One 8 GB machine crashed with 7 sessions running at once.
- **Disk.** A 60 fps film needs about 1 GB of JPEG frames per minute. A 15-minute film had 55,347 frames, about 14 to 16 GB, plus a 2.2 to 2.6 GB master. Check `df -h` before a full render.
  - The disk once filled mid-build (115 MB left) and stalled a builder.
  - Free space by deleting **rejected** cuts' frames, and ask the director first.
  - Never delete a frames folder that another folder symlinks into (§3).
- **Durable storage.** Build in a folder you own (for example `~/films/<film>/`), never in a session scratchpad or temp dir. That includes checker evidence (OCR dumps, transcripts): put it in `PROJ/work/`. Then re-run the build from the durable copy and prove it bit-identical.
- **Long jobs run in the background.** An agent's foreground shell is killed at its time limit: one 60 fps render died that way at 23,000 of 59,000 frames. Start renders and encodes in the background with a long timeout, and resume with `--skip-existing`.
- **Never run a destructive script "as a test"** on the director's live apps.

## 1. New project

```bash
python3 $SKILL/scripts/new_project.py ~/films/acme-film --name "Acme Robotics film" --fps 60
```

It creates (and never overwrites without `--force`):

```
PROJ/project.json         name, fps, 1920x1080, python, env (the keys file), voice_id, skill path
                          optional: "transcripts", "whisper_prompt", "whisper_prompt_rap", "tts_speed"
PROJ/audio/               build.py, build_narration.py, lyrics.py, display.py, emph.py (a worked example)
PROJ/sources/             raw/, recordings/, clips/; you add clips.json, transcripts/, QUOTES.md
PROJ/sfx/                 the SFX library
PROJ/web/                 index.html, film.config.js, engine.js, common.js, kit.js, shotkit.js, ui.css, harness.html,
                          clips.config.js, film_clips.js, film_example.js, components/, FILM-BRIEF.md, assets/,
                          and a 16 s DEMO data.js + timeline.json that the audio build overwrites
PROJ/out/                 the mp4s, sheets/, harness/   (keep only what is being sent; move the rest to out/_superseded/)
PROJ/work/                scratch for reviews, checks, fixes
```

Render, QA, encode, music, voice and source tools are **not** copied: run them from `$SKILL/scripts/...`.

- Check the scaffold: `python3 $SKILL/scripts/render/render.py --proj PROJ --times 1,4,7,9,12,15`.
- **Source screenshots** (the web pages a film shows, for example a client's old and new home page): `python3 $SKILL/scripts/sources/capture.py --proj PROJ --url new_home=https://... --url old_home=https://... --devices desk,mob --strips`.
  - It writes `sources/shots/<key>_<desk|mob>_{fold,full}.png`, `<key>_<tag>_stripNN.png` (real scroll screenshots, sticky headers as a viewer sees them), `<key>_text.txt`, `<key>_meta.json` (background, colours, fonts, images, height) and a `shots.json` manifest. Old files are moved aside, never deleted.
  - It only fetches public http/https pages (an SSRF guard). A dev site on this machine or the LAN needs `--allow-private`.
  - A page that downloads a lot (videos) can be cut at the byte cap; check `truncated` in the meta. Cookie banners depend on the region the capture runs from.
- `--update-core` refreshes only the engine files.
- **Python:** the audio env (`$STOPFRAME_PY`) needs librosa, soundfile, scipy, demucs, torch and torchaudio. The render and source tools need playwright (with its Chromium) and Pillow. Local whisper uses mlx-whisper on Apple silicon.
- **Keys:** env vars, or the file named by `STOPFRAME_ENV` (default `~/.config/stopframe/.env`). Never commit it.

## 2. Render

**60 fps, always, for anything the director or the client will judge.** A director's rule: 60 fps only, with no quality loss and no animation loss.

- Set `"fps": 60` in `project.json`, or pass `--fps 60`.
- A 15 fps preview was judged as the film and rejected: "The FPS is very bad. It's not very smooth." If you show a fast preview, say first that it is a low-fps motion check. Better: render the section at 60 fps.

```bash
R="python3 $SKILL/scripts/render/render.py --proj PROJ --fps 60"
$R --workers 6                              # full film -> web/frames/f00000.jpg…  (run in the background)
$R --workers 6 --skip-existing              # resume a killed render
$R --film b --times 80,80.5,81              # one part (+ captions) -> web/frames_b/
$R --times 52,52.25,52.5                    # all scenes + clips -> web/frames_check/
$R --frames 1642,3000-3060                  # exact frames (t = i/fps), patched into web/frames after a scene fix
$R --start 49597 --end 56832 --workers 2    # render a tail range in parallel with the main range
$R --strict                                 # exit 1 on any JS error
```

- **Time.** One headless Chrome per core gives about 10 frames a second on an 8-core laptop. 60 fps costs exactly 2x 30 fps.
  - 49,597 frames took about 85 min.
  - A 15-minute film at 60 fps is about 1.5 h of frames plus 15 to 30 min of encode.
  - Frames are about 85% of the time and the encode about 15%.
- **Hung frames.** The renderer retries a frame 4 times: it relaunches Chromium, with a 90 s screenshot timeout. One stuck frame (memory pressure) used to kill a whole run. A frame that fails 4 times stops the worker: re-run with `--skip-existing`.
- **JS errors** print as `ERR <worker> [...]`.
  - `scene build 320.407: word? signed in o3` means a scene anchored on a word the script no longer has. The scene renders **nothing**, silently. It got through to delivered films twice.
  - After every script or narration change, grep the scene files for `WT`/`LID` on the changed ids, and render with `--strict`.
- **Split work to save wall time.**
  - Render the locked range on most workers while an agent fixes the last shots, then render the tail on 2 workers.
  - Re-render only fixed shots with `--frames` or `--start --end` straight into the frames folder; the encode picks them up.

### Rendering in the cloud

Long films render best on a cloud renderer: many workers render and encode chunks in parallel, and a stitcher joins them. A 15-minute film that takes about 1.5 h on a laptop can take minutes. This repo renders locally; any cloud renderer that seeks the page frame by frame works the same way, as long as it follows the rules below.

- **Never mix frames from two machines in one frames folder.** Fonts rasterise differently on Linux and macOS (about 27.6 dB PSNR on the same content, visible in a dissolve). Patch a cloud-rendered film in the cloud, and a local render locally.
- Judge a cloud-rendered film from stills made by the same renderer, not from local stills.
- If you stitch encoded chunks yourself, never concatenate raw `.h264` chunks: remuxing the raw stream once dropped 2 frames and mistimed the rest. Use MPEG-TS chunks with `-output_ts_offset`, and rebase with `-bsf:v setts=pts=PTS-STARTPTS:dts=DTS-STARTPTS`.

## 3. Cutting a segment without re-rendering (frame reuse)

A director once cut their own opening from a finished 15-minute film with no re-render. The new folder is a view onto the original frames:

1. **Frames before the cut:** symlinks to the original.
2. **The join:** about 23 new frames that blend the last kept frame before the cut into the first kept frame after it, with a cross-fade or a match dissolve.
3. **Frames after the cut:** symlinks to the originals, renumbered down by the cut length (for example 1,485 frames = 24.75 s at 60 fps).
4. **Audio:** cut and rejoin `final_mix.wav` at the same times with `atrim` + `afade` + `adelay` + `amix` → `final_mix_cut.wav`.
5. Encode from the new frames folder with the new mix.

Make the cut after the last spoken word of the outgoing clip, and land it on a section start, so music and narration stay in sync.

Re-rendering frames in the original folder updates the cut automatically. **Never delete the original frames folder** while the cut exists. One film's master was deleted, and it can now only be rebuilt from the two frame folders.

## 4. QA (always, before anyone sees it)

- `python3 $SKILL/scripts/render/qa.py --proj PROJ` flags EMPTY (ink < 1.5%) and STILL (a hold ≥ .75 s) at .25 s steps. Expected flags are only the first second, single transition frames and the fade-out. Never loosen it.
  - **Without a full render:** `render.py --proj PROJ --qa-sample` renders a 4 fps sample into `PROJ/work/qa4/` (file k = film time k/4 s; at 60 fps exactly frame 15k). Then run `qa.py PROJ/work/qa4 4`. Same thresholds, same flags as on a full render.
- **Contact sheets.** Look at every one with Read:

  ```bash
  S="python3 $SKILL/scripts/render/sheets.py --proj PROJ"
  $S --start 0 --end <TL.duration> --fps 1 --per 60 --cols 10 --tile 192x108
  $S --start 142 --end 143 --fps 60 --fresh
  ```

- **Critique review pack** (`09-critique-loop.md` §2): 1 fps sheets and 2 s stills cut from the share mp4.
- **Seam pass:** every part boundary and clip edge at .1 s steps (`sheets.py --start <s−.3> --end <s+.5> --fps 10 --fresh` per seam). This is where double exposure and blank paper frames hide.
- **Edges:** look for text clipped at the frame edge, outside the 96 px title-safe margin, or under the caption pill. Probe the live DOM for text boxes that cross those lines (this skill has no edge scanner yet; `textscan.py` shows the pattern). One edge scan caught a company name, a dollar figure and a heading cut off in a final cut.
- **Wrong data on screen:** `python3 $SKILL/scripts/render/textscan.py --proj PROJ --deny "a,b"` (`--no-default` to drop the built-in deny list). It probes the live DOM in one Chromium (1 to 5 min), with no screenshots.
  - `--deny` splits on commas, so "1,200"-style numbers need a separate whole-string grep of `--dump`.
  - Keep deny lists for vendors, people's names and private numbers.
- **Audio:** the build's QA printout (`05-audio-build-and-mix.md` §9). Whisper the final mix (`$SKILL/scripts/sources/transcribe.py`, or `local_tx.py`): missing stretches mean masking.
- **The share file must match the master:** SSIM ≥ .975, and an identical transcript.
- **Gate scans stop the build.** A script that pipes a scan through `| tail` hides its exit code: one film encoded after a scan printed "3 FAIL". Use `set -o pipefail`.
- **Frame 0 shows a title,** so a messaging-app or link thumbnail is never blank.
- The 12 checks before anyone sees a cut are in `01-principles.md` §10.

## 5. Critique and fix

- Use the lens loop in `09-critique-loop.md`, run once on the whole film after section A is perfected and the rest is built.
- The older finder → verifier audit (`workflows/audit.js`, `collect.py`, `fix.js`, `workflows/README.md`) still works. It is heavy (about 20 agents, 30 to 65 min, more with re-runs), so run it only on the director's explicit go.
- Workflows need the user's opt-in (`12-claude-settings.md`). Without it, use the Agent tool, at most 2 at a time on an 8 GB machine.

## 6. Encode

```bash
python3 $SKILL/scripts/render/encode.py --proj PROJ --fps 60 --name <name>-vN                       # out/<name>-vN.mp4 + -share.mp4
python3 $SKILL/scripts/render/encode.py --proj PROJ --fps 60 --name <name>-vN --whatsapp            # + the 720p messaging copy
python3 $SKILL/scripts/render/encode.py --proj PROJ --fps 60 --name <name>-vN --from 140 --to 170   # a range preview
python3 $SKILL/scripts/render/encode.py --proj PROJ --only whatsapp --master out/<name>.mp4          # messaging copy from a master, any length
```

`encode.py` refuses a frame sequence with gaps and warns when video and audio differ by > .1 s. Master and share are encoded from the frames (never share-from-master). The messaging copy comes from the master (a 720p downscale makes generation loss irrelevant). The settings live in one table inside `encode.py` (`X264`, `AAC`, `WA720`). Flags: `--share-profile auto|30|60` (auto = 60 at fps ≥ 50), `--whatsapp`, `--only final|share|whatsapp`, `--master FILE`. Proven settings:

| File | Settings | Size |
|---|---|---|
| Master | `libx264 -preset medium -crf 17 -pix_fmt yuv420p`, AAC 256k, `+faststart` | ~700 MB per 5:40 at 30 fps; 2.2 to 2.6 GB per 15 min at 60 fps |
| Share, 30 fps | `-crf 24 -maxrate 3M -bufsize 6M`, AAC 160k | ~110 MB per 5:40 |
| Share, 60 fps (`share60`) | `-crf 25 -maxrate 6M -bufsize 12M`, AAC 160k | ~272 MB per 15 min |
| Messaging copy (`wa720`, ≤ 16 MB, short films) | 1280×720 **30 fps**, two-pass x264 preset slow, `-b:v v -maxrate 2v -bufsize 4v`, v from a 15.5 MB budget (60 s ≈ 1,841k, 2:34 ≈ 640k), pass 2 retried at 0.9v while > 16,000,000 bytes, AAC 128k, explicit `-frames:v`/`-t` | 14 to 15.5 MB |

- `encode.py` runs one ffmpeg per file (a cloud renderer can encode master and share in one pass from one `split`).
- **ffprobe may report `yuvj420p`** on the JPEG source. That is expected.
- **Encode time is real** (20 to 30 min for 15 min at 60 fps). Put it in the ETA.

## 7. Deliver

Platform choices and limits are in `11-platforms.md` §9.

**Long films: a static web page with HLS** (for example on Vercel).

```bash
mkdir -p site/<slug>/hls
ffmpeg -i out/<name>-share.mp4 -c copy -f hls -hls_time 6 -hls_playlist_type vod \
       -hls_segment_filename site/<slug>/hls/s%04d.ts site/<slug>/hls/index.m3u8
cd site && vercel --prod --yes          # a 15-minute film: about 155 files, 272 MB
```

- **Player:** hls.js `1.5.17` from jsDelivr (`maxBufferLength: 30`), with a fallback to native HLS on Safari/iOS. `controls playsinline preload="metadata"`.
- **Absolute paths only:** `/<slug>/hls/index.m3u8`, `/<slug>/poster.jpg`. A relative path broke on `/<slug>` without a trailing slash.
- **Page:**
  - built in the film's style, with a poster;
  - `og:image` 1200×630 and `og:video`;
  - `robots noindex, nofollow`;
  - "Best watched with sound on";
  - an optional download link to the master.
  - Exclude `.env*` from the deploy (`.vercelignore`).
- **Segments:** with `-c copy` they follow the source keyframes (4 to 10 s, not exactly 6). For even segments, re-encode with forced keyframes every 6 s.
- **Verify in a browser:** 1920×1080, full length, a seek late in the film.
- **Security checkpoint.** A burst of verification traffic from one home IP can trip Vercel's challenge (403 `x-vercel-mitigated: challenge`), and the link preview in a messaging app then comes up blank from that network. Verify lightly, and send the link from another network (mobile data).
- **Never use Vercel Blob for films.** A store was blocked ("Your store is blocked", HTTP 403) once two large films (one about 818 MB) pushed it over the free plan, and the page that pointed at it broke.
- **Never use Google Drive.** A director's note: the client should not have to watch in Drive's player.

**Short films** (report, receipt): the messaging copy as an attachment. Give it a human filename ("Acme Robotics Month 1 Report.mp4"), and send it with the related document (invoice, approval pack).

**Every delivery:**
- Private numbers go only to the decision-maker's private channel, with a note that a team version can be cut. A forwardable short carries none, and the two never go in one message.
- **Nothing goes to the client, by any channel, until the director says yes to that exact message.** Draft it and show it.
- **Keep the master,** or the frames it was made from.
- Tell the director in under 100 words: the length, what changed, what is left for their decision, and the link or file.
- Log the version and any decisions in the project's notes.

## 8. Timing reference

Local render on an 8-core laptop.

| Phase | 5:40 pitch, 30 fps | 15-minute roadmap, 60 fps |
|---|---|---|
| Script + humanize | ~30 min | ~1 h per pass |
| Voice | ~10 min (ElevenLabs) | 131 lines in 12 to 17 batched Gemini requests (quota-bound) |
| Clips | ~30 min | 14 to 22 clips, ~1 h |
| Scenes | 4 builders, ~25 to 40 min | 7 builders for parts 2 to 4, ~1 h, plus checkers |
| Full render | ~6 min | ~85 to 95 min |
| QA sample + sheets | ~1 to 2 min | ~5 min |
| Encode | ~5 min | 15 to 30 min |
| Critique + fix | ~30 + 45 min | ~20 min lenses + ~1 h fix |

Say plainly what can't be compressed: a 60 fps render of 15 minutes is about 1.5 h on a laptop. Give clock-time ETAs split by phase, and update them when a phase finishes.
