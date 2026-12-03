// Cloudflare Turnstile (CAPTCHA) for innloggingen i live (CAPTCHA-storyen). Ingen npm-avhengighet: skriptet lastes
// fra challenges.cloudflare.com første gang widgeten trengs. Ren logikk: dokument og vindu sendes inn, så alt kan
// testes uten nettleser. Den hemmelige nøkkelen ligger bare i Supabase. Her finnes bare site key, som er offentlig.

export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export const TURNSTILE_TEXTS = {
  LOAD_FAILED: 'Fikk ikke lastet robotsjekken. Sjekk nettet og last siden på nytt.',
  WIDGET_FAILED: 'Robotsjekken virker ikke akkurat nå. Last siden på nytt, eller prøv en annen nettleser.',
}

/** Site key fra miljøet, eller tom streng. Tom betyr: ingen widget, og kallene går uten token. */
export function cleanSiteKey(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** Knappen er stengt bare når CAPTCHA er på (site key satt) og det ikke finnes et token. */
export function captchaBlocked(siteKey, token) {
  return Boolean(siteKey) && !token
}

/**
 * Om skjemaet på turens velkomstside trenger et token: arrangøren alltid (lenken), en deltaker bare uten økt
 * (en deltaker med økt logger ikke inn på nytt).
 */
export function captchaNeeded({ mode, userId }) {
  return mode === 'organizer' || !userId
}

/**
 * Valgene til `turnstile.render`. Token, utløp og feil går til callbacks. Ved utløp og feil finnes det ikke lenger
 * et gyldig token, så `onToken(null)` kalles. Ved feil får `onError` en norsk tekst, og callbacken gir `true`, så
 * Turnstile regner feilen som håndtert.
 */
export function widgetOptions({ siteKey, onToken, onError }) {
  return {
    sitekey: siteKey,
    language: 'nb',
    callback: (token) => onToken(token || null),
    'expired-callback': () => onToken(null),
    'timeout-callback': () => onToken(null),
    'error-callback': () => { onToken(null); onError?.(TURNSTILE_TEXTS.WIDGET_FAILED); return true },
  }
}

/**
 * Laster Turnstile-skriptet én gang og gir `window.turnstile`. Feiler lastingen, avvises løftet, og neste kall
 * prøver på nytt.
 */
export function createTurnstileLoader(getDoc = () => globalThis.document, getWin = () => globalThis.window) {
  let pending = null
  return function loadTurnstile() {
    const win = getWin()
    if (win?.turnstile) return Promise.resolve(win.turnstile)
    if (pending) return pending
    pending = new Promise((resolve, reject) => {
      const doc = getDoc()
      if (!doc) { reject(new Error('Ingen nettleser')); return }
      const script = doc.createElement('script')
      script.src = TURNSTILE_SCRIPT_URL
      script.async = true
      script.defer = true
      script.onload = () => (win?.turnstile ? resolve(win.turnstile) : reject(new Error('Turnstile mangler etter lasting')))
      script.onerror = () => reject(new Error('Fikk ikke lastet Turnstile'))
      doc.head.appendChild(script)
    }).catch((error) => {
      pending = null
      removeFailedScript(getDoc())
      throw error
    })
    return pending
  }
}

/** Fjerner et skript som ikke lastet, så neste forsøk legger inn et nytt. */
function removeFailedScript(doc) {
  const old = doc?.head?.querySelector?.(`script[src="${TURNSTILE_SCRIPT_URL}"]`)
  old?.remove?.()
}

export const loadTurnstile = createTurnstileLoader()
