import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_TEAM_EMOJI, draftRows, draftSlug } from '../src/lib/draftRows.js'
import { normalizeDraft } from '../src/lib/aiDraft.js'
import { buildMockDraft } from '../src/lib/mockAgent.js'
import { seedDraft } from '../src/data/demo.js'

const req = { destination: 'Budapest', start_date: '2026-06-01', end_date: '2026-06-02', participant_count: 8, team_count: 3, post_count: 2, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }
const tripId = '11111111-1111-4111-8111-111111111111'
const fixed = () => 0.5

test('utkastet blir rader for trips, program_items, checkpoints og teams med trip_id', () => {
  const draft = buildMockDraft(req, seedDraft)
  const rows = draftRows(draft, req, { tripId, random: fixed })
  assert.equal(rows.trip.id, tripId)
  assert.equal(rows.trip.status, 'draft')
  assert.equal(rows.trip.destination, 'Budapest')
  assert.deepEqual(rows.trip.area, draft.trip.area)
  assert.deepEqual(rows.trip.theme, draft.trip.theme)
  assert.equal(rows.trip.start_date, req.start_date)
  assert.equal(rows.program_items.length, draft.program_items.length)
  assert.equal(rows.checkpoints.length, 2)
  assert.equal(rows.teams.length, 3)
  for (const row of [...rows.program_items, ...rows.checkpoints, ...rows.teams]) assert.equal(row.trip_id, tripId)
  const tripKeys = ['id', 'slug', 'name', 'destination', 'description', 'start_date', 'end_date', 'announcement', 'status', 'area', 'theme']
  assert.deepEqual(Object.keys(rows.trip).sort(), tripKeys.sort(), 'bare kolonner authenticated kan sette inn')
})

test('standardverdier: post uten beskrivelse får tittelen, programpost får tom tekst, lag får emoji og farge', () => {
  const draft = normalizeDraft({
    trip: { name: 'Tur', start_date: '2026-06-01', end_date: '2026-06-01', area: { center: { lat: 47.5, lng: 19.04 }, radius_m: 3000 }, theme: { accent: 'fjord', icon: 'kart' } },
    program_items: [{ event_date: '2026-06-01', start_time: '09:00', title: 'Frokost' }],
    checkpoints: [{ title: 'Broen', description: '  ', latitude: 47.5, longitude: 19.04, radius_m: 42.6, requires_location: true, points: 10 }],
    teams: [{ name: 'Ulvene' }, { name: 'Ørnene', emoji: '🦅' }],
  }, () => crypto.randomUUID())
  const rows = draftRows(draft, req, { tripId, random: fixed })
  assert.equal(rows.checkpoints[0].description, 'Broen')
  assert.equal(rows.checkpoints[0].radius_m, 43)
  assert.equal(rows.checkpoints[0].status, 'active')
  assert.equal(rows.checkpoints[0].position, 1)
  assert.equal(rows.program_items[0].description, '')
  assert.equal(rows.teams[0].emoji, DEFAULT_TEAM_EMOJI)
  assert.equal(rows.teams[1].emoji, '🦅')
  assert.deepEqual(rows.teams.map((t) => t.color), ['team-1', 'team-2'])
  assert.equal(rows.trip.description, '')
  assert.equal(rows.trip.announcement, '')
})

test('tekster kortes ned til databasens grenser, og for kort navn erstattes', () => {
  const draft = buildMockDraft(req, seedDraft)
  draft.trip.name = 'x'
  draft.program_items[0].title = 'a'.repeat(200)
  draft.checkpoints[0].description = 'b'.repeat(1200)
  draft.teams[0].name = 'c'.repeat(100)
  const rows = draftRows(draft, req, { tripId, random: fixed })
  assert.equal(rows.trip.name, 'Blåtur')
  assert.match(rows.trip.slug, /^blatur-[a-z2-9]{6}$/)
  assert.equal(rows.program_items[0].title.length, 120)
  assert.equal(rows.checkpoints[0].description.length, 1000)
  assert.equal(rows.teams[0].name.length, 80)
})

test('slug er navnet pluss en tilfeldig hale, 3 til 80 tegn', () => {
  assert.match(draftSlug('Tur til Bærum', fixed), /^tur-til-baerum-[a-z2-9]{6}$/)
  assert.notEqual(draftSlug('Tur', Math.random), draftSlug('Tur', Math.random))
  const long = draftSlug('ø'.repeat(300), fixed)
  assert.ok(long.length >= 3 && long.length <= 80)
  assert.match(draftSlug('!!!', fixed), /^tur-[a-z2-9]{6}$/)
})
