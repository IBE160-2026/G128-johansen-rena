import test from 'node:test'
import assert from 'node:assert/strict'
import { addCheckpoint, addProgramItem, applyPostSuggestion, areaError, destinationLeakWarnings, draftErrors, leakLabel, MAX_PROGRAM_ITEMS, named, POST_FIELDS, postSuggestionIssues, removeElement, updateArea, updateElement, updateTheme, updateTripText } from '../src/lib/draftEdit.js'
import { MAX_POSTS, validateTrip } from '../src/lib/validate.js'

const base = () => ({
  trip: { name: 'X', start_date: '2026-04-24', end_date: '2026-04-25', area: { center: { lat: 47.4979, lng: 19.0402 }, radius_m: 5000 } },
  program_items: [
    { id: 'p1', event_date: '2026-04-24', start_time: '10:00', title: 'A' },
    { id: 'p2', event_date: '2026-04-25', start_time: '11:00', title: 'B' },
  ],
  checkpoints: [
    { id: 'c1', title: 'Ett', latitude: 47.4979, longitude: 19.045, radius_m: 50, requires_location: true, points: 10, status: 'active' },
    { id: 'c2', title: 'To', latitude: 47.5, longitude: 19.05, radius_m: 50, requires_location: true, points: 10, status: 'active' },
    { id: 'c3', title: 'Tre', latitude: 47.49, longitude: 19.03, radius_m: 50, requires_location: false, points: 10, status: 'active' },
  ],
  teams: [{ id: 't1', name: 'Lag 1' }, { id: 't2', name: 'Lag 2' }],
})

test('endre ett felt endrer bare det elementet', () => {
  const d = base(); const n = updateElement(d, 'checkpoints', 'c2', { title: 'Ny' })
  assert.equal(n.checkpoints[1].title, 'Ny')
  assert.equal(n.checkpoints[0], d.checkpoints[0]); assert.equal(n.checkpoints[2], d.checkpoints[2])
  assert.equal(n.program_items, d.program_items); assert.equal(d.checkpoints[1].title, 'To')
})

test('id kan ikke endres via patch', () => {
  const n = updateElement(base(), 'teams', 't1', { id: 'x', name: 'Y' })
  assert.equal(n.teams[0].id, 't1'); assert.equal(n.teams[0].name, 'Y')
})

test('ugyldig input endrer ingenting og krasjer ikke', () => {
  const d = base()
  assert.equal(updateElement(d, 'checkpoints', 'finnes-ikke', { title: 'x' }), d)
  assert.equal(updateElement(d, 'trip', 'c1', { title: 'x' }), d)
  assert.equal(updateElement(d, 'checkpoints', 'c1', null), d)
  assert.equal(updateElement(null, 'checkpoints', 'c1', {}), null)
  assert.equal(updateElement({ checkpoints: 'x' }, 'checkpoints', 'c1', {}).checkpoints, 'x')
  assert.equal(updateArea(null, {}), null)
  assert.equal(updateArea(d, null), d)
  assert.doesNotThrow(() => draftErrors(null))
  assert.equal(draftErrors(null).count, 1)
})

test('gyldig utkast gir ingen feil', () => {
  assert.deepEqual(draftErrors(base()), { count: 0, byId: {}, general: [] })
})

test('tom tittel gir feil ved feltet', () => {
  const e = draftErrors(updateElement(base(), 'checkpoints', 'c1', { title: '' }))
  assert.equal(e.count, 1); assert.equal(e.byId.c1[0].field, 'title')
})

test('poeng 0 og 501 gir feil ved poengfeltet', () => {
  for (const points of [0, 501]) {
    const e = draftErrors(updateElement(base(), 'checkpoints', 'c2', { points }))
    assert.equal(e.count, 1); assert.equal(e.byId.c2[0].field, 'points')
  }
  assert.equal(draftErrors(updateElement(base(), 'checkpoints', 'c2', { points: 500 })).count, 0)
})

test('dato utenfor perioden gir feil ved datofeltet', () => {
  const e = draftErrors(updateElement(base(), 'program_items', 'p2', { event_date: '2026-04-30' }))
  assert.equal(e.byId.p2[0].field, 'event_date')
})

test('dag uten program gir felles feil', () => {
  const e = draftErrors(updateElement(base(), 'program_items', 'p2', { event_date: '2026-04-24' }))
  assert.equal(e.count, 1); assert.equal(e.general.length, 1); assert.match(e.general[0].message, /mangler programposter/)
})

