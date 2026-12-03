import test from 'node:test'
import assert from 'node:assert/strict'
import { installRandomUUID, uuidFromBytes } from '../src/lib/uuid.js'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

test('uuidFromBytes gir en gyldig versjon 4, også fra bare nuller og bare 0xff', () => {
  assert.equal(uuidFromBytes(new Uint8Array(16)), '00000000-0000-4000-8000-000000000000')
  assert.equal(uuidFromBytes(new Uint8Array(16).fill(255)), 'ffffffff-ffff-4fff-bfff-ffffffffffff')
  assert.match(uuidFromBytes(Uint8Array.from({ length: 16 }, (_, i) => i * 17)), V4)
})

test('uuidFromBytes endrer ikke bytene den får, og krever 16 byte', () => {
  const bytes = new Uint8Array(16).fill(255)
  uuidFromBytes(bytes)
  assert.deepEqual([...bytes], new Array(16).fill(255))
  assert.throws(() => uuidFromBytes(new Uint8Array(15)), /16 byte/)
  assert.throws(() => uuidFromBytes(null), /16 byte/)
})

test('reserven legges bare til når randomUUID mangler', () => {
  const insecure = { getRandomValues: (array) => globalThis.crypto.getRandomValues(array) }
  assert.equal(installRandomUUID(insecure), true)
  const ids = new Set(Array.from({ length: 1000 }, () => insecure.randomUUID()))
  assert.equal(ids.size, 1000)
  for (const id of ids) assert.match(id, V4)

  const original = () => 'egen'
  const secure = { randomUUID: original, getRandomValues: insecure.getRandomValues }
  assert.equal(installRandomUUID(secure), false)
  assert.equal(secure.randomUUID, original)
  assert.equal(installRandomUUID(undefined), false)
  assert.equal(installRandomUUID({}), false, 'uten getRandomValues lages ingen reserve')
})
