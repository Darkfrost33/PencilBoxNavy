import * as T from 'three'

// Single trays are built sideways to hinge the lid. The twin trays share one
// outer perimeter in mount space, with no band down their central join.
export function caseShape(b, theme) {
  const twin = b.art === 3
  const w = twin ? b.w : b.d, d = twin ? b.d : b.w
  const trayWidth = twin ? w / 2 - 0.13 : w
  const outerWidth = twin ? w / 2 + trayWidth : b.w
  const radius = !theme
    ? b.radius
    : b.art === 1
      ? 0.15
      : b.art === 2
        ? Math.min(0.77, theme.radius + 0.31)
        : Math.min(theme.radius, twin ? 0.38 : 0.68)
  return { w, d, radius, trayWidth, outerWidth, twin }
}

// The walls, rolled rims and clay all follow the same rounded tray outline.
export function trayLoop(path, w, d, radius, inset = 0) {
  const x = w / 2 - radius, z = d / 2 - radius, r = radius - inset
  path.absarc(x, z, r, 0, Math.PI * 0.5)
  path.absarc(-x, z, r, Math.PI * 0.5, Math.PI)
  path.absarc(-x, -z, r, Math.PI, Math.PI * 1.5)
  path.absarc(x, -z, r, Math.PI * 1.5, Math.PI * 2)
  return path
}

const mint = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 })
const bands = new Map()

// Sweep a soft, uneven bead around the seam. Join both ends by index so the
// normals stay smooth, including at the closing edge on the back of the box.
function clayBand(w, d, radius) {
  const path = trayLoop(new T.Path(), w, d, radius)
  path.closePath()
  const count = Math.ceil(path.getLength() / 0.08), sides = 12
  const points = path.getSpacedPoints(count)
  const vertices = [], colors = [], indices = []
  const dark = new T.Color(0x15c9a3), light = new T.Color(0x89f4cb)
  for (let i = 0; i < count; i++) {
    const p = points[i]
    const tangent = points[i + 1].clone().sub(points[(i + count - 1) % count]).normalize()
    const phase = (i / count) * Math.PI * 2
    const lump = 0.5 + 0.31 * Math.sin(phase * 13) + 0.19 * Math.cos(phase * 19)
    const height = 0.13 + 0.15 * lump
    for (let j = 0; j < sides; j++) {
      const angle = (j / sides) * Math.PI * 2
      const offset = 0.105 + (0.155 + 0.06 * lump) * Math.cos(angle)
      vertices.push(
        p.x + tangent.y * offset,
        0.01 + height * (1 + Math.sin(angle)),
        p.y - tangent.x * offset,
      )
      const tint = dark.clone().lerp(light, lump * (0.45 + 0.4 * Math.sin(angle)))
      colors.push(tint.r, tint.g, tint.b)
      const a = i * sides, b = ((i + 1) % count) * sides, next = (j + 1) % sides
      indices.push(a + j, a + next, b + j, a + next, b + next, b + j)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

// Mount beside the hull. Inherit its motion and visibility, but stay outside
// the ink surface, aiming raycaster, pickup preview and collision geometry.
export function clayLayer(mount, w, d, radius) {
  let band
  return (boat, voyage, time, reduced) => {
    const sailing = voyage?.side === boat.side && voyage.mode === 'move'
    const visible = !!boat.stuck && boat.hp > 0 && !sailing
    if (visible && !band) {
      const key = [w, d, radius].join('/')
      if (!bands.has(key)) bands.set(key, clayBand(w, d, radius))
      band = new T.Mesh(bands.get(key), mint)
      band.raycast = () => {}
      mount.add(band)
    }
    if (!band) return
    band.visible = visible
    if (visible) band.scale.y = reduced ? 1 : 1 + 0.06 * Math.sin(time * 3.7)
  }
}
