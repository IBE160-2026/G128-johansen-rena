/**
 * Lagrer radene fra `draftRows` med en supabase-js-klient (Story 2.4, AD-17). Klienten sendes inn, så
 * live-testen kan bruke samme kode som appen (api.js). Ikke ren: skriver til databasen.
 *
 * Turen settes inn først (uten returning, lesepolicyen krever medlemskap, som triggeren gir). Deretter
 * programposter, poster og lag. Feiler en av dem, slettes turen igjen (trips_delete, bare utkast), og
 * resten forsvinner med on delete cascade.
 *
 * @returns {Promise<{ ok: true } | { ok: false, stage: string, error: { code?: string, message?: string } }>}
 */
export async function saveDraftRows(client, rows) {
  const tripInsert = await client.from('trips').insert(rows.trip)
  if (tripInsert.error) return { ok: false, stage: 'trips', error: tripInsert.error }
  for (const table of ['program_items', 'checkpoints', 'teams']) {
    if (!rows[table].length) continue
    const { error } = await client.from(table).insert(rows[table])
    if (error) {
      const removed = await client.from('trips').delete().eq('id', rows.trip.id)
      if (removed.error) console.warn('Kunne ikke rydde bort turen etter feil', removed.error)
      return { ok: false, stage: table, error }
    }
  }
  return { ok: true }
}
