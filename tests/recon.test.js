import { test } from 'node:test'
import assert from 'node:assert/strict'
import practice from '../data/practice.json' with { type: 'json' }
import {
  accept, active, applyImpact, arenaAim, commitPosition, createLocalMatch, createMatch, createMatchFromSpec,
  estimate, finishShot, prepareTurn, propose, target,
} from '../src/game.js'
import { wind } from '../src/grounds.js'
import { makeRoom, matchSpec } from '../src/local-room.js'
import { launch } from '../src/physics.js'
import {
  WAKE_LIFETIME, advanceRecon, detected, fireContact, homeChart, impactVisible, inView, observeFleet, recordSalvo, startRecon,
} from '../src/recon.js'
import { startMovement, advanceMovement, displayState } from '../src/runtime/movement.js'
import { wakePose } from '../src/sea-mist.js'
import { sightRange } from '../src/scope.js'
import { INTERNATIONAL, STAGES, cupLoadout, previewSeason, rookie, schoolMatch } from '../src/season.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'

const middle = () => 0.5
const point = ({ x, z }) => ({ x, z })
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
function cup(id = 'sumi', kit = {}, random) {
  const run = previewSeason(STAGES.length)
  run.cup = { ...cupLoadout(run), ...kit }
  const g = schoolMatch(run, id, random)
  g.shotSeed = 0.5
  return g
}

test('each fleet starts with only its own positions and no passive enemy markers', () => {
  for (const stage of INTERNATIONAL) {
    for (const random of [undefined, () => 0.85]) {
      const g = cup(stage.id, {}, random)
      assert.equal(homeChart(g), g.recon.charts[0])
      for (const chart of g.recon.charts) {
        const friends = g.boats.filter((b) => b.team === chart.team)
        assert.deepEqual(chart.visible, new Set(friends.map((b) => b.side)))
        assert.deepEqual(chart.circles, friends.map((b) => ({ ...point(b), r: b.ship.sight })))
        assert.equal(chart.seen.size, 0)
        assert.equal(chart.memory.length, 0)
        assert.deepEqual(chart.waves, [])
        assert.equal(chart.echoes.size, 0)
      }
      const before = structuredClone(g.recon)
      observeFleet(g)
      assert.deepEqual(g.recon, before)
      for (const b of g.boats) assert.equal(detected(g, b), b.team === active(g).team)
    }
  }
})

test('a passing contact is identical for both fleets with smooth, skipped or reduced animation', () => {
  function cross(side, frames) {
    const g = cup('sumi', { scout: 'swift' })
    g.turn = side
    const scout = active(g), rival = g.boats[5 - side], sign = side === 2 ? -1 : 1
    // The scouts pass just inside visual range, starting and ending outside it.
    Object.assign(scout, { x: sign * 60, z: -10 })
    Object.assign(rival, { x: sign * 10.5, z: 0 })
    startRecon(prepareTurn(g))
    const chart = g.recon.charts[scout.teamSlot]
    const move = propose(g, 'move', { dz: 20 })
    assert.ok(accept(g, move))
    const voyage = startMovement(g, move, !frames)
    assert.equal(!!voyage, !!frames)
    for (const fraction of frames ?? []) {
      advanceMovement(voyage, fraction * voyage.duration - voyage.age)
      const before = structuredClone(g.recon)
      displayState(g, voyage)
      assert.deepEqual(g.recon, before)
      assert.equal(chart.visible.has(rival.side), fraction === .5)
      assert.equal(scout.z, 10)
    }
    if (voyage) advanceMovement(voyage, voyage.duration)
    observeFleet(g)
    assert.ok(!chart.visible.has(rival.side))
    assert.deepEqual(chart.memory, [point(rival)])
    return g.recon
  }
  for (const side of [2, 3]) {
    const animated = cross(side, [.1, .5, .9])
    assert.deepEqual(cross(side, [.1]), animated)
    assert.deepEqual(cross(side, null), animated)
  }
})

