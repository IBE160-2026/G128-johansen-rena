import test from 'node:test'
import assert from 'node:assert/strict'
import { generateLiveWith, loadDraftTripWith, regenerateLiveWith, loadShareWith, publishTripWith, removeTripMemberWith, saveDraftChangesWith, saveDraftTripWith, sendMagicLinkWith } from '../src/lib/liveApi.js'
import { REMOVE_TEXTS } from '../src/lib/teams.js'
import { draftErrors } from '../src/lib/draftEdit.js'
import { authErrorMessage } from '../src/lib/auth.js'
import { buildMockDraft } from '../src/lib/mockAgent.js'
import { seedDraft } from '../src/data/demo.js'

const req = { destination: 'Budapest', start_date: '2026-06-01', end_date: '2026-06-02', participant_count: 8, team_count: 2, post_count: 3, description: 'To dager i Budapest med rebus, middag og felles program for hele gjengen.' }
const draft = () => buildMockDraft(req, seedDraft)
const quiet = (t) => { t.mock.method(console, 'warn', () => {}) }

/** Falsk supabase-klient for functions.invoke. */
const invokeClient = (invoke) => ({ functions: { invoke } })

test('feilstatus fra Edge Function: koden i svaret brukes', async (t) => {
  quiet(t)
  const error = { name: 'FunctionsHttpError', context: { json: async () => ({ ok: false, error: { code: 'UNAUTHORIZED' } }) } }
  const result = await generateLiveWith(invokeClient(async () => ({ data: null, error })), req)
  assert.deepEqual(result, { ok: false, error: { code: 'UNAUTHORIZED' } })
})

test('VALIDATION_FAILED fra Edge Function beholder issues', async () => {
  const body = { ok: false, error: { code: 'VALIDATION_FAILED', issues: [{ path: 'teams', message: 'x' }] } }
  const error = { name: 'FunctionsHttpError', context: { json: async () => body } }
  const result = await generateLiveWith(invokeClient(async () => ({ data: null, error })), req)
  assert.deepEqual(result, body)
})

test('invoke som kaster gir NETWORK_ERROR', async (t) => {
  quiet(t)
  const result = await generateLiveWith(invokeClient(async () => { throw new TypeError('Failed to fetch') }), req)
  assert.deepEqual(result, { ok: false, error: { code: 'NETWORK_ERROR' } })
})

test('avbrutt signal gir AbortError, også når kallet avbrytes underveis', async () => {
  const aborted = AbortSignal.abort()
  let called = false
  await assert.rejects(generateLiveWith(invokeClient(async () => { called = true }), req, { signal: aborted }), { name: 'AbortError' })
  assert.equal(called, false)
  const controller = new AbortController()
  const client = invokeClient(async () => { controller.abort(); throw new DOMException('avbrutt', 'AbortError') })
  await assert.rejects(generateLiveWith(client, req, { signal: controller.signal }), { name: 'AbortError' })
})

test('vellykket kall gir utkastet og stegene plan og check', async () => {
  const steps = []
  const sent = []
  const d = draft()
  const client = invokeClient(async (name, options) => { sent.push([name, options.body]); return { data: { ok: true, draft: d }, error: null } })
  const result = await generateLiveWith(client, req, { onStep: (s) => steps.push(s), contentStepMs: 10_000 })
  assert.deepEqual(result, { ok: true, draft: d })
  assert.deepEqual(steps, ['plan', 'check'])
  assert.deepEqual(sent, [['generate-trip', req]])
})

/** Falsk klient for lagring: `failures[table]` er en liste med feil som gis ved påfølgende innsettinger. */
function saveClient(failures = {}) {
  const inserts = []
  const deletes = []
  return {
    inserts,
    deletes,
    from(table) {
      return {
        insert: async (rows) => {
          inserts.push({ table, rows })
          const error = failures[table]?.shift() ?? null
          return { error }
        },
        delete: () => ({ eq: async (_col, id) => { deletes.push({ table, id }); return { error: null } } }),
      }
    },
  }
}

