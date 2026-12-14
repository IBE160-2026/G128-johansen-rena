import { destinationLeakIssues, draftTextIssues, validateTrip, MAX_POSTS, THEME_ACCENTS, THEME_ICONS, TEXT_LIMITS } from './validate.js'

/**
 * Ren redigering av utkastet (Story 2.5, AD-1). Ingen sideeffekter, ingen avhengigheter utenom validate.js.
 * Alle funksjoner gir et nytt utkast, eller det samme objektet når inputen er ugyldig.
 */

export const SECTIONS = ['program_items', 'checkpoints', 'teams']

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)

/**
 * Bytter ut bare elementet med gitt id i `section`. Andre elementer beholdes som de samme objektene.
 * Ukjent seksjon, ukjent id eller ugyldig patch gir det samme utkastet.
 */
export function updateElement(draft, section, id, patch) {
  if (!isObject(draft) || !SECTIONS.includes(section) || !isObject(patch)) return draft
  const list = draft[section]
  if (!Array.isArray(list)) return draft
  const index = list.findIndex((el) => isObject(el) && el.id === id)
  if (index < 0) return draft
  const { id: _ignored, ...fields } = patch // id kan ikke endres
  const next = list.map((el, i) => (i === index ? { ...el, ...fields } : el))
  return { ...draft, [section]: next }
}

/** Høyst så mange programposter kan legges til i utkastet (poster: `MAX_POSTS`). */
export const MAX_PROGRAM_ITEMS = 100

const DAY_MS = 24 * 60 * 60 * 1000
const DATE = /^\d{4}-\d{2}-\d{2}$/
const toUtc = (value) => { const [y, m, d] = value.split('-').map(Number); return Date.UTC(y, m - 1, d) }

/** Første dato i turens periode uten programposter, ellers startdatoen. */
function freeProgramDate(trip, items) {
  const start = trip.start_date
  const end = trip.end_date
  if (typeof start !== 'string' || typeof end !== 'string' || !DATE.test(start) || !DATE.test(end) || end < start) return start
  const used = new Set(items.filter(isObject).map((item) => item.event_date))
  for (let t = toUtc(start), n = 0; t <= toUtc(end) && n <= 366; t += DAY_MS, n += 1) {
    const date = new Date(t).toISOString().slice(0, 10)
    if (!used.has(date)) return date
  }
  return start
}

/**
 * Legger til en blank programpost nederst (funn 2 fra Oslo-testen): kl. 12:00 på første dato uten programposter.
 * Id sendes inn. Ved grensen (`MAX_PROGRAM_ITEMS`), en id som er i bruk eller ugyldig input er utkastet uendret.
 */
export function addProgramItem(draft, id) {
  if (!isObject(draft) || !isObject(draft.trip) || !Array.isArray(draft.program_items) || typeof id !== 'string' || !id) return draft
  const list = draft.program_items
  if (list.length >= MAX_PROGRAM_ITEMS || list.some((el) => isObject(el) && el.id === id)) return draft
  const item = { id, event_date: freeProgramDate(draft.trip, list), start_time: '12:00', title: '', description: '' }
  return { ...draft, program_items: [...list, item] }
}

/**
 * Legger til en blank post nederst: 10 poeng, radius 50 m, åpen (uten stedskrav), aktiv, i midten av turens område
 * og med `position` én høyere enn den høyeste. Id sendes inn. Ved grensen (`MAX_POSTS`) er utkastet uendret.
 */
export function addCheckpoint(draft, id) {
  if (!isObject(draft) || !isObject(draft.trip) || !Array.isArray(draft.checkpoints) || typeof id !== 'string' || !id) return draft
  const list = draft.checkpoints
  if (list.length >= MAX_POSTS || list.some((el) => isObject(el) && el.id === id)) return draft
  const center = draft.trip.area?.center
  if (!isObject(center) || !isNum(center.lat) || !isNum(center.lng)) return draft
  const highest = Math.max(0, ...list.map((el) => (isObject(el) && Number.isInteger(el.position) ? el.position : 0)))
  const post = { id, title: '', description: '', points: 10, latitude: center.lat, longitude: center.lng, radius_m: 50, requires_location: false, status: 'active', position: highest + 1 }
  return { ...draft, checkpoints: [...list, post] }
}

/**
 * Fjerner elementet med gitt id fra programmet eller postene. Postene som er igjen, nummereres 1..n i rekkefølgen
 * de står i; poster som allerede har riktig nummer, beholdes som de samme objektene. Lag kan ikke fjernes her.
 */
export function removeElement(draft, section, id) {
  if (!isObject(draft) || (section !== 'program_items' && section !== 'checkpoints')) return draft
  const list = draft[section]
  if (!Array.isArray(list) || !list.some((el) => isObject(el) && el.id === id)) return draft
  let rest = list.filter((el) => !(isObject(el) && el.id === id))
  if (section === 'checkpoints') rest = rest.map((el, i) => (isObject(el) && el.position !== i + 1 ? { ...el, position: i + 1 } : el))
  return { ...draft, [section]: rest }
}