test('samme lagnavn gir feil ved det andre laget', () => {
  const e = draftErrors(updateElement(base(), 'teams', 't2', { name: 'Lag 1' }))
  assert.equal(e.byId.t2[0].field, 'name'); assert.equal(e.byId.t1, undefined)
})

test('nytt område: poster utenfor får feil', () => {
  const d = updateArea(base(), { center: { lat: 47.4979, lng: 19.0402 }, radius_m: 100 })
  assert.equal(d.trip.area.radius_m, 100)
  const e = draftErrors(d)
  assert.equal(e.count, 3)
  assert.ok(e.byId.c1.some((x) => x.message === 'Posten ligger utenfor turens område.'))
  assert.equal(e.byId.c1.find((x) => x.message === 'Posten ligger utenfor turens område.').field, 'position') // vises ved posisjonen
})

test('ugyldig område avvises', () => {
  const d = base()
  for (const area of [{ center: d.trip.area.center, radius_m: 0 }, { center: { lat: 100, lng: 0 }, radius_m: 50 }, { center: { lat: 0, lng: 181 }, radius_m: 50 }, { center: { lat: NaN, lng: 0 }, radius_m: 50 }]) {
    assert.equal(updateArea(d, area), d); assert.ok(areaError(area))
  }
  assert.equal(areaError({ center: { lat: 1, lng: 1 }, radius_m: 1 }), null)
})

test('valideringen i draftErrors stemmer med validateTrip', () => {
  const d = updateElement(updateElement(base(), 'teams', 't2', { name: '' }), 'checkpoints', 'c1', { radius_m: 0 })
  assert.equal(draftErrors(d).count, validateTrip(d).issues.length)
})

test('updateTheme godtar bare verdier fra listene', () => {
  const d = base()
  const next = updateTheme(d, { accent: 'fjord', icon: 'fjell' })
  assert.deepEqual(next.trip.theme, { accent: 'fjord', icon: 'fjell' })
  assert.equal(validateTrip(next).ok, true)
  assert.equal(d.trip.theme, undefined)
  for (const bad of [{ accent: 'neon', icon: 'fjell' }, { accent: 'fjord', icon: 'drage' }, { accent: 'fjord' }, null, 'x']) {
    assert.equal(updateTheme(d, bad), d)
  }
  assert.equal(updateTheme(null, { accent: 'fjord', icon: 'fjell' }), null)
})

test('ugyldig tema i utkast gir feil i general og kan rettes', () => {
  const d = base(); d.trip.theme = 'x'
  assert.ok(draftErrors(d).general.some((g) => g.path === 'trip.theme'))
  assert.equal(draftErrors(updateTheme(d, { accent: 'skog', icon: 'telt' })).count, 0)
})

test('updateTripText endrer bare turens tekster', () => {
  const d = base()
  const next = updateTripText(d, { name: 'Blåtur', description: 'Hei', announcement: '', status: 'published', start_date: '2000-01-01' })
  assert.deepEqual(next.trip, { ...d.trip, name: 'Blåtur', description: 'Hei', announcement: '' })
  assert.equal(next.checkpoints, d.checkpoints)
  assert.equal(d.trip.name, 'X')
})

test('updateTripText ignorerer ugyldig input, og tomt navn gir valideringsfeil', () => {
  const d = base()
  for (const patch of [null, {}, { name: 5 }, { slug: 'x' }]) assert.equal(updateTripText(d, patch), d)
  assert.equal(updateTripText(null, { name: 'A' }), null)
  assert.ok(draftErrors(updateTripText(d, { name: '  ' })).general.some((g) => g.path === 'trip.name'))
})

// Funn 2 fra Oslo-testen: legge til og fjerne programposter og poster i utkastet

