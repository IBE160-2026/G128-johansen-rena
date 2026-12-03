import { useEffect, useImperativeHandle, useRef } from 'react'
import { TURNSTILE_TEXTS, loadTurnstile, widgetOptions } from '../lib/turnstile.js'

/**
 * Turnstile-widgeten (CAPTCHA) i live-skjemaene. Gir token via `onToken` (null ved utløp og feil) og feilmelding via
 * `onError` når skriptet ikke lastes eller widgeten feiler. `ref.current.reset()` nullstiller widgeten etter hvert kall, fordi et token
 * bare kan brukes én gang. Uten `siteKey` vises ingenting.
 * @param {{ siteKey: string, onToken: (token: string | null) => void, onError?: (message: string) => void, ref?: object }} props
 */
export default function Turnstile({ siteKey, onToken, onError, ref }) {
  const boxRef = useRef(null)
  const widgetRef = useRef(null)
  const apiRef = useRef(null)
  const callbacks = useRef({ onToken, onError })
  useEffect(() => { callbacks.current = { onToken, onError } }, [onToken, onError])

  useImperativeHandle(ref, () => ({
    reset() {
      callbacks.current.onToken?.(null)
      if (apiRef.current && widgetRef.current != null) {
        try { apiRef.current.reset(widgetRef.current) } catch { /* widgeten er borte */ }
      }
    },
  }), [])

  useEffect(() => {
    if (!siteKey) return undefined
    let active = true
    loadTurnstile()
      .then((api) => {
        if (!active || !boxRef.current) return
        apiRef.current = api
        widgetRef.current = api.render(boxRef.current, widgetOptions({
          siteKey,
          onToken: (token) => callbacks.current.onToken?.(token),
          onError: (message) => callbacks.current.onError?.(message),
        }))
      })
      .catch(() => { if (active) callbacks.current.onError?.(TURNSTILE_TEXTS.LOAD_FAILED) })
    return () => {
      active = false
      if (apiRef.current && widgetRef.current != null) {
        try { apiRef.current.remove(widgetRef.current) } catch { /* allerede fjernet */ }
      }
      widgetRef.current = null
      callbacks.current.onToken?.(null) // et token fra en widget som er borte, skal ikke brukes
    }
  }, [siteKey])

  if (!siteKey) return null
  return <div className="turnstile" ref={boxRef}/>
}
