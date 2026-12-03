import { osloDate, purgeCutoff } from './mediaRetention.js'

/**
 * Selve slettingen i Edge Function purge-media (personvern for bilder, arbeidsmøtet 2026-12-03). Ren modul:
 * Supabase-klienten sendes inn, så logikken kan testes med en falsk klient (tests/purgeMedia.test.js).
 * Kopieres til supabase/functions/_shared/ med `npm run sync:edge`.
 *
 * - Filene slettes med Storage-API-et (`remove`), aldri ved å skrive i storage.objects.
 * - En rad fjernes (`photos`) eller nullstilles (`submissions.storage_path`) bare når filen er slettet. Innsendingen
 *   beholdes med status, så poengene står (AD-5). Feiler noe, tar neste kjøring resten (idempotent).
 */
export const PURGE_BUCKET = 'trip-media'
const BATCH = 100
const PAGE = 1000

const chunks = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size))

/** Sammenligner nøklene i konstant tid: hasher begge og sammenligner hashene uten å stoppe tidlig. Tom nøkkel godtas aldri. */
export async function sameToken(given, expected, subtle = globalThis.crypto?.subtle) {
  if (typeof given !== 'string' || typeof expected !== 'string' || !expected) return false
  const encoder = new TextEncoder()
  const [a, b] = await Promise.all([given, expected].map(async (value) => new Uint8Array(await subtle.digest('SHA-256', encoder.encode(value)))))
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i]
  return diff === 0
}

/** Alle rader i `table` for turene som har en sti, side for side. */
async function rowsWithPath(client, table, tripIds) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client.from(table).select('id,storage_path').in('trip_id', tripIds)
      .not('storage_path', 'is', null).order('id').range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

/**
 * Sletter bildene på publiserte turer med `end_date` til og med `today` − 30 dager. Gir antallene.
 * `log` får feilmeldinger (console.error i funksjonen). Kaster ved feil i oppslagene, ikke ved feil i slettingen.
 */
export async function purgeExpired(client, { today = osloDate(), log = () => {} } = {}) {
  const cutoff = purgeCutoff(today)
  const result = { today, cutoff, trips: 0, files_removed: 0, photos_deleted: 0, submissions_cleared: 0, failed: 0 }
  if (!cutoff) return result

  const trips = await client.from('trips').select('id').eq('status', 'published').lte('end_date', cutoff)
  if (trips.error) throw trips.error
  const tripIds = trips.data.map((trip) => trip.id)
  result.trips = tripIds.length
  if (!tripIds.length) return result

  let photos = []
  let submissions = []
  for (const ids of chunks(tripIds, BATCH)) {
    photos = photos.concat(await rowsWithPath(client, 'photos', ids))
    submissions = submissions.concat(await rowsWithPath(client, 'submissions', ids))
  }

  // En bolk uten feil betyr at stiene er borte. `remove` gir ingen feil for en fil som allerede er slettet,
  // så en rad som ble stående etter en tidligere feil, ryddes ved neste kjøring.
  const paths = [...new Set([...photos, ...submissions].map((row) => row.storage_path))]
  const gone = new Set()
  for (const batch of chunks(paths, BATCH)) {
    const { data, error } = await client.storage.from(PURGE_BUCKET).remove(batch)
    if (error) { log('Sletting av filer feilet', error.message); result.failed += batch.length; continue }
    result.files_removed += data?.length ?? 0
    for (const path of batch) gone.add(path)
  }

  for (const ids of chunks(photos.filter((row) => gone.has(row.storage_path)).map((row) => row.id), BATCH)) {
    const { data, error } = await client.from('photos').delete().in('id', ids).select('id')
    if (error) { log('Sletting av bilderader feilet', error.message); result.failed += ids.length; continue }
    result.photos_deleted += data.length
  }
  for (const ids of chunks(submissions.filter((row) => gone.has(row.storage_path)).map((row) => row.id), BATCH)) {
    const { data, error } = await client.from('submissions').update({ storage_path: null }).in('id', ids).select('id')
    if (error) { log('Nullstilling av bildebevis feilet', error.message); result.failed += ids.length; continue }
    result.submissions_cleared += data.length
  }
  return result
}
