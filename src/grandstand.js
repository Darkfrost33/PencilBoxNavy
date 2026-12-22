import * as T from 'three'
import { paint, random } from './art.js'

const turn = Math.PI * 2
const sections = 24, pitch = turn / sections

function pool(c, x, y, w, h, color) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  glow.addColorStop(0, color)
  glow.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = glow
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

// The pools of overhead light and the table's contact shadow stay on the
// concourse. None of the illumination here changes the boats or the field.
function concourse(c, w, h) {
  const floor = c.createLinearGradient(0, 0, 0, h)
  for (const [v, color] of [[0, '#091830'], [.16, '#143e6b'], [.54, '#214884'], [.8, '#163268'], [1, '#060d26']])
    floor.addColorStop(v, color)
  c.fillStyle = floor
  c.fillRect(0, 0, w, h)
  for (let i = 0; i < 24; i++) {
    c.fillStyle = '#07193677'
    c.fillRect(i * 64, 0, 2, h)
    c.fillStyle = '#9cc9f651'
    c.fillRect(i * 64 + 2, 0, 1, h)
  }
  for (let i = 0; i < 3; i++) {
    const x = 256 + i * 512
    pool(c, x, 66, 243, 162, '#3ac0ed71')
    pool(c, x, 24, 117, 75, '#66e7f481')
    for (const s of [-1, 1]) {
      c.save()
      c.translate(x, h / 2)
      c.scale(s, 1)
      for (let j = 0; j < 3; j++) {
        const x0 = 107 + j * 31
        c.fillStyle = j === 0 ? '#fac67370' : '#89cbff52'
        c.beginPath()
        c.moveTo(x0, 0)
        c.lineTo(x0 + 26, -28)
        c.lineTo(x0 + 41, -28)
        c.lineTo(x0 + 16, 0)
        c.lineTo(x0 + 41, 28)
        c.lineTo(x0 + 26, 28)
        c.fill()
      }
      c.restore()
    }
  }
  for (const y of [42, 204]) {
    c.fillStyle = '#b5dcff62'
    c.fillRect(0, y, w, 3)
    c.fillStyle = '#081c3a82'
    c.fillRect(0, y + 3, w, 3)
  }
}

function floodlights(c, w, h) {
  c.translate(w / 2, h / 2)
  pool(c, 0, 0, 440, h / 2, '#44acff96')
  c.fillStyle = '#0a1c3c'
  c.fillRect(-158, -40, 316, 80)
  for (let k = -1; k <= 1; k++) {
    c.fillStyle = '#23558b'
    c.fillRect(k * 102 - 48, -34, 96, 68)
    for (let row = -1; row <= 1; row++)
      for (let j = 0; j < 5; j++) {
        const x = k * 102 + 18 * (j - 2), y = row * 20
        c.fillStyle = '#97ecff'
        c.fillRect(x - 7, y - 8, 14, 16)
        c.fillStyle = '#fffefa'
        c.fillRect(x - 5, y - 6, 10, 12)
      }
  }
  pool(c, 0, 0, 322, 111, '#cbf8ffe0')
  pool(c, 0, 0, 505, 7, '#d7faffb5')
  for (const x of [-108, 45]) pool(c, x, 0, 4, 116, '#fcffffc2')
}

// UVs follow the circumference so the same artwork works at any table size.
function band(r0, y0, r1, y1, map, copies, transparent = false) {
  const positions = [], uv = [], index = []
  const steps = sections * 12
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps - .5 / copies) * turn
    const x = Math.sin(angle), z = Math.cos(angle)
    positions.push(x * r0, y0, z * r0, x * r1, y1, z * r1)
    const u = copies * i / steps
    uv.push(u, 0, u, 1)
    const j = i * 2
    if (i) index.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  map.wrapS = T.RepeatWrapping
  return new T.Mesh(geometry, new T.MeshBasicMaterial({
    map, transparent, depthWrite: !transparent, side: T.DoubleSide,
  }))
}

