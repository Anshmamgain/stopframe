# Lessons: every failure that got a cut rejected, and the rule it became

These come from the films this skill was built on: a pitch film that went through nine rejected drafts, a 15-minute roadmap, a monthly report film, a short "receipt" film and a sales film (VSL). The symptoms are written generically. The rules are exact.

Read it all before your first film. When a later lesson changes an earlier one, the earlier row says so.

## Contents
- A. Story and script
- B. Voice and music
- C. Audio build and mix
- D. Visuals
- E. Process and tooling
- F. Working with the director

---

## A. Story and script

| # | What went wrong | Rule now |
|---|---|---|
| A1 | The film opened on the client's own question. They did not remember asking it. | **Set the stage first:** who we are, what we already did, that we sat with their team. Then play their question as a real clip. |
| A2 | Time frames ("ten weeks ago") had no evidence. | Every claim needs a source line: a transcript time, a document or data. No invented time frames. |
| A3 | Lines were written to sound smart and needed context to decode. | **Complete, specific sentences.** Name the noun: "the customers who stopped ordering last year", not "the lost ones". |
| A4 | Concepts were named but never explained. The film "conveyed nothing". | Every concept gets its own moment: what it is, in plain words, with an example from the viewer's world. |
| A5 | The first full story was too much; the next lacked substance. | A pitch spine: context, what we found, reframe, what we build, how it feels to use, proof and speed, promise, terms, call to action. Cut anything that does not serve the close. |
| A6 | A later section repeated the intro nearly word for word. | Never repeat a beat. Pair each clip with the line that sets it up. |
| A7 | Mock data showed real staff as the people dropping leads, 40 s before the line "this is not a people problem". | **Problems are missing systems.** Mock data uses neutral names ("Rep 3", "Unassigned"). Real people appear only in their own clips. |
| A8 | A feature was pitched that the client had said they never want. | Search the transcripts for the client's stated no-go areas before pitching any feature. |
| A9 | A screen implied the client could not afford something. | Never make claims about the client's finances. |
| A10 | The risk-reversal demo switched off the film's best system. | Demonstrate risk-reversal on a low-stakes system, never on the hero. |
| A11 | One "end to end" flow showed three quantities, three IDs and three prices. | **One data set across every screen.** Each real person gets one role. |
| A12 | A meta-claim ("all of this came from 3 conversations") was contradicted by the clips on screen. | Check every meta-claim against what is on screen. |
| A13 | The film promised "on Monday we are in the building". No travel was booked. | **Only promise what is literally true.** Ask the director. |
| A14 | A headcount was labelled as a customer count; two separate numbers were nested into an invented split. | Label numbers exactly as sourced. Never nest numbers that were given separately. |
| A15 | Private numbers (margin, customer counts) were shown in a film that could be forwarded. | Private numbers go to the decision-maker only, with a note: "for your eyes only, we will cut a team version". |
| A16 | Money terms were sung in a rap section. | Terms are read by the narrator, plainly, over the agreement document. |
| A17 | A quote on screen was not verbatim; two transcription models disagreed. | Quotes are verbatim to the kept audio. When models disagree, take the reading that is grammatical and matches the original meeting transcript. Trim with jump cuts, never rewrite words. |
| A18 | "Your entire script is AI-generated." An automatic checker scored it 46/50 and missed what the director heard. | De-slop, humanize with the film's context, then a hand pass for metaphors, reveal pauses and "not X but Y". A score of 41/50 or more is necessary, not sufficient. |
| A19 | A sales script "looked built to sell" and "not credible". | Teach first; show the whole history of results; explain the system in full detail; write jokes and pauses in. The offer is the end of the lesson. |
| A20 | Short "fragment. (beat) Fragment." lines sounded choppy. | Long joined sentences with conjunctions; the music and the cut turn on the joining word. |
| A21 | The build order was stated 4 different ways across the film. | One canonical table (order, dates, prices) written before the script. Check every line and board against it. |
| A22 | The client's own talking points, said raw, cost trust. | Run talking points through the client's psychology; reframe them as gates, scoped access and rollback. |
| A23 | The call to action was text only, so it was never spoken. | Define the call to action once and speak it, landing on the final hit. |

## B. Voice and music

