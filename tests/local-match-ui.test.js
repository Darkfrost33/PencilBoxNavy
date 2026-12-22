import test from 'node:test'
import assert from 'node:assert/strict'
import { finishShot } from '../src/game.js'
import { makeRoom, matchSpec } from '../src/local-room.js'
import { localOpening, localResults, localTurn, localLoss } from '../src/local-match-ui.js'
import { startMatch } from '../src/matches.js'
import { t } from '../src/i18n.js'

const play = (room) => startMatch({ kind: 'local', spec: matchSpec(room) })

test('local handoff and outcome follow the selected seats even when the first player is a CPU', () => {
  const room = makeRoom('3v3')
  room.seats[0].controller = 'cpu'
  room.seats[3].controller = 'local'
  const g = play(room)
  assert.equal(localTurn(g), t('local.rules'))
  assert.equal(localLoss(g), true)
  g.turn = 3
  const handoff = localTurn(g)
  assert.ok(handoff.includes(t('local.player', { number: 4 })))
  assert.ok(handoff.includes(g.boats[3].perk.name))
  assert.ok(handoff.includes(t('seat.red')))
  // A surviving computer can win on behalf of a defeated human.
  g.turn = 1
  for (const b of g.boats) if (b.side !== g.turn) b.hp = 0
  finishShot(g)
  assert.equal(g.phase, 'over')
  assert.equal(localLoss(g), false)
  const stats = g.boats.map(({ side }) => ({ hits: side, shots: side + 10 }))
  const result = localResults(g, stats)
  assert.ok(result.includes(t('local.victory', { team: t('seat.red') })))
  assert.equal(result.match(/class="won"/g).length, 3)
  assert.equal(result.match(/scope="row"/g).length, 6)
  assert.ok(result.indexOf('1 / 11') < result.indexOf('0 / 10'))
  for (const b of g.boats) assert.ok(result.includes(b.perk.name))
})

test('every color is represented in the opening of a six-team spectator match', () => {
  const room = makeRoom('ffa')
  for (const seat of room.seats) seat.controller = 'cpu'
  const g = play(room)
  const opening = localOpening(g)
  for (const b of g.boats) assert.ok(opening.includes(t('seat.' + b.team)))
  assert.equal(localTurn(g), t('local.spectate'))
  assert.equal(localLoss(g), false)
})
