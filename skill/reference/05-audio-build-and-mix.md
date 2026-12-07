# Audio build and mix: arrangement → tightening → mix → punchlines → master → timeline

## Contents

0. [Running it](#0-running-it)
1. [Inputs](#1-inputs)
2. [Beat grid and vocal activity](#2-beat-grid-and-vocal-activity)
3. [Arrangement and the DSL](#3-arrangement-the-only-part-you-write-per-film)
4. [Narration and clip placement](#4-narration-and-clip-placement)
5. [Words and captions](#5-words-and-captions)
6. [The mix](#6-the-mix)
7. [Punchline ops](#7-punchline-ops-emphpy-entries-line-frm-to-ops-cap-vis-big-hit_at)
8. [Master](#8-master)
9. [Audio QA](#9-audio-qa-print-it-every-build)
10. [The fixed call order](#10-the-fixed-call-order-generic-tail-of-buildpy)
11. [Narrated film: `build_narration.py`](#11-narrated-film-no-rap-build_narrationpy)
12. [What the narrated films added](#12-what-the-narrated-films-added-not-in-filmaudiopy-yet)

The entry point is `PROJ/audio/build.py` (from `template/audio/build.py`). It imports `scripts/audio/filmaudio.py`. One run (about 2 min) writes:

- `web/final_mix.wav` and `.m4a`;
- `web/timeline.json`: lines with word times and caption tokens, clips, sections, emph;
- `web/data.js`: TL plus AU (beats, bars, rms, low, bands at 30 fps), which drives every scene.

It is deterministic. The original pipeline rebuilt its reference rap film bit-identical, and so does the template (`scripts/audio/selftest.py`).

## 0. Running it

```bash
PY=${STOPFRAME_PY:-python3}           # needs librosa, soundfile, scipy; ffmpeg on PATH
$PY $SKILL/scripts/audio/selftest.py # first build of the day, and after any librosa, numpy, scipy or ffmpeg upgrade:
                                     #   PASS = the reference film, bit for bit (~2 min); SKIP = the reference stems are not installed
$PY PROJ/audio/build.py --map        # print each take's beat map (vocal activity per beat + plan sections), then write block 2
$PY PROJ/audio/build.py              # ~2 min; prints placement, levels, sections and the audio QA (§9)
python3 $SKILL/workflows/lines.py --proj PROJ    # refresh web/LINES.txt after EVERY build (agents plan from it)
```

Flags: `--proj` (default: the current folder if it has `audio/`, else the script's parent), `--out DIR` (default `PROJ/web`; audits and experiments pass a scratch dir so the real `final_mix.wav` is not overwritten), `--work DIR` (about 350 MB of scratch wavs, default `PROJ/audio/_work`), `--emph FILE` (punchline file inside `PROJ/audio/`, default `emph.py`), `--no-qa`.

- **Rap film:** `PROJ/audio/build.py`. **Narrated film** (an explainer, a report, a roadmap): `PROJ/audio/build_narration.py`. It is the same engine, chains, dynamics, punchline ops and master, with an instrumental take, `BODY` sections of narration and clips over looped bars (`loop_bed`), and 3 EDIT HERE blocks. Delete the one you don't use.
- `build.py` has **five EDIT HERE blocks**, and they are the only per-film code: (1) takes, clip ids, sfx names, `INTRO_SEQ`/`OUTRO_SEQ`; (2) the arrangement; (3) narration and clip placement; (4) sfx cues; (5) which lyric sections each part sings (`RAP`). Everything outside the blocks is the proven call order (§10): keep it exactly.
- Out of the box, the blocks hold a worked example of a rap pitch film. Replace them; the example shows every call in use.

## 1. Inputs

- **Stems:** `audio/stems4/htdemucs/<take>/{vocals,drums,bass,other}.wav` for each chosen take, plus `grid.json` (both from `scripts/music/takes.py`).
- **Words:** `audio/<take>_words.json`, whisper on the vocal stem (`takes.py`).
- **Lyrics:** `lyrics.py` (V dict: sung text per section, PART1/PART2 order), `display.py` (D captions with numerals; ND narration display text) and the plans `plan_<part>.json`, whose section durations locate each verse in the source.
- **Narration:** `audio/narr/<id>.mp3` plus alignment json (`scripts/voice/tts.py` or `gemini_tts.py`); one file per ND key.
- **Clips:** `sources/clips/<id>_norm.wav` plus `<id>.json` words (`scripts/sources/cut_clips.py`), and `sources/clips.json` (who, role, date, verbatim text).
- **SFX:** `sfx/<name>.mp3`; the punchline ops need hit, tick and shimmer.
- **Punchlines:** `emph.py` (see §7).

## 2. Beat grid and vocal activity

- `T = 60/BPM` and `phase` come from grid.json. Beat b of a part starts at `phase + b·T`; bar = 4 beats.
- **ACTDB[part][b]** is the vocal RMS dB per beat. **ACT** means > −40 dB.
- **VENV** is a 10 ms vocal envelope used to snap onsets.

## 3. Arrangement (the only part you write per film)

Everything is a list of **beat items**: `{part, beat, g:{vocals,drums,bass,other}, lp, mg, tag}`. Output position is the running sum of beat lengths, with 8 ms crossfades at the joins. A contiguous source reconstructs perfectly, and jumps get crossfaded.

The beat never stops. One early cut lost the beat under spoken lines, and it was rejected. Clips play over a low-passed, ducked bed made from the same take's break bars.

- **Gain presets:**
  - `FULL` is all stems at 1.
  - `INST` has vocals at 0.
  - `BED` is drums .9, bass .8, other .7, vocals 0.
- `lp` is the low-pass blend: 1 = fully filtered at 650 Hz. `mg` is extra music gain.
- **Intro:** loop the take's 4-bar intro in stages to build it up:
  1. other only, lp .75;
  2. plus bass .5, lp .45;
  3. plus drums .3 / bass .8, lp .2;
  4. drums .55, bass 1, lp .05;
  5. INST full.

  Size it to the narration: `bars_needed = ceil((narration + clip + gaps + .9 + .3) / bar)` and `pre = max(4, bars_needed − 12)`, rounded to a multiple of 4. At 4 pre-bars, split them 0–7 / 8–15 so the chord cycle stays intact.
- **Drop:** one bar (`drop` tag). Then the verses.
- **`tight(part, b0, b1)`** walks a source beat range and shortens silent runs:
  - 3+ beats: cut the largest even number, keep ≥ 1 (cutting in 2-beat pairs keeps the backbeat);
  - a 2-beat run inside a verse that is truly silent (< −55 dB): cut both;
  - `keep_lead=True` keeps a leading run.

  **Tighten whole multi-section ranges in one call** (V6..V9 as one range), so the seams merge. Then tag by source ranges with `tagged()`.
- **`clip_bed(part, bars, clip, lead_after)`:** loops the break bars (BED gains, lp 1, mg .5) for L beats, with L = max(4, ceil((off + last_word_end + .38 − lead_after)/T), ceil((off + last_word_end + .12)/T)). The clip starts `CLIP_OFF=.12` s into the bed. `lead_after` = the silent lead beats of the next section (`lead_of`). The bed always outlasts the speaker: one bed returned at full level while the speaker was still talking.
- **Low pads under clip beds** (other .55, bass .35). Never leave drums only: one client clip fell to digital silence in their pauses.
- **Seams between parts or keys:** put a clip there. Its bed takes the next part's break bars with drums, low pads (other .55, bass .35), lp .75. Then a 2-beat `drop2` of the new part.
- **Outro:** INST beats sized to the terms narration (`ceil(narr + gaps + .85)/T`, even), lp .45, then the final hit beats only. End = last item + .6 s, with a 1.0 s fade.
- **Cutting a sung line out:** drop its beats and mute the vocal after a source time inside the last kept beat (`F.cut_vocal_after(src_t)` sets `vcut` on the last added item).

**The arrangement DSL** (`F = fa.Film(...)` in build.py; beat numbers are source beats of a take, read from `--map`: beat = (src_t − phase) / T):

| Call | Does |
|---|---|
| `F.addb(part, beats, g=FULL, lp=0, mg=1, tag='')` | append these source beats with stem gains `g`, low-pass `lp`, music gain `mg`, section `tag` |
| `F.tight(part, b0, b1, keep_lead=False)` → beats | the range with silent runs shortened (rules above) |
| `F.tagged(part, beats, {'V6': (8, 60), 'V5': (60, 120)})` | append FULL beats, tagging each by the source range it falls in (one tightened run across several sections) |
| `F.lead_of(part, beats)` → s | silent lead of a beat list (pass it to `clip_bed`, so the next verse's silence is not doubled) |
| `F.clip_bed(part, (bar_a, bar_b), clip_id, lead_after, g=BED, lp=1., gap=.38)` | the clip bed: loops those source bars (bar = 4 beats), queues the clip `CLIP_OFF` in |
| `F.intro_ramp(part, need_s)` | the pads-to-full intro from the take's first 4 bars, sized to `need_s` |
| `F.loop_bed(part, bars, need_s, g=INST, lp=0, mg=1, tag='', even=4)` | narration bed: loops bars for ≥ `need_s`, rounded to `even` beats |
| `F.cut_vocal_after(src_t)` | silence the vocal of the last item after `src_t` |
| `F.seq_dur(SEQ)` → s | length of a placement sequence `[(key or 'clip:<id>', gap_after)]` (sizes intro/outro beds) |
| `F.layout()` | fixes every item's output offset; call once, after the arrangement |

Section tags: `V*`/`H*` = rap sections (loudness-matched; `V2b` joins `V2`), `clip:<id>` = clip beds (set by `clip_bed`), `intro`, `drop`, `drop2` (+2 dB lifts; captions hide), `outro`, `final`. Tags become `TL.sections`, which scenes read with `sec()`.

## 4. Narration and clip placement

- **tighten_narr:** below −50 dB counts as silence. Keep 40 ms of lead and 60 ms of tail; internal pauses over .25 s become .18 s. Remap the alignment char times. Normalise each line to −20 LUFS. (Untrimmed TTS once left 54 voice gaps: 62 s of dead air, 17% of the film.)
- **Intro:** right-align so it ends .3 s before the drop, starting ≥ .9 s. Gaps are .25 s (.3 after the clip).
- **Outro:** starts .3 s into the outro bed, gaps .25/.25/.45.
- **Ducks are plateaus per run,** never per line (per-line ducks pumped between sentences): intro n1–n4 and n5–n6 at .8; clips at .7 until the last word + .1; outro at .6.
- **SFX at structure points:**
  - hit .6 at the drop and .55 at drop 2;
  - riser held at −14 dB under n6, then swelling;
  - clip start whoosh .3 plus a dot .4 at the clip's first word;
  - clip bed end whoosh .18;
  - section-start whooshes .16.
- **The calls** (blocks 3–4, after `F.layout()`): `F.place_seq(SEQ, t, section)` places narration keys and inline clips back to back from `t` and returns the end time; `F.duck_seq(SEQ, lvl)` makes one duck plateau per run of narration keys; `F.place_clip_events()` places every `clip_bed` clip (duck .7); `F.tag_start(tag)` / `F.tag_dur(tag)` read the layout; `F.narr_end(key)`; `F.sfx(name, t, gain)`; `F.sfx_clip_events()` (whoosh in, dot, soft whoosh out); `F.riser(t, hold_until)`.

## 5. Words and captions

- **Rap alignment:**
  - Match the lyric words to the whisper words per section (with number canonicalisation) and interpolate gaps.
  - Words parked in silent beats move to right after the previous word; durations over 1 s clamp to .45.
  - Snap each line's first word to the source onset (`src_onset`, −36 dB within .6 s).
  - Map source time to output with `src2out` (the item with vocals > 0).
- **Re-time from the rendered vocal:** if a word sits in < −30 dB, move it to the first frame > −28 dB within .9 s. Then snap to the nearest onset (±.2 s for a first word, ±.1 s otherwise), keeping ≥ .06 s from the previous word. Then rebuild the caption tokens. (Whisper had parked words in silence, and captions ran up to 1 s early.)
- **Caption tokens (`caps_w`):** display tokens that match a word anchor on it. The tokens in each gap take the unmatched words in order, so "$200" lights on "two" and "12.5%" on "twelve". Never time tokens by character proportion.

## 6. The mix

1. **Buses:** VX (rap vocal), drums, bass, other (separate, so punchlines can gate them), narr, clip, sfx, fx.
2. **Vocal chain (ffmpeg):** `highpass=f=90, equalizer=f=170:w=1.2:g=-3, equalizer=f=400:w=1.4:g=-2, equalizer=f=3600:w=0.9:g=4, highshelf=f=10000:g=2, deesser=i=0.35:m=0.5:f=0.5, acompressor=threshold=-24dB:ratio=3:attack=5:release=80:knee=6:makeup=2`. It fills the 3 to 5 kHz hole where the hi-hats sit and takes out the boom at 160 Hz.
3. **Narration chain:** `highpass=80, eq 220 −4, eq 3000 +2.5, acompressor −30dB 2.5:1 8/120 makeup 2`.
4. **Section vocal matching:** every V*/H* section's vocal to −16 LUFS (K-weighted, `lu.py`), with 50 ms ramps. (One part's take came back 2 to 4 dB quieter.)
5. **Auto-level:** narration to the vocal's active RMS +.5 dB; clips to the vocal's active RMS. A narrated film has no rap vocal, so both level to −19.2 dB, the reference rap vocal's active RMS after its chain (`auto_level(.5, 0, ref_db=-19.2)`). Without it, narration sat 15 dB under the beat and the terms were inaudible.
6. **Music:** stems summed, low-pass blend (lpa smoothed .12 s), then an EQ-carved copy (`eq 3500 −3.5 Q.8, eq 1200 −1.5`) crossfaded in by V.
7. **Voice activity V:** active frames on the vocal, narr and clip buses (70th percentile × .12 threshold, 10 ms frames), 80 ms look-ahead, 200 ms hold, then a one-pole smoother. V rises with a 60 ms time constant (the music ducks fast when a voice starts) and falls with 350 ms (the music comes back slowly in the gaps).
8. **Music gain (dB)** = −1 + (−6 − −1)·V; drops floored at +2. This is what makes the music move with the voice; a flat bed was rejected for "never going up and down".
9. **Sum:** music·mge·duck·bed_gain + vox·emph_gain + narr + clip + sfx + fx. Normalise to a .7 peak.

## 7. Punchline ops (`emph.py` entries: line, frm, to, ops, cap, vis, big, hit_at)

| Op | What it does |
|---|---|
| `vgain` | +2 dB (big) / +1.5 dB on the words (30 ms smoothing). `vgain`, `double` and `throw` process the rap vocal bus only: on a narration line they do nothing (no error) |
| `dropout` | drums and bass out, pads at .55, from the beat at or before the first word to the beat at or after the last word (the "slam") |
| `dropout_all` | everything out: a cappella (for the hardest lines, the price, the final "Say yes") |
| `dropout_word` | the beat cuts exactly on the word (a "switch it off" gag) |
| `tapestop` | music winds down over the beat before the drop-out |
| `double` | two copies of the words, ±9 cents, delayed 16/24 ms, L/R, gain .5 |
| `throw` | the last word band-passed 450–4500 Hz, 4 ping-pong repeats every .75 beat, gain .5 × .42^(k−1) for k = 1…4 |
| `subhit` | hit.mp3 at the slam (.32 big / .25); on narration lines it lands on the first word; `hit_at='t0'` or `'gb'` overrides |
| `tick` / `shimmer` | tick.mp3 (gain .55) / shimmer.mp3 (.3) on the first word |
| `duckbed` / `duckbed_deep` | narration only: bed ×.35 (+ lp .6) / ×.15 under the phrase |

Picture and caption hits come from TL.emph `{line, t0, t1, slam, cap:[{d,t,lvl,line}], vis, big}`. `slam` is the beat at or after the last word (`gb`) when a dropout op is used, else the first word's time. The engine applies punch, flash and shake at the slam, and the caption accent (`06-visual-system.md` §7, §9). The entry format is in `03-story-and-script.md` §8 and the header of `template/audio/emph.py`.

## 8. Master

The chain runs: `acompressor thr −16 1.5:1 30/200 knee 8`, then `alimiter limit .84`, then **two-pass loudnorm** (measure, then `linear=true`) to **−14 LUFS integrated, −1.5 dBTP**. Then AAC 256k for the m4a.

**Never use single-pass loudnorm on the whole film.** It rides the gain ±15 dB, flattens the drops and buries narration.

## 9. Audio QA (print it every build)

- **Alignment:** coverage per section (target ≥ .95), and a **LOST** list of sung words that fell into removed beats. It must be empty except lines you cut on purpose. (A word once ran into a removed break bar and was cut off.)
- **Gaps:** voice gaps over .8 s (only the drop should be > 1.6 s), and line overlaps over .12 s.
- **Loudness:** per section. Rap sections within ±.7 LU (the reference: −13.4 to −14.1), drops louder (−11.5), clips around −14 to −16, narration about −14.4.
- **Bus levels** (active RMS), for sanity.

## 10. The fixed call order (generic tail of build.py)

`F.narr_lines(ND)` → `F.rap_lines(part, keys, V, D, plan, words)` per part → `F.clip_lines(clips.json)` → `F.sort_lines()` → `F.render_stems()` → `F.retime_rap()` → `F.resolve_emph(EMPH)` → `F.render_buses()` → `F.clarity()` → `F.match_rap_sections(-16.)` → `F.auto_level(.5, 0)` → `F.punchlines()` → `F.music_mix(('drop', 'drop2'))` → `F.master()` → `F.write_timeline()` → `F.qa_report()`.

The order and the float maths are part of the proven result; `selftest.py` fails if either changes. The narrated build skips `rap_lines`, `retime_rap` and `match_rap_sections`. The chains and every tuned number live in `scripts/audio/filmaudio.py` (`VOX_CHAIN`, `NARR_CHAIN`, `CARVE_CHAIN`, `BUS_CHAIN`, `LOUDNORM`, `FULL/INST/BED`, `INTRO_STAGES/INTRO_BUILD`, `PUNCH_OPS`); `lu.py` is the K-weighted LUFS meter. Change them only with a reason from a director's note, then re-run `selftest.py` and expect FAIL. That is the point: the new sound is no longer the reference.

## 11. Narrated film (no rap): `build_narration.py`

Use it for any film without a rap (an explainer, a report, a roadmap, a short case study). The engine, chains, voice-driven music, punchline ops, master and QA are the same as the rap film; only the arrangement differs. The docstring at the top of `PROJ/audio/build_narration.py` is the manual. The points below are the ones a first narrated film gets wrong.

- **Proven pacing reference.** The template's narrated example builds a 74.5 s film: intro 34.3 s, drop 2.1 s, body B1 18.2 s and B2 12.9 s (narration + one clip each), outro 4.3 s, final hit 2.1 s; 180 narrated words in all. For a 75 s film, that is the shape.
- **The music bed.** The build needs one take's four stems plus its `grid.json` entry; `plan.py` only writes rap plans. Proven and free: an earlier rap take with its vocals off. Link its stems folder into `PROJ/audio/stems4/htdemucs/` and copy its `grid.json` entry. From `--map`, pick body beds from bars with no vocal and a steady groove, and note the beats for the drop and the final hit. A newly generated instrumental is not proven yet: listen to it and get the director's yes before you build on it (the docstring has the recipe).
- **The template's intro is never shorter than 16 bars (34.3 s).** (A later film replaced it with a voice-first cold open, §12.) `intro_ramp()` builds pads → full beat over at least 16 bars, and the intro narration is right-aligned to the drop. A short intro script leaves the start as music alone, and the voice-gap list cannot see it (it starts at the first word). The QA printout flags it as `LEAD-IN <s>` (the reference's first word: 0.98 s). Write about 90 to 110 words of intro plus a 4 to 6 s clip, and end the intro on a narration line (the riser is held down under the last intro item, then swells into the drop).
- **Body sections.** `BODY = [(tag, [(key or 'clip:<id>', gap_after), ...], source bars)]`. Each bed lasts `LEAD .3 + narration + clips + gaps + TAIL .2`, rounded up to 2 beats, so section changes land 0.5 to 1.6 s apart. The QA lists them as voice gaps; that is by design. Anything longer is dead air. Narration gaps are .25 s, .3 s around clips.
- **Clips have no section of their own** (they sit inside `intro`/`B*`), so `sec('clip:<id>')` throws in the scenes. Anchor hand-offs on `clipWin('<id>')` (kit.js), which returns the clip scene's exact window in both kinds of film.
- **Punchlines on narration:** `duckbed`, `duckbed_deep`, `dropout_all` (a cappella), `tick`, `shimmer`, `subhit` (on the word). `vgain`, `double` and `throw` process the rap vocal only and do nothing here. Every `line` in `emph.py` must be a placed key, or the build stops.
- **Levels:** with no rap vocal, narration and clips level to −19.2 dB, `auto_level(.5, 0)`. A rehearsal (3 lines + 1 clip over an instrumental take) mastered to −14.0 LUFS, with sections between −11.7 (drop) and −14.5.

## 12. What the narrated films added (not in `filmaudio.py` yet)

Two narrated films (a 15-minute roadmap and a 2.5-minute report) ran on the same engine with **project-level** overrides. The roadmap used the library engine and master unchanged and overrode only the arrangement. The report overrode the mix in a subclass of `Film`. Copy the override you need, not a whole file.

### Arrangement and pacing (roadmap)

- **Voice-first cold open** instead of the 16-bar `intro_ramp`:
  - pads-only pre-roll (the "other" stem, lp .6) looping bars 0–3;
  - then the last 16 beats INST, low-passed at .35 for the first 8 and .1 after;
  - the first item at music gain .45;
  - `n_in = ceil((.9 + seq + .3) / beat)`.
- **Digest tails** (`DIGEST_TAIL`):
  - .9 to 1.4 s of music after each section's last line, so a big idea lands before the next one starts.
  - Bed = `LEAD .25 + seq + TAIL .12 + DIGEST`, rounded up to even beats.
  - **Spread the slack across the section's gaps** (`spread()`), never leave it at the end. A dropped line once left a 1.6 s hole; spreading made it .45 s gaps.
- **Gaps:** .25 s between narration lines, .3 s around clips. Deliberate digest pauses of .35 to 1.4 s are written into the sequence.
- **Parts:** each new part opens with a `drop<N>` item: 4 beats of INST (bars 16–19), with a hit (−.03 s, gain .55) and a whoosh (−.45 s, gain .22).
- **The director's on-camera clips are ordinary clips** in `CLIP_IDS`. Their `_norm.wav` is replaced with the mastered take (`02-brief-and-sources.md` §7).
- **A shorter intro line on a right-aligned intro leaves music alone at the start.** Widen the gaps (all < .9 s) instead of leaving a lead-in (a receipt short's first word came at 1.31 s).
- **The closing line lands on the music's final hit.**

### Mix (report; each override fixed an audible fault)

| Override | Setting | Fixed |
|---|---|---|
| 32-bit float round trips (`ff()`) | ffmpeg in and out as `pcm_f32le` | The library's 16-bit writes clipped two loud words at the bus input |
| Narration EQ for Marcus (`NARR_V2`) | +5.5 dB @ 1 kHz, −3 dB @ 420 Hz, +2.5 dB @ 3.4 kHz, −3 dB @ 5.8 kHz, +1 dB air shelf, de-esser, 2.5:1 compressor 5/100 ms | A 7 to 8 dB hole at .8 to 1.25 kHz, and sizzle at 5 to 6 kHz |
| Speech-band sidechain | The music's 1 to 5 kHz band held 20 dB under the voice's own 1 to 5 kHz band, cutting at most 12 dB, attack/release 10/150 ms, 80 ms look-ahead, 200 ms hold | Music masking consonants |
| Sibilance gate | The music's 4 to 9 kHz band ducks only inside fricatives (voice −6 dB, at most 12 dB, 3/50 ms) | Hats smearing "s" sounds |
| Music lifts in gaps | Raised-cosine 50 ms lifts in .38 to 1.2 s voice gaps | Flat music under pauses |
| `DRUM_CARVE` | 2.2 kHz −6 dB, blended in by the voice envelope | The snare eating line openers |
| Drum seam fade (`render_stems`) | A drums-only fade over the last 24 → 10 ms before a non-contiguous beat join | "tk" clicks from the next beat's early hit |
| SFX high-pass | 35 Hz on every SFX, 250 Hz on the whoosh | Sub energy pumping the limiter |
| Master | Bus compressor with no limiter → gain to −14 LUFS → 4x-oversampled `alimiter` .79 (−2.05 dBFS) → two-pass loudnorm that **raises an error unless pass 2 reports `linear`** | The library's pass 2 had silently fallen back to dynamic AGC: +9.7 dB on the cold open |
| Clip loudness | Match clips to each other by ear (one call recording got +5.0 dB, plus a +3.6 dB ramp inside it) | A quiet call clip next to a loud voice sample |
| Hand cleanup | Cut ElevenLabs breaths and mouth clicks | Audible breaths in one line |

### Checks (small project scripts, not in this skill yet)

- **Speech-band margin:** find music or SFX within 8 dB of the voice in the speech band. Fix by dipping the music 6 to 8.5 dB there.
- **Bus-level QA:** check the lifts and the per-word margins.
- **Ticks under narration are inaudible** (21 to 23 LU under the voice). Cut them, or let the picture carry the count.