| # | What went wrong | Rule now |
|---|---|---|
| B1 | The director's own voice clone was rejected. | Never use the director's or the client's clone in a film to that client. |
| B2 | A rap voice in the wrong register and accent was rejected twice. | For a rap: deep baritone, clean diction, dry close mic, confident. Negatives: shouting, ad-libs, hype man, autotune, raspy. |
| B3 | Background music with the wrong palette was rejected outright. | Cinematic orchestral hip-hop: boom-bap drums, deep 808, strings, piano motif, brass stabs, about 112 BPM. |
| B4 | A rap generation started with a 16-bar drumless intro and no vocals. | Keep any intro inside a generation to 4 bars or fewer. Build long intros in post by looping stems. |
| B5 | Global "no vocals" negatives removed the rap entirely. | Never put vocal negatives in the global style. Mark instrumental sections only in their local style. |
| B6 | Transcription on the full mix hallucinated the prompt text. | Score takes on the separated vocal stem, never the full mix. |
| B7 | Lyric scoring failed because numbers came back as digits. | Canonicalise number words and digits on both sides before matching. |
| B8 | Two music generations were in different keys. | Put the seam at an interlude with a non-tonal bed (drums only), then drop the new part in. |
| B9 | Acronyms and names were mispronounced. | Space acronyms in the spoken text; respell names only where the voice needs it, and relabel the alignment back. |
| B10 | Paid TTS credits ran out mid-film. | Check credits before scripting. Cap spoken characters, or use the free narrator (B11). |
| B11 | Free TTS samples sped up 1.3x and recorded in long batches sounded wrong. | Gemini TTS, voice Iapetus, batched, tempo 1.2. Re-tempo from the saved batches for free. Show tempo samples side by side before switching. |
| B12 | A TTS model read the style instruction aloud. | The style never goes where it can be spoken. The aligner's content check catches it. |
| B13 | "Out of credits" was really a daily request quota. | Read the 429 body. Batch about 10 lines per request; resume the next day or use a paid tier. |
| B14 | Credits went on re-recording lines that had not changed. | Diff the spoken text against the intended text and list the ids before every TTS call. |
| B15 | A hired narrator spoke as the founder ("for me, full time"). | A narrator never says "I" for a real person. |

## C. Audio build and mix

| # | What went wrong | Rule now |
|---|---|---|
| C1 | "Beats missing when saying lines." | The beat never stops. Clips play over a low-passed, ducked bed made from the same take. |
| C2 | 54 voice gaps and 62 s of dead air, 17% of the film. | Trim TTS lead and tail to 40 and 60 ms; cut internal pauses over 0.25 s to 0.18 s; placement gaps 0.25 s. In a rap, cut silent runs in 2-beat pairs to keep the backbeat. |
| C3 | The music never moved with the voice. | A voice-activity envelope: music at -1 dB with no voice, -6 dB under voice, +2 dB on drops, plus an EQ carve under voice. |
| C4 | Narration sat 15 dB under the beat; a single-pass loudnorm pumped ±15 dB. | Normalise each narration line to -20 LUFS, auto-level the buses, then a gentle bus compressor, a limiter and a **two-pass linear loudnorm to -14 LUFS / -1.5 dBTP**. |
| C5 | A vocal had a hole at 3 to 5 kHz and boom at 160 Hz. | A vocal chain: HPF 90, cuts at 170 and 400 Hz, a lift at 3.6 kHz, a high shelf, a de-esser and a 3:1 compressor (`05-audio-build-and-mix.md`). |
| C6 | One section's vocal was 2 to 4 dB quieter than the next. | Match every section's vocal to -16 LUFS with 50 ms ramps. |
| C7 | The bed came back at full level while the speaker was still talking, and a hit landed on their punchline. | The bed always outlasts the clip's last word. The clip end gets a soft whoosh. The sub-hit is only for BIG punchline slams. |
| C8 | The narration duck pumped between sentences. | Duck in plateaus per run of narration, not per line. |
| C9 | The riser drowned the last intro line. | Hold the riser at -14 dB under the narrator, then swell for 0.25 s into the drop. |
| C10 | Every line sounded the same. | A punchline list, about one every 8 s, 6 to 8 BIG, each with an emphasis op. |
| C11 | A word was cut off where a beat was removed. | After arranging, check for lost words in removed beats. Cut only truly silent beats. |
| C12 | Caption words ran up to 1 s early. | Re-time words from the rendered vocal, snapping to the nearest onset. |
| C13 | A clip fell to digital silence in the speaker's pauses. | Keep low pads under clip beds. |
| C14 | A false start left a frame of the wrong speaker on screen. | Cut clips from the restart, on quiet points, with 12 ms fades. Jump cuts read as reel editing. |
| C15 | A 16-bit bus clipped words; loudnorm silently went dynamic (+9.7 dB on the cold open). | 32-bit float through the bus; a master that is linear or fails loudly. |

## D. Visuals

