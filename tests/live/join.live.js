// Live-integrasjonstest for å bli med (Story 3.1) og sanntid (Story 4.3 og 5.4). Kjøres med `npm run test:live`
// mot tripbuilder-ai etter at migrasjonene 202612030002_sanntid.sql og 202612030003_story_3_1_lagplassering.sql er kjørt.
// Krever at anonym innlogging er slått på i prosjektet (ellers hoppes testene over).
// Lager en arrangør med admin-API-et, publiserer en tur med to lag, lar tre anonyme deltakere bli med og sletter alt etterpå.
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
import { publishTripWith } from '../../src/lib/liveApi.js'
import { joinLive } from '../../src/lib/joinTrip.js'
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
const password = `Join-${randomUUID()}`
const userIds = []
const tripIds = []
const REALTIME_LIMIT_MS = 5000 // SM-5: innen 5 sekunder

const request = { destination: 'Budapest', start_date: '2027-08-01', end_date: '2027-08-02', participant_count: 6, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

const client = () => createClient(url, publishableKey, noSession)

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

/** Venter på første hendelse som `match` godtar, og gir tiden i millisekunder. Avviser etter `limit`. */
function waitForEvent(channel, table, filter, match, limit) {
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const timer = setTimeout(() => reject(new Error(`ingen hendelse fra ${table} innen ${limit} ms`)), limit)
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, (payload) => {
      if (!match(payload)) return
      clearTimeout(timer)
      resolve(Date.now() - start)
    })
  })
}

const subscribed = (channel) => new Promise((resolve, reject) => {
  channel.subscribe((status, error) => {
    if (status === 'SUBSCRIBED') resolve()
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(error ?? new Error(status))
  })
})

describe('bli med og sanntid i live', { skip }, () => {
  let admin, organizer, trip, code, teams
  const participants = []

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    const email = `join-${run}@example.com`
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error) throw created.error
    userIds.push(created.data.user.id)
    organizer = client()
    const res = await organizer.auth.signInWithPassword({ email, password })
    if (res.error) throw res.error
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(organizer, rows), { ok: true })
    trip = rows.trip
    teams = rows.teams
    const published = await publishTripWith(organizer, trip.id)
    assert.equal(published.ok, true)
    code = published.data.code
  })

  after(async () => {
    for (const c of [organizer, ...participants]) c?.removeAllChannels?.()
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

  const teamOf = async (userId) => {
    const { data, error } = await admin.from('trip_members').select('team_id').eq('trip_id', trip.id).eq('user_id', userId).single()
    assert.ifError(error)
    return data.team_id
  }

  test('tre deltakere blir med med små bokstaver i koden og fordeles på laget med færrest', async (t) => {
    assert.equal(teams.length, 2)
    const got = []
    for (let i = 1; i <= 3; i += 1) {
      const c = client()
      const session = await c.auth.signInAnonymously()
      if (session.error) { t.skip(`anonym innlogging er ikke slått på i prosjektet (${session.error.message})`); return }
      userIds.push(session.data.user.id)
      const result = await joinLive(c, { slug: trip.slug, name: `Deltaker ${i}`, code: code.toLowerCase(), userId: session.data.user.id })
      assert.equal(result.ok, true, result.message)
      participants.push(c)
      got.push(await teamOf(result.userId))
    }
    const [first, second, third] = got
    assert.ok(first && second && third, 'alle skal ha lag')
    assert.notEqual(first, second, 'de to første skal på hvert sitt lag')
    assert.equal(first, teams.find((team) => team.color === 'team-1').id, 'likt antall: team-1 først')
    assert.equal(third, first, 'tredje går til team-1 når lagene er like store igjen')
  })

  test('en som blir med på nytt, beholder laget', async (t) => {
    if (!participants.length) { t.skip('ingen deltakere'); return }
    const c = participants[1]
    const { data } = await c.auth.getUser()
    const before = await teamOf(data.user.id)
    const result = await joinLive(c, { slug: trip.slug, name: 'Nytt navn', code, userId: data.user.id })
    assert.equal(result.ok, true, result.message)
    assert.equal(await teamOf(data.user.id), before)
  })

  test(`deltakeren får endringer fra arrangøren innen ${REALTIME_LIMIT_MS / 1000} s (beskjed og lagflytting)`, async (t) => {
    if (!participants.length) { t.skip('ingen deltakere'); return }
    const participant = participants[0]
    const { data } = await participant.auth.getUser()
    const me = data.user.id
    const channel = participant.channel(`test-${run}`)
    const announcement = waitForEvent(channel, 'trips', `id=eq.${trip.id}`, (p) => p.new?.announcement === `Sanntid ${run}`, REALTIME_LIMIT_MS)
    const moved = waitForEvent(channel, 'trip_members', `trip_id=eq.${trip.id}`, (p) => p.new?.user_id === me, REALTIME_LIMIT_MS)
    await subscribed(channel)
    const update = await organizer.from('trips').update({ announcement: `Sanntid ${run}` }).eq('id', trip.id)
    assert.ifError(update.error)
    const current = await teamOf(me)
    const other = teams.find((team) => team.id !== current).id
    const move = await organizer.from('trip_members').update({ team_id: other }).eq('trip_id', trip.id).eq('user_id', me)
    assert.ifError(move.error)
    const [ms1, ms2] = await Promise.all([announcement, moved])
    t.diagnostic(`beskjed etter ${ms1} ms, lagflytting etter ${ms2} ms`)
  })

  test('en som ikke lenger er med på turen, får ingen hendelser fra den (RLS)', async (t) => {
    if (participants.length < 3) { t.skip('ingen deltakere'); return }
    // Deltaker 3 tas ut av turen og skal da ikke lenger få hendelser, selv med samme innlogging
    const outsider = participants[2]
    const { data } = await outsider.auth.getUser()
    const del = await admin.from('trip_members').delete().eq('trip_id', trip.id).eq('user_id', data.user.id)
    assert.ifError(del.error)
    const channel = outsider.channel(`utenfor-${run}`)
    const leak = waitForEvent(channel, 'trips', `id=eq.${trip.id}`, () => true, 3000)
    await subscribed(channel)
    const update = await organizer.from('trips').update({ announcement: `Hemmelig ${run}` }).eq('id', trip.id)
    assert.ifError(update.error)
    await assert.rejects(leak, /ingen hendelse/, 'en som ikke er med på turen, skal ikke få hendelsen')
  })
})
