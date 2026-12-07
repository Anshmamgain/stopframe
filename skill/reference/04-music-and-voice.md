# Music and voice: the narrator, the rap, takes, stems, grid, SFX

## Contents

0. [Choose the narrator](#0-choose-the-narrator-the-directors-taste-measured)
1. [Gemini TTS (Iapetus): the proven recipe](#1-gemini-tts-iapetus-the-proven-recipe)
2. [ElevenLabs narration](#2-elevenlabs-narration-scriptsvoicettspy)
3. [Rap music: composition plans](#3-rap-music-composition-plans-scriptsmusicplanpy-generatepy)
4. [Choosing takes](#4-choosing-takes-scriptsmusictakespy)
5. [Sound effects](#5-sound-effects)

Paths: `SKILL=~/.claude/skills/stopframe`, `PY=${STOPFRAME_PY:-python3}`. Keys come from env vars or the file named by `STOPFRAME_ENV` (default `~/.config/stopframe/.env`): `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`. Service limits and costs change: check your plan. See also `11-platforms.md`.

## 0. Choose the narrator (the director's taste, measured)

| | **Gemini Iapetus (default)** | ElevenLabs Marcus |
|---|---|---|
| Why | A director picked it over the others, at 1.2x, and asked that names be said clearly | Approved on earlier films as a "soothing narrator" |
| Cost | Free tier | About 1 credit per character; a 15-min script is about 10,000 credits |
| Limit | On the free tier at the time of writing: about 10 requests a day per model per project, 3 a minute, reset at 00:00 UTC. Check your plan | The plan's monthly credits. Check them before every run |
| Tool | `$SKILL/scripts/voice/gemini_tts.py` | `$SKILL/scripts/voice/tts.py` |
| Proven on | A 15-minute roadmap (131 lines), the quality benchmark | Pitch films, a receipt short, a monthly report |

Rules:

- **Never mix narrators inside one film.** Switching voices partway through sounds mismatched. When a film is re-voiced, re-voice all of it (one roadmap re-voiced its approved part 1 in the new voice too).
- **Never use the director's own voice clone.** One was tried and rejected.
- **Never use the client's voice clone in a film made for them,** even after they approved it for other uses. A client's clone appears only as a quoted sample of a product.
- **Before switching voice or tempo, show the director one line, side by side,** as files they can play: the candidate at normal speed, the candidate at each tempo, and the current voice. Never send samples at an untested tempo. Batch takes sped up 1.3x were rejected outright; the same takes at 1.2x were approved.
- **Names:** voice 2 to 3 pronunciations of each name in the first line, and let the director pick.
- One narrator per film.

## 1. Gemini TTS (Iapetus): the proven recipe

```bash
# run from PROJ; keys = GEMINI_API_KEY from the env or from each --env file
GT=$SKILL/scripts/voice/gemini_tts.py
$PY $GT --lines audio/display.py --var NS --out audio/narr --model gemini-3.1-flash-tts-preview \
        --batch 1500 --tempo 1.2 --dry-run
$PY $GT ...same... <ids>                     # only these line ids
$PY $GT ...same... --from-batches            # rebuild every line from the saved raw takes: new tempo, no API calls
$PY $GT ...same... --skip-existing           # resume after a quota stop
$PY $GT --say "n1_dana=Hey Dana." --out work/pron      # pronunciation tests
```

- **Model.** Pass `--model gemini-3.1-flash-tts-preview` explicitly; don't rely on the script's default. Every approved line of the benchmark came from 3.1. Fallbacks after the first model: the other of 3.8/3.1, then `gemini-2.5-flash-preview-tts`, same voice.
- **Batching is what makes a free film possible.**
  - `--batch 1500` packs consecutive lines into requests of at most 1,500 characters: about 10 lines, whole sections together.
  - Each take is split back into lines at the quietest 10 ms between them, then forced-aligned locally (torchaudio MMS_FA) into the same `<id>.mp3` + `<id>.json` (character times) that ElevenLabs gives. The audio build takes them unchanged.
  - A 131-line film took 12 to 17 requests.
  - Raw takes are kept in `<out>/_batches/` with their manifests.
- **Tempo 1.2.** Pitch-preserving `atempo`, applied before alignment.
  - Raw Iapetus runs at 10 to 11 letters a second. Marcus at 1.12 runs at 16.7. At 1.2, Iapetus is about 13 characters a second.
  - Change the tempo with `--from-batches`: it costs nothing.
- **Quota.**
  - The script paces to `--rpm 3`.
  - On a per-day 429 it retires that key and model for the run. On 4 straight 429s, or a 400/404, it moves to the next key, then the next model.
  - **"Quota exceeded" looks like "out of credits".** Read the 429 body (the script logs it to `gemini_tts_log.jsonl`) before you tell anyone a key is dead.
  - A full film may not fit one day's free quota. Batch, resume the next day with `--skip-existing`, or use a paid tier. The script can take several `--env` files; stay within your provider's terms.
- **The style instruction must never be spoken.**
  - Style: "Read as a calm, confident documentary narrator, warm and unhurried, clear diction, natural pauses at commas and full stops".
  - On 3.8, a `STYLE: text` prefix on `:generateContent` is **read aloud** (one first line came back as 11.6 s of spoken instruction). So 3.8 goes through `/v1beta/interactions` with a `speech_metadata` annotation.
  - 3.1 and 2.5 take the prefix on `:generateContent`.
  - A director's favourite sample had 7.7 s of prompt read aloud at its start. Listen to the whole file.
- **Names.** Lines that contain a name get a note, for example "Dana is pronounced DAY-nuh, stress on DAY, said clearly". Add a note for every new name, and test 2 to 3 variants.
- **QA (built in).** Times must be monotonic. The last word must end within .3 s of the audio end. The aligner's own decode must match the line (similarity ≥ .6, at most 1.4x the letters). This catches an instruction read aloud, extra speech or a dropped line. A failing line is re-taken once (`--retakes 2` in batch mode).
- **Then whisper-check every line.** If the OpenAI API returns 429 (no credit), use local whisper: `$SKILL/scripts/sources/local_tx.py` (mlx `whisper-large-v3-turbo`). Gemini's own sentence times are only good to about ±.7 s, so never cut on them.
- **Key safety.** Keys go in the `x-goog-api-key` header and are never printed. Keep voice keys separate from paid image-model keys.

## 2. ElevenLabs narration (`scripts/voice/tts.py`)

```bash
python3 $SKILL/scripts/voice/tts.py --check-credits
python3 $SKILL/scripts/voice/tts.py --lines audio/display.py --var NS --dry-run     # print every request
python3 $SKILL/scripts/voice/tts.py --lines audio/display.py --var NS --verify      # -> audio/narr/<id>.mp3 + <id>.json
python3 $SKILL/scripts/voice/tts.py --lines audio/display.py --var NS n2 o4         # re-take only these ids
python3 $SKILL/scripts/voice/tts.py --lines audio/display.py --var NS --verify-only
```

- **Voice:** Marcus K "Calm Documentary Narrator" from the ElevenLabs voice library (put its id in `project.json` `voice_id`), `eleven_multilingual_v2`, `{stability .5, similarity_boost .8, style .15, use_speaker_boost true}`. Output `mp3_44100_128` (192 returns 403 for TTS). Endpoint `with-timestamps`.
- **Speed: measure, then set.** Marcus reads 3.2 to 3.6 words a second at 1.12. A 2.5-minute report needed 1.18 to fit.
- **Credits.**
  - Check `/v1/user/subscription` before every run, and before you write the script.
  - Diff the spoken text against the intended text and list the ids before calling. A careless re-run re-recorded old lines and wasted about 135 credits.
  - Measured costs: 67 characters = 27 credits; a single line = 41 to 63.
  - When credits are short, cap the spoken characters and let the visuals carry the detail (one roadmap capped three parts at 3,000 characters each). Or use the free narrator (§1). One film ran out of credits mid-voicing.
- **Keep superseded takes** in `narr/_superseded_<round>/`. Restoring one costs nothing; one report restored a line this way instead of re-voicing.
- **Reuse part of an approved take instead of buying a new one.** Assert that the cut point sits in silence, then shift the character alignment by the cut.
- **Respell names in `NS` only, and relabel the alignment back,** so captions show the real spelling.
  - Example: "Nee-AHM" for Niamh. One narrator said a name with the wrong final consonant until it was respelled.
  - Relabel with a small idempotent script, and run it after every re-take of those lines.
  - A word anchor in the scenes (`WT('n1','dana')`) breaks when the spoken word changes. Anchor by word index, or re-anchor.
- **Verify:** `--verify` scores each line against its text (< .95 is flagged).
  - Spelled numbers with commas under-score ("thirty-four thousand, nine hundred…" scored .83). Read the heard text, not the score.
  - Use `gpt-4o-transcribe` as a second opinion.
  - Re-check the tail of every transcript: whisper once hallucinated an ending.
  - ElevenLabs breaths and mouth clicks may need hand cuts (one line went from 6.43 to 5.95 s).

## 3. Rap music: composition plans (`scripts/music/plan.py`, `generate.py`)

Use the rap only when the director asks for one. Most films are narrated.

> **Narrated film:** the proven bed was an earlier rap take with its vocals muted (stems minus vocals), at zero extra credits (`05-audio-build-and-mix.md` §11). A newly generated instrumental is unproven: listen to it and get the director's yes before you spend credits on it.

```bash
python3 $SKILL/scripts/music/plan.py --lyrics audio/lyrics.py --part PART1 --out audio/plan_p1.json              # 4-bar intro, 2-bar drop, 2-bar breaks, 2-bar end
python3 $SKILL/scripts/music/plan.py --lyrics audio/lyrics.py --part PART2 --intro 0 --outro 10 --out audio/plan_p2.json
python3 $SKILL/scripts/music/generate.py --credits
python3 $SKILL/scripts/music/generate.py --plan audio/plan_p1.json --part p1 --takes 1,2 --dry-run
python3 $SKILL/scripts/music/generate.py --plan audio/plan_p1.json --part p1 --takes 1,2
```

- **Cost (measured; check your plan).** Music costs about **11 credits a second**: a 3.5-minute part is about 2.3K credits. A rap film is about 12K credits with narration.
- **`plan.py`** prints sections, bars, seconds, words and words a second, the total and the credit estimate. It refuses:
  - vocal negatives on the globals;
  - `--intro` > 4;
  - sections outside 3 to 120 s, unless `--force`.
- **`generate.py`** re-checks the plan, compares it with the live credits, never overwrites a take, runs 2 at a time, stops on 400/401/403/422 and sleeps 45 s on 429.
- **Request:** `POST /v1/music` `{"composition_plan": plan, "model_id": "music_v1", "respect_sections_durations": true}`, `mp3_44100_192`.
- **Global positive styles (proven):** cinematic orchestral hip-hop; 112 BPM; hard-hitting boom-bap drums; deep 808; dramatic strings and a memorable piano motif; brass stabs on the downbeats; premium, triumphant, confident, modern; deep baritone male rapper, American accent; fast, tight flow locked to the beat; crisp diction; lead vocal loud, dry and upfront; polished, expensive mix. (Cinematic electronic with oud was rejected outright.)
- **Global negative styles:** aggressive, shouting, ad-libs, hype man, autotune, vocal reverb, echo, female vocal, mumbling, lo-fi, Indian accent, British accent, gritty raspy vocal, punk, trap hi-hat rolls, singing.
  - **Never add "no vocals" or "instrumental" to the globals.** It killed the rap.
- **Sections:**
  - Rap sections: "the rapper raps here", "clear deep baritone rap vocal, every word easy to understand", "full beat", "warm, respectful, confident tone". Hooks add "catchy hook, doubled vocal, anthemic".
  - Bars = ceil(words / 4.0 / 2.1429 s). Every section is ≥ 3000 ms (shorter returns 422).
  - Instrumental sections take a local style with empty lines. Put a 2-bar break between verses.
  - The intro inside a rap generation is ≤ 4 bars. A 16-bar drumless intro once came back with no vocals at all. Build long intros in post.
- **Split a 5 to 6 minute rap into 2 to 3 parts** (≤ 3.5 min each), seamed at a clip interlude. Each generation lands in its own key (one pair came back in E minor and C# minor), so the seam needs a non-tonal bed.

## 4. Choosing takes (`scripts/music/takes.py`)

```bash
$PY $SKILL/scripts/music/takes.py audio/p1_t1.mp3 audio/p1_t2.mp3 --plan audio/plan_p1.json
```

It writes what the build reads: the 4 demucs stems, `<take>_words.json`, `<take>_beats.json` and `grid.json`.

1. **Vocal presence.** A take scoring 0.10 against about 0.7 expected is **NO VOCALS**: regenerate it.
2. **Whisper the vocal stem,** never the full mix. A prompt echoed back means no vocals.
3. **Lyric accuracy per section.** Numbers are canonicalised on both sides (whisper writes "97", lyrics say "ninety-seven"). Under .90 is weak; under 50% heard is DROPPED.
4. **Grid fit on the drum stem:** BPM, phase, downbeat, and the key from the chroma.
5. **Vocal activity per beat** (`#` rap, `+` faint, `.` silent).

## 5. Sound effects

`new_project.py` copies the SFX library (dot, tick, whoosh, riser, hit, shimmer, keys, door) into `PROJ/sfx/`. New ones come from ElevenLabs `POST /v1/sound-generation` (≥ .5 s). The beat and SFX principles are in `01-principles.md` §5.

- **Hit** is precious: the drop and the BIG slams only, about 7 a film. On a narrated film, use a pair at .4/.3, not .6/.5: the louder pair pumped the true-peak limiter 5.4 dB. Never put a hit on a clip's end; it lands on the speaker's punchline. Use a soft whoosh there.
- **Whoosh** goes on section and clip transitions (gain .16 to .3). High-pass it at 250 Hz: 35% of its energy sat below 30 Hz. Put a 35 Hz high-pass on every SFX.
- **Ticks under narration are inaudible** (21 to 23 LU under the voice). Use them only under a rap, or let the counter's own motion carry the beat.
- **Riser:** start it about 4.5 s before the downbeat, held at −14 dB under the last line, then swelling for .25 s into the drop. Unheld, it drowned the last intro line.