| # | What went wrong | Rule now |
|---|---|---|
| D1 | It looked "like an animated website instead of motion graphics". | 16:9 at 1920x1080, a light paper look, reel-style motion: every shot unique, flowing into the next, filling the frame. |
| D2 | "Slop animations: simple bar charts, illustrations." | Real software UIs with the camera flying to the exact detail being said. |
| D3 | Generic icons where a real product was named. | Real logos from a source you may use (for example Wikimedia Commons via its API), cropped to the icon at small sizes. |
| D4 | No real footage. | Download the meeting recording, cut on the exact words, crop to the speaker's tile, karaoke the quote. |
| D5 | Camera-off speakers held on a flat avatar for 6 to 9 s. | A voice-only layout: a small avatar card, the quote at 76 px as the hero, the key clause in the accent, a real-RMS waveform, a slow 6% push. Label it "<date> call · audio only". |
| D6 | A clip opened on the full meeting grid, showing the wrong face under the client's name. | Open already framed on the speaker with an 8% settle. Never pan across the grid. |
| D7 | Scene edges were hard-coded in seconds; after re-timing, old shots covered moved clips. | Every start and end is derived from word anchors. Grep for bare numbers over 20 before every render. |
| D8 | The same components appeared twice; shots held still. | Frame-diff QA: no hold over 0.6 s. Each shot has one continuous camera move plus a word-synced hit. |
| D9 | The caption pill covered UI details, clips and drops. | Key content above y = 915. Captions hide during clips and drops. Split long narration. |
| D10 | Caption words lit up by character proportion. | Map each display token to its spoken word. |
| D11 | "Demo data" badges and invented chart values were visible. | Hide demo badges. Neutral window titles. Show endpoints only where only endpoints are known. |
| D12 | A flash hid the title slam; a price showed before its count; a card stuck half off-screen. | Flash under the type. Hide counters until their word. Elements leave fully or stay fully in. |
| D13 | Section 1 v1: "a list, then a simple slide bar, simple illustrations, anonymous tiles, music not syncing". | Real UIs, real logos, real photos and complex motion with continuity. Builders study the bar's code and sheets. Cut on beats. |
| D14 | A report film was "just numbers and bar charts moving". 70% of frames were one element on empty paper. | Three layers in every frame, a colour flood per chapter, speech-synced odometers. No bar charts, no gauges. |
| D15 | One call's audio was laid over a still from a different call. | Never put one call's audio under another call's picture. |
| D16 | A full-frame founder opening "looks extremely bad". | Never full frame. A rounded card about 57% wide on paper, flipped, mastered, with overlays and captions. |
| D17 | Paused money slides showed numbers mid-count. | No money count-ups: hard-cut to the value on its word. |
| D18 | Text clipped at the frame edge. | A 96 px title-safe margin; an edge scan before every encode. |
| D19 | A screen showed "connected" and "approved" before anything happened. | Screen state is real state. |
| D20 | Relative dates ("16 days ago") on screen. | Absolute dates only. |
| D21 | Flat rounded-div clip art and grey lines as fake text in a paper film. | Every picture is a paper cut-out: sticker edge, hard shadow, stepped landings, pen marks, torn paper wipes (`reference/vox/look.md`). |
| D22 | Display type carried whole sentences. | Labels of 4 words or fewer, on or beside an object. |

## E. Process and tooling

| # | What went wrong | Rule now |
|---|---|---|
| E1 | A test run closed one of the user's live apps. | Never run a destructive script "as a test" on live apps. |
| E2 | Everything was built in a scratch folder that got wiped. | Build in a durable project folder. Re-run the build from it and prove it bit-identical. |
| E3 | The session crashed mid-audit. | Workflows resume from their run id; finished agents return cached results. Keep findings on disk. |
| E4 | Shot builders were given absolute time ranges. | Give ranges as anchors. |
| E5 | Verifying 190 findings took 30 minutes before any fix started. | Start fixing audio right away from the finder output; hand fixers unverified findings with "verify first". |
| E6 | The first 60 fps render died at a 30-minute shell limit; the next died on one hung frame. | Render in the background with a long limit; resume with `--skip-existing`. The renderer retries a hung frame 4 times. |
| E7 | The disk filled mid-build. | Budget about 1 GB of frames per film minute at 60 fps, plus 3 GB. Check `df -h` first. |
| E8 | A file host blocked a long film; a shared drive looked cheap. | Long films: static HLS on your own site, with absolute paths. |
| E9 | The master was deleted; only a share copy was left. | Keep the master, or the frames it was made from. |
| E10 | A gate scan printed "3 FAIL" and the encode still ran (a pipe hid the exit code). | `set -o pipefail`; gate scans stop the build. |
| E11 | Stale word anchors silently dropped scenes. | Grep anchors on changed ids; render with `--strict`. |
| E12 | A 7-hour, 20-agent audit loop changed almost nothing. | Show the cut first and fix only what the director points at. Run the critique once per full cut, capped, on the director's go. |
| E13 | A data source matched 22 to 26% of rows to the wrong companies. | Audit the data source itself before it reaches a frame. |
| E14 | The film contradicted a document sent the same day. | One source of truth across film, documents and messages. |
| E15 | Seven chats at once crashed an 8 GB machine. | At most 2 background agents during heavy work and 6 render workers. |

## F. Working with the director

| # | What went wrong | Rule now |
|---|---|---|
| F1 | Long status messages: "am I supposed to read all this?" | Every update under 100 words: what is built, what is not, one ask. |
| F2 | Hours of agents before showing anything. | **Show first.** Fix only what the director points at. |
| F3 | "Why 3 more hours?" | Parallel by default; clock-time ETAs split by phase; say plainly what cannot be compressed. |
| F4 | The film was built before the director saw the story. | Storyboard, then script as text, then section A perfected together, then the rest. |
| F5 | The director was pointed at an empty or stale file. | Open the real file, with content. |
| F6 | A message went to the client without the director's yes. | Nothing goes to the client until the director says yes to the exact message. |
| F7 | The first 30 seconds were "good but not the best": weaker illustrations, softer cuts, unfocused text than the reference. | Compare every section A against the director's reference film, side by side, before showing it. |
