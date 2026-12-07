export const meta = {
  name: 'film-audit',
  description: 'Audit a rendered Stopframe film: story, captions, pauses, mix, emphasis, plus animation+sync per scene file; a skeptic verifies every finding and adds misses',
  whenToUse: 'After a full render of a Stopframe project (web/frames, web/final_mix.wav, web/timeline.json exist) and before a fix pass or delivery',
  phases: [
    { title: 'Find', detail: 'one auditor per dimension and one animation+sync auditor per scene file/range' },
    { title: 'Verify', detail: 'a skeptic re-checks every finding of each auditor and adds what it missed' },
  ],
}
/*
 stopframe · workflows/audit.js  (generalised from the audit that took a rejected pitch-film cut to the approved one)

 Invoke (Workflow tool):
   { "scriptPath": "~/.claude/skills/stopframe/workflows/audit.js",
     "args": { "proj": "~/films/<film>",
               "film_files": [ { "file": "film_a.js", "range": [0, 75] }, { "file": "film_b.js", "range": [74, 165] } ] } }

 args
   proj        (required) absolute project root (PROJ). Layout: PROJ/web, PROJ/audio, PROJ/sources, PROJ/sfx, PROJ/out
   film_files  [{file, range, also?}]  one animation+sync auditor per entry. range = [t0, t1] seconds (overlap the
               neighbours by ~1 s so hand-offs are seen twice) or an anchor string like 'CLIPBY.onboarding.end -> sec("V3").end'.
               also = extra scope text, e.g. 'components/pricing.js'. Clip scenes inside the range are always included.
               [] or omitted = no animation auditors.
   dims        subset of ['story','captions','pauses','mix','emphasis'] (default: all five)
   video       path of the rendered mp4 under review (optional; relative paths resolve against PROJ)
   frames      folder of every rendered frame fNNNNN.jpg (default PROJ/web/frames)
   facts       path or [paths] of the source-of-truth docs (thesis, client memory). Default: FILM-BRIEF.md + sources/
   brief       one paragraph: what the film is, for whom, what it asks. Default: 'What this is' in web/FILM-BRIEF.md
   notes       the founder's latest notes on this cut (verbatim), added to every auditor's context
   scratch     scratch root (default PROJ/work); auditors write only under <scratch>/audit/<label>/
   skill       skill root (default ~/.claude/skills/stopframe)
   render      renderer command prefix (default 'python3 <skill>/scripts/render/render.py --proj <proj>')
   python      audio python (default python3)
   fps         default 30

 Returns [{key, summary, kept[], missed[], dropped[], unverified[]}] per dimension / scene range
 (unverified = findings the verifier never ruled on; fixers must check them against a fresh render first).
 Save it to disk right away: python3 <skill>/workflows/collect.py --proj PROJ --run <runId> --parts ...
*/

const A = args || {}
if (!A.proj) throw new Error('film-audit: args.proj (absolute project root) is required')
const PROJ = String(A.proj).replace(/\/+$/, '')
const SKILL = String(A.skill || '~/.claude/skills/stopframe').replace(/\/+$/, '')
const abs = p => (!p ? '' : (String(p).startsWith('/') || String(p).startsWith('~')) ? String(p) : `${PROJ}/${p}`)
const WEB = `${PROJ}/web`, AUD = `${PROJ}/audio`, SRC = `${PROJ}/sources`, SFX = `${PROJ}/sfx`
const SCRATCH = abs(A.scratch || 'work')
const FPS = A.fps || 30
const PY = A.python || 'python3'
const RENDER = A.render || `python3 ${SKILL}/scripts/render/render.py --proj ${PROJ}`
const FRAMES = abs(A.frames || 'web/frames')
const VIDEO = A.video ? abs(A.video) : ''
const FACTS = [].concat(A.facts || []).map(abs)
const BRIEF = A.brief ? String(A.brief).trim().replace(/[.]+$/, '') : `read the 'What this is' section of ${WEB}/FILM-BRIEF.md`
const NOTES = A.notes ? String(A.notes) : ''
const ALL_DIMS = ['story', 'captions', 'pauses', 'mix', 'emphasis']
const DIM_SEL = A.dims ? [].concat(A.dims) : ALL_DIMS
const badDims = DIM_SEL.filter(d => !ALL_DIMS.includes(d))
if (badDims.length) throw new Error('film-audit: unknown dims ' + badDims.join(', ') + ' (valid: ' + ALL_DIMS.join(', ') + ')')
const FILES = [].concat(A.film_files || [])
const rangeText = r => Array.isArray(r) ? `${r[0]}s → ${r[1]}s` : String(r)
const letterOf = (f, i) => { const m = /film_([A-Za-z0-9]+)\.js/.exec(String(f.file || '')); return m ? m[1] : String(i + 1) }
const sceneList = FILES.length
  ? FILES.map(f => `${f.file} (${rangeText(f.range)})`).join(', ')
  : 'film_*.js (one per time range)'
