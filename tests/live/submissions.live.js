// Live-integrasjonstest for innsendinger, godkjenning, poeng, lag og bilder (Story 3.4–3.6, 4.1, 4.4 og 5.3), og
// tilgangskravet i Story 7.4: ingen får lese eller skrive i en annen tur. Kjøres med `npm run test:live` mot
// tripbuilder-ai. Krever anonym innlogging (ellers hoppes testene over). Testen om sanntid krever også migrasjonen
// 202612030002_sanntid.sql.
//
// Lager to arrangører med hver sin publiserte tur, tre anonyme deltakere på tur A og én på tur B, og sletter alt
// etterpå (filer i lagringen, turene og brukerne). Radene bygges med de samme funksjonene som appen bruker.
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
import { buildSubmissionEntry } from '../../src/lib/submission.js'
import { buildReviewUpdate } from '../../src/lib/review.js'
import { teamScores } from '../../src/lib/scoring.js'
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
const password = `Sub-${randomUUID()}`
const userIds = []
const tripIds = []
const uploaded = [] // stier i trip-media som skal slettes etterpå
const BUCKET = 'trip-media'
const REALTIME_LIMIT_MS = 5000 // SM-5
// Et bilde på 1 x 1 piksel. Lagringen sjekker filtypen fra contentType, ikke innholdet.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')

const request = { destination: 'Budapest', start_date: '2027-08-01', end_date: '2027-08-02', participant_count: 6, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }

const client = () => createClient(url, publishableKey, noSession)

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

