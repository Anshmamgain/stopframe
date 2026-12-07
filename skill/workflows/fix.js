export const meta = {
  name: 'film-fix',
  description: 'Apply audited fixes to each scene part of a Stopframe film (one fixer per part owning its files), then an independent checker renders, reviews and fixes',
  whenToUse: 'After audit.js + collect.py wrote PROJ/work/audit/fix_<letter>.json, to apply the visual/scene findings in parallel',
  phases: [
    { title: 'Fix', detail: 'one fixer per scene part, each owns only its files' },
    { title: 'Check', detail: 'independent frame review of each fixed range, fixes what is clearly fixable' },
  ],
}
/*
 stopframe · workflows/fix.js  (generalised from a real pitch film's fix pass)

 Invoke (Workflow tool):
   { "scriptPath": "~/.claude/skills/stopframe/workflows/fix.js",
     "args": { "proj": "~/films/<film>",
               "parts": [ { "letter": "a", "files": ["film_a.js"], "range": "0 → sec('clip:onboarding').start",
                            "findings_file": "work/audit/fix_a.json", "extra": "" } ] } }

 args
   proj      (required) absolute project root (PROJ); scene code lives in PROJ/web
   parts     (required) [{letter, files, range, findings_file | findings, extra?}]
               letter         the scene file letter: the part owns film_<letter>.js
               files          string (comma list) or [paths relative to web/]: the ONLY files this fixer may edit: the
                              components that only this part uses (film_<letter>.js is always added). Two parts must
                              never share a file.
               range          the time range as anchors, e.g. 'CLIPBY.onboarding.end → sec("clip:ops").start, excluding the review clip window'
               findings_file  JSON of findings for this part (collect.py writes PROJ/work/audit/fix_<letter>.json); relative -> PROJ
               findings       alternative: inline array/string of findings
               extra          part-specific instructions (lines awaiting the founder's decision, modes other parts rely on, ...)
   retimed   true or a note: the audio was re-timed after the audit, so finding seconds are stale (map by line/word)
   brief     one paragraph: what the film is. Default: 'What this is' in web/FILM-BRIEF.md
   frozen    files nobody may edit (default engine.js, kit.js, common.js, shotkit.js, ui.css, index.html, film.config.js,
             film_clips.js, clips.config.js, data.js/timeline.json, the audio) — cross-file findings are applied by the main session
   scratch   scratch root (default PROJ/work); fixers write under <scratch>/fix/<letter>/, checkers under <scratch>/fixcheck_<letter>/
   skill     skill root (default ~/.claude/skills/stopframe)
   render    renderer command prefix (default 'python3 <skill>/scripts/render/render.py --proj <proj>')

 Returns [{part, fix: <fixer report>, check: <checker report>}].
*/

const A = args || {}
if (!A.proj) throw new Error('film-fix: args.proj (absolute project root) is required')
if (!Array.isArray(A.parts) || !A.parts.length) throw new Error('film-fix: args.parts must be a non-empty array of {letter, files, range, findings_file}')
const PROJ = String(A.proj).replace(/\/+$/, '')
const SKILL = String(A.skill || '~/.claude/skills/stopframe').replace(/\/+$/, '')
const abs = p => (!p ? '' : (String(p).startsWith('/') || String(p).startsWith('~')) ? String(p) : `${PROJ}/${p}`)
const WEB = `${PROJ}/web`
const SCRATCH = abs(A.scratch || 'work')
const RENDER = A.render || `python3 ${SKILL}/scripts/render/render.py --proj ${PROJ}`
const BRIEF = A.brief ? String(A.brief).trim().replace(/[.]+$/, '') : `see the 'What this is' section of FILM-BRIEF.md`
const FROZEN = A.frozen ? [].concat(A.frozen).join(', ') : 'engine.js, kit.js, common.js, shotkit.js, ui.css, index.html, film.config.js, film_clips.js, clips.config.js, data.js/timeline.json, the audio'
const RETIMED = A.retimed
  ? `\nIMPORTANT: the audit findings were measured on an OLDER timeline${typeof A.retimed === 'string' ? ` (${A.retimed})` : ' (the audio was re-timed after the audit)'}, so their absolute seconds are stale. Map every finding to the scene/line/word it names (line ids and words are stable unless the note above says a line was removed) and fix it there.`
  : ''

