export const meta = {
  name: 'film-shots',
  description: 'Build the scenes of a stopframe film in parallel: one shot builder per part writes film_<letter>.js from its storyboard, a checker reviews each part, then a seam pass checks every hand-off',
  whenToUse: 'After the audio build (web/timeline.json, data.js, final_mix.wav exist) and the storyboard is written, to build all scene files at once',
  phases: [
    { title: 'Prep', detail: 'wire film.config.js, create stub files, resolve each part range to seconds' },
    { title: 'Build', detail: 'one shot builder per part, each owns only its files' },
    { title: 'Check', detail: 'independent frame review of each part, fixes what is clearly fixable' },
    { title: 'Seams', detail: 'hand-offs between parts and clips, full-film QA scan' },
  ],
}
/*
 stopframe · workflows/shots.js  (the parallel shot-builder pattern used for a real client film's film_a..e.js)

 Opt-in only: run it as a Workflow when the user types "ultracode" or asks for a workflow; otherwise run the same
 prompts through the Agent tool, one agent per part.

 Invoke (Workflow tool; scriptPath must be absolute, so expand ~ to your home folder):
   { "scriptPath": "~/.claude/skills/stopframe/workflows/shots.js",
     "args": { "proj": "~/films/acme-explainer",
               "parts": [ { "letter": "a", "range": "0 → sec('clip:onboarding').start", "storyboard": "storyboard/a.md" },
                          { "letter": "b", "range": "CLIPBY.onboarding.end → sec('clip:ops').start", "storyboard": "storyboard/b.md",
                            "files": ["components/chat.js"] } ] } }

 args
   proj      (required) absolute project root (PROJ); scene code lives in PROJ/web
   parts     (required) [{letter, range, storyboard, files?, extra?}]
               letter      film_<letter>.js is this part's scene file ('clips' is reserved for film_clips.js)
               range       the part's time range as ANCHORS, never bare seconds (lesson E5), e.g.
                           "CLIPBY.onboarding.end → sec('clip:ops').start (the review clip window inside stays empty)"
               storyboard  path (relative -> PROJ) of this part's storyboard, optionally followed by a note
                           ("STORYBOARD.md rows V2.0-V2.8"), or the storyboard text / JSON itself.
                           Default: PROJ/STORYBOARD.md, the rows for the lines inside the range.
               files       extra files this part owns, relative to web/ (e.g. a new components/crm.js); a string
                           (comma list) or an array. Never shared.
               extra       part-specific instructions
   brief     one paragraph: what the film is and for whom. Default: 'What this is' in web/FILM-BRIEF.md
   seams     false to skip the final seam + full-film QA pass (default true)
   scratch   scratch root (default PROJ/work); builders write under <scratch>/shots/<letter>/
   skill     skill root (default ~/.claude/skills/stopframe)
   render    renderer command prefix (default 'python3 <skill>/scripts/render/render.py --proj <proj>')
   fps       default 30

 Returns {prep, parts: [{part, build, check}], seams}.
*/

const A = args || {}
if (!A.proj) throw new Error('film-shots: args.proj (absolute project root) is required')
if (!Array.isArray(A.parts) || !A.parts.length) throw new Error('film-shots: args.parts must be a non-empty array of {letter, range, storyboard}')
const PROJ = String(A.proj).replace(/\/+$/, '')
const SKILL = String(A.skill || '~/.claude/skills/stopframe').replace(/\/+$/, '')
const abs = p => (!p ? '' : (String(p).startsWith('/') || String(p).startsWith('~')) ? String(p) : `${PROJ}/${p}`)
const WEB = `${PROJ}/web`
const SCRATCH = abs(A.scratch || 'work')
const FPS = A.fps || 30
const RENDER = A.render || `python3 ${SKILL}/scripts/render/render.py --proj ${PROJ}`
const BRIEF = A.brief ? String(A.brief).trim().replace(/[.]+$/, '') : `see the 'What this is' section of FILM-BRIEF.md`
// a single-line storyboard that starts with a file path ('STORYBOARD.md rows V2.0-V2.8') is read from disk
const pathHead = s => typeof s === 'string' && !/\n/.test(s) ? /^\s*([~\/]?[\w.\/-]*\.(?:md|txt|json))\b(.*)$/i.exec(s) : null

