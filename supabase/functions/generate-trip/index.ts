// Edge Function generate-trip (Story 2.4, AD-9, AD-3, AD-17).
// Tar imot en TripRequest fra en innlogget arrangør (e-postbruker, ikke anonym), ber Claude om en TripDraft
// og returnerer et validert utkast. Skriver ingenting til databasen: klienten lagrer utkastet.
// Prompt, skjema, normalisering og nytt forsøk ligger i den rene modulen aiDraft.js (kopi i _shared/, se
// scripts/sync-edge-shared.mjs). Her ligger bare HTTP, autentisering, nøkkel og selve kallet.
//
// Secrets (settes med `supabase secrets set`, aldri i repoet):
//   ANTHROPIC_API_KEY   nøkkelen til Claude
//   GENERATE_TRIP_MOCK  "1" bruker mock-agenten i stedet for Claude (prøving uten nøkkel)
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0'
import { createClient } from 'npm:@supabase/supabase-js@2.118.0'
import { aiError, attemptLogEntry, claimGeneration, generateWithRetry, readClaudeResponse, TRIP_DRAFT_SCHEMA } from '../_shared/aiDraft.js'
import { validateTripRequest } from '../_shared/validate.js'
import { buildMockDraft } from '../_shared/mockAgent.js'
import seed from '../_shared/demo-trip.json' with { type: 'json' }

const MODEL = 'claude-sonnet-5-5'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const STATUS: Record<string, number> = {
  UNAUTHORIZED: 401,
  INVALID_REQUEST: 400,
  AI_NOT_CONFIGURED: 503,
  AI_REFUSED: 422,
  LIMIT_REACHED: 429,
  VALIDATION_FAILED: 422,
  AI_FAILED: 502,
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function fail(code: string, issues?: unknown[]) {
  return json({ ok: false, error: issues ? { code, issues } : { code } }, STATUS[code] ?? 500)
}

/** Gir brukeren bak tokenet hvis det er en innlogget e-postbruker (ikke anonym), ellers null. */
async function emailUser(req: Request, url: string, anonKey: string) {
  const header = req.headers.get('Authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return null
  const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await supabase.auth.getUser(token)
  const user = data?.user
  if (error || !user || user.is_anonymous || !user.email) return null
  return user
}

type Prompt = { system: string, user: string }

/** Kaller Claude med strukturert output. Gir JSON-teksten, null ved avkuttet svar, eller kaster aiError. */
function claudeCaller(apiKey: string) {
  // Kort tidsavbrudd og ingen automatiske nye forsøk, så to forsøk holder seg innenfor tidsgrensen til Edge Function.
  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 0 })
  return async (prompt: Prompt) => {
    let response
    try {
      response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: TRIP_DRAFT_SCHEMA } },
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
      })
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
        console.error('Claude avviste nøkkelen', error.status)
        throw aiError('AI_NOT_CONFIGURED')
      }
      if (error instanceof Anthropic.APIError) {
        console.error('Claude-kallet feilet', error.status, error.message)
        throw aiError('AI_FAILED')
      }
      console.error('Claude-kallet feilet', error)
      throw aiError('AI_FAILED')
    }
    if (response.model !== MODEL) console.log(`Svaret kom fra ${response.model} (server-side fallback)`)
    return readClaudeResponse(response)
  }
}

/** Mock-agenten med seed-turen, uten id-er, så normaliseringen gir nye UUID-er som for et Claude-svar. */
function mockCaller(req: unknown) {
  return async () => {
    const draft = buildMockDraft(req, seed)
    const strip = ({ id: _id, ...rest }: Record<string, unknown>) => rest
    return {
      ...draft,
      trip: strip(draft.trip),
      program_items: draft.program_items.map(strip),
      checkpoints: draft.checkpoints.map(strip),
      teams: draft.teams.map(strip),
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ ok: false, error: { code: 'INVALID_REQUEST' } }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!url || !anonKey) {
      console.error('SUPABASE_URL eller SUPABASE_ANON_KEY mangler i Edge Function')
      return fail('AI_NOT_CONFIGURED')
    }
    if (!(await emailUser(req, url, anonKey))) return fail('UNAUTHORIZED')

    let body: unknown
    try { body = await req.json() } catch { return fail('INVALID_REQUEST') }
    const valid = validateTripRequest(body)
    if (!valid.ok) return fail('INVALID_REQUEST', valid.issues)

    const mock = Deno.env.get('GENERATE_TRIP_MOCK') === '1'
    let callModel
    if (mock) callModel = mockCaller(body)
    else {
      const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
      if (!apiKey) return fail('AI_NOT_CONFIGURED')
      callModel = claudeCaller(apiKey)
    }

    // Grensen per bruker: tas rett før KI-en kalles, med brukerens egen innlogging, så databasen vet hvem det er.
    // Ugyldige forespørsler og manglende oppsett har da ikke brukt noen plass.
    const asUser = createClient(url, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const claim = await claimGeneration(asUser)
    if (!claim.ok) {
      if (claim.error) console.error('Kunne ikke sjekke grensen for utkast', claim.error)
      return fail(claim.code!)
    }

    const result = await generateWithRetry(body, callModel, () => crypto.randomUUID())
    // Én linje per kall for SM-2 (andel som lykkes på første forsøk og etter nytt forsøk). Ingen tekst fra
    // beskrivelsen eller utkastet, og ingen bruker-id.
    console.log('generate-trip forsøk', JSON.stringify(attemptLogEntry(result, mock)))
    if (!result.ok) return fail(result.error.code, result.error.issues)
    return json({ ok: true, draft: result.draft })
  } catch (error) {
    console.error('generate-trip feilet', error)
    return fail('AI_FAILED')
  }
})