test('the scope never projects hidden hulls or measures a stale fix, even under the reticle', () => {
  const g = cup()
  const seen = g.boats[3]
  const board = {
    scopeCenter: { x: 200, y: 100 },
    screen(b) {
      assert.equal(b.side, seen.side)
      return { x: 208, y: 100 }
    },
  }
  const range = () => sightRange(g, active(g), board)
  const foe = g.foe
  assert.equal(range(), undefined)
  recordSalvo(g, { hit: seen })
  assert.equal(range(), distance(active(g), seen))
  for (let i = 0; i < 3; i++) advanceRecon(g)
  assert.deepEqual(homeChart(g).memory, [point(seen)])
  assert.equal(range(), undefined)
  assert.equal(g.foe, foe)
  g.phase = 'over'
  assert.ok(g.boats.every((b) => detected(g, b)))
})

test('a grazing pass reveals the same water at low and high frame rates', () => {
  function probe(dt) {
    const g = cup()
    const ship = g.boats[1]
    Object.assign(ship, { x: 10.3, z: -5.54 })
    const f = launch(g, .95, false)
    while (!f.result && f.elapsed < 8) f.tick(dt, false, (step) => observeFleet(g, step))
    assert.ok(homeChart(g).memory.some((p) => distance(p, ship) === 0))
    return homeChart(g)
  }
  assert.deepEqual(probe(.1), probe(1 / 60))
})

test('an unseen opposing miss cannot draw a splash marker on the home chart', () => {
  const g = cup()
  const own = { hit: point(g.boats[0]) }, away = { hit: point(g.boats[1]) }
  assert.ok(impactVisible(g, away))
  finishShot(g)
  assert.ok(impactVisible(g, own))
  assert.ok(!impactVisible(g, away))
})

function launchScout(g) {
  g.turn = 2
  prepareTurn(g)
  const { angle, power } = arenaAim(active(g), g.boats[1], g.gun, wind(g))
  assert.ok(accept(g, propose(g, 'aim', { angle })))
  commitPosition(g)
  const before = structuredClone(g.recon)
  const f = launch(g, power, true, middle)
  assert.deepEqual(g.recon, before, 'cinematic prediction cannot discover water or ships')
  assert.equal(f.balls.length, 3)
  return f
}

test('three live pellets reveal their paths only to their fleet, then light all landings including misses', () => {
  const g = cup()
  const f = launchScout(g)
  const [home, away] = g.recon.charts
  const enemy = g.boats[1], radius = active(g).ship.shellSight
  const baseline = home.explored.length
  const opponentChart = structuredClone(away)
  let sightedBeforeImpact = false, hit
  while (!hit && f.elapsed < 8) {
    hit = f.tick(0.05)
    observeFleet(g, f)
    if (!f.contacts.length && detected(g, enemy)) sightedBeforeImpact = true
    for (const [i, ball] of f.balls.entries()) {
      const contact = f.contacts.find((r) => r.pellet === i)
      const center = contact?.hit ?? ball.position
      assert.ok(home.circles.some((c) => c.r === radius && distance(c, center) === 0))
    }
    assert.equal(home.flares.length, 0)
  }
  assert.ok(sightedBeforeImpact && hit)
  assert.deepEqual(away, opponentChart)
  assert.ok(home.explored.length > baseline)
  assert.ok(f.contacts.some((item) => item.damage) && f.contacts.some((item) => !item.damage))
  applyImpact(g, hit)
  assert.deepEqual(home.flares.map(point), f.contacts.map((c) => point(c.hit)))
  assert.ok(home.flares.every((c) => c.r === radius))
  assert.equal(away.flares.length, 0)
  for (let i = 0; i < 5; i++) {
    finishShot(g)
    assert.ok(detected(g, enemy) && inView(g, enemy))
  }
  finishShot(g)
  assert.ok(!detected(g, enemy) && !inView(g, enemy))
  assert.equal(home.flares.length, 0)
  assert.ok(home.memory.some((p) => distance(p, enemy) === 0))
  assert.ok(home.explored.length > baseline)
})

test('a split salvo still records every landing when an interception changes the primary result', () => {
  const g = cup('aegean')
  const captain = g.boats[1], escort = g.boats[5]
  Object.assign(escort, { x: captain.x, z: captain.z + 8.5, angle: captain.angle, intercepts: 1 })
  const f = launchScout(g)
  let hit
  while (!hit && f.elapsed < 8) hit = f.tick(0.05)
  assert.equal(hit.victim, escort.side)
  assert.ok(hit.damage && hit.others.some((c) => c.victim === captain.side && c.blocked))
  assert.equal(f.contacts.length, 3)
  applyImpact(g, hit)
  assert.deepEqual(homeChart(g).flares.map(point), f.contacts.map((c) => point(c.hit)))
  assert.equal(escort.intercepts, 0)
})

