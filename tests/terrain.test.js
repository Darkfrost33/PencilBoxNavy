import { HERO } from '../src/roster.js'
import { t as message } from '../src/i18n.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createMatch,
  active,
  target,
  accept,
  propose,
  bearing,
  restore,
  lever,
  velocity,
  muzzle,
  deckLocal,
  deckPoint,
  legal,
  AP,
} from '../src/game.js'
import { schoolMatch, rookie, ROUTE } from '../src/season.js'
import { Flight, launch } from '../src/physics.js'
import { mapFor, surface, seatBoat, setupGround } from '../src/grounds.js'

// Isolate the original two-boat test lanes for reproducible relay and hill measurements.
function fixture(i){
 const r=ROUTE[i],g=schoolMatch(rookie(),i)
 g.boats.length=2
 Object.assign(g.boats[0],{x:-r.span,z:r.left,angle:r.bearing*Math.PI/180})
 Object.assign(g.boats[1],{x:r.span,z:r.right,angle:r.enemy*Math.PI/180,shield:false})
 return setupGround(g)
}
function aim(g) {
  const b = active(g)
  assert.ok(accept(g, propose(g, 'aim', { angle: bearing(b, target(g), b.guns[0]) })))
  return b
}
test('physical wedges continuously rotate the launch vector without adding energy or changing the other gun', () => {
  const b = active(createMatch([3, 0]))
  const spare = muzzle(b, 1)
  const speed = Math.hypot(...Object.values(velocity(0.6, b)))
  let height = -1,
    angle = -1,
    up = -1
  for (let n = -100; n <= 100; n++) {
    b.shims[0] = n / 100
    const arm = lever(b),
      v = velocity(0.6, b)
    assert.ok(arm.tilt > angle && v.up > up && muzzle(b, 0).y >= height)
    assert.equal(arm.pad > 0, n > 0)
    assert.equal(arm.wedge > 0, n < 0)
    assert.ok(Math.abs(Math.hypot(v.flat, v.up) - speed) < 1e-8)
    assert.deepEqual(muzzle(b, 1), spare)
    angle = arm.tilt
    up = v.up
    height = muzzle(b, 0).y
  }
})
test('notebook hills change the deck pose, muzzle and rigid-body collision height, including on undo', () => {
  const g = fixture(8),
    b = active(g)
  const a = propose(g, 'move', { dx: 3, dz: -3 }),
    y = b.y,
    before = muzzle(b, 0)
  assert.ok(accept(g, a))
  assert.ok(b.y > y + 0.7)
  assert.ok(muzzle(b, 0).y > before.y + 0.6)
  const p = deckLocal(b, deckPoint(b, 0.51, 1.6, 1.3))
  for (const [i, n] of Object.values(p).entries()) assert.ok(Math.abs(n - [0.51, 1.6, 1.3][i]) < 1e-8)
  const f = new Flight(g, 0)
  const r = f.tick(3)
  assert.equal(r.part, 'desk')
  assert.ok(r.hit.y > 0.5)
  assert.ok(Math.abs(r.hit.y - surface(mapFor(g), r.hit.x, r.hit.z)) < 0.04)
  restore(g, a.from)
  assert.deepEqual(muzzle(b, 0), before)
})
test('the ruler bridge crosses the channel but a drag beside it cannot jump the gap', () => {
  const g = schoolMatch(rookie(), 10),
    b = active(g)
  Object.assign(b, { x: -5, z: 0, angle: 0 })
  Object.assign(target(g), { x: 10, z: -5, angle: Math.PI })
  seatBoat(b, mapFor(g))
  const blocked = propose(g, 'move', { dx: 5 })
  assert.equal(blocked.issue, message('move.prop'))
  g.props.forEach((o) => (o.spent = true))
  assert.ok(accept(g, propose(g, 'move', { dx: 5 })))
  assert.equal(b.y, mapFor(g).bridge.h)
  g.ap = AP
  assert.equal(propose(g, 'move', { dz: 3 }).issue, message('move.bridge'))
  assert.ok(accept(g, propose(g, 'move', { dx: 5 })))
  assert.equal(b.x, 5)
})
test('a low shot passes below the suspended beam, a high one passes above and a middle one strikes it', () => {
  const g = fixture(11)
  const b = aim(g)
  function shoot(shim, ms) {
    b.shims[0] = shim
    const f = new Flight(g, ms / 1320)
    let y
    for (let j = 0; j < 650 && !f.result; j++) {
      f.tick(1 / 180)
      if (!f.relay && Math.abs(f.ball.position.x) < 0.2) y = f.ball.position.y
    }
    return { y, r: f.tick(2) }
  }
  assert.equal(shoot(-1, 960).r.part, 'cover')
  const high = shoot(1, 760)
  assert.ok(high.y > 4.61 && high.r.damage > 0)
  const h = fixture(11)
  assert.ok(accept(h, propose(h, 'move', { dx: 2, dz: 1 })))
  aim(h)
  Object.assign(b, active(h))
  const low = shoot(-1, 980)
  assert.ok(low.y < 3.51 && low.r.part === 'hull')
})
test('starred objects really hit a tray or ruler before delivering one damage result, then leave the map', () => {
  for (const [stage, ms, kind] of [
    [8, 650, message('prop.gum')],
    [9, 610, message('prop.gum')],
    [10, 650, message('prop.pencil')],
    [11, 780, message('prop.gum')],
  ]) {
    const g = fixture(stage)
    target(g).shield=false // isolate the relay collision from the VIP's first block
    aim(g).shims[0] = stage === 11 ? -1 : 0
    const f = launch(g, ms / 1320)
    assert.ok(g.props.every((o) => !o.spent))
    const r = f.tick(4)
    assert.equal(r.part, 'relay')
    assert.ok(f.relay.start < f.impactTime && r.damage > 20 && r.text.includes(kind))
    assert.equal(r, f.tick(1))
    g.props[f.relay.id].spent = true
    const next = new Flight(g, ms / 1320)
    next.tick(4)
    assert.notEqual(next.relay?.id, f.relay.id)
  }
})
test('an off-line eraser can knock a prop away and still miss, without guaranteed damage', () => {
  const g = fixture(6)
  aim(g).shims[0] = -1
  let miss = false
  for (let ms = 400; ms < 680; ms += 10) {
    const f = new Flight(g, ms / 1320),
      r = f.tick(4)
    if (f.relay && !r.damage) {
      miss = true
      break
    }
  }
  assert.ok(miss)
})
test('all free-play starting positions avoid props on both sides', () => {
  for (let m = 0; m < 7; m++)
    for (let hull = 0; hull < 4; hull++) {
      const g = createMatch([hull, hull], false, [0, 1], [0, 0], m)
      for (const b of g.boats) assert.equal(legal(b, g.boats[1 - b.side], mapFor(g)), '')
    }
})
test('crosswind switches every round and deflects long shots more than short ones',()=>{
 const g=createMatch([0,1],false,[HERO,HERO],[0,0],7)
 const delta=time=>[1,2].reduce((v,round)=>{g.round=round;const f=new Flight(g,.7);f.tick(time);return v+(round===1?1:-1)*f.ball.position.z},0)
 assert.ok(delta(.3)>0 && delta(.6)>3*delta(.3))
})
