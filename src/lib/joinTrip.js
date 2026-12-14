// Deltakeren blir med på en tur med turkode og navn (Story 3.1). Ren modul: klienten sendes inn, så alt kan testes med en fakeklient.
import { CAPTCHA_TEXT, isCaptchaError } from './auth.js'

export const MIN_NAME = 2
export const MAX_NAME = 50
export const MAX_CODE_INPUT = 40

export const JOIN_TEXTS = {
  NOT_FOUND: 'Fant ikke turen. Sjekk koden og prøv igjen.',
  NAME: `Navnet må være ${MIN_NAME}–${MAX_NAME} tegn.`,
  NAME_TAKEN: 'Det er allerede en deltaker som heter dette på turen. Er det deg, og har du byttet telefon eller logget ut? Be arrangøren fjerne den gamle, så kan du bli med med samme navn. Er det en annen, bruk et annet navn, for eksempel med forbokstaven i etternavnet.',
  CODE: 'Skriv inn turkoden du fikk av arrangøren.',
  NETWORK: 'Fikk ikke kontakt. Sjekk nettet og prøv igjen.',
  FAILED: 'Noe gikk galt da du skulle bli med. Prøv igjen.',
  CAPTCHA: CAPTCHA_TEXT,
}

/** Koden slik databasen lagrer den: store bokstaver uten mellomrom og bindestreker (koden leses ofte opp og skrives av). */
export function normalizeJoinCode(text) {
  return String(text ?? '').replace(/[\s-]+/g, '').toLocaleUpperCase('en-US').slice(0, MAX_CODE_INPUT)
}

/** Usynlige formattegn som fjernes fra navnet: myk bindestrek, nullbredde mellomrom, skjøter, ordskjøt og BOM. */
const FORMAT_CHARS = /[\u00ad\u200b-\u200d\u2060\ufeff]/g

/**
 * Navnet slik databasen lagrer det (private.clean_member_name): uten usynlige formattegn, i NFC, med indre blanke tegn
 * (også tabulator og U+00A0) slått sammen til ett mellomrom og uten mellomrom i endene.
 */
export function cleanJoinName(text) {
  return String(text ?? '').replace(FORMAT_CHARS, '').normalize('NFC').replace(/\s+/g, ' ').trim()
}

/** Sjekker det deltakeren har skrevet før noe sendes. Gir `{ ok, errors: { name?, code? }, name, code }`. */
export function validateJoin({ name, code }) {
  const cleanName = cleanJoinName(name)
  const cleanCode = normalizeJoinCode(code)
  const errors = {}
  if (cleanName.length < MIN_NAME || cleanName.length > MAX_NAME) errors.name = JOIN_TEXTS.NAME
  if (!cleanCode) errors.code = JOIN_TEXTS.CODE
  return { ok: Object.keys(errors).length === 0, errors, name: cleanName, code: cleanCode }
}

/** Oversetter feil fra `join_trip` og innloggingen til norsk tekst. Ukjente feil gir en nøytral tekst, aldri databasens egen. */
export function joinErrorText(error) {
  const message = String(error?.message ?? '').toLowerCase()
  const code = String(error?.code ?? '').toLowerCase()
  if (isCaptchaError(error)) return JOIN_TEXTS.CAPTCHA
  if (message.includes('ugyldig invitasjonskode')) return JOIN_TEXTS.NOT_FOUND
  if (message.includes('navn må være')) return JOIN_TEXTS.NAME
  if (message.includes('navnet er i bruk')) return JOIN_TEXTS.NAME_TAKEN
  if (error?.name === 'AuthRetryableFetchError' || error?.name === 'TypeError' || message.includes('failed to fetch') || message.includes('network') || code === 'fetch_error') return JOIN_TEXTS.NETWORK
  return JOIN_TEXTS.FAILED
}

/** Feltet en oversatt feil hører til: navnefeltet for NAME og NAME_TAKEN, ellers ingen (feilen vises for hele skjemaet). */
function failure(message) {
  return message === JOIN_TEXTS.NAME || message === JOIN_TEXTS.NAME_TAKEN ? { ok: false, message, field: 'name' } : { ok: false, message }
}

/**
 * Oppretter en anonym sesjon om det ikke finnes en, og kaller `join_trip`. `captchaToken` (Turnstile) sendes med den
 * anonyme innloggingen når det finnes. Har deltakeren alt en økt, trengs det ikke.
 * @param {{ auth: { signInAnonymously: Function }, rpc: Function }} client
 * @param {{ slug: string, name: string, code: string, userId?: string | null, captchaToken?: string | null }} input
 * @returns {Promise<{ ok: true, userId: string } | { ok: false, message: string, field?: 'name' | 'code' }>}
 */
export async function joinLive(client, { slug, name, code, userId = null, captchaToken = null }) {
  const checked = validateJoin({ name, code })
  if (!checked.ok) return { ok: false, message: checked.errors.name ?? checked.errors.code, field: checked.errors.name ? 'name' : 'code' }
  let id = userId
  try {
    if (!id) {
      const { data, error } = await client.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined)
      if (error || !data?.user?.id) return failure(joinErrorText(error))
      id = data.user.id
    }
    const { error } = await client.rpc('join_trip', { p_slug: slug, p_code: checked.code, p_name: checked.name })
    if (error) return failure(joinErrorText(error))
  } catch (error) {
    return failure(joinErrorText(error))
  }
  return { ok: true, userId: id }
}
