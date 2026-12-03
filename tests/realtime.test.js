import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Appen lytter på endringer i noen tabeller (TripContext.jsx), og Supabase sender dem bare for tabeller i
// publikasjonen supabase_realtime (202612030002_sanntid.sql). Listene må følge hverandre.
const context = readFileSync('src/context/TripContext.jsx', 'utf8')
const migration = readFileSync('supabase/migrations/202612030002_sanntid.sql', 'utf8')
const words = (text) => [...text.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])

test('publikasjonen for sanntid har alle tabellene appen lytter på', () => {
  const loop = context.match(/for \(const table of \[([^\]]+)\]\)/)
  assert.ok(loop, 'fant ikke tabellisten i TripContext.jsx')
  const listened = [...words(loop[1]), ...(/table: 'trips'/.test(context) ? ['trips'] : [])]
  const published = words(migration.match(/array\[([^\]]+)\]/)[1])
  assert.deepEqual([...new Set(listened)].sort(), [...published].sort())
})

test('private.trip_access er ikke med i sanntid', () => {
  assert.ok(!words(migration.match(/array\[([^\]]+)\]/)[1]).includes('trip_access'))
  assert.doesNotMatch(migration, /add table private\./)
})

test('isChangesReady godtar bare bekreftelsen på databaseendringer', async () => {
  const { isChangesReady } = await import('../src/lib/liveChannel.js')
  // Slik så meldingen ut fra tripbuilder-ai 3. desember 2026
  assert.equal(isChangesReady({ message: 'Subscribed to PostgreSQL', status: 'ok', extension: 'postgres_changes', channel: 'trip-1' }), true)
  assert.equal(isChangesReady({ status: 'error', extension: 'postgres_changes', message: 'Unable to subscribe' }), false)
  assert.equal(isChangesReady({ status: 'ok', extension: 'system' }), false)
  assert.equal(isChangesReady(undefined), false)
})

test('appen henter turen på nytt når sanntid er klar, også etter et brudd', () => {
  assert.match(context, /channel\.on\('system', \{\}, \(payload\) => \{ if \(isChangesReady\(payload\)\) refresh\(session\.user\.id\) \}\)/)
  assert.ok(context.indexOf("channel.on('system'") < context.indexOf('channel.subscribe()'), 'må registreres før subscribe')
})