const PARTS = A.parts.map((p, i) => {
  if (!p.letter || !/^[A-Za-z0-9]+$/.test(String(p.letter))) throw new Error(`film-shots: parts[${i}] needs an alphanumeric letter`)
  if (String(p.letter) === 'clips') throw new Error(`film-shots: 'clips' is reserved for film_clips.js`)
  if (!p.range) throw new Error(`film-shots: parts[${i}] (${p.letter}) needs a range (anchors)`)
  const listed = [].concat(p.files || []).flatMap(s => String(s).split(/\s*,\s*/)).map(s => s.trim().replace(/^\.?\//, '')).filter(Boolean)
  const own = [...new Set([`film_${p.letter}.js`].concat(listed))]
  const board = p.storyboard || 'STORYBOARD.md'
  const ph = pathHead(board)
  const sb = ph
    ? `read ${abs(ph[1])}${ph[2].trim() ? `: ${ph[2].trim()}` : ': the rows for the lines inside your range'}`
    : (typeof board === 'string' ? `\n${board}` : `\n${JSON.stringify(board, null, 1)}`)
  return { k: String(p.letter), range: String(p.range), own, files: own.join(', '), sb, extra: p.extra ? String(p.extra) : '' }
})
const owners = {}
for (const p of PARTS) for (const f of p.own) {
  if (owners[f]) throw new Error(`film-shots: ${f} is owned by both part ${owners[f]} and part ${p.k}: parallel builders would overwrite each other`)
  owners[f] = p.k
}
const newComps = PARTS.flatMap(p => p.own.filter(f => /^components\//.test(f)))

const PREP = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'page loads with every part file wired and no JS errors' },
    script_tags: { type: 'array', items: { type: 'string' }, description: 'the scene files and components the page now loads, in order' },
    created: { type: 'array', items: { type: 'string' } },
    ranges: { type: 'array', items: { type: 'object', properties: {
      letter: { type: 'string' }, t0: { type: 'number' }, t1: { type: 'number' },
      lines: { type: 'string', description: 'line ids inside the range, in order' },
      clips: { type: 'string', description: 'clip scene windows inside the range (id t0-t1)' },
      slams: { type: 'string', description: 'punchline slams inside the range (line words @t)' },
    }, required: ['letter', 't0', 't1', 'lines', 'clips', 'slams'] } },
    problems: { type: 'string' },
  },
  required: ['ok', 'script_tags', 'created', 'ranges', 'problems'],
}

phase('Prep')
const prep = await agent(`You are preparing the scene folder ${WEB} of a stopframe project for ${PARTS.length} parallel shot builders. Do ONLY the following, then stop.
1. If ${WEB}/LINES.txt is missing or older than ${WEB}/timeline.json, run 'python3 ${SKILL}/workflows/lines.py --proj ${PROJ}'.
2. Wire the part files into the page. If ${WEB}/film.config.js exists (current template), edit ONLY it: FILM_CONFIG.films must list, after 'film_clips.js' and in this order, 'film_<x>.js' for each part: ${PARTS.map(p => p.k).join(', ')} (after any film_*.js already listed; keep every existing entry; film_example.js is inert on a real timeline and may stay; shotkit.js is core and loaded by index.html, never list it)${newComps.length ? `, and FILM_CONFIG.components must include ${newComps.map(c => `'${c.replace(/^components\//, '').replace(/\.js$/, '')}'`).join(', ')}` : ''}. Otherwise (older project) index.html must load, after film_clips.js and in this order, one <script src="film_<x>.js"></script> per part${newComps.length ? `, and the new component files after the existing components/*.js tags: ${newComps.join(', ')}` : ''}; keep every existing tag.
3. For each part file that does not exist yet, create it with exactly this content (with the letter filled in): "// film_<x>.js · built by the shot builder for part <x>\\nif (!FILM || FILM === '<x>') {\\n}\\n".${newComps.length ? ` For each new component file listed above that does not exist yet, create it containing only the comment line "// <path> · built by the shot builder that owns it".` : ''} Never overwrite an existing file.
4. Resolve each part's range to seconds from ${WEB}/timeline.json (sections, clips, lines, emph; sec(id) = first start .. last end of that section id, CLIPBY.<id> = the clip entry, LID(id) = the line) and list, per part, the line ids inside it, the clip scene windows inside it (see '# Clip scenes' in LINES.txt) and the punchline slams inside it. Part ranges: ${PARTS.map(p => `${p.k}: ${p.range}`).join(' | ')}.
5. Run '${RENDER} --times 1.0 --out ${SCRATCH}/shots/prep' and confirm the page loads with no JS errors (it prints them). Fix only errors your edits caused; report any other error in problems.`, { label: 'prep', phase: 'Prep', schema: PREP })
if (!prep) throw new Error('film-shots: prep agent returned nothing: wire the part files into web/film.config.js by hand and re-run')
if (!prep.ok) log(`prep reported problems: ${prep.problems}`)
const resolved = Object.fromEntries((prep.ranges || []).map(r => [r.letter, r]))

const RULES = `RULES (each one cost a rejected draft):
- Timing only from data: every scene t0/t1 and every hit comes from LID('id').start/.end, WT('id', 'word'), sec('section'), CLIPBY.<id>.start/.end, plus small offsets. WT matches the sung/spoken spelling ("eight", "quote") or takes a word index. Before every render, grep your files for bare numbers > 20 used as times and replace them with anchors.
- Cover the whole range with no gaps: the first shot starts at the range start (overlapping the previous part's out-transition), each next t0 ≤ the previous t1, the last shot ends at the range end. Leave clip windows empty (the clip scene covers them): end the shot before a clip at the clip scene's start and start the next one at its end.
- Every second has purposeful motion; no static hold longer than 0.6 s. Each shot = one continuous camera move + at least one word-synced hit. Every shot is unique and flows into the next (match cuts, camera continuity, element hand-offs, like an Instagram reel); vary the transitions (punch, whip-l/-r, rise, drop, swing, iris, zoom-thru, hard cuts on the beat via snap()/beatPulse()/bump()).
- Real software UIs, not slop: mount components with mountUI()/camUI() or uiShot() (shotkit.js), fill the screen, fly the camera and push in (zoom 1.6-2.6) on the exact part the lyric names at that moment; drive them with tm() so their cue times land on the words. Kinetic type can be huge (160-320px): display IT 700 at -.045em, emphasis italic serif (class sf), labels mono uppercase. No simple bar charts, generic icons, clip-art, illustrations or AI faces.
- One visual idea per line, never the same visual twice in the film; every system named in the lyric appears as its real UI; every concept gets a diagram that BUILDS as the words explain it; enumerations land each item on its word; callbacks (an element returning later) make it feel written.
- Key visual hits land ON the word that names them (WT), within ± .15 s and never early. Punchlines: the engine already punches/flashes/shakes at each slam in TL.emph, so land your payoff on the same word; keep any flash under the type; counters stay hidden until their word.
- Every label is a complete, specific phrase ("250 past customers who stopped ordering", never "the 250"); nothing written to sound smart. Show only facts the lyric/narration states, or obviously illustrative UI data inside a product mock, never contradicting the lyric. One data set across every screen (same customer, quantities, prices, IDs, names; if other parts' files already exist, read them for the shared data). Mock data uses neutral names ("Rep 3", "Marketing inbox", "Unassigned"); real people appear only in their real clips. Problems are missing systems, never people failing. Never name the client's vendor brands. No emojis, no "demo" badges, neutral window titles (e.g. "client / price-desk").
- Real, official logos (assets/logos/*.svg via LG(); the skill ships none, so the lead adds each SVG) wherever a product is named; the client's logo via CLIENTLOGO(); real photos via photo(); real meeting frames via seqImg()/setSeq(). Never invent or redraw a logo.
- Keep important content above y ≈ 915 (the caption pill sits below ~935); under a dense UI add scrim(ly) (shotkit.js) so rows never sit behind the pill; capHide(t0, t1) only when the same words are already huge on screen. Elements leave the frame completely or stay fully inside it.
- Deterministic only: no Date, no Math.random (use rng(seed)), no CSS transitions or animations, no requestAnimationFrame.`

phase('Build')
const built = await pipeline(PARTS,
  (p, _item, idx) => {
    const r = resolved[p.k]
    const prev = PARTS[idx - 1], next = PARTS[idx + 1]
    const nb = `Neighbours (parts are listed in film order and built in parallel right now; the seam pass reconciles the hand-offs afterwards): ${prev ? `film_${prev.k} (${prev.range}) hands over to you at your range start` : 'you open the film: frame 0 is never blank paper'}; ${next ? `film_${next.k} (${next.range}) takes over at your range end, so your last shot keeps moving through its out-transition` : 'you close the film: your last shot (the end card, if the storyboard has one) keeps moving to the final frame'}. Where a clip window sits at your edge, meet the clip scene's punch-in / zoom-through instead.`
    const res = r ? ` (today this resolves to ${r.t0}s → ${r.t1}s; lines: ${r.lines}; clip windows inside, leave empty: ${r.clips || 'none'}; punchline slams: ${r.slams || 'none'})` : ''
    return agent(`You are a shot builder for one part of a premium motion-graphics film rendered from deterministic HTML/JS at 1920x1080, ${FPS} fps (${BRIEF}). The quality bar is a real client film the client called "wonderful" after rejecting nine drafts as slop, slow and vague.
Working dir: ${WEB}. Before writing anything, read fully: FILM-BRIEF.md (rules, API, look; follow it exactly), kit.js, shotkit.js (proven shot helpers: uiShot, inUI, scrim, slam, camS, pulseRing, typeOn), film_example.js (the scene pattern in one file), the helpers in engine.js and common.js, components/README.md (every software UI: native size, options, cue times in local seconds), and LINES.txt (your lines and word times, '# Clip scenes', '# Punchlines'). Other parts are being built at the same time by other agents: never edit their files, index.html, film.config.js, clips.config.js, engine.js, kit.js, common.js, shotkit.js, ui.css, film_clips.js, data.js or timeline.json. Budget: about 60 minutes (builders on a 5:40 film took ~25 min).
YOUR PART: film_${p.k}.js. Wrap everything in if (!FILM || FILM === '${p.k}') { ... }. Your files (only these): ${p.files}. Your range: ${p.range}${res}. ${nb}${p.own.some(f => /^components\//.test(f)) ? ' New components you own follow the contract in components/README.md: UI_<Name>(host, opts) returns {update(lt)}, a header comment lists native size, opts and cue times in local seconds; model them on real product UIs (official logos only, never redrawn), deterministic like everything else.' : ''} ${p.extra}
STORYBOARD (your shot list: realise it; where it breaks a rule below, or a stronger visual exists for the same line, improve it and say why in your report): ${p.sb}
Scenes: S(t0, t1, (root, s) => { /* build DOM once */ return t => { /* update every frame */ } }) is displayed from t0-0.2 to t1+0.22; use layer(root) + trans(layerEl, t, t0, t1, inKind, outKind) for shot transitions.
${RULES}
TEST LOOP (must do): '${RENDER} --film ${p.k} --times <comma list> --out ${SCRATCH}/shots/${p.k}/<iteration>' renders only your file plus captions, prints JS errors (fix every one) and writes t<time>.jpg. Check each shot at its key words as you build it. When done, render your whole range at ~0.33 s spacing and tile contact sheets (PIL, or 'python3 ${SKILL}/scripts/render/sheets.py --proj ${PROJ} --film ${p.k} --start <s> --end <s> --fps 3 --out ${SCRATCH}/shots/${p.k}/sheets'), and look at EVERY frame with the Read tool: overlaps, clipped text, empty or dull frames, holds > 0.6 s, vague labels, content in the caption band, visuals off their words. Iterate until every frame looks like a premium product film.
Return a report: the shot list (anchors + seconds, what is on screen, which line it illustrates, transition in/out), storyboard deviations and why, and anything unresolved.`, { label: `build:${p.k}`, phase: 'Build' })
  },
  (rep, p) => agent(`You are an independent reviewer of one freshly built section of a motion-graphics film (HTML/JS, 1920x1080, ${FPS} fps). Working dir ${WEB}; rules in FILM-BRIEF.md; timeline in LINES.txt. The section is film_${p.k} (${p.range}); the builder's report is below. Render the whole range WITHOUT --film (so clip scenes and captions appear) at 0.25 s spacing: '${RENDER} --times <list> --out ${SCRATCH}/shotcheck_${p.k}' and look at every frame with the Read tool (tile contact sheets with PIL; or in one step: 'python3 ${SKILL}/scripts/render/sheets.py --proj ${PROJ} --start <s> --end <s> --fps 4 --fresh --out ${SCRATCH}/shotcheck_${p.k}/sheets', which renders fresh frames and labels each tile with time, section and the word being sung). Also read film_${p.k}.js against the rules below. Report anything wrong: gaps/blank frames, overlaps with the clip scenes, text clipped or under the caption pill, visuals off their words, static holds > 0.6 s, JS errors, hard-coded absolute seconds, vague labels, data that contradicts the lyric or another screen, anything that looks cheap. If you find problems that are clearly fixable in ${p.files} without risk, FIX them yourself (same rules, only those files), re-render and confirm. Return: what you checked, what you fixed, what remains.
