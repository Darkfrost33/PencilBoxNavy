import { HERO } from '../src/roster.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyRoster, lastRoster, roster, saveRoster } from '../src/loadouts.js'

function storage(t, fake) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: fake })
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  })
}
test('two local modes save distinct snapshots, editing a draft never mutates the last match', (t) => {
  const data = new Map()
  storage(t, { getItem: (key) => data.get(key), setItem: (key, v) => data.set(key, v) })
  assert.equal(lastRoster(true), null)
  const first = { ...roster(true), pilots: [2, 3], ammo: [1, 2] }
  assert.ok(saveRoster(first))
  assert.ok(saveRoster(roster(false)))
  const old = copyRoster(first)
  first.pilots[0] = 1
  lastRoster(true).types[0] = 2
  assert.deepEqual(lastRoster(true), old)
  assert.deepEqual(lastRoster(false), roster(false))
})
test('bad JSON, missing slots and obsolete choices all fall back to the roster', (t) => {
  let value
  storage(t, { getItem: () => JSON.stringify(value) })
  for (const bad of [
    undefined,
    null,
    [],
    true,
    roster(false),
    { ...roster(true), pilots: [0, HERO] },
    { ...roster(true), types: [0] },
    { ...roster(true), ammo: ['1', 0] },
    { ...roster(true), ammo: [-1, 0] },
  ]) {
    value = bad
    assert.equal(lastRoster(true), null)
  }
})
test('a blocked local save can still be reused in this game session', (t) => {
  storage(t, {
    getItem() {
      throw Error('no data')
    },
    setItem() {
      throw Error('full')
    },
  })
  const pick = { ...roster(false), pilots: [3, 7] }
  assert.equal(saveRoster(pick), false)
  assert.deepEqual(lastRoster(false), pick)
})
