// Kopierer de rene filene som Edge Functions (generate-trip, regenerate-part og purge-media) bruker, til supabase/functions/_shared/ (Story 2.4, AD-1).
// Supabase CLI tar bare med filer under supabase/functions/ ved utlegging. Kjør `npm run sync:edge` etter endringer
// i filene under; tests/edgeShared.test.js feiler hvis kopiene ikke er like originalene.
import { copyFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const EDGE_SHARED = [
  ['src/lib/aiDraft.js', 'aiDraft.js'],
  ['src/lib/validate.js', 'validate.js'],
  ['src/lib/geo.js', 'geo.js'],
  ['src/lib/mockAgent.js', 'mockAgent.js'],
  ['src/seed/demo-trip.json', 'demo-trip.json'],
  // regenerate-part (Story 6.1): forslag til én post og kontrollen for bare den posten
  ['src/lib/aiRegenerate.js', 'aiRegenerate.js'],
  ['src/lib/draftEdit.js', 'draftEdit.js'],
  // purge-media (personvern for bilder): mediaRetention.js og det den importerer
  ['src/lib/purgeMedia.js', 'purgeMedia.js'],
  ['src/lib/mediaRetention.js', 'mediaRetention.js'],
  ['src/lib/core.js', 'core.js'],
  ['src/lib/scoring.js', 'scoring.js'],
]

const root = new URL('../', import.meta.url)
const target = new URL('supabase/functions/_shared/', root)

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(target, { recursive: true })
  for (const [from, to] of EDGE_SHARED) {
    copyFileSync(new URL(from, root), new URL(to, target))
    console.log(`${from} → supabase/functions/_shared/${to}`)
  }
}
