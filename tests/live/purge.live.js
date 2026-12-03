// Live-integrasjonstest for purge-media (personvern for bilder, arbeidsmøtet 2026-12-03). Kjøres med
// `npm run test:live` mot tripbuilder-ai etter at purge-media er lagt ut og secret-en PURGE_MEDIA_TOKEN er satt
// (README, «Personvern for bilder»). Hoppes over uten PURGE_MEDIA_TOKEN i .env, eller når funksjonen ikke svarer.
//
// Lager en arrangør med to publiserte turer: én som sluttet for 40 dager siden og én som sluttet i går. Hver får et
// galleribilde og en godkjent innsending med bildebevis. Kaller funksjonen to ganger og sjekker at bare den gamle
// turen mistet filene og radene (innsendingen står med status), og at andre kall ikke endrer testens filer og rader. Sletter alt etterpå.
//
// SUPABASE_SECRET_KEY og PURGE_MEDIA_TOKEN brukes bare her. De har ikke VITE_-prefiks og havner aldri i frontend.
// NB: Funksjonen rydder alle utløpte turer i prosjektet, ikke bare testens. Det er den samme jobben som Cron gjør.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { buildMockDraft } from '../../src/lib/mockAgent.js'
import { draftRows } from '../../src/lib/draftRows.js'
import { saveDraftRows } from '../../src/lib/draftSave.js'
import { publishTripWith } from '../../src/lib/liveApi.js'
import { shiftDate } from '../../src/lib/core.js'
import { osloDate } from '../../src/lib/mediaRetention.js'
import { seedDraft } from '../../src/data/demo.js'

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const token = process.env.PURGE_MEDIA_TOKEN
const missing = [!url && 'VITE_SUPABASE_URL', !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY', !secretKey && 'SUPABASE_SECRET_KEY', !token && 'PURGE_MEDIA_TOKEN'].filter(Boolean)
const FUNCTION_URL = url ? `${url.replace(/\/+$/, '')}/functions/v1/purge-media` : ''

/** Kaller purge-media. Gir HTTP-status og JSON-svar (eller null). */
async function purge(key) {
  const headers = { apikey: publishableKey, 'Content-Type': 'application/json' }
  if (key !== undefined) headers['x-purge-token'] = key
  const res = await fetch(FUNCTION_URL, { method: 'POST', headers, body: '{}' })
  let body = null
  try { body = await res.json() } catch { /* ikke JSON */ }
  return { status: res.status, body }
}

/** Grunnen til å hoppe over, eller false. Funksjonen regnes som lagt ut når et kall uten nøkkel gir 401. */
async function skipReason() {
  if (missing.length) return `mangler ${missing.join(', ')} i .env – live-testen av purge-media hoppes over`
  try {
    const probe = await purge(undefined)
    if (probe.status === 401) return false
    if (probe.status === 503) return 'purge-media mangler PURGE_MEDIA_TOKEN som secret i Supabase – testen hoppes over'
    return `purge-media er ikke lagt ut (svarte ${probe.status}) – testen hoppes over`
  } catch (error) {
    return `purge-media kunne ikke nås (${error.message}) – testen hoppes over`
  }
}

const skip = await skipReason()
if (skip) console.log(`# ${skip}`)

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const run = randomUUID().slice(0, 8)
const password = `Purge-${randomUUID()}`
const userIds = []
const tripIds = []
const uploaded = []
const BUCKET = 'trip-media'
// Et bilde på 1 x 1 piksel. Lagringen sjekker filtypen fra contentType, ikke innholdet.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')

const request = { destination: 'Budapest', start_date: '2027-08-01', end_date: '2027-08-02', participant_count: 4, team_count: 1, post_count: 1, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

describe('purge-media sletter bilder 30 dager etter turen', { skip }, () => {
  let admin
  let org
  const old = {}
  const recent = {}

  /** Publisert tur som sluttet `daysAgo` dager før i dag (Oslo), med et galleribilde og en godkjent innsending med bilde. */
  async function tripEndedDaysAgo(daysAgo) {
    const c = createClient(url, publishableKey, noSession)
    const signIn = await c.auth.signInWithPassword({ email: org.email, password })
    if (signIn.error) throw signIn.error
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(c, rows), { ok: true })
    assert.equal((await publishTripWith(c, rows.trip.id)).ok, true)

    const end = shiftDate(osloDate(), -daysAgo)
    const dates = await admin.from('trips').update({ start_date: shiftDate(end, -1), end_date: end }).eq('id', rows.trip.id)
    assert.ifError(dates.error)

    const upload = async () => {
      const path = `${rows.trip.id}/${org.id}/${randomUUID()}.jpg`
      const { error } = await admin.storage.from(BUCKET).upload(path, new Blob([JPEG], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: false })
      assert.ifError(error)
      uploaded.push(path)
      return path
    }
    const photoPath = await upload()
    const photo = await admin.from('photos').insert({ trip_id: rows.trip.id, uploaded_by: org.id, storage_path: photoPath }).select('id').single()
    assert.ifError(photo.error)
    const proofPath = await upload()
    const submission = await admin.from('submissions').insert({
      trip_id: rows.trip.id, team_id: rows.teams[0].id, checkpoint_id: rows.checkpoints[0].id, submitted_by: org.id,
      note: 'Vi fant posten', status: 'approved', storage_path: proofPath,
    }).select('id').single()
    assert.ifError(submission.error)
    return { tripId: rows.trip.id, photoPath, proofPath, photoId: photo.data.id, submissionId: submission.data.id }
  }

  const fileExists = async (path) => !(await admin.storage.from(BUCKET).download(path)).error
  const photoRow = async (id) => (await admin.from('photos').select('id').eq('id', id).maybeSingle()).data
  const submissionRow = async (id) => (await admin.from('submissions').select('id,status,note,storage_path').eq('id', id).single()).data

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    const email = `purge-${run}@example.com`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userIds.push(data.user.id)
    org = { id: data.user.id, email }
    Object.assign(old, await tripEndedDaysAgo(40))
    Object.assign(recent, await tripEndedDaysAgo(1))
  })

  after(async () => {
    if (!admin) return
    if (uploaded.length) {
      const { error } = await admin.storage.from(BUCKET).remove(uploaded)
      if (error) console.log(`# Rydding av filer feilet: ${error.message}`)
    }
    if (tripIds.length) {
      const { error } = await admin.from('trips').delete().in('id', tripIds)
      if (error) console.log(`# Rydding av turer feilet: ${error.message}`)
    }
    for (const id of userIds) {
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) console.log(`# Rydding av bruker ${id} feilet: ${error.message}`)
    }
  })

  test('uten nøkkel eller med feil nøkkel gir 401, og ingenting slettes', async () => {
    assert.equal((await purge(undefined)).status, 401)
    assert.equal((await purge(`${token}x`)).status, 401)
    assert.equal((await purge('')).status, 401)
    assert.equal(await fileExists(old.photoPath), true)
    assert.ok(await photoRow(old.photoId))
  })

  test('første kall sletter bildene på turen som sluttet for 40 dager siden, og innsendingen står', async () => {
    const first = await purge(token)
    assert.equal(first.status, 200, JSON.stringify(first.body))
    assert.equal(first.body.ok, true)

    assert.equal(await fileExists(old.photoPath), false, 'galleribildet er slettet')
    assert.equal(await fileExists(old.proofPath), false, 'bildebeviset er slettet')
    assert.equal(await photoRow(old.photoId), null, 'bilderaden er fjernet')
    assert.deepEqual(await submissionRow(old.submissionId), { id: old.submissionId, status: 'approved', note: 'Vi fant posten', storage_path: null })

    assert.equal(await fileExists(recent.photoPath), true, 'turen som sluttet i går, er urørt')
    assert.equal(await fileExists(recent.proofPath), true)
    assert.ok(await photoRow(recent.photoId))
    assert.equal((await submissionRow(recent.submissionId)).storage_path, recent.proofPath)
  })

  test('andre kall endrer ingenting for testens turer (idempotent)', async () => {
    const second = await purge(token)
    assert.equal(second.status, 200, JSON.stringify(second.body))
    assert.equal(second.body.ok, true)
    // Bare testens egne filer og rader sjekkes: funksjonen rydder alle utløpte turer i prosjektet
    assert.equal(await fileExists(old.photoPath), false)
    assert.equal(await photoRow(old.photoId), null)
    assert.equal((await submissionRow(old.submissionId)).storage_path, null)
    assert.equal(await fileExists(recent.photoPath), true)
    assert.equal((await submissionRow(old.submissionId)).status, 'approved')
  })
})