const factsText = FACTS.length
  ? FACTS.join(', ')
  : `${WEB}/FILM-BRIEF.md, ${SRC}/clips.json (verbatim clip quotes) and the call transcripts in ${SRC}/`

const CONTEXT = `
CONTEXT (read-only audit — do NOT modify any project file; write scratch files only under ${SCRATCH}/audit/<your-label>/):
- The film: ${VIDEO ? VIDEO + ' ' : ''}(1920x1080, ${FPS} fps), project ${PROJ}. What it is and who it is for: ${BRIEF}.
- Every rendered frame exists as JPEG: ${FRAMES}/fNNNNN.jpg where NNNNN = round(t*${FPS}), zero-padded to 5 digits. Use PIL to crop/tile them into contact sheets and LOOK at them with the Read tool. Fastest: 'python3 ${SKILL}/scripts/render/sheets.py --proj ${PROJ} --frames ${FRAMES} --start <s> --end <s> --fps 6 --out ${SCRATCH}/audit/<your-label>/sheets' (12 tiles/sheet, 480x270, each tile labelled with time, frame, section and the word being sung; missing frames are rendered on demand; --fps 30 for a suspicious moment). If the frames folder is missing or older than web/timeline.json or any web/film_*.js, render what you need yourself: '${RENDER} --frames <i,j,k-l> --out ${SCRATCH}/audit/<your-label>/frames' (exact t = i/${FPS}; '--times <comma list>' writes t<time>.jpg; it prints any JS errors).
- Timeline with every spoken/sung word timestamp: ${WEB}/LINES.txt (also ${WEB}/timeline.json: lines[id, section, speaker, text, start, end, words[w,t,e], cap[d,t]], clips, sections, emph). Sections (music arrangement), clip scene windows and the punchline list (TL.emph) are at the bottom of LINES.txt. If LINES.txt is missing or older than timeline.json, regenerate it first: 'python3 ${SKILL}/workflows/lines.py --proj ${PROJ}'.
- Final audio: ${WEB}/final_mix.wav (44.1k). Music stems (demucs): ${AUD}/stems4/htdemucs/<take>/{vocals,drums,bass,other}.wav; the takes used are the keys of ${AUD}/grid.json (beat period T, phase, key per take); which take covers which film range is in build.py's edit list and the timeline sections. The arrangement/mix script is ${AUD}/build.py (beat-level edit list: items with part/beat/gains/lowpass/duck; narration + clips placed on top; voice-driven music level; punchline ops from ${AUD}/emph.py; bus comp + limiter + two-pass linear loudnorm -14 LUFS), its library is ${SKILL}/scripts/audio/filmaudio.py. If you rebuild the audio to measure separate buses or test a change, ALWAYS pass '--out ${SCRATCH}/audit/<your-label>/build --work ${SCRATCH}/audit/<your-label>/work' (the defaults overwrite web/final_mix.wav, timeline.json and data.js): '${PY} ${AUD}/build.py --proj ${PROJ} --out ${SCRATCH}/audit/<your-label>/build --work ${SCRATCH}/audit/<your-label>/work' rebuilds the mix (~5 min, ~450 MB of scratch; it reproduces web/final_mix.wav byte for byte when nothing changed) and ends with the audio QA printout: alignment per section + LOST words (sung words sitting in removed beats), every voice gap > .8 s, line overlaps > .12 s, loudness per section; add '--map' (same --out/--work) to print each take's beat map (vocal activity per source beat) and exit. Lyrics: ${AUD}/lyrics.py; caption display text: ${AUD}/display.py. Narration mp3s + alignment json: ${AUD}/narr/. Clip audio: ${SRC}/clips/<id>_norm.wav (whisper words in ${SRC}/clips/<id>.json, source segments + verbatim text in ${SRC}/clips.json). SFX library: ${SFX}/.
- Python with librosa/numpy/soundfile/scipy: ${PY} . K-weighted loudness: ${SKILL}/scripts/audio/lu.py. ffmpeg is installed.
- Scene code in ${WEB}: ${sceneList}, film_clips.js (the real meeting-clip scenes; per-clip crop/key words in clips.config.js), film.config.js (which scenes/components load), engine.js (captions: renderCaptions; global punch/flash/shake at each punchline slam), kit.js + common.js + shotkit.js (the proven helpers: anchors, transitions, camera, uiShot/scrim), index.html (caption CSS), components/*.js (the software UIs; native sizes and cue times in components/README.md). Rules the film must follow: ${WEB}/FILM-BRIEF.md.
- Source of truth for facts: ${factsText}.
- The founder previously rejected cuts for: slow tempo and UNNATURAL PAUSES (his #1 complaint), slop/simple animation, vague incomplete sentences on screen, fake logos, conveying nothing, background music that does not go up and down with the voice ("it needs to go up and down depending on whether we're rapping or not"), unclear sound, and punchlines that do not sound like punchlines ("we need emphasis and tone on great lines, punchlines and key words — it should sound like it").${NOTES ? `\n- His notes on THIS cut (verbatim): ${NOTES}` : ''}
Be concrete: every finding needs exact timestamps (seconds), evidence you actually observed (frame numbers you looked at, measured numbers), and a concrete fix that an engineer can implement (which file/scene or which audio operation, what to change).`

