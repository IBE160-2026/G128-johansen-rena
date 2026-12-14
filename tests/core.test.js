import test from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_ORGANIZER_ID, currentTripDay, distanceMeters, sortEvents, standings, validateImage, countText, destinationTexts, shareDestinationNote, uploaderName } from '../src/lib/core.js'

test('viser første dag før avreise og siste dag etter hjemkomst', () => {
  assert.equal(currentTripDay('2026-04-24', '2026-04-27', new Date('2026-04-20T12:00:00Z')), '2026-04-24')
  assert.equal(currentTripDay('2026-04-24', '2026-04-27', new Date('2026-04-29T12:00:00Z')), '2026-04-27')
})

test('programmet sorteres kronologisk uten å mutere originalen', () => {
  const events = [{ event_date: '2026-04-25', start_time: '12:00' }, { event_date: '2026-04-24', start_time: '08:00' }]
  assert.equal(sortEvents(events)[0].event_date, '2026-04-24')
  assert.equal(events[0].event_date, '2026-04-25')
})

test('bare godkjente innsendinger teller', () => {
  const teams = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
  const checkpoints = [{ id: 'c', points: 20 }]
  const submissions = [{ team_id: 'a', checkpoint_id: 'c', status: 'pending' }, { team_id: 'b', checkpoint_id: 'c', status: 'approved' }]
  assert.equal(standings(teams, checkpoints, submissions)[0].id, 'b')
  assert.equal(standings(teams, checkpoints, submissions)[1].points, 0)
})

test('GPS-avstand er null på samme sted', () => {
  assert.equal(distanceMeters(47.5, 19.05, 47.5, 19.05), 0)
  assert.ok(distanceMeters(47.5, 19.05, 47.51, 19.05) > 1000)
})

test('bildeinnsending godtar vanlige fotoformater og avviser tekst og store filer', () => {
  assert.doesNotThrow(() => validateImage({ type: 'image/jpeg', size: 2_000_000 }))
  assert.doesNotThrow(() => validateImage({ type: 'image/webp', size: 3_000_000 }))
  assert.throws(() => validateImage({ type: 'image/heic', size: 3_000_000 }), /JPG-, PNG- eller WebP/)
  assert.throws(() => validateImage({ type: 'image/gif', size: 3_000 }), /JPG-, PNG- eller WebP/)
  assert.throws(() => validateImage({ type: 'text/plain', size: 1_000 }), /bilde/i)
  assert.doesNotThrow(() => validateImage({ type: 'image/png', size: 15 * 1024 * 1024 }))
  assert.throws(() => validateImage({ type: 'image/png', size: 15 * 1024 * 1024 + 1 }), /15 MB/)
  assert.throws(() => validateImage({ type: 'image/png', size: NaN }), /15 MB/)
})

test('countText velger entall bare for 1', () => {
  assert.equal(countText(1, 'bilde', 'bilder'), '1 bilde')
  assert.equal(countText(0, 'bilde', 'bilder'), '0 bilder')
  assert.equal(countText(2, 'godkjent', 'godkjente'), '2 godkjente')
})

test('destinationTexts sier at rebusen åpner når destinasjonen vises, og at knappen er en handling', () => {
  const hidden = destinationTexts(false)
  assert.equal(hidden.button, 'Vis destinasjon')
  assert.match(hidden.description, /Rebusen åpner når du viser destinasjonen/)
  assert.match(hidden.description, /kan ikke sende inn før det/)
  const shown = destinationTexts(true)
  assert.equal(shown.button, 'Skjul igjen')
  assert.match(shown.description, /rebusen er åpen/)
  assert.match(shown.description, /stenges rebusen/)
})

test('shareDestinationNote sier hvordan destinasjonen er nå, med samme ord som Admin', () => {
  assert.equal(shareDestinationNote(false), 'Destinasjonen og rebusen er skjult for deltakerne til du trykker «Vis destinasjon» i Admin.')
  assert.equal(shareDestinationNote(true), 'Deltakerne ser destinasjonen, og rebusen er åpen.')
  assert.match(shareDestinationNote(true), /rebusen er åpen/) // som destinationTexts(true)
  assert.match(shareDestinationNote(false), new RegExp(destinationTexts(false).button))
})

test('opplasteren i galleriet: medlemmets navn, demoarrangøren og en fjernet deltaker', () => {
  const members = [{ user_id: 'u1', display_name: 'Kevin' }]
  assert.equal(uploaderName(members, 'u1'), 'Kevin')
  assert.equal(uploaderName(members, DEMO_ORGANIZER_ID), 'Arrangør')
  assert.equal(uploaderName(members, 'fjernet'), 'Tidligere deltaker')
  assert.equal(uploaderName(undefined, 'fjernet'), 'Tidligere deltaker')
})
