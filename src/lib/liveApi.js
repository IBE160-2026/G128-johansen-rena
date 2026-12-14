import { validateTrip } from './validate.js'
import { draftRows } from './draftRows.js'
import { saveDraftRows } from './draftSave.js'
import { REMOVE_TEXTS } from './teams.js'

/**
 * Live-delen av generering og lagring (Story 2.4). Klienten sendes inn, så funksjonene kan testes med falske
 * klienter. Bare api.js bruker dem og vet om appen er i demo eller live (AD-4).
 */

/**
 * Arrangøren fjerner en deltaker fra turen (members_delete: bare turens arrangør, bare role = 'participant').
 * RLS gir ingen feil når raden ikke kan slettes, bare 0 rader, så `.select('id')` viser om noe ble slettet.
 */
export async function removeTripMemberWith(client, memberId) {
  const { data, error } = await client.from('trip_members').delete().eq('id', memberId).select('id')
  if (error) throw error
  if (!data?.length) throw new Error(REMOVE_TEXTS.GONE)
}

/**
 * Sender en magisk lenke (Story 2.1). En ny adresse får en konto ved første innlogging (åpen registrering fra 14. desember, se README). Robotsjekken og grensen på 10 utkast per konto holder kostnaden nede.
 * `redirectTo` er adressen lenken sender brukeren tilbake til. `captchaToken` (Turnstile) sendes med når det finnes.
 */
export async function sendMagicLinkWith(client, email, redirectTo, captchaToken = null) {
  const options = { shouldCreateUser: true, emailRedirectTo: redirectTo, ...(captchaToken ? { captchaToken } : {}) }
  const { error } = await client.auth.signInWithOtp({ email: String(email).trim(), options })
  if (error) throw error
}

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

const regenerateAbort = () => new DOMException('Forslaget ble avbrutt.', 'AbortError')

/**
 * Kaller Edge Function `regenerate-part` for et nytt forslag til én post (Story 6.1, AD-12). Sender bare
 * `{ kind, id, instruction, draft }`. Gir `{ ok: true, post }` eller `{ ok: false, error: { code, issues? } }`.
 * Feilstatus leses fra svaret (`error.context.json()`), og et kall som ikke kommer fram, gir NETWORK_ERROR.
 * Avbrutt `signal` gir en AbortError.
 */