const FIND = {
  type: 'object',
  properties: {
    findings: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' },
      category: { type: 'string', enum: ['story', 'caption', 'pause', 'animation', 'sync', 'mix', 'emphasis', 'fact'] },
      severity: { type: 'string', enum: ['critical', 'major', 'minor'] },
      t0: { type: 'number' }, t1: { type: 'number' },
      where: { type: 'string', description: 'file/scene/line id or audio region' },
      problem: { type: 'string' },
      evidence: { type: 'string' },
      fix: { type: 'string' },
    }, required: ['id', 'category', 'severity', 't0', 't1', 'where', 'problem', 'evidence', 'fix'] } },
    summary: { type: 'string' },
  },
  required: ['findings', 'summary'],
}
const VERDICT = {
  type: 'object',
  properties: {
    confirmed: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, keep: { type: 'boolean' }, reason: { type: 'string' },
      severity: { type: 'string', enum: ['critical', 'major', 'minor'] }, fix: { type: 'string' },
    }, required: ['id', 'keep', 'reason', 'severity', 'fix'] } },
    missed: { type: 'array', items: { type: 'object', properties: {
      id: { type: 'string' }, category: { type: 'string' }, severity: { type: 'string' }, t0: { type: 'number' }, t1: { type: 'number' },
      where: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
    }, required: ['id', 'category', 'severity', 't0', 't1', 'where', 'problem', 'evidence', 'fix'] } },
  },
  required: ['confirmed', 'missed'],
}

const anim = (range, files) => `ANIMATION + SYNC AUDIT for ${rangeText(range)} (scene code: ${files}, plus every clip scene of film_clips.js whose window falls inside this range — see '# Clip scenes' in LINES.txt). ${Array.isArray(range) ? '' : 'Resolve the anchors to seconds from timeline.json first. '}Build contact sheets from the rendered frames at 6 fps across the whole range (e.g. 12 frames per sheet, 480x270 tiles, label each tile with its time — sheets.py does exactly this) and LOOK at every sheet; for anything suspicious, inspect consecutive frames at full ${FPS} fps. Hunt for: elements popping/teleporting or jumping between frames; flicker; half-drawn or blank/near-empty frames; transitions that break (a gap between shots, a hard pop instead of a move, double exposures that look like mistakes); text clipped by the frame edge or overlapping other text/UI; content colliding with the caption pill at the bottom (pill starts at y ≈ 935; key content must stay above y ≈ 915); elements stuck half off-screen (they must leave the frame completely or stay fully inside); a flash drawn over the type it should sit under; counters showing their value before the word; labels that are vague, wrong, misspelled or contradict the lyric; visuals appearing BEFORE or long AFTER the word that names them (compare with word times in LINES.txt — list mismatches > 0.4s); punchline payoffs that miss the slam time listed under '# Punchlines'; holds where nothing moves (> 0.6s); anything that looks cheap, generic or "slop" (simple bar charts, clip-art icons, generic logos instead of the real ones); UI mock data that contradicts facts said in the film (e.g. counts, prices, customer numbers) or differs between screens (one order, one set of quantities/prices/IDs/names across every mock); real staff shown as the cause of a problem; vendor brand names; "demo" badges or invented domains. Also run 'python3 ${SKILL}/scripts/render/textscan.py --proj ${PROJ} --start <s> --end <e>' over your range: every name, order ID or price it lists from the template's demo data set is a finding (a component that was not re-dressed for this film). Also grep the scene files for hard-coded absolute seconds (bare numbers > 20 used as times) — scene edges must come from LID/WT/sec/CLIPBY/clipWin. Also note shots that are genuinely strong (in summary).`

