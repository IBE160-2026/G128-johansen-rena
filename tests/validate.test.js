import test from 'node:test'
import assert from 'node:assert/strict'
import { validateTrip, THEME_ACCENTS, THEME_ICONS, TEXT_LIMITS, draftTextIssues, destinationLeakIssues } from '../src/lib/validate.js'
import { TRIP_TEXT_LIMITS } from '../src/lib/draftEdit.js'
import { distanceMeters } from '../src/lib/geo.js'

function validDraft() {
  return {
    trip: {
      name: 'Prøvetur', start_date: '2026-04-24', end_date: '2026-04-25',
      area: { center: { lat: 47.4979, lng: 19.0402 }, radius_m: 5000 },
      theme: { accent: 'kobber', icon: 'kompass' },
    },
    program_items: [
      { id: 'p1', event_date: '2026-04-24', start_time: '10:00', title: 'Ankomst' },
      { id: 'p2', event_date: '2026-04-25', start_time: '09:00', title: 'Frokost' },
    ],
    checkpoints: [
      { id: 'c1', title: 'Broen', latitude: 47.4979, longitude: 19.0450, radius_m: 50, requires_location: true, points: 10, status: 'active' },
    ],
    teams: [{ id: 't1', name: 'Lag 1' }],
  }
}

function issuesOf(draft) {
  const result = validateTrip(draft)
  assert.equal(result.ok, false, 'turen skulle vært avvist')
  return result.issues
}

test('en gyldig tur gir ok', () => {
  assert.deepEqual(validateTrip(validDraft()), { ok: true })
})

test('temaet er valgfritt', () => {
  const draft = validDraft()
  delete draft.trip.theme
  assert.deepEqual(validateTrip(draft), { ok: true })
})

test('dato i perioden uten programpost gir én feil som nevner datoen', () => {
  const draft = validDraft()
  draft.program_items = draft.program_items.slice(0, 1)
  const issues = issuesOf(draft)
  assert.equal(issues.length, 1)
  assert.equal(issues[0].path, 'program_items')
  assert.match(issues[0].message, /2026-04-25/)
})

test('programpost utenfor perioden gir én feil', () => {
  const draft = validDraft()
  draft.program_items.push({ id: 'p3', event_date: '2026-04-30', start_time: '12:00', title: 'For sent' })
  const issues = issuesOf(draft)
  assert.equal(issues.length, 1)
  assert.equal(issues[0].path, 'program_items[2].event_date')
})

test('post utenfor området gir én feil', () => {
  const draft = validDraft()
  draft.checkpoints[0].latitude = 48.5
  const issues = issuesOf(draft)
  assert.equal(issues.length, 1)
  assert.equal(issues[0].path, 'checkpoints[0]')
  assert.match(issues[0].message, /utenfor turens område/)
})

test('kanten av området: akkurat på radius er gyldig, én meter utenfor avvises', () => {
  const draft = validDraft()
  const { lat, lng } = draft.trip.area.center
  const d = distanceMeters(lat, lng, draft.checkpoints[0].latitude, draft.checkpoints[0].longitude)
  draft.trip.area.radius_m = d
  assert.deepEqual(validateTrip(draft), { ok: true })
  draft.trip.area.radius_m = d - 1
  const issues = issuesOf(draft)
  assert.equal(issues.length, 1)
  assert.equal(issues[0].path, 'checkpoints[0]')
})

test('post i motpunktet av området avvises (ingen NaN-avstand)', () => {
  const draft = validDraft()
  draft.trip.area.center = { lat: 19.731067114772642, lng: -161.02606384071734 }
  draft.checkpoints[0].latitude = -19.731067114772642
  draft.checkpoints[0].longitude = -161.02606384071734 + 180
  assert.equal(issuesOf(draft)[0].path, 'checkpoints[0]')
})

test('deaktivert post utenfor området avvises også', () => {
  const draft = validDraft()
  draft.checkpoints[0].status = 'deactivated'
  draft.checkpoints[0].latitude = 48.5
  assert.equal(issuesOf(draft)[0].path, 'checkpoints[0]')
})

test('turen kan vare maks 366 dager', () => {
  const draft = validDraft()
  draft.trip.start_date = '2026-01-01'
  draft.trip.end_date = '2026-12-31'
  draft.program_items = Array.from({ length: 365 }, (_, i) => ({ id: `d${i}`, event_date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), start_time: '10:00', title: 'Dag' }))
  assert.deepEqual(validateTrip(draft), { ok: true })
  draft.trip.end_date = '2027-01-02'
  assert.equal(issuesOf(draft)[0].path, 'trip.end_date')
})

