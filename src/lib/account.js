// Rene hjelpere for kontovinduet i Shell og lenken til delingssiden i Admin (funn 4 og 5 fra Oslo-testen 9. desember).
// Ingen avhengigheter til React, Supabase eller nettleseren.

/** Teksten når utloggingen feiler. Vinduet blir stående, så man kan prøve igjen. */
export const LOGOUT_ERROR = 'Du ble ikke logget ut. Prøv igjen om litt.'

/**
 * Er brukeren en anonym deltaker i live? Bare da kan identiteten ikke hentes tilbake etter utlogging.
 * I demo finnes ingen økt, og en e-postbruker kan logge inn igjen.
 * @param {{ demoMode: boolean, user?: { is_anonymous?: boolean } | null }} input
 */
export function isAnonymousUser({ demoMode, user }) {
  return !demoMode && user?.is_anonymous === true
}

/**
 * Tekstene i kontovinduet. En anonym deltaker får en advarsel og må bekrefte med «Logg ut likevel».
 * @param {{ isAnonymous: boolean, name?: string | null }} input
 * @returns {{ warning: string | null, confirm: string }}
 */
export function accountTexts({ isAnonymous, name }) {
  if (!isAnonymous) return { warning: null, confirm: 'Logg ut' }
  const who = String(name ?? '').trim()
  return {
    warning: `Logger du ut, kan du ikke komme tilbake som ${who || 'samme deltaker'}. Neste gang blir du med som ny deltaker.`,
    confirm: 'Logg ut likevel',
  }
}

/**
 * Kjører utloggingen fra kontovinduet. Feiler `signOut` (også synkront), gis feilen tilbake i stedet for å kastes,
 * så vinduet kan bli stående og vise `LOGOUT_ERROR`.
 * @param {() => Promise<void> | void} signOut
 * @returns {Promise<{ ok: true } | { ok: false, error: unknown }>}
 */
export async function runLogout(signOut) {
  try {
    await signOut()
    return { ok: true }
  } catch (error) {
    return { ok: false, error }
  }
}

/**
 * Skal Admin vise lenken «Del turen (QR-kode)»? Bare når `/del` finner turen, og den finner bare publiserte turer.
 * I live avgjør `trip.status` (Admin kan åpnes for et utkast). I demo avgjør `loadPublished`, og prøveturen er aldri publisert.
 * @param {{ demoMode: boolean, trip?: { status?: string } | null, published?: object | null }} input
 */
export function showShareLink({ demoMode, trip, published }) {
  return demoMode ? Boolean(published) : trip?.status === 'published'
}
