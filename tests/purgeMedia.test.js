// Logikken i Edge Function purge-media (src/lib/purgeMedia.js) med en falsk Supabase-klient.
// Dekker matriseradene «Delvis feil i live» og «Feil nøkkel» i spec-personvern-bilder-samtykke-og-sletting.md,
// som ellers bare dekkes av live-testen (den hoppes over til funksjonen er lagt ut).
import test from 'node:test'
import assert from 'node:assert/strict'
import { purgeExpired, sameToken } from '../src/lib/purgeMedia.js'

/**
 * Falsk klient med tabellene trips, photos og submissions og en bøtte. `failRemove(batch)` gir en feil for en bolk,
 * og `failWrite(table, action)` gir en feil for en sletting eller oppdatering.
 */
function fakeClient({ trips, photos, submissions, files, failRemove = () => false, failWrite = () => false }) {
  const db = { trips, photos, submissions }
  const calls = { remove: [] }
  const query = (table) => {
    const filters = []
    let action = 'select'
    let patch = null
    let range = null
    const run = () => {
      if (action !== 'select' && failWrite(table, action)) return { data: null, error: { message: 'Databasen svarte ikke' } }
      let rows = db[table].filter((row) => filters.every((f) => f(row)))
      if (action === 'delete') { db[table] = db[table].filter((row) => !rows.includes(row)); return { data: rows.map(({ id }) => ({ id })), error: null } }
      if (action === 'update') { rows.forEach((row) => Object.assign(row, patch)); return { data: rows.map(({ id }) => ({ id })), error: null } }
      rows = [...rows].sort((a, b) => a.id.localeCompare(b.id))
      if (range) rows = rows.slice(range[0], range[1] + 1)
      return { data: rows.map((row) => ({ ...row })), error: null }
    }
    const q = {
      select: () => q,
      delete: () => { action = 'delete'; return q },
      update: (value) => { action = 'update'; patch = value; return q },
      eq: (col, v) => { filters.push((r) => r[col] === v); return q },
      lte: (col, v) => { filters.push((r) => r[col] <= v); return q },
      in: (col, vs) => { filters.push((r) => vs.includes(r[col])); return q },
      not: (col) => { filters.push((r) => r[col] !== null && r[col] !== undefined); return q },
      order: () => q,
      range: (a, b) => { range = [a, b]; return q },
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    }
    return q
  }
  return {
    db, files, calls,
    from: query,
    storage: {
      from: () => ({
        remove: async (batch) => {
          calls.remove.push(batch)
          if (failRemove(batch)) return { data: null, error: { message: 'Storage svarte ikke' } }
          const removed = batch.filter((path) => files.has(path))
          removed.forEach((path) => files.delete(path))
          return { data: removed.map((name) => ({ name })), error: null }
        },
      }),
    },
  }
}

const setup = (extra = {}) => fakeClient({
  trips: [
    { id: 'old', status: 'published', end_date: '2027-07-01' },
    { id: 'new', status: 'published', end_date: '2027-08-20' },
    { id: 'draft', status: 'draft', end_date: '2027-07-01' },
  ],
  photos: [{ id: 'p1', trip_id: 'old', storage_path: 'old/u/1.jpg' }, { id: 'p2', trip_id: 'new', storage_path: 'new/u/2.jpg' }],
  submissions: [
    { id: 's1', trip_id: 'old', status: 'approved', storage_path: 'old/u/3.jpg' },
    { id: 's2', trip_id: 'old', status: 'rejected', storage_path: null },
    { id: 's3', trip_id: 'new', status: 'approved', storage_path: 'new/u/4.jpg' },
  ],
  files: new Set(['old/u/1.jpg', 'new/u/2.jpg', 'old/u/3.jpg', 'new/u/4.jpg']),
  ...extra,
})

test('sletter filer og rader på utløpte publiserte turer, og innsendingen står med status', async () => {
  const client = setup()
  const result = await purgeExpired(client, { today: '2027-08-31' }) // cutoff 2027-08-01
  assert.deepEqual(result, { today: '2027-08-31', cutoff: '2027-08-01', trips: 1, files_removed: 2, photos_deleted: 1, submissions_cleared: 1, failed: 0 })
  assert.deepEqual([...client.files].sort(), ['new/u/2.jpg', 'new/u/4.jpg'])
  assert.deepEqual(client.db.photos.map((p) => p.id), ['p2'])
  assert.deepEqual(client.db.submissions.map((s) => [s.id, s.status, s.storage_path]), [['s1', 'approved', null], ['s2', 'rejected', null], ['s3', 'approved', 'new/u/4.jpg']])
})

test('før datoen slettes ingenting, og utkast slettes aldri', async () => {
  const client = setup()
  const result = await purgeExpired(client, { today: '2027-07-30' }) // cutoff 2027-06-30
  assert.equal(result.trips, 0)
  assert.equal(client.calls.remove.length, 0)
  assert.equal(client.files.size, 4)
})

