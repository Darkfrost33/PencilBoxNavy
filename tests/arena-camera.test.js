import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { sightCamera } from '../src/arena-camera.js'
import { createMatchFromSpec, muzzle } from '../src/game.js'
import practice from '../data/practice.json' with { type: 'json' }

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