const PARTS = A.parts.map((p, i) => {
  if (!p.letter || !/^[A-Za-z0-9]+$/.test(String(p.letter))) throw new Error(`film-fix: parts[${i}] needs an alphanumeric letter (the part owns film_<letter>.js)`)
  // 'a.js, b.js' / 'a.js,b.js' / ['a.js', 'b.js'] all mean the same list; the part always owns its own film_<letter>.js
  const listed = [].concat(p.files || []).flatMap(s => String(s).split(/\s*,\s*/)).map(s => s.trim().replace(/^\.?\//, '')).filter(Boolean)
  const files = [...new Set([`film_${p.letter}.js`].concat(listed))]
  if (!p.findings_file && !p.findings) throw new Error(`film-fix: parts[${i}] (${p.letter}) needs findings_file or findings`)
  const src = p.findings_file
    ? `read ${abs(p.findings_file)}`
    : (typeof p.findings === 'string' ? p.findings : JSON.stringify(p.findings, null, 1))
  return { k: String(p.letter), own: files, files: files.join(', '), range: String(p.range || `the whole of film_${p.letter}.js`), extra: p.extra ? String(p.extra) : '', src }
})
const frozenFiles = FROZEN.split(/\s*,\s*/)
const owners = {}
for (const p of PARTS) for (const f of p.own) {
  if (frozenFiles.includes(f)) throw new Error(`film-fix: part ${p.k} lists ${f}, which is frozen (shared files are fixed by the main session; pass args.frozen to change the list)`)
  if (owners[f]) throw new Error(`film-fix: ${f} is owned by both part ${owners[f]} and part ${p.k} — parallel fixers would overwrite each other`)
  owners[f] = p.k
}

const COMMON = `You are fixing one part of a motion-graphics film rendered from HTML/JS (${BRIEF}).
Working dir: ${WEB}. Read FILM-BRIEF.md (rules, API, look), kit.js, engine.js, shotkit.js (the proven shot helpers; older projects may not have it), components/README.md, and LINES.txt (the current timeline: every line and word time, sections, clip scene windows, and TL.emph punchlines — the engine already applies a global punch/flash/shake at each punchline's slam time and accents the caption words; your scene payoffs should land on those same words). If LINES.txt is missing or older than timeline.json, run 'python3 ${SKILL}/workflows/lines.py --proj ${PROJ}' first.${RETIMED}
Findings carry absolute seconds from the audit render. Map every finding to the scene/line/word it names and fix it in code anchored with LID()/WT()/sec()/CLIPBY — never hard-code absolute seconds (a previous film broke because scene edges were hard-coded; grep your files for bare numbers > 20 used as times before every render). Findings marked UNVERIFIED (or with no verify_note) must first be checked against a fresh render; skip any that are wrong or no longer apply, and say so.
Do not edit ${FROZEN}, or any file not listed as yours. Keep the brief's rules: complete specific labels, no vendor brand names, real logos, no emojis, problems framed as missing systems (never people failing), one data set across every screen (same customer, quantities, prices, IDs, names), deterministic code only.
Test: from ${WEB} run '${RENDER} --film X --times <comma list> --out <your scratch dir under ${SCRATCH}/fix/>' (X = your film letter; render without --film when you need to see the clip scenes and the hand-offs) and LOOK at the frames (Read tool). Render your whole range at ~0.33s spacing at the end and review every frame: no gaps, no overlaps, no content under the caption pill (y > ~915), payoffs on their words, nothing static > 0.6s. Fix JS errors (the renderer prints them).
Return a concise report: each finding id → fixed / skipped (why), plus any new problems you found and fixed.`

log(`fixing ${PARTS.length} part(s) in ${WEB}: ${PARTS.map(p => p.k).join(', ')}`)
phase('Fix')
const out = await pipeline(PARTS,
  p => agent(`${COMMON}\n\nYOUR PART: film_${p.k}. Your files (only these): ${p.files}. Your range: ${p.range}. ${p.extra}\n\nFindings to apply (JSON): ${p.src}`, { label: `fix:${p.k}`, phase: 'Fix' }),
  (rep, p) => agent(`You are an independent reviewer of one section of a motion-graphics film (HTML/JS). Working dir ${WEB}; rules in FILM-BRIEF.md; timeline in LINES.txt. The section is film_${p.k} (${p.range}); it was just fixed (fixer report below). Render the whole range WITHOUT --film (so clips and captions appear) at 0.25s spacing: '${RENDER} --times <list> --out ${SCRATCH}/fixcheck_${p.k}' and look at every frame with the Read tool (tile them into contact sheets with PIL; or in one step: 'python3 ${SKILL}/scripts/render/sheets.py --proj ${PROJ} --start <s> --end <s> --fps 4 --fresh --out ${SCRATCH}/fixcheck_${p.k}/sheets', which renders fresh frames and labels each tile with time, section and the word being sung). Report anything still wrong: gaps/blank frames, overlaps, text clipped or under the caption pill, visuals off their words, static holds > 0.6s, JS errors, vague labels, anything that looks cheap. If you find problems that are clearly fixable in ${p.files} without risk, FIX them yourself (same rules: anchors via LID/WT/sec/CLIPBY, no hard-coded seconds, only those files), re-render and confirm. Return: what you checked, what you fixed, what remains.\n\nFIXER REPORT:\n${rep || '(the fixer returned no report — treat every finding in the findings file as still open and check it)'}`, { label: `check:${p.k}`, phase: 'Check' }).then(c => ({ part: p.k, fix: rep, check: c })),
)
const lost = PARTS.filter((p, i) => !out[i]).map(p => p.k)
if (lost.length) log(`no result for part(s): ${lost.join(', ')} — resume the run (resumeFromRunId) or re-run those parts`)
return out