test('addCheckpoint legger til en blank post nederst i midten av området, med neste nummer', () => {
  const d = { ...base(), checkpoints: base().checkpoints.map((cp, i) => ({ ...cp, position: i + 1 })) }
  const n = addCheckpoint(d, 'ny')
  assert.equal(n.checkpoints.length, 4)
  assert.deepEqual(n.checkpoints[3], { id: 'ny', title: '', description: '', points: 10, latitude: 47.4979, longitude: 19.0402, radius_m: 50, requires_location: false, status: 'active', position: 4 })
  assert.equal(n.checkpoints[0], d.checkpoints[0])
  assert.equal(d.checkpoints.length, 3)
  // høyeste + 1, også når nummerene har hull, og 1 når ingen har nummer
  assert.equal(addCheckpoint(updateElement(d, 'checkpoints', 'c2', { position: 9 }), 'x').checkpoints[3].position, 10)
  assert.equal(addCheckpoint(base(), 'x').checkpoints[3].position, 1)
  // blank tittel gir en feil som stopper publiseringen
  assert.ok(draftErrors(n).byId.ny.some((e) => e.field === 'title'))
})

test('addProgramItem legger til en blank programpost kl. 12:00 på første dato uten program', () => {
  const d = base()
  const same = addProgramItem(d, 'ny')
  assert.deepEqual(same.program_items[2], { id: 'ny', event_date: '2026-04-24', start_time: '12:00', title: '', description: '' }) // alle datoene har program: startdatoen
  const gap = updateElement(d, 'program_items', 'p2', { event_date: '2026-04-24' })
  assert.equal(addProgramItem(gap, 'ny').program_items[2].event_date, '2026-04-25')
  assert.equal(addProgramItem({ ...d, program_items: [] }, 'ny').program_items[0].event_date, '2026-04-24')
  assert.equal(d.program_items.length, 2)
})

test('legg til: grensen, id i bruk og ugyldig input endrer ingenting', () => {
  const d = base()
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i))
  const fullPosts = { ...d, checkpoints: many(MAX_POSTS, (i) => ({ ...d.checkpoints[0], id: `c${i}`, position: i + 1 })) }
  assert.equal(addCheckpoint(fullPosts, 'ny'), fullPosts)
  const fullProgram = { ...d, program_items: many(MAX_PROGRAM_ITEMS, (i) => ({ ...d.program_items[0], id: `p${i}` })) }
  assert.equal(MAX_PROGRAM_ITEMS, 100)
  assert.equal(addProgramItem(fullProgram, 'ny'), fullProgram)
  assert.equal(addCheckpoint(d, 'c1'), d)
  assert.equal(addProgramItem(d, 'p1'), d)
  for (const id of ['', null, 5]) { assert.equal(addCheckpoint(d, id), d); assert.equal(addProgramItem(d, id), d) }
  assert.equal(addCheckpoint(null, 'x'), null)
  assert.equal(addProgramItem({ trip: d.trip }, 'x').program_items, undefined)
})

test('removeElement fjerner og nummererer postene 1..n i rekkefølgen de står i', () => {
  const d = { ...base(), checkpoints: [1, 2, 3, 4, 5].map((n) => ({ ...base().checkpoints[0], id: `c${n}`, title: `Post ${n}`, position: n })) }
  const n = removeElement(d, 'checkpoints', 'c2')
  assert.deepEqual(n.checkpoints.map((cp) => [cp.id, cp.position]), [['c1', 1], ['c3', 2], ['c4', 3], ['c5', 4]])
  assert.equal(n.checkpoints[0], d.checkpoints[0]) // riktig nummer fra før: samme objekt
  assert.equal(d.checkpoints[1].position, 2)
  const p = removeElement(base(), 'program_items', 'p1')
  assert.deepEqual(p.program_items.map((x) => x.id), ['p2'])
})

test('removeElement: ukjent id, lag og ugyldig input endrer ingenting', () => {
  const d = base()
  assert.equal(removeElement(d, 'checkpoints', 'finnes-ikke'), d)
  assert.equal(removeElement(d, 'teams', 't1'), d)
  assert.equal(removeElement(d, 'trip', 'c1'), d)
  assert.equal(removeElement(null, 'checkpoints', 'c1'), null)
})

test('fjernes siste programpost på en dato, meldes datoen som mangler program', () => {
  const e = draftErrors(removeElement(base(), 'program_items', 'p2'))
  assert.ok(e.general.some((g) => g.message === 'Datoen 2026-04-25 mangler programposter.'))
})

// Story 6.1: «Bruk» på et KI-forslag til én post
const withTask = () => { const d = base(); d.checkpoints = d.checkpoints.map((cp, i) => ({ ...cp, description: `Oppgave ${i + 1}`, position: i + 1 })); return d }
const suggestion = (over = {}) => ({ title: 'Ny tittel', description: 'Ta et bilde av hele laget', points: 25, radius_m: 80, requires_location: false, latitude: 47.4985, longitude: 19.046, ...over })
const copy = (draft, id) => structuredClone(draft.checkpoints.find((cp) => cp.id === id))