test('opptatt slug (23505 på trips) gir nytt forsøk med annen slug', async (t) => {
  quiet(t)
  const client = saveClient({ trips: [{ code: '23505', message: 'duplicate key' }] })
  const result = await saveDraftTripWith(client, draft(), req)
  assert.equal(result.ok, true)
  const trips = client.inserts.filter((i) => i.table === 'trips')
  assert.equal(trips.length, 2)
  assert.notEqual(trips[0].rows.slug, trips[1].rows.slug)
  assert.equal(result.data.slug, trips[1].rows.slug)
  assert.equal(result.data.id, trips[1].rows.id)
  assert.deepEqual(client.inserts.map((i) => i.table), ['trips', 'trips', 'program_items', 'checkpoints', 'teams'])
})

test('annen feil på trips gir SAVE_FAILED uten nytt forsøk', async (t) => {
  quiet(t)
  const client = saveClient({ trips: [{ code: '42501', message: 'rls' }] })
  assert.deepEqual(await saveDraftTripWith(client, draft(), req), { ok: false, error: { code: 'SAVE_FAILED' } })
  assert.equal(client.inserts.length, 1)
})

test('feil på checkpoints gir SAVE_FAILED, sletter turen og prøver ikke igjen', async (t) => {
  quiet(t)
  const client = saveClient({ checkpoints: [{ code: '23514', message: 'check' }] })
  assert.deepEqual(await saveDraftTripWith(client, draft(), req), { ok: false, error: { code: 'SAVE_FAILED' } })
  assert.deepEqual(client.inserts.map((i) => i.table), ['trips', 'program_items', 'checkpoints'])
  assert.equal(client.deletes.length, 1)
  assert.equal(client.deletes[0].id, client.inserts[0].rows.id)
})

test('ugyldig utkast gir VALIDATION_FAILED uten innsetting', async () => {
  const client = saveClient()
  const bad = draft()
  bad.teams = []
  const result = await saveDraftTripWith(client, bad, req)
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'VALIDATION_FAILED')
  assert.ok(result.error.issues.length > 0)
  assert.equal(client.inserts.length, 0)
})

/** Falsk klient for henting: `tables[table]` er radene, filtrert på eq(). `fail[table]` gir en feil. */
function loadClient({ tables, fail = {}, userId = 'u1', destination = 'Budapest', sessionError = null }) {
  const calls = []
  const query = (table) => {
    const filters = []
    const q = {
      select: () => q,
      eq: (col, val) => { filters.push([col, val]); return q },
      order: () => q,
      maybeSingle: async () => { const r = await q; return { data: r.data?.[0] ?? null, error: r.error } },
      then: (resolve) => {
        calls.push({ table, filters: [...filters] })
        if (fail[table]) return resolve({ data: null, error: fail[table] })
        resolve({ data: (tables[table] ?? []).filter((row) => filters.every(([c, v]) => row[c] === v)), error: null })
      },
    }
    return q
  }
  return {
    calls,
    auth: { getSession: async () => ({ data: { session: userId ? { user: { id: userId } } : null }, error: sessionError }) },
    from: query,
    rpc: async () => ({ data: destination, error: null }),
  }
}

const tripRow = { id: 'trip-1', slug: 'tur-abc', name: 'Budapest', description: '', start_date: '2027-06-01', end_date: '2027-06-01', announcement: '', destination_revealed: false, created_at: 'x', status: 'draft', area: { center: { lat: 47.5, lng: 19.04 }, radius_m: 3000 }, theme: null }
const tables = () => ({
  trips: [tripRow, { ...tripRow, id: 'trip-2', slug: 'publisert', status: 'published' }],
  trip_members: [{ id: 'm1', trip_id: 'trip-1', user_id: 'u1', role: 'organizer' }, { id: 'm2', trip_id: 'trip-2', user_id: 'u1', role: 'organizer' }, { id: 'm3', trip_id: 'trip-1', user_id: 'u3', role: 'participant' }],
  program_items: [{ id: 'p1', trip_id: 'trip-1', event_date: '2027-06-01', start_time: '10:00:00', title: 'Frokost', description: '' }],
  checkpoints: [{ id: 'c1', trip_id: 'trip-1', title: 'Broen', description: 'Ta bilde', points: 100, latitude: 47.5, longitude: 19.04, radius_m: 50, requires_location: true, status: 'active', position: 1 }],
  teams: [{ id: 't1', trip_id: 'trip-1', name: 'Rød', emoji: '🔴', color: 'team-1' }],
})

