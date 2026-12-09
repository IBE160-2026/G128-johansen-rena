import { areaError, TRIP_TEXT_LIMITS } from './draftEdit.js'
import { TEXT_LIMITS } from './validate.js'

/**
 * Finner hva som er endret mellom to utkast og gir patcher per tabell og rad (Story 2.5 live, AD-17).
 * Ren: ingen klient, ingen sideeffekter. Felt med verdier databasen ville avvist (CHECK, not null, heltallstyper,
 * unikt lagnavn) eller som bryter appens tekstgrenser (`TRIP_TEXT_LIMITS`), sendes ikke, men holdes tilbake og meldes som «Ikke lagret» (beslutning 2). Valideringsfeil som databasen
 * godtar (for eksempel en post utenfor området), sendes som vanlig. Nye rader sendes først når alle feltene er gyldige.
 *
 * Databasegrensene speiler `supabase/migrations/` og må holdes i synk med dem.
 */

/** Feltene som kan redigeres per seksjon, og tabellen de lagres i. */
export const SYNC_FIELDS = {
  trip: ['name', 'description', 'announcement', 'area', 'theme'],
  program_items: ['title', 'description', 'event_date', 'start_time'],
  checkpoints: ['title', 'description', 'points', 'radius_m', 'latitude', 'longitude', 'requires_location', 'position'],
  teams: ['name', 'emoji'],
}
const TABLE = { trip: 'trips', program_items: 'program_items', checkpoints: 'checkpoints', teams: 'teams' }
/** Seksjonene der arrangøren kan legge til og fjerne rader i utkastet (funn 2 fra Oslo-testen). Ikke lag. */
const ROW_SECTIONS = ['program_items', 'checkpoints']
/** Felt som bare sendes når raden settes inn (de kan ikke redigeres i utkastet). */
const INSERT_ONLY = { program_items: [], checkpoints: ['status'] }

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const INT4_MAX = 2147483647 // integer-kolonner i Postgres
const chars = (v) => [...v].length // Postgres length() teller tegn, ikke UTF-16-enheter
const text = (min, max, what) => (v) => (typeof v === 'string' && chars(v) >= min && chars(v) <= max ? null
  : min > 0 && (typeof v !== 'string' || chars(v) < min) ? `${what} kan ikke være tom.` : `${what} kan ha maks ${max} tegn.`)

function validDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [y, m, d] = v.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Regel per felt: gir en feilmelding når databasen ville avvist verdien, ellers null. */
const RULES = {
  trip: {
    name: (v) => (typeof v === 'string' && chars(v) >= 2 && chars(v) <= TRIP_TEXT_LIMITS.name ? null : `Navnet må ha 2 til ${TRIP_TEXT_LIMITS.name} tegn.`),
    description: (v) => (typeof v === 'string' && chars(v) <= TRIP_TEXT_LIMITS.description ? null : `Beskrivelsen kan ha maks ${TRIP_TEXT_LIMITS.description} tegn.`),
    announcement: (v) => (typeof v === 'string' && chars(v) <= TRIP_TEXT_LIMITS.announcement ? null : `Beskjeden kan ha maks ${TRIP_TEXT_LIMITS.announcement} tegn.`),
    area: (v) => areaError(v),
    theme: (v) => (isObject(v) && typeof v.accent === 'string' && typeof v.icon === 'string' ? null : 'Temaet mangler aksentfarge eller symbol.'),
  },
  program_items: {
    title: text(1, TEXT_LIMITS.program_items.title, 'Tittelen'),
    description: text(0, TEXT_LIMITS.program_items.description, 'Beskrivelsen'),
    event_date: (v) => (validDate(v) ? null : 'Datoen må være gyldig.'),
    start_time: (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? null : 'Klokkeslettet må være på formen TT:MM.'),
  },
  checkpoints: {
    title: text(1, TEXT_LIMITS.checkpoints.title, 'Tittelen'),
    description: text(1, TEXT_LIMITS.checkpoints.description, 'Beskrivelsen'),
    points: (v) => (Number.isInteger(v) && v >= 0 && v <= 500 ? null : 'Poeng må være et helt tall fra 0 til 500.'),
    radius_m: (v) => (Number.isInteger(v) && v >= 1 && v <= INT4_MAX ? null : 'Radius må være et helt antall meter, minst 1.'),
    latitude: (v) => (isNum(v) && Math.abs(v) <= 90 ? null : 'Breddegrad må være et tall mellom -90 og 90.'),
    longitude: (v) => (isNum(v) && Math.abs(v) <= 180 ? null : 'Lengdegrad må være et tall mellom -180 og 180.'),
    requires_location: (v) => (typeof v === 'boolean' ? null : 'Stedskravet må være på eller av.'),
    position: (v) => (Number.isInteger(v) && v >= 0 && v <= INT4_MAX ? null : 'Nummeret må være et helt tall.'),
    status: (v) => (v === 'active' || v === 'deactivated' ? null : 'Status må være aktiv eller deaktivert.'),
  },
  teams: {
    name: text(1, TEXT_LIMITS.teams.name, 'Lagnavnet'),
    emoji: (v) => (typeof v === 'string' ? null : 'Emojien må være tekst.'),
  },
}

