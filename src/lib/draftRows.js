import { slugBase } from './publish.js'
import { MAX_DESTINATION, TEXT_LIMITS } from './validate.js'

/**
 * Gjør en validert TripDraft og TripRequest om til rader for `trips`, `program_items`, `checkpoints` og `teams`
 * (Story 2.4, AD-17). Ren: id og tilfeldighet sendes inn. Tilpasser utkastet databasens CHECK-er og standardverdier.
 */

export const DEFAULT_TEAM_EMOJI = '🏁' // samme som standardverdien for teams.emoji i databasen
const TEAM_COLORS = ['team-1', 'team-2', 'team-3', 'team-4', 'team-5', 'team-6']
const SLUG_TAIL = 6
const SLUG_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'

const clip = (value, max) => [...String(value ?? '').trim()].slice(0, max).join('')
const filled = (value) => typeof value === 'string' && value.trim().length > 0

/** Adressen til turen: navnet som slug pluss en tilfeldig hale, så to turer med samme navn ikke kolliderer. */
export function draftSlug(name, random) {
  const tail = Array.from({ length: SLUG_TAIL }, () => SLUG_ALPHABET[Math.min(SLUG_ALPHABET.length - 1, Math.floor(random() * SLUG_ALPHABET.length))]).join('')
  return `${slugBase(name)}-${tail}`
}

/**
 * @param {import('./validate.js').TripDraft & { trip: { description?: string, announcement?: string } }} draft
 * @param {import('./validate.js').TripRequest} req
 * @param {{ tripId: string, random: () => number }} options
 */
export function draftRows(draft, req, { tripId, random }) {
  const { trip } = draft
  const clipped = clip(trip.name, TEXT_LIMITS.trip.name)
  // reservenavnet nevner ikke den hemmelige destinasjonen, og blir også slugen
  const name = [...clipped].length >= 2 ? clipped : 'Blåtur'
  const trip_row = {
    id: tripId,
    slug: draftSlug(name, random),
    name,
    destination: clip(req.destination, MAX_DESTINATION),
    description: String(trip.description ?? '').trim(),
    start_date: trip.start_date,
    end_date: trip.end_date,
    announcement: String(trip.announcement ?? '').trim(),
    status: 'draft',
    area: trip.area,
    theme: trip.theme ?? null,
  }
  const program_items = draft.program_items.map((item) => ({
    id: item.id,
    trip_id: tripId,
    event_date: item.event_date,
    start_time: item.start_time,
    title: clip(item.title, TEXT_LIMITS.program_items.title),
    description: clip(item.description, TEXT_LIMITS.program_items.description),
  }))
  const checkpoints = draft.checkpoints.map((cp, i) => ({
    id: cp.id,
    trip_id: tripId,
    title: clip(cp.title, TEXT_LIMITS.checkpoints.title),
    description: clip(filled(cp.description) ? cp.description : cp.title, TEXT_LIMITS.checkpoints.description),
    points: cp.points,
    latitude: cp.latitude,
    longitude: cp.longitude,
    radius_m: Math.max(1, Math.round(cp.radius_m)),
    requires_location: cp.requires_location,
    status: cp.status ?? 'active',
    position: Number.isInteger(cp.position) ? cp.position : i + 1,
  }))
  const teams = draft.teams.map((team, i) => ({
    id: team.id,
    trip_id: tripId,
    name: clip(team.name, TEXT_LIMITS.teams.name),
    emoji: filled(team.emoji) ? clip(team.emoji, 16) : DEFAULT_TEAM_EMOJI,
    color: TEAM_COLORS.includes(team.color) ? team.color : TEAM_COLORS[i % TEAM_COLORS.length],
  }))
  return { trip: trip_row, program_items, checkpoints, teams }
}
