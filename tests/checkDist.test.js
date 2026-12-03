import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SECRET_PATTERNS, findSecrets, scanDir } from '../scripts/check-dist.mjs'

test('findSecrets finner hvert hemmelighetsmønster', () => {
  assert.deepEqual(findSecrets('const k = "sb_secret_N7xQ2vLp9kR4tY8wZ3mB"'), ['sb_secret_'])
  assert.deepEqual(findSecrets('{"role":"service_role"}'), ['service_role'])
  assert.deepEqual(findSecrets('process.env.SUPABASE_SECRET_KEY'), ['SUPABASE_SECRET_KEY'])
  assert.deepEqual(findSecrets('ANTHROPIC_API_KEY=x'), ['ANTHROPIC_API_KEY'])
  const all = 'sb_secret_N7xQ2vLp9kR4tY8wZ3mB sk-ant-api03-AbCdEfGhIjKlMnOpQrStUv service_role SUPABASE_SECRET_KEY ANTHROPIC_API_KEY'
  assert.deepEqual(findSecrets(all), SECRET_PATTERNS.map(({ name }) => name))
})

test('prefikssjekken i supabase-js er ikke en hemmelighet, men en hel nøkkel er det', () => {
  assert.deepEqual(findSecrets('e.startsWith(`sb_publishable_`)||e.startsWith(`sb_secret_`)'), [])
  assert.deepEqual(findSecrets('"sb_secret_kort"'), [])
  assert.deepEqual(findSecrets('"sb_secret_abcdefghij-_0123456"'), ['sb_secret_'])
})

test('findSecrets gir ingen treff på et vanlig bygg', () => {
  assert.deepEqual(findSecrets('const url = "https://x.supabase.co"; const key = "sb_publishable_abc"'), [])
  assert.deepEqual(findSecrets(''), [])
  assert.deepEqual(findSecrets(undefined), [])
})

test('scanDir finner filen med treff, også i undermapper', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-dist-'))
  try {
    mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'index.html'), '<html></html>')
    writeFileSync(join(dir, 'assets', 'ren.js'), 'console.log("sb_publishable_x")')
    assert.deepEqual(scanDir(dir), [])
    writeFileSync(join(dir, 'assets', 'lekk.js'), 'const a = "sb_secret_N7xQ2vLp9kR4tY8wZ3mB"; const b = "ANTHROPIC_API_KEY"')
    assert.deepEqual(scanDir(dir), [{ file: join('assets', 'lekk.js'), matches: ['sb_secret_', 'ANTHROPIC_API_KEY'] }])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

const jwt = (payload) => ['{"alg":"HS256","typ":"JWT"}', JSON.stringify(payload)].map((part) => Buffer.from(part).toString('base64url')).join('.') + '.c2lnbmF0dXJl_x-y'

test('findSecrets finner en Anthropic-nøkkel', () => {
  assert.deepEqual(findSecrets('const k = "sk-ant-api03-AbCdEfGhIjKlMnOpQrStUv_wx-yz"'), ['sk-ant-'])
  assert.deepEqual(findSecrets('"sk-ant-kort"'), [])
})

test('findSecrets finner en JWT med rollen service_role, men ikke anon-nøkkelen', () => {
  const service = jwt({ iss: 'supabase', ref: 'abc', role: 'service_role', iat: 1, exp: 2 })
  const anon = jwt({ iss: 'supabase', ref: 'abc', role: 'anon', iat: 1, exp: 2 })
  assert.ok(!service.includes('service_role'), 'rollen skal bare finnes base64-kodet')
  assert.deepEqual(findSecrets(`const key = "${service}"`), ['service_role-JWT'])
  assert.deepEqual(findSecrets(`const key = "${anon}"`), [])
  assert.deepEqual(findSecrets('eyJhbGciOi.ikke-json.x'), [])
})

test('skriptet gir exit 1 ved lekkasje og manglende mappe, og 0 for en ren mappe', () => {
  const dir = mkdtempSync(join(tmpdir(), 'check-dist-cli-'))
  const run = (folder) => spawnSync(process.execPath, ['scripts/check-dist.mjs', folder], { encoding: 'utf8' })
  try {
    const clean = join(dir, 'ren')
    mkdirSync(clean)
    writeFileSync(join(clean, 'index.js'), 'const key = "sb_publishable_x"')
    assert.equal(run(clean).status, 0)

    const leak = join(dir, 'lekk')
    mkdirSync(leak)
    writeFileSync(join(leak, 'index.js'), 'const key = "sk-ant-api03-AbCdEfGhIjKlMnOpQrStUv"')
    const leaked = run(leak)
    assert.equal(leaked.status, 1)
    assert.match(leaked.stderr, /index\.js: sk-ant-/)

    const missing = run(join(dir, 'finnes-ikke'))
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /Kunne ikke lese mappen/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
