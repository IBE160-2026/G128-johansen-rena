import test from 'node:test'
import assert from 'node:assert/strict'
import { applyPatches, draftChanges, heldById } from '../src/lib/draftSync.js'
import { draftErrors, updateArea, updateElement, updateTheme, updateTripText } from '../src/lib/draftEdit.js'

const base = () => ({
  trip: { id: 'trip-1', slug: 'tur-abc123', name: 'Tur til Bergen', description: 'Fin tur', announcement: '', start_date: '2027-06-01', end_date: '2027-06-01', area: { center: { lat: 60.39, lng: 5.32 }, radius_m: 2000 } },
  program_items: [
    { id: 'p1', event_date: '2027-06-01', start_time: '10:00', title: 'Frokost', description: '' },
    { id: 'p2', event_date: '2027-06-01', start_time: '12:00', title: 'Lunsj', description: '' },
  ],
  checkpoints: [
    { id: 'c1', title: 'Fløyen', description: 'Ta bilde', points: 100, latitude: 60.39, longitude: 5.32, radius_m: 50, requires_location: true, status: 'active', position: 1 },
    { id: 'c2', title: 'Bryggen', description: 'Ta bilde', points: 50, latitude: 60.397, longitude: 5.324, radius_m: 50, requires_location: false, status: 'active', position: 2 },
  ],
  teams: [{ id: 't1', name: 'Rød', emoji: '🔴', color: 'team-1' }, { id: 't2', name: 'Blå', emoji: '🔵', color: 'team-2' }],
})

test('uendret utkast gir ingen patcher', () => {
  const b = base()
  assert.deepEqual(draftChanges(b, b), { patches: [], held: [] })
  assert.deepEqual(draftChanges(b, structuredClone(b)), { patches: [], held: [] })
})

test('endret felt gir én patch på riktig rad', () => {
  const b = base()
  const next = updateElement(b, 'checkpoints', 'c2', { title: 'Bryggen (ny)' })
  assert.deepEqual(draftChanges(b, next), { patches: [{ table: 'checkpoints', id: 'c2', patch: { title: 'Bryggen (ny)' } }], held: [] })
})

test('flere endringer i samme element slås sammen til én patch', () => {
  const b = base()
  let next = updateElement(b, 'program_items', 'p1', { title: 'F' })
  next = updateElement(next, 'program_items', 'p1', { title: 'Fro' })
  next = updateElement(next, 'program_items', 'p1', { start_time: '09:30' })
  assert.deepEqual(draftChanges(b, next).patches, [{ table: 'program_items', id: 'p1', patch: { title: 'Fro', start_time: '09:30' } }])
})

test('endring i flere seksjoner gir én patch per rad og tabell', () => {
  const b = base()
  let next = updateElement(b, 'teams', 't1', { name: 'Rødt lag' })
  next = updateElement(next, 'checkpoints', 'c1', { requires_location: false, radius_m: 80 })
  const { patches } = draftChanges(b, next)
  assert.deepEqual(patches, [
    { table: 'checkpoints', id: 'c1', patch: { radius_m: 80, requires_location: false } },
    { table: 'teams', id: 't1', patch: { name: 'Rødt lag' } },
  ])
})

test('område, tema og tekster gir patch på trips', () => {
  const b = base()
  let next = updateArea(b, { center: { lat: 60.4, lng: 5.3 }, radius_m: 500 })
  next = updateTheme(next, { accent: 'fjord', icon: 'fjell' })
  next = updateTripText(next, { announcement: 'Velkommen!' })
  assert.deepEqual(draftChanges(b, next).patches, [{ table: 'trips', id: 'trip-1', patch: { announcement: 'Velkommen!', area: { center: { lat: 60.4, lng: 5.3 }, radius_m: 500 }, theme: { accent: 'fjord', icon: 'fjell' } } }])
})