test('svært lang periode avvises raskt', () => {
  const draft = validDraft()
  draft.trip.start_date = '0100-01-01'
  draft.trip.end_date = '9999-12-31'
  const started = Date.now()
  assert.equal(issuesOf(draft)[0].path, 'trip.end_date')
  assert.ok(Date.now() - started < 500)
})

const badAreas = [
  ['mangler område', undefined, ['trip.area.center', 'trip.area.radius_m']],
  ['ikke-numerisk midtpunkt', { center: { lat: 'a', lng: 1 }, radius_m: 100 }, ['trip.area.center']],
  ['breddegrad over 90', { center: { lat: 91, lng: 1 }, radius_m: 100 }, ['trip.area.center']],
  ['lengdegrad under -180', { center: { lat: 1, lng: -181 }, radius_m: 100 }, ['trip.area.center']],
  ['radius 0', { center: { lat: 1, lng: 1 }, radius_m: 0 }, ['trip.area.radius_m']],
  ['mangler radius', { center: { lat: 1, lng: 1 } }, ['trip.area.radius_m']],
  ['ugyldig midtpunkt og radius gir begge feil', { center: { lat: 99, lng: 1 }, radius_m: -1 }, ['trip.area.center', 'trip.area.radius_m']],
]
for (const [name, area, paths] of badAreas) {
  test(`ugyldig område (${name}) gir bare områdefeil og ingen krasj`, () => {
    const draft = validDraft()
    draft.trip.area = area
    assert.deepEqual(issuesOf(draft).map((issue) => issue.path), paths)
  })
}

test('ugyldig periode gir bare periodefeil, ikke programfeil', () => {
  const draft = validDraft()
  draft.trip.end_date = '2026-04-01'
  assert.deepEqual(issuesOf(draft).map((issue) => issue.path), ['trip.end_date'])
})

test('ugyldige koordinater på posten rapporteres per felt', () => {
  const draft = validDraft()
  draft.checkpoints[0].latitude = 91
  draft.checkpoints[0].longitude = 'x'
  assert.deepEqual(issuesOf(draft).map((issue) => issue.path), ['checkpoints[0].latitude', 'checkpoints[0].longitude'])
})

test('requires_location må være sant eller usant', () => {
  const draft = validDraft()
  draft.checkpoints[0].requires_location = 'ja'
  assert.equal(issuesOf(draft)[0].path, 'checkpoints[0].requires_location')
  draft.checkpoints[0].requires_location = false
  assert.deepEqual(validateTrip(draft), { ok: true })
})

test('id mangler eller er brukt to ganger', () => {
  const draft = validDraft()
  draft.program_items[1].id = 'p1'
  draft.checkpoints.push({ ...draft.checkpoints[0] })
  draft.teams.push({ id: '', name: 'Lag 2' })
  const paths = issuesOf(draft).map((issue) => issue.path).sort()
  assert.deepEqual(paths, ['checkpoints[1].id', 'program_items[1].id', 'teams[1].id'])
})

test('to lag med samme navn avvises', () => {
  const draft = validDraft()
  draft.teams.push({ id: 't2', name: ' Lag 1 ' })
  assert.equal(issuesOf(draft)[0].path, 'teams[1].name')
})

for (const radius of [0, -5, '50', NaN, null]) {
  test(`radius_m ${String(radius)} gir én feil`, () => {
    const draft = validDraft()
    draft.checkpoints[0].radius_m = radius
    const issues = issuesOf(draft)
    assert.equal(issues.length, 1)
    assert.equal(issues[0].path, 'checkpoints[0].radius_m')
  })
}

for (const points of [0, -1, 1.5, '10', NaN, 501]) {
  test(`poeng ${String(points)} gir én feil`, () => {
    const draft = validDraft()
    draft.checkpoints[0].points = points
    const issues = issuesOf(draft)
    assert.equal(issues.length, 1)
    assert.equal(issues[0].path, 'checkpoints[0].points')
  })
}

test('manglende felt gir én feil per felt', () => {
  const draft = validDraft()
  draft.trip.name = ' '
  draft.program_items[0].title = ''
  draft.teams[0].name = ''
  const paths = issuesOf(draft).map((issue) => issue.path).sort()
  assert.deepEqual(paths, ['program_items[0].title', 'teams[0].name', 'trip.name'])
})

