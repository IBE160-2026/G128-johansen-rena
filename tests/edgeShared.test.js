import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EDGE_SHARED } from '../scripts/sync-edge-shared.mjs'

// Story 2.4: Edge Function generate-trip bruker kopier av de rene filene i supabase/functions/_shared/.
// Kjør `npm run sync:edge` når denne feiler.
for (const [from, to] of EDGE_SHARED) {
  test(`supabase/functions/_shared/${to} er lik ${from}`, () => {
    const original = readFileSync(new URL(`../${from}`, import.meta.url), 'utf8')
    const copy = readFileSync(new URL(`../supabase/functions/_shared/${to}`, import.meta.url), 'utf8')
    assert.equal(copy, original)
  })
}

test('alle relative importer i kopiene finnes også i _shared', () => {
  const names = EDGE_SHARED.map(([, to]) => to)
  for (const name of names.filter((n) => n.endsWith('.js'))) {
    const source = readFileSync(new URL(`../supabase/functions/_shared/${name}`, import.meta.url), 'utf8')
    for (const [, spec] of source.matchAll(/from\s*['"](\.\/[^'"]+)['"]/g)) assert.ok(names.includes(spec.slice(2)), `${name} importerer ${spec}`)
  }
})
