#!/usr/bin/env node
// dryrun.mjs - run a Workflow script offline with stubbed hooks, to prove it parses and its prompts are right
// before spending an hour of agents on it.
//
// Usage:
//   node dryrun.mjs <script.js> '<args JSON>' [--chars N] [--full] [--check-paths] [--ignore PREFIX ...]
//   node dryrun.mjs audit.js "$(cat my-audit-args.json)" --check-paths
//
// What it checks:
//   - the file starts with `export const meta = {...}` and meta is a pure literal (evaluated in an empty context)
//     with name, description and phases[]; every phase used by phase()/agent({phase}) exists in meta.phases
//   - the body parses as plain JavaScript and runs to completion with stub hooks
//     (agent/pipeline/parallel/phase/log/budget/workflow) while Date.now / Math.random / new Date() throw
//   - prints every agent call: label, phase, schema yes/no, and the first N chars of its prompt (default 400)
//   - --check-paths: every absolute path in any prompt (no <placeholder>) must exist on disk; missing ones are listed
//     (--ignore PREFIX skips output paths the agents will create, e.g. --ignore PROJ/work)
// Stub agent() returns a value generated from the schema (or a short text), so later stages run too.
// Exit code 1 on any failure.
import fs from 'node:fs'
import os from 'node:os'
import vm from 'node:vm'

const argv = process.argv.slice(2)
if (argv.length < 1) { console.error('usage: node dryrun.mjs <script.js> [argsJSON] [--chars N] [--full] [--check-paths]'); process.exit(2) }
const file = argv[0]
const argsJson = argv[1] && !argv[1].startsWith('--') ? argv[1] : 'null'
const CHARS = argv.includes('--full') ? Infinity : Number((argv[argv.indexOf('--chars') + 1]) || 400) || 400
const CHECK_PATHS = argv.includes('--check-paths')
const IGNORE = argv.flatMap((a, k) => a === '--ignore' ? [argv[k + 1]] : [])   // output dirs agents create, e.g. PROJ/work
const src = fs.readFileSync(file, 'utf8')
let failed = false
const fail = m => { console.log('FAIL ' + m); failed = true }