// Model three adjacent seating blocks once, then instance that wedge around
// the entire bowl. Vertex colours keep the tiny figures legible at a distance.
function stands(radius) {
  const positions = [], colors = [], index = []
  const rand = random(901)
  const ink = new T.Color()
  function vertex(x, y, z, color, light = 1) {
    ink.setHex(color).multiplyScalar(light)
    colors.push(ink.r, ink.g, ink.b)
    return positions.push(x, y, z) / 3 - 1
  }
  function quad(a, b, c, d) {
    index.push(a, b, c, c, d, a)
  }
  function strip(start, end, r, y, r2, y2, color, count = 1) {
    let last
    for (let i = 0; i <= count; i++) {
      const angle = start + (end - start) * i / count
      const x = Math.sin(angle), z = Math.cos(angle)
      const a = vertex(r * x, y, r * z, color)
      vertex(r2 * x, y2, r2 * z, color)
      if (i) quad(last, last + 1, a + 1, a)
      last = a
    }
  }
  const jerseys = [0x376db6, 0x2867ab, 0x54a0cc, 0x49aab4, 0x9fbfcc, 0xdd9d64, 0xae6284, 0x425999]
  const blocks = [0x4b93c7, 0x3b72bf, 0x43a4ad]
  const hair = [0x112040, 0x212844, 0x332843, 0x244273, 0x805c52]
  function fan(angle, r, h, block, upper) {
    const x = Math.sin(angle), z = Math.cos(angle)
    const size = .88 + rand() * .26
    const light = (.68 + .45 * rand()) * (upper ? .73 : 1)
    const shirt = rand() < .48 ? blocks[block] : jerseys[Math.floor(rand() * jerseys.length)]
    const cap = hair[Math.floor(rand() * hair.length)]
    const skin = rand() < .72 ? 0xe3ad81 : 0x9c645b
    function v(u, y, d, color, shade = 1) {
      return vertex(x * (r + d) + z * u, h + y * size, z * (r + d) - x * u, color, shade * light)
    }
    // Sloping shoulders and two-tone hair. Faces look towards the centre,
    // with the backs of the same spectators visible across the near arc.
    const a = v(-.36, .11, -.25, shirt, .34)
    v(.36, .11, -.25, shirt, .34)
    v(.36, .11, .22, shirt, .45)
    v(-.36, .11, .22, shirt, .45)
    v(-.45, .75, -.22, shirt)
    v(.45, .75, -.22, shirt)
    v(.45, .75, .19, shirt, 1.1)
    v(-.45, .75, .19, shirt, 1.1)
    const collar = v(0, .94, 0, shirt)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(a + i, a + j, a + j + 4, a + i + 4)
      index.push(a + i + 4, a + j + 4, collar)
    }
    const chin = v(0, .86, -.13, skin)
    const crown = v(.02, 1.47, -.02, cap, 1.65)
    for (let j = 0; j < 6; j++) {
      const t = (j - .5) * turn / 6
      v(.31 * Math.sin(t), 1.2, -.31 * Math.cos(t) - .05, j < 2 ? skin : cap)
      const k = crown + 1 + j, m = crown + 1 + (j + 1) % 6
      index.push(k, m, chin, m, k, crown)
    }
    if (rand() < .15) {
      const s = rand() < .5 ? -1 : 1
      const baton = rand() < .24 ? 0xffda78 : 0x82f7ff
      quad(v(.3 * s, .69, -.1, shirt), v(.48 * s, .69, -.1, shirt),
        v(.64 * s, 1.63, -.27, baton), v(.5 * s, 1.63, -.27, baton))
    }
  }
  const inner = radius + 15, balcony = inner + 17
  for (let sector = 0; sector < 3; sector++) {
    const start = (sector - .5) * pitch, end = start + pitch
    const arc = (...args) => strip(start, end, ...args, 12)
    // Recessed dark fascia with a warm cap and segmented LED ribbon.
    for (const [r, y] of [[inner, -5], [balcony, 4.6]]) {
      arc(r, y, r, y + 2.5, 0x0c2249)
      arc(r - .03, y + 1.96, r - .03, y + 2.14, 0xe0b464)
      arc(r, y + 2.5, r + .5, y + 2.5, 0x5891b1)
      for (let i = 0; i < 12; i++) {
        const a = start + (i + .1) * pitch / 12
        strip(a, a + .8 * pitch / 12, r - .05, y + .55, r - .05, y + 1.32,
          i % 6 === 0 ? 0xa4fafa : i % 3 === 1 ? 0x3893b6 : 0x27549a)
      }
    }
    for (const upper of [false, true]) {
      const base = upper ? balcony : inner
      const rows = upper ? 9 : 8, seats = upper ? 20 : 16
      const level = upper ? 7.1 : -2.5
      for (let row = 0; row < rows; row++) {
        const y = level + row * .9, r = base + .5 + row * 1.8
        arc(r, y, r + 1.8, y, row % 2 ? 0x193b68 : 0x214979)
        arc(r + 1.8, y, r + 1.8, y + .9, 0x0e2042)
        // Stair treads divide the banks of seats.
        const half = 1.18 / r
        strip(start - half, start + half, r, y + .08, r + .92, y + .08, 0x46739b)
        strip(start - half, start + half, r + .92, y + .08, r + .92, y + .48, 0x19315c)
        strip(start - half, start + half, r + .92, y + .48, r + 1.8, y + .48, 0x3b6084)
        strip(start - half, start + half, r + .92, y + .5, r + 1.12, y + .5, 0x92b7c5)
        for (let i = 0; i < seats; i++) {
          if (rand() < .07) continue
          const a = start + half + (i + .5 + (rand() - .5) * .12) * (pitch - 2 * half) / seats
          fan(a, r + .86 + rand() * .28, y, sector, upper)
        }
      }
      const last = base + .5 + rows * 1.8, y = level + rows * .9
      arc(last, y, base + (upper ? 19 : 17), y, 0x1d3960)
    }
    const rim = balcony + 19
    arc(rim, 15.2, rim, 21, 0x101f3c)
    arc(rim - .05, 16.1, rim - .05, 16.45, 0x4086b3)
    arc(rim, 21, rim + 3, 21, 0x284575)
    arc(rim + 3, 21, rim + 9, 19, 0x182e55)
    arc(rim + 9, 19, rim + 105, 19, 0x0c1c36)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  const copies = sections / 3
  const mesh = new T.InstancedMesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), copies)
  for (let i = 0; i < copies; i++) mesh.setMatrixAt(i, new T.Matrix4().makeRotationY(i * turn / copies))
  return mesh
}

export function grandstand(radius) {
  const bowl = new T.Group()
  bowl.add(
    band(radius + 5.72, -5, radius + 15, -5, paint(1536, 256, concourse), 8),
    stands(radius),
    band(radius + 44, 14.8, radius + 51, 22.8, paint(1024, 256, floodlights, true), 12, true),
  )
  return bowl
}