const DIM_PROMPTS = {
  story: `STORY + SCRIPT AUDIT. Read LINES.txt end to end (narration, rap lyrics, clip quotes, in order), the source-of-truth docs, and watch key frames. Put yourself in the seat of the person this film is for. Find: logic gaps or jumps between sections; lines that are vague, incomplete, smart-sounding but empty, or grammatically broken; claims that are wrong or unsupported by the sources/transcripts; anything that could offend the audience or their team (problems must be framed as missing systems, never people failing; never name the client's vendor brands; never comment on the client's finances); features that hit a no-go area the client stated in the transcripts; promises that are not literally true; numbers labelled differently from how they were sourced, or private numbers that should only reach the decision-maker; meta-claims ("all of this came from 3 conversations") contradicted by what is on screen; missing explanation of what they are buying or getting (every concept explained in plain words with an example from their world, what gets built first, the timeline, the promise, the terms); repetition (a beat said twice); the order of sections (context → what we found → reframe → what we build → how it feels → proof and speed → promise → terms → CTA); whether each real clip lands in the right place and says what the surrounding lyric implies; whether the ending closes. Also check the clip quote texts in LINES.txt against what is actually said (listen via transcription if needed: ${SRC}/clips/<id>.json has whisper words; the quote must be verbatim to the kept audio).`,
  captions: `CAPTIONS AUDIT. Captions are the white pill at the bottom (engine.js renderCaptions + index.html #cap CSS); clip scenes show their own quote karaoke instead (film_clips.js). For EVERY line in LINES.txt, check frames at start, middle and end of the line: is the right caption on screen, does its word-by-word reveal track the audio (word times — flag words lit up to 1 s early because the aligner parked them in silence, and tokens that stand for several words like "$200", "13.5%", "6x" lighting at the wrong word), does it disappear too early/late, does it overlap the next line, does it wrap into 3+ lines or overflow, is it covering important on-screen content, is the display text correct (numbers, spelling, punctuation, names, acronyms, $ amounts; matches what is sung/spoken — compare the caption text to the words list; flag any mismatch like a word that is sung but not captioned or vice versa), are captions missing where there is speech, or present during clips and drops. Also check readability (contrast, size) and whether the punchline words listed under '# Punchlines' actually get their accent.`,
  pauses: `UNNATURAL PAUSES AUDIT (the founder's #1 complaint). Using the audio (final_mix.wav, plus stems/narration/clip files) and the timeline, build a voice-activity map for the whole film (rap vocal + narration + clip speech). List EVERY gap in voice longer than 0.35s with: start/end, length, what's playing (beat only? intro music? clip bed?), what's on screen (look at frames), and whether it feels intentional (a drop, a punchline beat) or dead air. Every gap over 0.8 s that is not a deliberate drop is a finding (the build's QA printout lists them; only a drop should exceed 1.6 s). Also find pauses INSIDE lines: the rapper's own mid-verse breath gaps, narration TTS internal pauses (e.g. after commas/colons; the proven setting trims TTS lead/tail to 40/60 ms and internal pauses > .25 s to .18 s, with .25 s placement gaps), and silences inside the real clips (a speaker pausing before 'but', a false start, a jump cut). Check clip beds too: the bed must outlast the speaker's last word, never cut them off. For each unnatural pause give the exact fix: e.g. 'cut 2 beats (2×T s) of source <take> beats 118–119 in build.py (they are silent in the vocal); keep metre', 'shorten narration gap nX→clip from 0.3 to 0.1', 'remove 0.55s silence inside clip <id> at clip-time 2.1–2.65 with a jump cut'. The edit grid in build.py is beats (T from ${AUD}/grid.json, e.g. 0.5357s at 112 BPM); cuts should be multiples of 2 beats unless you justify otherwise, and may only remove truly silent beats (vocal < -40 dB; < -55 dB for 2-beat cuts) — check that no sung word falls in a removed beat. Measure, don't guess: use RMS on the vocal stems at beat resolution (the ACT logic in build.py / filmaudio.py). If the film has no beat grid (narration only), fixes are free-form placement changes.`,
  mix: `MIX CLARITY + DYNAMICS AUDIT. The director's standing notes: the background "needs to go up and down depending whether we're rapping or not", and "sound is not that clear". Measure: loudness per section (LUFS-ish/RMS) of the final mix; vocal-to-music ratio during rap (use the stems and the build.py gains); the music level when nobody is rapping (breaks, verse gaps, drops) vs during rap; spectral masking (music energy 1–5 kHz under the vocal); low-end mud (200–500 Hz buildup); harshness; clipping/limiting artefacts from loudnorm; demucs artefacts on the vocal stem; narration and clip loudness vs rap vocal; SFX levels (a hit landing on a clip speaker's words, a riser drowning a line). Compare against the PROVEN BASELINE the director approved on an earlier film: voice-activity envelope from rap vocal + narration + clips (80 ms look-ahead, 200 ms hold, 60 ms attack, 350 ms release) driving music at -1 dB with no voice and -6 dB under voice, drops +2 dB; EQ carve blended in under voice (-3.5 dB at 3.5 kHz Q.8, -1.5 dB at 1.2 kHz); rap vocal chain HPF 90, -3 dB at 170 (Q1.2), -2 dB at 400 (Q1.4), +4 dB at 3.6k (Q.9), high shelf +2 dB at 10k, de-esser, comp 3:1 at -24 dB 5/80 ms knee 6 makeup 2; every rap section's vocal matched to -16 LUFS; narration lines at -20 LUFS then narration and clip buses auto-levelled to the rap vocal's active RMS (+0.5 dB narration); narration duck as plateaus per run, never per line; clip beds keep low pads (other .55, bass .35), never drums-only or silence; master = bus comp 1.5:1 at -16 dB + limiter .84 + TWO-PASS LINEAR loudnorm I=-14 TP=-1.5 LRA=11 (single-pass dynamic loudnorm pumped ±15 dB and buried the terms — never propose it). Then write a precise, implementable mix plan for build.py: e.g. per-sample 'voice active' envelope (from vocal stem RMS + narration + clips) driving the music gain (music -X dB under rap, +Y dB when no rap, attack/release ms), sidechain-style ducking; vocal chain (HPF, mud cut, presence boost, de-ess, compression, parallel saturation?) with exact numbers; music EQ carve (dip 2–4 kHz under vocal); bus compression + limiter + target LUFS (-14 integrated, TP -1.5). Give numbers. You may prototype on a 30s excerpt in your scratch dir and compare measurements, but do not overwrite project files.`,
  emphasis: `EMPHASIS + PUNCHLINE PLAN. The director: "we need to have emphasis and tone on great lines and punchlines and key words where we want to keep it emphasis — it should sound like it". Read every rap line and narration line (LINES.txt) and the current plan in ${AUD}/emph.py (listed under '# Punchlines' in LINES.txt). Pick the lines/words that carry the pitch (the hard numbers, the problem statement, the reframe line, the core concept, each thing we build, the risk-reversal promise, the price, the call to action, the hook lines) — aim for about one moment per 8–12 s of film (35 in a 5:40 pitch film), never more than one every ~8s so it stays special, with the 6–8 most important ones BIG. For each, design an AUDIO treatment that can be done in post with what we have (stems per beat, SFX library in ${SFX}: dot, tick, whoosh, riser, hit, shimmer, keys, door; emph.py ops: dropout (drums+bass out, pads stay, slam back on the next beat), dropout_all (a cappella), dropout_word (beat cut exactly on the word), tapestop, vgain (+dB on the vocal), double (vocal stack +16/24 ms, ±9 cents), throw (echo of the last word), subhit (boom on the slam), tick, shimmer, duckbed / duckbed_deep (narration)): e.g. beat drop-out (mute drums+bass for 1–2 beats so the words stand alone, then slam back), vocal stack/double on the key words (+duplicate at +12–18 ms, slight detune, +2 dB), echo/reverb throw on the last word, a sub-hit on the key word, a tape-stop into a punchline, filter sweep, a short silence before the word. Give exact timestamps from the word list. Also specify matching CAPTION emphasis (which words get accent colour / scale / bold: cap levels 1–3) and a visual beat (screen shake, flash, scale punch) so audio and picture hit together. Measure whether the treatments already in emph.py are actually audible in final_mix.wav (does the dropout really drop drums+bass? is the double audible?) and flag weak, misaligned or overdone ones. Avoid overdoing it: vary treatments; biggest ones on the 5–6 most important lines.`,
}