test('a lost contact stays at the last observed point until an empty sweep clears it', () => {
  const g = cup()
  const chart = homeChart(g), enemy = g.boats[1], last = point(enemy)
  recordSalvo(g, { hit: { x: 999, z: 999 } })
  assert.equal(chart.flares.length, 0)
  recordSalvo(g, { hit: last })
  assert.equal(fireContact(g, middle), enemy)
  for (let i = 0; i < 2; i++) {
    advanceRecon(g)
    assert.ok(detected(g, enemy))
  }
  advanceRecon(g)
  assert.equal(chart.flares.length, 0)
  enemy.x += 16
  observeFleet(g)
  assert.ok(!detected(g, enemy))
  assert.deepEqual(chart.memory, [last])
  assert.deepEqual(point(fireContact(g, () => 0)), last)
  recordSalvo(g, { hit: last })
  assert.ok(!detected(g, enemy))
  assert.equal(chart.seen.has(enemy.side), false)
  assert.deepEqual(chart.memory, [])
})

test('a jammer hides a ship inside a lighted patch until the jammer leaves or the sweep gets closer', () => {
  const g = cup('ice')
  const enemy = g.boats[1], jammer = g.boats[5]
  const radius = active(g).ship.shellSight
  const light = (fraction) => recordSalvo(g, { hit: { x: enemy.x - radius * fraction, z: enemy.z } })
  assert.ok(distance(jammer, enemy) < jammer.ship.jamRadius)
  light(0.8)
  assert.ok(inView(g, enemy) && !detected(g, enemy))
  const original = point(jammer)
  jammer.z = enemy.z - jammer.ship.jamRadius - 1
  observeFleet(g)
  assert.ok(detected(g, enemy))
  Object.assign(jammer, original)
  observeFleet(g)
  assert.ok(!detected(g, enemy))
  light(0.5)
  assert.ok(detected(g, enemy))
})

test('a real splash produces a broad, source-facing reflection which never tracks a hidden ship', () => {
  for (const sign of [-1, 1]) {
    const g = cup(), chart = homeChart(g)
    const ship = g.boats[1]
    g.boats[3].hp = g.boats[5].hp = 0
    recordSalvo(g, { hit: { x: -30, z: 0 } })
    assert.deepEqual(chart.waves, [])
    const hit = { x: ship.x + 21 * sign, z: ship.z }
    recordSalvo(g, { landings: [{ hit }, { hit: { x: ship.x, z: 25 } }] })
    assert.equal(chart.waves.length, 1)
    assert.deepEqual(g.recon.charts[1].waves, [])
    const [wave] = chart.waves
    assert.deepEqual(Object.keys(wave).sort(), ['until', 'x', 'yaw', 'z'])
    assert.ok(distance(wave, ship) > 0)
    const initial = wakePose(wave, chart.step, 0)
    assert.ok(initial.width > 2 * Math.hypot(ship.w, ship.d))
    const nx = Math.sin(wave.yaw), nz = Math.cos(wave.yaw)
    assert.ok(nx * sign > .7)
    for (const age of [0, .1, 1, 8]) {
      const pose = wakePose(wave, 0, age)
      // The whole strip is on one side of the estimate. No closed contour.
      assert.ok((pose.x - wave.x) * nx + (pose.z - wave.z) * nz > pose.depth / 2)
      assert.ok((pose.x - ship.x) * sign > 0)
    }
    assert.ok(wakePose(wave, 3, 1).opacity < initial.opacity)
    const snapshot = structuredClone(chart.waves)
    ship.z += 15
    observeFleet(g)
    assert.deepEqual(chart.waves, snapshot)
    for (let i = 0; i < WAKE_LIFETIME; i++) advanceRecon(g)
    assert.deepEqual(chart.waves, [])
    assert.equal(wakePose(wave, chart.step, 1).opacity, 0)
  }
})

