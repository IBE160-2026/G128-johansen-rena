import test from 'node:test'
import assert from 'node:assert/strict'
import { JOIN_TEXTS, cleanJoinName, joinErrorText, joinLive, normalizeJoinCode, validateJoin } from '../src/lib/joinTrip.js'

/** Fakeklient med samme form som supabase-js: auth.signInAnonymously og rpc. */
function fakeClient({ signIn = { data: { user: { id: 'anon-1' } }, error: null }, rpc = { data: 'trip-1', error: null } } = {}) {
  const calls = { signIn: 0, rpc: [] }
  return {
    calls,
    auth: { signInAnonymously: async () => { calls.signIn += 1; if (signIn instanceof Error) throw signIn; return signIn } },
    rpc: async (name, args) => { calls.rpc.push({ name, args }); if (rpc instanceof Error) throw rpc; return rpc },
  }
}

test('koden skrives om til store bokstaver uten mellomrom og bindestreker', () => {
  assert.equal(normalizeJoinCode(' k7m-2qx '), 'K7M2QX')
  assert.equal(normalizeJoinCode('k7m 2qx'), 'K7M2QX')
  assert.equal(normalizeJoinCode(undefined), '')
  assert.equal(normalizeJoinCode('a'.repeat(100)).length, 40)
})

test('validateJoin krever navn på 2–50 tegn og en kode', () => {
  assert.equal(validateJoin({ name: 'Nora', code: 'k7m2qx' }).ok, true)
  assert.deepEqual(validateJoin({ name: 'Nora', code: 'k7m2qx' }).code, 'K7M2QX')
  assert.equal(validateJoin({ name: ' N ', code: 'K7M2QX' }).errors.name, JOIN_TEXTS.NAME)
  assert.equal(validateJoin({ name: 'x'.repeat(51), code: 'K7M2QX' }).errors.name, JOIN_TEXTS.NAME)
  assert.equal(validateJoin({ name: 'Nora', code: '  ' }).errors.code, JOIN_TEXTS.CODE)
  assert.equal(validateJoin({ name: 'Nora', code: '' }).ok, false)
})

test('navnet trimmes, og indre blanke tegn (også tabulator og U+00A0) slås sammen til ett mellomrom', () => {
  assert.equal(cleanJoinName('  Kari \t\u00a0 Nordmann\u2003'), 'Kari Nordmann')
  assert.equal(cleanJoinName(undefined), '')
  assert.equal(validateJoin({ name: 'Kari  Nordmann', code: 'K7M2QX' }).name, 'Kari Nordmann')
  assert.equal(validateJoin({ name: ' \t\u00a0N\u00a0', code: 'K7M2QX' }).errors.name, JOIN_TEXTS.NAME)
  assert.equal(validateJoin({ name: `A${' '.repeat(10)}${'b'.repeat(48)}`, code: 'K7M2QX' }).ok, true) // 50 tegn etter sammenslåingen
})

test('gyldig kode og navn: anonym sesjon opprettes og join_trip kalles med koden i store bokstaver', async () => {
  const client = fakeClient()
  const result = await joinLive(client, { slug: 'budapest', name: '  Nora ', code: 'k7m2qx' })
  assert.deepEqual(result, { ok: true, userId: 'anon-1' })
  assert.equal(client.calls.signIn, 1)
  assert.deepEqual(client.calls.rpc, [{ name: 'join_trip', args: { p_slug: 'budapest', p_code: 'K7M2QX', p_name: 'Nora' } }])
})

test('en eksisterende sesjon gjenbrukes uten ny anonym innlogging', async () => {
  const client = fakeClient()
  const result = await joinLive(client, { slug: 'budapest', name: 'Nora', code: 'K7M2QX', userId: 'user-9' })
  assert.deepEqual(result, { ok: true, userId: 'user-9' })
  assert.equal(client.calls.signIn, 0)
})

test('feil kode eller upublisert tur gir «Fant ikke turen»', async () => {
  const client = fakeClient({ rpc: { data: null, error: { message: 'Ugyldig invitasjonskode.' } } })
  const result = await joinLive(client, { slug: 'budapest', name: 'Nora', code: 'FEIL12' })
  assert.deepEqual(result, { ok: false, message: 'Fant ikke turen. Sjekk koden og prøv igjen.' })
})

test('usynlige formattegn fjernes, og navnet gjøres om til NFC', () => {
  assert.equal(cleanJoinName('Ke\u200bvin'), 'Kevin') // nullbredde mellomrom
  assert.equal(cleanJoinName('\ufeffKe\u00advin\u2060'), 'Kevin') // BOM, myk bindestrek og ordskjøt
  assert.equal(cleanJoinName('K\u200ce\u200dvin'), 'Kevin') // ikke-skjøter og skjøter
  assert.equal(cleanJoinName('A\u030ase'), '\u00c5se') // Å som A + ring blir ett tegn
  assert.equal(cleanJoinName('Kari \u200b Nordmann'), 'Kari Nordmann')
  assert.equal(validateJoin({ name: '\u200bN\u200b', code: 'K7M2QX' }).errors.name, JOIN_TEXTS.NAME) // ett synlig tegn
})

test('navnet sendes renset til join_trip', async () => {
  const client = fakeClient()
  await joinLive(client, { slug: 'budapest', name: ' Kari \u00a0 Nordmann\t', code: 'K7M2QX', userId: 'user-9' })
  assert.equal(client.calls.rpc[0].args.p_name, 'Kari Nordmann')
})

