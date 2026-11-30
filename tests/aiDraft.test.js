import test from 'node:test'
import assert from 'node:assert/strict'
import { TRIP_DRAFT_SCHEMA, aiError, buildPrompt, defaultTeamCount, generateWithRetry, normalizeDraft, readClaudeResponse, claimGeneration, MAX_AI_DRAFTS_PER_USER } from '../src/lib/aiDraft.js'
import { canRetryGenerate, generateFailureText } from '../src/lib/generate.js'
import { readFileSync } from 'node:fs'
import { buildMockDraft } from '../src/lib/mockAgent.js'
import { THEME_ACCENTS, THEME_ICONS, validateTrip, MAX_DESCRIPTION, MAX_DESTINATION, validateTripRequest } from '../src/lib/validate.js'
import { seedDraft } from '../src/data/demo.js'

const req = (over = {}) => ({ destination: 'Budapest', start_date: '2026-06-01', end_date: '2026-06-02', participant_count: 8, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.', ...over })

/** Et gyldig svar slik Claude gir det: uten id-er, status og position. */
function claudeAnswer(r = req()) {
  const draft = buildMockDraft(r, seedDraft)
  const strip = ({ id, status, position, ...rest }) => rest
  const { name, description, announcement, start_date, end_date, area, theme } = draft.trip
  return { trip: { name, description, announcement, start_date, end_date, area, theme }, program_items: draft.program_items.map(strip), checkpoints: draft.checkpoints.map(strip), teams: draft.teams.map(({ id, color, ...rest }) => rest) }
}

let counter = 0
const uuid = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`

/** Falsk callModel som gir svarene i rekkefølge og husker promptene. */
function fakeModel(...answers) {
  const prompts = []
  const call = async (prompt) => {
    prompts.push(prompt)
    const answer = answers[prompts.length - 1]
    if (answer instanceof Error) throw answer
    return typeof answer === 'function' ? answer() : answer
  }
  return { call, prompts }
}

test('gyldig første svar gir utkastet etter ett kall', async () => {
  const model = fakeModel(JSON.stringify(claudeAnswer()))
  const result = await generateWithRetry(req(), model.call, uuid)
  assert.equal(result.ok, true)
  assert.equal(model.prompts.length, 1)
  assert.deepEqual(validateTrip(result.draft, req()), { ok: true })
})

test('feil, så riktig: nøyaktig to kall, og andre prompt har issues fra valideringen', async () => {
  const bad = claudeAnswer()
  bad.checkpoints[0].points = 0
  const model = fakeModel(JSON.stringify(bad), JSON.stringify(claudeAnswer()))
  const result = await generateWithRetry(req(), model.call, uuid)
  assert.equal(result.ok, true)
  assert.equal(model.prompts.length, 2)
  assert.doesNotMatch(model.prompts[0].user, /checkpoints\[0\]\.points/)
  assert.match(model.prompts[1].user, /checkpoints\[0\]\.points: Poeng må være/)
})

test('feil to ganger gir VALIDATION_FAILED med issues etter nøyaktig to kall', async () => {
  const bad = claudeAnswer()
  bad.teams = []
  const model = fakeModel(bad, bad, claudeAnswer())
  const result = await generateWithRetry(req(), model.call, uuid)
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'VALIDATION_FAILED')
  assert.ok(result.error.issues.some((issue) => issue.path === 'teams'))
  assert.equal(model.prompts.length, 2)
})

test('ugyldig JSON og avkuttet svar (null) teller som feilet validering og gir nytt forsøk', async () => {
  const model = fakeModel('{"trip": {"name": "halv', claudeAnswer())
  const result = await generateWithRetry(req(), model.call, uuid)
  assert.equal(result.ok, true)
  assert.equal(model.prompts.length, 2)
  const twice = fakeModel(null, null)
  const failed = await generateWithRetry(req(), twice.call, uuid)
  assert.equal(failed.error.code, 'VALIDATION_FAILED')
  assert.equal(twice.prompts.length, 2)
})

test('avslag gir AI_REFUSED uten nytt forsøk, og andre feil gir egne koder', async () => {
  const refused = fakeModel(aiError('AI_REFUSED'), claudeAnswer())
  assert.deepEqual(await generateWithRetry(req(), refused.call, uuid), { ok: false, error: { code: 'AI_REFUSED' } })
  assert.equal(refused.prompts.length, 1)
  const notConfigured = fakeModel(aiError('AI_NOT_CONFIGURED'))
  assert.deepEqual(await generateWithRetry(req(), notConfigured.call, uuid), { ok: false, error: { code: 'AI_NOT_CONFIGURED' } })
  const unknown = fakeModel(new Error('nettverk'))
  assert.deepEqual(await generateWithRetry(req(), unknown.call, uuid), { ok: false, error: { code: 'AI_FAILED' } })
})

test('ugyldig forespørsel gir INVALID_REQUEST, og modellen kalles ikke', async () => {
  const model = fakeModel(claudeAnswer())
  const result = await generateWithRetry(req({ destination: '' }), model.call, uuid)
  assert.equal(result.error.code, 'INVALID_REQUEST')
  assert.ok(result.error.issues.length > 0)
  assert.equal(model.prompts.length, 0)
})

test('mock-svar (id-er fjernet) går gjennom samme normalisering og validering', async () => {
  const model = fakeModel(() => claudeAnswer(req({ team_count: 4, post_count: 7 })))
  const result = await generateWithRetry(req({ team_count: 4, post_count: 7 }), model.call, uuid)
  assert.equal(result.ok, true)
  assert.equal(result.draft.teams.length, 4)
  assert.equal(result.draft.checkpoints.length, 7)
})

test('normalizeDraft fyller inn manglende id-er og setter status og position på postene', () => {
  const raw = claudeAnswer()
  raw.teams[0].id = 'beholdt-id'
  const draft = normalizeDraft(JSON.stringify(raw), uuid)
  assert.equal(draft.teams[0].id, 'beholdt-id')
  const ids = [...draft.program_items, ...draft.checkpoints, ...draft.teams.slice(1)].map((x) => x.id)
  assert.ok(ids.every((id) => /^[0-9a-f-]{36}$/.test(id)))
  assert.equal(new Set(ids).size, ids.length)
  draft.checkpoints.forEach((cp, i) => { assert.equal(cp.status, 'active'); assert.equal(cp.position, i + 1) })
  assert.equal(raw.checkpoints[0].id, undefined, 'råsvaret endres ikke')
})

test('normalizeDraft gir null for svar som ikke kan tolkes', () => {
  assert.equal(normalizeDraft('ikke json', uuid), null)
  assert.equal(normalizeDraft('[1,2]', uuid), null)
  assert.equal(normalizeDraft(null, uuid), null)
  assert.equal(validateTrip(normalizeDraft('ikke json', uuid), req()).ok, false)
})

test('prompten har periode, antall og beskrivelse, og standard lagantall når det mangler', () => {
  const { system, user } = buildPrompt(req({ team_count: undefined, participant_count: 12 }))
  assert.match(user, /2026-06-01 til 2026-06-02/)
  assert.match(user, /Antall lag: nøyaktig 3/)
  assert.match(user, /Antall poster: nøyaktig 3/)
  assert.match(user, /<beskrivelse>\nTo dager i Budapest/)
  assert.match(system, /kobber/)
  assert.equal(defaultTeamCount(1), 1)
  assert.equal(defaultTeamCount(100), 6)
})

test('skjemaet bruker bare det strukturert output støtter', () => {
  const walk = (node, path) => {
    if (!node || typeof node !== 'object') return
    for (const banned of ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'format']) {
      assert.equal(node[banned], undefined, `${path} har ${banned}`)
    }
    if (node.type === 'object') {
      assert.equal(node.additionalProperties, false, `${path} mangler additionalProperties: false`)
      assert.deepEqual([...node.required].sort(), Object.keys(node.properties).sort(), `${path} må kreve alle felt`)
      for (const [key, child] of Object.entries(node.properties)) walk(child, `${path}.${key}`)
    }
    if (node.type === 'array') walk(node.items, `${path}[]`)
  }
  walk(TRIP_DRAFT_SCHEMA, 'draft')
  assert.deepEqual(TRIP_DRAFT_SCHEMA.properties.trip.properties.theme.properties.accent.enum, THEME_ACCENTS)
  assert.deepEqual(TRIP_DRAFT_SCHEMA.properties.trip.properties.theme.properties.icon.enum, THEME_ICONS)
})

test('readClaudeResponse: avslag kaster AI_REFUSED', () => {
  assert.throws(() => readClaudeResponse({ stop_reason: 'refusal', content: [] }), (error) => error.code === 'AI_REFUSED')
})

test('readClaudeResponse: avkuttet svar (max_tokens) gir null', () => {
  assert.equal(readClaudeResponse({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"trip":' }] }), null)
})

test('readClaudeResponse: ellers JSON-teksten fra tekstblokkene, andre blokker hoppes over', () => {
  const response = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"a":' }, { type: 'fallback' }, { type: 'text', text: '1}' }] }
  assert.equal(readClaudeResponse(response), '{"a":1}')
})

test('readClaudeResponse kobles til generateWithRetry: avslag gir AI_REFUSED, avkuttet gir nytt forsøk', async () => {
  const refused = await generateWithRetry(req(), async () => readClaudeResponse({ stop_reason: 'refusal', content: [] }), uuid)
  assert.deepEqual(refused, { ok: false, error: { code: 'AI_REFUSED' } })
  const answers = [{ stop_reason: 'max_tokens', content: [] }, { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(claudeAnswer()) }] }]
  let calls = 0
  const result = await generateWithRetry(req(), async () => readClaudeResponse(answers[calls++]), uuid)
  assert.equal(result.ok, true)
  assert.equal(calls, 2)
})

// Kostnadsvern: teksten sendes til Claude slik den kommer, så grensene må gjelde det som faktisk sendes
test('for lang destinasjon eller beskrivelse avvises før modellen kalles', async () => {
  const base = { destination: 'Bergen', start_date: '2026-06-01', end_date: '2026-06-03', participant_count: 8, description: 'Tre dager i Bergen med rebus, middag og felles program.' }
  const padding = ' '.repeat(100000)
  const cases = {
    destinasjon: { destination: 'B'.repeat(MAX_DESTINATION + 1) },
    'destinasjon med mellomrom rundt': { destination: `${padding}Bergen${padding}` },
    'beskrivelse med mellomrom rundt': { description: `${padding}${base.description}${padding}` },
    beskrivelse: { description: 'x'.repeat(MAX_DESCRIPTION + 1) },
  }
  for (const [name, change] of Object.entries(cases)) {
    let calls = 0
    const result = await generateWithRetry({ ...base, ...change }, async () => { calls += 1 }, () => 'id')
    assert.equal(result.error?.code, 'INVALID_REQUEST', name)
    assert.equal(calls, 0, name)
  }
  assert.equal(validateTripRequest({ ...base, destination: 'B'.repeat(MAX_DESTINATION) }).ok, true)
  assert.equal(validateTripRequest({ ...base, description: 'x'.repeat(MAX_DESCRIPTION) }).ok, true)
})

test('claimGeneration: bare et tydelig ja gir lov til å kalle KI-en', async () => {
  const client = (answer) => ({ rpc: async (name) => { assert.equal(name, 'claim_ai_generation'); if (answer instanceof Error) throw answer; return answer } })
  assert.deepEqual(await claimGeneration(client({ data: true, error: null })), { ok: true })
  for (const data of [false, null, undefined, 'true', 1]) {
    assert.deepEqual(await claimGeneration(client({ data, error: null })), { ok: false, code: 'LIMIT_REACHED' }, String(data))
  }
  // kan ikke grensen sjekkes (for eksempel fordi migrasjonen mangler), kalles KI-en ikke
  for (const failing of [client({ data: true, error: { message: 'function does not exist' } }), client(new Error('nett'))]) {
    const result = await claimGeneration(failing)
    assert.equal(result.ok, false)
    assert.equal(result.code, 'AI_FAILED')
  }
})

test('grensen i migrasjonen er den samme som i appen, og teksten sier ikke «prøv igjen»', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202611300001_ai_generation_limit.sql', import.meta.url), 'utf8')
  assert.equal(Number(/v_max constant integer := (\d+);/.exec(sql)?.[1]), MAX_AI_DRAFTS_PER_USER)
  assert.equal(MAX_AI_DRAFTS_PER_USER, 10)
  assert.match(generateFailureText('LIMIT_REACHED'), /10 utkast/)
  assert.equal(canRetryGenerate('LIMIT_REACHED'), false)
})
