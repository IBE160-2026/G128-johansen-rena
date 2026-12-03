import test from 'node:test'
import assert from 'node:assert/strict'
import { CONSENT_LABEL, CONSENT_TEXT, RETENTION_DAYS, isPurgeDue, osloDate, purgeCutoff, purgeDate, purgeExpiredMedia } from '../src/lib/mediaRetention.js'
import { initialDemoData } from '../src/data/demo.js'

// Personvern for bilder: matrisen i spec-personvern-bilder-samtykke-og-sletting.md.

test('slettedatoen er end_date + 30 dager', () => {
  assert.equal(RETENTION_DAYS, 30)
  assert.equal(purgeDate('2027-08-02'), '2027-09-01')
})

test('månedsskifte og skuddår: 2028-01-31 gir 2028-03-01', () => {
  assert.equal(purgeDate('2028-01-31'), '2028-03-01')
  assert.equal(purgeDate('2027-01-31'), '2027-03-02') // ikke skuddår
  assert.equal(purgeDate('2027-12-15'), '2028-01-14') // årsskifte
})

test('før datoen slettes ingenting, på og etter datoen slettes bildene', () => {
  assert.equal(isPurgeDue('2027-08-02', '2027-08-31'), false)
  assert.equal(isPurgeDue('2027-08-02', '2027-09-01'), true)
  assert.equal(isPurgeDue('2027-08-02', '2028-01-01'), true)
})

test('ugyldig eller manglende dato sletter aldri', () => {
  for (const endDate of [undefined, null, '', '2027-02-30', '2027-13-01', '02.08.2027', 'i går', 20270802]) {
    assert.equal(purgeDate(endDate), null, String(endDate))
    assert.equal(isPurgeDue(endDate, '2099-01-01'), false, String(endDate))
  }
  assert.equal(isPurgeDue('2027-08-02', 'ugyldig'), false)
  assert.equal(purgeCutoff('ugyldig'), null)
})

test('purgeCutoff: turer med end_date til og med denne datoen er utløpt', () => {
  assert.equal(purgeCutoff('2027-09-01'), '2027-08-02')
  assert.equal(isPurgeDue(purgeCutoff('2027-09-01'), '2027-09-01'), true)
})

test('osloDate regner datoen i Oslo, ikke i UTC', () => {
  assert.equal(osloDate(new Date('2027-01-31T23:30:00Z')), '2027-02-01') // vintertid, UTC+1
  assert.equal(osloDate(new Date('2027-06-30T22:30:00Z')), '2027-07-01') // sommertid, UTC+2
  assert.equal(osloDate(new Date('2027-06-30T21:30:00Z')), '2027-06-30')
  assert.match(osloDate(), /^\d{4}-\d{2}-\d{2}$/)
})

test('samtykketeksten er den besluttede', () => {
  assert.equal(CONSENT_TEXT, 'Bilder du laster opp, kan ses av alle på turen. De slettes automatisk 30 dager etter turen, og du kan slette dine egne bilder når som helst under Bilder.')
  assert.equal(CONSENT_LABEL, 'Jeg har lest dette og samtykker')
})

const tripWith = (endDate) => ({
  trip: { id: 't', slug: 'x', end_date: endDate },
  photos: [{ id: 'p1', url: 'data:image/jpeg;base64,AAA' }, { id: 'p2', url: 'data:image/jpeg;base64,BBB' }],
  submissions: [
    { id: 's1', status: 'approved', note: 'Vi klarte det', url: 'data:image/jpeg;base64,CCC', team_id: 'a', checkpoint_id: 'c1' },
    { id: 's2', status: 'pending', note: 'Snart', url: null, team_id: 'b', checkpoint_id: 'c1' },
    { id: 's3', status: 'rejected', note: 'Feil', storage_path: 't/u/x.jpg', url: 'https://signert', team_id: 'b', checkpoint_id: 'c2' },
  ],
})

test('demo: før datoen gis samme objekt', () => {
  const data = tripWith('2027-08-02')
  assert.equal(purgeExpiredMedia(data, '2027-08-31'), data)
})

test('demo: på datoen fjernes bildene, og innsendingene står med status', () => {
  const data = tripWith('2027-08-02')
  const purged = purgeExpiredMedia(data, '2027-09-01')
  assert.notEqual(purged, data)
  assert.deepEqual(purged.photos, [])
  assert.equal(purged.submissions.length, 3)
  assert.deepEqual(purged.submissions.map((s) => [s.id, s.status, s.note, s.url ?? null, s.storage_path ?? null]), [
    ['s1', 'approved', 'Vi klarte det', null, null],
    ['s2', 'pending', 'Snart', null, null],
    ['s3', 'rejected', 'Feil', null, null],
  ])
  assert.equal(data.photos.length, 2, 'originalen endres ikke')
  assert.equal(purgeExpiredMedia(purged, '2027-09-02'), purged, 'andre gang er det ingenting å fjerne')
})

test('demo: ugyldig dato eller manglende tur fjerner ingenting', () => {
  const data = tripWith('ikke en dato')
  assert.equal(purgeExpiredMedia(data, '2099-01-01'), data)
  assert.equal(purgeExpiredMedia(null, '2099-01-01'), null)
})

test('demo: prøveturen (starter i går) mister aldri bildene', () => {
  const seed = initialDemoData()
  const data = { ...seed, photos: [{ id: 'p', url: 'data:image/jpeg;base64,AAA' }] }
  assert.equal(purgeExpiredMedia(data), data)
})
