// Live-integrasjonstest for tilgangen til turer (Story 2.1). Kjøres med `npm run test:live` mot et eget
// Supabase-prosjekt (tripbuilder-ai, aldri «CharterFeber AI»). Lager to arrangører med admin-API-et,
// logger inn med magisk lenke fra admin-API-et (ingen CAPTCHA, se emailUser.js), prøver direkte API-kall og sletter alt etterpå.
//
// SUPABASE_SECRET_KEY brukes bare her. Den har ikke VITE_-prefiks og havner aldri i frontend eller dist/.
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { anonSkipReason } from './anonSkip.js'
import { createEmailUser } from './emailUser.js'
import { isCaptchaError } from '../../src/lib/auth.js'
import { authErrorMessage } from '../../src/lib/auth.js'

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file) // allerede satte variabler overskrives ikke
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const missing = [!url && 'VITE_SUPABASE_URL', !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY', !secretKey && 'SUPABASE_SECRET_KEY'].filter(Boolean)
const skip = missing.length ? `mangler ${missing.join(', ')} i .env – live-testen hoppes over` : false
if (skip) console.log(`# ${skip}`)

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const run = randomUUID().slice(0, 8)
const userIds = []
const tripIds = []

function client() {
  return createClient(url, publishableKey, noSession)
}

async function makeOrganizer(admin, letter, email = `rls-${letter}-${run}@example.com`) {
  return createEmailUser(admin, { url, publishableKey, email, onCreated: (id) => userIds.push(id) })
}

async function createTrip(c, letter) {
  const id = randomUUID()
  tripIds.push(id)
  const { error } = await c.from('trips').insert({ id, slug: `rls-${letter}-${run}`, name: `RLS-test ${letter.toUpperCase()}`, start_date: '2027-05-01', end_date: '2027-05-02' })
  if (error) throw error
  return id
}

describe('RLS for turer med to arrangører', { skip }, () => {
  let admin, a, b, tripA, tripB

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    a = await makeOrganizer(admin, 'a')
    b = await makeOrganizer(admin, 'b')
    tripA = await createTrip(a.client, 'a')
    tripB = await createTrip(b.client, 'b')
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

  test('ny tur er et utkast, og arrangøren har en organizer-rad', async () => {
    const { data: trip, error } = await a.client.from('trips').select('id,status,area,theme').eq('id', tripA).single()
    assert.ifError(error)
    assert.equal(trip.status, 'draft')
    assert.equal(trip.area, null)
    assert.equal(trip.theme, null)
    const { data: member, error: memberError } = await a.client.from('trip_members').select('user_id,role,display_name').eq('trip_id', tripA).single()
    assert.ifError(memberError)
    assert.deepEqual(member, { user_id: a.id, role: 'organizer', display_name: a.email.split('@')[0] })
  })

  test('hver arrangør leser bare sin egen tur', async () => {
    const own = await a.client.from('trips').select('id').in('id', tripIds)
    assert.ifError(own.error)
    assert.deepEqual(own.data.map((t) => t.id), [tripA])
    const other = await b.client.from('trips').select('id').in('id', tripIds)
    assert.ifError(other.error)
    assert.deepEqual(other.data.map((t) => t.id), [tripB])
  })

  test('B kan ikke lese turen eller medlemmene til A', async () => {
    const trip = await b.client.from('trips').select('id,name').eq('id', tripA)
    assert.ifError(trip.error)
    assert.equal(trip.data.length, 0)
    const members = await b.client.from('trip_members').select('id').eq('trip_id', tripA)
    assert.ifError(members.error)
    assert.equal(members.data.length, 0)
  })

  test('A kan endre navnet på sin egen tur', async () => {
    const res = await a.client.from('trips').update({ name: 'RLS-test A endret' }).eq('id', tripA).select('id')
    assert.ifError(res.error)
    assert.equal(res.data.length, 1)
    const { data } = await admin.from('trips').select('name').eq('id', tripA).single()
    assert.equal(data.name, 'RLS-test A endret')
    const back = await a.client.from('trips').update({ name: 'RLS-test A' }).eq('id', tripA)
    assert.ifError(back.error)
  })

  test('arrangør med for langt e-postnavn får visningsnavnet Arrangør', async () => {
    const prefix = 'rls-'
    const local = `${prefix}${'x'.repeat(51 - prefix.length - run.length)}${run}` // 51 tegn, gyldig (≤ 64)
    assert.equal(local.length, 51)
    const c = await makeOrganizer(admin, 'c', `${local}@example.com`)
    const tripC = await createTrip(c.client, 'c')
    const { data, error } = await c.client.from('trip_members').select('user_id,role,display_name').eq('trip_id', tripC).single()
    assert.ifError(error)
    assert.deepEqual(data, { user_id: c.id, role: 'organizer', display_name: 'Arrangør' })
  })

  test('B kan ikke endre turen til A', async () => {
    const res = await b.client.from('trips').update({ name: 'Kapret', status: 'published' }).eq('id', tripA).select('id')
    assert.ok(res.error || res.data.length === 0, 'oppdateringen skal ikke treffe noen rader')
    const { data } = await admin.from('trips').select('name,status').eq('id', tripA).single()
    assert.deepEqual(data, { name: 'RLS-test A', status: 'draft' })
  })

  test('B kan ikke slette turen til A', async () => {
    const res = await b.client.from('trips').delete().eq('id', tripA).select('id')
    assert.ok(res.error || res.data.length === 0, 'slettingen skal ikke treffe noen rader')
    const { data } = await admin.from('trips').select('id').eq('id', tripA)
    assert.equal(data.length, 1)
  })

  test('B kan ikke gjøre seg selv til arrangør av turen til A', async () => {
    const res = await b.client.from('trip_members').insert({ trip_id: tripA, user_id: b.id, display_name: 'B', role: 'organizer' })
    assert.ok(res.error, 'innsettingen skal avvises')
    const { data } = await admin.from('trip_members').select('user_id').eq('trip_id', tripA)
    assert.deepEqual(data.map((m) => m.user_id), [a.id])
  })

  test('ukjent e-post uten å lage bruker får ingen lenke, ingen bruker lages, og meldingen er om stengt registrering', async (t) => {
    const email = `rls-ukjent-${run}@example.com`
    const res = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    if (isCaptchaError(res.error)) { t.skip(`CAPTCHA (Turnstile) er slått på i Supabase, så signInWithOtp uten token avvises før e-posten sjekkes (${res.error.message})`); return }
    assert.ok(res.error, 'Supabase skal avvise en ukjent adresse når appen ikke lager brukere')
    assert.equal(authErrorMessage(res.error), 'Registrering av nye arrangører er stengt nå. Spør gruppen som drifter appen.', `fikk ${res.error.code}: ${res.error.message}`)
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
    assert.ifError(error)
    assert.equal(data.users.some((u) => u.email === email), false)
  })

  test('en anonym bruker kan ikke sette inn en tur', async (t) => {
    const anon = client()
    const signIn = await anon.auth.signInAnonymously()
    if (signIn.error) { t.skip(anonSkipReason(signIn.error)); return }
    userIds.push(signIn.data.user.id)
    const id = randomUUID()
    const res = await anon.from('trips').insert({ id, slug: `rls-anon-${run}`, name: 'Anonym tur', start_date: '2027-05-01', end_date: '2027-05-02' })
    if (!res.error) tripIds.push(id)
    assert.ok(res.error, 'innsettingen skal avvises av RLS')
    const { data } = await admin.from('trips').select('id').eq('id', id)
    assert.equal(data.length, 0)
  })
})
