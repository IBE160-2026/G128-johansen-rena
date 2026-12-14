// Live-integrasjonstest for unike navn per tur og «Fjern» i Admin (spec-deltaker-dubletter). Kjøres med `npm run test:live`
// mot tripbuilder-ai etter at migrasjonen 202612090001_deltaker_dubletter.sql er kjørt. Samme rader som slutten av
// scripts/test-migrasjoner.mjs, men mot Supabase. Slettinger sendes ikke i sanntid, så testen venter ikke på hendelser.
//
// Lager to arrangører (den andre med en egen tur), publiserer en tur med to lag, lar deltakerne bli med med appens egen
// funksjon (joinLive), fjerner dem med appens egen sletting (removeTripMemberWith) og sletter alt etterpå (filer i
// lagringen, turene og brukerne). Alle er e-postbrukere innlogget med magisk lenke fra admin-API-et (emailUser.js), så
// testen virker med CAPTCHA på. join_trip krever bare en innlogget bruker.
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
import { publishTripWith, removeTripMemberWith } from '../../src/lib/liveApi.js'
import { JOIN_TEXTS, joinLive } from '../../src/lib/joinTrip.js'
import { buildSubmissionEntry } from '../../src/lib/submission.js'
import { buildReviewUpdate } from '../../src/lib/review.js'
import { REMOVE_TEXTS } from '../../src/lib/teams.js'
import { seedDraft } from '../../src/data/demo.js'
import { createEmailUser } from './emailUser.js'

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
const userIds = []
const tripIds = []
const uploaded = [] // stier i trip-media som skal slettes etterpå
const BUCKET = 'trip-media'
// Et bilde på 1 x 1 piksel. Lagringen sjekker filtypen fra contentType, ikke innholdet.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')
const TAKEN = { ok: false, message: JOIN_TEXTS.NAME_TAKEN, field: 'name' }

const request = { destination: 'Oslo', start_date: '2027-08-01', end_date: '2027-08-02', participant_count: 6, team_count: 2, post_count: 3, description: 'To dager i Oslo med rebus, middag og felles program for hele gjengen.' }

const freshIds = (draft) => {
  const withId = (x) => ({ ...x, id: randomUUID() })
  return { ...draft, program_items: draft.program_items.map(withId), checkpoints: draft.checkpoints.map(withId), teams: draft.teams.map(withId) }
}