test('loadDraftTripWith bygger en TripDraft fra radene', async () => {
  const client = loadClient({ tables: tables() })
  const result = await loadDraftTripWith(client, 'tur-abc')
  assert.equal(result.ok, true)
  const d = result.data
  assert.equal(d.trip.id, 'trip-1')
  assert.equal(d.trip.destination, 'Budapest')
  assert.equal('theme' in d.trip, false) // null betyr ikke valgt
  assert.equal(d.program_items[0].start_time, '10:00')
  assert.equal(d.program_items[0].trip_id, undefined)
  assert.deepEqual(d.teams, [{ id: 't1', name: 'Rød', emoji: '🔴', color: 'team-1' }])
  assert.equal(draftErrors(d).count, 0)
  assert.deepEqual(client.calls[0].filters, [['slug', 'tur-abc'], ['status', 'draft']])
})

test('loadDraftTripWith: publisert tur, fremmed tur og manglende økt gir NOT_FOUND', async () => {
  assert.deepEqual(await loadDraftTripWith(loadClient({ tables: tables() }), 'publisert'), { ok: false, error: { code: 'NOT_FOUND' } })
  assert.deepEqual(await loadDraftTripWith(loadClient({ tables: { ...tables(), trips: [] } }), 'tur-abc'), { ok: false, error: { code: 'NOT_FOUND' } })
  assert.deepEqual(await loadDraftTripWith(loadClient({ tables: tables(), userId: 'u2' }), 'tur-abc'), { ok: false, error: { code: 'NOT_FOUND' } })
  assert.deepEqual(await loadDraftTripWith(loadClient({ tables: tables(), userId: null }), 'tur-abc'), { ok: false, error: { code: 'NOT_FOUND' } })
  // deltaker (medlem, men ikke arrangør) får ikke redigere
  assert.deepEqual(await loadDraftTripWith(loadClient({ tables: tables(), userId: 'u3' }), 'tur-abc'), { ok: false, error: { code: 'NOT_FOUND' } })
})

test('loadDraftTripWith: feil fra databasen gir LOAD_FAILED', async (t) => {
  quiet(t)
  const session = await loadDraftTripWith(loadClient({ tables: tables(), sessionError: { message: 'nett' } }), 'tur-abc')
  assert.deepEqual(session, { ok: false, error: { code: 'LOAD_FAILED' } })
  const result = await loadDraftTripWith(loadClient({ tables: tables(), fail: { checkpoints: { message: 'nett' } } }), 'tur-abc')
  assert.deepEqual(result, { ok: false, error: { code: 'LOAD_FAILED' } })
})

/** Falsk klient for oppdatering: `rows(table, id)` gir antall rader som treffes, eller en feil. */
function updateClient(outcome = () => 1) {
  const updates = []
  return {
    updates,
    from: (table) => ({
      update: (patch) => ({
        eq: (_col, id) => ({
          select: async () => {
            updates.push({ table, id, patch })
            const r = outcome(table, id)
            return typeof r === 'number' ? { data: Array.from({ length: r }, () => ({ id })), error: null } : { data: null, error: r }
          },
        }),
      }),
    }),
  }
}

test('saveDraftChangesWith sender én oppdatering per rad', async () => {
  const client = updateClient()
  const patches = [{ table: 'checkpoints', id: 'c1', patch: { title: 'Ny' } }, { table: 'trips', id: 'trip-1', patch: { name: 'Ny tur' } }]
  assert.deepEqual(await saveDraftChangesWith(client, patches), { ok: true, saved: patches })
  assert.deepEqual(client.updates, patches)
})

