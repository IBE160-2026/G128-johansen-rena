// Måler suksesskriteriene i PRD §7 som kan måles i demomodus uten ekte KI, personer eller felttest (Story 7.3).
// SM-2 (bare mock-delen), SM-3, SM-4 (de deterministiske testene), SM-1 (bare systemtiden), SM-5 og SM-8.
// SM-6 og resten av SM-1, SM-2 og SM-4 krever ekte KI, personer eller GPS i felt og måles ikke her.
//
// Bruk (fra rotmappen, Node 22.12 eller nyere og Chrome):
//   node scripts/maal-suksesskriterier.mjs [utfil.json] [antall kjøringer for SM-5, standard 5]
// Uten utfil skrives bare sammendraget. Starter Vite og Chrome selv, som nettlesertestene (e2e/harness.js).
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { generateDraft } from '../src/lib/generate.js'
import { distanceMeters, unlockStatus } from '../src/lib/geo.js'
import { validateTrip } from '../src/lib/validate.js'
import { seedDraft } from '../src/data/demo.js'
import { buildTripRequest } from '../src/lib/tripRequest.js'
import { startSession } from '../e2e/harness.js'
import { closeReceipt, decide, publish, sendProof } from '../e2e/actions.js'

const [outFile, runsArg] = process.argv.slice(2)
const RUNS = Number(runsArg ?? 5)
const result = { dato: new Date().toISOString(), node: process.version }
const log = (text) => console.log(text)
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
const median = (values) => { const v = [...values].sort((a, b) => a - b); const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 }

// SM-2, mock-delen: alle utkast demoen viser, skal valideres. Samme funksjon som Ny tur bruker i demo.
{
  const description = 'En tur med program, middag og rebus i byen for hele gjengen, med lag og poeng.'
  let total = 0
  let drafts = 0
  let valid = 0
  const failures = {}
  for (let days = 1; days <= 7; days += 1) {
    for (const teams of ['', '1', '2', '3', '4', '5', '6']) {
      for (const posts of ['', '1', '2', '3', '4', '5', '6', '8', '12']) {
        for (const participants of ['6', '12', '30']) {
          // Samme vei som skjemaet: tomme felt utelates (buildTripRequest)
          const req = buildTripRequest({ destination: 'Budapest', start_date: day(30), end_date: day(30 + days - 1), participant_count: participants, team_count: teams, post_count: posts, description })
          const res = await generateDraft(req, seedDraft, { stepMs: 0 })
          total += 1
          if (res.ok) drafts += 1
          if (res.ok && validateTrip(res.draft, req).ok) valid += 1
          else if (!res.ok) failures[res.error.code] = (failures[res.error.code] ?? 0) + 1
        }
      }
    }
  }
  // INVALID_REQUEST stoppes av skjemaet og gir aldri et utkast. Alle andre feil ville vært et utkast som ikke holdt mål.
  result.sm2_mock = { forespørsler: total, utkast_vist: drafts, gyldige_utkast: valid, andel_av_viste: drafts ? valid / drafts : null, feil: failures }
  log(`SM-2 (mock): ${valid} av ${drafts} viste utkast validerer (${total} forespørsler, avvist: ${JSON.stringify(failures)})`)
}

// SM-3: alle poster i testdataene ligger innenfor turens område
{
  const inside = (trip, cp) => distanceMeters(trip.area.center.lat, trip.area.center.lng, cp.latitude, cp.longitude) <= trip.area.radius_m
  const seed = JSON.parse(readFileSync('src/seed/demo-trip.json', 'utf8'))
  const seedInside = seed.checkpoints.filter((cp) => inside(seed.trip, cp)).length
  let draftPosts = 0
  let draftInside = 0
  for (const posts of [1, 2, 3, 4, 5, 6, 8, 12]) {
    const req = { destination: 'Budapest', start_date: day(30), end_date: day(32), participant_count: 12, team_count: 3, post_count: posts, description: 'En tur med program, middag og rebus i byen for hele gjengen.' }
    const res = await generateDraft(req, seedDraft, { stepMs: 0 })
    if (!res.ok) continue
    draftPosts += res.draft.checkpoints.length
    draftInside += res.draft.checkpoints.filter((cp) => inside(res.draft.trip, cp)).length
  }
  const farthest = Math.max(...seed.checkpoints.map((cp) => distanceMeters(seed.trip.area.center.lat, seed.trip.area.center.lng, cp.latitude, cp.longitude)))
  result.sm3 = { prøvetur: { poster: seed.checkpoints.length, innenfor: seedInside, radius_m: seed.trip.area.radius_m, lengst_unna_m: Math.round(farthest) }, mock_utkast: { poster: draftPosts, innenfor: draftInside } }
  log(`SM-3: prøveturen ${seedInside}/${seed.checkpoints.length}, mock-utkast ${draftInside}/${draftPosts} innenfor området`)
}

