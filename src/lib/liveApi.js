import { validateTrip } from './validate.js'
import { draftRows } from './draftRows.js'
import { saveDraftRows } from './draftSave.js'

/**
 * Live-delen av generering og lagring (Story 2.4). Klienten sendes inn, så funksjonene kan testes med falske
 * klienter. Bare api.js bruker dem og vet om appen er i demo eller live (AD-4).
 */

const abortError = () => new DOMException('Genereringen ble avbrutt.', 'AbortError')
const CONTENT_STEP_MS = 1500

/** Kaller Edge Function `generate-trip`. Gir `{ ok: true, draft }` eller `{ ok: false, error: { code, issues? } }`. */
export async function generateLiveWith(client, req, { signal, onStep, contentStepMs = CONTENT_STEP_MS } = {}) {
  if (signal?.aborted) throw abortError()
  onStep?.('plan')
  const timer = setTimeout(() => onStep?.('content'), contentStepMs) // Edge Function gir ingen fremdrift underveis
  let response
  try {
    response = await client.functions.invoke('generate-trip', { body: req, signal })
  } catch (error) {
    if (signal?.aborted) throw abortError()
    console.warn('generate-trip feilet', error)
    return { ok: false, error: { code: 'NETWORK_ERROR' } }
  } finally {
    clearTimeout(timer)
  }
  if (signal?.aborted) throw abortError()
  const { data, error } = response
  if (error) {
    let body = null
    try { body = await error.context?.json?.() } catch { body = null }
    if (body?.error?.code) return { ok: false, error: body.error }
    console.warn('generate-trip feilet', error)
    return { ok: false, error: { code: error.name === 'FunctionsFetchError' ? 'NETWORK_ERROR' : 'AI_FAILED' } }
  }
  if (!data?.ok) return { ok: false, error: data?.error?.code ? data.error : { code: 'AI_FAILED' } }
  onStep?.('check')
  return { ok: true, draft: data.draft }
}

const SLUG_ATTEMPTS = 3

/**
 * Validerer utkastet i klienten (AD-2) og lagrer det som tur med `status = 'draft'`. Er slugen opptatt (23505 ved
 * innsetting av turen), prøves en ny. Andre feil gir SAVE_FAILED uten nytt forsøk (turen er da slettet igjen).
 * @returns {Promise<{ ok: true, data: { id: string, slug: string } } | { ok: false, error: { code: string, issues?: object[] } }>}
 */
export async function saveDraftTripWith(client, draft, req, random = Math.random) {
  const checked = validateTrip(draft, req)
  if (!checked.ok) return { ok: false, error: { code: 'VALIDATION_FAILED', issues: checked.issues } }
  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const rows = draftRows(draft, req, { tripId: crypto.randomUUID(), random })
    const result = await saveDraftRows(client, rows)
    if (result.ok) return { ok: true, data: { id: rows.trip.id, slug: rows.trip.slug } }
    const slugTaken = result.stage === 'trips' && result.error?.code === '23505'
    if (!slugTaken) {
      console.warn('Lagring av utkastet feilet', result.stage, result.error)
      return { ok: false, error: { code: 'SAVE_FAILED' } }
    }
  }
  return { ok: false, error: { code: 'SAVE_FAILED' } }
}