test('saveDraftChangesWith: avvist av databasen gir SAVE_FAILED, ingen rad (RLS) gir NOT_FOUND', async (t) => {
  quiet(t)
  const patches = [{ table: 'checkpoints', id: 'c1', patch: { points: 9999 } }, { table: 'teams', id: 't1', patch: { name: 'X' } }]
  const failed = await saveDraftChangesWith(updateClient((table) => (table === 'checkpoints' ? { code: '23514' } : 1)), patches)
  assert.deepEqual(failed, { ok: false, saved: [patches[1]], error: { code: 'SAVE_FAILED' } })
  const hidden = await saveDraftChangesWith(updateClient(() => 0), patches.slice(1))
  assert.deepEqual(hidden, { ok: false, saved: [], error: { code: 'NOT_FOUND' } })
  const thrown = await saveDraftChangesWith({ from: () => { throw new TypeError('Failed to fetch') } }, patches.slice(1))
  assert.deepEqual(thrown, { ok: false, saved: [], error: { code: 'SAVE_FAILED' } })
})

test('loadDraftTripWith beholder et valgt tema', async () => {
  const t = tables()
  t.trips[0] = { ...tripRow, theme: { accent: 'fjord', icon: 'fjell' } }
  const result = await loadDraftTripWith(loadClient({ tables: t }), 'tur-abc')
  assert.deepEqual(result.data.trip.theme, { accent: 'fjord', icon: 'fjell' })
})

test('saveDraftChangesWith: NOT_FOUND går foran SAVE_FAILED uansett rekkefølge', async (t) => {
  quiet(t)
  const patches = [{ table: 'checkpoints', id: 'c1', patch: { title: 'A' } }, { table: 'teams', id: 't1', patch: { name: 'B' } }, { table: 'trips', id: 'trip-1', patch: { name: 'C' } }]
  const outcome = (table) => (table === 'checkpoints' ? { code: '23514' } : table === 'teams' ? 0 : 1)
  assert.deepEqual(await saveDraftChangesWith(updateClient(outcome), patches), { ok: false, saved: [patches[2]], error: { code: 'NOT_FOUND' } })
})

/** Falsk klient for insert (upsert), delete og update: `outcome(op, table, id)` gir antall rader eller en feil. */
function rowClient(outcome = () => 1) {
  const calls = []
  const answer = (op, table, id) => {
    const r = outcome(op, table, id)
    return typeof r === 'number' ? { data: Array.from({ length: r }, () => ({ id })), error: null } : { data: null, error: r }
  }
  return {
    calls,
    from: (table) => ({
      update: (patch) => ({ eq: (_col, id) => ({ select: async () => { calls.push(['update', table, id, patch]); return answer('update', table, id) } }) }),
      delete: () => ({ eq: (_col, id) => ({ select: async () => { calls.push(['delete', table, id]); return answer('delete', table, id) } }) }),
      upsert: (row, options) => ({ select: async () => { calls.push(['upsert', table, row.id, row, options]); return answer('insert', table, row.id) } }),
    }),
  }
}

test('saveDraftChangesWith: delete først, så insert (upsert på id), så oppdateringer', async () => {
  const client = rowClient()
  const patches = [
    { table: 'checkpoints', id: 'c2', patch: { position: 1 } },
    { op: 'insert', table: 'checkpoints', id: 'c3', row: { trip_id: 'trip-1', title: 'Ny' } },
    { op: 'delete', table: 'checkpoints', id: 'c1' },
  ]
  const result = await saveDraftChangesWith(client, patches)
  assert.deepEqual(result, { ok: true, saved: [patches[2], patches[1], patches[0]] })
  assert.deepEqual(client.calls, [
    ['delete', 'checkpoints', 'c1'],
    ['upsert', 'checkpoints', 'c3', { trip_id: 'trip-1', title: 'Ny', id: 'c3' }, { onConflict: 'id' }],
    ['update', 'checkpoints', 'c2', { position: 1 }],
  ])
})

