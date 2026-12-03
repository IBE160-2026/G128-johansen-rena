// Live-integrasjonstest for publisering (Story 2.7 live). Kjøres med `npm run test:live` mot tripbuilder-ai etter at
// migrasjonen 202612020001_story_2_7_publish.sql er kjørt. Lager to arrangører med admin-API-et og en anonym deltaker,
// lagrer utkast for arrangør A, publiserer med publish_trip og sletter alt etterpå.
// Bruker de samme funksjonene som appen (liveApi.js) med testklientene.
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
import { loadShareWith, publishTripWith } from '../../src/lib/liveApi.js'
import { seedDraft } from '../../src/data/demo.js'

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const missing = [!url && 'VITE_SUPABASE_URL', !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY', !secretKey && 'SUPABASE_SECRET_KEY'].filter(Boolean)
const skip = missing.length ? `mangler ${missing.join(', ')} i .env – live-testen hoppes over` : false
if (skip) console.log(`# ${skip}`)

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const run = randomUUID().slice(0, 8)
const password = `Pub-${randomUUID()}`
const userIds = []
const tripIds = []
const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/

const request = { destination: 'Budapest', start_date: '2027-08-01', end_date: '2027-08-02', participant_count: 8, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

const client = () => createClient(url, publishableKey, noSession)

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

describe('publisering i live', { skip }, () => {
  let admin, organizerA, organizerB, trip, code

  async function signIn(label) {
    const email = `pub-${label}-${run}@example.com`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userIds.push(data.user.id)
    const c = client()
    const res = await c.auth.signInWithPassword({ email, password })
    if (res.error) throw res.error
    return c
  }

  async function saveTrip(c) {
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(c, rows), { ok: true })
    return rows.trip
  }

  const statusOf = async (id) => {
    const { data, error } = await admin.from('trips').select('status').eq('id', id).single()
    assert.ifError(error)
    return data.status
  }

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    organizerA = await signIn('a')
    organizerB = await signIn('b')
    trip = await saveTrip(organizerA)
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

  test('direkte oppdatering til published avvises (ingen trip_access-rad)', async () => {
    const res = await organizerA.from('trips').update({ status: 'published' }).eq('id', trip.id).select('id')
    assert.ok(res.error, 'oppdateringen skal avvises av triggeren')
    assert.equal(await statusOf(trip.id), 'draft')
  })

  test('en ny tur kan ikke settes inn som publisert (202612020002)', async () => {
    const id = randomUUID()
    tripIds.push(id)
    const res = await organizerA.from('trips').insert({ id, slug: `pub-insert-${run}`, name: 'Rett til publisert', start_date: '2026-12-01', end_date: '2026-12-02', status: 'published' })
    assert.ok(res.error, 'innsettingen skal avvises av triggeren')
    const { data, error } = await admin.from('trips').select('id').eq('id', id)
    assert.ifError(error)
    assert.equal(data.length, 0)
  })

  test('en annen arrangør får NOT_FOUND, og ingenting endres', async () => {
    assert.deepEqual(await publishTripWith(organizerB, trip.id), { ok: false, error: { code: 'NOT_FOUND' } })
    assert.equal(await statusOf(trip.id), 'draft')
    assert.deepEqual(await publishTripWith(organizerB, randomUUID()), { ok: false, error: { code: 'NOT_FOUND' } })
  })

  test('arrangøren publiserer og får en turkode på 6 tegn', async () => {
    const result = await publishTripWith(organizerA, trip.id)
    assert.equal(result.ok, true)
    code = result.data.code
    assert.match(code, CODE)
    assert.equal(await statusOf(trip.id), 'published')
  })

  test('delingssiden gir koden til arrangøren, ikke til andre', async (t) => {
    t.mock.method(console, 'warn', () => {})
    assert.deepEqual(await loadShareWith(organizerA, trip.slug), { ok: true, data: { trip: { id: trip.id, slug: trip.slug, name: trip.name }, code } })
    assert.deepEqual(await loadShareWith(organizerB, trip.slug), { ok: false, error: { code: 'NOT_FOUND' } })
    const direct = await organizerB.rpc('get_join_code', { p_trip: trip.id })
    assert.ok(direct.error, 'get_join_code skal avvise en annen arrangør')
    assert.equal(direct.data, null)
  })

  test('trip_access kan ikke leses direkte av klienten', async () => {
    const res = await organizerA.schema('private').from('trip_access').select('code').eq('trip_id', trip.id)
    assert.ok(res.error || (Array.isArray(res.data) && res.data.length === 0), 'tabellen skal ikke kunne leses')
  })

  test('ny publisering gir ALREADY_PUBLISHED', async () => {
    assert.deepEqual(await publishTripWith(organizerA, trip.id), { ok: false, error: { code: 'ALREADY_PUBLISHED' } })
    const again = await loadShareWith(organizerA, trip.slug)
    assert.equal(again.data?.code, code, 'koden er den samme')
  })

  test('en publisert tur kan ikke settes tilbake til utkast eller slettes', async () => {
    const back = await organizerA.from('trips').update({ status: 'draft' }).eq('id', trip.id).select('id')
    assert.ok(back.error, 'tilbake til utkast skal avvises av triggeren')
    assert.equal(await statusOf(trip.id), 'published')
    await organizerA.from('trips').delete().eq('id', trip.id)
    const { data, error } = await admin.from('trips').select('id').eq('id', trip.id)
    assert.ifError(error)
    assert.equal(data.length, 1)
  })

  test('andre felt kan fortsatt endres på en publisert tur', async () => {
    const res = await organizerA.from('trips').update({ announcement: `Velkommen ${run}` }).eq('id', trip.id).select('id')
    assert.ifError(res.error)
    assert.equal(res.data?.length, 1)
  })

  test('en ny bruker blir med med riktig kode, ikke med feil kode', async (t) => {
    const anon = client()
    const signIn = await anon.auth.signInAnonymously()
    if (signIn.error) { t.skip(`anonym innlogging er ikke slått på i prosjektet (${signIn.error.message})`); return }
    userIds.push(signIn.data.user.id)
    const wrong = code === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA'
    const bad = await anon.rpc('join_trip', { p_slug: trip.slug, p_code: wrong, p_name: 'Deltaker' })
    assert.ok(bad.error, 'feil kode skal avvises')
    const none = await admin.from('trip_members').select('id').eq('trip_id', trip.id).eq('user_id', signIn.data.user.id)
    assert.ifError(none.error)
    assert.equal(none.data.length, 0)
    const joined = await anon.rpc('join_trip', { p_slug: trip.slug, p_code: code, p_name: 'Deltaker' })
    assert.ifError(joined.error)
    assert.equal(joined.data, trip.id)
    const member = await admin.from('trip_members').select('role,display_name').eq('trip_id', trip.id).eq('user_id', signIn.data.user.id).single()
    assert.ifError(member.error)
    assert.deepEqual(member.data, { role: 'participant', display_name: 'Deltaker' })
    const share = await anon.rpc('get_join_code', { p_trip: trip.id })
    assert.ok(share.error, 'en deltaker får ikke koden')
  })
})
