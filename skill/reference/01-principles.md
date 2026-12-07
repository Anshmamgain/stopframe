# Principles: how a film should look, move and sound

These are the rules that decide whether a film is good. Each one exists because a cut was rejected without it. The numbers are the ones that held up across the films this skill was built on. Change them only when the director asks.

## Contents
1. The quality bar
2. Pace
3. Density: how many things are on screen
4. Motion
5. Beats and SFX
6. Music
7. Captions and on-screen text
8. Story and voice
9. Truth on screen
10. The 12 checks before anyone sees a cut

---

## 1. The quality bar

**The bar is a studio film, not an animated website.** A viewer should not be able to tell it was made by agents.

- **Four parts, all premium:** a narrator, music made for the cut, sound effects on every landing, and a real storyline (hook, problem, reveal, how, turn, proof, offer, call to action). A kinetic-type slideshow of facts fails, however clean it is.
- **Section A is the bar.** Once the director approves the first 30 seconds, every later frame must match it. Builders study its code and its contact sheets before they start.
- **Judge motion only at 60 fps,** at 1920x1080. A 15 or 30 fps preview hides bad cuts and makes good ones look bad. Say it first if a preview is low fps.
- **The film is the proof.** If the film is for a pitch, the craft itself tells the client what working with you will feel like. A sloppy frame costs trust in the whole offer.
- **What failed, so you know the floor:** simple bar charts, generic icons, a list on a slide, one element on empty paper, a camera that moves for no reason, music that does not follow the picture, and a script that sounds written by a model.

## 2. Pace

- **A new layout on a spoken word every 1 to 2 seconds.** On a fast sales film, at least every 1.2 s. One opening that worked had 15 layouts in 16.5 seconds.
- **No hold longer than 0.6 s** unless it is a deliberate hold. A frame-diff QA pass finds them (`08-render-qa-delivery.md`).
- **No gap over about 0.9 s** in the voice, except planned holds. Gaps are 0.25 s between lines and 0.3 s around clips.
- **Deliberate holds are rare and planned:** a digest hold after a big idea (1 to 1.5 s in a calm film, 0.7 to 0.9 s in a fast one), held with a slow push and rising music, and 1 or 2 true silences in the whole film (a joke that needs a beat, a reveal). Write them into the script.
- **Budget each section before you voice it:** words divided by the voice's pace, plus 0.25 s per gap, plus the holds. Iapetus at 1.2x reads about 13 characters a second.
- **Joined sentences carry the pace.** Narration runs as long sentences joined by "because", "but", "so", "and", with 0.15 to 0.35 s between line ids. Cut the picture, and turn the music, on the joining word. Choppy "fragment. (beat) Fragment." lines were rejected as robotic.
- **Length follows the content.** A roadmap can run 15 minutes if every second earns its place. A sales film should stay at 5 minutes or less. Never pad, never cut what the viewer needs.
- **No dead air.** Trim voice lead and tail silence to 40 and 60 ms. Cut internal pauses over 0.25 s down to 0.18 s. Placement gaps are 0.25 s. One film had 62 s of dead air (17%) before this rule.

## 3. Density: how many things are on screen

- **Three layers in every frame:** the ground (desk, grid, paper), the object (a real screen, a document, a prop), and the signal (a label, a pen mark, a number landing). One element on empty paper reads as a slide.
- **Fill the frame like a product demo.** Real software screens, real documents and real objects, with the camera flying to the exact detail being said.
- **One idea per shot.** Dense is not busy. Everything in the frame serves the line being spoken.
- **Show the thing, not the word.** If the line is about dates, show a calendar. If it is about a contract, show the contract and a pen.
- **One data set across every screen:** the same customer, quantities, prices, IDs and times everywhere. Three different quote IDs in one "end to end" flow broke the story.
- **One accent colour.** Emphasis is 1 or 2 words in the accent at the same weight. No chips, tags or eyebrows.
- **Pen on evidence.** At least one pen mark per shot lands on real material: a ring on the empty field, a line under the number that matters.
- **Margins:** a 96 px title-safe margin on every side. Key content stays above y = 915 so the caption pill never covers it.

## 4. Motion

- **Every shot has one continuous camera move with a purpose, plus a hit synced to a word.** The camera flies to the thing being named and settles: zoom 1.6 to 2.6 on a detail, a push of 2% or less at rest, tilt only on entrances.
- **Hard cuts inside one world.** Build one stage, then re-shoot it from new camera stops. A stop whose arrival equals the previous departure is a hard cut.
- **Topic changes use a wipe** (the torn paper wipe in the paper look). Never a crossfade. Never a double exposure: two shots never show through each other.
- **Two motion speeds in the paper look** (`reference/vox/motion.md`): paper pieces, pen strokes and the highlighter land in steps at 12 fps, then float 2 px and 0.3 degrees, so no frame ever looks paused. The pen comes last. The camera, display type, the caption pill and real screens stay smooth at 60 fps.
- **Shakes are earned.** A damped shake of 6 px or less for 0.35 s, on BIG punchlines only.
- **Elements leave the frame completely or stay fully inside it.** Nothing sticks half off the edge.
- **No money count-ups.** Hard-cut to the value on its word. A paused count shows nonsense like "$7.39".
- **No gauges, no plain bar charts.** Use the real artefact: the real sheet scrolling, the real dashboard.
- **Screen state is real state.** Nothing says "connected" or "approved" before it happened. Drafts look like drafts.
- **Every edge is anchored to words:** word ids, line ids, clip ends. Never a bare number of seconds. When the voice is re-timed, anchored shots follow; hard-coded shots cover the wrong words.