test('saveDraftChangesWith: delete som treffer null rader, er lagret. Insert uten rad gir NOT_FOUND', async (t) => {
  quiet(t)
  const del = { op: 'delete', table: 'program_items', id: 'p1' }
  assert.deepEqual(await saveDraftChangesWith(rowClient(() => 0), [del]), { ok: true, saved: [del] })
  const ins = { op: 'insert', table: 'program_items', id: 'p3', row: { trip_id: 'trip-1', title: 'A' } }
  assert.deepEqual(await saveDraftChangesWith(rowClient(() => 0), [ins]), { ok: false, saved: [], error: { code: 'NOT_FOUND' } })
  const denied = await saveDraftChangesWith(rowClient(() => ({ code: '23514' })), [ins, del])
  assert.deepEqual(denied, { ok: false, saved: [], error: { code: 'SAVE_FAILED' } })
})

test('saveDraftChangesWith: insert avvist av RLS (42501) eller fremmednøkkelen (23503) gir NOT_FOUND, update med feil gir SAVE_FAILED', async (t) => {
  quiet(t)
  const ins = { op: 'insert', table: 'checkpoints', id: 'c3', row: { trip_id: 'trip-1', title: 'A' } }
  for (const code of ['42501', '23503']) {
    assert.deepEqual(await saveDraftChangesWith(rowClient(() => ({ code })), [ins]), { ok: false, saved: [], error: { code: 'NOT_FOUND' } })
  }
  assert.deepEqual(await saveDraftChangesWith(rowClient(() => ({ code: '23514' })), [ins]), { ok: false, saved: [], error: { code: 'SAVE_FAILED' } })
  const upd = { table: 'checkpoints', id: 'c1', patch: { title: 'B' } }
  assert.deepEqual(await saveDraftChangesWith(rowClient(() => ({ code: '42501' })), [upd]), { ok: false, saved: [], error: { code: 'SAVE_FAILED' } })
})

test('saveDraftChangesWith: «Prøv igjen» etter tapt svar sender det samme, og det går bra', async (t) => {
  quiet(t)
  const patches = [{ op: 'insert', table: 'checkpoints', id: 'c3', row: { trip_id: 'trip-1', title: 'Ny' } }, { op: 'delete', table: 'checkpoints', id: 'c1' }]
  const lost = await saveDraftChangesWith({ from: () => { throw new TypeError('Failed to fetch') } }, patches)
  assert.deepEqual(lost, { ok: false, saved: [], error: { code: 'SAVE_FAILED' } })
  // raden ble likevel satt inn og den andre slettet: upsert gir raden, delete gir null rader
  const client = rowClient((op) => (op === 'delete' ? 0 : 1))
  assert.deepEqual(await saveDraftChangesWith(client, patches), { ok: true, saved: [patches[1], patches[0]] })
  assert.deepEqual(client.calls.map((c) => c[0]), ['delete', 'upsert'])
})

/** Falsk klient for RPC: `answer(name, args)` gir `{ data, error }` eller kaster. */
const rpcClient = (answer) => {
  const calls = []
  return { calls, rpc: async (name, args) => { calls.push([name, args]); return answer(name, args) } }
}

test('publishTripWith kaller publish_trip og gir koden', async () => {
  const client = rpcClient(() => ({ data: 'ABC234', error: null }))
  assert.deepEqual(await publishTripWith(client, 't1'), { ok: true, data: { code: 'ABC234' } })
  assert.deepEqual(client.calls, [['publish_trip', { p_trip: 't1' }]])
})

test('publishTripWith: NOT_FOUND og ALREADY_PUBLISHED fra databasen beholdes', async () => {
  for (const code of ['NOT_FOUND', 'ALREADY_PUBLISHED']) {
    const client = rpcClient(() => ({ data: null, error: { code: 'P0001', message: code } }))
    assert.deepEqual(await publishTripWith(client, 't1'), { ok: false, error: { code } })
  }
})

