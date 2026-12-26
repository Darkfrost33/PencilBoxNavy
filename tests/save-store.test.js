import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSaveStore } from '../src/save-store.js'
import {
  ROUTE, balance, campaignKey, graduate, nextStage, previewSeason,
  readSeason, resetSeason, rookie, saveSeason, schoolMatch, seasonSessionOnly, stageCleared, unlocked,
} from '../src/season.js'

const key = campaignKey('recess')
function fakeStorage(t) {
  const records = new Map()
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (id) => records.get(id), setItem: (id, value) => records.set(id, value) },
  })
  t.after(() => old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage)
  return records
}

test('migrations run in order, leave original bytes intact on read and skip earlier steps', (t) => {
  const records = fakeStorage(t)
  const store = createSaveStore('example', {
    migrations: [({ points }) => ({ wins: points }), ({ wins }) => ({ score: wins * 2 })],
    decode: (data) => Number.isInteger(data.score) ? data : null,
  })
  for (const raw of ['{"points":3}', '{"version":1,"wins":3}', '{"version":2,"score":6}']) {
    records.set('example', raw)
    assert.deepEqual(store.read(), { score: 6 })
    assert.equal(records.get('example'), raw)
    assert.ok(store.write({ score: 7 }))
    assert.deepEqual(JSON.parse(records.get('example')), { version: 2, score: 7 })
  }
})

test('stage IDs keep earned rewards across schedule insertions and reordering', (t) => {
  const records = fakeStorage(t)
  const original = previewSeason(ROUTE.length)
  original.levels = [2, 3, 2, 1]
  assert.ok(saveSeason(original))
  const snapshot = JSON.parse(records.get(key))
  assert.equal(snapshot.version, 1)
  assert.equal(snapshot.cleared, undefined)
  assert.equal(snapshot.hull, undefined)
  // Model an earlier release where two matches had not been added yet.
  const added = [ROUTE[3], ROUTE[8]]
  snapshot.ids.stages = snapshot.ids.stages.filter((id) => !added.some((stage) => stage.id === id)).reverse()
  const raw = JSON.stringify(snapshot)
  records.set(key, raw)
  const s = readSeason()
  assert.equal(records.get(key), raw)
  assert.equal(s.cleared, ROUTE.length - 2)
  assert.equal(balance(s), balance(original) - 2)
  assert.ok(unlocked(s).includes(ROUTE[10].pilot))
  assert.ok(!unlocked(s).includes(added[1].pilot))
  assert.equal(schoolMatch(s).stageId, added[0].id)
  assert.equal(nextStage(s), 3)
  const win = (stage) => {
    const g = schoolMatch(s, stage.id)
    for (const b of g.boats) if (b.team !== g.boats[0].team) b.hp = 0
    g.phase = 'over'
    return graduate(s, g)
  }
  assert.ok(!win(ROUTE[10]))
  assert.ok(!win(added[1]))
  assert.ok(win(added[0]))
  assert.ok(!win(added[0]))
  assert.equal(nextStage(s), 8)
  assert.ok(saveSeason(s))
  assert.ok(stageCleared(readSeason(), 10))
  assert.ok(win(added[1]))
  assert.ok(saveSeason(s))
  assert.deepEqual(readSeason(), original)
  resetSeason(s)
  assert.deepEqual(s, rookie())
})

test('a profile with progress from a different campaign is never overwritten', (t) => {
  const records = fakeStorage(t)
  const run = previewSeason(ROUTE.length)
  assert.ok(saveSeason(run))
  const data = JSON.parse(records.get(key))
  for (const profile of [
    { ...data, cupUnlocked: true },
    { ...data, ids: { ...data.ids, cup: { scoutPilot: 'retired' } } },
    { ...data, ids: { ...data.ids, stages: [...data.ids.stages, 'sumi'] } },
  ]) {
    const raw = JSON.stringify(profile)
    records.set(key, raw)
    assert.deepEqual(readSeason(), rookie())
    assert.ok(seasonSessionOnly())
    assert.equal(saveSeason(run), false)
    assert.equal(records.get(key), raw)
    records.delete(key)
    assert.ok(saveSeason(run))
  }
})

test('unknown, corrupt and replaced records survive edits', (t) => {
  const records = fakeStorage(t)
  const s = previewSeason(2)
  assert.ok(saveSeason(s))
  const good = JSON.parse(records.get(key))
  for (const raw of [
    '{', '[]', 'null', '{}',
    JSON.stringify({ ...good, version: 2 }),
    JSON.stringify({ ...good, version: '1' }),
    JSON.stringify({ ...good, levels: [5, 5, 5, 5] }),
    ...[['unknown'], [ROUTE[0].id, ROUTE[0].id]].map((stages) =>
      JSON.stringify({ ...good, ids: { ...good.ids, stages } })),
  ]) {
    records.set(key, raw)
    assert.deepEqual(readSeason(), rookie())
    assert.ok(seasonSessionOnly())
    assert.equal(saveSeason(s), false)
    assert.deepEqual(readSeason(), s)
    assert.equal(records.get(key), raw)
    records.delete(key)
    assert.ok(saveSeason(s))
    assert.ok(!seasonSessionOnly())
  }
  assert.deepEqual(readSeason(), s)
  const updated = JSON.stringify({ ...good, version: 99 })
  records.set(key, updated)
  assert.equal(saveSeason(rookie()), false)
  assert.equal(records.get(key), updated)
  records.delete(key)
  assert.ok(saveSeason(s))
})