test('sluttdato før startdato avvises uten å krasje', () => {
  const draft = validDraft()
  draft.trip.end_date = '2026-04-20'
  assert.equal(issuesOf(draft)[0].path, 'trip.end_date')
})

test('ugyldig dato og klokkeslett avvises', () => {
  const draft = validDraft()
  draft.trip.start_date = '2026-02-30'
  draft.program_items[0].start_time = '25:00'
  const paths = issuesOf(draft).map((issue) => issue.path)
  assert.ok(paths.includes('trip.start_date'))
  assert.ok(paths.includes('program_items[0].start_time'))
})

test('ugyldig tema avvises', () => {
  const draft = validDraft()
  draft.trip.theme = { accent: '', icon: 'kompass' }
  assert.equal(issuesOf(draft)[0].path, 'trip.theme.accent')
  draft.trip.theme = 'x'
  assert.equal(issuesOf(draft)[0].path, 'trip.theme')
})

test('tema: bare verdier fra listene godtas', () => {
  for (const accent of THEME_ACCENTS) for (const icon of THEME_ICONS) {
    const d = validDraft(); d.trip.theme = { accent, icon }
    assert.equal(validateTrip(d).ok, true)
  }
  const d = validDraft(); d.trip.theme = { accent: 'fjord', icon: 'drage' }
  assert.equal(issuesOf(d)[0].path, 'trip.theme.icon')
  d.trip.theme = { accent: 'neon', icon: 'kompass' }
  assert.equal(issuesOf(d)[0].path, 'trip.theme.accent')
  assert.ok(THEME_ACCENTS.length >= 6 && THEME_ICONS.length >= 6)
  for (const a of ['kobber', 'fjord']) assert.ok(THEME_ACCENTS.includes(a))
  assert.ok(THEME_ICONS.includes('kompass'))
})

test('deaktivert post valideres som aktive poster', () => {
  const draft = validDraft()
  draft.checkpoints[0].status = 'deactivated'
  assert.deepEqual(validateTrip(draft), { ok: true })
  draft.checkpoints[0].status = 'slettet'
  assert.equal(issuesOf(draft)[0].path, 'checkpoints[0].status')
})

for (const input of [null, undefined, 'tekst', 42, []]) {
  test(`${JSON.stringify(input) ?? 'undefined'} avvises med én feil uten å krasje`, () => {
    const result = validateTrip(input)
    assert.equal(result.ok, false)
    assert.equal(result.issues.length, 1)
    for (const issue of result.issues) assert.equal(typeof issue.message, 'string')
  })
}

test('tomt objekt avvises med én feil per manglende del', () => {
  assert.deepEqual(issuesOf({}).map((issue) => issue.path), ['trip', 'program_items', 'checkpoints', 'teams'])
})

test('validateTrip med forespørsel: periode, lag og poster må stemme', async () => {
  const { validateTrip: vt } = await import('../src/lib/validate.js')
  const d = validDraft()
  const periode = { destination: 'x', start_date: d.trip.start_date, end_date: d.trip.end_date, participant_count: 50, description: 'y'.repeat(40) }
  assert.deepEqual(vt(d, periode), { ok: true })
  assert.equal(vt(d, { ...periode, end_date: '2026-04-26' }).ok, false)
  assert.equal(vt(d, { ...periode, team_count: d.teams.length + 1 }).ok, false)
  assert.equal(vt(d, { ...periode, post_count: d.checkpoints.length + 1 }).ok, false)
  assert.deepEqual(vt(d), { ok: true })
  assert.deepEqual(vt(d, 'ikke en forespørsel'), { ok: true }) // ugyldig forespørsel hoppes over
})

test('draftTextIssues: gyldig tur og tekster på grensen gir ingen feil', () => {
  assert.deepEqual(draftTextIssues(validDraft()), [])
  const draft = validDraft()
  draft.trip.description = '🏔'.repeat(500) // 500 kodepunkter, 1000 UTF-16-enheter
  draft.trip.announcement = 'a'.repeat(500)
  draft.trip.name = 'n'.repeat(120)
  draft.teams[0].name = 'l'.repeat(80)
  draft.checkpoints[0].description = 'd'.repeat(1000)
  assert.deepEqual(draftTextIssues(draft), [])
})

