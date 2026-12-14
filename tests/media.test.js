import test from 'node:test'
import assert from 'node:assert/strict'
import { MEDIA_REFRESH_AFTER_MS, applySignedUrls, createMediaRefreshGate, freshUrl, mediaNeedsRefresh, pathsToSign } from '../src/lib/media.js'

const T = 'trip1'

test('samlet signering: unike stier fra turen', () => {
  const items = [{ storage_path: 'trip1/a/1.jpg' }, { storage_path: 'trip1/a/2.jpg' }, { storage_path: 'trip1/b/3.jpg' }, { storage_path: 'trip1/b/4.jpg' }, { storage_path: 'trip1/c/5.jpg' }]
  assert.equal(pathsToSign(items, T).length, 5)
})

test('duplikat sti kommer med én gang og begge får url', () => {
  const items = [{ storage_path: 'trip1/a.jpg' }, { storage_path: 'trip1/a.jpg' }]
  assert.deepEqual(pathsToSign(items, T), ['trip1/a.jpg'])
  const out = applySignedUrls(items, [{ path: 'trip1/a.jpg', signedUrl: 'u' }])
  assert.deepEqual(out.map((i) => i.url), ['u', 'u'])
})

test('sti fra annen tur signeres ikke og gir url null', () => {
  const items = [{ storage_path: 'trip2/a.jpg' }, { storage_path: 'trip10/a.jpg' }]
  assert.deepEqual(pathsToSign(items, T), [])
  const out = applySignedUrls(items, [])
  assert.deepEqual(out.map((i) => i.url), [null, null])
})

test('uten sti: beholder url og er ikke med', () => {
  const items = [{ url: 'data:image/png;base64,AA' }]
  assert.deepEqual(pathsToSign(items, T), [])
  assert.equal(applySignedUrls(items, [])[0].url, 'data:image/png;base64,AA')
})

test('rad med feil eller uten signedUrl gir url null for den, andre beholdes', () => {
  const items = [{ storage_path: 'trip1/a' }, { storage_path: 'trip1/b' }, { storage_path: 'trip1/c' }]
  const out = applySignedUrls(items, [{ path: 'trip1/a', signedUrl: 'A' }, { path: 'trip1/b', signedUrl: null, error: 'x' }, { path: 'trip1/c' }])
  assert.deepEqual(out.map((i) => i.url), ['A', null, null])
})

test('ugyldig input krasjer ikke', () => {
  assert.deepEqual(pathsToSign(null, T), [])
  assert.deepEqual(pathsToSign('x', T), [])
  assert.deepEqual(pathsToSign([null, 3], T), [])
  assert.deepEqual(applySignedUrls(null, null), [])
  assert.deepEqual(applySignedUrls([null], [null]), [])
  assert.deepEqual(pathsToSign([{ storage_path: 'trip1/a' }], null), [])
})

test('sti med .. signeres ikke', () => {
  assert.deepEqual(pathsToSign([{ storage_path: 'trip1/../trip2/a.jpg' }], T), [])
})

test('mediaNeedsRefresh: ny henting bare når signeringen er minst 50 minutter gammel', () => {
  const now = 10_000_000
  assert.equal(MEDIA_REFRESH_AFTER_MS, 50 * 60 * 1000)
  assert.equal(mediaNeedsRefresh(now - MEDIA_REFRESH_AFTER_MS + 1, now), false) // under grensen
  assert.equal(mediaNeedsRefresh(now - MEDIA_REFRESH_AFTER_MS, now), true) // på grensen
  assert.equal(mediaNeedsRefresh(now - MEDIA_REFRESH_AFTER_MS - 60_000, now), true) // over grensen
  assert.equal(mediaNeedsRefresh(now, now), false) // nettopp hentet
})

test('mediaNeedsRefresh: uten tidspunkt hentes ingenting', () => {
  for (const signedAt of [null, undefined, '123', Number.NaN]) assert.equal(mediaNeedsRefresh(signedAt, 10_000_000), false)
})

test('createMediaRefreshGate: utløpte adresser gir én ny henting, også når mange bilder feiler samtidig', () => {
  const gate = createMediaRefreshGate()
  const signedAt = 1_000_000
  gate.signed(signedAt)
  const later = signedAt + MEDIA_REFRESH_AFTER_MS + 1000
  const claims = [gate.claim(later), gate.claim(later), gate.claim(later + 5)]
  assert.deepEqual(claims, [true, false, false])
})

test('createMediaRefreshGate: et bilde som feiler rett etter en henting, gir ingen ny henting (slettet bilde)', () => {
  const gate = createMediaRefreshGate()
  gate.signed(1_000_000)
  assert.equal(gate.claim(1_000_000 + 60_000), false)
  assert.equal(gate.claim(1_000_000 + 60_000), false)
})

test('createMediaRefreshGate: uten henting sier den nei, og etter en ny henting teller tiden fra den', () => {
  const gate = createMediaRefreshGate()
  assert.equal(gate.claim(10_000_000), false)
  gate.signed(0)
  assert.equal(gate.claim(MEDIA_REFRESH_AFTER_MS), true)
  gate.signed(MEDIA_REFRESH_AFTER_MS + 100)
  assert.equal(gate.claim(MEDIA_REFRESH_AFTER_MS + 200), false)
})

test('createMediaRefreshGate: en henting som feiler, kan prøves igjen ved neste bilde som feiler', () => {
  const gate = createMediaRefreshGate()
  gate.signed(0)
  const later = MEDIA_REFRESH_AFTER_MS + 1000
  assert.equal(gate.claim(later), true)
  assert.equal(gate.claim(later + 1), false) // hentingen pågår
  gate.settle() // feilet: signed ble ikke kalt
  assert.equal(gate.claim(later + 2), true)
  gate.signed(later + 3) // lyktes
  assert.equal(gate.claim(later + 4), false)
})

test('freshUrl: et åpent bildevindu får den nye adressen etter ny henting, ellers den gamle', () => {
  const items = [{ id: 'a', url: 'https://ny/a' }, { id: 'b', url: null }]
  assert.equal(freshUrl(items, 'a', 'https://gammel/a'), 'https://ny/a')
  assert.equal(freshUrl(items, 'b', 'https://gammel/b'), 'https://gammel/b') // mangler adresse nå
  assert.equal(freshUrl(items, 'borte', 'https://gammel/c'), 'https://gammel/c') // finnes ikke lenger
  assert.equal(freshUrl(null, 'a', 'https://gammel/a'), 'https://gammel/a')
  assert.equal(freshUrl(items, 'borte', undefined), null)
})
