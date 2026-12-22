import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import hulls from '../data/fleet.json' with { type: 'json' }
import { caseShape, clayLayer, trayLoop } from '../src/case-shape.js'

test('clay continuously covers all four edges and rounded corners of every tray', () => {
  for (const hull of hulls) {
    for (const skin of [null, { radius: 0.6 }]) {
      const { outerWidth, radius, trayWidth, twin } = caseShape(hull, skin)
      assert.equal(outerWidth, twin ? hull.w / 2 + trayWidth : hull.w)
      const mount = new T.Group()
      const draw = clayLayer(mount, outerWidth, hull.d, radius)
      draw({ ...hull, stuck: true, side: 1 }, null, 0, true)
      const [band] = mount.children
      // The live mesh ignores picking. Probe the actual triangles on a copy.
      const probe = new T.Mesh(band.geometry, band.material)
      const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
      const path = trayLoop(new T.Path(), outerWidth, hull.d, radius, -0.1)
      path.closePath()
      for (const { x, y } of path.getSpacedPoints(64)) {
        ray.ray.origin.set(x, 1, y)
        assert.equal(ray.intersectObject(band).length, 0)
        assert.ok(ray.intersectObject(probe).length, hull.id + ' has a gap at ' + [x, y])
      }
      ray.ray.origin.set(0, 1, 0)
      assert.equal(ray.intersectObject(probe).length, 0)
    }
  }
})

test('clay inherits the case transform, disappears during the voyage and returns with the case', () => {
  const mount = new T.Group()
  const b = { ...hulls[0], side: 1, stuck: false }
  const draw = clayLayer(mount, b.w, b.d, b.radius)
  draw(b, null, 0, false)
  assert.equal(mount.children.length, 0)
  b.stuck = true
  draw(b, null, 0, false)
  const [band] = mount.children
  mount.position.set(3, 1.5, -5)
  mount.rotation.set(0.3, 1.2, -0.12, 'YXZ')
  draw(b, { side: 1, mode: 'aim' }, 1, true)
  mount.updateMatrixWorld()
  assert.equal(band.visible, true)
  assert.deepEqual(band.matrixWorld, mount.matrixWorld)
  draw(b, { side: 0, mode: 'move' }, 1, false)
  assert.equal(band.visible, true)
  draw(b, { side: 1, mode: 'move' }, 2, false)
  assert.equal(band.visible, false)
  draw(b, null, 3, false)
  assert.equal(band.visible, true)
  draw({ ...b, hp: 0 }, null, 4, false)
  assert.equal(band.visible, false)
  draw({ ...b, stuck: false }, null, 5, false)
  assert.equal(band.visible, false)
  assert.equal(mount.children.length, 1)
})