test('draftTextIssues: beskrivelse på 501 tegn avvises', () => {
  const draft = validDraft()
  draft.trip.description = 'x'.repeat(501)
  assert.deepEqual(draftTextIssues(draft), [{ path: 'trip.description', message: 'Teksten kan ha maks 500 tegn, men har 501.' }])
})

test('draftTextIssues: databasens grenser for lagnavn, titler og beskrivelser', () => {
  const draft = validDraft()
  draft.teams[0].name = 'l'.repeat(81)
  draft.checkpoints[0].title = 't'.repeat(121)
  draft.checkpoints[0].description = 'd'.repeat(1001)
  draft.program_items[1].description = 'p'.repeat(1001)
  draft.trip.announcement = 'a'.repeat(501)
  assert.deepEqual(draftTextIssues(draft).map((issue) => issue.path).sort(), [
    'checkpoints[0].description', 'checkpoints[0].title', 'program_items[1].description', 'teams[0].name', 'trip.announcement',
  ])
})

test('draftTextIssues: feil format og manglende felt overlates til validateTrip', () => {
  assert.deepEqual(draftTextIssues(null), [])
  assert.deepEqual(draftTextIssues({ trip: 'x', program_items: [null, 3], checkpoints: {}, teams: [{ name: 5 }] }), [])
})

test('validateTrip er uendret: for lang tekst stopper ikke validateTrip', () => {
  const draft = validDraft()
  draft.trip.description = 'x'.repeat(501)
  assert.deepEqual(validateTrip(draft), { ok: true })
})

test('TRIP_TEXT_LIMITS i Utkast bygger på TEXT_LIMITS med samme verdier som før', () => {
  assert.deepEqual(TRIP_TEXT_LIMITS, { name: 120, description: 500, announcement: 500 })
  assert.deepEqual(TRIP_TEXT_LIMITS, TEXT_LIMITS.trip)
})

test('Admin-fanene, draftRows og draftSync bruker TEXT_LIMITS, ikke innskrevne tall', async () => {
  const { readFileSync } = await import('node:fs')
  for (const f of ['src/components/admin/OverviewTab.jsx', 'src/components/admin/ProgramTab.jsx', 'src/components/admin/CheckpointsTab.jsx']) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /maxLength="\d+"/, f)
  }
  assert.doesNotMatch(readFileSync('src/lib/draftRows.js', 'utf8'), /clip\([^)]*,\s*(80|120|200|500|1000)\)/)
  assert.doesNotMatch(readFileSync('src/lib/draftSync.js', 'utf8'), /text\(\d+,\s*\d+,/)
})

/** Et utkast med bare tekstene deltakerne ser, og en post som nevner byen. */
function leakDraft(over = {}) {
  return {
    trip: { name: 'Guttetur', description: 'Tre dager med rebus.', announcement: 'Velkommen!', ...over.trip },
    program_items: over.program_items ?? [{ title: 'Ankomst', description: 'Vi møtes' }, { title: 'Middag' }, { title: 'Lunsj ved elva', description: '' }],
    checkpoints: [{ title: 'Uret', description: 'Finn uret i Praha' }],
    teams: over.teams ?? [{ name: 'Ulvene' }, { name: 'Revene' }],
  }
}

test('destinationLeakIssues: godt utkast og poster som nevner byen gir ingen feil', () => {
  assert.deepEqual(destinationLeakIssues(leakDraft(), 'Praha'), [])
})

test('destinationLeakIssues: turnavnet røper destinasjonen', () => {
  const issues = destinationLeakIssues(leakDraft({ trip: { name: 'Guttetur til Praha' } }), 'Praha')
  assert.deepEqual(issues.map((i) => i.path), ['trip.name'])
  assert.equal(issues[0].message, 'Teksten nevner destinasjonen «Praha», som deltakerne ikke skal se før den vises. Skriv teksten uten destinasjonen.')
})

test('destinationLeakIssues: programmet, beskrivelsen, velkomsten og lagnavnene sjekkes', () => {
  const draft = leakDraft({
    trip: { description: 'Tre dager i Praha.', announcement: 'Velkommen til Praha!' },
    program_items: [{ title: 'Ankomst' }, { title: 'Middag', description: 'Middag midt i Praha' }, { title: 'Lunsj i Praha' }],
    teams: [{ name: 'Ulvene' }, { name: 'Praha-gjengen' }],
  })
  assert.deepEqual(destinationLeakIssues(draft, 'Praha').map((i) => i.path), [
    'trip.description', 'trip.announcement', 'program_items[1].description', 'program_items[2].title', 'teams[1].name',
  ])
})

