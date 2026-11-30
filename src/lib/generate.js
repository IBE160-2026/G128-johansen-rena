import { MAX_AI_DRAFTS_PER_USER } from './aiDraft.js'
import { buildMockDraft } from './mockAgent.js'
import { validateTrip, validateTripRequest } from './validate.js'

/** Orkestreringen av mock-genereringen (Story 2.3, AD-15). Ren: seed og alternativer sendes inn. */
export const GENERATE_STEPS = ['plan', 'content', 'check']
const STEP_MS = 500

const abortError = () => new DOMException('Genereringen ble avbrutt.', 'AbortError')

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())
    const onAbort = () => { clearTimeout(timer); reject(abortError()) }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Lager et utkast fra en TripRequest. Lagrer ingenting. Avbrutt `signal` gir en AbortError (også rett før svaret).
 * `fail: true` gir MOCK_FAILURE (testflagget ?mock=feil).
 * @returns {Promise<{ ok: true, draft: object } | { ok: false, error: { code: string, issues?: object[] } }>}
 */
export async function generateDraft(req, seed, { signal, onStep, fail = false, stepMs = STEP_MS } = {}) {
  const valid = validateTripRequest(req)
  if (!valid.ok) return { ok: false, error: { code: 'INVALID_REQUEST', issues: valid.issues } }
  let draft = null
  for (const step of GENERATE_STEPS) {
    onStep?.(step)
    await wait(stepMs, signal)
    if (step === 'content' && !fail) draft = buildMockDraft(req, seed)
  }
  if (signal?.aborted) throw abortError()
  if (fail) return { ok: false, error: { code: 'MOCK_FAILURE' } }
  const checked = validateTrip(draft, req)
  if (!checked.ok) return { ok: false, error: { code: 'VALIDATION_FAILED', issues: checked.issues } }
  return { ok: true, draft }
}

const GENERIC_FAILURE = 'Noe gikk galt da vi lagde utkastet. Beskrivelsen din er lagret, så du kan prøve igjen.'
const FAILURE_TEXTS = {
  storage: 'Utkastet ble laget, men nettleseren fikk ikke lagret det. Frigjør plass i nettleseren eller prøv en annen nettleser. Beskrivelsen din er beholdt.',
  SAVE_FAILED: 'Utkastet ble laget, men vi fikk ikke lagret det. Beskrivelsen din er beholdt, så du kan prøve igjen.',
  VALIDATION_FAILED: 'KI-en klarte ikke å lage et utkast som holdt mål denne gangen. Beskrivelsen din er lagret, så du kan prøve igjen eller skrive den litt om.',
  AI_REFUSED: 'KI-en ville ikke lage en tur ut fra denne beskrivelsen. Skriv beskrivelsen om og prøv igjen.',
  LIMIT_REACHED: `Du har brukt opp de ${MAX_AI_DRAFTS_PER_USER} utkastene du kan lage foreløpig. Beskrivelsen din er lagret.`,
  AI_NOT_CONFIGURED: 'KI-en er ikke satt opp ennå. Kontakt den som drifter appen. Beskrivelsen din er lagret.',
  UNAUTHORIZED: 'Du må være logget inn som arrangør for å lage en tur. Logg inn på nytt. Beskrivelsen din er lagret.',
  INVALID_REQUEST: 'Noe i skjemaet ble ikke godtatt. Gå tilbake og sjekk feltene. Beskrivelsen din er lagret.',
  NETWORK_ERROR: 'Fikk ikke kontakt. Sjekk nettet og prøv igjen. Beskrivelsen din er lagret.',
}

/** Norsk tekst uten tekniske ord for en feilkode fra genereringen eller lagringen (Story 2.3, 2.4). */
export function generateFailureText(code) {
  return FAILURE_TEXTS[code] ?? GENERIC_FAILURE
}

/** Om «Prøv igjen» gir mening for feilkoden (ikke når nettleseren ikke kan lagre, eller skjemaet må endres). */
export function canRetryGenerate(code) {
  return !['storage', 'LIMIT_REACHED', 'INVALID_REQUEST', 'AI_NOT_CONFIGURED', 'UNAUTHORIZED'].includes(code)
}
