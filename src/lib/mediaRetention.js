import { shiftDate } from './core.js'

/**
 * Personvern for bilder (PRD §8.6, arbeidsmøtet 2026-12-03). Ren modul: brukes av demo (`loadDemo`), galleriet og
 * Edge Function purge-media (kopi i supabase/functions/_shared/), så regelen er den samme overalt (AD-1).
 *
 * Bildene på en tur slettes fra og med turens `end_date` + 30 dager, regnet i dato for Europe/Oslo. Det gjelder
 * galleribilder (`photos`) og bildebevis på innsendinger (`storage_path`). Innsendingen beholdes med status, så
 * poengene står (AD-5).
 */
export const RETENTION_DAYS = 30
export const RETENTION_TIME_ZONE = 'Europe/Oslo'

/** Beslutning 7 (Kevin, 2026-12-03): samtykket vises der man blir med, og må hakes av. Det lagres ikke. */
export const CONSENT_TEXT = 'Bilder du laster opp, kan ses av alle på turen. De slettes automatisk 30 dager etter turen, og du kan slette dine egne bilder når som helst under Bilder.'
export const CONSENT_LABEL = 'Jeg har lest dette og samtykker'

/** En gyldig kalenderdato som `YYYY-MM-DD` (ikke 2027-02-30). */
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && shiftDate(value, 0) === value

/** Dagens dato i Oslo som `YYYY-MM-DD`, uansett tidssonen maskinen kjører i (Edge Function kjører i UTC). */
export function osloDate(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: RETENTION_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now).map((part) => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

/** Datoen bildene slettes: `end_date` + 30 dager, eller null når `end_date` mangler eller er ugyldig. */
export function purgeDate(endDate) {
  return isDate(endDate) ? shiftDate(endDate, RETENTION_DAYS) : null
}

/** Om bildene skal være slettet i dag. Ugyldig `end_date` eller `today` sletter aldri noe. */
export function isPurgeDue(endDate, today = osloDate()) {
  const date = purgeDate(endDate)
  return Boolean(date) && isDate(today) && today >= date
}

/** Siste `end_date` som er utløpt i dag (live: turer med `end_date <= purgeCutoff(today)`). Null ved ugyldig dato. */
export function purgeCutoff(today = osloDate()) {
  return isDate(today) ? shiftDate(today, -RETENTION_DAYS) : null
}

/**
 * Demo: fjerner bildene på en utløpt tur. Galleribildene fjernes, og innsendingene mister bildet (`url` og
 * `storage_path`), men beholder status og alt annet. Gir samme objekt når ingenting er fjernet.
 */
export function purgeExpiredMedia(data, today = osloDate()) {
  if (!data?.trip || !isPurgeDue(data.trip.end_date, today)) return data
  const photos = Array.isArray(data.photos) ? data.photos : []
  const submissions = Array.isArray(data.submissions) ? data.submissions : []
  const hasMedia = (entry) => Boolean(entry?.url || entry?.storage_path)
  if (!photos.length && !submissions.some(hasMedia)) return data
  return {
    ...data,
    photos: [],
    submissions: submissions.map((entry) => (hasMedia(entry) ? { ...entry, url: null, storage_path: null } : entry)),
  }
}
