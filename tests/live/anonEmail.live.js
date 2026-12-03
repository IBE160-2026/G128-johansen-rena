// Live-forsøk for den utsatte risikoen fra Story 7.4 (CAPTCHA-storyen): kan en anonym deltaker legge til en e-post med
// `updateUser({ email })` og dermed bli en vanlig bruker som kan lage turer og bruke KI-grensen (10 utkast)?
// Testen registrerer hva Supabase gjør, og skriver resultatet som diagnostikk. Den feiler bare hvis brukeren får
// KI-plasser uten å ha bekreftet e-posten (hullet uten noen bekreftelse). Ellers feiler den ikke på funnet:
// hovedøkten leser resultatet og dokumenterer det i README og deferred-work.md. Finnes hullet, blir en serversjekk
// for arrangører en egen story.
//
// Kjøres før CAPTCHA slås på i Supabase. Med CAPTCHA på kan testen ikke logge inn anonymt og hoppes over.
// Bekreftelseslenken går til en adresse på example.com som ingen leser, så testen kan ikke fullføre byttet selv.
// Den ser derfor på om forespørselen godtas (`new_email` settes), og om brukeren fortsatt er anonym etterpå.
//
// SUPABASE_SECRET_KEY brukes bare her. Den har ikke VITE_-prefiks og havner aldri i frontend eller dist/.
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { anonSkipReason } from './anonSkip.js'

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

const url = process.env.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const secretKey = process.env.SUPABASE_SECRET_KEY
const missing = [!url && 'VITE_SUPABASE_URL', !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY', !secretKey && 'SUPABASE_SECRET_KEY'].filter(Boolean)
const skip = missing.length ? `mangler ${missing.join(', ')} i .env – live-testen hoppes over` : false
if (skip) console.log(`# ${skip}`)

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const run = randomUUID().slice(0, 8)
const userIds = []

/** is_anonymous fra JWT-en (det RLS og claim_ai_generation leser). */
function jwtAnonymous(session) {
  const payload = session?.access_token?.split('.')[1]
  if (!payload) return null
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).is_anonymous ?? null
}

describe('anonym bruker legger til e-post med updateUser (utsatt risiko fra Story 7.4)', { skip }, () => {
  const admin = skip ? null : createClient(url, secretKey, noSession)

  after(async () => {
    if (!admin) return
    for (const id of userIds) {
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) console.log(`# Rydding av bruker ${id} feilet: ${error.message}`)
    }
  })

  test('registrerer om e-posten godtas og om is_anonymous endres', async (t) => {
    const anon = createClient(url, publishableKey, noSession)
    const signIn = await anon.auth.signInAnonymously()
    if (signIn.error) { t.skip(anonSkipReason(signIn.error)); return }
    const id = signIn.data.user.id
    userIds.push(id)
    assert.equal(signIn.data.user.is_anonymous, true)

    const email = `anon-epost-${run}@example.com`
    const update = await anon.auth.updateUser({ email })
    const accepted = !update.error

    const { data: stored, error: readError } = await admin.auth.admin.getUserById(id)
    assert.ifError(readError)
    const refreshed = await anon.auth.refreshSession()
    const claim = await anon.rpc('claim_ai_generation') // bruker en plass på en testbruker som slettes etterpå

    const result = {
      updateUser: accepted ? 'godtatt' : `avvist (${update.error.code ?? update.error.status}: ${update.error.message})`,
      email: stored.user.email || null,
      new_email: stored.user.new_email || null,
      is_anonymous_i_auth: stored.user.is_anonymous,
      is_anonymous_i_ny_jwt: refreshed.error ? `ukjent (${refreshed.error.message})` : jwtAnonymous(refreshed.data.session),
      claim_ai_generation: claim.error ? `feil (${claim.error.message})` : claim.data,
    }
    for (const [key, value] of Object.entries(result)) t.diagnostic(`${key}: ${value}`)

    const jwtUpgraded = !refreshed.error && jwtAnonymous(refreshed.data.session) === false // det RLS leser
    const upgradedNow = stored.user.is_anonymous === false || jwtUpgraded || claim.data === true
    if (upgradedNow) t.diagnostic('HULL: brukeren er ikke lenger anonym uten bekreftet e-post, og kan bruke KI-grensen. Lag en egen story for serversjekk av arrangører.')
    else if (accepted) t.diagnostic('DELVIS: Supabase godtar forespørselen og sender en bekreftelseslenke. Brukeren er anonym til lenken åpnes. Med en ekte e-postadresse kan en deltaker trolig bli en vanlig bruker etter bekreftelsen.')
    else t.diagnostic('UAVKLART: Supabase avviser forespørselen. Supabase avviser også adresser på example.com for vanlige brukere (email_address_invalid), så avvisningen sier ikke sikkert at hullet er tettet. Prøv for hånd med en ekte adresse (se README).')

    // Det eneste testen krever: uten bekreftet e-post skal brukeren ikke få KI-plasser.
    assert.notEqual(claim.data, true, 'en anonym bruker uten bekreftet e-post skal ikke få KI-plasser')
  })
})
