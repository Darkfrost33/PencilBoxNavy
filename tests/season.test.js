import { t as message } from '../src/i18n.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  commitPosition, applyImpact, bearing, estimate, createMatch,
  FLEET,
  RAD,
  active,
  target,
  legal,
  propose,
  accept,
  finishShot,
  velocity,
} from '../src/game.js'
import { CLASS, HERO } from '../src/roster.js'
import {
  ROUTE,
  rookie,
  schoolMatch,
  validSeason,
  balance,
  graduate,
  unlocked,
  readSeason,
  saveSeason,
} from '../src/season.js'
import { mapFor, MAPS } from '../src/grounds.js'
import { Flight, launch } from '../src/physics.js'

test('rookie starts neutral, upgrades stack with exactly one earned classmate perk', () => {
  const s = rookie()
  assert.equal(balance(s), 0)
  const b = active(schoolMatch(s))
  assert.equal(b.pilot, HERO)
  for (const field of ['hp', 'turn', 'speed']) assert.equal(b[field], FLEET[0][field])
  assert.equal(b.perk.hit, 1)
  assert.equal(b.perk.pace, undefined)
  assert.ok(!validSeason({ ...s, trait: 0 }))
  assert.ok(!validSeason({ ...s, levels: [1, 0, 0, 0] }))
  s.cleared = 12
  s.levels = [1, 3, 4, 4]
  for (let i = 0; i < 12; i++) {
    s.trait = i
    const hero = active(schoolMatch(s, 11))
    assert.equal(hero.perk.trait, CLASS[i].trait)
    assert.equal(hero.max, 106 + (CLASS[i].hp || 0))
    assert.equal(hero.speed, FLEET[0].speed * (1.32 * (CLASS[i].stride || 1)))
    assert.equal(hero.turn, FLEET[0].turn * (1.4 * (CLASS[i].steering || 1)))
    assert.equal(hero.perk.hit, (CLASS[i].hit || 1) * 1.15)
    assert.equal(hero.perk.launch, CLASS[i].launch)
    assert.equal(hero.perk.guard, CLASS[i].guard)
  }
})
test('all stages allow every starting hull and change scenery at least every two matches', () => {
  assert.ok(ROUTE.every((stage) => CLASS[stage.pilot] && MAPS[stage.map]))
  for (let i = 0; i < ROUTE.length; i++) {
    if (i >= 2) assert.ok(ROUTE[i - 1].map !== ROUTE[i].map || ROUTE[i - 2].map !== ROUTE[i].map)
    for (const hull of FLEET.keys()) {
      const g = schoolMatch({ ...rookie(), hull }, i)
      for (const side of [0, 1]) assert.equal(legal(g.boats[side], g.boats[1 - side], mapFor(g)), '')
    }
  }
})
test('complete a 12-stage campaign via real rigid-body hits and grant each reward just once', () => {
  const s=rookie()
  // A deterministic practice partner fires short on each reply. Use a real
  // shooting sweep to find legal hits on new positions and surviving slots.
  for(let i=0;i<12;i++){
    const g=schoolMatch(s)
    assert.equal(g.stage,i)
    assert.ok(!graduate(s,g))
    let shots=0
    while(g.phase!=='over' && shots++ < 30){
      const b=active(g)
      if(!g.turn&&!g.followUp){
        if(i===5&&shots===1)assert.ok(accept(g,propose(g,'move',{dz:3})))
        const angle=bearing(b,target(g),0)
        assert.ok(accept(g,propose(g,'aim',{angle})))
      }
      commitPosition(g)
      const options=[]
      if(!g.turn){
        for(const arc of [0,1,-1]){
          b.shims[g.gun]=arc
          const base=estimate(g,()=>.5)
          for(const corr of [0,.05,-.05,.1,-.1,.15,-.15]){
            const p=Math.min(1,base+corr)
            const r=new Flight(g,p).tick(4)
            if (r.blocked||r.damage||r.lost||r.rescued)options.push({arc,p,value:r.damage+(r.lost?60:0)})
          }
          if(options.length)break
        }
        assert.ok(options.length,'no shot '+i)
      }
      const {arc,p}=options.sort((a,b)=>b.value-a.value)[0]||{arc:0,p:.06}
      b.shims[g.gun]=arc
      const f=new Flight(g,p), r=f.tick(4)
      if(f.relay)g.props[f.relay.id].spent=true
      applyImpact(g,r)
      finishShot(g)
    }
    assert.equal(g.phase, 'over')
    assert.ok(graduate(s, g))
    assert.ok(!graduate(s, g))
    assert.equal(balance(s), i + 1)
    assert.ok(unlocked(s).includes(ROUTE[i].pilot))
    assert.ok(validSeason(s))
  }
  assert.deepEqual(new Set(unlocked(s)), new Set(ROUTE.slice(0, s.cleared).map((row) => row.pilot)))
})
test('losing and replaying cannot grant an upgrade, malformed saves safely reset', (t) => {
  let raw
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => raw, setItem: (_, v) => (raw = v) },
  })
  t.after(() =>
    old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage,
  )
  const s = { ...rookie(), cleared: 3, levels: [0, 2, 0, 1], trait: 9 }
  saveSeason(s)
  assert.deepEqual(readSeason(), s)
  const g = schoolMatch(s)
  g.turn = 1
  target(g).hp = 0
  finishShot(g)
  assert.equal(graduate(s, g), false)
  const replay = schoolMatch(s, 0)
  target(replay).hp = 0
  finishShot(replay)
  assert.equal(graduate(s, replay), false)
  for (const bad of [
    '???',
    JSON.stringify({ ...s, cleared: 13 }),
    JSON.stringify({ ...s, trait: 11 }),
    JSON.stringify({ ...s, levels: [4, 0, 0, 0] }),
  ]) {
    raw = bad
    assert.deepEqual(readSeason(), rookie())
  }
})
test('cover absorbs a low or standard shot, a lob with the same heading and power clears it', () => {
  const g = createMatch()
  g.map = 2
  active(g).angle = 22 * RAD
  const speeds = []
  for (let arc of [-1, 0, 1]) {
    active(g).shims[0] = arc
    speeds.push(velocity(0.6, active(g)).up)
    const f = launch(g, 0.6, true, () => 0),
      r = f.tick(4)
    if (arc === 1) {
      assert.equal(r.part, 'ruler')
      assert.ok(r.damage > 0)
    } else {
      assert.equal(r.part, 'cover')
      assert.equal(r.damage, 0)
      assert.equal(f.cinema, undefined)
    }
  }
  assert.ok(speeds[0] < speeds[1] && speeds[1] < speeds[2])
})
test('split desks reject movement, gap shots miss completely and stationery blocks path', () => {
  const g = createMatch()
  g.map = 1
  const a = propose(g, 'move', { dx: 4.1 })
  assert.equal(a.issue, message('move.gap'))
  assert.equal(accept(g, a), false)
  active(g).angle = 22 * RAD
  const r = new Flight(g, 0.38).tick(4)
  assert.equal(r.part, 'gap')
  assert.equal(r.damage, 0)
  g.map = 2
  assert.equal(propose(g, 'move', { dx: 4, dz: -1 }).issue, message('move.books'))
  g.map = 3
  assert.equal(propose(g, 'move', { dx: 4, dz: -3.2 }).issue, message('move.tower'))
  assert.equal(g.ap, 60)
})

test('opponents can sidestep a pencil tower using real AP, or lob when the wall stays in the way', async () => {
  const { cpuPlan, cpuArc } = await import('../src/tactics.js')
  for (const i of [4, 6, 7]) {
    const g = schoolMatch(rookie(), i)
    const r=ROUTE[i]
    g.boats.length=2
    Object.assign(g.boats[0],{x:-r.span,z:r.left,angle:r.bearing*RAD})
    Object.assign(g.boats[1],{x:r.span,z:r.right,angle:r.enemy*RAD})
    g.turn = 1
    assert.equal(cpuArc(g), i === 7 ? 0 : 1)
    const p = cpuPlan(g, () => 0.5)
    assert.ok(accept(g, p.move))
    assert.ok(accept(g, propose(g, 'aim', { angle: p.angle })))
    assert.ok(g.ap >= 0 && g.ap < 60)
    assert.equal(cpuArc(g), i === 4 ? 1 : 0)
  }
})
