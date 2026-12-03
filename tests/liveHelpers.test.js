// Enhetstester for hjelperne i tests/live/: måling av sanntid (realtimeWait.js, med falsk kanal og klokke) og grunnen til å hoppe over (anonSkip.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listen, ready } from './live/realtimeWait.js'
import { anonSkipReason } from './live/anonSkip.js'
import { isCaptchaError } from '../src/lib/auth.js'

function fakeChannel() {
  const handlers = { system: [], postgres_changes: [] }
  let statusCb = null
  return {
    on(type, _filter, cb) { handlers[type].push(cb); return this },
    subscribe(cb) { statusCb = cb; return this },
    status(s, e) { statusCb?.(s, e) },
    system(payload) { for (const cb of handlers.system) cb(payload) },
    change(payload) { for (const cb of handlers.postgres_changes) cb(payload) },
  }
}

function fakeClock() {
  let t = 0
  const timers = []
  return {
    now: () => t,
    advance(ms) {
      t += ms
      for (const timer of timers.filter((x) => !x.cleared && x.at <= t)) { timer.cleared = true; timer.fn() }
    },
    timers: {
      setTimeout: (fn, ms) => { const timer = { fn, at: t + ms, cleared: false }; timers.push(timer); return timer },
      clearTimeout: (timer) => { if (timer) timer.cleared = true },
    },
  }
}

test('ready venter på bekreftelsen fra Postgres, ikke bare SUBSCRIBED', async () => {
  const ch = fakeChannel()
  let done = false
  const p = ready(ch, 1000).then(() => { done = true })
  ch.status('SUBSCRIBED')
  await Promise.resolve()
  assert.equal(done, false)
  ch.system({ extension: 'system', status: 'ok' })
  await Promise.resolve()
  assert.equal(done, false, 'andre systemmeldinger teller ikke')
  ch.system({ extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL' })
  await p
  assert.equal(done, true)
})

test('ready avviser når sanntid avviser abonnementet eller kanalen feiler', async () => {
  const a = fakeChannel()
  const pa = ready(a, 1000)
  a.system({ extension: 'postgres_changes', status: 'error', message: 'Unable to subscribe' })
  await assert.rejects(pa, /Unable to subscribe/)
  const b = fakeChannel()
  const pb = ready(b, 1000)
  b.status('CHANNEL_ERROR', new Error('nett'))
  await assert.rejects(pb, /nett/)
})

test('listen måler fra start(), ikke fra tilkoblingen', async () => {
  const ch = fakeChannel()
  const clock = fakeClock()
  const w = listen(ch, { table: 'trips' }, (p) => p.new?.x === 1, clock.now)
  clock.advance(4000) // tilkoblingen tok 4 s
  w.start()
  const result = w.within(5000, clock.timers)
  clock.advance(300)
  ch.change({ new: { x: 2 } }) // ikke den vi venter på
  clock.advance(100)
  ch.change({ new: { x: 1 } })
  assert.equal(await result, 400)
})

test('listen avviser når hendelsen ikke kommer innen grensen etter start()', async () => {
  const ch = fakeChannel()
  const clock = fakeClock()
  const w = listen(ch, { table: 'trips' }, () => true, clock.now)
  w.start()
  const result = w.within(5000, clock.timers)
  clock.advance(5001)
  await assert.rejects(result, /ingen hendelse fra trips innen 5000 ms/)
})

test('listen godtar en hendelse som kom før within(), men bare innenfor grensen', async () => {
  const fast = fakeChannel()
  const c1 = fakeClock()
  const w1 = listen(fast, { table: 'submissions' }, () => true, c1.now)
  w1.start()
  c1.advance(200)
  fast.change({ new: {} }) // kom før svaret på oppdateringen
  c1.advance(100)
  assert.equal(await w1.within(5000, c1.timers), 200)

  const slow = fakeChannel()
  const c2 = fakeClock()
  const w2 = listen(slow, { table: 'submissions' }, () => true, c2.now)
  w2.start()
  c2.advance(6000)
  slow.change({ new: {} })
  await assert.rejects(w2.within(5000, c2.timers), /innen 5000 ms/)
})

test('within uten start() avvises', async () => {
  const w = listen(fakeChannel(), { table: 'trips' }, () => true)
  await assert.rejects(w.within(5000), /start\(\)/)
})

test('anonSkipReason skiller grensen per time fra at anonym innlogging er slått av', () => {
  assert.match(anonSkipReason({ status: 429, message: 'Request rate limit reached' }), /grensen for anonyme innlogginger per time/)
  assert.match(anonSkipReason({ message: 'Request rate limit reached' }), /grensen for anonyme innlogginger per time/)
  assert.match(anonSkipReason({ status: 422, message: 'Anonymous sign-ins are disabled' }), /ikke slått på.*Anonymous sign-ins are disabled/)
})

test('anonSkipReason nevner CAPTCHA når Supabase avviser innloggingen uten token', () => {
  assert.match(anonSkipReason({ status: 400, code: 'captcha_failed', message: 'captcha protection: request disallowed (no captcha response)' }), /^CAPTCHA \(Turnstile\) er slått på/)
  assert.match(anonSkipReason({ status: 500, message: 'captcha verification process failed' }), /CAPTCHA/)
})

test('isCaptchaError kjenner igjen captcha_failed og meldinger med «captcha»', () => {
  assert.equal(isCaptchaError({ code: 'captcha_failed' }), true)
  assert.equal(isCaptchaError({ message: 'Captcha protection: request disallowed' }), true)
  assert.equal(isCaptchaError({ status: 429, message: 'Request rate limit reached' }), false)
  assert.equal(isCaptchaError(null), false)
})
