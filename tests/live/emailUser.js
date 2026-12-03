// Innlogging for live-testene uten CAPTCHA (CAPTCHA-storyen). Når Turnstile er slått på i Supabase, krever både
// passordinnlogging, anonym innlogging og `signInWithOtp` et CAPTCHA-token. Testene lager derfor e-postbrukere med
// admin-API-et og logger dem inn med en magisk lenke fra `admin.generateLink` + `verifyOtp`. Antakelsen er at
// `/verify` ikke krever CAPTCHA (prøves av hovedøkten med CAPTCHA på).
import { createClient } from '@supabase/supabase-js'

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }

/** Logger inn en eksisterende e-postbruker i en ny klient. Gir klienten. */
export async function signInEmail(admin, { url, publishableKey, email }) {
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (link.error) throw link.error
  const tokenHash = link.data?.properties?.hashed_token
  if (!tokenHash) throw new Error(`generateLink ga ingen hashed_token for ${email}`)
  const client = createClient(url, publishableKey, noSession)
  const verified = await client.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })
  if (verified.error) throw verified.error
  if (!verified.data?.session) throw new Error(`verifyOtp ga ingen økt for ${email}`)
  return client
}

/**
 * Lager en bekreftet e-postbruker og logger den inn. `onCreated(id)` kalles rett etter at brukeren er laget, så
 * testen kan rydde den bort selv om innloggingen feiler. Gir `{ client, id, email }`.
 */
export async function createEmailUser(admin, { url, publishableKey, email, onCreated }) {
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true })
  if (error) throw error
  onCreated?.(data.user.id)
  const client = await signInEmail(admin, { url, publishableKey, email })
  return { client, id: data.user.id, email }
}
