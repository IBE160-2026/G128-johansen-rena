// Edge Function purge-media: personvern for bilder (PRD §8.6, arbeidsmøtet 2026-12-03).
// Sletter galleribilder (`photos`) og bildebevis på innsendinger (`submissions.storage_path`) på publiserte turer
// som sluttet for minst 30 dager siden (regnet i dato for Europe/Oslo). Regelen ligger i den rene modulen
// mediaRetention.js (kopi i _shared/, se scripts/sync-edge-shared.mjs), den samme som demo bruker.
//
// - Filene slettes med Storage-API-et (`remove`), aldri ved å skrive i storage.objects.
// - En rad fjernes (`photos`) eller nullstilles (`submissions.storage_path`) bare når filen er slettet. Innsendingen
//   beholdes med status, så poengene står (AD-5). Feiler noe, tar neste kjøring resten (idempotent).
// - Kjøres daglig av Supabase Cron (oppsett i README, «Personvern for bilder»). Kallet må ha headeren
//   `x-purge-token` lik secret-en PURGE_MEDIA_TOKEN. Service-rollen brukes bare her på serveren.
//
// Secrets (settes med `supabase secrets set`, aldri i repoet):
//   PURGE_MEDIA_TOKEN   den hemmelige nøkkelen kalleren må sende
import { createClient } from 'npm:@supabase/supabase-js@2.118.0'
import { purgeExpired, sameToken } from '../_shared/purgeMedia.js'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const fail = (code: string, status: number) => json({ ok: false, error: { code } }, status)

// Logikken ligger i den rene modulen purgeMedia.js (testet i tests/purgeMedia.test.js). Her er bare HTTP og nøkler.
Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail('INVALID_REQUEST', 405)
  const expected = Deno.env.get('PURGE_MEDIA_TOKEN') ?? ''
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!expected || !url || !serviceKey) {
    console.error('PURGE_MEDIA_TOKEN, SUPABASE_URL eller SUPABASE_SERVICE_ROLE_KEY mangler i Edge Function')
    return fail('NOT_CONFIGURED', 503)
  }
  if (!(await sameToken(req.headers.get('x-purge-token') ?? '', expected))) return fail('UNAUTHORIZED', 401)

  try {
    const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const result = await purgeExpired(supabase, { log: (...args: unknown[]) => console.error(...args) })
    console.log('purge-media', JSON.stringify(result))
    return json({ ok: true, data: result })
  } catch (error) {
    console.error('purge-media feilet', error)
    return fail('PURGE_FAILED', 500)
  }
})