test('publishTripWith: nettfeil, ukjent feil og svar uten kode gir PUBLISH_FAILED', async (t) => {
  quiet(t)
  const failed = { ok: false, error: { code: 'PUBLISH_FAILED' } }
  assert.deepEqual(await publishTripWith(rpcClient(() => { throw new TypeError('Failed to fetch') }), 't1'), failed)
  assert.deepEqual(await publishTripWith(rpcClient(() => ({ data: null, error: { message: 'Noe annet' } })), 't1'), failed)
  assert.deepEqual(await publishTripWith(rpcClient(() => ({ data: null, error: null })), 't1'), failed)
})

const shareTables = () => ({
  trips: [{ id: 't1', slug: 'tur-abc', name: 'Tur', status: 'published', destination_revealed: false }, { id: 't2', slug: 'utkast', name: 'Utkast', status: 'draft' }],
  trip_members: [{ id: 'm1', trip_id: 't1', user_id: 'u1', role: 'organizer' }, { id: 'm2', trip_id: 't1', user_id: 'u3', role: 'participant' }, { id: 'm3', trip_id: 't2', user_id: 'u1', role: 'organizer' }],
})
const shareClient = (options, rpc = async () => ({ data: 'ABC234', error: null })) => {
  const client = loadClient({ tables: shareTables(), ...options })
  const rpcCalls = []
  client.rpc = async (name, args) => { rpcCalls.push([name, args]); return rpc(name, args) }
  client.rpcCalls = rpcCalls
  return client
}

test('loadShareWith gir turen og koden til arrangøren', async () => {
  const client = shareClient({})
  assert.deepEqual(await loadShareWith(client, 'tur-abc'), { ok: true, data: { trip: { id: 't1', slug: 'tur-abc', name: 'Tur', destination_revealed: false }, code: 'ABC234' } })
  assert.deepEqual(client.rpcCalls, [['get_join_code', { p_trip: 't1' }]])
})

test('loadShareWith: destination_revealed følger med, så delingssiden viser riktig tilstand', async () => {
  const tables = shareTables()
  tables.trips[0].destination_revealed = true
  const result = await loadShareWith(shareClient({ tables }), 'tur-abc')
  assert.equal(result.ok, true)
  assert.equal(result.data.trip.destination_revealed, true)
  for (const value of [null, undefined, 'true']) {
    const other = shareTables()
    other.trips[0].destination_revealed = value
    assert.equal((await loadShareWith(shareClient({ tables: other }), 'tur-abc')).data.trip.destination_revealed, false, `${value} gir skjult`)
  }
})

test('loadShareWith: utkast, ukjent tur, deltaker, utlogget, anonym og manglende kode gir NOT_FOUND', async () => {
  const notFound = { ok: false, error: { code: 'NOT_FOUND' } }
  assert.deepEqual(await loadShareWith(shareClient({}), 'utkast'), notFound)
  assert.deepEqual(await loadShareWith(shareClient({}), 'finnes-ikke'), notFound)
  assert.deepEqual(await loadShareWith(shareClient({ userId: 'u3' }), 'tur-abc'), notFound)
  assert.deepEqual(await loadShareWith(shareClient({ userId: null }), 'tur-abc'), notFound)
  const anonymous = shareClient({})
  anonymous.auth.getSession = async () => ({ data: { session: { user: { id: 'u1', is_anonymous: true } } }, error: null })
  assert.deepEqual(await loadShareWith(anonymous, 'tur-abc'), notFound)
  assert.deepEqual(await loadShareWith(shareClient({}, async () => ({ data: null, error: null })), 'tur-abc'), notFound)
  assert.deepEqual(await loadShareWith(shareClient({}, async () => ({ data: null, error: { message: 'NOT_FOUND' } })), 'tur-abc'), notFound)
})