test('tatt navn: databasens «Navnet er i bruk.» oversettes og peker på navnefeltet', async () => {
  const client = fakeClient({ rpc: { data: null, error: { code: 'P0001', message: 'Navnet er i bruk.' } } })
  const result = await joinLive(client, { slug: 'oslo', name: 'kevin', code: 'K7M2QX', userId: 'user-9' })
  assert.deepEqual(result, { ok: false, message: JOIN_TEXTS.NAME_TAKEN, field: 'name' })
  assert.equal(JOIN_TEXTS.NAME_TAKEN, 'Det er allerede en deltaker som heter dette på turen. Er det deg, og har du byttet telefon eller logget ut? Be arrangøren fjerne den gamle, så kan du bli med med samme navn. Er det en annen, bruk et annet navn, for eksempel med forbokstaven i etternavnet.')
  assert.ok(!result.message.includes('Navnet er i bruk'), 'databasens tekst vises aldri')
})

test('lengdefeil fra databasen peker også på navnefeltet, andre feil har ikke felt', async () => {
  const short = fakeClient({ rpc: { data: null, error: { message: 'Navn må være 2–50 tegn.' } } })
  assert.deepEqual(await joinLive(short, { slug: 's', name: 'Nora', code: 'K7M2QX', userId: 'u' }), { ok: false, message: JOIN_TEXTS.NAME, field: 'name' })
  const offline = fakeClient({ rpc: new TypeError('Failed to fetch') })
  assert.deepEqual(await joinLive(offline, { slug: 's', name: 'Nora', code: 'K7M2QX', userId: 'u' }), { ok: false, message: JOIN_TEXTS.NETWORK })
})

test('ugyldig input sender ingenting og peker på feltet', async () => {
  const client = fakeClient()
  assert.deepEqual(await joinLive(client, { slug: 's', name: 'N', code: 'K7M2QX' }), { ok: false, message: JOIN_TEXTS.NAME, field: 'name' })
  assert.deepEqual(await joinLive(client, { slug: 's', name: 'Nora', code: '' }), { ok: false, message: JOIN_TEXTS.CODE, field: 'code' })
  assert.equal(client.calls.signIn, 0)
  assert.equal(client.calls.rpc.length, 0)
})

test('feil ved anonym innlogging og nettfeil gir norsk tekst, aldri databasens egen', async () => {
  const noAnon = fakeClient({ signIn: { data: { user: null }, error: { message: 'Anonymous sign-ins are disabled', code: 'anonymous_provider_disabled' } } })
  assert.equal((await joinLive(noAnon, { slug: 's', name: 'Nora', code: 'K7M2QX' })).message, JOIN_TEXTS.FAILED)
  assert.equal(noAnon.calls.rpc.length, 0)
  const offline = fakeClient({ rpc: new TypeError('Failed to fetch') })
  assert.equal((await joinLive(offline, { slug: 's', name: 'Nora', code: 'K7M2QX' })).message, JOIN_TEXTS.NETWORK)
  assert.equal(joinErrorText({ message: 'permission denied for table trip_members' }), JOIN_TEXTS.FAILED)
})

/** Fakeklient som husker argumentet til signInAnonymously. */
function recordingClient(signIn = { data: { user: { id: 'anon-1' } }, error: null }) {
  const calls = { signIn: [], rpc: [] }
  return {
    calls,
    auth: { signInAnonymously: async (...args) => { calls.signIn.push(args); return signIn } },
    rpc: async (name, args) => { calls.rpc.push({ name, args }); return { data: 'trip-1', error: null } },
  }
}

test('med Turnstile-token sendes det med den anonyme innloggingen (CAPTCHA)', async () => {
  const client = recordingClient()
  const result = await joinLive(client, { slug: 'budapest', name: 'Nora', code: 'K7M2QX', captchaToken: 'tok-1' })
  assert.deepEqual(result, { ok: true, userId: 'anon-1' })
  assert.deepEqual(client.calls.signIn, [[{ options: { captchaToken: 'tok-1' } }]])
  assert.equal(client.calls.rpc.length, 1)
})

test('uten token går innloggingen uten argument, som før (ingen site key)', async () => {
  const client = recordingClient()
  await joinLive(client, { slug: 'budapest', name: 'Nora', code: 'K7M2QX' })
  assert.deepEqual(client.calls.signIn, [[undefined]])
})

test('med økt fra før trengs ingen innlogging og ikke noe token (CAPTCHA)', async () => {
  const client = recordingClient()
  const result = await joinLive(client, { slug: 'budapest', name: 'Nora', code: 'K7M2QX', userId: 'user-9', captchaToken: null })
  assert.deepEqual(result, { ok: true, userId: 'user-9' })
  assert.equal(client.calls.signIn.length, 0)
})

test('captcha_failed fra Supabase gir norsk melding og ingen join_trip (CAPTCHA)', async () => {
  const client = recordingClient({ data: { user: null }, error: { status: 400, code: 'captcha_failed', message: 'captcha protection: request disallowed (no captcha response)' } })
  const result = await joinLive(client, { slug: 'budapest', name: 'Nora', code: 'K7M2QX', captchaToken: 'brukt' })
  assert.deepEqual(result, { ok: false, message: 'Bekreft at du ikke er en robot, og prøv igjen.' })
  assert.equal(client.calls.rpc.length, 0)
  assert.equal(joinErrorText({ message: 'captcha verification process failed' }), JOIN_TEXTS.CAPTCHA)
})