test('destinationLeakIssues: uten forskjell på store og små bokstaver', () => {
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'guttetur i PRAHA' } }), 'Praha').map((i) => i.path), ['trip.name'])
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Helg på BØ' } }), 'bø').map((i) => i.path), ['trip.name'])
})

test('destinationLeakIssues: flere ledd sjekkes hver for seg', () => {
  const issues = destinationLeakIssues(leakDraft({ trip: { name: 'Tur til Tsjekkia' }, program_items: [{ title: 'Kveld i Praha' }] }), 'Praha, Tsjekkia')
  assert.deepEqual(issues.map((i) => i.path), ['trip.name', 'program_items[0].title'])
  assert.match(issues[0].message, /«Tsjekkia»/)
  assert.match(issues[1].message, /«Praha»/)
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Helg i Lisboa' } }), 'Sintra (Lisboa); Cascais / Estoril').map((i) => i.path), ['trip.name'])
})

test('destinationLeakIssues: bare hele ord, og ledd med under to bokstaver hoppes over', () => {
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Bøttetur' } }), 'Bø'), [])
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Praha2026' } }), 'Praha'), [])
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Tur i Ål' } }), 'Å, Ål').map((i) => i.path), ['trip.name'])
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'A-laget' } }), 'A'), [])
})

test('destinationLeakIssues: tegn med betydning i regulære uttrykk og manglende data', () => {
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Helg i St. Ives' } }), 'St. Ives').map((i) => i.path), ['trip.name'])
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Helg i Stx Ives' } }), 'St. Ives'), [])
  assert.deepEqual(destinationLeakIssues(null, 'Praha'), [])
  assert.deepEqual(destinationLeakIssues(leakDraft({ trip: { name: 'Praha' } }), undefined), [])
  assert.deepEqual(destinationLeakIssues({ trip: 'x', program_items: [null, { title: 5 }], teams: {} }, 'Praha'), [])
})

test('destinationLeakIssues: «og», «&» og tankestrek med mellomrom skiller leddene', () => {
  const name = (n, dest) => destinationLeakIssues(leakDraft({ trip: { name: n } }), dest).map((i) => i.message.match(/«(.+?)»/)[1])
  assert.deepEqual(name('Helg i Praha', 'Praha og Wien'), ['Praha'])
  assert.deepEqual(name('Helg i Wien', 'Praha OG Wien'), ['Wien'])
  assert.deepEqual(name('Helg i Wien', 'Praha & Wien'), ['Wien'])
  assert.deepEqual(name('Helg i Bergen', 'Oslo - Bergen'), ['Bergen'])
  assert.deepEqual(name('Helg i Wien', 'Praha – Wien'), ['Wien'])
  assert.deepEqual(name('Helg i Wien', 'Praha — Wien'), ['Wien'])
  assert.deepEqual(name('Helg i Bergen', 'Oslo-Bergen'), []) // bindestrek uten mellomrom er en del av navnet
  assert.deepEqual(name('Helg i Oslo-Bergen', 'Oslo-Bergen'), ['Oslo-Bergen'])
  assert.deepEqual(name('Tur til Ogna', 'Ogna'), ['Ogna']) // «og» inni et ord skiller ikke
})

test('destinationLeakIssues: Unicode-normalisering og mellomrom inne i destinasjonen', () => {
  const name = (n, dest) => destinationLeakIssues(leakDraft({ trip: { name: n } }), dest).map((i) => i.path)
  assert.deepEqual(name('Helg i Bo\u0308', 'B\u00f6'), ['trip.name']) // NFD i teksten, NFC i destinasjonen
  assert.deepEqual(name('Helg i B\u00f6', 'Bo\u0308'), ['trip.name'])
  assert.deepEqual(name('Helg i New\u00a0York', 'New York'), ['trip.name'])
  assert.deepEqual(name('Helg i New York', 'New  York'), ['trip.name'])
  assert.deepEqual(name('Helg i NewYork', 'New York'), [])
  assert.match(destinationLeakIssues(leakDraft({ trip: { name: 'New York' } }), 'New  York')[0].message, /«New York»/)
})
