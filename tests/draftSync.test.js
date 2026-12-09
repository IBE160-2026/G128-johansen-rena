import test from 'node:test'
import assert from 'node:assert/strict'
import { applyPatches, draftChanges, heldById, trackUnconfirmed } from '../src/lib/draftSync.js'
import { addCheckpoint, addProgramItem, applyPostSuggestion, draftErrors, removeElement, updateArea, updateElement, updateTheme, updateTripText } from '../src/lib/draftEdit.js'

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

// Funn 2 fra Oslo-testen: nye og fjernede programposter og poster

test('ny post med tittel og beskrivelse gir én insert med trip_id, status og position', () => {
  const b = base()
  let next = addCheckpoint(b, 'c3')
  next = updateElement(next, 'checkpoints', 'c3', { title: 'Akvariet', description: 'Ta bilde av en pingvin' })
  assert.deepEqual(draftChanges(b, next), {
    patches: [{ op: 'insert', table: 'checkpoints', id: 'c3', row: { trip_id: 'trip-1', title: 'Akvariet', description: 'Ta bilde av en pingvin', points: 10, radius_m: 50, latitude: 60.39, longitude: 5.32, requires_location: false, position: 3, status: 'active' } }],
    held: [],
  })
})

test('ny post med blank tittel eller beskrivelse holdes tilbake som «Ikke lagret», uten insert', () => {
  const b = base()
  const blank = addCheckpoint(b, 'c3')
  const { patches, held } = draftChanges(b, blank)
  assert.deepEqual(patches, [])
  assert.deepEqual(held.map((h) => [h.id, h.field]), [['c3', 'title'], ['c3', 'description']])
  assert.ok(held.every((h) => /^Ikke lagret: /.test(h.message)))
  const half = updateElement(blank, 'checkpoints', 'c3', { title: 'Akvariet' })
  assert.deepEqual(draftChanges(b, half).held.map((h) => h.field), ['description'])
  assert.deepEqual(draftChanges(b, half).patches, [])
})

test('ny programpost sendes når tittelen er fylt ut', () => {
  const b = base()
  const blank = addProgramItem(b, 'p3')
  assert.deepEqual(draftChanges(b, blank).patches, [])
  assert.deepEqual(draftChanges(b, blank).held.map((h) => h.field), ['title'])
  const filled = updateElement(blank, 'program_items', 'p3', { title: 'Middag' })
  assert.deepEqual(draftChanges(b, filled), {
    patches: [{ op: 'insert', table: 'program_items', id: 'p3', row: { trip_id: 'trip-1', title: 'Middag', description: '', event_date: '2027-06-01', start_time: '12:00' } }],
    held: [],
  })
})

test('fjernet lagret post gir delete og nye nummer på postene etter', () => {
  const b = base()
  const next = removeElement(b, 'checkpoints', 'c1')
  assert.deepEqual(draftChanges(b, next), {
    patches: [{ table: 'checkpoints', id: 'c2', patch: { position: 1 } }, { op: 'delete', table: 'checkpoints', id: 'c1' }],
    held: [],
  })
  assert.deepEqual(draftChanges(b, removeElement(b, 'program_items', 'p2')).patches, [{ op: 'delete', table: 'program_items', id: 'p2' }])
})

test('en delete som feilet (nettfeil), sendes på nytt ved «Prøv igjen», og ikke igjen etter at den er lagret', () => {
  const b = base()
  const next = removeElement(b, 'checkpoints', 'c1')
  const first = draftChanges(b, next).patches
  const afterFailure = applyPatches(b, []) // ingenting lagret
  assert.deepEqual(draftChanges(afterFailure, next).patches, first)
  const afterRetry = applyPatches(afterFailure, first)
  assert.deepEqual(draftChanges(afterRetry, next), { patches: [], held: [] })
})

test('en ny post som fjernes før den er lagret, sendes aldri', () => {
  const b = base()
  const added = updateElement(addCheckpoint(b, 'c3'), 'checkpoints', 'c3', { title: 'A' })
  assert.deepEqual(draftChanges(b, removeElement(added, 'checkpoints', 'c3')), { patches: [], held: [] })
  assert.deepEqual(draftChanges(b, removeElement(addProgramItem(b, 'p3'), 'program_items', 'p3')), { patches: [], held: [] })
})

