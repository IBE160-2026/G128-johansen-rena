// Live-integrasjonstest for generering og lagring av utkast (Story 2.4). Kjøres med `npm run test:live` mot
// tripbuilder-ai etter at migrasjonen er kjørt og generate-trip er lagt ut. Lager en arrangør med admin-API-et
// og sletter alt etterpå. Mock-testen kjøres bare når GENERATE_TRIP_MOCK=1 også står i .env lokalt, som signal
// om at secret-en er satt på prosjektet (testen kan ikke lese secrets).
//
// SUPABASE_SECRET_KEY brukes bare her. Den har ikke VITE_-prefiks og havner aldri i frontend eller dist/.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { validateTrip } from '../../src/lib/validate.js'
import { buildMockDraft } from '../../src/lib/mockAgent.js'
import { draftRows } from '../../src/lib/draftRows.js'
import { saveDraftRows } from '../../src/lib/draftSave.js'
import { seedDraft } from '../../src/data/demo.js'
import { anonSkipReason } from './anonSkip.js'

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const missing = [!url && 'VITE_SUPABASE_URL', !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY', !secretKey && 'SUPABASE_SECRET_KEY'].filter(Boolean)
const skip = missing.length ? `mangler ${missing.join(', ')} i .env – live-testen hoppes over` : false
const mockSkip = skip || (process.env.GENERATE_TRIP_MOCK === '1' ? false : 'GENERATE_TRIP_MOCK=1 står ikke i .env – mock-testen hoppes over')
if (skip) console.log(`# ${skip}`)

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const run = randomUUID().slice(0, 8)
const password = `Gen-${randomUUID()}`
const userIds = []
const tripIds = []

const request = { destination: 'Budapest', start_date: '2027-06-01', end_date: '2027-06-02', participant_count: 8, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

const client = () => createClient(url, publishableKey, noSession)

/** Kaller generate-trip og gir HTTP-status og JSON-svar (også ved feilstatus). */
async function invoke(c, body = request) {
  const { data, error } = await c.functions.invoke('generate-trip', { body })
  if (!error) return { status: 200, body: data }
  const response = error.context
  let json = null
  try { json = await response?.json?.() } catch { json = null }
  return { status: response?.status ?? 0, body: json }
}

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

describe('generate-trip og lagring av utkast', { skip }, () => {
  let admin, organizer

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    const email = `gen-${run}@example.com`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userIds.push(data.user.id)
    organizer = client()
    const signIn = await organizer.auth.signInWithPassword({ email, password })
    if (signIn.error) throw signIn.error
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

  // Migrasjon 202612030001. Egen bruker, så de andre testene ikke bruker av grensen.
  test('grensen for utkast: 10 plasser, så nei', async () => {
    const email = `grense-${run}@example.com`
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error) throw created.error
    userIds.push(created.data.user.id)
    const user = client()
    const signIn = await user.auth.signInWithPassword({ email, password })
    if (signIn.error) throw signIn.error
    const answers = []
    for (let i = 0; i < 11; i += 1) {
      const { data, error } = await user.rpc('claim_ai_generation')
      assert.equal(error, null)
      answers.push(data)
    }
    assert.deepEqual(answers, [...Array(10).fill(true), false])
    // med mock går funksjonen helt fram til grensen, og skal stoppe der
    if (!mockSkip) {
      const { status, body } = await invoke(user)
      assert.equal(status, 429)
      assert.equal(body?.error?.code, 'LIMIT_REACHED')
    }
  })

  test('kall uten innlogging avvises', async () => {
    const { status, body } = await invoke(client())
    assert.equal(status, 401)
    if (body?.error?.code) assert.equal(body.error.code, 'UNAUTHORIZED')
  })

  test('kall fra anonym bruker avvises med UNAUTHORIZED', async (t) => {
    const anon = client()
    const { data, error } = await anon.auth.signInAnonymously()
    if (error) { t.skip(anonSkipReason(error)); return }
    userIds.push(data.user.id)
    const { status, body } = await invoke(anon)
    assert.equal(status, 401)
    assert.equal(body?.error?.code, 'UNAUTHORIZED')
  })

  test('ugyldig forespørsel gir INVALID_REQUEST', async () => {
    const { status, body } = await invoke(organizer, { ...request, destination: '' })
    assert.equal(status, 400)
    assert.equal(body?.error?.code, 'INVALID_REQUEST')
  })

  test('med GENERATE_TRIP_MOCK=1 gir innlogget arrangør et gyldig mock-utkast', { skip: mockSkip }, async () => {
    const { status, body } = await invoke(organizer)
    assert.equal(status, 200)
    assert.equal(body.ok, true)
    assert.deepEqual(validateTrip(body.draft, request), { ok: true })
    assert.ok(body.draft.checkpoints.every((cp) => /^[0-9a-f-]{36}$/.test(cp.id) && cp.status === 'active'))
  })

  test('klienten lagrer et gyldig utkast som tur med status draft', async () => {
    const draft = freshIds(buildMockDraft(request, seedDraft))
    const rows = draftRows(draft, request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    const result = await saveDraftRows(organizer, rows)
    assert.deepEqual(result, { ok: true })
    const { data: trip, error } = await organizer.from('trips').select('id,status,area,theme,slug').eq('id', rows.trip.id).single()
    assert.ifError(error)
    assert.equal(trip.status, 'draft')
    assert.deepEqual(trip.area, draft.trip.area)
    assert.deepEqual(trip.theme, draft.trip.theme)
    for (const [table, count] of [['program_items', rows.program_items.length], ['checkpoints', 3], ['teams', 2]]) {
      const { count: actual, error: countError } = await organizer.from(table).select('id', { count: 'exact', head: true }).eq('trip_id', rows.trip.id)
      assert.ifError(countError)
      assert.equal(actual, count, table)
    }
  })

  test('feiler en innsetting etter turen, slettes turen igjen', async () => {
    const draft = freshIds(buildMockDraft(request, seedDraft))
    const rows = draftRows(draft, request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    rows.checkpoints[0].points = 9999 // bryter CHECK (points 0–500)
    const result = await saveDraftRows(organizer, rows)
    assert.equal(result.ok, false)
    assert.equal(result.stage, 'checkpoints')
    const { data, error } = await admin.from('trips').select('id').eq('id', rows.trip.id)
    assert.ifError(error)
    assert.deepEqual(data, [])
    const { data: items, error: itemsError } = await admin.from('program_items').select('id').eq('trip_id', rows.trip.id)
    assert.ifError(itemsError)
    assert.deepEqual(items, [])
  })

  test('en publisert tur kan ikke slettes av arrangøren', async () => {
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(organizer, rows), { ok: true })
    const published = await organizer.rpc('publish_trip', { p_trip: rows.trip.id }) // eneste vei til published (Story 2.7)
    assert.ifError(published.error)
    assert.match(published.data, /^[A-HJ-NP-Z2-9]{6}$/)
    const stored = await admin.from('trips').select('status').eq('id', rows.trip.id).single()
    assert.ifError(stored.error)
    assert.equal(stored.data.status, 'published')
    await organizer.from('trips').delete().eq('id', rows.trip.id)
    const { data, error } = await admin.from('trips').select('id').eq('id', rows.trip.id)
    assert.ifError(error)
    assert.ok(Array.isArray(data))
    assert.equal(data.length, 1)
  })
})