test('loadShareWith: feil fra databasen gir LOAD_FAILED', async (t) => {
  quiet(t)
  const failed = { ok: false, error: { code: 'LOAD_FAILED' } }
  assert.deepEqual(await loadShareWith(shareClient({ fail: { trips: { message: 'nett' } } }), 'tur-abc'), failed)
  assert.deepEqual(await loadShareWith(shareClient({}, async () => { throw new TypeError('Failed to fetch') }), 'tur-abc'), failed)
  assert.deepEqual(await loadShareWith(shareClient({}, async () => ({ data: null, error: { message: 'annet' } })), 'tur-abc'), failed)
})

test('sendMagicLinkWith lar en ny adresse få konto og sender tilbake til riktig adresse (åpen registrering)', async () => {
  const calls = []
  const client = { auth: { signInWithOtp: async (args) => { calls.push(args); return { error: null } } } }
  await sendMagicLinkWith(client, '  kari@eksempel.no ', 'https://tur.vercel.app/mine-turer')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].email, 'kari@eksempel.no')
  assert.equal(calls[0].options.shouldCreateUser, true)
  assert.equal(calls[0].options.emailRedirectTo, 'https://tur.vercel.app/mine-turer')
})

test('sendMagicLinkWith kaster feilen fra Supabase', async () => {
  const error = { code: 'otp_disabled', message: 'Signups not allowed for otp' }
  const client = { auth: { signInWithOtp: async () => ({ error }) } }
  await assert.rejects(sendMagicLinkWith(client, 'ukjent@eksempel.no', 'https://tur.vercel.app/mine-turer'), (err) => err === error)
})

test('sendMagicLinkWith sender captchaToken når det finnes, og ikke ellers (CAPTCHA)', async () => {
  const calls = []
  const client = { auth: { signInWithOtp: async (args) => { calls.push(args); return { error: null } } } }
  await sendMagicLinkWith(client, 'kari@eksempel.no', 'https://tur.vercel.app/mine-turer', 'tok-1')
  await sendMagicLinkWith(client, 'kari@eksempel.no', 'https://tur.vercel.app/mine-turer')
  assert.equal(calls[0].options.captchaToken, 'tok-1')
  assert.equal(calls[0].options.shouldCreateUser, true)
  assert.equal('captchaToken' in calls[1].options, false)
})

test('sendMagicLinkWith kaster captcha_failed videre, og meldingen blir norsk (CAPTCHA)', async () => {
  const error = { status: 400, code: 'captcha_failed', message: 'captcha protection: request disallowed (no captcha response)' }
  const client = { auth: { signInWithOtp: async () => ({ error }) } }
  await assert.rejects(sendMagicLinkWith(client, 'kari@eksempel.no', 'https://tur.vercel.app/mine-turer'), (err) => err === error)
  assert.equal(authErrorMessage(error), 'Bekreft at du ikke er en robot, og prøv igjen.')
})

/** Falsk klient for `from('trip_members').delete().eq('id', …).select('id')`. Husker kallene. */
function deleteClient(result) {
  const calls = []
  const chain = {
    delete: () => { calls.push(['delete']); return chain },
    eq: (column, value) => { calls.push(['eq', column, value]); return chain },
    select: async (columns) => { calls.push(['select', columns]); return result },
  }
  return { calls, from: (table) => { calls.push(['from', table]); return chain } }
}

test('fjern deltaker: én rad slettet går gjennom, og slettingen gjelder bare den raden', async () => {
  const client = deleteClient({ data: [{ id: 'm1' }], error: null })
  await removeTripMemberWith(client, 'm1')
  assert.deepEqual(client.calls, [['from', 'trip_members'], ['delete'], ['eq', 'id', 'm1'], ['select', 'id']])
})

test('fjern deltaker: 0 rader (RLS eller alt fjernet) gir «Fant ikke deltakeren. Den kan alt være fjernet.»', async () => {
  await assert.rejects(removeTripMemberWith(deleteClient({ data: [], error: null }), 'm1'), { message: REMOVE_TEXTS.GONE })
  await assert.rejects(removeTripMemberWith(deleteClient({ data: null, error: null }), 'm1'), { message: 'Fant ikke deltakeren. Den kan alt være fjernet.' })
})