test('applyPostSuggestion: gyldig forslag bytter bare posten med samme id, og id, status og position beholdes', () => {
  const d = withTask()
  const result = applyPostSuggestion(d, 'c2', { ...suggestion(), id: 'annen', status: 'deactivated', position: 9, ekstra: 'x' }, copy(d, 'c2'))
  assert.equal(result.ok, true)
  assert.deepEqual(result.draft.checkpoints[1], { id: 'c2', status: 'active', position: 2, ...suggestion() })
  assert.equal(result.draft.checkpoints[0], d.checkpoints[0])
  assert.equal(result.draft.checkpoints[2], d.checkpoints[2])
  assert.equal(result.draft.program_items, d.program_items)
  assert.equal(result.draft.teams, d.teams)
  assert.equal(result.draft.trip, d.trip)
})

test('applyPostSuggestion: forslag utenfor området gir INVALID med feilen, og utkastet er det samme', () => {
  const d = withTask()
  const result = applyPostSuggestion(d, 'c1', suggestion({ latitude: 48.5, longitude: 19.04 }), copy(d, 'c1'))
  assert.equal(result.ok, false)
  assert.equal(result.code, 'INVALID')
  assert.equal(result.draft, d)
  assert.deepEqual(result.issues.map((i) => i.path), ['checkpoints[0]'])
})

test('applyPostSuggestion: feil i en annen post stopper ikke forslaget, og vises som før', () => {
  const d = withTask()
  d.checkpoints[2] = { ...d.checkpoints[2], latitude: 48.5 } // en annen post utenfor området
  d.checkpoints = [...d.checkpoints]
  assert.equal(draftErrors(d).byId.c3.length, 1)
  const result = applyPostSuggestion(d, 'c1', suggestion(), copy(d, 'c1'))
  assert.equal(result.ok, true)
  assert.equal(draftErrors(result.draft).byId.c3.length, 1)
  assert.equal(draftErrors(result.draft).byId.c1, undefined)
})

test('applyPostSuggestion: posten endret siden forslaget ble bedt om gir CHANGED', () => {
  const d = withTask()
  const base0 = copy(d, 'c1')
  for (const [field, value] of [['title', 'Endret'], ['description', 'Ny'], ['points', 11], ['radius_m', 51], ['requires_location', false], ['latitude', 47.4978], ['longitude', 19.044]]) {
    const changed = updateElement(d, 'checkpoints', 'c1', { [field]: value })
    const result = applyPostSuggestion(changed, 'c1', suggestion(), base0)
    assert.deepEqual([result.ok, result.code, result.draft === changed], [false, 'CHANGED', true], field)
  }
  // flyttet rekkefølge (position) teller ikke som endret
  const renumbered = removeElement(d, 'checkpoints', 'c2')
  assert.equal(applyPostSuggestion(renumbered, 'c3', suggestion({ latitude: 47.491 }), copy(d, 'c3')).ok, true)
})

test('applyPostSuggestion: slettet post gir GONE og ingen endring', () => {
  const d = withTask()
  const base0 = copy(d, 'c2')
  const removed = removeElement(d, 'checkpoints', 'c2')
  const result = applyPostSuggestion(removed, 'c2', suggestion(), base0)
  assert.deepEqual([result.ok, result.code, result.draft === removed], [false, 'GONE', true])
  for (const bad of [null, {}, { checkpoints: 'x' }]) assert.equal(applyPostSuggestion(bad, 'c2', suggestion(), base0).code, 'GONE')
})

