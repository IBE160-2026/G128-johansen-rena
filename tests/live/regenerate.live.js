// Live-integrasjonstest for regenerate-part (Story 6.1). Kjøres med `npm run test:live` etter at migrasjonen
// 202612090002 er kjørt (`db push`) og funksjonen er lagt ut (`functions deploy regenerate-part`). Hoppes over uten
// nøkler i .env, og når funksjonen ikke finnes ennå (404 fra Supabase). Lager to arrangører med admin-API-et og
// sletter alt etterpå. Mock-testen kjøres bare når GENERATE_TRIP_MOCK=1 også står i .env lokalt, som signal om at
// secret-en er satt på prosjektet (testen kan ikke lese secrets).
//
// SUPABASE_SECRET_KEY brukes bare her. Den har ikke VITE_-prefiks og havner aldri i frontend eller dist/.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { buildMockDraft } from '../../src/lib/mockAgent.js'
import { draftRows } from '../../src/lib/draftRows.js'
import { saveDraftRows } from '../../src/lib/draftSave.js'
import { applyPostSuggestion } from '../../src/lib/draftEdit.js'
import { MAX_AI_DRAFTS_PER_USER, MAX_AI_POST_SUGGESTIONS } from '../../src/lib/aiDraft.js'
import { seedDraft } from '../../src/data/demo.js'
import { createEmailUser } from './emailUser.js'

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const missing = [!url && 'VITE_SUPABASE_URL', !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY', !secretKey && 'SUPABASE_SECRET_KEY'].filter(Boolean)
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const client = () => createClient(url, publishableKey, noSession)

/** Kaller regenerate-part og gir HTTP-status og JSON-svar (også ved feilstatus). */
async function invoke(c, body) {
  const { data, error } = await c.functions.invoke('regenerate-part', { body })
  if (!error) return { status: 200, body: data }
  const response = error.context
  let json = null
  try { json = await response?.json?.() } catch { json = null }
  return { status: response?.status ?? 0, body: json }
}

// Uten innlogging svarer funksjonen 401. 404 betyr at Supabase ikke finner funksjonen: den er ikke lagt ut ennå.
let skip = missing.length ? `mangler ${missing.join(', ')} i .env – live-testen hoppes over` : false
if (!skip) {
  const probe = await invoke(client(), { kind: 'post', id: 'x', instruction: 'Prøve', draft: {} })
  if (probe.status === 404) skip = 'regenerate-part er ikke lagt ut ennå (404) – live-testen hoppes over'
}
const mockSkip = skip || (process.env.GENERATE_TRIP_MOCK === '1' ? false : 'GENERATE_TRIP_MOCK=1 står ikke i .env – mock-testen hoppes over')
if (skip) console.log(`# ${skip}`)

const run = randomUUID().slice(0, 8)
const userIds = []
const tripIds = []
const request = { destination: 'Budapest', start_date: '2027-06-01', end_date: '2027-06-02', participant_count: 8, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

/** Lagrer et mock-utkast som tur for arrangøren og gir utkastet slik klienten har det (med turens id). */
async function saveDraft(organizer) {
  const withId = (x) => ({ ...x, id: randomUUID() })
  const fresh = buildMockDraft(request, seedDraft)
  const draft = { ...fresh, program_items: fresh.program_items.map(withId), checkpoints: fresh.checkpoints.map(withId), teams: fresh.teams.map(withId) }
  const rows = draftRows(draft, request, { tripId: randomUUID(), random: Math.random })
  tripIds.push(rows.trip.id)
  assert.deepEqual(await saveDraftRows(organizer, rows), { ok: true })
  return { ...draft, trip: { ...draft.trip, id: rows.trip.id, slug: rows.trip.slug } }
}

const ask = (draft, over = {}) => ({ kind: 'post', id: draft.checkpoints[0].id, instruction: 'Gjør posten vanskeligere', draft, ...over })

describe('regenerate-part', { skip }, () => {
  let admin, a, b, draftA, draftB, publishedB

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    a = (await createEmailUser(admin, { url, publishableKey, email: `regen-a-${run}@example.com`, onCreated: (id) => userIds.push(id) })).client
    b = (await createEmailUser(admin, { url, publishableKey, email: `regen-b-${run}@example.com`, onCreated: (id) => userIds.push(id) })).client
    draftA = await saveDraft(a)
    draftB = await saveDraft(b)
    publishedB = await saveDraft(b)
    const published = await b.rpc('publish_trip', { p_trip: publishedB.trip.id })
    assert.ifError(published.error)
  })

  after(async () => {
    if (!admin) return
    if (tripIds.length) {
      const { error } = await admin.from('trips').delete().in('id', tripIds)
      if (error) console.log(`# Rydding av turer feilet: ${error.message}`)
    }
    for (const id of userIds) {
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) console.log(`# Rydding av bruker ${id} feilet: ${error.message}`)
    }
  })

  test('kall uten innlogging avvises', async () => {
    const { status } = await invoke(client(), ask(draftA))
    assert.equal(status, 401)
  })

  test('for kort instruksjon gir INVALID_REQUEST', async () => {
    const { status, body } = await invoke(a, ask(draftA, { instruction: 'ab' }))
    assert.equal(status, 400)
    assert.equal(body?.error?.code, 'INVALID_REQUEST')
  })

  test('annen arrangør, publisert tur og ukjent post gir NOT_FOUND, uten at en plass er brukt', async () => {
    for (const [label, body] of [
      ['annen arrangørs utkast', ask(draftA)],
      ['publisert tur', ask(publishedB)],
      ['ukjent post', ask(draftB, { id: randomUUID() })],
      ['post fra en annen tur', ask(draftB, { id: draftA.checkpoints[0].id })],
    ]) {
      const { status, body: answer } = await invoke(b, body)
      assert.equal(status, 404, label)
      assert.equal(answer?.error?.code, 'NOT_FOUND', label)
    }
    // ingen av kallene har brukt av grensen: alle 30 plassene er ledige
    const answers = []
    for (let i = 0; i <= MAX_AI_POST_SUGGESTIONS; i += 1) {
      const { data, error } = await b.rpc('claim_ai_generation', { p_kind: 'post' })
      assert.equal(error, null)
      answers.push(data)
    }
    assert.deepEqual(answers, [...Array(MAX_AI_POST_SUGGESTIONS).fill(true), false])
    // og utkastene har sitt eget tak
    const draftClaim = await b.rpc('claim_ai_generation')
    assert.equal(draftClaim.error, null)
    assert.equal(draftClaim.data, true)
  })

  test('med alle 30 forslag brukt avviser funksjonen selv med LIMIT_REACHED', { skip: mockSkip }, async () => {
    // b har brukt alle plassene for forslag i testen over. Med mock går funksjonen helt fram til grensen.
    const { status, body } = await invoke(b, ask(draftB))
    assert.equal(status, 429)
    assert.equal(body?.error?.code, 'LIMIT_REACHED')
  })

  test('med GENERATE_TRIP_MOCK=1 gir arrangøren et gyldig forslag med samme id, og ingenting lagres', { skip: mockSkip }, async () => {
    const id = draftA.checkpoints[0].id
    const { status, body } = await invoke(a, ask(draftA))
    assert.equal(status, 200)
    assert.equal(body.ok, true)
    assert.equal(body.post.id, id)
    assert.equal(applyPostSuggestion(draftA, id, body.post, draftA.checkpoints[0]).ok, true)
    const { data, error } = await a.from('checkpoints').select('title,description,points').eq('id', id).single()
    assert.ifError(error)
    const old = draftA.checkpoints[0]
    assert.deepEqual(data, { title: old.title, description: old.description, points: old.points })
    // kallet tok én plass for forslag (kind 'post'), og ingen for utkast: 29 forslag og 10 utkast er igjen
    const claims = async (args, n) => {
      const answers = []
      for (let i = 0; i < n; i += 1) {
        const { data: ok, error: claimError } = args ? await a.rpc('claim_ai_generation', args) : await a.rpc('claim_ai_generation')
        assert.equal(claimError, null)
        answers.push(ok)
      }
      return answers
    }
    assert.deepEqual(await claims({ p_kind: 'post' }, MAX_AI_POST_SUGGESTIONS), [...Array(MAX_AI_POST_SUGGESTIONS - 1).fill(true), false])
    assert.deepEqual(await claims(null, MAX_AI_DRAFTS_PER_USER + 1), [...Array(MAX_AI_DRAFTS_PER_USER).fill(true), false])
  })
})