test('verdier databasen ville avvist, holdes tilbake og meldes som «Ikke lagret»', () => {
  const b = base()
  const cases = [
    ['checkpoints', 'c1', { points: 600 }, 'points'],
    ['checkpoints', 'c1', { points: NaN }, 'points'],
    ['checkpoints', 'c1', { title: '' }, 'title'],
    ['checkpoints', 'c1', { description: '' }, 'description'],
    ['checkpoints', 'c1', { radius_m: 0.5 }, 'radius_m'],
    ['checkpoints', 'c1', { radius_m: 12.5 }, 'radius_m'],
    ['checkpoints', 'c1', { latitude: 91 }, 'latitude'],
    ['checkpoints', 'c1', { longitude: NaN }, 'longitude'],
    ['checkpoints', 'c1', { title: 'x'.repeat(121) }, 'title'],
    ['program_items', 'p1', { title: '' }, 'title'],
    ['program_items', 'p1', { event_date: '' }, 'event_date'],
    ['program_items', 'p1', { start_time: '' }, 'start_time'],
    ['teams', 't2', { name: 'Rød' }, 'name'],
    ['checkpoints', 'c1', { radius_m: 2147483648 }, 'radius_m'],
    ['program_items', 'p1', { event_date: '2027-02-30' }, 'event_date'],
    ['teams', 't2', { name: '' }, 'name'],
  ]
  for (const [section, id, patch, field] of cases) {
    const { patches, held } = draftChanges(b, updateElement(b, section, id, patch))
    assert.deepEqual(patches, [], `${section} ${JSON.stringify(patch)}`)
    assert.equal(held.length, 1, `${section} ${JSON.stringify(patch)}`)
    assert.equal(held[0].field, field)
    assert.equal(held[0].id, id)
    assert.match(held[0].message, /^Ikke lagret: /)
  }
  const tooShort = draftChanges(b, updateTripText(b, { name: 'A' }))
  assert.deepEqual(tooShort.patches, [])
  assert.equal(tooShort.held[0].table, 'trips')
})

test('et tilbakeholdt felt hindrer ikke de andre feltene i samme rad', () => {
  const b = base()
  const next = updateElement(b, 'checkpoints', 'c1', { points: 600, title: 'Ny tittel' })
  const { patches, held } = draftChanges(b, next)
  assert.deepEqual(patches, [{ table: 'checkpoints', id: 'c1', patch: { title: 'Ny tittel' } }])
  assert.deepEqual(held.map((h) => h.field), ['points'])
})

test('feil som databasen godtar, lagres likevel (post utenfor området, poeng 0)', () => {
  const b = base()
  const next = updateElement(b, 'checkpoints', 'c1', { latitude: 61.5, points: 0 })
  assert.ok(draftErrors(next).count > 0)
  assert.deepEqual(draftChanges(b, next), { patches: [{ table: 'checkpoints', id: 'c1', patch: { points: 0, latitude: 61.5 } }], held: [] })
})

test('lagres når verdien rettes', () => {
  const b = base()
  const bad = updateElement(b, 'checkpoints', 'c1', { points: 600 })
  assert.equal(draftChanges(b, bad).held.length, 1)
  const fixed = updateElement(bad, 'checkpoints', 'c1', { points: 300 })
  assert.deepEqual(draftChanges(b, fixed), { patches: [{ table: 'checkpoints', id: 'c1', patch: { points: 300 } }], held: [] })
})

test('applyPatches fører lagrede endringer inn i grunnlaget, så de ikke sendes igjen', () => {
  const b = base()
  let next = updateElement(b, 'checkpoints', 'c2', { title: 'Ny' })
  next = updateTripText(next, { name: 'Ny tur' })
  const { patches } = draftChanges(b, next)
  const saved = applyPatches(b, patches)
  assert.deepEqual(draftChanges(saved, next), { patches: [], held: [] })
  assert.equal(saved.checkpoints[0], b.checkpoints[0]) // andre rader er de samme objektene
  assert.equal(applyPatches(b, []), b)
  assert.equal(applyPatches(b, [{ table: 'teams', id: 'ukjent', patch: { name: 'x' } }]).teams, b.teams)
})

test('nye eller ukjente elementer og ugyldig input gir ingen patcher og ingen krasj', () => {
  const b = base()
  const added = { ...b, teams: [...b.teams, { id: 't3', name: 'Grønn' }] }
  assert.deepEqual(draftChanges(b, added), { patches: [], held: [] })
  assert.deepEqual(draftChanges(null, b), { patches: [], held: [] })
  assert.deepEqual(draftChanges(b, undefined), { patches: [], held: [] })
})

test('heldById grupperer på id', () => {
  assert.deepEqual(heldById([{ table: 'checkpoints', id: 'c1', field: 'points', message: 'm' }]), { c1: [{ field: 'points', message: 'm' }] })
  assert.deepEqual(heldById(null), {})
})

test('lagnavn sammenlignes som i databasen: nøyaktig lik tekst i det redigerte utkastet', () => {
  const b = base()
  assert.deepEqual(draftChanges(b, updateElement(b, 'teams', 't2', { name: ' Rød ' })).patches, [{ table: 'teams', id: 't2', patch: { name: ' Rød ' } }])
  assert.deepEqual(draftChanges(b, updateElement(b, 'teams', 't2', { name: 'rød' })).held, [])
  // byttede navn: t1 har allerede fått nytt navn i utkastet, så t2 kan ta det gamle
  const swapped = updateElement(updateElement(b, 'teams', 't1', { name: 'Grønn' }), 'teams', 't2', { name: 'Rød' })
  assert.deepEqual(draftChanges(b, swapped).held, [])
})
