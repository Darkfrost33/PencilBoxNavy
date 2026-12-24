import * as T from 'three'
import { paint, random } from './art.js'
import { rimWidth } from './arena-palette.js'

export { rimWidth }

// Grain runs around the turned edge. Wrap each streak across the texture
// seam so there is no visible join at either end of the table.
function walnut() {
  const texture = paint(2048, 192, (c, w, h) => {
    const rand = random(321)
    c.fillStyle = '#4f3028'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 1600; i++) {
      const x = rand() * w, y = rand() * h
      const run = 20 + rand() * 530
      const bend = 6 * Math.sin(y * .13 + x * .01)
      c.lineWidth = .3 + rand() * 2.2
      c.strokeStyle = i % 3 ? '#160f203d' : '#d58b5938'
      c.beginPath()
      for (const origin of [x, x - w]) {
        c.moveTo(origin, y)
        c.bezierCurveTo(origin + run * .42, y + bend, origin + run * .65, y - bend, origin + run, y)
      }
      c.stroke()
    }
  })
  texture.wrapS = T.RepeatWrapping
  texture.repeat.x = 4
  return texture
}

// Each pair is a distance outside the playable sea and a height relative
// to it. Both rings use the same angular subdivisions as the water mesh.
function turned(radius, profile, material) {
  const path = profile.map(([r, y]) => new T.Vector2(radius + r, y))
  return new T.Mesh(new T.LatheGeometry(path, 192), material)
}

export function championshipRim(radius, finish = walnut()) {
  const table = new T.Group()
  const w = rimWidth
  const wood = new T.MeshStandardMaterial({ map: finish, roughness: .28 })
  const rail = turned(radius, [
    [w - 1.6, -4.4], [w - 1.6, -3.02], [w - .67, -3.02],
    [w - .3, -2.82], [w - .27, -1.41], [w - .33, -1.31],
    [w - .33, -1.21], [w - .09, -1.08], [w, -.86], [w, -.42],
    [w - .08, -.17], [w - .3, .03], [w - .58, .12],
    [w - 1, .15], [.64, .15], [.46, .13], [.39, .11],
  ], wood)
  rail.name = 'walnut'
  // A single narrow brass fillet follows the waterline. The bevel catches
  // light differently from the flat wood as the camera rises overhead.
  const brass = turned(radius, [[.39, .11], [.32, .13], [.12, .1], [0, .02], [0, -.04]],
    new T.MeshStandardMaterial({ color: 0xffe3ad, roughness: .3, metalness: .31 }))
  brass.name = 'fillet'
  table.add(rail, brass)
  const legs = new T.InstancedMesh(new T.CylinderGeometry(2.1, 1.51, 12, 12),
    new T.MeshLambertMaterial({ color: 0x382020 }), 12)
  for (let i = 0; i < legs.count; i++) {
    const a = (i + .5) * Math.PI * 2 / legs.count
    legs.setMatrixAt(i, new T.Matrix4().makeTranslation((radius - 1) * Math.sin(a), -9, (radius - 1) * Math.cos(a)))
  }
  table.add(legs)
  return table
}