test('a decoy also needs a nearby impact and can be swept without exposing its owner', () => {
  const g = cup('samba')
  const chart = homeChart(g), owner = g.boats.find((b) => b.ship.decoy)
  assert.equal(chart.waves.length, 0)
  recordSalvo(g, { hit: { x: 24, z: -5 } })
  assert.equal(chart.waves.length, 4)
  const fake = chart.waves.at(-1)
  assert.ok(distance(fake, owner) > active(g).ship.shellSight)
  recordSalvo(g, { hit: fake })
  assert.ok(!detected(g, owner))
  assert.equal(chart.waves.length, 3)
  assert.ok(chart.waves.every((wave) => distance(wave, fake) > active(g).ship.shellSight))
  for (let i = 0; i < WAKE_LIFETIME; i++) advanceRecon(g)
  g.round++
  observeFleet(g)
  assert.deepEqual(chart.waves, [])
})

test('a blind opening shot searches the board without accessing hidden hull positions', () => {
  const g = cup()
  finishShot(g)
  assert.equal(fireContact(g), null)
  const plan = cpuPlan(g, middle)
  const order = structuredClone(g.recon.order)
  for (const b of g.boats.filter((b) => b.team !== active(g).team)) b.z += 5
  const next = cpuPlan(g, middle)
  assert.deepEqual(g.recon.order, order)
  assert.equal(next.angle, plan.angle)
  assert.equal(homeChart(g).waves.length, 0)
})

test('both CPU barrels aim and charge from anonymous chart data, even when a decoy attracts fire', () => {
  const g = cup('sumi', { support: 'decoy' })
  finishShot(g)
  const shooter = active(g), chart = g.recon.charts[1]
  assert.equal(shooter.guns.length, 2)
  recordSalvo(g, { hit: { x: -20, z: 6 } })
  assert.equal(chart.waves.length, 4)
  for (const gun of shooter.guns.keys()) {
    assert.equal(g.gun, gun)
    // The first barrel picks a false wake. The second chooses a return
    // on the locked heading rather than drawing a new random bearing.
    const draws = gun ? [] : [.99]
    const plan = cpuPlan(g, () => draws.shift() ?? middle())
    const clue = g.recon.order
    if (!gun) assert.deepEqual(point(clue), point(chart.waves[3]))
    else {
      assert.ok(chart.waves.some((wave) => distance(wave, clue) === 0))
      assert.ok(Math.abs(plan.angle) < .06)
    }
    assert.equal(clue.side, undefined)
    assert.notDeepEqual(point(clue), point(target(g)))
    shooter.shims[gun] = cpuArc(g)
    assert.ok(accept(g, propose(g, 'ruler', { value: cpuRuler(g, middle) })))
    const aim = arenaAim(shooter, clue, gun, wind(g))
    assert.equal(plan.angle, aim.angle)
    if (!g.followUp) assert.ok(accept(g, propose(g, 'aim', { angle: plan.angle })))
    const power = estimate(g, middle)
    assert.equal(power, arenaAim(shooter, clue, gun, wind(g)).power)
    // Collision targeting must not leak a later correction into the selected charge.
    const actual = target(g), before = { x: actual.x, h: actual.h, evaded: actual.evaded }
    const noisy = estimate(g, () => 0.7)
    Object.assign(actual, { x: actual.x + 20, h: actual.h + 2, evaded: true })
    assert.equal(estimate(g, middle), power)
    assert.equal(estimate(g, () => 0.7), noisy)
    Object.assign(actual, before)
    finishShot(g)
    assert.equal(g.recon.order, null)
  }
})

test('recon hooks are inert outside the international campaign, including open-water practice', () => {
  const local = createLocalMatch(matchSpec({ ...makeRoom('3v3'), arena: 'atlas' }))
  for (const g of [createMatch(), schoolMatch(rookie()), createMatchFromSpec(practice.worldSquads), local]) {
    const before = structuredClone(g)
    observeFleet(g)
    recordSalvo(g, { hit: target(g) })
    advanceRecon(g)
    assert.equal(homeChart(g), undefined)
    assert.ok(g.boats.every((b) => detected(g, b) && inView(g, b)))
    assert.deepEqual(g, before)
  }
})
