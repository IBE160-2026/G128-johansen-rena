// Edge Function regenerate-part (Story 6.1, AD-12, AD-9, AD-3).
// Tar imot { kind: 'post', id, instruction, draft } fra en innlogget arrangør (e-postbruker, ikke anonym), ber Claude
// om et nytt forslag til én post i et utkast og returnerer forslaget, kontrollert for bare denne posten. Skriver
// ingenting til turtabellene: klienten tar forslaget i bruk med «Bruk» og lagrer selv. Instruksjonen lagres ikke.
// Prompt, skjema, kontroll og nytt forsøk ligger i de rene modulene aiRegenerate.js og draftEdit.js (kopier i
// _shared/, se scripts/sync-edge-shared.mjs). Her ligger bare HTTP, autentisering, eierskap, nøkkel og selve kallet.
//
// Rekkefølgen: innlogging → kontroll av forespørselen → eierskap → nøkkel eller mock → grensen (30 forslag) → KI.
// Avvisninger før grensen bruker ingen plass.
//
// Secrets (settes med `supabase secrets set`, aldri i repoet):
//   ANTHROPIC_API_KEY   nøkkelen til Claude
//   GENERATE_TRIP_MOCK  "1" bruker mock-agenten i stedet for Claude (samme variabel som generate-trip)
import Anthropic from 'npm:@anthropic-ai/sdk@1.14.0'
import { createClient } from 'npm:@supabase/supabase-js@2.118.0'
import { aiError, attemptLogEntry, claimGeneration, readClaudeResponse } from '../_shared/aiDraft.js'
import { POST_SCHEMA, regeneratePostWithRetry, validateRegenerateRequest } from '../_shared/aiRegenerate.js'
import { buildMockPost } from '../_shared/mockAgent.js'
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
  NOT_FOUND: 404,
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

/** Gir brukeren bak tokenet hvis det er en innlogget e-postbruker (ikke anonym), ellers null. Som i generate-trip. */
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

type Client = ReturnType<typeof createClient>

/**
 * Eierskapet, med brukerens egen innlogging (RLS), som loadDraftTripWith: turen finnes med status draft, brukeren er
 * arrangør i trip_members, og posten er en post på den turen i databasen. Gir true, false (NOT_FOUND) eller kaster.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function ownsDraftPost(asUser: Client, userId: string, tripId: string, postId: string) {
  if (!UUID.test(tripId) || !UUID.test(postId)) return false // ellers avviser Postgres verdien med en feil i stedet for null rader
  const trip = await asUser.from('trips').select('id').eq('id', tripId).eq('status', 'draft').maybeSingle()
  if (trip.error) throw trip.error
  if (!trip.data) return false
  const member = await asUser.from('trip_members').select('id').eq('trip_id', tripId).eq('user_id', userId).eq('role', 'organizer').maybeSingle()
  if (member.error) throw member.error
  if (!member.data) return false
  const post = await asUser.from('checkpoints').select('id').eq('id', postId).eq('trip_id', tripId).maybeSingle()
  if (post.error) throw post.error
  return Boolean(post.data)
}

type Prompt = { system: string, user: string }

/** Kaller Claude med strukturert output (POST_SCHEMA). Gir JSON-teksten, null ved avkuttet svar, eller kaster aiError. */
function claudeCaller(apiKey: string) {
  // Kort tidsavbrudd og ingen automatiske nye forsøk, så to forsøk holder seg innenfor tidsgrensen til Edge Function.
  const client = new Anthropic({ apiKey, timeout: 45_000, maxRetries: 0 })
  return async (prompt: Prompt) => {
    let response
    try {
      response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 2000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: POST_SCHEMA } },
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

/** Mock-agenten: et fast forslag til posten. Valget følger instruksjonen, så ulike instruksjoner gir ulike forslag. */
function mockCaller(body: { id: string, instruction: string, draft: unknown }) {
  let calls = 0
  const start = [...body.instruction.trim()].reduce((sum, ch) => sum + ch.codePointAt(0)!, 0)
  return async () => {
    const post = buildMockPost(body.draft, body.id, seed, start + calls++)
    if (!post) return null
    const { id: _id, ...fields } = post
    return fields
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
    const user = await emailUser(req, url, anonKey)
    if (!user) return fail('UNAUTHORIZED')

    let body
    try { body = await req.json() } catch { return fail('INVALID_REQUEST') }
    const valid = validateRegenerateRequest(body)
    if (!valid.ok) return fail('INVALID_REQUEST', valid.issues)

    const asUser = createClient(url, anonKey, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    if (!(await ownsDraftPost(asUser, user.id, body.draft.trip.id, body.id))) return fail('NOT_FOUND')
    // posten må også finnes i utkastet som er sendt, ellers ville regeneratePostWithRetry gitt NOT_FOUND etter at en plass er tatt
    if (!body.draft.checkpoints.some((cp: { id?: unknown } | null) => cp?.id === body.id)) return fail('NOT_FOUND')

    const mock = Deno.env.get('GENERATE_TRIP_MOCK') === '1'
    let callModel
    if (mock) callModel = mockCaller(body)
    else {
      const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
      if (!apiKey) return fail('AI_NOT_CONFIGURED')
      callModel = claudeCaller(apiKey)
    }

    // Grensen per bruker (30 forslag, egen fra de 10 utkastene): tas rett før KI-en kalles.
    const claim = await claimGeneration(asUser, 'post')
    if (!claim.ok) {
      if (claim.error) console.error('Kunne ikke sjekke grensen for forslag', claim.error)
      return fail(claim.code!)
    }

    const result = await regeneratePostWithRetry(body, callModel)
    // Én linje per kall, som generate-trip. Ingen tekst fra instruksjonen eller utkastet, og ingen bruker-id.
    console.log('regenerate-part forsøk', JSON.stringify({ kind: 'post', ...attemptLogEntry(result, mock) }))
    if (!result.ok) return fail(result.error.code, result.error.issues)
    return json({ ok: true, post: result.post })
  } catch (error) {
    console.error('regenerate-part feilet', error)
    return fail('AI_FAILED')
  }
})
