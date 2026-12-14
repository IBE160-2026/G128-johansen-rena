// Ren: velger hvilke lagringsstier som skal signeres, og legger signerte URL-er på bildene (AD-11).

function list(items) {
  return Array.isArray(items) ? items.filter((item) => item && typeof item === 'object') : []
}

function belongsToTrip(path, tripId) {
  return typeof path === 'string' && path !== '' && typeof tripId === 'string' && tripId !== '' && path.startsWith(`${tripId}/`) && !path.split('/').includes('..')
}

/** Unike storage_path som hører til turen. */
export function pathsToSign(items, tripId) {
  const paths = new Set()
  for (const item of list(items)) {
    if (belongsToTrip(item.storage_path, tripId)) paths.add(item.storage_path)
  }
  return [...paths]
}

/** Legger url på hvert element fra svarradene { path, signedUrl, error }. Elementer uten storage_path beholder url. */
export function applySignedUrls(items, signed) {
  const urls = new Map()
  for (const row of list(signed)) {
    if (typeof row.path === 'string' && !row.error && typeof row.signedUrl === 'string' && row.signedUrl) urls.set(row.path, row.signedUrl)
  }
  return list(items).map((item) => {
    if (!item.storage_path) return item
    return { ...item, url: urls.get(item.storage_path) ?? null }
  })
}

/**
 * Adressen et åpent bildevindu skal vise: den som står på bildet eller innsendingen i turen nå, så en ny henting
 * (nye signerte adresser) også når vinduet. Finnes ikke elementet lenger, eller mangler det adresse, brukes adressen
 * vinduet ble åpnet med.
 */
export function freshUrl(items, id, fallback) {
  const item = Array.isArray(items) ? items.find((entry) => entry?.id === id) : null
  return item?.url ?? fallback ?? null
}

/** Signerte bildeadresser varer en time (api.js). Etter 50 minutter regnes de som snart utløpt. */
export const MEDIA_REFRESH_AFTER_MS = 50 * 60 * 1000

/**
 * Om turen skal hentes på nytt fordi et bilde ikke lastet. Bare når turen ble signert for minst 50 minutter siden,
 * så et bilde som er slettet for godt ikke gir ny henting igjen og igjen. Uten tidspunkt: nei.
 */
export function mediaNeedsRefresh(signedAt, now) {
  if (typeof signedAt !== 'number' || !Number.isFinite(signedAt) || typeof now !== 'number' || !Number.isFinite(now)) return false
  return now - signedAt >= MEDIA_REFRESH_AFTER_MS
}

/**
 * Porten for ny henting når et bilde ikke lastet. `signed(at)` kalles hver gang turen er hentet (og adressene signert).
 * `claim(now)` sier ja bare når `mediaNeedsRefresh` gjør det og ingen henting pågår, så mange bilder som feiler samtidig
 * gir én henting, og et bilde som er slettet for godt ikke gir ny henting igjen og igjen. `settle()` kalles når hentingen
 * er ferdig. Feilet den, er tidspunktet uendret, så neste bilde som feiler, kan prøve igjen.
 */
export function createMediaRefreshGate() {
  let signedAt = null
  let pending = false
  return {
    signed(at) { signedAt = at; pending = false },
    claim(now) {
      if (pending || !mediaNeedsRefresh(signedAt, now)) return false
      pending = true
      return true
    },
    settle() { pending = false },
  }
}