${RULES}

BUILDER REPORT:
${rep || '(the builder returned no report: assume nothing was checked and review everything)'}`, { label: `check:${p.k}`, phase: 'Check' }).then(c => ({ part: p.k, build: rep, check: c })),
)
const lost = PARTS.filter((p, i) => !built[i]).map(p => p.k)
if (lost.length) log(`no result for part(s): ${lost.join(', ')}: resume the run (resumeFromRunId) or re-run those parts`)

let seams = null
if (A.seams !== false) {
  phase('Seams')
  seams = await agent(`All scene parts of the film in ${WEB} were just built in parallel (${PARTS.map(p => `film_${p.k}: ${p.range}`).join(' | ')}); each was checked on its own, but nobody has looked at the hand-offs between them. You are now the only agent editing, so you may edit any of these files: ${PARTS.flatMap(p => p.own).join(', ')} (never engine.js, kit.js, common.js, shotkit.js, ui.css, index.html, film.config.js, film_clips.js, clips.config.js, data.js, timeline.json or the audio). Rules: FILM-BRIEF.md; timeline: LINES.txt.
1. Seams: for every boundary between consecutive parts and every clip-scene edge (see '# Clip scenes' in LINES.txt), render WITHOUT --film at 0.1 s spacing from 1.5 s before to 1.5 s after: '${RENDER} --times <list> --out ${SCRATCH}/seams/<boundary>'. Look at every frame: blank or near-empty frames, both shots drawing at once (double exposure that looks like a mistake), hard pops instead of the planned transition, a part drawing inside a clip window, the camera or data jumping between parts (one data set across every screen), captions wrong at the cut.
2. Full-film scan: render every frame ('${RENDER} --workers 4 --out ${SCRATCH}/seams/full'; about 5-6 min for 10k frames; more workers run out of RAM) and run 'python3 ${SKILL}/scripts/render/qa.py ${SCRATCH}/seams/full ${FPS}' (flags EMPTY frames and STILL holds of 0.75 s or more; expected flags: the first second, single transition frames and the fade-out). Look at every flagged spot, and tile the whole film at 1 fps ('python3 ${SKILL}/scripts/render/sheets.py --proj ${PROJ} --frames ${SCRATCH}/seams/full --start 0 --end <duration> --fps 1 --per 60 --cols 10 --tile 320x180 --out ${SCRATCH}/seams/sheets') and look at every sheet. Then run 'python3 ${SKILL}/scripts/render/textscan.py --proj ${PROJ}': it lists every string from the demo data set the components ship with (Acme, names, order IDs, prices) that is visible on screen; each hit is a component that was not re-dressed: fix it.
3. Fix what is wrong with anchors (LID/WT/sec/CLIPBY, never bare seconds), re-render the affected spots and confirm.
Return: every seam checked (time, verdict), every QA flag and what you did about it, and anything that remains.`, { label: 'seams', phase: 'Seams' })
}
return { prep, parts: built, seams }
