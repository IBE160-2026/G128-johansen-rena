// Grunnen til at en live-test som trenger en anonym deltaker, hoppes over. Supabase begrenser antall anonyme
// innlogginger per time fra samme IP-adresse, og da er det ikke fordi anonym innlogging er slått av.
export function anonSkipReason(error) {
  const message = error?.message ?? String(error)
  if (error?.status === 429 || /rate limit/i.test(message)) {
    return `grensen for anonyme innlogginger per time i Supabase er nådd (${message}). Kjør live-testene igjen senere`
  }
  return `anonym innlogging er ikke slått på i prosjektet (${message})`
}
