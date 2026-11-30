// Live-integrasjonstest for redigering av utkast (Story 2.5 live). Kjøres med `npm run test:live` mot tripbuilder-ai.
// Lager to arrangører med admin-API-et, lagrer et utkast for arrangør A og en publisert tur, og sletter alt etterpå.
// Bruker de samme funksjonene som appen (liveApi.js og draftSync.js) med testklientene.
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
import { loadDraftTripWith, saveDraftChangesWith } from '../../src/lib/liveApi.js'
import { draftChanges } from '../../src/lib/draftSync.js'
import { updateArea, updateElement } from '../../src/lib/draftEdit.js'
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
const password = `Edit-${randomUUID()}`
const userIds = []
const tripIds = []

const request = { destination: 'Budapest', start_date: '2027-07-01', end_date: '2027-07-02', participant_count: 8, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

describe('redigering av utkast i live', { skip }, () => {
  let admin, organizerA, organizerB, draftRowsA, publishedRows

  async function signIn(label) {
    const email = `edit-${label}-${run}@example.com`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userIds.push(data.user.id)
    const c = createClient(url, publishableKey, noSession)
    const res = await c.auth.signInWithPassword({ email, password })
    if (res.error) throw res.error
    return c
  }

  async function saveTrip(client) {
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(client, rows), { ok: true })
    return rows
  }

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    organizerA = await signIn('a')
    organizerB = await signIn('b')
    draftRowsA = await saveTrip(organizerA)
    publishedRows = await saveTrip(organizerA)
    const published = await organizerA.from('trips').update({ status: 'published' }).eq('id', publishedRows.trip.id).select('id')
    assert.ifError(published.error)
    assert.equal(published.data?.length, 1)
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

  test('arrangøren henter utkastet sitt som TripDraft', async () => {
    const result = await loadDraftTripWith(organizerA, draftRowsA.trip.slug)
    assert.equal(result.ok, true)
    assert.equal(result.data.trip.id, draftRowsA.trip.id)
    assert.equal(result.data.checkpoints.length, 3)
    assert.equal(result.data.teams.length, 2)
    assert.match(result.data.program_items[0].start_time, /^\d{2}:\d{2}$/)
  })

  test('endret posttittel oppdaterer bare den posten, og endringen er der ved neste henting', async () => {
    const before = (await loadDraftTripWith(organizerA, draftRowsA.trip.slug)).data
    const target = before.checkpoints[1]
    const next = updateElement(before, 'checkpoints', target.id, { title: `Ny tittel ${run}` })
    const { patches, held } = draftChanges(before, next)
    assert.deepEqual(held, [])
    assert.deepEqual(patches, [{ table: 'checkpoints', id: target.id, patch: { title: `Ny tittel ${run}` } }])
    const saved = await saveDraftChangesWith(organizerA, patches)
    assert.equal(saved.ok, true)
    const after = (await loadDraftTripWith(organizerA, draftRowsA.trip.slug)).data
    assert.equal(after.checkpoints.find((cp) => cp.id === target.id).title, `Ny tittel ${run}`)
    for (const cp of before.checkpoints.filter((c) => c.id !== target.id)) {
      assert.deepEqual(after.checkpoints.find((c) => c.id === cp.id), cp)
    }
  })

  test('nytt område lagres i trips.area', async () => {
    const before = (await loadDraftTripWith(organizerA, draftRowsA.trip.slug)).data
    const area = { center: { lat: before.trip.area.center.lat, lng: before.trip.area.center.lng }, radius_m: 123 }
    const { patches } = draftChanges(before, updateArea(before, area))
    assert.equal((await saveDraftChangesWith(organizerA, patches)).ok, true)
    const after = (await loadDraftTripWith(organizerA, draftRowsA.trip.slug)).data
    assert.deepEqual(after.trip.area, area)
  })

  test('databasen avviser poeng utenfor 0–500 (CHECK), selv om klienten skulle sende det', async (t) => {
    t.mock.method(console, 'warn', () => {})
    const id = draftRowsA.checkpoints[0].id
    const result = await saveDraftChangesWith(organizerA, [{ table: 'checkpoints', id, patch: { points: 600 } }])
    assert.deepEqual(result, { ok: false, saved: [], error: { code: 'SAVE_FAILED' } })
  })

  test('en annen arrangør får ingen rad og kan ikke endre utkastet', async (t) => {
    t.mock.method(console, 'warn', () => {})
    assert.deepEqual(await loadDraftTripWith(organizerB, draftRowsA.trip.slug), { ok: false, error: { code: 'NOT_FOUND' } })
    const id = draftRowsA.checkpoints[0].id
    const result = await saveDraftChangesWith(organizerB, [{ table: 'checkpoints', id, patch: { title: 'Kapret' } }, { table: 'trips', id: draftRowsA.trip.id, patch: { name: 'Kapret' } }])
    assert.equal(result.ok, false)
    assert.deepEqual(result.saved, [])
    const { data, error } = await admin.from('checkpoints').select('title').eq('id', id).single()
    assert.ifError(error)
    assert.notEqual(data.title, 'Kapret')
    const trip = await admin.from('trips').select('name').eq('id', draftRowsA.trip.id).single()
    assert.ifError(trip.error)
    assert.notEqual(trip.data.name, 'Kapret')
  })

  test('en publisert tur hentes ikke som utkast', async () => {
    assert.deepEqual(await loadDraftTripWith(organizerA, publishedRows.trip.slug), { ok: false, error: { code: 'NOT_FOUND' } })
  })
})