/** Turens tekster som arrangøren kan redigere, med lengste lengde (beskjeden har samme grense som i Admin). Kilden er TEXT_LIMITS. */
export const TRIP_TEXT_LIMITS = { name: TEXT_LIMITS.trip.name, description: TEXT_LIMITS.trip.description, announcement: TEXT_LIMITS.trip.announcement }

/** Endrer navn, beskrivelse eller velkomstbeskjed. Andre felt og verdier som ikke er tekst, ignoreres. */
export function updateTripText(draft, patch) {
  if (!isObject(draft) || !isObject(draft.trip) || !isObject(patch)) return draft
  const fields = Object.entries(patch).filter(([key, value]) => Object.hasOwn(TRIP_TEXT_LIMITS, key) && typeof value === 'string')
  return fields.length ? { ...draft, trip: { ...draft.trip, ...Object.fromEntries(fields) } } : draft
}

/** Feil for et område, ellers null. Samme grenser som validateTrip. */
export function areaError(area) {
  if (!isObject(area) || !isObject(area.center)) return 'Området mangler midtpunkt.'
  if (!isNum(area.center.lat) || Math.abs(area.center.lat) > 90) return 'Breddegrad må være et tall mellom -90 og 90.'
  if (!isNum(area.center.lng) || Math.abs(area.center.lng) > 180) return 'Lengdegrad må være et tall mellom -180 og 180.'
  if (!isNum(area.radius_m) || area.radius_m < 1) return 'Radius må være minst 1 meter.'
  return null
}

/** Endrer turens område. Ugyldig område endrer ingenting. */
export function updateArea(draft, area) {
  if (!isObject(draft) || !isObject(draft.trip) || areaError(area)) return draft
  return { ...draft, trip: { ...draft.trip, area: { center: { lat: area.center.lat, lng: area.center.lng }, radius_m: area.radius_m } } }
}

/** Setter temaet. Bare aksent og ikon fra de faste listene godtas, ellers er utkastet uendret. */
export function updateTheme(draft, theme) {
  if (!isObject(draft) || !isObject(draft.trip) || !isObject(theme)) return draft
  if (!THEME_ACCENTS.includes(theme.accent) || !THEME_ICONS.includes(theme.icon)) return draft
  return { ...draft, trip: { ...draft.trip, theme: { accent: theme.accent, icon: theme.icon } } }
}

const PATH = /^(program_items|checkpoints|teams)\[(\d+)\](?:\.(\w+))?$/

/**
 * Kjører validateTrip og knytter feil til elementets id og felt.
 * @returns {{ count: number, byId: Record<string, Array<{ field: string, message: string }>>, general: Array<{ path: string, message: string }> }}
 */
export function draftErrors(draft) {
  const result = validateTrip(draft)
  const out = { count: 0, byId: {}, general: [] }
  if (result.ok) return out
  for (const { path, message } of result.issues) {
    out.count += 1
    const m = PATH.exec(path)
    const el = m && isObject(draft) && Array.isArray(draft[m[1]]) ? draft[m[1]][Number(m[2])] : null
    if (m && isObject(el) && typeof el.id === 'string' && el.id) {
      const field = m[3] ?? (m[1] === 'checkpoints' ? 'position' : 'element')
      ;(out.byId[el.id] ??= []).push({ field, message })
    } else out.general.push({ path, message })
  }
  return out
}

/**
 * Varsler i Utkast om tekster som nevner den hemmelige destinasjonen (`destinationLeakIssues`). Bare når
 * destinasjonen er skjult for deltakerne (`destination_revealed === false`, som i live) og kjent. Varslene er ikke
 * feil: de telles ikke i `draftErrors` og sperrer ikke publisering.
 * @returns {Array<{ path: string, message: string }>}
 */
export function destinationLeakWarnings(draft) {
  if (!isObject(draft) || !isObject(draft.trip)) return []
  const { destination_revealed: revealed, destination } = draft.trip
  return revealed === false && typeof destination === 'string' && destination.trim() ? destinationLeakIssues(draft, destination) : []
}

/** Navnet på en rad i tekst: «Lunsj» i anførselstegn, eller `fallback` når det er tomt eller bare mellomrom. */
export const named = (title, fallback = 'uten tittel') => (typeof title === 'string' && title.trim() ? `«${title.trim()}»` : fallback)

const LEAK_LABELS = { 'trip.name': 'Turnavnet', 'trip.description': 'Beskrivelsen', 'trip.announcement': 'Velkomstbeskjeden' }

/**
 * Et lesbart navn på feltet i et varsel fra `destinationLeakWarnings`, for eksempel «Turnavnet»,
 * «Programmet, «Lunsj»», «Programmet, «Lunsj» (beskrivelse)» og «Laget «Ulvene»».
 * @param {string} path
 * @param {unknown} draft
 */