describe('unike navn og fjerning av deltakere i live', { skip }, () => {
  let admin, org, other, trip, code, teams, checkpoints
  const p = {} // deltakerne: { c, id }

  const user = async (label) => {
    const email = `members-${label}-${run}@example.com`
    const { client: c, id } = await createEmailUser(admin, { url, publishableKey, email, onCreated: (uid) => userIds.push(uid) })
    return { c, id }
  }
  const join = (who, name) => joinLive(who.c, { slug: trip.slug, name, code, userId: who.id })
  /** Kaller join_trip direkte, uten at appen renser navnet først. */
  const rpcJoin = (who, name) => who.c.rpc('join_trip', { p_slug: trip.slug, p_code: code, p_name: name })
  const rowOf = async (who) => {
    const { data, error } = await admin.from('trip_members').select('id, display_name, team_id, role').eq('trip_id', trip.id).eq('user_id', who.id).maybeSingle()
    assert.ifError(error)
    return data
  }
  const joined = async (who, name) => { const result = await join(who, name); assert.deepEqual(result, { ok: true, userId: who.id }, result.message) }
  /** Laget join_trip velger for en ny deltaker: færrest medlemmer, så laveste farge, navn og id. */
  const fewestTeam = async () => {
    const { data, error } = await admin.from('trip_members').select('team_id').eq('trip_id', trip.id)
    assert.ifError(error)
    const count = (id) => data.filter((m) => m.team_id === id).length
    return [...teams].sort((a, b) => count(a.id) - count(b.id) || String(a.color).localeCompare(String(b.color)) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))[0].id
  }
  /** Appens sletting (`removeTripMemberWith`) når raden ikke kan slettes: RLS gir 0 rader, og appen viser GONE. */
  const blocked = (c, memberId, label) => assert.rejects(removeTripMemberWith(c, memberId), { message: REMOVE_TEXTS.GONE }, label)
  async function upload(who) {
    const path = `${trip.id}/${who.id}/${randomUUID()}.jpg`
    const { error } = await who.c.storage.from(BUCKET).upload(path, new Blob([JPEG], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: false })
    assert.ifError(error)
    uploaded.push(path)
    return path
  }

  before(async () => {
    admin = createClient(url, secretKey, noSession)
    org = await user('arrangor')
    const rows = draftRows(freshIds(buildMockDraft(request, seedDraft)), request, { tripId: randomUUID(), random: Math.random })
    tripIds.push(rows.trip.id)
    assert.deepEqual(await saveDraftRows(org.c, rows), { ok: true })
    trip = rows.trip
    teams = rows.teams
    checkpoints = rows.checkpoints
    const published = await publishTripWith(org.c, trip.id)
    assert.equal(published.ok, true)
    code = published.data.code
    // Arrangøren av en annen tur (et utkast holder: triggeren lager arrangørraden)
    other = await user('annen')
    const otherTrip = randomUUID()
    tripIds.push(otherTrip)
    const created = await other.c.from('trips').insert({ id: otherTrip, slug: `members-annen-${run}`, name: 'Annen tur', start_date: '2027-05-01', end_date: '2027-05-02' })
    assert.ifError(created.error)
    for (const label of ['kevin', 'nykevin', 'oystein', 'kari', 'liv', 'gjest', 'per', 'pergammel']) p[label] = await user(label)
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

  test('tatt navn: ingen rad lages, og meldingen peker på navnefeltet', async () => {
    await joined(p.kevin, 'Kevin')
    for (const name of ['kevin', 'Kevin  ', 'Kevin\t']) assert.deepEqual(await join(p.nykevin, name), TAKEN, JSON.stringify(name))
    const raw = await rpcJoin(p.nykevin, '\u00a0KEVIN\t')
    assert.match(raw.error?.message ?? '', /Navnet er i bruk/, 'U+00A0 og tabulator i endene, store bokstaver')
    assert.equal(await rowOf(p.nykevin), null)
  })

  test('Æ, Ø og Å, og indre mellomrom', async () => {
    await joined(p.oystein, 'Øystein')
    await joined(p.kari, 'Kari Nordmann')
    for (const name of ['øystein', 'ØYSTEIN', 'Kari  Nordmann', 'Kari\u00a0Nordmann', 'kari \t nordmann']) {
      assert.match((await rpcJoin(p.nykevin, name)).error?.message ?? '', /Navnet er i bruk/, JSON.stringify(name))
    }
    assert.equal(await rowOf(p.nykevin), null)
  })

  test('navnet lagres trimmet og med indre mellomrom slått sammen', async () => {
    const res = await rpcJoin(p.liv, '  Liv \u00a0 Berg\t')
    assert.ifError(res.error)
    assert.equal((await rowOf(p.liv)).display_name, 'Liv Berg')
  })

  test('arrangørens navn teller ikke', async () => {
    const name = (await rowOf(org)).display_name
    await joined(p.gjest, name)
    assert.deepEqual(await rowOf(p.gjest).then((m) => [m.display_name, m.role]), [name, 'participant'])
  })

  test('samme økt, samme navn: godtas også når det finnes dubletter fra før, og laget beholdes', async () => {
    await joined(p.per, 'Per')
    // en dublett fra før migrasjonen, lagt inn med service-rollen
    const legacy = await admin.from('trip_members').insert({ trip_id: trip.id, user_id: p.pergammel.id, display_name: 'Per', team_id: teams[1].id })
    assert.ifError(legacy.error)
    await joined(p.pergammel, 'Per')
    assert.deepEqual(await rowOf(p.pergammel).then((m) => [m.display_name, m.team_id]), ['Per', teams[1].id])
    const team = (await rowOf(p.per)).team_id
    await joined(p.per, 'per')
    assert.deepEqual(await rowOf(p.per).then((m) => [m.display_name, m.team_id]), ['per', team])
  })

  test('samme økt, tatt navn: avvises, og navnet står', async () => {
    assert.deepEqual(await join(p.oystein, 'Kevin'), TAKEN)
    assert.equal((await rowOf(p.oystein)).display_name, 'Øystein')
  })

  test('uvedkommende kan ikke slette, og ingen kan endre rolle eller navn direkte', async () => {
    const kevin = await rowOf(p.kevin)
    const own = await rowOf(org)
    await blocked(p.oystein.c, kevin.id, 'en deltaker')
    await blocked(other.c, kevin.id, 'arrangøren av en annen tur')
    await blocked(org.c, own.id, 'arrangørraden')
    const selfPromote = await p.oystein.c.from('trip_members').update({ role: 'organizer' }).eq('trip_id', trip.id).eq('user_id', p.oystein.id).select('id')
    assert.ok(selfPromote.error, 'deltaker endrer egen rolle')
    const promote = await org.c.from('trip_members').update({ role: 'organizer' }).eq('id', kevin.id).select('id')
    assert.ok(promote.error, 'arrangøren endrer rolle')
    const rename = await org.c.from('trip_members').update({ display_name: 'Kevin 2' }).eq('id', kevin.id).select('id')
    assert.ok(rename.error, 'arrangøren endrer navn')
    const demote = await other.c.from('trip_members').update({ role: 'participant' }).eq('id', own.id).select('id')
    assert.ok(demote.error, 'arrangøren av en annen tur endrer rolle')
    assert.deepEqual(await rowOf(p.kevin), kevin)
    assert.equal((await rowOf(org)).role, 'organizer')
    const move = await org.c.from('trip_members').update({ team_id: teams[0].id }).eq('id', (await rowOf(p.oystein)).id).select('team_id')
    assert.ifError(move.error)
    assert.deepEqual(move.data, [{ team_id: teams[0].id }], 'arrangøren kan fortsatt flytte deltakere')
  })

  test('arrangøren fjerner en deltaker: laget beholder poeng og innsendinger, og bildene blir liggende', async () => {
    const shown = await org.c.from('trips').update({ destination_revealed: true }).eq('id', trip.id).select('id')
    assert.ifError(shown.error)
    const kevin = await rowOf(p.kevin)
    const post = [...checkpoints].sort((a, b) => a.position - b.position)[0]
    const proofPath = await upload(p.kevin)
    const sent = await p.kevin.c.from('submissions').insert({ ...buildSubmissionEntry({ tripId: trip.id, teamId: kevin.team_id, checkpointId: post.id, userId: p.kevin.id, note: 'På taket av Operaen' }), storage_path: proofPath }).select().single()
    assert.ifError(sent.error)
    const approved = await org.c.from('submissions').update(buildReviewUpdate('approved')).eq('id', sent.data.id).select('id')
    assert.ifError(approved.error)
    const galleryPath = await upload(p.kevin)
    const photo = await p.kevin.c.from('photos').insert({ trip_id: trip.id, uploaded_by: p.kevin.id, storage_path: galleryPath }).select().single()
    assert.ifError(photo.error)
    const scores = async () => {
      const { data, error } = await p.oystein.c.from('team_scores').select('team_id, points, completed').eq('trip_id', trip.id).order('team_id')
      assert.ifError(error)
      return data
    }
    const before = await scores()
    assert.ok(before.some((s) => s.team_id === kevin.team_id && s.points > 0), 'laget har poeng')

    await removeTripMemberWith(org.c, kevin.id)
    assert.equal(await rowOf(p.kevin), null)
    await blocked(org.c, kevin.id, 'andre gang: 0 rader')

    assert.deepEqual(await scores(), before)
    const kept = await p.oystein.c.from('submissions').select('id, team_id, status').eq('id', sent.data.id)
    assert.ifError(kept.error)
    assert.deepEqual(kept.data, [{ id: sent.data.id, team_id: kevin.team_id, status: 'approved' }])
    const photos = await p.oystein.c.from('photos').select('id, uploaded_by').eq('id', photo.data.id)
    assert.ifError(photos.error)
    assert.deepEqual(photos.data, [{ id: photo.data.id, uploaded_by: p.kevin.id }], 'Galleriet viser «Tidligere deltaker» for en opplaster som ikke er medlem')
    const signed = await p.oystein.c.storage.from(BUCKET).createSignedUrls([proofPath, galleryPath], 60)
    assert.ifError(signed.error)
    assert.ok(signed.data.every((entry) => !entry.error && entry.signedUrl), 'filene kan fortsatt åpnes')

    // Den fjernede ser ikke lenger turen. Appen viser da siden for å bli med ved neste fokus eller lasting.
    const seen = await p.kevin.c.from('trips').select('id').eq('id', trip.id)
    assert.ifError(seen.error)
    assert.deepEqual(seen.data, [])
  })

  test('den nye økten blir med som «Kevin» etter fjerningen, på laget med færrest', async () => {
    const fewest = await fewestTeam()
    await joined(p.nykevin, 'Kevin')
    assert.deepEqual(await rowOf(p.nykevin).then((m) => [m.display_name, m.team_id]), ['Kevin', fewest])
  })

  test('den fjernede blir med igjen med samme navn og kode, på laget med færrest', async () => {
    const liv = await rowOf(p.liv)
    await removeTripMemberWith(org.c, liv.id)
    assert.equal(await rowOf(p.liv), null)
    const fewest = await fewestTeam()
    await joined(p.liv, 'Liv Berg')
    const back = await rowOf(p.liv)
    assert.notEqual(back.id, liv.id)
    assert.deepEqual([back.display_name, back.team_id, back.role], ['Liv Berg', fewest, 'participant'])
  })
})