test('delvis feil: en bolk som feiler, lar radene stå, og neste kjøring fullfører', async () => {
  const many = Array.from({ length: 150 }, (_, i) => ({ id: `p${String(i).padStart(3, '0')}`, trip_id: 'old', storage_path: `old/u/${i}.jpg` }))
  let fail = true
  const client = setup({ photos: many, submissions: [], files: new Set(many.map((p) => p.storage_path)), failRemove: (batch) => fail && batch.includes('old/u/0.jpg') })
  const logged = []
  const first = await purgeExpired(client, { today: '2027-08-31', log: (...args) => logged.push(args.join(' ')) })
  assert.equal(first.failed, 100, 'den første bolken på 100 feilet')
  assert.equal(first.files_removed, 50)
  assert.equal(first.photos_deleted, 50)
  assert.equal(client.db.photos.length, 100, 'radene for filene som ikke ble slettet, står')
  assert.match(logged[0], /Sletting av filer feilet/)

  fail = false
  const second = await purgeExpired(client, { today: '2027-08-31' })
  assert.deepEqual([second.failed, second.files_removed, second.photos_deleted], [0, 100, 100])
  assert.equal(client.db.photos.length, 0)
  assert.equal(client.files.size, 0)
})

test('en rad som ble stående når filen alt var borte, ryddes (idempotent)', async () => {
  const client = setup({ files: new Set(['new/u/2.jpg', 'new/u/4.jpg']) }) // filene på den gamle turen er alt borte
  const result = await purgeExpired(client, { today: '2027-08-31' })
  assert.deepEqual([result.files_removed, result.photos_deleted, result.submissions_cleared, result.failed], [0, 1, 1, 0])
  const again = await purgeExpired(client, { today: '2027-08-31' })
  assert.deepEqual([again.files_removed, again.photos_deleted, again.submissions_cleared, again.failed], [0, 0, 0, 0])
})

test('ugyldig dato sletter ingenting', async () => {
  const client = setup()
  const result = await purgeExpired(client, { today: 'ugyldig' })
  assert.deepEqual([result.trips, result.cutoff], [0, null])
  assert.equal(client.calls.remove.length, 0)
})

test('feil i oppslaget kastes, så funksjonen svarer med feil', async () => {
  const client = setup()
  client.from = () => ({ select: () => ({ eq: () => ({ lte: async () => ({ data: null, error: new Error('nede') }) }) }) })
  await assert.rejects(purgeExpired(client, { today: '2027-08-31' }), /nede/)
})

test('feil nøkkel: bare nøyaktig lik, ikke-tom nøkkel godtas', async () => {
  assert.equal(await sameToken('hemmelig-123', 'hemmelig-123'), true)
  assert.equal(await sameToken('hemmelig-12', 'hemmelig-123'), false)
  assert.equal(await sameToken('hemmelig-123x', 'hemmelig-123'), false)
  assert.equal(await sameToken('', 'hemmelig-123'), false)
  assert.equal(await sameToken('', ''), false, 'en tom secret godtar aldri noe')
  assert.equal(await sameToken(undefined, 'hemmelig-123'), false)
})

test('sidevis henting: mer enn 1000 bilder på én utløpt tur slettes alle', async () => {
  const many = Array.from({ length: 1205 }, (_, i) => ({ id: `p${String(i).padStart(4, '0')}`, trip_id: 'old', storage_path: `old/u/${i}.jpg` }))
  const client = setup({ photos: many, submissions: [], files: new Set(many.map((p) => p.storage_path)) })
  const result = await purgeExpired(client, { today: '2027-08-31' })
  assert.deepEqual([result.files_removed, result.photos_deleted, result.failed], [1205, 1205, 0])
  assert.equal(client.db.photos.length, 0)
  assert.equal(client.files.size, 0)
})

test('turene hentes i bolker: 101 utløpte turer med ett bilde hver slettes alle', async () => {
  const trips = Array.from({ length: 101 }, (_, i) => ({ id: `t${String(i).padStart(3, '0')}`, status: 'published', end_date: '2027-07-01' }))
  const photos = trips.map((t) => ({ id: `p-${t.id}`, trip_id: t.id, storage_path: `${t.id}/u/1.jpg` }))
  const client = setup({ trips, photos, submissions: [], files: new Set(photos.map((p) => p.storage_path)) })
  const result = await purgeExpired(client, { today: '2027-08-31' })
  assert.deepEqual([result.trips, result.files_removed, result.photos_deleted, result.failed], [101, 101, 101, 0])
  assert.equal(client.db.photos.length, 0)
  assert.equal(client.files.size, 0)
})

test('feil ved sletting av bilderader: radene står, feilen telles, og neste kjøring sletter dem', async () => {
  let fail = true
  const client = setup({ failWrite: (table, action) => fail && table === 'photos' && action === 'delete' })
  const logged = []
  const first = await purgeExpired(client, { today: '2027-08-31', log: (...args) => logged.push(args.join(' ')) })
  assert.deepEqual([first.failed, first.photos_deleted, first.submissions_cleared], [1, 0, 1])
  assert.deepEqual(client.db.photos.map((p) => p.id), ['p1', 'p2'], 'bilderaden står')
  assert.match(logged[0], /Sletting av bilderader feilet/)

  fail = false
  const second = await purgeExpired(client, { today: '2027-08-31' })
  assert.deepEqual([second.failed, second.photos_deleted], [0, 1])
  assert.deepEqual(client.db.photos.map((p) => p.id), ['p2'])
})
