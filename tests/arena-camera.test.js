import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, PerspectiveCamera, Texture, Vector3 } from 'three'
import { arenaFrame, sightCamera } from '../src/arena-camera.js'
import { arenaRadius } from '../src/grounds.js'
import { championshipRim, rimWidth } from '../src/tournament.js'
import { createMatchFromSpec, muzzle } from '../src/game.js'
import practice from '../data/practice.json' with { type: 'json' }

test('the turned wood and brass share one seam outside the sea, with a clear sight line', () => {
  const radius = arenaRadius(5)
  const table = championshipRim(radius, new Texture())
  const rail = table.getObjectByName('walnut').geometry
  const brass = table.getObjectByName('fillet').geometry
  const profile = (geometry) => geometry.parameters.points
  assert.ok(profile(rail).at(-1).equals(profile(brass)[0]))
  assert.equal(rail.parameters.segments, brass.parameters.segments)
  for (const part of [rail, brass]) {
    for (const vertex of profile(part)) {
      assert.ok(vertex.x >= radius && vertex.x <= radius + rimWidth)
    }
  }
  assert.equal(profile(brass).at(-1).x, radius)
  const bounds = new Box3().setFromObject(table)
  assert.ok(bounds.max.y <= .151 && Math.abs(bounds.min.y + 15) < 1e-5)
  assert.ok(Math.abs(bounds.max.x - radius - rimWidth) < 1e-5)
})
test('both camera angles keep the whole circular rim inside the screen and centred', () => {
  const radius = arenaRadius(5) + rimWidth, distance = 250
  for (const [w, h, pitch] of [[1360, 820, .635], [390, 844, 1.14], [844, 390, .51]]) {
    for (const elevation of [pitch, 1.498]) {
      const { height, offset } = arenaFrame(radius, distance, elevation, w / h, w < h)
      const camera = new PerspectiveCamera(Math.atan(height / (2 * distance)) * 360 / Math.PI, w / h, 2.5, 400)
      camera.position.set(0, distance * Math.sin(elevation), offset + distance * Math.cos(elevation))
      camera.lookAt(0, 0, offset)
      camera.updateMatrixWorld()
      const ys = []
      for (let i = 0; i < 96; i++) {
        const a = i * Math.PI / 48
        const p = new Vector3(radius * Math.sin(a), 0, radius * Math.cos(a)).project(camera)
        assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < .75 && Math.abs(p.z) < 1)
        ys.push(p.y)
      }
      assert.ok(Math.abs(Math.min(...ys) + Math.max(...ys)) < 1e-6)
    }
  }
})

test('the reticle aligns with each physical ruler, independently of targets and screen aspect', () => {
  const g = createMatchFromSpec(practice.worldSquads)
  for (const [w, h] of [[390, 844], [1360, 840], [844, 390]]) {
    const camera = new PerspectiveCamera(30, w / h, 0.1, 80)
    camera.setViewOffset(w, h, 0, 31, w, h)
    for (const boat of g.boats) {
      for (const j of boat.guns.keys()) {
        for (const angle of [0, -1.1, 2.37, Math.PI]) {
          const pose = { ...boat, angle }
          const { x, z } = muzzle(pose, j)
          const d = g.ground.sightDistance
          const p = new Vector3(x + d * Math.cos(angle), boat.y + 1, z - d * Math.sin(angle))
          const center = sightCamera(camera, pose, j, w, h, g.ground)
          assert.deepEqual(center, { x: w / 2, y: h / 2 })
          p.project(camera)
          assert.ok(Math.hypot(p.x * w, p.y * h) < 0.01)
          assert.ok(Math.abs(p.z) < 1)
        }
      }
    }
  }
})
