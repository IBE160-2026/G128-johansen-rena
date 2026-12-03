import { isCaptchaError } from '../../src/lib/auth.js'

// Grunnen til at en live-test som trenger en anonym bruker, hoppes over. Med CAPTCHA på i Supabase kan testene ikke
// logge inn anonymt (de har ikke noe Turnstile-token). Supabase begrenser også antall anonyme innlogginger per time
// fra samme IP-adresse, og da er det ikke fordi anonym innlogging er slått av.
export function anonSkipReason(error) {
  const message = error?.message ?? String(error)
  if (isCaptchaError(error)) {
    return `CAPTCHA (Turnstile) er slått på i Supabase, så testen kan ikke logge inn anonymt uten token (${message}). Testen kjøres når CAPTCHA er av`
  }
  if (error?.status === 429 || /rate limit/i.test(message)) {
    return `grensen for anonyme innlogginger per time i Supabase er nådd (${message}). Kjør live-testene igjen senere`
  }
  return `anonym innlogging er ikke slått på i prosjektet (${message})`
}
