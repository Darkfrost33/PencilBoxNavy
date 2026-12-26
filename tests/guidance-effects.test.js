import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { createMatch } from '../src/game.js'
import { launch } from '../src/physics.js'
import { startRecon } from '../src/recon.js'
import { guidanceEffects } from '../src/rendering/guidance-effects.js'

function effect(ammo, fog = false) {
  const g = createMatch([0, 1], false, [0, 1], [ammo, 0])
  g.shotSeed = .4
  g.domain = { guaranteed: true, target: 1 }
  if (fog) startRecon(g, 4, { homeTeam: 1, sight: 2, shellSight: 1, flareShots: 2 })
  const f = launch(g, .21, false)
  const camera = new PerspectiveCamera()
  const scene = new Scene()
  const draw = guidanceEffects(scene)
  const visible = () => {
    draw(g, f, camera)
    return scene.children.filter(m => m.visible)
  }
  return { f, visible }
}

test('guidance draws only the travelled path, freezes at the first contact and clears on a bounce', () => {
  for (const ammo of [0, 3, 4]) {
    const { f, visible } = effect(ammo)
    f.tick(f.guidance.start - .02)
    assert.equal(visible().length, 0)
    f.tick(.21)
    const [trail, turn] = visible()
    assert.ok(turn.position.distanceTo(f.guidance.origin) < 1e-5)
    const { position, uv } = trail.geometry.attributes
    const head = new Vector3().fromBufferAttribute(position, position.count - 1)
      .lerp(new Vector3().fromBufferAttribute(position, position.count - 2), .5)
    assert.ok(head.distanceTo(f.ball.position) < 1e-4)
    for (let i = 0; i < uv.count; i++) assert.ok(uv.getY(i) <= f.elapsed - f.guidance.start + 1e-6)
    while (f.guidance.stop == null && f.elapsed < 3) f.tick(f.step)
    assert.ok(f.guidance.stop)
    f.tick(.06)
    assert.deepEqual(visible(), [trail])
    assert.ok(Math.abs(uv.getY(uv.count - 1) - (f.guidance.stop - f.guidance.start)) < 1e-5)
    f.tick(.15)
    assert.equal(visible().length, 0)
  }
})

test('a hidden incoming turn cannot reveal itself through a flare or ribbon', () => {
  const { f, visible } = effect(0, true)
  f.tick(f.guidance.start + .08)
  assert.equal(visible().length, 0)
})