const DIMS = DIM_SEL.map(k => ({ key: k, prompt: DIM_PROMPTS[k] }))
  .concat(FILES.map((f, i) => ({
    key: `anim_${letterOf(f, i)}`,
    prompt: anim(f.range, [f.file].concat(f.also ? [f.also] : []).join(' + ')),
  })))
if (!DIMS.length) throw new Error('film-audit: nothing to audit (empty dims and film_files)')
log(`auditing ${PROJ}: ${DIMS.map(d => d.key).join(', ')}`)

phase('Find')
const results = await pipeline(DIMS,
  d => agent(`${CONTEXT}\n\nYOUR TASK: ${d.prompt}\n\nReturn every real problem you found (do not pad; do not report non-issues). Use ids prefixed '${d.key}-'.`, { label: `find:${d.key}`, phase: 'Find', schema: FIND }),
  (found, d) => found && agent(`${CONTEXT}\n\nYou are a skeptical reviewer. Another auditor (${d.key}) reported the findings below. For EACH one, independently re-check it against the real evidence (look at the frames / measure the audio / read the timeline yourself). Mark keep=false if it is wrong, not visible/audible, trivial, or its fix would make things worse; otherwise keep=true, correct the severity, and sharpen the fix so it is directly implementable (exact file/scene/time/numbers). Then look for important problems in the same scope that the auditor MISSED and add them under 'missed' (ids prefixed '${d.key}-m').\n\nAUDITOR TASK WAS: ${d.prompt}\n\nFINDINGS:\n${JSON.stringify(found.findings, null, 1)}\n\nAUDITOR SUMMARY: ${found.summary}`, { label: `verify:${d.key}`, phase: 'Verify', schema: VERDICT }).then(v => ({ key: d.key, found, verdict: v })),
)
const lost = DIMS.filter((d, i) => !results[i]).map(d => d.key)
if (lost.length) log(`no result (skipped or failed) for: ${lost.join(', ')} — resume the run or re-audit them`)
const out = results.filter(Boolean).map(r => {
  const byId = Object.fromEntries((r.found.findings || []).map(f => [f.id, f]))
  const conf = (r.verdict && r.verdict.confirmed) || []
  const kept = conf.filter(c => c.keep).map(c => ({ ...byId[c.id], severity: c.severity, fix: c.fix, verify_note: c.reason })).filter(f => f && f.id)
  const dropped = conf.filter(c => !c.keep).map(c => ({ id: c.id, reason: c.reason }))
  // findings the verifier never ruled on (verifier skipped/died, or left an id out): keep them, flagged — fixers verify first
  const ruled = new Set(conf.map(c => c.id))
  const unverified = (r.found.findings || []).filter(f => !ruled.has(f.id)).map(f => ({ ...f, status: 'UNVERIFIED' }))
  return { key: r.key, summary: r.found.summary, kept, missed: (r.verdict && r.verdict.missed) || [], dropped, unverified }
})
log(out.map(o => `${o.key}: ${o.kept.length} kept, ${o.missed.length} missed-added, ${o.dropped.length} dropped${o.unverified.length ? `, ${o.unverified.length} UNVERIFIED` : ''}`).join(' | '))
return out
