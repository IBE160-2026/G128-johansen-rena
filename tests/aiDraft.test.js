import test from 'node:test'
import assert from 'node:assert/strict'
import { TRIP_DRAFT_SCHEMA, aiError, attemptLogEntry, buildPrompt, defaultTeamCount, generateWithRetry, normalizeDraft, readClaudeResponse, claimGeneration, MAX_AI_DRAFTS_PER_USER, MAX_AI_POST_SUGGESTIONS } from '../src/lib/aiDraft.js'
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
  assert.deepEqual(await generateWithRetry(req(), refused.call, uuid), { ok: false, error: { code: 'AI_REFUSED' }, attempts: 1 })
  assert.equal(refused.prompts.length, 1)
  const notConfigured = fakeModel(aiError('AI_NOT_CONFIGURED'))
  assert.deepEqual(await generateWithRetry(req(), notConfigured.call, uuid), { ok: false, error: { code: 'AI_NOT_CONFIGURED' }, attempts: 1 })
  const unknown = fakeModel(new Error('nettverk'))
  assert.deepEqual(await generateWithRetry(req(), unknown.call, uuid), { ok: false, error: { code: 'AI_FAILED' }, attempts: 1 })
})

test('attempts: 1 ved godkjent første forsøk, 2 ved godkjent andre forsøk eller to avvisninger', async () => {
  assert.equal((await generateWithRetry(req(), fakeModel(claudeAnswer()).call, uuid)).attempts, 1)
  const second = await generateWithRetry(req(), fakeModel(null, claudeAnswer()).call, uuid)
  assert.equal(second.ok, true)
  assert.equal(second.attempts, 2)
  const failed = await generateWithRetry(req(), fakeModel(null, null).call, uuid)
  assert.equal(failed.error.code, 'VALIDATION_FAILED')
  assert.equal(failed.attempts, 2)
  assert.equal((await generateWithRetry(req({ destination: '' }), fakeModel().call, uuid)).attempts, 0)
})

test('KI-feil i andre forsøk gir feilkoden og attempts: 2', async () => {
  const result = await generateWithRetry(req(), fakeModel(null, aiError('AI_REFUSED')).call, uuid)
  assert.deepEqual(result, { ok: false, error: { code: 'AI_REFUSED' }, attempts: 2 })
})

test('for lang tekst avvises og gir nytt forsøk med feilen i prompten', async () => {
  const long = claudeAnswer()
  long.trip.description = 'x'.repeat(501)
  long.teams[0].name = 'L'.repeat(81)
  const model = fakeModel(long, claudeAnswer())
  const result = await generateWithRetry(req(), model.call, uuid)
  assert.equal(result.ok, true)
  assert.equal(result.attempts, 2)
  assert.match(model.prompts[1].user, /trip\.description: Teksten kan ha maks 500 tegn, men har 501\./)
  assert.match(model.prompts[1].user, /teams\[0\]\.name: Teksten kan ha maks 80 tegn/)
})

test('for lang tekst også etter nytt forsøk gir VALIDATION_FAILED, og teksten kuttes ikke', async () => {
  const long = claudeAnswer()
  long.checkpoints[1].description = 'x'.repeat(1001)
  const result = await generateWithRetry(req(), fakeModel(long, long).call, uuid)
  assert.equal(result.error.code, 'VALIDATION_FAILED')
  assert.equal(result.attempts, 2)
  assert.deepEqual(result.error.issues.map((issue) => issue.path), ['checkpoints[1].description'])
})

test('prompten sier at destinasjonen er hemmelig i tekstene deltakerne ser', () => {
  const { system } = buildPrompt(req())
  assert.match(system, /Destinasjonen er hemmelig/)
  assert.match(system, /trip\.name, trip\.description, trip\.announcement, programmet \(title og description\) og lagnavnene skal ikke nevne destinasjonen/)
  assert.match(system, /Postene \(checkpoints\) kan nevne stedene/)
})

test('et navn, program eller lag som nevner destinasjonen gir nytt forsøk med stien', async () => {
  const leak = claudeAnswer(req({ destination: 'Praha' }))
  leak.trip.name = 'Guttetur til Praha'
  leak.program_items[2].title = 'Lunsj i Praha'
  leak.teams[1].name = 'PRAHA-gutta'
  leak.checkpoints[0].description = 'Finn uret i Praha'
  const model = fakeModel(leak, claudeAnswer(req({ destination: 'Praha' })))
  const result = await generateWithRetry(req({ destination: 'Praha' }), model.call, uuid)
  assert.equal(result.ok, true)
  assert.equal(result.attempts, 2)
  assert.match(model.prompts[1].user, /trip\.name: Teksten nevner destinasjonen «Praha»/)
  assert.match(model.prompts[1].user, /program_items\[2\]\.title: Teksten nevner destinasjonen/)
  assert.match(model.prompts[1].user, /teams\[1\]\.name: Teksten nevner destinasjonen/)
  assert.doesNotMatch(model.prompts[1].user, /checkpoints\[0\]/)
})