test('fjern deltaker: feil fra databasen kastes videre', async () => {
  const error = { code: '42501', message: 'permission denied for table trip_members' }
  await assert.rejects(removeTripMemberWith(deleteClient({ data: null, error }), 'm1'), (thrown) => thrown === error)
})

// Story 6.1: regenerate-part
const regenReq = () => { const d = draft(); return { kind: 'post', id: d.checkpoints[0].id, instruction: 'Gjør posten vanskeligere', draft: d } }

test('regenerateLiveWith sender bare kind, id, instruksjon og utkast, og gir forslaget', async () => {
  const sent = []
  const r = regenReq()
  const post = { id: r.id, title: 'Palasset', description: 'Ny oppgave', points: 20, radius_m: 60, requires_location: true, latitude: 47.4969, longitude: 19.0398 }
  const client = invokeClient(async (name, options) => { sent.push([name, options.body]); return { data: { ok: true, post }, error: null } })
  const result = await regenerateLiveWith(client, { ...r, signal: undefined, extra: 'nei' })
  assert.deepEqual(result, { ok: true, post })
  assert.deepEqual(sent, [['regenerate-part', { kind: 'post', id: r.id, instruction: r.instruction, draft: r.draft }]])
})

test('regenerateLiveWith: koden fra feilsvaret brukes, ellers NETWORK_ERROR eller AI_FAILED', async (t) => {
  quiet(t)
  for (const code of ['LIMIT_REACHED', 'NOT_FOUND', 'INVALID_REQUEST', 'UNAUTHORIZED', 'AI_NOT_CONFIGURED']) {
    const error = { name: 'FunctionsHttpError', context: { json: async () => ({ ok: false, error: { code } }) } }
    assert.deepEqual(await regenerateLiveWith(invokeClient(async () => ({ data: null, error })), regenReq()), { ok: false, error: { code } })
  }
  const body = { ok: false, error: { code: 'VALIDATION_FAILED', issues: [{ path: 'checkpoints[0]', message: 'x' }] } }
  const withIssues = { name: 'FunctionsHttpError', context: { json: async () => body } }
  assert.deepEqual(await regenerateLiveWith(invokeClient(async () => ({ data: null, error: withIssues })), regenReq()), body)
  const fetchError = { name: 'FunctionsFetchError', context: {} }
  assert.deepEqual(await regenerateLiveWith(invokeClient(async () => ({ data: null, error: fetchError })), regenReq()), { ok: false, error: { code: 'NETWORK_ERROR' } })
  const relay = { name: 'FunctionsRelayError', context: { json: async () => { throw new Error('ikke json') } } }
  assert.deepEqual(await regenerateLiveWith(invokeClient(async () => ({ data: null, error: relay })), regenReq()), { ok: false, error: { code: 'AI_FAILED' } })
  assert.deepEqual(await regenerateLiveWith(invokeClient(async () => { throw new TypeError('Failed to fetch') }), regenReq()), { ok: false, error: { code: 'NETWORK_ERROR' } })
  assert.deepEqual(await regenerateLiveWith(invokeClient(async () => ({ data: { ok: true }, error: null })), regenReq()), { ok: false, error: { code: 'AI_FAILED' } })
})

test('regenerateLiveWith: avbrutt signal gir AbortError', async () => {
  let called = false
  await assert.rejects(regenerateLiveWith(invokeClient(async () => { called = true }), { ...regenReq(), signal: AbortSignal.abort() }), { name: 'AbortError' })
  assert.equal(called, false)
  const controller = new AbortController()
  const client = invokeClient(async () => { controller.abort(); throw new DOMException('avbrutt', 'AbortError') })
  await assert.rejects(regenerateLiveWith(client, { ...regenReq(), signal: controller.signal }), { name: 'AbortError' })
})
