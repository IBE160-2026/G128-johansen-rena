// Rene hjelpere for innloggingen til arrangøren (Story 2.1). Ingen avhengigheter til React, Supabase eller nettleseren.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Sjekker e-postadressen før vi ber om en innloggingslenke.
 * @param {string} email
 * @returns {string} norsk feilmelding, eller tom streng når adressen ser gyldig ut
 */
export function validateEmail(email) {
  const value = String(email ?? '').trim()
  if (!value) return 'Skriv inn e-postadressen din.'
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) return 'Sjekk e-postadressen. Den må se ut som navn@eksempel.no.'
  return ''
}

/** Teksten når Supabase avviser innloggingen fordi CAPTCHA-tokenet (Turnstile) mangler, er brukt eller er ugyldig. */
export const CAPTCHA_TEXT = 'Bekreft at du ikke er en robot, og prøv igjen.'

/** Avslag fra CAPTCHA-sjekken i Supabase: koden `captcha_failed` eller en melding med «captcha». */
export function isCaptchaError(error) {
  const code = String(error?.code ?? '').toLowerCase()
  const message = String(error?.message ?? '').toLowerCase()
  return code === 'captcha_failed' || message.includes('captcha')
}

/**
 * Oversetter feil fra innloggingen til norsk tekst uten tekniske ord.
 * @param {{ status?: number, code?: string, message?: string, name?: string } | null | undefined} error
 * @returns {string}
 */
export function authErrorMessage(error) {
  if (!error) return ''
  const code = String(error.code ?? '').toLowerCase()
  const message = String(error.message ?? '').toLowerCase()
  if (isCaptchaError(error)) return CAPTCHA_TEXT
  if (error.status === 429 || code.includes('rate_limit') || code === 'over_email_send_rate_limit' || message.includes('rate limit') || message.includes('too many')) {
    return 'Du har bedt om for mange lenker på kort tid. Vent litt og prøv igjen.'
  }
  if (code === 'email_address_invalid' || code === 'validation_failed' || message.includes('invalid email') || (message.includes('email address') && message.includes('invalid'))) {
    return 'Sjekk e-postadressen. Den må se ut som navn@eksempel.no.'
  }
  if (code === 'otp_expired' || message.includes('expired')) {
    return 'Lenken er utløpt eller allerede brukt. Be om en ny lenke.'
  }
  if (code === 'email_provider_disabled') {
    return 'Innlogging med e-post er ikke slått på ennå. Kontakt den som drifter appen.'
  }
  // Bare inviterte arrangører kan logge inn (Story 7.4). Supabase svarer otp_disabled («Signups not allowed for otp») for en ukjent adresse.
  if (code === 'otp_disabled' || code === 'signup_disabled' || message.includes('signups not allowed')) {
    return 'Denne e-postadressen har ikke fått invitasjon. Spør gruppen som drifter appen.'
  }
  // supabase-js gjør både nettbrudd (status 0) og svar med 5xx fra Supabase til AuthRetryableFetchError. Har serveren
  // svart med en feil (for eksempel når e-posten ikke kunne sendes fordi SMTP er satt opp feil), er nettet i orden.
  if (Number(error.status) >= 500 || message.includes('error sending')) {
    return 'Innloggingen virker ikke akkurat nå. Prøv igjen om litt, og si fra til den som drifter appen hvis det fortsetter.'
  }
  if (error.name === 'AuthRetryableFetchError' || error.name === 'TypeError' || message.includes('failed to fetch') || message.includes('network')) {
    return 'Fikk ikke kontakt. Sjekk nettet og prøv igjen.'
  }
  return 'Noe gikk galt. Prøv igjen om litt.'
}

/**
 * Visningsnavn fra e-posten: delen før @, 1–50 tegn, ellers «Arrangør». Speiler triggeren i databasen.
 * @param {string} email
 * @returns {string}
 */
export function displayNameFromEmail(email) {
  const local = String(email ?? '').split('@')[0].trim()
  const length = [...local].length // tegn (kodepunkter), som length() i SQL
  return length >= 1 && length <= 50 ? local : 'Arrangør'
}

/**
 * Turene der brukeren er arrangør, nyeste først. Tar rader `{ role, trips }` fra trip_members.
 * @param {Array<{ role: string, trips: { created_at?: string } | null }>} rows
 */
export function organizerTrips(rows) {
  return (rows ?? [])
    .filter((row) => row?.role === 'organizer' && row.trips)
    .map((row) => row.trips)
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
}