// ---- meta: must be first, pure literal ----
if (!/^export const meta = \{/.test(src)) fail('script must begin with "export const meta = {"')
let i = src.indexOf('{'), depth = 0, q = null, end = -1
for (; i < src.length; i++) {
  const c = src[i]
  if (q) { if (c === '\\') { i++; continue } if (c === q) q = null; continue }
  if (c === '"' || c === "'" || c === '`') { q = c; continue }
  if (c === '{') depth++
  else if (c === '}') { depth--; if (depth === 0) { end = i; break } }
}
const metaSrc = src.slice(src.indexOf('{'), end + 1)
let meta = null
try { meta = vm.runInNewContext('(' + metaSrc + ')', Object.create(null)) } catch (e) { fail('meta is not a pure literal: ' + e.message) }
if (/\$\{|\.\.\./.test(metaSrc)) fail('meta uses template interpolation or spread')
{ // pure literal: once strings and comments are removed, only braces, brackets, keys, numbers, true/false/null remain
  const bare = metaSrc.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, '""')
  const bad = bare.match(/[^\s{}\[\]:,\w."'-]/g)
  if (bad) fail('meta is not a pure literal (found ' + [...new Set(bad)].join(' ') + ')')
}
if (meta) {
  if (!meta.name || !meta.description) fail('meta needs name and description')
  console.log(`meta: ${meta.name} · ${meta.description}`)
  console.log(`phases: ${(meta.phases || []).map(p => p.title).join(' | ')}`)
}
const metaPhases = new Set((meta && meta.phases || []).map(p => p.title))

// ---- stubs ----
const args = JSON.parse(argsJson)
const calls = [], phasesUsed = new Set(), logs = []
let curPhase = null
function fromSchema(s, key) {
  if (!s) return 'stub'
  if (s.enum) return s.enum[0]
  switch (s.type) {
    case 'object': {
      const o = {}
      for (const [k, v] of Object.entries(s.properties || {})) o[k] = fromSchema(v, k)
      return o
    }
    case 'array': {
      const it = s.items || {}
      if (it.properties && it.properties.letter && args && Array.isArray(args.parts))
        return args.parts.map(p => Object.assign(fromSchema(it), { letter: String(p.letter) }))
      return [fromSchema(it)]
    }
    case 'number': case 'integer': return 1
    case 'boolean': return true
    default: return key === 'id' ? 'stub-1' : 'stub'
  }
}
const agent = async (prompt, opts = {}) => {
  if (typeof prompt !== 'string' || !prompt.trim()) fail('agent() called with an empty prompt')
  const ph = opts.phase || curPhase
  if (ph) phasesUsed.add(ph)
  calls.push({ label: opts.label || '(no label)', phase: ph, schema: !!opts.schema, prompt })
  return opts.schema ? fromSchema(opts.schema) : `stub report from ${opts.label || 'agent'}`
}
const pipeline = async (items, ...stages) => Promise.all(items.map(async (it, idx) => {
  let r = it
  for (let k = 0; k < stages.length; k++) {
    try { r = await stages[k](r, it, idx) } catch (e) { console.log(`stage ${k} threw for item ${idx}: ${e.message}`); failed = true; return null }
  }
  return r
}))
const parallel = async thunks => Promise.all(thunks.map(t => t().catch(e => { console.log('thunk threw: ' + e.message); failed = true; return null })))
const phase = t => { curPhase = t; phasesUsed.add(t) }
const log = m => logs.push(m)
const budget = { total: null, spent: () => 0, remaining: () => Infinity }
const workflow = async () => { throw new Error('workflow() not stubbed in dryrun') }

// ---- run ----
const body = src.replace(/^export const meta = /, 'const meta = ')
const AsyncFunction = (async () => {}).constructor
const realNow = Date.now, realRandom = Math.random, RealDate = Date
let ret
try {
  Date.now = () => { throw new Error('Date.now() is not allowed in workflow scripts') }
  Math.random = () => { throw new Error('Math.random() is not allowed in workflow scripts') }
  globalThis.Date = new Proxy(RealDate, { construct(T, a) { if (!a.length) throw new Error('new Date() is not allowed'); return new T(...a) } })
  const fn = new AsyncFunction('args', 'agent', 'pipeline', 'parallel', 'phase', 'log', 'budget', 'workflow', body)
  ret = await fn(args, agent, pipeline, parallel, phase, log, budget, workflow)
} catch (e) {
  fail('script threw: ' + (e && e.stack || e))
} finally {
  Date.now = realNow; Math.random = realRandom; globalThis.Date = RealDate
}

for (const p of phasesUsed) if (!metaPhases.has(p)) fail(`phase "${p}" is used but not declared in meta.phases`)
for (const p of metaPhases) if (!phasesUsed.has(p)) console.log(`note: meta phase "${p}" was not used in this run`)
console.log(`\n${calls.length} agent call(s)`)
const MARKERS = ['YOUR TASK:', 'YOUR PART:', 'AUDITOR TASK WAS:', 'The section is ', 'All scene parts']
for (const c of calls) {
  console.log(`\n--- [${c.phase}] ${c.label}${c.schema ? ' (schema)' : ''} · ${c.prompt.length} chars`)
  console.log(c.prompt.slice(0, CHARS))
  // the shared context block makes every prompt start alike: also show where this agent's own task begins
  const at = MARKERS.map(m => c.prompt.indexOf(m)).filter(k => k >= CHARS).sort((a, b) => a - b)[0]
  if (at !== undefined && CHARS !== Infinity) console.log(`  ...[task @${at}] ` + c.prompt.slice(at, at + Math.min(CHARS, 300)))
}
if (logs.length) console.log('\nlog():\n  ' + logs.join('\n  '))
console.log('\nreturn value (stubbed): ' + String(JSON.stringify(ret)).slice(0, 300))

if (CHECK_PATHS) {
  const all = new Set()
  for (const c of calls) for (const m of c.prompt.matchAll(/(?:\/Users\/|~\/)[^\s'"`),;|]+/g)) {
    let p = m[0].replace(/[.:]+$/, '')
    if (/[<>{}*]|NNNN|\/(X|x)(\/|$)/.test(p)) continue   // placeholders such as <label>, {vocals,...}, fNNNNN.jpg
    all.add(p)
  }
  const missing = [...all].filter(p => !IGNORE.some(g => p.startsWith(g)) && !fs.existsSync(p.replace(/^~\//, os.homedir() + '/')))
  console.log(`\npaths referenced: ${all.size}, missing: ${missing.length}`)
  for (const p of missing) console.log('  MISSING ' + p)
}
if (failed) { console.log('\nDRYRUN FAILED'); process.exit(1) }
console.log('\nDRYRUN OK')
