import { useCallback, useEffect, useRef, useState } from 'react'
import { applyPatches, draftChanges, heldById, trackUnconfirmed } from '../lib/draftSync.js'
import { isSettled } from '../lib/livePublish.js'

const DELAY_MS = 700

/**
 * Autolagring av et utkast i live (Story 2.5). `initial` er utkastet slik det ligger i databasen. Endringer vises
 * med en gang, og etter en kort pause uten nye endringer sendes det som er endret (én patch per rad) med `save`.
 * Raske endringer i samme felt blir derfor ett kall. Felt databasen ville avvist, holdes tilbake (`held`). Nye rader
 * (programposter og poster) sendes som insert når alle feltene er gyldige, og fjernede rader som delete.
 *
 * @param {object} initial
 * @param {(patches: object[]) => Promise<{ ok: boolean, saved: object[], error?: { code: string } }>} save
 * @returns {{ draft: object, update: (fn: (d: object) => object) => void, held: object, status: '' | 'saving' | 'saved' | 'error' | 'gone', pending: boolean, retry: () => Promise<void>, settle: () => Promise<{ clean: boolean, draft: object }> }}
 */
export default function useDraftAutosave(initial, save, delay = DELAY_MS) {
  const [draft, setDraft] = useState(initial)
  const [held, setHeld] = useState({})
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false) // en endring venter på pausen før den sendes
  const draftRef = useRef(initial)
  const baseRef = useRef(initial) // det databasen har, så vidt vi vet
  const timer = useRef(null)
  const saving = useRef(false)
  const again = useRef(false)
  const mounted = useRef(true)
  const gone = useRef(false) // utkastet finnes ikke lenger eller er utilgjengelig: ingen flere lagringer
  const failed = useRef(false)
  const saveRef = useRef(save)
  saveRef.current = save
  // Nye rader som er sendt uten at svaret kom fram (id → tabell). Fjernes de før de er bekreftet, sendes en delete.
  const unconfirmed = useRef(new Map())
  const changes = useCallback(() => draftChanges(baseRef.current, draftRef.current, unconfirmed.current), [])

  const running = useRef(Promise.resolve()) // lagringen som pågår, med eventuelle nye runder etter den

  /** Sender det som er endret. Promiset løses når lagringen (og nye runder den utløser) er ferdig. */
  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = null
    if (mounted.current) setPending(false)
    if (gone.current) return Promise.resolve()
    if (saving.current) { again.current = true; return running.current }
    const { patches, held: kept } = changes()
    if (mounted.current) setHeld(heldById(kept))
    if (!patches.length) {
      // alt er som i databasen (for eksempel en endring som ble angret etter en feilet lagring)
      if (failed.current) { failed.current = false; if (mounted.current) setStatus('saved') }
      return Promise.resolve()
    }
    saving.current = true
    if (mounted.current) setStatus('saving')
    running.current = (async () => {
      let result
      try { result = await saveRef.current(patches) } catch { result = { ok: false, saved: [], error: { code: 'SAVE_FAILED' } } }
      const savedList = result.saved ?? []
      baseRef.current = applyPatches(baseRef.current, savedList)
      unconfirmed.current = trackUnconfirmed(unconfirmed.current, patches, savedList)
      saving.current = false
      failed.current = !result.ok
      if (result.error?.code === 'NOT_FOUND') { gone.current = true; again.current = false }
      const rest = changes()
      // et lagnavn kan bli ledig først når et annet lag er lagret med nytt navn
      if (result.ok && rest.patches.length) again.current = true
      if (mounted.current) {
        setStatus(result.ok ? 'saved' : result.error?.code === 'NOT_FOUND' ? 'gone' : 'error')
        setHeld(heldById(rest.held))
      }
      if (again.current && !gone.current) { again.current = false; await flush() }
    })()
    return running.current
  }, [changes])

  /**
   * Sender ventende endringer med en gang og venter til lagringen er ferdig (Story 2.7, før publisering).
   * `clean` er sann når alt i utkastet er lagret: ingenting venter, lagres, har feilet eller holdes tilbake.
   * @returns {Promise<{ clean: boolean, draft: object }>}
   */
  const settle = useCallback(async () => {
    await flush()
    const { patches, held: kept } = changes()
    const clean = isSettled({ gone: gone.current, failed: failed.current, saving: saving.current, waiting: !!timer.current, patches, held: kept })
    return { clean, draft: draftRef.current }
  }, [flush, changes])

  const update = useCallback((fn) => {
    if (gone.current) return // siden er skrivebeskyttet etter NOT_FOUND
    const next = fn(draftRef.current)
    if (next === draftRef.current) return
    draftRef.current = next
    setDraft(next)
    setHeld(heldById(changes().held)) // «Ikke lagret» vises med en gang
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
    setPending(true)
  }, [flush, delay])

  useEffect(() => {
    mounted.current = true
    // Advarer når siden lukkes med endringer som ikke er lagret (venter, lagres, feilet eller holdt tilbake)
    const unsent = () => {
      if (timer.current || saving.current || failed.current) return true
      const { patches, held: kept } = changes()
      return patches.length > 0 || kept.length > 0
    }
    const warn = (e) => { if (unsent()) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      mounted.current = false
      if (timer.current && !gone.current) flush() // sender det som venter, når arrangøren går videre i appen
    }
  }, [flush, changes])

  return { draft, update, held, status, pending, retry: flush, settle }
}
