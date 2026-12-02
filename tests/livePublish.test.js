import test from 'node:test'
import assert from 'node:assert/strict'
import { isSettled, livePublishState, runLivePublish } from '../src/lib/livePublish.js'
import { buildMockDraft } from '../src/lib/mockAgent.js'
import { seedDraft } from '../src/data/demo.js'

const REQUEST = { destination: 'Budapest', start_date: '2026-12-01', end_date: '2026-12-03', participant_count: 12, team_count: 3, post_count: 5, description: 'En blåtur med rebus og middag for hele gjengen.' }
const valid = () => buildMockDraft(REQUEST, seedDraft)
const invalid = () => { const d = valid(); return { ...d, checkpoints: d.checkpoints.map((c, i) => i === 0 ? { ...c, points: 0 } : c) } }
const base = { pending: false, status: 'saved', heldCount: 0, publishing: false, published: false }

test('livePublishState: gyldig og lagret utkast kan publiseres', () => {
  assert.deepEqual(livePublishState({ ...base, draft: valid() }), { allowed: true, note: '' })
})

test('livePublishState: feil i utkastet gir deaktivert Publiser', () => {
  assert.equal(livePublishState({ ...base, draft: invalid() }).allowed, false)
})

test('livePublishState: ulagrede felt, ventende, pågående eller feilet lagring gir deaktivert Publiser med forklaring', () => {
  for (const extra of [{ heldCount: 1 }, { pending: true }, { status: 'saving' }, { status: 'error' }]) {
    const state = livePublishState({ ...base, ...extra, draft: valid() })
    assert.equal(state.allowed, false, JSON.stringify(extra))
    assert.match(state.note, /lagret/)
  }
  assert.deepEqual(livePublishState({ ...base, status: 'gone', draft: valid() }), { allowed: false, note: '' })
})

test('livePublishState: under publisering og etter ALREADY_PUBLISHED er Publiser deaktivert', () => {
  assert.deepEqual(livePublishState({ ...base, publishing: true, draft: valid() }), { allowed: false, note: 'Publiserer …' })
  assert.equal(livePublishState({ ...base, published: true, draft: valid() }).allowed, false)
})

function deps({ clean = true, draft = valid(), confirmed = true, result = { ok: true, data: { code: 'ABC234' } } } = {}) {
  const calls = { publish: [], confirm: 0 }
  return {
    calls,
    settle: async () => ({ clean, draft }),
    confirm: () => { calls.confirm++; return confirmed },
    publish: async (id) => { calls.publish.push(id); if (result instanceof Error) throw result; return result },
  }
}

test('runLivePublish: bekreftet gyldig utkast publiseres med turens id', async () => {
  const d = deps()
  assert.equal(await runLivePublish(d), 'published')
  assert.equal(d.calls.publish.length, 1)
  assert.equal(typeof d.calls.publish[0], 'string')
})

test('runLivePublish: avbrutt bekreftelse publiserer ikke', async () => {
  const d = deps({ confirmed: false })
  assert.equal(await runLivePublish(d), 'cancelled')
  assert.deepEqual(d.calls.publish, [])
})

test('runLivePublish: ulagret eller ugyldig etter lagring spør ikke og publiserer ikke', async () => {
  for (const opts of [{ clean: false }, { draft: invalid() }]) {
    const d = deps(opts)
    assert.equal(await runLivePublish(d), 'unsaved')
    assert.equal(d.calls.confirm, 0)
    assert.deepEqual(d.calls.publish, [])
  }
})

test('runLivePublish: feilkoder fra publiseringen gis videre, og nettfeil gir PUBLISH_FAILED', async () => {
  assert.equal(await runLivePublish(deps({ result: { ok: false, error: { code: 'ALREADY_PUBLISHED' } } })), 'ALREADY_PUBLISHED')
  assert.equal(await runLivePublish(deps({ result: { ok: false, error: { code: 'NOT_FOUND' } } })), 'NOT_FOUND')
  assert.equal(await runLivePublish(deps({ result: { ok: false, error: { code: 'PUBLISH_FAILED' } } })), 'PUBLISH_FAILED')
  assert.equal(await runLivePublish(deps({ result: new Error('nett') })), 'PUBLISH_FAILED')
})

test('isSettled: bare når ingenting venter, lagres, har feilet, er borte, er endret eller holdes tilbake', () => {
  const calm = { gone: false, failed: false, saving: false, waiting: false, patches: [], held: [] }
  assert.equal(isSettled(calm), true)
  for (const extra of [{ gone: true }, { failed: true }, { saving: true }, { waiting: true }, { patches: [{}] }, { held: [{}] }]) {
    assert.equal(isSettled({ ...calm, ...extra }), false, JSON.stringify(extra))
  }
})