const NOT_SAVED = 'Ikke lagret'
const same = (a, b) => a === b || (Number.isNaN(a) && Number.isNaN(b)) || (isObject(a) && isObject(b) && JSON.stringify(a) === JSON.stringify(b))

/** Har et annet lag i det redigerte utkastet nøyaktig samme navn? Som `unique (trip_id, name)`: uten trim, skiller store og små bokstaver. */
function takenName(next, id, name) {
  return (next?.teams ?? []).some((t) => isObject(t) && t.id !== id && t.name === name)
}

/** Sammenligner én rad (eller turen) og fyller inn patch og tilbakeholdte felt. */
function compareRow(section, id, before, after, ctx, out) {
  const patch = {}
  for (const field of SYNC_FIELDS[section]) {
    if (!Object.hasOwn(after, field) && !Object.hasOwn(before ?? {}, field)) continue
    const value = after[field]
    if (same(value, before?.[field])) continue
    let problem = RULES[section][field](value)
    if (!problem && section === 'teams' && field === 'name' && takenName(ctx.next, id, value)) problem = 'Et annet lag har allerede dette navnet.'
    if (problem) out.held.push({ table: TABLE[section], id, field, message: `${NOT_SAVED}: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}` })
    else patch[field] = value
  }
  if (Object.keys(patch).length) out.patches.push({ table: TABLE[section], id, patch })
}

/** Ny rad (id bare i `next`): sendes bare når alle feltene databasen krever, er gyldige. Ellers holdes de tilbake. */
function insertRow(section, el, ctx, out) {
  const table = TABLE[section]
  if (!ctx.tripId) { out.held.push({ table, id: el.id, field: 'element', message: `${NOT_SAVED}: turen mangler id.` }); return }
  const row = { trip_id: ctx.tripId }
  let ok = true
  for (const field of [...SYNC_FIELDS[section], ...INSERT_ONLY[section]]) {
    const problem = RULES[section][field](el[field])
    if (problem) { ok = false; out.held.push({ table, id: el.id, field, message: `${NOT_SAVED}: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}` }) }
    else row[field] = el[field]
  }
  if (ok) out.patches.push({ op: 'insert', table, id: el.id, row })
}

const idsOf = (list) => new Map((Array.isArray(list) ? list : []).filter((el) => isObject(el) && typeof el.id === 'string').map((el) => [el.id, el]))

/**
 * Endringene fra `base` (det databasen har) til `next` (det arrangøren ser).
 * Rader som finnes i begge (samme id), gir oppdateringer: `{ table, id, patch }` (uten `op`).
 * I programmet og postene gir en id bare i `next` `{ op: 'insert', table, id, row }` (alle feltene pluss `trip_id`, og
 * `status` for poster), og en id bare i `base` gir `{ op: 'delete', table, id }`. Nye og fjernede lag er ikke med.
 * `unconfirmed` (id → tabell) er rader som kan ha blitt satt inn selv om svaret ble borte. Er de fjernet fra
 * utkastet før de ble bekreftet, gis en delete også for dem (en delete som ikke treffer noe, er ufarlig).
 * @param {object} base
 * @param {object} next
 * @param {Map<string, string>} [unconfirmed]
 * @returns {{ patches: Array<{ op?: 'insert' | 'delete', table: string, id: string, patch?: object, row?: object }>, held: Array<{ table: string, id: string, field: string, message: string }> }}
 */
