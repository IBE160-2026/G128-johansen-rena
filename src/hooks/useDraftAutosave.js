import { useCallback, useEffect, useRef, useState } from 'react'
import { applyPatches, draftChanges, heldById } from '../lib/draftSync.js'

const DELAY_MS = 700

/**
 * Autolagring av et utkast i live (Story 2.5). `initial` er utkastet slik det ligger i databasen. Endringer vises
 * med en gang, og etter en kort pause uten nye endringer sendes det som er endret (én patch per rad) med `save`.
 * Raske endringer i samme felt blir derfor ett kall. Felt databasen ville avvist, holdes tilbake (`held`).
 *
 * @param {object} initial
 * @param {(patches: object[]) => Promise<{ ok: boolean, saved: object[], error?: { code: string } }>} save
 * @returns {{ draft: object, update: (fn: (d: object) => object) => void, held: object, status: '' | 'saving' | 'saved' | 'error' | 'gone', retry: () => void }}
 */
export default function useDraftAutosave(initial, save, delay = DELAY_MS) {
  const [draft, setDraft] = useState(initial)
  const [held, setHeld] = useState({})
  const [status, setStatus] = useState('')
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

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    timer.current = null
    if (gone.current) return
    if (saving.current) { again.current = true; return }
    const { patches, held: kept } = draftChanges(baseRef.current, draftRef.current)
    if (mounted.current) setHeld(heldById(kept))
    if (!patches.length) return
    saving.current = true
    if (mounted.current) setStatus('saving')
    let result
    try { result = await saveRef.current(patches) } catch { result = { ok: false, saved: [], error: { code: 'SAVE_FAILED' } } }
    baseRef.current = applyPatches(baseRef.current, result.saved ?? [])
    saving.current = false
    failed.current = !result.ok
    if (result.error?.code === 'NOT_FOUND') { gone.current = true; again.current = false }
    const rest = draftChanges(baseRef.current, draftRef.current)
    // et lagnavn kan bli ledig først når et annet lag er lagret med nytt navn
    if (result.ok && rest.patches.length) again.current = true
    if (mounted.current) {
      setStatus(result.ok ? 'saved' : result.error?.code === 'NOT_FOUND' ? 'gone' : 'error')
      setHeld(heldById(rest.held))
    }
    if (again.current && !gone.current) { again.current = false; flush() }
  }, [])

  const update = useCallback((fn) => {
    if (gone.current) return // siden er skrivebeskyttet etter NOT_FOUND
    const next = fn(draftRef.current)
    if (next === draftRef.current) return
    draftRef.current = next
    setDraft(next)
    setHeld(heldById(draftChanges(baseRef.current, next).held)) // «Ikke lagret» vises med en gang
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
  }, [flush, delay])

  useEffect(() => {
    mounted.current = true
    // Advarer når siden lukkes med endringer som ikke er lagret (venter, lagres, feilet eller holdt tilbake)
    const unsent = () => {
      if (timer.current || saving.current || failed.current) return true
      const { patches, held: kept } = draftChanges(baseRef.current, draftRef.current)
      return patches.length > 0 || kept.length > 0
    }
    const warn = (e) => { if (unsent()) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      mounted.current = false
      if (timer.current && !gone.current) flush() // sender det som venter, når arrangøren går videre i appen
    }
  }, [flush])

  return { draft, update, held, status, retry: flush }
}