## 5. Beats and SFX

- **The beat never stops.** When a real clip plays, the music continues as a low-passed, ducked bed made from the same take, with low pads under it. Never drums only, never digital silence.
- **Every paper landing, pen stroke and wipe has its sound, on the same word** as the picture.
- **A punchline list:** a punchline every 8 to 12 seconds, 6 to 8 of them BIG, with BIG slams at least 7 s apart. Hits go only on the drop and the BIG slams (about 7 in a film), as a soft pair under narration. The rest get a tick or a shimmer; ticks are inaudible under narration, so place them in gaps.
- **Whoosh** goes on section and clip transitions, gain 0.16 to 0.3, high-passed at 250 Hz. Every SFX gets a 35 Hz high-pass, so sub energy does not pump the limiter.
- **Clip ends get a soft whoosh, never a hit.** A hit on the speaker's last word steps on their punchline.
- **The riser holds at -14 dB while the narrator speaks,** then swells for 0.25 s into the drop.
- **The closing line lands on the final music hit.**
- **Less is more once the film is built.** If a cut feels busy, remove SFX before adding any. "Fewer SFX, music that breathes" was a real note.

## 6. Music

- **Music is made for the cut,** not laid under it. Generate takes, pick one, and arrange it to the picture: loop stems, cut bars, move the drop to the line that earns it (`04-music-and-voice.md`, `05-audio-build-and-mix.md`).
- **The music moves with the voice.** A voice-activity envelope (80 ms look-ahead, 200 ms hold, 60 ms down, 350 ms up): music at -1 dB with no voice, -6 dB under voice, +2 dB on drops. An EQ carve under voice (-3.5 dB at 3.5 kHz, -1.5 dB at 1.2 kHz).
- **The music turns on the joining words** of the script ("but", "because", "so").
- **Style that held up:** cinematic orchestral hip-hop: boom-bap drums, deep 808, strings, a piano motif, brass stabs, about 112 BPM. For a calmer film, the same palette with fewer drums.
- **Never put vocal negatives in the global style** of a music generation. Mark instrumental parts only in their local style.
- **Master:** -14 LUFS, -1.5 dBTP, two-pass linear loudnorm. Narration lines normalised to -20 LUFS first. 32-bit float through the bus.

## 7. Captions and on-screen text

- **Captions are verbatim** to the kept audio. Never rewrite what a person said; trim with jump cuts instead.
- **Word timing comes from the rendered audio,** not from the script. Re-time words that sit in silence to the nearest voiced onset (±0.2 s for a line's first word, ±0.1 s otherwise).
- **Karaoke by word, not by character.** A token like "$200" or "6x" lights up on the first word it stands for.
- **The pill never overflows and never shrinks.** Split any line over 75 characters into parts, or hide the pill while on-screen labels carry the words.
- **Words pop as they land** (a scale of about 1.1) and the pop lands on the slam. Do not karaoke every line; save it for the lines that carry the point.
- **Hide the pill** during real clips (they carry their own captions), during drops, and wherever a label already says the same words.
- **On-screen text is a label, not a sentence:** 1 to 4 words on or beside an object ("0 posts", "everybody opens"). Never the narration as display type.
- **Captions use numerals; spoken text spells numbers** and spaces acronyms ("N D A", "P and L") so the voice reads them right.
- **No em dashes on screen or in captions.**

## 8. Story and voice

- **Teach first.** The film is an expert explaining something the viewer needs. The offer is the end of the lesson, not the point of it.
- **Set the stage before the question.** Who you are, what you already did, then the viewer's own problem.
- **Every concept gets its own moment** that says what it is, in plain words, with an example from the viewer's world.
- **Never retell what the viewer already knows.** Spend the time on why, what, how, and what it is worth.
- **Money last.** The price comes after the value is clear, read plainly by the narrator.
- **The call to action is spoken,** defined once, and lands on the final hit.
- **One narrator per film.** Never a clone of the director or the client. A narrator never says "I" for a real person; that person says it on camera.
- **Default narrator:** Gemini TTS, voice Iapetus, tempo 1.2 (`04-music-and-voice.md`). Audition 3 to 5 voices side by side before you switch.
- **Check every voiced line with a transcription model** before it goes in the build.

## 9. Truth on screen

- **Only what is literally true on render day.** No invented time frames, no promises that are not booked.
- **Every claim has a source line:** a transcript time, a document, or data.
- **Real people only in their real footage or real photos.** Never AI portraits.
- **Mock data uses neutral names** ("Rep 3", "Unassigned") and is labelled "Sample". Problems are missing systems, never named people.
- **Real logos and real UIs** where you have the right to show them; otherwise product categories, not brands.
- **Our own numbers carry our own label,** with date and method. Never a platform's logo on a number we computed.
- **Private numbers go to the decision-maker only.** Cut a separate version for a wider audience.

## 10. The 12 checks before anyone sees a cut

1. Rendered at 60 fps, 1920x1080.
2. No hold over 0.6 s outside the planned holds.
3. Every frame has three layers.
4. Every shot has one purposeful camera move and a word-synced hit.
5. No crossfade, no double exposure, nothing stuck half off-screen.
6. Nothing inside the 96 px margin; key content above y = 915.
7. Every landing, pen stroke and wipe has its sound on its word.
8. The music turns on the joining words and never stops under clips.
9. Captions verbatim, word-timed from the rendered audio, never overflowing.
10. Labels are 4 words or fewer; no sentence as display type.
11. Every number matches the canonical table; nothing untrue on render day.
12. The master measures -14 LUFS, -1.5 dBTP, and the last line lands on the final hit.
