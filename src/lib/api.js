import { supabase } from './supabase.js'
import { validateImage } from './core.js'
import { applySignedUrls, pathsToSign } from './media.js'
import { generateDraft } from './generate.js'
import { regeneratePostWithRetry } from './aiRegenerate.js'
import { buildMockPost } from './mockAgent.js'
import { publishToDemo } from './publish.js'
import { seedDraft } from '../data/demo.js'
import { organizerTrips } from './auth.js'
import { generateLiveWith, loadDraftTripWith, regenerateLiveWith, sendMagicLinkWith, loadShareWith, publishTripWith, removeTripMemberWith, saveDraftChangesWith, saveDraftTripWith } from './liveApi.js'

// Demo-implementasjonen (lagring av prøveturen og publiserte turer i nettleseren) ligger i demoStore.js, men går via api.js (AD-4).
export { DEMO_DATA_KEY, DEMO_USER_KEY, clearDemoUser, dataKeyFor, listPublished, loadDemo, loadPublished, readDemoUser, resetDemo, resetTexts, saveDemo, writeDemoUser } from './demoStore.js'
export { canPublish } from './publish.js'

const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

/** Publiserer utkastet i demo (Story 2.7). Utkastet røres ikke. Live: se `publishDraftTrip`. */
export function publishDraft(storage, draft, request, now = new Date()) {
  return publishToDemo(storage, draft, request, { random: cryptoRandom, now })
}

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

// Kolonnene i trips som authenticated kan lese (kolonnevis grant). destination hentes via get_trip_destination.
const TRIP_COLUMNS = 'id,slug,name,description,start_date,end_date,announcement,destination_revealed,created_at,status,area,theme'

/**
 * Sender en magisk lenke til arrangøren (Story 2.1). `redirectTo` er adressen lenken sender brukeren tilbake til.
 * En ny adresse får en konto ved første innlogging, så lenge registrering er slått på i Supabase (åpen registrering fra 14. desember).
 * `captchaToken` er Turnstile-tokenet når CAPTCHA er på, ellers null.
 */
export async function sendMagicLink(email, redirectTo, captchaToken = null) {
  return sendMagicLinkWith(supabase, email, redirectTo, captchaToken)
}

/** Gjeldende økt, eller null. */
export async function getSession() {
  return unwrap(await supabase.auth.getSession()).session ?? null
}

/** Lytter på endringer i økten. Returnerer en funksjon som stopper lyttingen. */
export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session ?? null))
  return () => data.subscription.unsubscribe()
}

/** Logger ut. `{ scope: 'local' }` fjerner bare økten i nettleseren (brukes når utloggingen mot serveren feiler). */
export async function signOutUser(options) {
  const { error } = await supabase.auth.signOut(options)
  if (error) throw error
}

/** Turene der brukeren er arrangør (en trip_members-rad med role = 'organizer'), nyeste først. */
export async function listMyTrips(userId) {
  const rows = unwrap(await supabase.from('trip_members').select('role, trips(id,slug,name,start_date,end_date,status,created_at)').eq('user_id', userId).eq('role', 'organizer'))
  return organizerTrips(rows)
}

/**
 * Oppretter en tur (status draft). Klienten lager id selv og setter inn uten returning, fordi lesepolicyen
 * krever medlemskap. Arrangørraden lages av en trigger i databasen. Returnerer id-en.
 */
export async function createTrip(trip) {
  const id = crypto.randomUUID()
  unwrap(await supabase.from('trips').insert({ ...trip, id }))
  return id
}

/** Henter turen med gitt slug. Returnerer null når turen ikke finnes eller brukeren ikke er medlem (RLS). */
export async function loadTrip(userId, slug) {
  const tripRow = unwrap(await supabase.from('trips').select('id').eq('slug', slug).maybeSingle())
  if (!tripRow) return null
  const own = unwrap(await supabase.from('trip_members').select('*').eq('trip_id', tripRow.id).eq('user_id', userId).maybeSingle())
  if (!own) return null
  const tripId = tripRow.id
  const [trip, members, teams, program, checkpoints, submissions, photos] = await Promise.all([
    supabase.from('trips').select(TRIP_COLUMNS).eq('id', tripId).single(),
    supabase.from('trip_members').select('*').eq('trip_id', tripId),
    supabase.from('teams').select('*').eq('trip_id', tripId),
    supabase.from('program_items').select('*').eq('trip_id', tripId).order('event_date').order('start_time'),
    supabase.from('checkpoints').select('*').eq('trip_id', tripId).order('position'),
    supabase.from('submissions').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
    supabase.from('photos').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
  ])
  const visibleDestination = unwrap(await supabase.rpc('get_trip_destination', { p_trip: tripId }))
  const result = { trip: { ...unwrap(trip), destination: visibleDestination || 'Hemmelig' }, members: unwrap(members), teams: unwrap(teams), program: unwrap(program), checkpoints: unwrap(checkpoints), submissions: unwrap(submissions), photos: unwrap(photos) }
  const items = [...result.photos, ...result.submissions]
  const paths = pathsToSign(items, tripId)
  let signed = []
  if (paths.length) {
    try {
      const res = await supabase.storage.from('trip-media').createSignedUrls(paths, 3600)
      if (res.error) console.warn('Kunne ikke signere bilde-URL-er', res.error)
      signed = res.error ? [] : res.data
    } catch (e) { console.warn('Kunne ikke signere bilde-URL-er', e); signed = [] }
  }
  result.photos = applySignedUrls(result.photos, signed)
  result.submissions = applySignedUrls(result.submissions, signed)
  return { ...result, own }
}

