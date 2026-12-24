import * as T from 'three'
import { random } from './art.js'

const tau = Math.PI * 2
const ring = (n, point) => Array.from({ length: n }, (_, i) => point(i * tau / n, i))
const seed = ({ x, z }) => Math.round(173 * x + 719 * z)

// The beach and the breaking waves share the same waterline. Stretch each
// side separately so even a deeply indented cove retains its chart extents.
export function shoreline(block) {
  const { kind, x, z, w, d } = block
  const rng = random(seed(block)), phase = rng() * tau
  const exponent = kind === 'reef' ? 4.8 : kind === 'island' ? 3.3 : 2.8
  const points = ring(32, (a) => {
    const u = Math.cos(a), v = Math.sin(a)
    const r = (1 + .065 * Math.cos(3 * a + phase) + .045 * Math.sin(7 * a - phase) + .08 * rng())
      / (Math.abs(u) ** exponent + Math.abs(v) ** exponent) ** (1 / exponent)
    return [r * u, r * v]
  })
  const extent = (i, sign) => Math.max(...points.map((p) => p[i] * sign))
  const left = extent(0, -1), right = extent(0, 1), front = extent(1, 1), back = extent(1, -1)
  return points.map(([u, v]) => [x + .5 * w * u / (u < 0 ? left : right), z + .5 * d * v / (v < 0 ? back : front)])
}

