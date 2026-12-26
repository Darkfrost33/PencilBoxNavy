import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bearing, createMatch, RAD, target } from '../src/game.js'
import { launch } from '../src/physics.js'
import { HERO } from '../src/roster.js'

function shots({ power, map = 0, ammo = 0, degrees }) {
  const g = createMatch([0, 1], false, [HERO, HERO], [ammo, 0], map)
  g.shotSeed = .3
  const boat = active(g)
  boat.angle = degrees == null ? boat.angle + bearing(boat, target(g), 0) : degrees * RAD
  const plain = launch(g, power, false)
  g.domain = { target: 1, guaranteed: true }
  return { plain, guided: launch(g, power, false), closeup: launch(g, power, true, () => 0) }
}

// Compare Cannon substeps so camera slow motion cannot affect the check.
function compareApproach(plain, guided) {
  const { step, guidance } = guided
  assert.ok(guidance && guidance.start > step && guidance.duration > 0)
  while (guided.elapsed + step <= guidance.start + 1e-9) {
    plain.tick(step)
    guided.tick(step)
    assert.deepEqual(guided.ball.position, plain.ball.position)
    assert.deepEqual(guided.ball.velocity, plain.ball.velocity)
    assert.deepEqual(guided.ball.quaternion, plain.ball.quaternion)
  }
  assert.ok(guided.ball.position.distanceTo(guidance.origin) < .15)
  assert.ok(guidance.stop == null)
  plain.tick(3 * step)
  guided.tick(3 * step)
  assert.ok(guided.ball.position.distanceTo(plain.ball.position) > 1e-6)
}

function checkLead(guided, originalTime) {
  const lead = originalTime - guided.guidance.start
  assert.ok(lead >= .08 - 2 * guided.step && lead <= .14 + 2 * guided.step, 'turn lead ' + lead)
}

test('short, long, wind-blown and obstructed misses keep their real arc until just before contact', () => {
  for (const shot of [
    { power: .2 }, { power: .92 }, { power: .86, map: 7 },
    { power: .6, map: 2, degrees: 22 },
  ]) {
    const { plain, guided } = shots(shot)
    if (shot.map === 7) assert.notEqual(plain.wind, 0)
    compareApproach(plain, guided)
    assert.equal(plain.tick(4).part, shot.map === 2 ? 'cover' : 'desk')
    checkLead(guided, plain.impactTime)
    assert.equal(guided.tick(4).part, 'hull')
    assert.ok(Math.abs(guided.guidance.stop - guided.impactTime) <= guided.step)
  }
})

test('a shot over a gap turns before crossing desk height', () => {
  const { plain, guided } = shots({ map: 1, power: .38, degrees: 22 })
  compareApproach(plain, guided)
  while (plain.elapsed < 4 && plain.ball.position.y > 0) plain.tick(plain.step)
  assert.ok(plain.ball.position.y <= 0 && guided.guidance.start < plain.elapsed)
  assert.equal(plain.tick(4).part, 'gap')
  while (!guided.result && guided.elapsed < 4) {
    guided.tick(guided.step)
    assert.ok(guided.ball.position.y > 0)
  }
  assert.equal(guided.result.part, 'hull')
})

test('a direct hit in crosswind never starts a turn, even in the final substep', () => {
  const { plain, guided } = shots({ map: 7, power: .69, degrees: 30 })
  while (!plain.result && plain.elapsed < 4) {
    plain.tick(plain.step)
    guided.tick(guided.step)
    assert.deepEqual(guided.ball.position, plain.ball.position)
    assert.deepEqual(guided.ball.velocity, plain.ball.velocity)
  }
  assert.equal(plain.result.part, 'hull')
  assert.ok(!guided.guidance)
  assert.deepEqual(guided.result, plain.result)
})

test('guidance follows the first centre contact, independently of a later hop or side pellet', () => {
  for (const shot of [{ ammo: 3, power: .37 }, { ammo: 4, power: .42, map: 1, degrees: 17 }]) {
    const { plain, guided, closeup } = shots(shot)
    compareApproach(plain, guided)
    const first = f => f.rabbit?.first ?? f.contacts.find(c => c.pellet === 0)
    while (!first(plain) && plain.elapsed < 4) plain.tick(plain.step)
    assert.equal(first(plain).part, 'desk')
    const originalContact = plain.elapsed
    checkLead(guided, originalContact)
    plain.tick(4)
    assert.ok(plain.impactTime > originalContact + .15)
    while (!first(guided) && guided.elapsed < 4) guided.tick(guided.step)
    assert.equal(first(guided).part, 'hull')
    const contact = guided.elapsed
    const result = guided.tick(4)
    assert.ok(Math.abs(guided.guidance.stop - contact) <= guided.step)
    assert.deepEqual(closeup.tick(4), result)
    assert.deepEqual(first(closeup), first(guided))
    assert.deepEqual(closeup.guidance, guided.guidance)
    if (shot.ammo === 3) {
      assert.ok(guided.guidance.stop < guided.impactTime)
    } else {
      const sides = f => f.contacts.filter(c => c.pellet !== 0)
      assert.deepEqual(sides(guided), sides(plain))
    }
  }
})