describe('innsendinger, poeng og bilder i live', { skip }, () => {
  let admin
  let anonymousOff = ''
  const A = {} // tur A: arrangør, tur, lag, poster og deltakerne p1, p2 (lag 2) og p3 (lag 1)
  const B = {} // tur B: arrangør, tur og deltakeren q

  async function organizer(label) {
    const email = `sub-${label}-${run}@example.com`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error) throw error
    userIds.push(data.user.id)
    const c = client()
    const res = await c.auth.signInWithPassword({ email, password })
    if (res.error) throw res.error
    return { c, id: data.user.id }
  }

  async function publishedTrip(c) {
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(c, rows), { ok: true })
    const published = await publishTripWith(c, rows.trip.id)
    assert.equal(published.ok, true)
    return { trip: rows.trip, teams: rows.teams, checkpoints: rows.checkpoints, code: published.data.code }
  }

  /** Anonym deltaker som blir med via appens egen funksjon. Gir null når anonym innlogging er slått av. */
  async function participant(trip, code, name) {
    const c = client()
    const session = await c.auth.signInAnonymously()
    if (session.error) { anonymousOff = session.error.message; return null }
    userIds.push(session.data.user.id)
    const joined = await joinLive(c, { slug: trip.slug, name, code, userId: session.data.user.id })
    assert.equal(joined.ok, true, joined.message)
    return { c, id: session.data.user.id }
  }

  const needParticipants = (t) => {
    if (!A.p1) { t.skip(`anonym innlogging er ikke slått på i prosjektet (${anonymousOff})`); return true }
    return false
  }

  /** Laster opp et bilde slik appen gjør (`uploadPhoto` i api.js). Gir `{ path, error }`. */
  async function upload(c, tripId, folderUserId, contentType = 'image/jpeg') {
    const path = `${tripId}/${folderUserId}/${randomUUID()}.jpg`
    const { error } = await c.storage.from(BUCKET).upload(path, new Blob([JPEG], { type: contentType }), { contentType, upsert: false })
    if (!error) uploaded.push(path)
    return { path, error }
  }

  const insertSubmission = (c, row) => c.from('submissions').insert(row).select().single()
  const entry = (who, teamId, checkpointId, note = 'Vi klarte det!') => buildSubmissionEntry({ tripId: A.trip.id, teamId, checkpointId, userId: who.id, note })

  const moveTo = async (who, team) => {
    const res = await A.org.c.from('trip_members').update({ team_id: team.id }).eq('trip_id', A.trip.id).eq('user_id', who.id).select('team_id')
    assert.ifError(res.error)
    assert.equal(res.data.length, 1)
  }

  const scoresFor = async (c, tripId) => {
    const { data, error } = await c.from('team_scores').select('team_id,points,completed').eq('trip_id', tripId)
    assert.ifError(error)
    return new Map(data.map((row) => [row.team_id, { points: row.points, completed: row.completed }]))
  }

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    A.org = await organizer('a')
    B.org = await organizer('b')
    Object.assign(A, await publishedTrip(A.org.c))
    Object.assign(B, await publishedTrip(B.org.c))
    A.p1 = await participant(A.trip, A.code, 'Deltaker 1')
    if (!A.p1) return
    A.p2 = await participant(A.trip, A.code, 'Deltaker 2')
    A.p3 = await participant(A.trip, A.code, 'Deltaker 3')
    B.q = await participant(B.trip, B.code, 'Utenfor')
    // Lagene settes av arrangøren, så testen ikke avhenger av lagplasseringen i join_trip
    const [team1, team2] = [...A.teams].sort((x, y) => x.color.localeCompare(y.color))
    A.team1 = team1
    A.team2 = team2
    await moveTo(A.p1, team1)
    await moveTo(A.p2, team2)
    await moveTo(A.p3, team1)
    ;[A.c1, A.c2, A.c3] = [...A.checkpoints].sort((x, y) => x.position - y.position)
  })

  after(async () => {
    for (const who of [A.org, B.org, A.p1, A.p2, A.p3, B.q]) who?.c.removeAllChannels()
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

  // Sperren er en følge av innsettingsregelen fra 5.3 (202611260001), som slår opp posten: deltakeren får ikke lese poster
  // før destinasjonen vises. Appen holder Rebus lukket til da, så forventningen stemmer med det brukeren ser.
  test('før destinasjonen vises, ser deltakeren ingen poster og kan ikke sende inn', async (t) => {
    if (needParticipants(t)) return
    const seen = await A.p1.c.from('checkpoints').select('id').eq('trip_id', A.trip.id)
    assert.ifError(seen.error)
    assert.equal(seen.data.length, 0, 'postene skal være skjult (de kan røpe byen)')
    const file = await upload(A.p1.c, A.trip.id, A.p1.id)
    assert.ifError(file.error)
    const res = await insertSubmission(A.p1.c, { ...entry(A.p1, A.team1.id, A.c1.id), storage_path: file.path })
    assert.ok(res.error, 'innsendingen skal avvises så lenge posten er skjult')
  })

  test('når arrangøren viser destinasjonen, ser deltakeren postene', async (t) => {
    if (needParticipants(t)) return
    const shown = await A.org.c.from('trips').update({ destination_revealed: true }).eq('id', A.trip.id).select('id')
    assert.ifError(shown.error)
    assert.equal(shown.data.length, 1)
    const seen = await A.p1.c.from('checkpoints').select('id').eq('trip_id', A.trip.id)
    assert.ifError(seen.error)
    assert.equal(seen.data.length, A.checkpoints.length)
  })

  test('lagringen: egen mappe går, andres mappe, en annen tur og feil filtype avvises', async (t) => {
    if (needParticipants(t)) return
    assert.ifError((await upload(A.p1.c, A.trip.id, A.p1.id)).error)
    assert.ok((await upload(A.p1.c, A.trip.id, A.p2.id)).error, 'mappen til en annen deltaker')
    assert.ok((await upload(B.q.c, A.trip.id, B.q.id)).error, 'en som ikke er med på turen')
    assert.ok((await upload(A.p1.c, A.trip.id, A.p1.id, 'text/plain')).error, 'tekstfil')
  })

  test('en deltaker sender inn for eget lag, med bilde og notat', async (t) => {
    if (needParticipants(t)) return
    const file = await upload(A.p1.c, A.trip.id, A.p1.id)
    assert.ifError(file.error)
    const res = await insertSubmission(A.p1.c, { ...entry(A.p1, A.team1.id, A.c1.id), storage_path: file.path })
    assert.ifError(res.error)
    assert.equal(res.data.status, 'pending')
    A.first = res.data
  })

  test('innsendinger som bryter reglene, avvises', async (t) => {
    if (needParticipants(t)) return
    const file = await upload(A.p1.c, A.trip.id, A.p1.id)
    assert.ifError(file.error)
    const base = { ...entry(A.p1, A.team1.id, A.c2.id), storage_path: file.path }
    const cases = [
      ['for et annet lag', { ...base, team_id: A.team2.id }],
      ['som allerede godkjent', { ...base, status: 'approved' }],
      ['i navnet til en annen', { ...base, submitted_by: A.p2.id }],
      ['uten bilde', { ...base, storage_path: null }],
      ['med bilde i mappen til en annen', { ...base, storage_path: `${A.trip.id}/${A.p2.id}/x.jpg` }],
      ['med for kort notat', { ...base, note: 'ab' }],
    ]
    for (const [label, row] of cases) assert.ok((await insertSubmission(A.p1.c, row)).error, label)
    const twice = await insertSubmission(A.p3.c, { ...entry(A.p3, A.team1.id, A.c1.id), storage_path: (await upload(A.p3.c, A.trip.id, A.p3.id)).path })
    assert.ok(twice.error, 'laget har alt en ventende innsending på posten')
  })

  test('bildet kan åpnes av turens deltakere, ikke av andre', async (t) => {
    if (needParticipants(t)) return
    const own = await A.p2.c.storage.from(BUCKET).createSignedUrl(A.first.storage_path, 60)
    assert.ifError(own.error)
    const response = await fetch(own.data.signedUrl)
    assert.equal(response.status, 200)
    const other = await B.q.c.storage.from(BUCKET).createSignedUrl(A.first.storage_path, 60)
    assert.ok(other.error || !other.data?.signedUrl, 'en på en annen tur skal ikke få lenke')
  })

  test('en annen tur ser ingen innsendinger, bilder eller poeng fra tur A', async (t) => {
    if (needParticipants(t)) return
    for (const table of ['submissions', 'photos', 'team_scores', 'trip_members', 'checkpoints']) {
      const res = await B.q.c.from(table).select('trip_id').eq('trip_id', A.trip.id)
      assert.ifError(res.error)
      assert.equal(res.data.length, 0, table)
    }
    const org = await B.org.c.from('submissions').select('id').eq('trip_id', A.trip.id)
    assert.ifError(org.error)
    assert.equal(org.data.length, 0, 'arrangøren av tur B')
  })

  test('bare arrangøren avgjør, og bare status og begrunnelse kan endres', async (t) => {
    if (needParticipants(t)) return
    const self = await A.p1.c.from('submissions').update(buildReviewUpdate('approved')).eq('id', A.first.id).select('id')
    assert.ok(self.error || self.data.length === 0, 'deltakeren kan ikke godkjenne')
    const note = await A.org.c.from('submissions').update({ note: 'Endret av arrangøren' }).eq('id', A.first.id).select('id')
    assert.ok(note.error, 'arrangøren kan ikke endre notatet')
    const team = await A.org.c.from('submissions').update({ team_id: A.team2.id }).eq('id', A.first.id).select('id')
    assert.ok(team.error, 'arrangøren kan ikke flytte innsendingen til et annet lag')
  })

  test('avvisning med begrunnelse kan ikke skrives om, og laget kan sende på nytt', async (t) => {
    if (needParticipants(t)) return
    const rejected = await A.org.c.from('submissions').update(buildReviewUpdate('rejected', 'Bildet er uskarpt')).eq('id', A.first.id).select('status,rejection_reason').single()
    assert.ifError(rejected.error)
    assert.deepEqual(rejected.data, { status: 'rejected', rejection_reason: 'Bildet er uskarpt' })
    const again = await A.org.c.from('submissions').update(buildReviewUpdate('approved')).eq('id', A.first.id).select('id')
    assert.ok(again.error, 'en avgjort innsending kan ikke endres')
    const file = await upload(A.p3.c, A.trip.id, A.p3.id)
    assert.ifError(file.error)
    const retry = await insertSubmission(A.p3.c, { ...entry(A.p3, A.team1.id, A.c1.id, 'Nytt forsøk'), storage_path: file.path })
    assert.ifError(retry.error)
    A.retry = retry.data
  })

  test(`godkjenning når deltakeren i sanntid innen ${REALTIME_LIMIT_MS / 1000} s, og poengene stemmer med appen`, async (t) => {
    if (needParticipants(t)) return
    const channel = A.p2.c.channel(`sub-${run}`)
    const event = new Promise((resolve, reject) => {
      const start = Date.now()
      const timer = setTimeout(() => reject(new Error(`ingen hendelse innen ${REALTIME_LIMIT_MS} ms (er 202612030002_sanntid.sql kjørt?)`)), REALTIME_LIMIT_MS)
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'submissions', filter: `trip_id=eq.${A.trip.id}` }, (payload) => {
        if (payload.new?.id !== A.retry.id || payload.new?.status !== 'approved') return
        clearTimeout(timer)
        resolve(Date.now() - start)
      })
    })
    await new Promise((resolve, reject) => channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') resolve()
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(error ?? new Error(status))
    }))
    // Sendt direkte, ikke med buildReviewUpdate, så det er databasen som fjerner begrunnelsen
    const approved = await A.org.c.from('submissions').update({ status: 'approved', rejection_reason: 'Skal ikke lagres' }).eq('id', A.retry.id).select('status,rejection_reason').single()
    assert.ifError(approved.error)
    assert.deepEqual(approved.data, { status: 'approved', rejection_reason: null }, 'begrunnelsen følger bare en avvisning')
    t.diagnostic(`hendelsen kom etter ${await event} ms`)

    // Poengene fra databasen (team_scores) skal være de samme som appen regner ut av radene deltakeren kan lese
    const [teams, checkpoints, submissions] = await Promise.all(['teams', 'checkpoints', 'submissions'].map((table) => A.p2.c.from(table).select('*').eq('trip_id', A.trip.id)))
    for (const res of [teams, checkpoints, submissions]) assert.ifError(res.error)
    const expected = teamScores(teams.data, checkpoints.data, submissions.data)
    assert.deepEqual(await scoresFor(A.p2.c, A.trip.id), expected)
    assert.deepEqual(expected.get(A.team1.id), { points: A.c1.points, completed: 1 })
    assert.deepEqual(expected.get(A.team2.id), { points: 0, completed: 0 })
  })

  test('en post med innsendinger kan ikke slettes, men deaktiveres; poengene blir stående', async (t) => {
    if (needParticipants(t)) return
    const del = await A.org.c.from('checkpoints').delete().eq('id', A.c1.id).select('id')
    assert.ok(del.error || del.data.length === 0, 'posten skal ikke kunne slettes')
    const off = await A.org.c.from('checkpoints').update({ status: 'deactivated' }).eq('id', A.c1.id).select('status').single()
    assert.ifError(off.error)
    assert.equal(off.data.status, 'deactivated')
    assert.deepEqual((await scoresFor(A.p1.c, A.trip.id)).get(A.team1.id), { points: A.c1.points, completed: 1 })
  })

  test('en deaktivert post tar ikke imot innsendinger, og tar imot igjen når den aktiveres', async (t) => {
    if (needParticipants(t)) return
    const off = await A.org.c.from('checkpoints').update({ status: 'deactivated' }).eq('id', A.c2.id).select('id')
    assert.ifError(off.error)
    const file = await upload(A.p2.c, A.trip.id, A.p2.id)
    assert.ifError(file.error)
    const row = { ...entry(A.p2, A.team2.id, A.c2.id), storage_path: file.path }
    assert.ok((await insertSubmission(A.p2.c, row)).error, 'deaktivert post')
    const on = await A.org.c.from('checkpoints').update({ status: 'active' }).eq('id', A.c2.id).select('id')
    assert.ifError(on.error)
    assert.ifError((await insertSubmission(A.p2.c, row)).error)
  })

  test('bare arrangøren flytter deltakere, og innsendingene blir hos laget som sendte dem', async (t) => {
    if (needParticipants(t)) return
    const self = await A.p3.c.from('trip_members').update({ team_id: A.team2.id }).eq('trip_id', A.trip.id).eq('user_id', A.p3.id).select('id')
    assert.ok(self.error || self.data.length === 0, 'deltakeren kan ikke bytte lag selv')
    await moveTo(A.p3, A.team2)
    const sent = await admin.from('submissions').select('team_id').eq('id', A.retry.id).single()
    assert.ifError(sent.error)
    assert.equal(sent.data.team_id, A.team1.id)
    assert.deepEqual((await scoresFor(A.p3.c, A.trip.id)).get(A.team1.id), { points: A.c1.points, completed: 1 })
  })

  test('galleriet: egne bilder, sletting av egne, og arrangøren kan slette alle', async (t) => {
    if (needParticipants(t)) return
    const add = async (who) => {
      const file = await upload(who.c, A.trip.id, who.id)
      assert.ifError(file.error)
      const res = await who.c.from('photos').insert({ trip_id: A.trip.id, uploaded_by: who.id, storage_path: file.path }).select().single()
      assert.ifError(res.error)
      return res.data
    }
    const mine = await add(A.p2)
    const notMine = await A.p1.c.from('photos').insert({ trip_id: A.trip.id, uploaded_by: A.p1.id, storage_path: `${A.trip.id}/${A.p2.id}/${randomUUID()}.jpg` }).select('id')
    assert.ok(notMine.error, 'en rad som peker på en annens fil')
    const outsider = await B.q.c.from('photos').insert({ trip_id: A.trip.id, uploaded_by: B.q.id, storage_path: `${A.trip.id}/${B.q.id}/${randomUUID()}.jpg` }).select('id')
    assert.ok(outsider.error, 'en som ikke er med på turen')

    const stranger = await A.p1.c.from('photos').delete().eq('id', mine.id).select('id')
    assert.ok(stranger.error || stranger.data.length === 0, 'en annen deltaker kan ikke slette raden')
    await A.p1.c.storage.from(BUCKET).remove([mine.storage_path]) // skal ikke ha noen virkning
    assert.equal((await A.p2.c.storage.from(BUCKET).createSignedUrl(mine.storage_path, 60)).error, null, 'filen skal stå')

    const own = await add(A.p2)
    const removed = await A.p2.c.from('photos').delete().eq('id', own.id).select('id')
    assert.ifError(removed.error)
    assert.equal(removed.data.length, 1, 'deltakeren sletter sitt eget bilde')

    const byOrganizer = await A.org.c.from('photos').delete().eq('id', mine.id).select('id')
    assert.ifError(byOrganizer.error)
    assert.equal(byOrganizer.data.length, 1, 'arrangøren sletter et bilde fra en deltaker')
    const file = await A.org.c.storage.from(BUCKET).remove([mine.storage_path])
    assert.ifError(file.error)
    assert.equal(file.data.length, 1, 'arrangøren sletter filen')
  })
})
