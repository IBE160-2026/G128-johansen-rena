import test from 'node:test'
import assert from 'node:assert/strict'
import { generateLiveWith, saveDraftTripWith } from '../src/lib/liveApi.js'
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
