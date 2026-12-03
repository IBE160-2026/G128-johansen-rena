// Sjekker at produksjonsbygget i dist/ ikke inneholder serverhemmeligheter (Story 7.4).
// Kjøres av Vercel etter `npm run build` (vercel.json): et treff gir exit-kode 1, og deployen stopper.
// Mappen kan gis som første argument (`node scripts/check-dist.mjs <mappe>`). Standard er dist/.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// supabase-js har selv teksten `sb_secret_` (den sjekker prefikset på nøkler), så for den ser vi etter en hel nøkkel:
// prefikset fulgt av minst 16 nøkkeltegn. Navnene på variablene skal ikke finnes i bygget i det hele tatt.
export const SECRET_PATTERNS = [
  { name: 'sb_secret_', regex: /sb_secret_[A-Za-z0-9_-]{16,}/ },
  { name: 'sk-ant-', regex: /sk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'service_role', regex: /service_role/ },
  { name: 'SUPABASE_SECRET_KEY', regex: /SUPABASE_SECRET_KEY/ },
  { name: 'ANTHROPIC_API_KEY', regex: /ANTHROPIC_API_KEY/ },
]

/**
 * Finner hemmelighetsmønstrene i en tekst.
 * @param {string} text
 * @returns {string[]} navnene på mønstrene som finnes, i rekkefølgen i SECRET_PATTERNS
 */
export function findSecrets(text) {
  const value = String(text ?? '')
  const hits = SECRET_PATTERNS.filter(({ regex }) => regex.test(value)).map(({ name }) => name)
  if (hasServiceRoleJwt(value)) hits.push('service_role-JWT')
  return hits
}

const JWT = /eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g

// En gammel Supabase-nøkkel er en JWT, og rollen står base64-kodet i innholdet. Bare rollen service_role er hemmelig;
// anon-nøkkelen er offentlig og gir ikke treff.
function hasServiceRoleJwt(text) {
  for (const [, payload] of text.matchAll(JWT)) {
    try {
      if (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))?.role === 'service_role') return true
    } catch {
      // ikke en JWT likevel
    }
  }
  return false
}

function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? listFiles(path) : [path]
  })
}

/**
 * Går gjennom alle filene i en mappe.
 * @param {string} dir
 * @returns {Array<{ file: string, matches: string[] }>} filene med treff, med sti relativt til mappen
 */
export function scanDir(dir) {
  return listFiles(dir)
    .map((path) => ({ file: relative(dir, path), matches: findSecrets(readFileSync(path, 'latin1')) }))
    .filter((hit) => hit.matches.length > 0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] ?? fileURLToPath(new URL('../dist/', import.meta.url))
  let hits
  try {
    hits = scanDir(dist)
  } catch (error) {
    console.error(`Kunne ikke lese mappen ${dist}. Årsak: ${error.message}. Er bygget laget (npm run build)?`)
    process.exit(1)
  }
  if (hits.length > 0) {
    console.error('Bygget inneholder noe som ser ut som en hemmelighet:')
    for (const { file, matches } of hits) console.error(`  ${join(dist, file)}: ${matches.join(', ')}`)
    process.exit(1)
  }
  console.log(`${dist} er sjekket: ingen hemmeligheter funnet.`)
}
