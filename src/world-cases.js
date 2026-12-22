import * as T from 'three'
import { RW } from './fleet.js'
import { lidSide, lidDepth, RAD } from './game.js'
import { paint } from './art.js'

const sides = [-1, 1]
const pi = Math.PI

// Tool surfaces use x along the spine, z across the opening, and y up.
// Cut plates and their through-holes are shared by the live model, its ghost
// and the selection screen. Supply actual dimensions to keep the rims even.
function polygon(points, hole = false) {
  const p = hole ? new T.Path() : new T.Shape()
  p.moveTo(points[0][0], -points[0][1])
  for (const [x, z] of points.slice(1)) p.lineTo(x, -z)
  p.closePath()
  return p
}
function clipped(length, width, cut) {
  const x = length / 2, z = width / 2
  return [
    [-x + cut, -z], [x - cut, -z], [x, cut - z], [x, z - cut],
    [x - cut, z], [cut - x, z], [-x, z - cut], [-x, cut - z],
  ]
}
function oval(x, z, rx, rz, steps = 32) {
  return Array.from({ length: steps }, (_, i) => {
    const a = i * 2 * pi / steps
    return [x + rx * Math.cos(a), z + rz * Math.sin(a)]
  })
}

export function worldCases({ group, mesh, box, rod, flat, shell, contact, mat, tex }) {
  const shapes = new Map()
  const brass = mat('brushedBrass', 0xeab452, { roughness: 0.39, metalness: 0.3 })
  const nickel = mat('nickel', 0xc5d0d5, { roughness: 0.29, metalness: 0.31 })
  const ivory = 0xffedbf, black = 0x24202b, red = 0xd73624, birch = 0xefbe77
  function plate(p, points, y, height, m, holes = [], bevel = 0.013) {
    const key = JSON.stringify([points, holes, height, bevel])
    if (!shapes.has(key)) {
      const shape = polygon(points)
      for (const hole of holes) shape.holes.push(polygon(hole, true))
      const geo = new T.ExtrudeGeometry(shape, {
        depth: height,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 1,
      })
      geo.rotateX(-pi / 2)
      shapes.set(key, geo)
    }
    return mesh(p, shapes.get(key), m, 0, y, 0)
  }
  function ring(p, radius, wall, y, height, m) {
    return plate(p, oval(0, 0, radius, radius), y, height, m,
      [oval(0, 0, radius - wall, radius - wall)], 0.007)
  }
  function pin(p, x, y, z, length, radius, m) {
    const o = rod(p, radius, radius, length, m, x, y, z)
    o.rotation.z = pi / 2
    return o
  }
  function wire(p, points, radius, m) {
    const key = JSON.stringify([points, radius])
    if (!shapes.has(key)) {
      const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)))
      shapes.set(key, new T.TubeGeometry(path, 24, radius, 8))
    }
    return mesh(p, shapes.get(key), m, 0, 0, 0)
  }
  // All launchers use the same sliding coordinates. The free striking end is
  // at -length/2. The opposite end supports the load on a flat y = .05 seat.
  function paperweight(p, l) {
    plate(p, clipped(0.61, l - 0.03, 0.11), -0.043, 0.079, black)
    for (const k of sides) {
      box(p, 0.622, 0.102, 0.095, brass, 0, 0, k * (l / 2 - 0.21), 0.02)
      box(p, 0.033, 0.013, l - 0.62, brass, k * 0.235, 0.047, 0)
    }
    const handle = group(p, 0, 0.05, -l * 0.26)
    wire(handle, [[0, 0, -0.31], [0, 0.15, -0.25], [0, 0.15, 0.25], [0, 0, 0.31]], 0.039, brass)
    pin(handle, 0, 0.17, 0, 0.15, 0.075, red)
  }
  // Sliding paulownia cover on two extended runners. Its narrow lacquered
  // brush channel, two end stops and inkstone replace the usual hinged tin.
  function brushBox({ p, lid, l, w: span, h, base, trim, inside, dark }) {
    const w = span * 0.851
    box(p, l - 0.04, 0.151, w - 0.09, dark, 0, 0.096, 0, 0.03)
    box(p, l - 0.24, 0.021, w - 0.26, inside, 0, 0.173, 0)
    for (const k of sides) {
      box(p, l, h - 0.1, 0.133, base, 0, h / 2 + 0.05, k * (w - 0.14) / 2, 0.023)
      box(p, l, 0.043, 0.14, trim, 0, h - 0.051, k * (w - 0.14) / 2)
      box(p, 0.123, h - 0.104, w - 0.276, base, k * (l - 0.13) / 2, h / 2 + 0.05, 0, 0.02)
      for (const side of sides)
        box(p, 0.095, h - 0.07, 0.156, dark, k * (l / 2 - 0.39), h / 2 + 0.008, side * (w - 0.14) / 2, 0.012)
      box(p, 0.114, 0.117, span + 0.01, brass, k * (l / 2 - 0.39), 0.077, 0)
    }
    if (!lid) return
    box(lid, l - 0.18, 0.13, w - 0.14, base, 0, -0.04, 0, 0.026)
    for (const k of sides) {
      const x = k * (l / 2 - 0.09)
      box(lid, 0.128, 0.19, span, dark, x, -0.017, 0, 0.023)
      box(lid, 0.048, 0.013, span - 0.047, brass, x, 0.083, 0)
      box(p, 0.131, 0.171, (span - w) * 0.61, dark, x, h - 0.096, (span + w) / 4)
    }
    box(lid, l - 0.34, 0.137, 0.145, trim, 0, 0.07, w / 2 - 0.102, 0.021)
    box(lid, l - 0.42, 0.053, w - 0.46, dark, 0, 0.041, 0, 0.024)
    const stone = group(lid, -l * 0.298, 0.082, 0)
    shell(stone, l * 0.25, w - 0.6, 0.21, 0, 0, 0.104, black)
    shell(stone, l * 0.25, w - 0.6, 0.21, 0.072, 0.102, 0.06, 0x413949)
    flat(stone, l * 0.2, (w - 0.83) * 0.45, 0x141828, 0, 0.122, -0.146, 0.129)
    for (const k of sides) {
      const brush = group(lid, l * 0.12, 0.193, k * w * 0.119)
      pin(brush, l * 0.052, 0, 0, l * 0.405, 0.085, k < 0 ? trim : birch)
      pin(brush, -l * 0.15, 0, 0, 0.21, 0.103, brass)
      const tuft = rod(brush, 0.019, 0.11, l * 0.099, ivory, -l * 0.2 - 0.104, 0, 0)
      tuft.rotation.z = pi / 2
      pin(brush, -l * 0.24 - 0.105, 0, 0, 0.071, 0.036, black)
    }
    for (const side of sides) box(lid, 0.15, 0.19, 0.065, trim, l * 0.221, 0.163, side * w * 0.228)
    box(lid, 0.163, 0.056, w * 0.5, brass, l * 0.221, 0.28, 0, 0.016)
  }

  function clapStick(p, l) {
    for (const k of sides)
      box(p, 0.306, 0.097, l - 0.085, k === 1 ? 0xc5632a : 0x974221, k * 0.177, -0.002, 0, 0.048)
    for (const z of [-l * 0.402, -l * 0.218, l * 0.43]) {
      box(p, 0.689, 0.108, 0.118, brass, 0, 0, z, 0.029)
      for (const k of sides) rod(p, 0.034, 0.034, 0.019, black, k * 0.181, 0.053, z)
    }
    for (let i = 0; i < 3; i++)
      box(p, 0.671, 0.116, 0.099, i === 1 ? ivory : 0x118259, 0, 0, -l * 0.311 + (i - 1) * 0.11, 0.023)
  }
  // A waisted clamshell with a silver harmonica held in the felt-lined lid.
  function harmonica({ p, lid, l, w, h, base, trim, inside, dark }) {
    const waist = w * 0.123
    function outline(inset) {
      const x = l / 2 - inset, z = w / 2 - inset
      const edge = [
        [-x, -z + 0.35], [-x + 0.125, -z + 0.118], [-x + 0.37, -z],
        [-x * 0.69, -z], [-x * 0.3, -z + waist * 0.802], [0, -z + waist],
        [x * 0.3, -z + waist * 0.802], [x * 0.69, -z], [x - 0.37, -z],
        [x - 0.125, -z + 0.118], [x, -z + 0.35],
      ]
      return edge.concat(edge.map(([a, b]) => [-a, -b]))
    }
    const face = outline(0), inner = outline(0.122)
    plate(p, outline(0.041), 0.037, 0.127, inside)
    plate(p, face, 0.066, h - 0.113, base, [inner])
    plate(p, outline(-0.009), h - 0.052, 0.062, trim, [inner])
    plate(p, outline(-0.015), h * 0.28, 0.052, dark, [outline(0.03)])
    for (const k of sides) {
      box(p, 0.28, h * 0.6, 0.119, brass, k * (l / 2 - 0.51), h * 0.675, -w / 2, 0.055)
      if (lid) pin(p, k * (l / 2 - 0.539), h, w / 2, 0.39, 0.086, brass)
    }
    if (!lid) return
    plate(lid, face, -0.13, 0.133, dark)
    plate(lid, face, -0.01, 0.171, base, [inner])
    plate(lid, outline(0.01), 0.164, 0.024, trim, [outline(0.082)])
    const width = w * 0.45
    const harp = group(lid, 0, 0.137 * width + 0.023, -0.046)
    harp.rotation.x = 0.251
    box(lid, l * 0.691, width * 0.196, 0.217, dark, 0, width * 0.094, -width * 0.28, 0.042)
    box(harp, l * 0.828, 0.117, width, nickel, 0, 0.048, 0, 0.056)
    box(harp, l * 0.8, 0.197, width - 0.023, black, 0, 0.178, 0, 0.025)
    for (let i = -5; i <= 5; i++) {
      box(harp, 0.081, 0.199, width, brass, l * i * 0.0738, 0.18, 0, 0.013)
    }
    box(harp, l * 0.828, 0.089, width, nickel, 0, 0.292, 0, 0.04)
    const hood = plate(harp, [[-l * 0.344, -width * 0.49], [l * 0.344, -width * 0.49],
      [l * 0.298, width * 0.407], [-l * 0.298, width * 0.407]], 0.34, 0.12, nickel, [], 0.04)
    hood.rotation.x = -0.08
    for (const k of sides) {
      rod(harp, 0.068, 0.068, 0.051, brass, k * l * 0.373, 0.346, 0)
      box(harp, l * 0.174, 0.018, 0.071, dark, k * l * 0.171, 0.521, 0.19, 0.009)
    }
    rod(harp, 0.174, 0.174, 0.03, brass, 0, 0.501, 0, 10)
  }

  function parallelRule(p, l) {
    for (const k of sides) {
      box(p, 0.235, 0.084, l, 0x38232a, k * 0.243, -0.005, 0, 0.035)
      box(p, 0.059, 0.013, l - 0.082, brass, k * 0.327, 0.042, 0)
      const link = group(p, 0, 0, k * l * 0.322)
      link.rotation.y = -0.599
      box(link, 0.733, 0.032, 0.128, brass, 0, 0.04, 0, 0.016)
      for (const side of sides) rod(link, 0.05, 0.05, 0.025, nickel, side * 0.286, 0.057, 0)
    }
  }
  function compassFace() {
    return paint(256, 256, (c) => {
      c.fillStyle = '#f9df9c'
      c.fillRect(0, 0, 256, 256)
      c.translate(128, 128)
      for (let i = 0; i < 48; i++) {
        c.fillStyle = i % 12 === 0 ? '#bc3525' : '#163652'
        c.fillRect(-1.5, -123, 3, i % 3 === 0 ? 18 : 9)
        if (i % 6 === 0) {
          const reach = i % 12 === 0 ? 95 : 61
          c.beginPath()
          c.moveTo(-19, -17)
          c.lineTo(0, -reach)
          c.lineTo(19, -17)
          c.lineTo(0, 0)
          c.fill()
        }
        c.rotate(pi / 24)
      }
    })
  }
  // The navigator's folio opens into a brass gimbal and a pair of dividers.
  function chartBox({ p, lid, l, w, h, base, trim, inside, dark }) {
    function outline(inset) {
      const x = l / 2 - inset, z = w / 2 - inset
      return [[-x, -z * 0.68], [-x + 0.32, -z], [-x * 0.1, -z], [x * 0.84, -z * 0.84],
        [x, -z * 0.626], [x, z * 0.626], [x * 0.84, z * 0.84], [-x * 0.1, z],
        [-x + 0.32, z], [-x, z * 0.68]]
    }
    const frame = outline(0), insideEdge = outline(0.133)
    plate(p, outline(0.051), 0.05, 0.108, inside)
    plate(p, frame, 0.036, h - 0.061, base, [insideEdge])
    plate(p, frame, h - 0.049, 0.062, brass, [insideEdge])
    plate(p, outline(-0.016), 0.09, 0.113, dark, [outline(0.053)])
    box(p, 0.341, h * 0.66, 0.077, trim, -l * 0.31, h * 0.56, -w / 2, 0.03)
    if (!lid) return
    for (const k of sides) {
      const x = k * l * 0.136
      box(p, 0.318, 0.139, 0.301, trim, x, h - 0.083, w / 2, 0.027)
      pin(p, x, h, w / 2, 0.438, 0.079, brass)
    }
    const dial = group(lid, -l * 0.233, 0, 0)
    const r = w * 0.486
    const rim = [[-l * 0.225, -r], [l * 0.049, -r], [l * 0.495, -r * 0.51],
      [l * 0.495, r * 0.51], [l * 0.049, r], [-l * 0.225, r]]
    plate(lid, rim, -0.11, 0.192, dark)
    rod(dial, r, r * 0.963, 0.25, base, 0, 0.017, 0, 36)
    ring(dial, r, 0.076, 0.141, 0.105, brass)
    ring(dial, r * 0.854, 0.055, 0.151, 0.136, trim)
    const disk = r * 1.55
    flat(dial, disk, disk, tex('compassCard', compassFace), 0, 0.26, 0, disk / 2)
    for (const k of sides) {
      pin(dial, k * r * 0.899, 0.251, 0, r * 0.215, 0.06, nickel)
      const pointer = group(dial, 0, 0.285, 0)
      pointer.rotation.y = 0.75 + (k === 1 ? pi : 0)
      plate(pointer, [[-0.099, 0], [0, -r * 0.714], [0.099, 0]], 0, 0.027, k === 1 ? red : 0x193361)
    }
    rod(dial, 0.091, 0.091, 0.089, brass, 0, 0.327, 0)
    const pair = group(lid, l * 0.445, 0.144, 0)
    for (const k of sides) {
      const leg = group(pair)
      leg.rotation.y = 0.296 * k
      pin(leg, -l * 0.153, 0, 0, l * 0.312, 0.065, brass)
      pin(leg, -l * 0.349, 0, 0, l * 0.087, 0.034, nickel)
    }
    rod(pair, 0.146, 0.146, 0.113, brass, 0, 0.036, 0)
    rod(pair, 0.071, 0.071, 0.053, red, 0, 0.105, 0)
  }

  function steelGauge(p, l) {
    const x = RW / 2, z = l / 2 - 0.025
    const cuts = [0.171, 0.137, 0.113, 0.081].map((r, i) => oval(-0.029, -z + 0.51 + 0.449 * i, r, r, 16))
    plate(p, [[-x, -z], [x, -z], [x, z - 0.132], [x - 0.133, z], [-x + 0.133, z], [-x, z - 0.132]],
      -0.039, 0.072, nickel, cuts)
    box(p, RW, 0.118, 0.199, 0x384058, 0, 0, -z + 0.099, 0.023)
    box(p, 0.411, 0.032, 0.083, red, 0, 0.069, -z + 0.104)
    box(p, 0.062, 0.013, l - 0.601, 0x384058, x - 0.066, 0.046, 0)
  }
  // Two shallow pans sit on scissor links, with a working channel between
  // them. Their outer lips follow the open hull's original collision plane.
  function cantilever({ p, lid, l, w, h, base, trim, inside, dark }) {
    const outline = (n) => clipped(l - 2 * n, w - 2 * n, 0.173 - n * 0.422)
    plate(p, outline(0.063), 0.038, 0.127, inside)
    plate(p, outline(0), 0.086, h - 0.143, base, [outline(0.143)])
    plate(p, outline(-0.019), h - 0.101, 0.099, nickel, [outline(0.128)])
    for (const k of sides) {
      const z = k * w / 2
      for (const side of sides) {
        const fitting = group(p, side * (l / 2 - 0.351), 0, z)
        box(fitting, 0.267, h - 0.079, 0.091, dark, 0, h * 0.5, 0, 0.025)
        box(fitting, 0.176, 0.273, 0.106, red, 0, h * 0.657, k * 0.036, 0.024)
      }
      box(p, l - 1.19, h * 0.41, 0.071, dark, 0, h * 0.49, z, 0.029)
      box(p, l - 1.31, h * 0.312, 0.104, base, 0, h * 0.49, z, 0.036)
      if (k < 0) box(p, 1.113, 0.129, 0.168, nickel, 0, h * 0.49, z - 0.065, 0.033)
    }
    if (!lid) return
    for (const k of sides) {
      const x = (l / 2 - 0.07) * k
      pin(p, x, h, w / 2 - 0.058, 0.294, 0.139, nickel)
      for (const side of sides) {
        const link = group(lid, x + side * 0.071, 0.006, side * 0.032)
        link.rotation.x = side * 0.353
        box(link, 0.132, 0.195, w * 0.915, nickel, 0, 0, 0, 0.029)
        for (const end of sides) pin(link, 0, 0, end * w * 0.397, 0.161, 0.089, red)
      }
      pin(lid, x, 0.006, 0, 0.325, 0.121, dark)
      // Brackets tie the scissor links into the ends of both organizer trays.
      for (const end of sides)
        box(lid, 0.143, w * 0.308, 0.171, dark, x - k * 0.101, 0.006, end * w * 0.373, 0.028)
      const pan = group(lid, 0, k * 0.163, k * w * 0.27)
      const width = w * 0.419
      box(pan, l - 0.416, 0.093, width, dark, 0, -0.069, 0, 0.036)
      shell(pan, l - 0.42, width, 0.085, 0.067, -0.054, 0.246, base)
      shell(pan, l - 0.424, width, 0.084, 0.065, 0.191, 0.028, nickel)
      if (k > 0) {
        for (let i = -2; i <= 2; i++) {
          const r = Math.min(0.273 + i * 0.028, width / 2 - 0.092)
          const socket = group(pan, i * (l - 0.635) / 5, 0, 0)
          rod(socket, r, r, 0.228, nickel, 0, 0.098, 0, 6)
          rod(socket, r * 0.579, r * 0.579, 0.01, dark, 0, 0.215, 0, 6)
        }
      } else {
        pin(pan, -l * 0.135, 0.089, 0, l * 0.514, 0.073, nickel)
        pin(pan, l * 0.257, 0.104, 0, l * 0.298, 0.144, trim)
        for (const side of sides) pin(pan, l * 0.257 + side * 0.311, 0.104, 0, 0.103, 0.151, red)
      }
    }
  }

  function scraper(p, l) {
    const z = l * 0.5 - 0.025
    const profile = [[-0.349, -z], [-0.349, -0.276 * l], [-0.139, -0.158 * l], [-0.139, 0.111 * l],
      [-0.269, 0.235 * l], [-0.269, z - 0.12], [-0.175, z]]
    plate(p, profile.concat(profile.map(([x, a]) => [-x, a]).reverse()), -0.034, 0.067, birch)
    box(p, RW, 0.115, 0.213, nickel, 0, -0.012, -z + 0.104, 0.024)
    for (const k of sides) rod(p, 0.044, 0.044, 0.027, black, k * 0.189, 0.043, -z + 0.111)
    box(p, 0.322, 0.115, l * 0.221, 0x2f4857, 0, 0, -l * 0.022, 0.04)
    for (const k of sides) box(p, 0.326, 0.119, 0.08, red, 0, 0, l * (k * 0.074 - 0.022), 0.03)
  }
  // Insulated box on two upturned runners with a balalaika-style ice rod.
  function iceBox({ p, lid, l, w, h, base, trim, inside, dark }) {
    const cut = (i) => clipped(l - 2 * i, w - 2 * i, 0.283 - 0.53 * i)
    plate(p, cut(0.127), 0.108, 0.063, inside)
    plate(p, cut(0.126), 0.152, h * 0.53, dark, [cut(0.231)])
    plate(p, cut(0.066), h * 0.496, h * 0.444, base, [cut(0.221)])
    plate(p, cut(0), h - 0.11, 0.106, trim, [cut(0.22)])
    for (const k of sides) {
      const z = k * (w / 2 - 0.056)
      const x = l / 2 + 0.079
      const blade = group(p, 0, 0, z)
      blade.rotation.x = pi / 2
      const tip = [[x - 0.536, -0.027], [x - 0.227, -0.101], [x, -0.393], [x, -0.615],
        [x - 0.08, -0.648], [x - 0.25, -0.353], [x - 0.535, -0.201]]
      plate(blade, tip.concat(tip.map(([u, v]) => [-u, v]).reverse()), -0.083, 0.166, nickel)
      for (const side of sides) {
        const post = group(p, side * l * 0.303, 0.22, z)
        box(post, 0.319, 0.194, 0.225, dark, 0, 0, 0, 0.041)
        rod(post, 0.054, 0.054, 0.054, nickel, 0, 0, k * 0.104, 6).rotation.x = pi / 2
      }
      if (lid) pin(p, k * l * 0.267, h + 0.012, w / 2, 0.702, 0.102, dark)
      box(p, 0.369, h * 0.618, 0.117, trim, k * l * 0.318, h * 0.569, -w / 2 + 0.023, 0.051)
      box(p, 0.214, 0.25, 0.063, 0xef4827, k * l * 0.318, h * 0.533, -w / 2 - 0.046, 0.026)
    }
    const handle = group(p, 0, h * 0.743, -w / 2)
    wire(handle, [[-0.83, 0, 0.056], [-0.7, -0.341, -0.117],
      [0.7, -0.341, -0.117], [0.83, 0, 0.056]], 0.061, nickel)
    pin(handle, 0, -0.393, -0.136, 1.118, 0.091, dark)
    if (!lid) return
    plate(lid, cut(0.028), -0.217, 0.211, base)
    plate(lid, cut(0.056), -0.002, 0.154, trim, [cut(0.217)])
    plate(lid, cut(0.243), 0.011, 0.051, inside)
    const reel = group(lid, l * 0.213, 0.078, 0.091)
    const r = w * 0.298
    pin(reel, -l * 0.418, 0.091, 0, l * 0.438, 0.049, dark)
    pin(reel, -l * 0.589, 0.091, 0, 0.281, 0.066, red)
    box(reel, l * 0.313, 0.181, w * 0.164, 0xed5029, -l * 0.145, 0.091, 0, 0.083)
    rod(reel, r, r, 0.159, 0xed5029, 0, 0.081, 0, 32)
    ring(reel, r, 0.076, 0.143, 0.117, red)
    rod(reel, r * 0.809, r * 0.809, 0.077, ivory, 0, 0.198, 0, 32)
    for (let i = 0; i < 6; i++) {
      const a = i * pi / 3
      rod(reel, r * 0.151, r * 0.151, 0.012, dark, r * 0.525 * Math.cos(a), 0.241, r * 0.525 * Math.sin(a))
    }
    rod(reel, r * 0.203, r * 0.203, 0.121, dark, 0, 0.277, 0)
    box(reel, 0.468, 0.057, 0.121, nickel, -0.176, 0.351, 0, 0.023)
    rod(reel, 0.076, 0.076, 0.117, dark, -0.365, 0.426, 0)
  }

  function bookmark(p, l) {
    const x = 0.331, z = l / 2 - 0.024
    const leather = [[-x, -z], [0, 0.262 - z], [x, -z], [x, z - 0.089],
      [x - 0.087, z], [-x + 0.087, z], [-x, z - 0.089]]
    plate(p, leather, -0.035, 0.065, 0x812435, [oval(0, -z + 0.511, 0.064, 0.064, 12)])
    ring(group(p, 0, 0, -z + 0.511), 0.116, 0.052, 0.042, 0.013, brass)
    for (const k of sides) {
      box(p, 0.02, 0.012, l - 0.435, brass, k * 0.274, 0.042, 0)
      box(p, 0.024, 0.014, 0.39, brass, k * 0.135, 0.042, 0.27 - z).rotation.y = k * -0.85
    }
    for (let i = 0; i < 3; i++) {
      const size = i === 1 ? 0.176 : 0.088
      box(p, size, 0.019, size, brass, 0, 0.047, -z * 0.28 + (i - 1) * 0.267).rotation.y = pi / 4
    }
  }
  // A deep capsule tin. The separate friction-fit lid rests upside down on
  // the two clips, revealing a fluted paper liner and scalloped shortbread.
  function biscuitTin({ p, lid, l, w, h, base, trim, inside, dark }) {
    const r = w * 0.474
    shell(p, l - 0.074, w - 0.074, r - 0.037, 0, 0.037, 0.111, inside)
    shell(p, l, w, r, 0.076, 0.074, h - 0.121, base)
    shell(p, l + 0.033, w + 0.033, r + 0.016, 0.075, 0.044, 0.065, brass)
    shell(p, l, w, r, 0.079, h - 0.056, 0.067, brass)
    shell(p, l + 0.01, w + 0.01, r + 0.005, 0.046, h * 0.32, h * 0.31, dark)
    for (const k of sides) {
      shell(p, l + 0.031, w + 0.031, r + 0.015, 0.039, h * (0.456 + k * 0.118), 0.018, trim)
      if (lid) box(p, 0.197, h * 0.754, 0.154, brass, k * l * 0.171, h * 0.63, w / 2 + 0.015, 0.036)
    }
    if (!lid) return
    shell(lid, l, w, r, 0, -0.147, 0.115, base)
    shell(lid, l, w, r, 0.062, -0.061, 0.231, brass)
    shell(lid, l - 0.261, w - 0.261, r - 0.131, 0.044, -0.024, 0.036, trim)
    for (const k of sides) {
      const cookie = group(lid, k * l * 0.216, 0, 0)
      const radius = w * 0.303
      const edge = oval(0, 0, radius, radius, 40).map(([x, z], i) =>
        i % 2 ? [x * 1.082, z * 1.082] : [x, z])
      rod(cookie, radius * 1.199, radius * 1.073, 0.088, ivory, 0, 0.019, 0, 24)
      plate(cookie, edge, 0.067, 0.171, k > 0 ? 0xdb9344 : 0xf6bf6e)
      ring(cookie, radius * 0.803, 0.026, 0.247, 0.013, 0xffda8f)
      for (let i = 0; i < 6; i++) {
        const a = (i + k * 0.3) * pi / 3
        rod(cookie, 0.037, 0.037, 0.011, 0x8a4c27,
          radius * 0.49 * Math.cos(a), 0.254, radius * 0.49 * Math.sin(a), 9)
      }
      box(cookie, 0.154, 0.027, 0.154, 0xffd17a, 0, 0.258, 0).rotation.y = pi / 4
    }
  }

  function bat(p, l) {
    const half = [[0.084, -0.494], [0.137, -0.48], [0.107, -0.438], [0.128, -0.159],
      [0.158, -0.047], [0.268, 0.119], [0.332, 0.239], [0.349, 0.432], [0.299, 0.482], [0.202, 0.494]]
    const edge = half.concat(half.map(([x, z]) => [-x, z]).reverse())
    plate(p, edge.map(([x, z]) => [x, z * l]), -0.033, 0.061, birch, [], 0.019)
    box(p, 0.358, 0.129, 0.151, 0x914122, 0, 0, -l * 0.5 + 0.077, 0.061)
    box(p, 0.291, 0.113, l * 0.273, 0x422637, 0, 0, -l * 0.31, 0.052)
    for (let i = 0; i < 6; i++)
      box(p, 0.303, 0.127, 0.071, i === 0 || i === 5 ? ivory : 0x935034,
        0, 0, l * (-0.431 + 0.047 * i), 0.03).rotation.y = -0.238
    for (const k of sides)
      box(p, 0.548, 0.011, 0.059, red, 0, 0.054, l * (0.191 + 0.019 * k))
  }
  function baseballSeams() {
    return paint(512, 256, (c) => {
      c.fillStyle = '#fae6bd'
      c.fillRect(0, 0, 512, 256)
      c.strokeStyle = '#aa271e'
      for (const k of sides) {
        c.beginPath()
        c.lineWidth = 3
        for (let x = 0; x <= 512; x++) {
          const y = 128 + k * (53 + 25 * Math.cos(4 * pi * x / 512))
          c.lineTo(x, y)
          if (x % 12 === 0) {
            c.moveTo(x - 5, y - 7)
            c.lineTo(x + 2, y)
            c.lineTo(x - 5, y + 7)
            c.moveTo(x, y)
          }
        }
        c.stroke()
      }
    })
  }
  // Extrude the inverted arch along the toolbox, including full end caps.
  function toolbox({ p, lid, l, w, h, base, trim, inside, dark }) {
    box(p, l - 0.118, 0.131, w - 0.091, inside, 0, 0.101, 0, 0.036)
    shell(p, l, w, 0.132, 0.112, 0.031, h - 0.07, base)
    shell(p, l, w, 0.132, 0.08, h - 0.066, 0.075, dark)
    for (const k of sides) {
      const z = k * w / 2
      for (const side of sides) {
        const corner = group(p, side * (l / 2 - 0.11), 0, z - 0.106 * k)
        box(corner, 0.261, h - 0.039, 0.263, nickel, 0, h / 2, 0, 0.055)
        box(corner, 0.286, 0.138, 0.283, black, 0, 0.089, 0, 0.047)
        box(corner, 0.293, 0.105, 0.289, nickel, 0, h - 0.042, 0, 0.041)
        rod(corner, 0.066, 0.066, 0.027, black, 0, h + 0.021, 0, 6)
      }
      box(p, l - 0.531, h * 0.443, 0.069, dark, 0, h * 0.457, z, 0.034)
      box(p, l - 0.613, h * 0.328, 0.094, base, 0, h * 0.457, z, 0.043)
      const latch = group(p, k * l * 0.292, h * 0.722, -w / 2)
      box(latch, 0.414, h * 0.508, 0.141, nickel, 0, 0, -0.031, 0.034)
      box(latch, 0.249, h * 0.333, 0.034, black, 0, 0, -0.101, 0.013)
      box(latch, 0.191, h * 0.282, 0.072, nickel, 0, -0.032, -0.13, 0.018)
      if (lid) pin(p, k * l * 0.296, h, w / 2, 0.675, 0.087, nickel)
    }
    if (!lid) return
    const rise = w * 0.271
    const arc = (n) => Array.from({ length: 23 }, (_, i) => {
      const a = pi * i / 22
      return [(rise - n) * Math.sin(a), (w / 2 - n) * Math.cos(a)]
    })
    const roof = group(lid, -l / 2 + 0.081, 0.082, 0)
    roof.rotation.z = -pi / 2
    plate(roof, arc(0).concat(arc(0.081).reverse()), 0, l - 0.162, base)
    for (const k of sides) {
      const end = k > 0 ? l - 0.161 : -0.061
      plate(roof, arc(0), end, 0.058, dark)
      plate(roof, arc(-0.023).concat(arc(0.109).reverse()), end - 0.025, 0.099, nickel)
      plate(roof, arc(-0.019).concat(arc(0.127).reverse()), end - k * l * 0.058, 0.118, dark)
      pin(lid, 0, 0.081, k * (w / 2 - 0.031), l - 0.103, 0.068, trim)
    }
    const grip = group(lid, 0, 0.084, w / 2 - 0.03)
    const span = l * 0.231
    for (const k of sides) {
      box(grip, 0.296, 0.183, 0.235, nickel, k * span, 0.041, 0, 0.064)
      pin(grip, k * span, 0.041, 0, 0.336, 0.062, black)
    }
    wire(grip, [[-span, 0.047, 0], [-span + 0.135, 0.413, 0.31], [-span + 0.328, 0.448, 0.341],
      [span - 0.328, 0.448, 0.341], [span - 0.135, 0.413, 0.31], [span, 0.047, 0]], 0.079, nickel)
    pin(grip, 0, 0.469, 0.357, span * 1.511, 0.142, black)
    for (const k of sides) pin(grip, k * span * 0.702, 0.469, 0.357, 0.093, 0.144, 0x985735)

    // A box-end spanner clips down between the hoop ribs. Its other end has
    // open jaws, cut into the profile rather than printed on a solid bar.
    const tool = group(lid, l * 0.14, 0.243 - rise, 0)
    const a = l * 0.161, width = w * 0.123
    const jaw = [[-a - width, -width * 0.719], [-a - 0.053, -width], [-a + 0.112, -width * 0.883],
      [-a + 0.224, -0.101], [a - 0.201, -0.101], [a - 0.084, -width * 0.86],
      [a + 0.104, -width * 0.887], [a + width, -width * 0.461], [a + width, width * 0.461]]
    const wrench = jaw.concat(jaw.slice(0, -2).reverse().map(([x, z]) => [x, -z]),
      [[-a - width, width * 0.464], [-a + 0.041, width * 0.464],
        [-a + 0.041, -width * 0.464], [-a - width, -width * 0.464]])
    plate(tool, wrench, 0, 0.093, nickel, [oval(a, 0, width * 0.514, width * 0.514, 6)])
    for (const k of sides)
      box(tool, 0.143, 0.282, 0.379, dark, k * a * 0.48, 0.018, 0, 0.047)

    if (!shapes.has('ball')) shapes.set('ball', new T.SphereGeometry(1, 26, 18))
    const r = w * 0.23
    const cradle = group(lid, -l * 0.256, r - rise + 0.178, 0)
    const ball = mesh(cradle, shapes.get('ball'), tex('baseballSeams', baseballSeams), 0, 0, 0)
    ball.scale.setScalar(r)
    ball.rotation.set(1.482, 0.56, 0.147)
    const strap = group(cradle, 0, 0, 0)
    strap.rotation.y = -0.41
    const arch = Array.from({ length: 19 }, (_, i) => {
      const a = -0.7 + i * (pi + 1.4) / 18
      return [0, Math.sin(a) * r, Math.cos(a) * r]
    })
    wire(strap, arch, 0.078, 0x6f341e)
    for (const k of sides) {
      box(strap, 0.148, r * 0.351, 0.139, 0x6f341e, 0, -0.815 * r, k * r * 0.772, 0.024)
      box(strap, 0.211, 0.116, 0.188, brass, 0, -0.513 * r, k * r * 0.865, 0.036)
    }
  }

  const lacquer = { roughness: 0.36, metalness: 0.04 }
  const enamel = { roughness: 0.41, metalness: 0.19 }
  const resin = { roughness: 0.75 }
  const designs = {
    rin: { body: brushBox, arm: paperweight, radius: 0.06, material: lacquer,
      base: 0xb52923, shade: 0x291e2a, trim: 0xd7472e, inside: 0xd0a167 },
    bia: { body: harmonica, arm: clapStick, radius: 0.361, material: resin,
      base: 0x146453, shade: 0x123436, trim: 0xf4bc3a, inside: 0x99b992 },
    nikos: { body: chartBox, arm: parallelRule, radius: 0.261, material: lacquer,
      base: 0x19467a, shade: 0x162844, trim: 0xcf783a, inside: 0x8a9eac },
    misha: { body: cantilever, arm: steelGauge, radius: 0.152, material: enamel,
      base: 0x23569e, shade: 0x26334b, trim: 0xe6ac42, inside: 0x8091a2 },
    aino: { body: iceBox, arm: scraper, radius: 0.274, material: resin,
      base: 0x107087, shade: 0x153751, trim: 0xf2edd6, inside: 0xa4c6cd },
    ravi: { body: biscuitTin, arm: bookmark, radius: 0.91, material: enamel,
      base: 0x862033, shade: 0x253145, trim: 0xffdfa2, inside: 0xb68956 },
    hank: { body: toolbox, arm: bat, radius: 0.134, material: enamel,
      base: 0xb53222, shade: 0x662527, trim: 0xd85030, inside: 0x94706a },
  }
  return function build(p, b, finish) {
    const id = b.perk?.id
    if (!Object.hasOwn(designs, id)) return null
    const { body, arm, radius, material } = designs[id]
    const { base, shade, trim, inside } = finish ?? designs[id]
    const twin = b.lid === null, l = b.d, h = b.h
    const w = twin ? b.w / 2 - 0.13 : b.w
    const colors = {
      base: mat('case-' + id + '/' + base, base, material),
      dark: shade, trim, inside,
    }
    p.rotation.y = lidSide(b) * pi / 2
    if (twin) {
      // Turn both sets of latches outwards. The shared hinge joins even the
      // narrowest box without sending either tray into the other launcher.
      for (const k of sides) {
        const tray = group(p, 0, 0, k * b.w / 4)
        if (k > 0) tray.rotation.y = pi
        body({ p: tray, l, w, h, ...colors })
        box(p, 0.371, 0.159, 0.496, shade, k * l * 0.303, h - 0.18, 0, 0.039)
        pin(p, k * l * 0.303, h - 0.08, 0, 0.57, 0.111, nickel)
      }
    } else {
      const hinge = group(p, 0, h, w / 2)
      hinge.rotation.x = -b.lid * RAD
      body({ p, lid: group(hinge, 0, 0, w / 2), l, w, h, ...colors })
      contact(p, 0, (w + lidDepth(b)) / 2, l, lidDepth(b), 0.013, 0.22)
    }
    contact(p, 0, 0, l, twin ? b.w : w)
    return { arm, radius: Math.min(radius, w * 0.46), pivot: trim, finish: { base, shade, trim } }
  }
}
