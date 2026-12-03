import test from 'node:test'
import assert from 'node:assert/strict'
import { TURNSTILE_SCRIPT_URL, TURNSTILE_TEXTS, captchaBlocked, captchaNeeded, cleanSiteKey, createTurnstileLoader, widgetOptions } from '../src/lib/turnstile.js'

/** Falskt dokument som samler skriptene som legges inn. */
function fakeDoc() {
  const scripts = []
  return {
    scripts,
    createElement: (tag) => ({ tag, removed: false, remove() { this.removed = true } }),
    head: {
      appendChild: (el) => { scripts.push(el) },
      querySelector: (selector) => scripts.find((s) => selector.includes(s.src) && !s.removed) ?? null,
    },
  }
}

test('site key: tom eller manglende gir tom streng, ellers trimmet verdi', () => {
  assert.equal(cleanSiteKey(undefined), '')
  assert.equal(cleanSiteKey(''), '')
  assert.equal(cleanSiteKey('  0x4AAA  '), '0x4AAA')
})

test('knappen stenges bare når site key er satt og token mangler', () => {
  assert.equal(captchaBlocked('', null), false)
  assert.equal(captchaBlocked('0x4AAA', null), true)
  assert.equal(captchaBlocked('0x4AAA', 'tok'), false)
})

test('captchaNeeded: arrangøren alltid, deltakeren bare uten økt', () => {
  assert.equal(captchaNeeded({ mode: 'participant', userId: 'user-1' }), false)
  assert.equal(captchaNeeded({ mode: 'participant', userId: null }), true)
  assert.equal(captchaNeeded({ mode: 'organizer', userId: 'user-1' }), true)
})

test('widgetOptions: norsk språk, token ved løsning, null ved utløp, tidsavbrudd og feil', () => {
  const tokens = []
  const errors = []
  const options = widgetOptions({ siteKey: '0x4AAA', onToken: (t) => tokens.push(t), onError: (c) => errors.push(c) })
  assert.equal(options.sitekey, '0x4AAA')
  assert.equal(options.language, 'nb')
  options.callback('tok-1')
  options['expired-callback']()
  options['timeout-callback']()
  assert.equal(options['error-callback']('110200'), true, 'feilen er håndtert')
  assert.deepEqual(tokens, ['tok-1', null, null, null])
  assert.deepEqual(errors, [TURNSTILE_TEXTS.WIDGET_FAILED])
})

test('skriptet lastes én gang med render=explicit, og flere kall deler lastingen', async () => {
  const doc = fakeDoc()
  const win = {}
  const load = createTurnstileLoader(() => doc, () => win)
  const first = load()
  const second = load()
  assert.equal(first, second)
  assert.equal(doc.scripts.length, 1)
  assert.equal(doc.scripts[0].src, TURNSTILE_SCRIPT_URL)
  assert.match(TURNSTILE_SCRIPT_URL, /^https:\/\/challenges\.cloudflare\.com\/.*render=explicit/)
  win.turnstile = { render: () => 'w1' }
  doc.scripts[0].onload()
  assert.equal(await first, win.turnstile)
  assert.equal(await load(), win.turnstile)
  assert.equal(doc.scripts.length, 1)
})

test('lastes ikke skriptet, avvises løftet, og neste kall prøver på nytt', async () => {
  const doc = fakeDoc()
  const win = {}
  const load = createTurnstileLoader(() => doc, () => win)
  const failed = load()
  doc.scripts[0].onerror()
  await assert.rejects(failed)
  assert.equal(doc.scripts[0].removed, true)
  load()
  assert.equal(doc.scripts.length, 2)
})

test('meldingen når skriptet ikke lastes, er norsk', () => {
  assert.equal(TURNSTILE_TEXTS.LOAD_FAILED, 'Fikk ikke lastet robotsjekken. Sjekk nettet og last siden på nytt.')
})