export async function regenerateLiveWith(client, { kind, id, instruction, draft, signal } = {}) {
  if (signal?.aborted) throw regenerateAbort()
  let response
  try {
    response = await client.functions.invoke('regenerate-part', { body: { kind, id, instruction, draft }, signal })
  } catch (error) {
    if (signal?.aborted) throw regenerateAbort()
    console.warn('regenerate-part feilet', error)
    return { ok: false, error: { code: 'NETWORK_ERROR' } }
  }
  if (signal?.aborted) throw regenerateAbort()
  const { data, error } = response
  if (error) {
    let body = null
    try { body = await error.context?.json?.() } catch { body = null }
    if (body?.error?.code) return { ok: false, error: body.error }
    console.warn('regenerate-part feilet', error)
    return { ok: false, error: { code: error.name === 'FunctionsFetchError' ? 'NETWORK_ERROR' : 'AI_FAILED' } }
  }
  if (!data?.ok || data.post === null || typeof data.post !== 'object') return { ok: false, error: data?.error?.code ? data.error : { code: 'AI_FAILED' } }
  return { ok: true, post: data.post }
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

// Kolonnene i trips som authenticated kan lese (kolonnevis grant). destination hentes via get_trip_destination.
export const DRAFT_TRIP_COLUMNS = 'id,slug,name,description,start_date,end_date,announcement,destination_revealed,created_at,status,area,theme'
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const validArea = (a) => isObject(a) && isObject(a.center) && Number.isFinite(a.center.lat) && Number.isFinite(a.center.lng) && Number.isFinite(a.radius_m)

/** Radene fra databasen som en TripDraft (Story 2.5 live). Ren. Postgres gir `time` som TT:MM:SS. */
export function draftFromRows(trip, destination, program, checkpoints, teams) {
  const { theme, ...rest } = trip
  return {
    trip: { ...rest, destination: destination ?? undefined, ...(isObject(theme) ? { theme } : {}) }, // tema null betyr «ikke valgt»
    program_items: program.map((p) => ({ id: p.id, event_date: p.event_date, start_time: typeof p.start_time === 'string' ? p.start_time.slice(0, 5) : p.start_time, title: p.title, description: p.description ?? '' })),
    checkpoints: checkpoints.map((c) => ({ id: c.id, title: c.title, description: c.description, points: c.points, latitude: c.latitude, longitude: c.longitude, radius_m: c.radius_m, requires_location: c.requires_location, status: c.status, position: c.position })),
    teams: teams.map((t) => ({ id: t.id, name: t.name, emoji: t.emoji, color: t.color ?? null })),
  }
}

/**
 * Henter utkastet med gitt slug som TripDraft (Story 2.5 live). Bare turer med `status = 'draft'` der brukeren
 * er arrangør: ellers NOT_FOUND (RLS gir ingen rad til andre). Nettfeil og andre feil gir LOAD_FAILED.
 * @returns {Promise<{ ok: true, data: object } | { ok: false, error: { code: 'NOT_FOUND' | 'LOAD_FAILED' } }>}
 */
export async function loadDraftTripWith(client, slug) {
  try {
    const { data: auth, error: authError } = await client.auth.getSession()
    if (authError) throw authError
    const userId = auth?.session?.user?.id
    if (!userId) return { ok: false, error: { code: 'NOT_FOUND' } }
    const tripRes = await client.from('trips').select(DRAFT_TRIP_COLUMNS).eq('slug', slug).eq('status', 'draft').maybeSingle()
    if (tripRes.error) throw tripRes.error
    const trip = tripRes.data
    if (!trip) return { ok: false, error: { code: 'NOT_FOUND' } }
    const own = await client.from('trip_members').select('id').eq('trip_id', trip.id).eq('user_id', userId).eq('role', 'organizer').maybeSingle()
    if (own.error) throw own.error
    if (!own.data) return { ok: false, error: { code: 'NOT_FOUND' } }
    if (!validArea(trip.area)) return { ok: false, error: { code: 'NOT_FOUND' } } // visningen trenger et område
    const [program, checkpoints, teams, destination] = await Promise.all([
      client.from('program_items').select('id,event_date,start_time,title,description').eq('trip_id', trip.id).order('event_date').order('start_time'),
      client.from('checkpoints').select('id,title,description,points,latitude,longitude,radius_m,requires_location,status,position').eq('trip_id', trip.id).order('position'),
      client.from('teams').select('id,name,emoji,color').eq('trip_id', trip.id).order('color').order('id'),
      client.rpc('get_trip_destination', { p_trip: trip.id }),
    ])
    for (const res of [program, checkpoints, teams]) if (res.error) throw res.error
    if (destination.error) console.warn('Henting av destinasjonen feilet', destination.error)
    return { ok: true, data: draftFromRows(trip, destination.error ? null : destination.data, program.data ?? [], checkpoints.data ?? [], teams.data ?? []) }
  } catch (error) {
    console.warn('Henting av utkastet feilet', error)
    return { ok: false, error: { code: 'LOAD_FAILED' } }
  }
}

const OP_ORDER = { delete: 0, insert: 1 } // oppdateringer sist
const GONE_CODES = ['42501', '23503']

/** Ett kall per patch. Gir `{ data, error }` fra Supabase. */
function sendPatch(client, p) {
  const table = client.from(p.table)
  if (p.op === 'delete') return table.delete().eq('id', p.id).select('id')
  // Upsert på id: kom svaret på en innsetting aldri fram, lager «Prøv igjen» ikke en feil, og raden får de nyeste verdiene
  if (p.op === 'insert') return table.upsert({ ...p.row, id: p.id }, { onConflict: 'id' }).select('id')
  return table.update(p.patch).eq('id', p.id).select('id')
}

/**
 * Lagrer patcher fra `draftChanges` (én skriving per rad, AD-17, siste skriving vinner), i rekkefølgen delete, insert,
 * oppdatering. Insert og oppdatering må treffe nøyaktig én rad: RLS gir null rader uten feil når brukeren ikke er
 * arrangør. En insert som avvises av RLS (42501) eller fremmednøkkelen til turen (23503), gir NOT_FOUND. En delete som
 * treffer null rader, regnes som lagret (raden er allerede borte, eller et nytt forsøk).
 * Radene lagres etter tur, så et lagnavn som byttes, er ledig når neste rad lagres. NOT_FOUND går foran SAVE_FAILED
 * (utkastet er borte eller utilgjengelig).
 * @param {Array<{ op?: 'insert' | 'delete', table: string, id: string, patch?: object, row?: object }>} patches
 * @returns {Promise<{ ok: true, saved: object[] } | { ok: false, saved: object[], error: { code: 'SAVE_FAILED' | 'NOT_FOUND' } }>}
 */
export async function saveDraftChangesWith(client, patches) {
  const saved = []
  const failures = new Set()
  const ordered = [...patches].sort((a, b) => (OP_ORDER[a.op] ?? 2) - (OP_ORDER[b.op] ?? 2))
  for (const p of ordered) {
    try {
      const { data, error } = await sendPatch(client, p)
      if (error) {
        console.warn('Lagring feilet', p.table, error)
        // en insert som RLS (42501) eller fremmednøkkelen til turen (23503) avviser: utkastet er borte eller utilgjengelig
        failures.add(p.op === 'insert' && GONE_CODES.includes(error.code) ? 'NOT_FOUND' : 'SAVE_FAILED')
      }
      else if (p.op === 'delete' || (Array.isArray(data) && data.length === 1)) saved.push(p)
      else failures.add('NOT_FOUND')
    } catch (error) {
      console.warn('Lagring feilet', p.table, error)
      failures.add('SAVE_FAILED')
    }
  }
  if (!failures.size) return { ok: true, saved }
  return { ok: false, saved, error: { code: failures.has('NOT_FOUND') ? 'NOT_FOUND' : 'SAVE_FAILED' } }
}

const PUBLISH_CODES = ['NOT_FOUND', 'ALREADY_PUBLISHED']

/**
 * Publiserer utkastet med RPC-en `publish_trip` (Story 2.7 live). Databasen lager turkoden, lagrer hashen og setter
 * `status = 'published'`. Feil fra RPC-en er `NOT_FOUND` (ingen tur, eller ikke arrangør) og `ALREADY_PUBLISHED`.
 * Nettfeil og andre feil gir PUBLISH_FAILED.
 * @returns {Promise<{ ok: true, data: { code: string } } | { ok: false, error: { code: 'NOT_FOUND' | 'ALREADY_PUBLISHED' | 'PUBLISH_FAILED' } }>}
 */
export async function publishTripWith(client, tripId) {
  try {
    const { data, error } = await client.rpc('publish_trip', { p_trip: tripId })
    if (error) {
      if (PUBLISH_CODES.includes(error.message)) return { ok: false, error: { code: error.message } }
      throw error
    }
    if (typeof data !== 'string' || !data) throw new Error('publish_trip ga ingen kode')
    return { ok: true, data: { code: data } }
  } catch (error) {
    console.warn('Publisering feilet', error)
    return { ok: false, error: { code: 'PUBLISH_FAILED' } }
  }
}

/**
 * Henter det delingssiden trenger (Story 2.7 live): en publisert tur der brukeren er arrangør, og turkoden fra
 * `get_join_code`. Ikke innlogget, ikke arrangør, ikke publisert eller uten kode gir NOT_FOUND. Andre feil gir LOAD_FAILED.
 * @returns {Promise<{ ok: true, data: { trip: { id: string, slug: string, name: string, destination_revealed: boolean }, code: string } } | { ok: false, error: { code: 'NOT_FOUND' | 'LOAD_FAILED' } }>}
 */
export async function loadShareWith(client, slug) {
  try {
    const { data: auth, error: authError } = await client.auth.getSession()
    if (authError) throw authError
    const user = auth?.session?.user
    if (!user?.id || user.is_anonymous) return { ok: false, error: { code: 'NOT_FOUND' } }
    const tripRes = await client.from('trips').select('id,slug,name,destination_revealed').eq('slug', slug).eq('status', 'published').maybeSingle()
    if (tripRes.error) throw tripRes.error
    const trip = tripRes.data
    if (!trip) return { ok: false, error: { code: 'NOT_FOUND' } }
    const own = await client.from('trip_members').select('id').eq('trip_id', trip.id).eq('user_id', user.id).eq('role', 'organizer').maybeSingle()
    if (own.error) throw own.error
    if (!own.data) return { ok: false, error: { code: 'NOT_FOUND' } }
    const { data: code, error } = await client.rpc('get_join_code', { p_trip: trip.id })
    if (error) {
      if (error.message === 'NOT_FOUND') return { ok: false, error: { code: 'NOT_FOUND' } }
      throw error
    }
    if (typeof code !== 'string' || !code) return { ok: false, error: { code: 'NOT_FOUND' } }
    return { ok: true, data: { trip: { id: trip.id, slug: trip.slug, name: trip.name, destination_revealed: trip.destination_revealed === true }, code } }
  } catch (error) {
    console.warn('Henting av delingssiden feilet', error)
    return { ok: false, error: { code: 'LOAD_FAILED' } }
  }
}