test('postSuggestionIssues: bare denne postens feil, også tekstgrensene, tom beskrivelse og radius som ikke er hel', () => {
  const d = withTask()
  assert.deepEqual(postSuggestionIssues(d, 0, suggestion()), [])
  const paths = (post) => postSuggestionIssues(d, 0, post).map((i) => i.path)
  assert.deepEqual(paths(suggestion({ title: '' })), ['checkpoints[0].title'])
  assert.deepEqual(paths(suggestion({ title: 'x'.repeat(121) })), ['checkpoints[0].title'])
  assert.deepEqual(paths(suggestion({ points: 0 })), ['checkpoints[0].points'])
  assert.deepEqual(paths(suggestion({ points: 501 })), ['checkpoints[0].points'])
  assert.deepEqual(paths(suggestion({ radius_m: 0 })), ['checkpoints[0].radius_m'])
  assert.deepEqual(paths(suggestion({ radius_m: 12.5 })), ['checkpoints[0].radius_m'])
  assert.deepEqual(paths(suggestion({ description: '  ' })), ['checkpoints[0].description'])
  assert.equal(postSuggestionIssues(d, 0, suggestion({ description: '' }))[0].message, 'Posten må ha en beskrivelse.')
  assert.deepEqual(paths(suggestion({ requires_location: 'ja' })), ['checkpoints[0].requires_location'])
  // posten på plass 1 påvirker ikke plass 10 (stien sammenlignes eksakt)
  const many = withTask()
  many.checkpoints = Array.from({ length: 11 }, (_, i) => ({ ...many.checkpoints[0], id: `k${i}`, position: i + 1 }))
  many.checkpoints[10] = { ...many.checkpoints[10], latitude: 48.5 }
  assert.deepEqual(postSuggestionIssues(many, 1, suggestion()), [])
  assert.equal(POST_FIELDS.length, 7)
})

// Hemmelig destinasjon (spec-turnavn-skjuler-destinasjon): varsel i Utkast, ikke feil
const hidden = (name, over = {}) => { const d = base(); d.trip = { ...d.trip, name: 'Helg med venner', destination: 'Praha', destination_revealed: false, ...over }; if (name) d.trip.name = name; return d }

test('destinationLeakWarnings: arrangøren skriver destinasjonen mens den er skjult, gir varsel', () => {
  const d = hidden('Helg i Praha')
  assert.deepEqual(destinationLeakWarnings(d).map((w) => w.path), ['trip.name'])
  assert.deepEqual(destinationLeakWarnings(hidden()), [])
})

test('destinationLeakWarnings: varselet teller ikke som feil og sperrer ikke publisering', () => {
  const d = hidden('Helg i Praha')
  assert.equal(validateTrip(d).ok, true)
  assert.equal(draftErrors(d).count, 0)
  assert.equal(destinationLeakWarnings(d).length, 1)
})

test('destinationLeakWarnings: ingen varsel i demo eller når destinasjonen er vist eller mangler', () => {
  assert.deepEqual(destinationLeakWarnings(hidden('Helg i Praha', { destination_revealed: undefined })), [])
  assert.deepEqual(destinationLeakWarnings(hidden('Helg i Praha', { destination_revealed: true })), [])
  assert.deepEqual(destinationLeakWarnings(hidden('Helg i Praha', { destination: undefined })), [])
  assert.deepEqual(destinationLeakWarnings(hidden('Helg i Praha', { destination: '  ' })), [])
  assert.deepEqual(destinationLeakWarnings(null), [])
})

test('leakLabel: lesbart navn på feltet i varselet', () => {
  const d = { trip: {}, program_items: [{ title: 'Lunsj' }, { title: '   ' }], teams: [{ name: 'Ulvene' }, { name: ' ' }] }
  assert.equal(leakLabel('trip.name', d), 'Turnavnet')
  assert.equal(leakLabel('trip.description', d), 'Beskrivelsen')
  assert.equal(leakLabel('trip.announcement', d), 'Velkomstbeskjeden')
  assert.equal(leakLabel('program_items[0].title', d), 'Programmet, «Lunsj»')
  assert.equal(leakLabel('program_items[0].description', d), 'Programmet, «Lunsj» (beskrivelse)')
  assert.equal(leakLabel('program_items[1].title', d), 'Programmet, uten tittel')
  assert.equal(leakLabel('program_items[5].title', d), 'Programmet, uten tittel')
  assert.equal(leakLabel('teams[0].name', d), 'Laget «Ulvene»')
  assert.equal(leakLabel('teams[1].name', d), 'Laget uten navn')
  assert.equal(leakLabel('checkpoints[0].title', d), 'Teksten')
  assert.equal(leakLabel('teams[0].name', null), 'Laget uten navn')
})

test('named: anførselstegn, eller reserveteksten når navnet er tomt', () => {
  assert.equal(named(' Lunsj '), '«Lunsj»')
  assert.equal(named('  '), 'uten tittel')
  assert.equal(named(undefined, 'uten navn'), 'uten navn')
})