export function draftChanges(base, next, unconfirmed) {
  const out = { patches: [], held: [] }
  if (!isObject(base) || !isObject(next)) return out
  const tripId = isObject(base.trip) && typeof base.trip.id === 'string' && base.trip.id ? base.trip.id : null
  const ctx = { base, next, tripId }
  if (isObject(base.trip) && isObject(next.trip) && tripId) compareRow('trip', tripId, base.trip, next.trip, ctx, out)
  for (const section of ['program_items', 'checkpoints', 'teams']) {
    const before = idsOf(base[section])
    const rows = ROW_SECTIONS.includes(section)
    const after = idsOf(next[section])
    for (const el of Array.isArray(next[section]) ? next[section] : []) {
      if (!isObject(el)) continue
      if (!before.has(el.id)) {
        if (rows && typeof el.id === 'string' && el.id) insertRow(section, el, ctx, out)
        continue
      }
      const old = before.get(el.id)
      if (old === el) continue // uendret objekt (updateElement beholder de andre elementene)
      compareRow(section, el.id, old, el, ctx, out)
    }
    if (!rows) continue
    for (const id of before.keys()) if (!after.has(id)) out.patches.push({ op: 'delete', table: TABLE[section], id })
    if (unconfirmed instanceof Map) {
      for (const [id, table] of unconfirmed) if (table === TABLE[section] && !before.has(id) && !after.has(id)) out.patches.push({ op: 'delete', table, id })
    }
  }
  return out
}

/**
 * Fører lagrede patcher inn i `base`, så neste sammenligning bare gir det som gjenstår. Insert legger raden til
 * (uten `trip_id`), delete fjerner den. Oppdateringer av ukjente rader ignoreres.
 * @param {object} base
 * @param {Array<{ op?: 'insert' | 'delete', table: string, id: string, patch?: object, row?: object }>} patches
 */
export function applyPatches(base, patches) {
  if (!isObject(base) || !Array.isArray(patches) || !patches.length) return base
  let out = base
  for (const { op, table, id, patch, row } of patches) {
    if (table === 'trips') {
      if (!op && isObject(out.trip) && out.trip.id === id) out = { ...out, trip: { ...out.trip, ...patch } }
      continue
    }
    const list = out[table]
    if (!Array.isArray(list)) continue
    const exists = list.some((el) => isObject(el) && el.id === id)
    if (op === 'delete') {
      if (exists) out = { ...out, [table]: list.filter((el) => !(isObject(el) && el.id === id)) }
      continue
    }
    if (op === 'insert') {
      if (!isObject(row)) continue
      const { trip_id: _trip, ...fields } = row
      out = { ...out, [table]: exists ? list.map((el) => (isObject(el) && el.id === id ? { ...el, ...fields, id } : el)) : [...list, { ...fields, id }] }
      continue
    }
    if (!exists) continue
    out = { ...out, [table]: list.map((el) => (isObject(el) && el.id === id ? { ...el, ...patch } : el)) }
  }
  return out
}

/**
 * Holder styr på nye rader som kan ha nådd databasen uten at svaret kom fram (id → tabell), for `draftChanges`.
 * En insert som ikke ble lagret, legges til. En insert eller delete som ble lagret, fjerner id-en. Oppdateringer ignoreres.
 * Ren: gir en ny Map, eller den samme når ingenting endres.
 * @param {Map<string, string>} map
 * @param {object[]} patches det som ble sendt
 * @param {object[]} saved det som ble lagret (de samme objektene)
 * @returns {Map<string, string>}
 */
export function trackUnconfirmed(map, patches, saved) {
  const done = new Set(Array.isArray(saved) ? saved : [])
  let out = map instanceof Map ? map : new Map()
  for (const p of Array.isArray(patches) ? patches : []) {
    if (!isObject(p) || (p.op !== 'insert' && p.op !== 'delete')) continue
    if (done.has(p)) {
      if (out.has(p.id)) { out = new Map(out); out.delete(p.id) }
    } else if (p.op === 'insert' && out.get(p.id) !== p.table) {
      out = new Map(out); out.set(p.id, p.table)
    }
  }
  return out
}

/** Tilbakeholdte felt som oppslag for visningen: `byId[id]` er `[{ field, message }]` (turens id for turens felt). */
export function heldById(held) {
  const byId = {}
  for (const { id, field, message } of Array.isArray(held) ? held : []) (byId[id] ??= []).push({ field, message })
  return byId
}
