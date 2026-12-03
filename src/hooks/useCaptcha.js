import { useCallback, useRef, useState } from 'react'
import { captchaBlocked, cleanSiteKey } from '../lib/turnstile.js'

// Site key for Turnstile (offentlig). Tom betyr ingen CAPTCHA: ingen widget, og kallene går uten token.
const SITE_KEY = cleanSiteKey(import.meta.env.VITE_TURNSTILE_SITE_KEY)

/**
 * Tilstanden til Turnstile i et live-skjema (CAPTCHA-storyen). `widget` spres inn i `<Turnstile>`. `reset()` kalles
 * etter hvert kall til Supabase, fordi et token bare kan brukes én gang.
 * @returns {{ siteKey: string, token: string | null, blocked: boolean, loadError: string, widget: object, reset: () => void }}
 */
export default function useCaptcha() {
  const [token, setToken] = useState(null)
  const [loadError, setLoadError] = useState('')
  const ref = useRef(null)
  // Et nytt token betyr at widgeten virker, så en gammel feilmelding fjernes.
  const onToken = useCallback((next) => {
    if (next) setLoadError('')
    setToken(next)
  }, [])
  const reset = useCallback(() => {
    setToken(null)
    ref.current?.reset()
  }, [])
  return {
    siteKey: SITE_KEY,
    token,
    blocked: captchaBlocked(SITE_KEY, token),
    loadError,
    widget: { siteKey: SITE_KEY, onToken, onError: setLoadError, ref },
    reset,
  }
}