// SM-4, den deterministiske delen: enhetstestene for opplåsing, og et rutenett rundt hver geolåste post i prøveturen
{
  const output = execFileSync(process.execPath, ['--test', 'tests/unlock.test.js', 'tests/geo.test.js'], { encoding: 'utf8' })
  const count = (label) => Number(output.match(new RegExp(`ℹ ${label} (\\d+)`))?.[1] ?? NaN)
  const seed = JSON.parse(readFileSync('src/seed/demo-trip.json', 'utf8'))
  const R = 6371000
  const offset = (lat, lng, meters, bearingDeg) => { // punktet `meters` unna i retningen `bearingDeg` (storsirkel)
    const d = meters / R
    const b = bearingDeg * Math.PI / 180
    const la = lat * Math.PI / 180
    const lo = lng * Math.PI / 180
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b))
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2))
    return { lat: la2 * 180 / Math.PI, lng: lo2 * 180 / Math.PI }
  }
  let cases = 0
  let correct = 0
  for (const cp of seed.checkpoints.filter((c) => c.requires_location)) {
    for (let bearing = 0; bearing < 360; bearing += 45) {
      for (const meters of [0, cp.radius_m / 2, cp.radius_m - 0.5, cp.radius_m + 0.5, cp.radius_m * 2, 1000]) {
        const expected = meters <= cp.radius_m ? 'unlocked' : 'locked'
        cases += 1
        if (unlockStatus(cp, offset(cp.latitude, cp.longitude, meters, bearing)).state === expected) correct += 1
      }
    }
  }
  result.sm4_deterministisk = { enhetstester: { tester: count('tests'), bestått: count('pass'), feilet: count('fail') }, rutenett: { tilfeller: cases, riktige: correct } }
  log(`SM-4 (deterministisk): enhetstester ${count('pass')}/${count('tests')}, rutenett ${correct}/${cases}`)
}

// SM-1 (systemtiden) og SM-8 i nettleseren: tre fiktive turer fra «Lag utkast» til en deltakerside som virker
{
  const trips = [
    { destination: 'Bergen', days: 2, participants: 12, teams: 3, posts: 4, description: 'Firmatur til Bergen med fjelltur, fiskemarked og rebus i sentrum for tre lag.' },
    { destination: 'Roma', days: 3, participants: 20, teams: 4, posts: 6, description: 'Venneturen til Roma: byvandring, felles middag og rebus mellom severdighetene.' },
    { destination: 'Tromsø', days: 1, participants: 6, teams: 2, posts: 2, description: 'Utdrikningslag i Tromsø med rebus på dagtid og middag om kvelden for to lag.' },
  ]
  const session = await startSession()
  const rows = []
  try {
    const page = session.pages[0]
    await page.goto('/')
    await page.setRole('demo-admin')
    for (const trip of trips) {
      await page.goto('/ny-tur')
      const fields = { destination: trip.destination, start_date: day(30), end_date: day(30 + trip.days - 1), participant_count: String(trip.participants), team_count: String(trip.teams), post_count: String(trip.posts), description: trip.description }
      for (const [name, value] of Object.entries(fields)) await page.fill(`#nytur-${name}`, value)
      const t0 = Date.now()
      await page.tap('.new-trip-form button', 'Lag utkast')
      await page.waitFor(() => location.pathname === '/utkast' && document.querySelector('#trip-name'), [], { timeout: 15000, message: 'utkastet' })
      const t1 = Date.now()
      const { slug } = await publish(page)
      const t2 = Date.now()
      const guest = await session.newPage()
      await guest.goto(`/t/${slug}`)
      await guest.waitFor(() => document.querySelector('#demo-member option[value]:not([value=""])'), [], { message: 'deltakerlisten' })
      const member = await guest.run(() => document.querySelector('#demo-member option[value]:not([value=""])').value)
      await guest.fill('#demo-member', member)
      await guest.tap('button', 'Gå inn på turen')
      await guest.waitFor(() => document.querySelector('.page-content h1') && document.querySelector('.program-card, .empty-state'), [], { message: 'deltakersiden' })
      const t3 = Date.now()
      rows.push({ tur: trip.destination, dager: trip.days, lag: trip.teams, poster: trip.posts, til_utkast_ms: t1 - t0, publisering_ms: t2 - t1, til_deltakerside_ms: t3 - t2, totalt_ms: t3 - t0 })
      log(`SM-1 (system): ${trip.destination} ${((t3 - t0) / 1000).toFixed(1)} s`)
      await page.front()
    }
    result.sm1_systemtid = { turer: rows, merknad: 'Fra «Lag utkast» til deltakersiden er åpen. Utfylling av skjemaet og gjennomlesing av utkastet er ikke med.' }
    result.sm8 = {
      env_fil: existsSync('.env') || existsSync('.env.local'),
      konsollfeil: session.errors,
      uventede_verter: session.unexpectedHosts(),
      eksterne_verter_forsøkt: [...new Set(session.requests.filter((u) => /^https?:/.test(u) && !u.startsWith(session.base)).map((u) => new URL(u).hostname))].sort(),
      merknad: 'Skrifter og kartfliser blokkeres i målingen (som i nettlesertestene), og flyten virker likevel.',
    }
    log(`SM-8: .env ${result.sm8.env_fil ? 'FINNES' : 'finnes ikke'}, konsollfeil ${session.errors.length}, uventede verter ${result.sm8.uventede_verter.length}`)
  } finally { await session.close() }
}

