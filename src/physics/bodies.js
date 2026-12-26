import { Body, Box, Vec3, Quaternion, Sphere, ConvexPolyhedron, Heightfield } from 'cannon-es'
import { guardPose, rim, lean, thickness } from '../guard.js'
import { mapFor } from '../grounds.js'
import { combat, RAD } from '../core/state.js'
import { deckPoint, lever, leverPoint, lidSide, lidDepth } from '../core/geometry.js'
import { RW } from '../fleet.js'

export const vec = (x, y, z) => new Vec3(x, y, z)
const pose = (angle, pitch = 0) => new Quaternion().setFromEuler(pitch, angle - Math.PI / 2, 0, 'YXZ')
export function rigid(world, pos, rotation, dims, mass = 0) {
  const body = new Body({
    mass,
    shape:
      dims instanceof Heightfield
        ? dims
        : typeof dims === 'number'
          ? new Sphere(dims)
          : new Box(vec(dims[0] / 2, dims[1] / 2, dims[2] / 2)),
    position: vec(pos.x, pos.y, pos.z),
    quaternion: rotation,
  })
  world.addBody(body)
  return body
}
// Extrude the same outline used by Three. A glancing shot can miss the
// tapered corners. Only incoming erasers interact with a moving plate.
export function makeGuard(world, boat, index) {
  const n = rim.length
  const vertices = [-1, 1].flatMap((k) => rim.map(([x, y]) => vec(x, y, (k * thickness) / 2)))
  const front = rim.map((_, i) => i)
  const faces = [
    front.slice().reverse(),
    front.map((i) => i + n),
    ...front.map((i) => {
      const j = (i + 1) % n
      return [i, j, j + n, i + n]
    }),
  ]
  const plate = new Body({
    type: Body.KINEMATIC,
    shape: new ConvexPolyhedron({ vertices, faces }),
    collisionFilterGroup: 4,
    collisionFilterMask: 2,
  })
  Object.assign(plate, { part: 'shield', boat, slot: index, count: boat.shield })
  world.addBody(plate)
  return plate
}
export function moveGuard(plate, clock) {
  const p = guardPose(plate.boat, plate.slot, clock, plate.count)
  plate.position.set(p.x, p.y, p.z)
  plate.quaternion.setFromEuler(lean, p.yaw, 0, 'YXZ')
  plate.aabbNeedsUpdate = true
}

export function addTerrain(world, g, b, power) {
  const { blocks, gap, hills = [], bridge } = mapFor(g)
  for (const hill of hills) {
    const { x, z, w, d, grid, cell } = hill
    const shape = new Heightfield(grid, { elementSize: cell })
    rigid(
      world,
      { x: x - w / 2, y: 0, z: z + d / 2 },
      new Quaternion().setFromEuler(-Math.PI / 2, 0, 0),
      shape,
    ).part = 'desk'
  }
  if (bridge)
    rigid(world, { x: 0, y: bridge.h / 2, z: 0 }, new Quaternion(), [
      bridge.length,
      bridge.h,
      bridge.half * 2,
    ]).part = 'desk'
  for (const o of g.props) {
    if (o.spent) continue
    const body = rigid(world, o, new Quaternion(), [o.w, o.h, o.d])
    body.part = 'prop'
    body.prop = o
  }
  // A shot over the edge should land on the desk instead of triggering a false gap.
  const floor = 300
  if (gap) {
    for (const sign of [-1, 1]) {
      const center = { x: sign * (floor / 4 + gap / 2), y: -0.36, z: 0 }
      rigid(world, center, new Quaternion(), [floor / 2, 0.72, floor]).part = 'desk'
    }
    rigid(world, { x: 0, y: -3.31, z: 0 }, new Quaternion(), [floor, 0.52, floor]).part = 'gap'
  } else rigid(world, { x: 0, y: -0.26, z: 0 }, new Quaternion(), [floor, 0.52, floor]).part = 'desk'
  const pierce = b.perk.skill === 'pierce' && power >= combat.piercePower && blocks.length > 0
  for (const { x, z, w, d, h, base = 0 } of pierce ? [] : blocks)
    rigid(world, { x, y: base + h / 2, z }, new Quaternion(), [w, h, d]).part = 'cover'
  return pierce
}

// Use a floor, four sides and a hinged lid, leaving the well open for the lever.
export function mountRotation(boat, tilt = 0, turn = 0) {
  if (!boat.grade && !boat.bank) return pose(boat.angle + turn, tilt)
  return new Quaternion()
    .setFromEuler(boat.grade, boat.angle - Math.PI / 2, boat.bank, 'YXZ')
    .mult(new Quaternion().setFromEuler(tilt, turn, 0, 'YXZ'))
}

export function addBoat(world, t) {
  const tray = (x, y, z, w, h, d, tilt = 0, turn = 0) => {
    const piece = rigid(world, deckPoint(t, x, y, z), mountRotation(t, tilt, turn), [w, h, d])
    piece.part = 'hull'
    piece.boat = t
    return piece
  }
  // The long walls and the twins' divider stay clear of the rulers.
  const rail = (x, w, d) => {
    tray(x, t.h * 0.5, 0, w, t.h, d).railX = x
  }
  tray(0, 0.09, 0, t.w, 0.18, t.d)
  for (const j of [-1, 1]) {
    tray(0, t.h * 0.5, j * (t.d * 0.5 - 0.065), t.w - 0.1, t.h, 0.13)
    rail(j * (t.w * 0.5 - 0.065), 0.13, t.d - 0.08)
  }
  if (t.lid !== null) {
    const a = t.lid * RAD
    const sign = lidSide(t)
    tray(
      sign * (t.w + lidDepth(t)) * 0.5,
      t.h + t.w * 0.5 * Math.sin(a),
      0,
      t.d,
      0.145,
      t.w,
      -a,
      (sign * Math.PI) / 2,
    )
  } else rail(0, 0.18, t.d)
  return t.guns.map((x, j) => {
    if (t.disabled.includes(j)) return null
    const arm = lever(t, j)
    const r = rigid(world, leverPoint(t, j, arm.center, 0, arm.tilt), mountRotation(t, arm.tilt), [
      RW,
      0.092,
      arm.length,
    ])
    r.part = 'ruler'
    r.boat = t
    r.index = j
    return r
  })
}
