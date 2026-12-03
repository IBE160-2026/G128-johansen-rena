import { canPublish } from './publish.js'

/**
 * Publisering i live (Story 2.7), uten React og Supabase, så reglene kan testes (AD-1).
 */

/**
 * Om Publiser er aktiv, og hvilken forklaring som vises.
 * @param {{ draft: object, pending: boolean, status: '' | 'saving' | 'saved' | 'error' | 'gone', heldCount: number, publishing: boolean, published: boolean }} state
 * @returns {{ allowed: boolean, note: string }}
 */
export function livePublishState({ draft, pending, status, heldCount, publishing, published }) {
  const valid = canPublish(draft)
  const unsaved = pending || status === 'saving' || status === 'error' || status === 'gone' || heldCount > 0
  if (publishing) return { allowed: false, note: 'Publiserer …' }
  if (published) return { allowed: false, note: '' }
  if (valid && unsaved && status !== 'gone') return { allowed: false, note: 'Publiser blir tilgjengelig når alle endringer er lagret.' }
  return { allowed: valid && !unsaved, note: '' }
}

/**
 * Om alt i utkastet er lagret, slik `settle` i useDraftAutosave regner det: utkastet finnes, siste lagring
 * lyktes, ingen lagring pågår eller venter, og ingen felt er endret eller holdt tilbake.
 * @param {{ gone: boolean, failed: boolean, saving: boolean, waiting: boolean, patches: unknown[], held: unknown[] }} state
 */
export function isSettled({ gone, failed, saving, waiting, patches, held }) {
  return !gone && !failed && !saving && !waiting && patches.length === 0 && held.length === 0
}

/**
 * Lagrer det som venter, ber om bekreftelse og publiserer. Funksjonene sendes inn.
 * Resultatet er `published`, `cancelled`, `unsaved`, eller en feilkode fra publiseringen
 * (`ALREADY_PUBLISHED`, `NOT_FOUND`, `PUBLISH_FAILED`).
 * @param {{ settle: () => Promise<{ clean: boolean, draft: object }>, confirm: () => boolean, publish: (tripId: string) => Promise<{ ok: boolean, error?: { code: string } }> }} deps
 * @returns {Promise<'published' | 'cancelled' | 'unsaved' | 'ALREADY_PUBLISHED' | 'NOT_FOUND' | 'PUBLISH_FAILED'>}
 */
export async function runLivePublish({ settle, confirm, publish }) {
  const { clean, draft } = await settle()
  if (!clean || !canPublish(draft)) return 'unsaved'
  if (!confirm()) return 'cancelled'
  let result
  try { result = await publish(draft.trip.id) } catch { return 'PUBLISH_FAILED' }
  if (result?.ok) return 'published'
  const code = result?.error?.code
  return code === 'ALREADY_PUBLISHED' || code === 'NOT_FOUND' ? code : 'PUBLISH_FAILED'
}