export function leakLabel(path, draft) {
  if (LEAK_LABELS[path]) return LEAK_LABELS[path]
  const match = /^(program_items|teams)\[(\d+)\]\.(\w+)$/.exec(String(path))
  if (!match) return 'Teksten'
  const [, section, index, field] = match
  const item = isObject(draft) && Array.isArray(draft[section]) ? draft[section][Number(index)] : undefined
  if (section === 'teams') return `Laget ${named(item?.name, 'uten navn')}`
  return `Programmet, ${named(item?.title)}${field === 'description' ? ' (beskrivelse)' : ''}`
}

/** Feltene i et KI-forslag til én post (Story 6.1, AD-12). `id`, `status` og `position` tas alltid fra den gjeldende posten. */
export const POST_FIELDS = ['title', 'description', 'points', 'radius_m', 'requires_location', 'latitude', 'longitude']

/** Bare forslagets felt. Andre felt (også `id`, `status` og `position`) tas ikke med. */
export function pickPostFields(post) {
  if (!isObject(post)) return {}
  return Object.fromEntries(POST_FIELDS.filter((field) => Object.hasOwn(post, field)).map((field) => [field, post[field]]))
}

/** Utkastet med posten på plass `index` byttet ut med forslaget. `id`, `status` og `position` beholdes. */
function withPost(draft, index, post) {
  const current = draft.checkpoints[index]
  const merged = { ...current, ...pickPostFields(post), id: current.id, status: current.status, position: current.position }
  return { ...draft, checkpoints: draft.checkpoints.map((el, i) => (i === index ? merged : el)) }
}

/**
 * Kontrollen av et forslag for bare posten på plass `index` (Story 6.1, AD-3): feil fra `validateTrip` og
 * `draftTextIssues` med stien `checkpoints[index]` eller `checkpoints[index].felt`. Feil andre steder i utkastet teller
 * ikke. I tillegg kreves en beskrivelse (description) og en radius i hele meter, som databasen krever (draftSync.js), så et
 * forslag som tas i bruk, også kan lagres. Brukes av klienten før «Bruk» og av regenerate-part før svaret.
 * @returns {Array<{ path: string, message: string }>}
 */
export function postSuggestionIssues(draft, index, post) {
  if (!isObject(draft) || !Array.isArray(draft.checkpoints) || !isObject(draft.checkpoints[index])) return [{ path: `checkpoints[${index}]`, message: 'Posten finnes ikke.' }]
  const next = withPost(draft, index, post)
  const at = `checkpoints[${index}]`
  const own = (issue) => issue.path === at || issue.path.startsWith(`${at}.`)
  const checked = validateTrip(next)
  const issues = [...(checked.ok ? [] : checked.issues), ...draftTextIssues(next)].filter(own)
  const merged = next.checkpoints[index]
  if (typeof merged.description !== 'string' || !merged.description.trim()) issues.push({ path: `${at}.description`, message: 'Posten må ha en beskrivelse.' })
  if (isNum(merged.radius_m) && merged.radius_m > 0 && !Number.isInteger(merged.radius_m)) issues.push({ path: `${at}.radius_m`, message: 'Radius må være et helt antall meter.' })
  return issues
}

/** Har posten fått andre verdier i forslagets felt enn i kopien `base`? */
export function postChanged(post, base) {
  return POST_FIELDS.some((field) => !Object.is(post?.[field], base?.[field]))
}

/**
 * Tar et KI-forslag i bruk for posten med gitt id (Story 6.1, «Bruk»). Ren. `base` er kopien av posten fra da
 * forslaget ble bedt om. Gir `{ ok: true, draft }` med bare den posten byttet ut, eller `{ ok: false, code, draft }`
 * med det samme utkastet: `GONE` når posten er slettet, `CHANGED` når den er endret siden (sammenlignet med `base`),
 * og `INVALID` (med `issues`) når forslaget ikke består kontrollen for denne posten (`postSuggestionIssues`).
 * Så `update((d) => applyPostSuggestion(d, id, post, base).draft)` endrer ingenting når forslaget ikke kan brukes.
 */
export function applyPostSuggestion(draft, id, post, base) {
  const list = isObject(draft) && Array.isArray(draft.checkpoints) ? draft.checkpoints : null
  const index = list ? list.findIndex((el) => isObject(el) && el.id === id) : -1
  if (index < 0) return { ok: false, code: 'GONE', draft }
  if (postChanged(list[index], base)) return { ok: false, code: 'CHANGED', draft }
  if (!isObject(post)) return { ok: false, code: 'INVALID', issues: [{ path: `checkpoints[${index}]`, message: 'Forslaget har feil format.' }], draft }
  const issues = postSuggestionIssues(draft, index, post)
  if (issues.length) return { ok: false, code: 'INVALID', issues, draft }
  return { ok: true, draft: withPost(draft, index, post) }
}