// Work in half-widths and half-depths, with the top of cover at y = 1.
// Flat faces get individual paint, but the whole chart uses one draw call.
export function coastalLandmarks(map) {
  const warm = map.arena === 'shoals', cold = map.arena === 'beacons'
  const rock = warm ? [0x9a555a, 0xe68568, 0xffbf84, 0xffdb9e]
    : cold ? [0x394e75, 0x6984ab, 0x98b0ce, 0xc3e1f0]
    : [0x354f66, 0x758da2, 0xa0b2b8, 0xd4d1ae]
  const turf = cold ? [0xa0d1f4, 0xfaffff] : [0x349459, 0x98d65b]
  const positions = [], colors = [], paint = new T.Color()
  let rng
  function triangle(a, b, c, color, light = 1) {
    positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = paint.setHex(color).multiplyScalar(light)
    colors.push(r, g, blue, r, g, blue, r, g, blue)
  }
  function band(lo, hi, color, variation = 0, light = 1) {
    lo.forEach((p, i) => {
      const j = (i + 1) % lo.length
      const shade = light * (variation ? 1 - variation * rng() : 1)
      triangle(p, hi[i], lo[j], color, shade)
      triangle(lo[j], hi[i], hi[j], color, shade)
    })
  }
  function cap(edge, top, color) {
    edge.forEach((p, i) => triangle(p, top, edge[(i + 1) % edge.length], color))
  }
  function circle(x, y, z, radius, n = 16) {
    return ring(n, (a) => [x + radius * Math.cos(a), y, z + radius * Math.sin(a)])
  }
  function shaft(x, z, lo, hi, bottom, top, color, n) {
    const rim = circle(x, hi, z, top, n)
    band(circle(x, lo, z, bottom, n), rim, color)
    cap(rim, [x, hi, z], color)
  }

  // A fractured column, with a tilted face, a ledge and a chipped cap.
  function crag(x, z, rx, rz, h, lean, cover = false) {
    const phase = rng() * tau, tilt = rng() * .3 - .15, slope = .16 + .27 * rng()
    const facets = ring(8, (a) => {
      const r = .76 + rng() * .24
      const u = r * Math.cos(a + phase), v = r * Math.sin(a + phase)
      return [u, v, (.5 - .5 * u * Math.sign(lean)) * slope + .16 * rng()]
    })
    function layer(y, width, uneven) {
      return facets.map(([u, v, chip]) => [
        x + rx * (width * u + y * lean),
        h * (y - uneven * chip),
        z + rz * (width * v + y * tilt),
      ])
    }
    const foot = layer(0, 1, 0), fault = layer(.41, .82, .43)
    const face = layer(.46, .88, .43), lip = layer(.87, .64, .82), crown = layer(.99, .58, .79)
    band(foot, fault, rock[0], .34)
    band(fault, face, rock[2], .32)
    band(face, lip, rock[1], .48)
    band(lip, crown, cover ? turf[0] : rock[2], .36)
    cap(crown, [x + rx * lean, h, z + rz * tilt], cover ? turf[1] : rock[3])
  }

  function grove(x, z, y, r) {
    if (cold) {
      shaft(x, z, y, y + r * .63, r * .064, r * .042, 0x4f3b44, 5)
      for (let i = 0; i < 3; i++) {
        const radius = r * (.35 - i * .07)
        const rim = ring(10, (a, k) => [
          x + radius * Math.cos(a), y + r * (.19 + .21 * i + .1 * (k % 2)), z + radius * Math.sin(a),
        ])
        cap(rim, [x, y + r * (.58 + i * .21), z], [0x165365, 0x167377, 0x5da795][i])
      }
    } else {
      const skirt = circle(x, y, z, r * .48, 7)
      const edge = circle(x, y + .43 * r, z, r, 7)
      const top = circle(x + .12 * r, y + .79 * r, z, .75 * r, 7)
      band(skirt, edge, 0x147456)
      band(edge, top, rng() < .5 ? 0x26a664 : 0x60bb4e, .28)
      cap(top, [x, y + r, z], rng() < .5 ? 0xa3d657 : 0x7dcb59)
    }
  }

  function palm(x, z, r, lean, bend) {
    let joint = circle(x, .1, z, .05 * r, 6)
    for (let i = 1; i <= 6; i++) {
      const t = (i / 6) ** 2
      const next = circle(x + lean * t, .1 + .115 * i * r, z + bend * t, (.05 - i * .0035) * r, 6)
      band(joint, next, i % 2 ? 0x965121 : 0xc07c38)
      joint = next
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, u = Math.cos(a), v = Math.sin(a)
      const length = (.48 - .024 * i) * r
      function point(d, y, w = 0) {
        return [x + lean + length * d * u - r * w * v, .1 + (.69 + y) * r, z + bend + length * d * v + r * w * u]
      }
      const root = point(0, 0), middle = point(.46, .09 + i * .015), tip = point(1, -.18 + i * .038)
      for (const side of [-1, 1]) {
        const edge = point(.48, .034 + i * .016, side * .091)
        const color = side < 0 ? 0x198452 : i < 5 ? 0x4fbd3c : 0x9bdb45
        triangle(root, middle, edge, color)
        triangle(edge, middle, tip, color)
      }
    }
  }

  function island(wide) {
    if (warm) {
      crag(-.24, -.16, .59, .7, .78, .21, true)
      crag(-.58, .16, .35, .46, .5, -.18, true)
      crag(.12, -.42, .43, .49, .53, .32, true)
      palm(.27, .12, 1, .18, -.25)
      palm(.24, .28, .74, -.11, .19)
      palm(-.34, .39, .63, -.16, .085)
    } else {
      const lean = wide ? .36 : -.32
      crag(-.16, -.18, .63, .66, 1, lean, true)
      crag(.3, -.27, .51, .62, wide ? .66 : .79, .27, true)
      crag(-.57, .07, .39, .54, wide ? .52 : .78, lean, true)
      crag(.38, .15, .48, .51, .48, .32)
      crag(-.09, .24, .46, .41, .64, -.22, true)
      for (const [x, z, y, r] of [
        [-.38, .24, .35, .24], [-.13, .27, .48, .29], [.28, .19, .31, .24],
        [.36, -.31, .44, .3], [.09, -.32, .46, .26], [-.43, -.28, .35, .23],
      ]) grove(x, z, y, cold ? r * 1.65 : r)
    }
    for (let i = 0; i < 15; i++) {
      const a = tau * i / 15, radius = .63 + .14 * rng()
      const x = Math.cos(a) * radius, z = Math.sin(a) * radius
      if (i === 3 || i === 4) continue
      const h = .16 + rng() * .19
      crag(x, z, .21, .22, h, .18, cold || i % 4 === 0)
      if (i % 3 !== 0) grove(.89 * x, .89 * z, .1, cold ? .31 + .29 * rng() : .14 + .09 * rng())
    }
  }

  function reef(aspect) {
    const count = Math.max(2, Math.ceil(aspect * .63))
    const lean = rng() < .5 ? .5 : -.5
    for (let i = 0; i < count; i++) {
      const x = (i * 2 + 1) / count - 1
      const h = i === Math.floor(count / 2) ? 1 : .52 + rng() * .34
      crag(x * .71, .12 - rng() * .24, 1.17 / count, .86, h, lean, cold)
      for (const side of [-1, 1]) {
        crag(x, side * (.43 + .19 * rng()), .79 / count, .36, .25 + rng() * .38, lean, cold)
        if (warm) coral(x, side * .61, .38 + .26 * rng(), aspect)
      }
    }
    if (warm) for (const side of [-1, 1]) {
      crag(.79 * side, -.14 * side, .19, .54, .24, .12)
      coral(.835 * side, -.14 * side, .51, aspect, true)
    }
  }

  function coral(x, z, h, aspect, end = false) {
    const color = rng() < .5 ? 0xff4431 : 0xff7258
    const branch = (u, y, v, r) =>
      ring(5, (a) => [u + r / aspect * Math.cos(a), y, v + r * Math.sin(a)])
    for (let i = -2; i <= 2; i++) {
      const tip = h * (i ? .82 + .15 * rng() : 1)
      const dx = end ? 0 : i * .18 / aspect, dz = end ? i * .18 : 0
      const foot = branch(x, .055, z, .1)
      const middle = branch(x + dx * .65, tip * .67, z + dz * .65, .076)
      const edge = branch(x + dx, tip, z + dz, .05)
      band(foot, middle, color)
      band(middle, edge, color, 0, 1.7)
      cap(edge, [x + dx, tip * 1.042, z + dz], 0xffce72)
    }
  }

  function beacon() {
    const red = 0xff3927, white = 0xfff9de, navy = 0x18364f, brass = 0xffb430
    for (let i = 0; i < 9; i++) {
      const a = tau * i / 9
      crag(.68 * Math.cos(a), .68 * Math.sin(a), .295, .31, .128 + rng() * .084, -.18, cold)
    }
    const tower = (...args) => shaft(0, 0, ...args)
    tower(.02, .17, .71, .65, rock[1])
    tower(.17, .19, .73, .73, navy)
    tower(.19, .21, .7, .68, white)
    for (let i = 0; i < 5; i++) {
      tower(.21 + i * .1, .31 + i * .1, .652 - i * .044, .608 - i * .044, i % 2 ? red : white)
    }
    // Set the arches into the taper. The dark jamb remains visible at
    // grazing angles while the amber pane catches light from the lantern.
    for (let i = 0; i < 4; i++) {
      const a = tau * i / 4, u = Math.cos(a), v = Math.sin(a)
      const arch = (y, w, h, offset, color) => {
        function p(dx, dy) {
          const radius = .652 - .44 * (y + dy - .21) + offset
          return [radius * u - dx * v, y + dy, radius * v + dx * u]
        }
        cap([p(-w, 0), p(-w, h * .73), p(-w * .73, h * .92), p(0, h),
          p(w * .73, h * .92), p(w, h * .73), p(w, 0)], p(0, h * .5), color)
      }
      if (i === 1) {
        arch(.203, .149, .113, .018, navy)
        arch(.21, .109, .097, .024, 0x376584)
        arch(.265, .074, .034, .03, brass)
        for (let k = 0; k < 4; k++) {
          const d = .76 + k * .07, y = .207 - k * .04
          const step = [[-.19, y, .64], [.19, y, .64], [.19, y, d], [-.19, y, d]]
          band(step.map(([x, , z]) => [x, y - .04, z]), step, rock[1])
          cap(step, [0, y, .7], rock[3])
        }
      }
      for (const y of i === 1 ? [.419, .612] : [.227, .419, .612]) {
        arch(y, .085, .068, .006, navy)
        arch(y + .013, .052, .044, .013, 0x6bbfd9)
      }
    }
    tower(.691, .724, .45, .636, navy)
    tower(.724, .737, .71, .71, white)
    tower(.737, .748, .71, .71, navy)
    band(circle(0, .748, 0, .425, 10), circle(0, .866, 0, .425, 10), 0xffcc53, 0, 5)
    for (let i = 0; i < 10; i++) {
      const a = tau * i / 10, u = Math.cos(a), v = Math.sin(a)
      shaft(.43 * u, .43 * v, .74, .874, .036, .036, navy, 5)
      shaft(.658 * u, .658 * v, .74, .79, .022, .022, navy, 5)
    }
    band(circle(0, .786, 0, .663, 10), circle(0, .796, 0, .663, 10), brass)
    tower(.858, .878, .55, .55, navy)
    tower(.878, .895, .59, .59, brass)
    tower(.895, .947, .62, .27, red)
    tower(.947, .97, .27, .1, red)
    tower(.97, 1, .074, .05, navy)
  }

  for (const block of map.blocks) {
    const { x, z, w, d, h, kind } = block
    if (!['island', 'reef', 'beacon'].includes(kind)) continue
    rng = random(seed(block))
    const start = positions.length
    const shore = shoreline(block).map(([u, v]) => [2 * (u - x) / w, 0, 2 * (v - z) / d])
    const sand = kind === 'island' && !cold
    const beach = shore.map(([u, , v]) => [u * .93, .037 + rng() * .02, v * .93])
    const shelf = shore.map(([u, , v]) => [u * .67, .13 + rng() * .04, v * .69])
    band(shore, beach, sand ? 0xffc066 : rock[0])
    band(beach, shelf, sand ? 0xffe198 : rock[1], .15)
    cap(shelf, [0, .16, 0], sand ? 0xf2ca6f : rock[1])
    if (kind === 'island') island(w > d)
    if (kind === 'reef') reef(w / d)
    if (kind === 'beacon') beacon()
    for (let i = start; i < positions.length; i += 3) {
      positions[i] = x + positions[i] * w / 2
      positions[i + 1] *= h
      positions[i + 2] = z + positions[i + 2] * d / 2
    }
  }
  const group = new T.Group()
  if (positions.length) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}