export async function uploadPhoto(tripId, userId, file) {
  validateImage(file)
  const ext = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'jpg'
  const path = `${tripId}/${userId}/${crypto.randomUUID()}.${ext}`
  unwrap(await supabase.storage.from('trip-media').upload(path, file, { contentType: file.type, upsert: false }))
  return path
}

export async function createRecord(table, record) {
  return unwrap(await supabase.from(table).insert(record).select().single())
}

export async function changeRecord(table, id, patch) {
  const query = supabase.from(table).update(patch).eq('id', id)
  if (table === 'trips') {
    return unwrap(await query.select(TRIP_COLUMNS).single())
  }
  return unwrap(await query.select().single())
}

export async function removeRecord(table, id) {
  return unwrap(await supabase.from(table).delete().eq('id', id))
}

/** Arrangøren fjerner en deltaker fra turen (live). Se `removeTripMemberWith` i liveApi.js. */
export function removeTripMember(memberId) {
  return removeTripMemberWith(supabase, memberId)
}

export { GENERATE_STEPS } from './generate.js'

/**
 * Lager et utkast fra en TripRequest. Demo: mock-agenten (Story 2.3, `generateDraft` i generate.js).
 * Live: Edge Function `generate-trip` (Story 2.4, se liveApi.js). Lagrer ingenting.
 * Feil gis som `{ ok: false, error: { code, issues? } }`. Avbrutt `signal` gir en AbortError.
 */
export function generateTrip(req, options = {}) {
  if (!supabase) return generateDraft(req, seedDraft, options)
  return generateLiveWith(supabase, req, options)
}

/** Hvor mange forslag demo har gitt per post, så neste klikk gir neste faste forslag (Story 6.1). */
const demoSuggestions = new Map()
const DEMO_SUGGESTION_MS = 400

function demoWait(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => new DOMException('Forslaget ble avbrutt.', 'AbortError')
    if (signal?.aborted) return reject(abort())
    const onAbort = () => { clearTimeout(timer); reject(abort()) }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Nytt KI-forslag for én post i utkastet (Story 6.1, AD-12): `{ kind: 'post', id, instruction, draft, signal }`.
 * Demo: mock-agenten med faste forslag per post, uten grense og uten nøkler (SM-8). Neste klikk gir neste forslag.
 * Live: Edge Function `regenerate-part` (se liveApi.js). Begge kontrollerer forslaget for bare denne posten, og
 * ingen av dem lagrer noe. Gir `{ ok: true, post }` (samme `id`) eller `{ ok: false, error: { code, issues? } }`.
 */
export async function regenerate({ kind, id, instruction, draft, signal } = {}) {
  if (supabase) return regenerateLiveWith(supabase, { kind, id, instruction, draft, signal })
  await demoWait(DEMO_SUGGESTION_MS, signal)
  const result = await regeneratePostWithRetry({ kind, id, instruction, draft }, async () => {
    const n = demoSuggestions.get(id) ?? 0
    demoSuggestions.set(id, n + 1)
    return buildMockPost(draft, id, seedDraft, n)
  })
  if (!result.ok) return { ok: false, error: result.error }
  return { ok: true, post: result.post }
}

/** Lagrer et validert utkast som en tur med `status = 'draft'` (Story 2.4, live). Se `saveDraftTripWith` i liveApi.js. */
export function saveDraftTrip(draft, req) {
  return saveDraftTripWith(supabase, draft, req, cryptoRandom)
}

/** Henter et utkast fra databasen som TripDraft (Story 2.5, live). Se `loadDraftTripWith` i liveApi.js. */
export function loadDraftTrip(slug) {
  return loadDraftTripWith(supabase, slug)
}

/** Lagrer endringer i utkastet per rad (Story 2.5, live). Patchene kommer fra `draftChanges` i draftSync.js. */
export function saveDraftChanges(patches) {
  return saveDraftChangesWith(supabase, patches)
}

/** Publiserer et lagret utkast i live (Story 2.7). Databasen lager turkoden (RPC `publish_trip`). Se `publishTripWith` i liveApi.js. */
export function publishDraftTrip(tripId) {
  return publishTripWith(supabase, tripId)
}

/** Turen og turkoden til delingssiden i live (Story 2.7). Bare for turens arrangør. Se `loadShareWith` i liveApi.js. */
export function loadShare(slug) {
  return loadShareWith(supabase, slug)
}
