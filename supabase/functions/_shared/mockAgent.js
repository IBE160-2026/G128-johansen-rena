import { distanceMeters } from './geo.js'

/**
 * Mock-agenten (Story 2.3, demo): bygger en gyldig TripDraft fra seed-turen, tilpasset en TripRequest.
 * Ren (importerer bare geo.js) og deterministisk: samme forespørsel gir samme utkast, også id-ene.
 * `buildMockPost` (Story 6.1) gir faste forslag til én post.
 */
const DAY_MS = 24 * 60 * 60 * 1000
const toUtc = (value) => { const [y, m, d] = value.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const datesBetween = (start, end) => {
  const dates = []
  for (let t = toUtc(start); t <= toUtc(end); t += DAY_MS) dates.push(new Date(t).toISOString().slice(0, 10))
  return dates
}

const EXTRA_TEAMS = [
  { name: 'Ulvene', emoji: '🐺' }, { name: 'Bjørnene', emoji: '🐻' }, { name: 'Falkene', emoji: '🦉' },
  { name: 'Delfinene', emoji: '🐬' }, { name: 'Hjortene', emoji: '🦌' }, { name: 'Pantrene', emoji: '🐆' },
]

/**
 * Navn, beskrivelse og velkomstbeskjed som passer forespørselen, ikke prøveturens. Nevner ikke destinasjonen,
 * som er hemmelig for deltakerne til arrangøren viser den (`destinationLeakIssues`).
 */
function tripTexts(dayCount, participants) {
  const days = dayCount === 1 ? 'En dag' : `${dayCount} dager`
  const group = participants > 0 ? ` for ${participants} ${participants === 1 ? 'deltaker' : 'deltakere'}` : ''
  return {
    name: 'Blåtur',
    description: `${days}${group}, med program og rebus.`,
    announcement: 'Velkommen til turen! 🎉',
  }
}

/** Stabil uuid-lignende id fra en tekst (FNV-1a i fire omganger). */
function stableId(text) {
  let hex = ''
  for (let round = 0; round < 4; round++) {
    let h = (0x811c9dc5 ^ (round * 0x9e3779b1)) >>> 0
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
    hex += h.toString(16).padStart(8, '0')
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

/**
 * @param {import('./validate.js').TripRequest} req
 * @param {import('./validate.js').TripDraft} seed seed-turen
 * @returns {import('./validate.js').TripDraft}
 */
export function buildMockDraft(req, seed) {
  const key = JSON.stringify([req.start_date, req.end_date, req.team_count ?? null, req.post_count ?? null])
  const id = (kind, n) => stableId(`${key}|${kind}|${n}`)

  const trip = { ...structuredClone(seed.trip), start_date: req.start_date, end_date: req.end_date }
  trip.id = id('trip', 0)
  const dates = datesBetween(req.start_date, req.end_date)
  Object.assign(trip, tripTexts(dates.length, req.participant_count))

  // Programmet: seed-dagene i rekkefølge, om igjen når de er brukt opp.
  const seedDates = [...new Set(seed.program_items.map((item) => item.event_date))].sort()
  const days = seedDates.map((date) => seed.program_items.filter((item) => item.event_date === date))
  const program_items = []
  dates.forEach((date, dayIndex) => {
    days[dayIndex % days.length].forEach((item, i) => {
      program_items.push({ ...item, id: id('program', `${dayIndex}-${i}`), event_date: date })
    })
  })

  const postCount = req.post_count ?? seed.checkpoints.length
  const checkpoints = Array.from({ length: postCount }, (_, i) => {
    const base = seed.checkpoints[i % seed.checkpoints.length]
    const round = Math.floor(i / seed.checkpoints.length)
    const shift = round * 0.0007
    return {
      ...base,
      id: id('post', i),
      title: round === 0 ? base.title : `${base.title} ${round + 1}`,
      latitude: Number((base.latitude + shift).toFixed(5)),
      longitude: Number((base.longitude + (round % 2 === 0 ? shift : -shift)).toFixed(5)),
      status: 'active',
      position: i + 1,
    }
  })

  const teamCount = req.team_count ?? seed.teams.length
  const usedNames = new Set(seed.teams.map((t) => t.name))
  const usedEmoji = new Set(seed.teams.map((t) => t.emoji))
  const extras = EXTRA_TEAMS.filter((t) => !usedNames.has(t.name) && !usedEmoji.has(t.emoji))
  const teams = Array.from({ length: teamCount }, (_, i) => {
    if (i < seed.teams.length) return { ...seed.teams[i], id: id('team', i) }
    const extra = extras[i - seed.teams.length]
    const n = i + 1
    return { id: id('team', i), name: extra?.name ?? `Lag ${n}`, emoji: extra?.emoji ?? '⭐', color: `team-${(i % 6) + 1}` }
  })

  return { trip, program_items, checkpoints, teams }
}

/**
 * Faste forslag per post i prøveturen (Story 6.1, beslutning Kevin 2026-12-03), slått opp på seed-postens id.
 * Et forslag endrer bare feltene det har. `move` er en liten flytting i grader (breddegrad, lengdegrad), cirka 50–110 m,
 * og gjøres bare når posten fortsatt ligger innenfor turens område.
 */
const POST_VARIANTS = {
  'c2f9408a-63fb-5f40-9c96-f076d610d23b': [ // Palasset
    { description: 'Syng en sang sammen som lag, med minst én linje på ungarsk', points: 20 },
    { description: 'Ta et lagbilde der alle peker mot palasset', points: 5 },
    { description: 'Finn den beste utsikten mot palasset og ta et lagbilde der', move: [0.0008, -0.0006] },
  ],
  'b5baf4c7-16a9-5a89-b3ef-5b560b9b39ff': [ // Donau
    { description: 'Ta et lagbilde ved elven der alle står på ett bein', points: 25 },
    { description: 'Ta et bilde av en båt på elven', points: 10 },
    { title: 'Donaupromenaden', description: 'Gå et stykke langs promenaden og ta et kreativt lagbilde', move: [-0.0007, 0.0004] },
  ],
  '4498d2eb-8ffd-5615-9183-e9754024f784': [ // Badet
    { description: 'Ta et gruppebilde utenfor badet der alle later som de svømmer', points: 25 },
    { description: 'Ta et bilde av inngangen til badet', points: 10 },
  ],
  '12f8aa6d-fef8-5e32-a71c-a1ac42e8479e': [ // Ruinbar
    { description: 'Finn det morsomste skiltet, ta et lagbilde og skriv en ny tekst til det i notatet', points: 15 },
    { description: 'Ta et lagbilde i bakgården', points: 5 },
    { radius_m: 90, move: [0.0005, 0.0005] },
  ],
  '4655ff01-36b0-5064-8af4-f5c2d82d8b74': [ // Broen
    { description: 'Lag en menneskepyramide med broen i bakgrunnen', points: 30, requires_location: true },
    { description: 'Form en bro med kroppene deres og ta et bilde', points: 15 },
  ],
  '45761e24-58c6-59f8-8554-9a53dc2a47dd': [ // Markedet
    { description: 'Finn en frukt dere aldri har smakt, smak på den og ta et bilde av ansiktene', points: 15 },
    { description: 'Ta et bilde av den fineste boden', points: 5 },
    { requires_location: true, radius_m: 80, move: [-0.0006, -0.0005] },
  ],
}

/** Forslag for poster som ikke finnes i prøveturen (for eksempel en post arrangøren har lagt til). */
const GENERIC_VARIANTS = [
  { description: 'Ta et lagbilde der alle gjør samme positur', points: 15 },
  { description: 'Ta et bilde av noe dere ikke har sett før', points: 10 },
  { radius_m: 80, move: [0.0006, 0.0004] },
]

const round5 = (value) => Number(value.toFixed(5))
const isNum = (value) => typeof value === 'number' && Number.isFinite(value)

/**
 * Et fast forslag til posten med gitt id (Story 6.1, demo og GENERATE_TRIP_MOCK). Posten på plass i utkastet hører
 * til seed-posten på plass `i % antall` (som i `buildMockDraft`). `index` velger forslaget (neste klikk gir neste).
 * Gir posten med samme `id` og forslagets felt, eller null når posten ikke finnes. Plasseringen holdes innenfor
 * `trip.area`: ligger den flyttede posten utenfor, flyttes den ikke.
 * @param {import('./validate.js').TripDraft} draft
 * @param {string} id
 * @param {import('./validate.js').TripDraft} seed seed-turen
 * @param {number} index
 */
export function buildMockPost(draft, id, seed, index) {
  const list = Array.isArray(draft?.checkpoints) ? draft.checkpoints : []
  const at = list.findIndex((cp) => cp && cp.id === id)
  if (at < 0) return null
  const post = list[at]
  const seedPosts = Array.isArray(seed?.checkpoints) ? seed.checkpoints : []
  const seedPost = seedPosts.length ? seedPosts[at % seedPosts.length] : null
  const variants = (seedPost && POST_VARIANTS[seedPost.id]) || GENERIC_VARIANTS
  const n = Number.isInteger(index) && index >= 0 ? index : 0
  const { move, ...fields } = variants[n % variants.length]
  const next = {
    id: post.id,
    title: post.title,
    description: post.description,
    points: post.points,
    radius_m: post.radius_m,
    requires_location: post.requires_location,
    latitude: post.latitude,
    longitude: post.longitude,
    ...fields,
  }
  if (!isText(next.title)) next.title = seedPost?.title ?? 'Ny post'
  if (!isText(next.description)) next.description = GENERIC_VARIANTS[0].description
  if (!Number.isInteger(next.radius_m) || next.radius_m < 1) next.radius_m = 60
  if (!Number.isInteger(next.points) || next.points < 1 || next.points > 500) next.points = 10
  if (typeof next.requires_location !== 'boolean') next.requires_location = false
  const area = draft?.trip?.area
  if (move && isNum(post.latitude) && isNum(post.longitude) && isNum(area?.center?.lat) && isNum(area?.center?.lng) && isNum(area?.radius_m)) {
    const lat = round5(post.latitude + move[0])
    const lng = round5(post.longitude + move[1])
    if (distanceMeters(area.center.lat, area.center.lng, lat, lng) <= area.radius_m) Object.assign(next, { latitude: lat, longitude: lng })
  }
  return next
}

function isText(value) {
  return typeof value === 'string' && value.trim().length > 0
}
