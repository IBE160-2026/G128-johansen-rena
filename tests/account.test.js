import test from 'node:test'
import assert from 'node:assert/strict'
import { LOGOUT_ERROR, accountTexts, isAnonymousUser, runLogout, showShareLink } from '../src/lib/account.js'

// Nettlesertestene kjører bare i demo, så radene for live i matrisen (spec-oslo-funn) testes her.

test('anonym deltaker i live: advarsel med navnet og «Logg ut likevel»', () => {
  assert.equal(isAnonymousUser({ demoMode: false, user: { is_anonymous: true } }), true)
  const texts = accountTexts({ isAnonymous: true, name: 'Kari' })
  assert.equal(texts.confirm, 'Logg ut likevel')
  assert.match(texts.warning, /kan du ikke komme tilbake som Kari/)
  assert.match(texts.warning, /ny deltaker/)
})

test('anonym deltaker uten navn får likevel en hel setning', () => {
  const texts = accountTexts({ isAnonymous: true, name: '  ' })
  assert.match(texts.warning, /som samme deltaker\./)
  assert.equal(accountTexts({ isAnonymous: true, name: undefined }).warning, texts.warning)
})

test('arrangør med e-post og demo: ingen advarsel og «Logg ut»', () => {
  assert.equal(isAnonymousUser({ demoMode: false, user: { is_anonymous: false } }), false)
  assert.equal(isAnonymousUser({ demoMode: false, user: { email: 'a@b.no' } }), false)
  assert.equal(isAnonymousUser({ demoMode: false, user: null }), false)
  assert.equal(isAnonymousUser({ demoMode: true, user: { is_anonymous: true } }), false)
  assert.equal(isAnonymousUser({ demoMode: true }), false)
  assert.deepEqual(accountTexts({ isAnonymous: false, name: 'Ola' }), { warning: null, confirm: 'Logg ut' })
})

test('tekstene i vinduet har ingen utropstegn', () => {
  const all = [LOGOUT_ERROR, ...Object.values(accountTexts({ isAnonymous: true, name: 'Kari' })), ...Object.values(accountTexts({ isAnonymous: false }))]
  for (const text of all.filter(Boolean)) assert.ok(!text.includes('!'), text)
})

test('lenken til delingssiden: bare for en publisert tur, i live og i demo', () => {
  assert.equal(showShareLink({ demoMode: false, trip: { status: 'published' } }), true)
  assert.equal(showShareLink({ demoMode: false, trip: { status: 'draft' } }), false) // Admin kan åpnes for et utkast i live
  assert.equal(showShareLink({ demoMode: false, trip: {} }), false)
  assert.equal(showShareLink({ demoMode: false, trip: null }), false)
  assert.equal(showShareLink({ demoMode: false }), false)
  assert.equal(showShareLink({ demoMode: true, published: null }), false) // prøveturen
  assert.equal(showShareLink({ demoMode: true, trip: { status: 'published' }, published: null }), false) // demo spør lagringen, ikke status
  assert.equal(showShareLink({ demoMode: true, published: { trip: { slug: 'blatur-ab12' } } }), true)
})

test('utloggingen: feil fra signOut gis tilbake, så vinduet kan bli stående', async () => {
  assert.deepEqual(await runLogout(async () => {}), { ok: true })
  const failure = new Error('nettfeil')
  assert.deepEqual(await runLogout(async () => { throw failure }), { ok: false, error: failure })
  assert.deepEqual(await runLogout(() => { throw failure }), { ok: false, error: failure }) // også en synkron feil
})