test('lekkasje også etter nytt forsøk gir VALIDATION_FAILED, og teksten skrives ikke om', async () => {
  const leak = claudeAnswer(req({ destination: 'Praha' }))
  leak.trip.name = 'Guttetur til Praha'
  const result = await generateWithRetry(req({ destination: 'Praha' }), fakeModel(leak, leak).call, uuid)
  assert.equal(result.ok, false)
  assert.equal(result.draft, undefined) // ikke noe omskrevet utkast
  assert.equal(result.error.code, 'VALIDATION_FAILED')
  assert.equal(result.attempts, 2)
  assert.deepEqual(result.error.issues, [{ path: 'trip.name', message: 'Teksten nevner destinasjonen «Praha», som deltakerne ikke skal se før den vises. Skriv teksten uten destinasjonen.' }])
})

test('tekst på grensen i kodepunkter (500 emoji) godtas', async () => {
  const edge = claudeAnswer()
  edge.trip.description = '🏔'.repeat(500)
  const result = await generateWithRetry(req(), fakeModel(edge).call, uuid)
  assert.equal(result.ok, true)
  assert.equal(result.attempts, 1)
})

test('prompten har tekstgrensene', () => {
  const { system } = buildPrompt(req())
  assert.match(system, /trip\.name 2–120/)
  assert.match(system, /trip\.description maks 500/)
  assert.match(system, /trip\.announcement maks 500/)
  assert.match(system, /programpost title maks 120 og description maks 1000/)
  assert.match(system, /post title maks 120 og description maks 1000/)
  assert.match(system, /lagnavn maks 80/)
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
  assert.deepEqual(refused, { ok: false, error: { code: 'AI_REFUSED' }, attempts: 1 })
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
  const client = (answer) => ({ rpc: async (name, ...args) => { assert.equal(name, 'claim_ai_generation'); assert.deepEqual(args, []); if (answer instanceof Error) throw answer; return answer } })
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

test('claimGeneration: forslag til en post sender p_kind, utkast sender ingen argumenter (Story 6.1)', async () => {
  const calls = []
  const client = { rpc: async (...args) => { calls.push(args); return { data: true, error: null } } }
  assert.deepEqual(await claimGeneration(client), { ok: true })
  assert.deepEqual(await claimGeneration(client, 'draft'), { ok: true })
  assert.deepEqual(await claimGeneration(client, 'post'), { ok: true })
  assert.deepEqual(calls, [['claim_ai_generation'], ['claim_ai_generation'], ['claim_ai_generation', { p_kind: 'post' }]])
  const full = { rpc: async () => ({ data: false, error: null }) }
  assert.deepEqual(await claimGeneration(full, 'post'), { ok: false, code: 'LIMIT_REACHED' })
})

test('grensene i migrasjonen er de samme som i appen, og teksten sier ikke «prøv igjen»', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202612090002_story_6_1_post_suggestions.sql', import.meta.url), 'utf8')
  assert.equal(Number(/when 'draft' then (\d+)/.exec(sql)?.[1]), MAX_AI_DRAFTS_PER_USER)
  assert.equal(Number(/when 'post' then (\d+)/.exec(sql)?.[1]), MAX_AI_POST_SUGGESTIONS)
  assert.equal(MAX_AI_DRAFTS_PER_USER, 10)
  assert.equal(MAX_AI_POST_SUGGESTIONS, 30)
  // den gamle migrasjonen hadde samme tall for utkast
  const old = readFileSync(new URL('../supabase/migrations/202612030001_ai_generation_limit.sql', import.meta.url), 'utf8')
  assert.equal(Number(/v_max constant integer := (\d+);/.exec(old)?.[1]), MAX_AI_DRAFTS_PER_USER)
  assert.match(generateFailureText('LIMIT_REACHED'), /10 utkast/)
  assert.equal(canRetryGenerate('LIMIT_REACHED'), false)
})

test('attemptLogEntry: utfall, forsøk og kode, uten tekst fra turen', async () => {
  const ok = await generateWithRetry(req(), fakeModel(null, claudeAnswer()).call, uuid)
  assert.deepEqual(attemptLogEntry(ok, false), { outcome: 'ok', attempts: 2, mock: false })
  const failed = await generateWithRetry(req(), fakeModel(null, null).call, uuid)
  assert.deepEqual(attemptLogEntry(failed, true), { outcome: 'validation_failed', attempts: 2, code: 'VALIDATION_FAILED', mock: true })
  const refused = await generateWithRetry(req(), fakeModel(aiError('AI_REFUSED')).call, uuid)
  assert.deepEqual(attemptLogEntry(refused, false), { outcome: 'ai_error', attempts: 1, code: 'AI_REFUSED', mock: false })
  const line = JSON.stringify(attemptLogEntry(ok, false))
  assert.ok(!line.includes(req().description) && !line.includes('draft'), 'ingen tekst fra turen')
  assert.ok(!line.includes(ok.draft.trip.name), 'turnavnet er ikke i linjen')
  for (const entry of [ok, failed, refused].map((r) => attemptLogEntry(r, false))) {
    assert.ok(Object.keys(entry).every((key) => ['outcome', 'attempts', 'code', 'mock'].includes(key)), Object.keys(entry).join())
  }
})

test('mock med destinasjon på 200 tegn gir et gyldig utkast etter ett forsøk', async () => {
  const r = req({ destination: 'B'.repeat(MAX_DESTINATION) })
  const result = await generateWithRetry(r, fakeModel(() => claudeAnswer(r)).call, uuid)
  assert.equal(result.ok, true)
  assert.equal(result.attempts, 1)
  assert.ok([...result.draft.trip.name].length <= 120) // mocken bruker prøveturens destinasjon, ikke forespørselens
})
