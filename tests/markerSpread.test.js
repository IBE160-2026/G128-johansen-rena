import test from 'node:test'
import assert from 'node:assert/strict'
import { spreadPoints } from '../src/lib/markerSpread.js'

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

test('punkter som ligger fritt blir stående', () => {
  const input = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 100, y: 0 }]
  assert.deepEqual(spreadPoints(input, 48), input)
})

test('to punkter som overlapper får minste avstand, på linjen mellom dem', () => {
  const [a, b] = spreadPoints([{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 105, y: 100 }], 48)
  assert.ok(gap(a, b) >= 47.99)
  assert.equal(a.y, 100)
  assert.ok(a.x < 100 && b.x > 105)
})

test('punkter på nøyaktig samme sted skilles, og resultatet er likt hver gang', () => {
  const input = [{ id: 'a', x: 50, y: 50 }, { id: 'b', x: 50, y: 50 }, { id: 'c', x: 50, y: 50 }]
  const out = spreadPoints(input, 48)
  for (let i = 0; i < 3; i += 1) for (let j = i + 1; j < 3; j += 1) assert.ok(gap(out[i], out[j]) >= 47, `${i}-${j}`)
  assert.deepEqual(spreadPoints(input, 48), out)
})

test('inngangen endres ikke, og rekkefølge og id følger inngangen', () => {
  const input = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 1, y: 0 }]
  const copy = JSON.parse(JSON.stringify(input))
  const out = spreadPoints(input, 48)
  assert.deepEqual(input, copy)
  assert.deepEqual(out.map((p) => p.id), ['a', 'b'])
})

test('tom liste og ett punkt går greit', () => {
  assert.deepEqual(spreadPoints([], 48), [])
  assert.deepEqual(spreadPoints([{ id: 'a', x: 3, y: 4 }], 48), [{ id: 'a', x: 3, y: 4 }])
})