// SM-5: fra godkjenning til poengene vises på ledertavlen hos deltakeren, to synlige vinduer, ny økt per kjøring
{
  const runs = []
  for (let run = 1; run <= RUNS; run += 1) {
    const session = await startSession()
    try {
      const participant = session.pages[0]
      await session.enterAs(participant, 'participant')
      const trip = await participant.db()
      const userId = await participant.run(() => sessionStorage.getItem('tripbuilder-user-v2'))
      const team = trip.teams.find((t) => t.id === trip.members.find((m) => m.user_id === userId).team_id)
      const post = trip.checkpoints.find((c) => !c.requires_location && c.status !== 'deactivated')
      const note = `Måling ${run}`
      await participant.goto('/t/provetur/kart')
      await sendProof(participant, post.title, note)
      await closeReceipt(participant)
      await participant.goto('/t/provetur/ledertavle')
      await participant.waitFor(() => document.querySelector('.leader-row'), [])
      const before = await participant.run((name) => parseInt([...document.querySelectorAll('.leader-row')].find((r) => r.innerText.includes(name)).querySelector('.score').innerText, 10), team.name)
      // Deltakeren noterer tiden når lagets poeng i DOM-en blir de nye
      await participant.run((name, expected) => {
        window.__sett = null
        const check = () => {
          const row = [...document.querySelectorAll('.leader-row')].find((r) => r.innerText.includes(name))
          if (!window.__sett && row && parseInt(row.querySelector('.score').innerText, 10) === expected) window.__sett = Date.now()
        }
        new MutationObserver(check).observe(document.body, { subtree: true, childList: true, characterData: true })
      }, team.name, before + post.points)

      const organizer = await session.newPage({ window: true })
      await session.enterAs(organizer, 'organizer')
      await organizer.goto('/t/provetur/admin?fane=inbox')
      // Arrangøren noterer når hen trykker, og når beslutningen er lagret (etter angrefristen på 5 s)
      await organizer.run((n) => {
        window.__trykk = null
        window.__lagret = null
        document.addEventListener('click', (e) => { if (!window.__trykk && e.target.closest('button')?.textContent.includes('Godkjenn')) window.__trykk = Date.now() }, true)
        const timer = setInterval(() => {
          const stored = JSON.parse(localStorage.getItem('tripbuilder-demo-v2'))
          if (stored.submissions.some((s) => s.note === n && s.status === 'approved')) { window.__lagret = Date.now(); clearInterval(timer) }
        }, 10)
      }, note)
      const visible = await Promise.all([participant, organizer].map((p) => p.run(() => document.visibilityState)))
      await decide(organizer, note, 'Godkjenn')
      await organizer.waitFor(() => window.__lagret, [], { timeout: 15000, message: 'at beslutningen lagres' })
      const seen = await participant.waitFor(() => window.__sett, [], { timeout: 15000, message: 'de nye poengene hos deltakeren' })
      const { trykk, lagret } = await organizer.run(() => ({ trykk: window.__trykk, lagret: window.__lagret }))
      runs.push({ kjøring: run, synlig: visible, angrefrist_ms: lagret - trykk, fra_lagret_til_vist_ms: seen - lagret, fra_trykk_til_vist_ms: seen - trykk })
      log(`SM-5 kjøring ${run}: lagret→vist ${seen - lagret} ms, trykk→vist ${seen - trykk} ms (${visible.join('/')})`)
      if (session.errors.length) throw new Error(`konsollfeil: ${session.errors.join(' | ')}`)
    } finally { await session.close() }
  }
  result.sm5 = {
    kjøringer: runs,
    median_fra_lagret_til_vist_ms: median(runs.map((r) => r.fra_lagret_til_vist_ms)),
    maks_fra_lagret_til_vist_ms: Math.max(...runs.map((r) => r.fra_lagret_til_vist_ms)),
    median_fra_trykk_til_vist_ms: median(runs.map((r) => r.fra_trykk_til_vist_ms)),
    merknad: 'Demo: to vinduer i samme nettleser (BroadcastChannel og storage-hendelsen). Live er ikke målt her (se tests/live/submissions.live.js).',
  }
}

if (outFile) writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`)
log(outFile ? `Skrevet til ${outFile}` : JSON.stringify(result, null, 2))
