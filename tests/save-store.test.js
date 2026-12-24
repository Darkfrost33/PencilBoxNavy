import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSaveStore } from '../src/save-store.js'
import { makeRoom, readRoom, saveRoom } from '../src/local-room.js'
import { lastRoster, roster, saveRoster } from '../src/loadouts.js'
import {
  ROUTE, INTERNATIONAL, STAGES, balance, campaignKey, cupUnlocked, graduate, nextStage, previewSeason,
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

test('stage IDs keep rewards and Cup access across schedule insertions and reordering', (t) => {
  const records = fakeStorage(t)
  const original = previewSeason(ROUTE.length + 3)
  original.levels = [2, 3, 2, 1]
  assert.ok(saveSeason(original))
  const snapshot = JSON.parse(records.get(key))
  assert.equal(snapshot.version, 1)
  assert.equal(snapshot.cleared, undefined)
  assert.equal(snapshot.hull, undefined)
  // Model an earlier release where two matches had not been added yet.
  const added = [ROUTE[3], INTERNATIONAL[1]]
  snapshot.ids.stages = snapshot.ids.stages.filter((id) => !added.some((stage) => stage.id === id)).reverse()
  const raw = JSON.stringify(snapshot)
  records.set(key, raw)
  const s = readSeason()
  assert.equal(records.get(key), raw)
  assert.equal(s.cleared, ROUTE.length - 1)
  assert.equal(s.international, 2)
  assert.ok(cupUnlocked(s))
  assert.equal(balance(s), balance(original) - 2)
  assert.ok(unlocked(s).includes(INTERNATIONAL[2].pilot))
  assert.ok(!unlocked(s).includes(INTERNATIONAL[1].pilot))
  assert.equal(schoolMatch(s).stageId, added[0].id)
  assert.equal(nextStage(s, true), ROUTE.length + 1)
  assert.throws(() => schoolMatch(s, INTERNATIONAL[3].id), /Locked/)
  const win = (stage) => {
    const g = schoolMatch(s, stage.id)
    for (const b of g.boats) if (b.team !== g.boats[0].team) b.hp = 0
    g.phase = 'over'
    return graduate(s, g)
  }
  assert.ok(!win(INTERNATIONAL[2]))
  assert.ok(win(added[1]))
  assert.ok(!win(added[1]))
  assert.equal(nextStage(s, true), ROUTE.length + 3)
  assert.ok(saveSeason(s))
  assert.ok(cupUnlocked(readSeason()))
  assert.ok(stageCleared(readSeason(), ROUTE.length + 2))
  assert.ok(win(added[0]))
  assert.ok(saveSeason(s))
  assert.deepEqual(readSeason(), original)
  resetSeason(s)
  assert.deepEqual(s, rookie())
})

test('a removed fleet can be recovered for this session without overwriting the stored profile', (t) => {
  const records = fakeStorage(t)
  const s = previewSeason(ROUTE.length + 1)
  assert.ok(saveSeason(s))
  const data = JSON.parse(records.get(key))
  data.ids.cup = { scoutPilot: 'retired' }
  const raw = JSON.stringify(data)
  records.set(key, raw)
  assert.deepEqual(readSeason(), s)
  assert.ok(seasonSessionOnly())
  assert.equal(saveSeason(s), false)
  assert.equal(records.get(key), raw)
  records.delete(key)
  assert.ok(saveSeason(s))
})

test('local drafts also protect future versions before their first write and stay independent', (t) => {
  const records = fakeStorage(t)
  const room = makeRoom('2v2'), lineup = roster(true)
  const roomKey = 'pencilbox.local-room.v1'
  const lineupKey = 'pencilbox.lineup.v1.solo'
  const raw = '{"version":50}'
  records.set(roomKey, raw)
  records.set(lineupKey, raw)
  assert.equal(saveRoom(room), false)
  assert.equal(saveRoster(lineup), false)
  assert.deepEqual(readRoom(), room)
  assert.deepEqual(lastRoster(true), lineup)
  assert.ok(saveRoster(roster(false)))
  assert.equal(records.get(roomKey), raw)
  assert.equal(records.get(lineupKey), raw)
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
    ...[['unknown'], [STAGES[0].id, STAGES[0].id]].map((stages) =>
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