test('applyPatches legger til innsatte rader og fjerner slettede, så de ikke sendes igjen', () => {
  const b = base()
  let next = updateElement(addCheckpoint(b, 'c3'), 'checkpoints', 'c3', { title: 'Akvariet', description: 'Bilde' })
  next = removeElement(next, 'checkpoints', 'c1')
  next = updateElement(addProgramItem(next, 'p3'), 'program_items', 'p3', { title: 'Middag' })
  const { patches } = draftChanges(b, next)
  assert.deepEqual(patches.map((p) => [p.op ?? 'update', p.id]), [['insert', 'p3'], ['update', 'c2'], ['insert', 'c3'], ['delete', 'c1']])
  const saved = applyPatches(b, patches)
  assert.deepEqual(draftChanges(saved, next), { patches: [], held: [] })
  assert.deepEqual(saved.checkpoints.map((cp) => cp.id), ['c2', 'c3'])
  assert.equal(saved.checkpoints[1].trip_id, undefined)
  assert.equal(saved.program_items[2].id, 'p3')
  // samme insert to ganger (nytt forsøk) gir én rad, og en ukjent delete ignoreres
  assert.equal(applyPatches(saved, patches.filter((p) => p.op === 'insert')).checkpoints.length, 2)
  assert.equal(applyPatches(b, [{ op: 'delete', table: 'checkpoints', id: 'ukjent' }]).checkpoints, b.checkpoints)
})

test('en insert som ikke ble bekreftet, slettes hvis raden fjernes før neste forsøk', () => {
  const b = base()
  const added = updateElement(addCheckpoint(b, 'c3'), 'checkpoints', 'c3', { title: 'A', description: 'B' })
  const unconfirmed = new Map([['c3', 'checkpoints']])
  // fortsatt i utkastet: samme insert sendes igjen (upsert)
  assert.deepEqual(draftChanges(b, added, unconfirmed).patches.map((p) => [p.op, p.id]), [['insert', 'c3']])
  // fjernet: en delete i tilfelle innsettingen nådde databasen
  assert.deepEqual(draftChanges(b, removeElement(added, 'checkpoints', 'c3'), unconfirmed).patches, [{ op: 'delete', table: 'checkpoints', id: 'c3' }])
})

test('nytt nummer på en post er et vanlig felt med heltallsregel', () => {
  const b = base()
  assert.deepEqual(draftChanges(b, updateElement(b, 'checkpoints', 'c2', { position: 5 })).patches, [{ table: 'checkpoints', id: 'c2', patch: { position: 5 } }])
  assert.deepEqual(draftChanges(b, updateElement(b, 'checkpoints', 'c2', { position: 1.5 })).held.map((h) => h.field), ['position'])
})

test('nye og fjernede lag gir fortsatt ingen patcher', () => {
  const b = base()
  assert.deepEqual(draftChanges(b, { ...b, teams: b.teams.slice(1) }), { patches: [], held: [] })
})

test('trackUnconfirmed: insert som ikke ble lagret legges til, lagret insert eller delete fjerner, oppdateringer ignoreres', () => {
  const insert = { op: 'insert', table: 'checkpoints', id: 'c3', row: { trip_id: 'trip-1' } }
  const update = { table: 'checkpoints', id: 'c2', patch: { position: 1 } }
  const empty = new Map()
  // insert feilet: lagt til
  const failed = trackUnconfirmed(empty, [insert, update], [update])
  assert.deepEqual([...failed], [['c3', 'checkpoints']])
  assert.equal(empty.size, 0) // ren: ny Map
  // nytt forsøk lyktes: fjernet
  assert.deepEqual([...trackUnconfirmed(failed, [insert], [insert])], [])
  // raden ble fjernet før neste forsøk: delete lagret, fjernet
  const del = { op: 'delete', table: 'checkpoints', id: 'c3' }
  assert.deepEqual([...trackUnconfirmed(failed, [del], [del])], [])
  // delete som feilet: står fortsatt
  assert.deepEqual([...trackUnconfirmed(failed, [del], [])], [['c3', 'checkpoints']])
  // bare oppdateringer: samme Map
  assert.equal(trackUnconfirmed(failed, [update], []), failed)
  assert.equal(trackUnconfirmed(failed, [update], [update]), failed)
})

test('«Bruk» på et KI-forslag (Story 6.1) gir bare én patch, på den ene posten', () => {
  const b = base()
  const post = { id: 'annen', title: 'Fløyen på toppen', description: 'Ta et lagbilde ved utsikten', points: 120, radius_m: 80, requires_location: true, latitude: 60.3925, longitude: 5.3215, status: 'deactivated', position: 9 }
  const result = applyPostSuggestion(b, 'c1', post, structuredClone(b.checkpoints[0]))
  assert.equal(result.ok, true)
  assert.deepEqual(draftChanges(b, result.draft), { patches: [{ table: 'checkpoints', id: 'c1', patch: { title: 'Fløyen på toppen', description: 'Ta et lagbilde ved utsikten', points: 120, radius_m: 80, latitude: 60.3925, longitude: 5.3215 } }], held: [] })
})
