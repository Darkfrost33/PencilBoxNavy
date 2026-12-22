import { inkLayer } from './ink.js'
import palettes from '../data/palettes.json' with { type: 'json' }
import { editions, fittings } from './editions.js'
import { effectsForBoat, bagClearance } from './status.js'
import { caseShape, trayLoop, clayLayer } from './case-shape.js'
import { worldCases } from './world-cases.js'
import { mapFor, seatBoat } from './grounds.js'
import { scenery } from './scenery.js'
import { seaMist } from './sea-mist.js'
import { detected, homeChart, impactVisible, inView, moveSurvey } from './recon.js'
import { lightTable, sightCamera } from './arena-camera.js'
import { atlasSky } from './arena-art.js'
import { imagination, comic } from './fantasy.js'
import { Sketch } from './sketch.js'
import { boatVisible, closeup, rulerPose } from './effects.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { AMMO } from './roster.js'
import * as art from './art.js'
import { inSupply, RW, lidSide, loadHeight, RAD, point, lever, lidDepth, silhouette, clamp } from './game.js'

const materials = new Map(),
  shapes = new Map()
function mat(key, color, opts = {}) {
  if (!materials.has(key)) materials.set(key, new T.MeshStandardMaterial({ color, ...opts }))
  return materials.get(key)
}
function tex(key, fn, opts = {}) {
  if (!materials.has(key)) mat(key, 0xffffff, { map: fn(), ...opts })
  return materials.get(key)
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function mesh(parent, geo, m, x, y, z, shadow = true) {
  const obj = new T.Mesh(geo, m.isMaterial ? m : mat(m, m))
  obj.position.set(x, y, z)
  obj.castShadow = shadow
  obj.receiveShadow = true
  parent.add(obj)
  return obj
}
function box(p, w, h, d, m, x, y, z, r = 0) {
  const key = [w, h, d, r].join('/')
  if (!shapes.has(key))
    shapes.set(key, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d))
  return mesh(p, shapes.get(key), m, x, y, z)
}
function rod(p, r0, r1, h, m, x, y, z, seg = 16) {
  const key = ['rod', r0, r1, h, seg].join('/')
  if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(r0, r1, h, seg))
  return mesh(p, shapes.get(key), m, x, y, z)
}
function flat(p, w, d, m, x, y, z, r = 0) {
  const key = ['face', w, d, r].join('/')
  if (!shapes.has(key)) {
    let geo
    if (r) {
      const s = trayLoop(new T.Shape(), w, d, r)
      geo = new T.ShapeGeometry(s, 6)
      const { position, uv } = geo.attributes
      for (let i = 0; i < position.count; i++)
        uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / d + 0.5)
    } else geo = new T.PlaneGeometry(w, d)
    shapes.set(key, geo)
  }
  const obj = mesh(p, shapes.get(key), m, x, y, z, false)
  obj.rotation.x = -Math.PI / 2
  return obj
}
function contact(p, x, z, w, d, y = 0.014, opacity = 0.6) {
  const key = 'contact' + opacity
  if (!materials.has(key)) {
    const map = art.paint(
      256,
      128,
      (c) => {
        c.filter = 'blur(10px)'
        c.fillStyle = '#371202'
        c.beginPath()
        c.roundRect(22, 18, 212, 92, 20)
        c.fill()
      },
      true,
    )
    materials.set(key, new T.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }))
  }
  return flat(p, w * 1.26, d * 1.47, materials.get(key), x, y, z)
}
const silver = mat('steel', 0xc4c1a9, { metalness: 0.34, roughness: 0.31 }),
  cream = 0xfff1ca
function rubber(p, index, pellet = null) {
  const g = group(p)
  const { size: [w, h, d], model, colors } = AMMO[index]
  const oval = (x, y, z, sx, sy, sz, color) => {
    if (!shapes.has('oval')) shapes.set('oval', new T.SphereGeometry(1, 24, 16))
    const obj = mesh(g, shapes.get('oval'), color, x, y, z)
    obj.scale.set(sx, sy, sz)
    return obj
  }
  if (model === 'spread') {
    // Pack the loaded pellets in centered rows, keeping their firing order.
    const columns = Math.ceil(Math.sqrt(colors.length))
    const rows = Math.ceil(colors.length / columns)
    const first = colors.length - columns * (rows - 1)
    colors.forEach((color, i) => {
      if (pellet !== null && i !== pellet) return
      const piece = group(g)
      if (pellet === null) {
        const row = Math.ceil((i + 1 - first) / columns)
        const x = row ? ((i - first) % columns) - (columns - 1) / 2 : i - (first - 1) / 2
        piece.position.set(x * w * 1.05, 0, ((rows - 1) / 2 - row) * d * 0.9 + 0.02)
        piece.rotation.y = -x * 0.12
      }
      box(piece, w, h, d, color, 0, 0, 0, 0.08)
      box(piece, w + 0.01, h + 0.01, 0.117, cream, 0, 0, 0, 0.035)
      rod(piece, 0.057, 0.057, 0.009, color, 0, h / 2 + 0.006, 0, 8)
    })
  } else if (model === 'clay') {
    const key = 'putty/' + w
    if (!shapes.has(key)) {
      const geo = new T.SphereGeometry(w / 2, 44, 32)
      const v = geo.getAttribute('position')
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i),
          y = v.getY(i),
          z = v.getZ(i)
        const k =
          1 +
          0.04 * Math.cos(16 * x + 9 * z) * Math.sin(12 * y - 8 * z) +
          0.025 * Math.sin(24 * x - 14 * y + 4 * z)
        v.setXYZ(i, x * k, y * k * 0.97, z * k)
      }
      geo.computeVertexNormals()
      shapes.set(key, geo)
    }
    mesh(g, shapes.get(key), mat('mint', 0x59c4ab, { roughness: 0.86 }), 0, 0, 0)
  } else if (model === 'bunny') {
    oval(0, 0, 0.14, 0.39, 0.225, 0.337, 0xfff6ea)
    for (const k of [-1, 1]) {
      oval(0.153 * k, 0, -0.219, 0.118, 0.16, 0.27, 0xfff5ec).rotation.y = -k * 0.24
      oval(0.172 * k, 0.132, -0.26, 0.066, 0.042, 0.17, 0xff7786).rotation.y = -k * 0.24
      oval(0.156 * k, 0.206, 0.129, 0.033, 0.034, 0.047, 0x3c2632)
      oval(0.226 * k, 0.175, 0.223, 0.052, 0.025, 0.033, 0xff8398)
    }
    oval(0, 0.219, 0.23, 0.043, 0.018, 0.03, 0xe13552)
  } else {
    const brick = model === 'brick'
    box(g, w - 0.01, h - 0.01, d, brick ? 0xffdf79 : 0xfff7e8, 0, 0, 0, 0.07)
    box(g, w, h, 0.61 * d, brick ? 0xda3829 : 0x174892, 0, 0, 0.134 * d, 0.044)
    if (!brick) flat(g, w - 0.015, 0.59 * d, tex('rubber', art.eraserArt), 0, h / 2 + 0.003, 0.134 * d)
    else {
      for (let k of [-1, 1])
        box(g, w + 0.003, h + 0.006, 0.048, 0xffba20, 0, 0, d * (0.134 + k * 0.235), 0.022)
      for (let k of [-1, 1])
        box(g, 0.33, 0.018, 0.09, 0xffedb9, 0, h * 0.5, d * 0.134 + k * 0.063, 0.009).rotation.y = k * 0.79
    }
  }
  return g
}
function schoolRuler(r, length) {
  const plastic = mat('honey', 0xe89d29, { roughness: 0.3 })
  box(r, RW, 0.092, length, plastic, 0, 0, 0, 0.03)
  const decal = flat(
    r,
    length - 0.03,
    RW - 0.03,
    tex('scale', art.scaleArt, { roughness: 0.79 }),
    0,
    0.048,
    0,
    0.035,
  )
  decal.rotation.z = Math.PI / 2
  box(r, 0.026, 0.02, length - 0.1, cream, RW / 2 - 0.035, 0.045, 0, 0.01)
}
function makeRuler(parent, b, x, j, build = schoolRuler) {
  const arm = lever(b, j)
  const fulcrum = group(parent, x, b.h + 0.099, arm.lip)
  fulcrum.userData.gun = j
  const r = group(fulcrum, 0, 0, arm.center)
  build(r, arm.length)
  const erasers = AMMO.map((_, i) => {
    const eraser = rubber(r, i)
    eraser.visible = i === (b.loads?.[j] ?? 0)
    eraser.position.set(0, loadHeight(b, j), arm.seat - arm.center)
    return eraser
  })
  fulcrum.rotation.x = arm.tilt
  // Two coloured spacer blocks sit under the pivot and the loaded end.
  const support = group(parent, x, 0, arm.lip)
  support.userData.gun = j
  const shim = (color) => {
    const m = group(support)
    box(m, RW + 0.24, 0.93, 0.41, color, 0, 0.5, 0, 0.045)
    box(m, RW + 0.26, 0.16, 0.43, cream, 0, 0.74, 0, 0.03)
    return m
  }
  const post = shim(0x0cb999),
    foot = shim(0xfa572c)
  function adjust(a) {
    fulcrum.position.y = a.pivotY
    post.visible = a.pad > 0.001
    post.position.y = b.h + 0.045
    post.scale.y = a.pad + 0.016
    foot.visible = a.wedge > 0.001
    foot.position.set(0, 0.18, (a.inside - 0.24) * Math.cos(a.tilt))
    foot.scale.y = a.wedge + 0.04 + 0.24 * Math.sin(a.tilt)
  }
  adjust(arm)
  return { r, fulcrum, erasers, adjust, support }
}
// Closed-loop extrusions create hollow walls and rolled rims, with a separate recessed floor.
function shell(p, w, d, r, thickness, y, height, m) {
  const key = ['shell', w, d, r, thickness, height].join('/')
  if (!shapes.has(key)) {
    const form = trayLoop(new T.Shape(), w, d, r)
    if (thickness) form.holes.push(trayLoop(new T.Path(), w, d, r, thickness))
    const geo = new T.ExtrudeGeometry(form, {
      depth: height,
      curveSegments: 5,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    })
    geo.rotateX(-Math.PI * 0.5)
    shapes.set(key, geo)
  }
  return mesh(p, shapes.get(key), m, 0, y, 0)
}
// Matching miniature school satchels. Build the hardware once per board.
function supplies(scene) {
  const root = group(scene),
    satchel = group(root)
  const sea = 0x126386,
    gold = 0xffbf33,
    ink = 0x18344a
  const glow = mesh(
    root,
    new T.RingGeometry(0.99, 1.18, 56),
    new T.MeshBasicMaterial({ color: 0x29be9b, transparent: true, opacity: 0.86, depthWrite: false }),
    0,
    0.032,
    0,
    false,
  )
  glow.rotation.x = -Math.PI / 2
  const chalk = new T.RingGeometry(1.08, 1.154, 5, 1, 0, 0.28)
  for (let i = 0; i < 16; i++) {
    const segment = mesh(root, chalk, cream, 0, 0.05, 0, false)
    segment.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 8)
  }
  contact(root, 0, 0, 1.7, 1.38, 0.028, 0.48)
  for (const side of [-1, 1]) {
    box(satchel, 0.16, 0.55, 0.19, ink, side * 0.31, 0.31, -0.63, 0.05)
  }
  box(satchel, 0.75, 0.14, 0.19, gold, 0, 0.53, -0.63, 0.065)
  box(satchel, 1.53, 0.74, 1.17, ink, 0, 0.38, 0, 0.15)
  const shell = box(satchel, 1.54, 0.55, 1.19, sea, 0, 0.37, 0, 0.12)
  box(satchel, 1.62, 0.13, 1.26, cream, 0, 0.59, 0, 0.055)
  const lid = box(satchel, 1.63, 0.26, 1.27, sea, 0, 0.76, 0, 0.095)
  for (const sign of [-1, 1]) {
    const x = sign * 0.55
    box(satchel, 0.157, 0.79, 1.3, gold, x, 0.523, 0, 0.04)
    box(satchel, 0.24, 0.27, 0.09, ink, x, 0.53, 0.654, 0.032)
    box(satchel, 0.185, 0.19, 0.06, cream, x, 0.53, 0.708, 0.025)
    box(satchel, 0.101, 0.081, 0.055, 0xc67929, x, 0.53, 0.743, 0.012)
    for (const z of [-0.47, 0.47]) rod(satchel, 0.05, 0.05, 0.035, silver, x, 0.925, z)
  }
  const cross = group(satchel),
    shield = group(satchel)
  rod(cross, 0.46, 0.46, 0.06, cream, 0, 0.913, 0, 32)
  for (const k of [0, 1])
    box(cross, 0.218, 0.07, 0.67, 0xe73123, 0, 0.96 + k * 0.002, 0, 0.03).rotation.y = (k * Math.PI) / 2
  const crest = new T.Shape()
  crest.moveTo(-0.43, 0.31)
  crest.lineTo(0, 0.46)
  crest.lineTo(0.43, 0.31)
  crest.bezierCurveTo(0.43, -0.19, 0.32, -0.32, 0, -0.5)
  crest.bezierCurveTo(-0.32, -0.32, -0.43, -0.19, -0.43, 0.31)
  const metal = new T.ExtrudeGeometry(crest, {
    depth: 0.037,
    bevelSize: 0.019,
    bevelThickness: 0.012,
    bevelSegments: 1,
  })
  for (const k of [0, 1]) {
    const face = mesh(shield, metal, k ? 0x2479d2 : cream, 0, 0.897 + k * 0.05, 0)
    face.rotation.x = -Math.PI / 2
    if (k) face.scale.set(0.74, 0.74, 1)
  }
  for (const k of [0, 1])
    box(
      shield,
      0.105,
      0.04,
      k ? 0.413 : 0.256,
      gold,
      k ? 0.062 : -0.129,
      1.017,
      k ? -0.008 : 0.069,
      0.02,
    ).rotation.y = k ? -0.65 : 0.74
  const red = mat('satchelRed', 0xde492e),
    blue = mat(sea, sea)
  return (g, time, inside, moving) => {
    const s = g.supply
    root.visible = !!s && !g.followUp && ['aim', 'charge'].includes(g.phase)
    if (!root.visible) return
    root.position.set(s.x, s.y + 0.017, s.z)
    const b = g.boats[g.turn]
    const d = Math.min(...g.boats.filter((o) => o.hp > 0).map((o) => bagClearance(o, s)))
    // As the bow arrives, fold the satchel into the buoy. A boat passing
    // beside the pickup leaves the marker floating safely above the deck.
    const fold = clamp((d - 1.09) / 0.58, 0, 1)
    const above = 1 - clamp((d - 0.97) / 0.48, 0, 1)
    const scale = moving ? fold : 1 - 0.3 * above
    satchel.visible = !inside && scale > 0.01
    satchel.scale.setScalar(scale)
    glow.material.color.setHex(inside ? 0x92eb68 : 0x26b495)
    satchel.rotation.y = -0.29 + 0.097 * Math.sin(time * 2.2)
    satchel.position.y =
      0.17 +
      0.114 * Math.sin(time * 3.2) +
      (moving ? 0 : above * (b.h + b.w * Math.sin((b.lid || 0) * RAD) + 0.56))
    cross.visible = s.kind === 'repair'
    shield.visible = !cross.visible
    shell.material = lid.material = cross.visible ? red : blue
  }
}
const buildWorldCase = worldCases({ group, mesh, box, rod, flat, shell, contact, mat, tex })
function boat(parent, b, teamPaint = false) {
  const base = group(parent),
    mount = group(base),
    g = group(mount)
  const { h, side, art: style } = b
  const theme = editions[b.skin]
  const heavy = style === 1, light = style === 2
  const { w, d, radius, trayWidth, outerWidth, twin } = caseShape(b, theme)
  if (!twin) g.rotation.y = (lidSide(b) * Math.PI) / 2
  const slot = b.teamSlot ?? side
  const palette = palettes[slot] ?? palettes[0]
  // In a custom room, keep the pilot's illustration and hardware but repaint
  // the entire case, including the lining visible from the overhead camera.
  const finish = teamPaint ? palette : theme
  const custom = buildWorldCase(g, b, finish)
  function assemble() {
    const rulers = b.guns.map((x, j) => {
      box(mount, RW + 0.118, 0.09, 0.19, custom?.pivot ?? 0xeab557, x, h + 0.024, lever(b).lip, 0.04)
      return makeRuler(mount, b, x, j, custom?.arm)
    })
    const clay = clayLayer(mount, outerWidth, b.d, custom?.radius ?? radius)
    return { base, g: mount, hull: g, rulers, clay, finish: custom?.finish }
  }
  if (custom) return assemble()
  const team = palette.base
  const color = finish?.base ?? (heavy ? 0xef8523 : light ? 0x148f77 : twin ? 0x784591 : team)
  const dark =
    finish?.shade ??
    (heavy ? 0x603127 : light ? 0x095959 : twin ? 0x482159 : palette.shade)
  const bright =
    finish?.trim ??
    (heavy ? 0xffc434 : light ? 0x61cdbc : twin ? 0xad73c5 : palette.trim)
  const enamel = mat('enamel' + color, color, { roughness: 0.29, metalness: 0.16 })
  const lining =
    finish?.inside ??
    (heavy ? 0xffdf93 : light ? 0xa6ead2 : twin ? 0xd1bce6 : palette.inside)
  const artMat = theme
    ? tex('edition' + b.skin + '/' + twin, () => art.editionPrint(b.skin, theme, twin), { roughness: 0.64 })
    : tex('lid' + style + '/' + slot, () => art.lid(style, slot, palette), { roughness: 0.51, metalness: 0.08 })
  function hardware(p, x, y, z, angle = 0) {
    const latch = group(p, x, y, z)
    latch.rotation.y = angle
    box(latch, 0.44, 0.27, 0.1, silver, 0, 0, 0, 0.04)
    box(latch, 0.29, 0.16, 0.035, 0x433e35, 0, -0.018, 0.051, 0.014)
    box(latch, 0.22, 0.115, 0.06, 0xdacdb1, 0, -0.01, 0.062, 0.018)
    box(latch, 0.46, 0.052, 0.116, cream, 0, 0.096, 0.01, 0.024)
  }
  function tray(p, width, r, half = 0) {
    if (theme) fittings(p, b.skin, b, width, d, half, { box, rod, group })
    shell(p, width - 0.04, d - 0.04, r, 0, 0.02, 0.134, enamel)
    flat(p, width - 0.19, d - 0.19, lining, 0, 0.18, 0, Math.max(0.035, r - 0.095))
    shell(p, width, d, r, 0.113, 0.105, h - 0.122, enamel)
    shell(p, width + 0.018, d + 0.018, r + 0.009, 0.073, h - 0.008, 0.04, teamPaint ? bright : silver)
    shell(p, width + 0.015, d + 0.015, r + 0.008, 0.048, h * 0.39, 0.055, !finish && style === 0 && !slot ? 0xf2782c : team)
    shell(p, width + 0.012, d + 0.012, r + 0.006, 0.053, 0.105, 0.056, dark)
    shell(p, width - 0.212, d - 0.212, Math.max(0.055, r - 0.104), 0.037, 0.19, h - 0.225, bright)
    if (heavy && theme?.art !== 10) {
      // Fold-out raised pencil rack runs down the side, clear of the ruler.
      box(p, width - 0.86, 0.23, 0.74, 0x813b24, 0, 0.32, 0.713, 0.095)
      box(p, width - 0.84, 0.07, 0.745, 0xffd94c, 0, 0.46, 0.713, 0.032)
      for (const k of [-1, 0, 1]) box(p, width - 1, 0.14, 0.083, 0xffb222, 0, 0.56, 0.714 + k * 0.31, 0.033)
      shell(p, width + 0.07, d + 0.07, r + 0.032, 0.076, 0.52, 0.106, dark)
      shell(p, width + 0.082, d + 0.082, r + 0.041, 0.054, 0.59, 0.04, silver)
      for (const j of [-1, 1])
        for (const k of [-1, 1]) {
          const x = j * (width / 2 - 0.24),
            z = k * (d / 2 - 0.24)
          box(p, 0.53, h + 0.025, 0.53, dark, x, h / 2 + 0.018, z, 0.099)
          box(p, 0.55, 0.077, 0.54, 0xe9a449, x, h + 0.014, z, 0.035)
          rod(p, 0.087, 0.087, 0.044, silver, x, h + 0.07, z)
          box(p, 0.11, 0.013, 0.019, dark, x, h + 0.096, z).rotation.y = 0.68
          box(p, 0.145, h * 0.84, 0.15, 0xeeb258, x * 0.66, h * 0.51, k * d * 0.5, 0.025)
        }
    }
  }
  function stubs(p, x, count, len) {
    const rack = group(p, x, 0.285, 0)
    for (let i = 0; i < count; i++) {
      const col = [0xf4b41e, 0x278b79, 0xeb5237, 0x306ec7][i]
      const stub = group(rack, (i - (count - 1) / 2) * 0.236, 0, -0.11 + i * 0.025)
      rod(stub, 0.108, 0.108, len, col, 0, 0, 0, 6).rotation.x = Math.PI / 2
      rod(stub, 0.024, 0.108, 0.25, 0xffd497, 0, 0, len / 2 + 0.123).rotation.x = Math.PI / 2
      rod(stub, 0.001, 0.029, 0.078, 0x383130, 0, 0, len / 2 + 0.285).rotation.x = Math.PI / 2
    }
    box(rack, count * 0.246 + 0.036, 0.035, 0.2, enamel, 0, 0.11, -0.17, 0.016)
  }
  if (twin) {
    for (let k of [-1, 1]) {
      const p = group(g, (k * w) / 4, 0, 0)
      tray(p, trayWidth, radius, k)
      flat(p, trayWidth - 0.35, d - 0.35, artMat, 0, 0.184, 0, 0.13)
      if (theme?.art !== 10 && theme?.art !== 11) stubs(p, 0.7 * k, 1, 3.54)
      hardware(p, (k * trayWidth) / 2, h * 0.55, 0, (k * Math.PI) / 2)
      rod(g, 0.114, 0.114, 0.7, silver, 0, h - 0.05, k * 0.88).rotation.x = Math.PI / 2
    }
    rod(g, 0.09, 0.09, 1.31, 0xecac47, 0, h - 0.04, 0).rotation.x = Math.PI / 2
  } else {
    tray(g, w, radius)
    // Hinged lid. The print is on the inner panel and stays visible when open.
    const hinge = group(g, 0, h, d * 0.5)
    hinge.rotation.x = -b.lid * RAD
    const cover = group(hinge, 0, 0, d * 0.5)
    shell(cover, w, d, radius, 0, -0.119, 0.125, enamel)
    shell(cover, w, d, radius, 0.065, 0, 0.106, enamel)
    shell(cover, w, d, radius, 0.05, 0.104, 0.026, teamPaint ? bright : silver)
    flat(cover, w - 0.16, d - 0.16, artMat, 0, 0.026, 0, Math.max(0.06, radius - 0.08)).rotation.z = Math.PI
    contact(g, 0, d * 0.5 + lidDepth(b) * 0.5, w, lidDepth(b), 0.013, 0.22)
    for (let k of [-1, 1]) {
      rod(g, 0.102, 0.102, 0.54, silver, k * w * 0.314, h + 0.026, d * 0.5).rotation.z = Math.PI / 2
      box(g, 0.42, 0.168, 0.076, silver, k * w * 0.314, h - 0.044, d * 0.5, 0.02)
      if (heavy) hardware(g, k * w * 0.31, h * 0.66, -d * 0.5, Math.PI)
    }
    if (!heavy) hardware(g, 0, h * 0.58, -d * 0.5, Math.PI)
    const rack = group(g, 0, 0, d * 0.31)
    rack.rotation.y = Math.PI / 2
    if (heavy) {
      rack.position.y = 0.335
      rack.position.z = 0.714
    }
    if (theme?.art !== 10) stubs(rack, 0, heavy ? 2 : 1, w * 0.69)
  }
  contact(g, 0, 0.03, w, d)
  return assemble()
}
function pencil(p, x, z, a, color, len = 4.3) {
  const g = group(p, x, 0.107, z)
  g.rotation.y = a
  const rodX = (r, t, h, m, px, s = 10) => {
    let o = rod(g, r, t, h, m, px, 0, 0, s)
    o.rotation.z = -Math.PI / 2
    return o
  }
  rodX(0.111, 0.111, len, color, 0, 6)
  rodX(0.006, 0.037, 0.134, 0x28252b, len / 2 + 0.412)
  rodX(0.035, 0.113, 0.36, 0xefbb71, len / 2 + 0.169, 6)
  rodX(0.118, 0.118, 0.29, silver, -len * 0.5 - 0.13)
  for (let j = 0; j < 3; j++) rodX(0.122, 0.122, 0.023, 0x776452, -len * 0.5 - 0.06 - j * 0.065)
  rodX(0.104, 0.104, 0.2, 0xde7466, -len * 0.5 - 0.35)
  box(g, len - 0.08, 0.022, 0.023, 0xffdf92, 0, 0.084, 0.053)
  for (let j = 0; j < 8; j++) box(g, 0.052, 0.01, 0.048, 0xb39146, 0.55 - j * 0.078, 0.1, 0)
  contact(g, 0, 0, len, 0.2, -0.09, 0.44)
}
function clip(p, x, z, a, color) {
  const g = group(p, x, 0.043, z)
  g.rotation.y = a
  const pts = [
    [-0.26, -0.124],
    [0.26, -0.124],
    [0.35, -0.06],
    [0.35, 0.064],
    [0.27, 0.124],
    [-0.29, 0.124],
    [-0.37, 0.05],
    [-0.34, -0.05],
    [-0.24, -0.063],
    [0.21, -0.063],
    [0.27, -0.018],
    [0.24, 0.061],
    [-0.19, 0.061],
  ]
  const path = new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(x, 0, z)))
  mesh(g, new T.TubeGeometry(path, 64, 0.024, 6, false), color, 0, 0, 0)
}
function book(p, x, z, a, kind) {
  const g = group(p, x, 0, z)
  g.rotation.y = a
  const col = [0x68b195, 0xe5dfbe, 0xc7884a][kind]
  const w = 4.38,
    d = 5.53
  box(g, w, 0.05, d, col, 0, 0.032, 0, 0.023)
  box(g, w - 0.06, 0.16, d - 0.08, 0xfbe6bd, 0, 0.123, 0, 0.04)
  box(g, w - 0.036, 0.015, d - 0.041, 0xcca67b, 0, 0.126, 0)
  box(g, w, 0.043, d, col, 0, 0.214, 0, 0.018)
  flat(
    g,
    w,
    d,
    tex('book' + kind, () => art.notebook(kind)),
    0,
    0.237,
    0,
  )
  contact(g, 0, 0, w, d)
  return g
}
function triangle(p, x, z, a) {
  const g = group(p, x, 0.06, z)
  g.rotation.y = a
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.lineTo(3.5, 0)
  s.lineTo(0, 2.5)
  s.closePath()
  const hole = new T.Path()
  hole.moveTo(0.48, 0.39)
  hole.lineTo(0.48, 1.67)
  hole.lineTo(2.24, 0.39)
  hole.closePath()
  s.holes.push(hole)
  const geo = new T.ExtrudeGeometry(s, {
    depth: 0.062,
    bevelSize: 0.018,
    bevelThickness: 0.016,
    bevelSegments: 2,
  })
  const t = mesh(g, geo, mat('set', 0x45afa2, { transparent: true, opacity: 0.66, roughness: 0.22 }), 0, 0, 0)
  t.rotation.x = -Math.PI / 2
  for (let i = 0; i < 64; i++)
    box(g, 0.011, 0.006, i % 5 ? 0.085 : 0.17, 0x125351, 0.12 + i * 0.05, 0.086, -0.09)
}
function desk(scene) {
  const g = group(scene)
  const plank = tex('wood', art.wood, { color: 0xe4d7d2, roughness: 0.69 })
  plank.map.wrapS = plank.map.wrapT = T.MirroredRepeatWrapping
  plank.map.repeat.set(6.45, 6.45)
  flat(g, 140, 93.33, plank, 0, 0, 0)
  flat(g, 23.04, 15.36, tex('sketches', art.sketches, { transparent: true, opacity: 0.14, depthWrite: false }), 0, 0.006, 0)
  book(g, -8.21, -5.44, 0.28, 2)
  book(g, -8.26, -5.68, 0.34, 0).position.y = 0.26
  book(g, 8.97, 4.36, -0.34, 2)
  book(g, 8.4, 4.25, -0.28, 1).position.y = 0.258
  book(g, 8.04, -7.61, -0.27, 1)
  triangle(g, 7.74, 0.35, 0.37)
  pencil(g, -7.62, 1.19, -1.1, 0xffaf0b, 4.55)
  pencil(g, -8.02, 1.95, -1.19, 0x178072, 4.18)
  pencil(g, 6.64, -5.56, 2.92, 0xc93c25, 4.24)
  pencil(g, 7.09, 4.9, 1.17, 0x19498e, 3.87)
  clip(g, -4.96, -3.37, -0.32, silver)
  clip(g, -5.37, -2.94, 0.69, 0xc3371f)
  clip(g, 5.56, 2.98, -0.84, 0x27618b)
  clip(g, 6.14, 3.18, 0.3, silver)
  // Pencil shavings and graphite flecks
  const f = art.random(12)
  for (let i = 0; i < 6; i++) {
    const x = -6.18 + f() * 0.72,
      z = 3.44 + f() * 0.96
    const sh = group(g, x, 0.045, z)
    sh.rotation.y = f() * 6
    const r = 0.12 + f() * 0.16
    for (const [w, h, col] of [
      [0.54, 0.97, 0xeab071],
      [0.97, 1.13, i % 2 ? 0x1d7571 : 0xf7a311],
    ]) {
      const curl = mesh(
        sh,
        new T.RingGeometry(w * r, h * r, 14, 1, 0, 1.96),
        mat('shav' + col, col, { side: T.DoubleSide }),
        0,
        0,
        0,
      )
      curl.rotation.x = -1.19
    }
    box(g, 0.034, 0.025, 0.056, 0x4e3426, x + f() * 0.46, 0.02, z)
  }
  g.scale.setScalar(1.79)
  return g
}
function marker(p, b) {
  const activeRing = group(p, lidSide(b) * lidDepth(b) * 0.5, 0.054, 0),
    rad = Math.hypot(b.w + lidDepth(b), b.d) * 0.5 + 0.18
  const m = new T.MeshBasicMaterial({ color: 0xfff4cf, transparent: true, opacity: 0.94, side: T.DoubleSide })
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16
    if (i === 7 || i === 8) continue
    const arc = mesh(
      activeRing,
      new T.RingGeometry(rad - 0.047, rad + 0.047, 10, 1, a + 0.028, 0.138),
      m,
      0,
      0,
      0,
      false,
    )
    arc.rotation.x = -Math.PI * 0.5
  }
  const arrows = group(activeRing, b.guns[0], 0.02, -rad - 0.1)
  const arrow = new T.Shape()
  arrow.moveTo(-0.35, 0)
  arrow.lineTo(0, 0.22)
  arrow.lineTo(0.35, 0)
  arrow.lineTo(0.35, 0.13)
  arrow.lineTo(0, 0.38)
  arrow.lineTo(-0.35, 0.13)
  for (let i = 0; i < 2; i++) {
    const obj = mesh(arrows, new T.ShapeGeometry(arrow), m, 0, 0, -i * 0.32, false)
    obj.rotation.x = -Math.PI / 2
  }
  arrows.scale.setScalar(1.48)
  return { activeRing, arrows }
}
function impactLines(scene) {
  const g = group(scene)
  const ink = new T.MeshBasicMaterial({
    color: 0xfff2b8,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  const rays = new T.BufferGeometry(),
    pts = []
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      s = Math.sin(a),
      c = Math.cos(a),
      r = j % 2 ? 0.7 : 1
    pts.push(
      c * 0.43 - s * 0.04,
      s * 0.43 + c * 0.04,
      0,
      c * r,
      s * r,
      0,
      c * 0.43 + s * 0.04,
      s * 0.43 - c * 0.04,
      0,
    )
  }
  rays.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  mesh(g, rays, ink, 0, 0, 0, false)
  return (f, cam) => {
    const t = f?.result ? (f.elapsed - f.impactTime) / 0.36 : 1
    g.visible = t < 1 && f?.result?.damage > 12
    if (!g.visible) return
    g.position.copy(f.result.hit)
    g.position.y += 0.14
    g.quaternion.copy(cam.quaternion)
    g.scale.setScalar((0.22 + Math.sqrt(t)) * clamp(f.result.damage / 42, 0.3, 1.2))
    ink.opacity = 1 - t * t
  }
}
function particles(scene) {
  const seed = art.random(9154)
  const bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 54)
  const sparks = Array.from({ length: 54 }, (_, i) => {
    const a = i * 2.4,
      r = 2.2 + seed() * 5
    bits.setColorAt(i, new T.Color([0xffef91, 0xffb21d, 0xfffce4, 0xff672d, 0xfff6d1, 0x68c8ff][i % 6]))
    return { x: r * Math.cos(a), y: 3.3 + seed() * 5, z: r * Math.sin(a), s: 0.08 + seed() * 0.095 }
  })
  bits.frustumCulled = false
  scene.add(bits)
  const obj = new T.Object3D()
  const pulse = mesh(
    scene,
    new T.RingGeometry(0.948, 1, 80),
    new T.MeshBasicMaterial({ color: 0xffe692, transparent: true, depthWrite: false, side: T.DoubleSide }),
    0,
    0,
    0,
    false,
  )
  pulse.rotation.x = -Math.PI / 2
  return (f) => {
    const t = f?.result ? f.elapsed - f.impactTime : 2
    const d = f?.result?.damage || 0
    bits.visible = t < 0.83 && d > 5
    pulse.visible = t < 0.45 && f.result.part !== 'cover' && f.result.part !== 'gap'
    if (!pulse.visible && !bits.visible) return
    const p = f.result.hit,
      scale = clamp(0.18 + d * 0.019, 0.2, 1.2)
    bits.count = Math.min(54, Math.round(d * 1.12))
    for (let i = 0; i < bits.count; i++) {
      const s = sparks[i],
        size = s.s * scale * Math.max(0, 1 - (t / 0.83) ** 2)
      obj.position.set(
        p.x + t * s.x * scale,
        Math.max(0.03, p.y + t * (s.y * scale - 11 * t)),
        p.z + t * s.z * scale,
      )
      obj.rotation.set(i + t * 17, i * 0.47 + t * 7, t * 14)
      obj.scale.set(size * 1.9, size, 0.5 * size)
      obj.updateMatrix()
      bits.setMatrixAt(i, obj.matrix)
    }
    bits.instanceMatrix.needsUpdate = true
    pulse.position.set(p.x, (f.result.part === 'desk' ? p.y : f.target.y) + 0.052, p.z)
    pulse.scale.setScalar(0.56 + Math.sqrt(t) * scale * 5)
    pulse.material.opacity = Math.max(0, 1 - t / 0.45) * Math.min(0.95, 0.55 + scale)
  }
}
function previewGhost(parent, b) {
  const copy = boat(parent, b)
  // Draw through the stationary tin, so a small change of lever is still visible.
  const material = new T.MeshBasicMaterial({
    color: 0x19ef85,
    transparent: true,
    opacity: 0.33,
    depthWrite: false,
    depthTest: false,
  })
  copy.g.traverse((o) => {
    if (!o.isMesh) return
    if (o.material.transparent) o.visible = false
    o.castShadow = o.receiveShadow = false
    o.material = material
    o.renderOrder = 8
  })
  const highlight = new T.MeshBasicMaterial({
    color: 0xacfadb,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    depthTest: false,
  })
  const ticks = copy.rulers.map(({ r }, j) => {
    const arm = lever(b, j),
      lines = group(r)
    for (let n = 0; n < 21; n++) {
      const tick = box(
        lines,
        n % 5 ? 0.142 : 0.34,
        0.02,
        0.026,
        highlight,
        -0.32 + (n % 5 ? 0.071 : 0.17),
        0.06,
        (n / 20 - 0.5) * (arm.length - 0.19),
      )
      tick.renderOrder = 10
      tick.castShadow = false
    }
    for (let k of [-1, 1]) {
      const border = box(lines, 0.034, 0.023, arm.length, highlight, (k * RW) / 2, 0.07, 0)
      border.renderOrder = 10
      border.castShadow = false
    }
    return lines
  })
  return (action) => {
    copy.base.visible = action?.side === b.side && (action.mode !== 'aim' || action.cost > 0)
    if (!copy.base.visible) return
    const { pose, mode, issue, gun } = action
    const ruler = mode === 'ruler'
    copy.base.position.set(pose.x, pose.y, pose.z)
    copy.base.rotation.set(pose.grade, pose.angle - Math.PI / 2, pose.bank, 'YXZ')
    material.color.set(issue ? 0xff251f : 0x12f680)
    material.opacity = ruler ? 0.56 : 0.32
    highlight.color.set(issue ? 0xffbbb2 : 0xd2ffcf)
    copy.g.children.forEach((o) => (o.visible = !ruler))
    copy.rulers.forEach(({ r, fulcrum, erasers, adjust, support }, j) => {
      fulcrum.visible = !pose.disabled.includes(j) && (!ruler || gun === j)
      const arm = lever(pose, j)
      adjust(arm)
      support.visible = fulcrum.visible
      r.position.z = arm.center
      fulcrum.rotation.x = arm.tilt
      ticks[j].visible = true
      erasers.forEach((e, i) => {
        e.visible = i === pose.loads[j]
        if (e.visible) e.position.set(0, loadHeight(pose, j), arm.seat - arm.center)
      })
    })
  }
}
export class Board {
  constructor(canvas) {
    const renderer = (this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: false,
    }))
    this.sketch = new Sketch(renderer)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate = false
    const scene = (this.scene = new T.Scene())
    scene.background = this.woodBackground = new T.Color(0xa67243)
    scene.add(new T.HemisphereLight(0xd0deff, 0xffb47f, 1.24))
    const sun = this.sun = new T.DirectionalLight(0xffe0b4, 3.36)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.012
    scene.add(sun)
    const bounce = new T.DirectionalLight(0xc4d9ff, 0.62)
    bounce.position.set(3, 4, 5)
    scene.add(bounce)
    this.camera = new T.PerspectiveCamera(30, 1, 0.1, 80)
    this.desk = desk(scene)
    this.scenery = scenery(scene, this.desk, { group, box, rod, flat, mesh, book })
    this.satchel = supplies(scene)
    this.mist = seaMist(scene)
    this.status = []
    this.balls = AMMO.map((a, i) => (a.spread || [0]).map((_, j) => rubber(scene, i, j)))
    this.balls.flat().forEach((ball) => (ball.visible = false))
    this.imagine = imagination(scene, { box, rod, mesh })
    this.comic = comic(scene)
    this.flash = impactLines(scene)
    this.particles = particles(scene)
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.high = 0
    this.top = false
    this.objects = group(scene)
    this.resize()
  }
  reset(g) {
    const map = mapFor(g)
    this.arenaScale = map.arena ? map.scale : 1
    lightTable(this.sun, this.arenaScale)
    this.scope = false
    this.scopeCenter = null
    this.scene.background = this.woodBackground
    this.scene.fog = null
    this.animateScenery = this.scenery(map, g.props)
    this.voyage = this.ghost = null
    this.focus = this.vis = undefined
    this.locked = false
    this.models?.forEach((m) => m.ink.dispose())
    this.objects.traverse((o) => {
      if (
        o.geometry &&
        (o.geometry.type === 'RingGeometry' || o.geometry.type === 'ShapeGeometry') &&
        o.material.isMeshBasicMaterial
      )
        o.geometry.dispose()
      if (o.material?.isMeshBasicMaterial && !o.material.map) o.material.dispose()
    })
    this.objects.clear()
    this.status.forEach((draw) => draw(null))
    this.imagine.reset()
    while (this.status.length < g.boats.length) this.status.push(effectsForBoat(this.scene))
    this.models = g.boats.map((b) => {
      const m = boat(this.objects, b, g.local)
      m.ink = inkLayer(m)
      return { ...m, ghost: previewGhost(this.objects, b), ...marker(m.base, b) }
    })
    this.balls.flat().forEach((ball) => (ball.visible = false))
    this.shadows()
  }
  shadows() {
    this.renderer.shadowMap.needsUpdate = true
  }
  resize() {
    const w = (this.w = innerWidth),
      h = (this.h = innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75, Math.sqrt(2550000 / w / h)))
    this.renderer.setSize(w, h, false)
    this.focus = this.vis = undefined
    this.camera.aspect = w / h
    this.shadows()
  }
  screen(v) {
    const t = new T.Vector3(v.x, v.y || 0, v.z).project(this.camera)
    return { x: ((1 + t.x) * this.w) / 2, y: ((1 - t.y) * this.h) / 2 }
  }
  travel(action, g) {
    const survey = moveSurvey(g, action)
    if (this.reduced || action.mode === 'ruler' || action.effort < 0.035 || (this.scope && action.mode === 'aim')) {
      survey?.()
      return
    }
    this.voyage = {
      ...action,
      survey,
      age: 0,
      duration:
        action.mode === 'move'
          ? 0.76 + Math.min(0.58, action.effort * 0.128)
          : Math.min(0.63, 0.16 + action.effort * 0.14),
    }
  }
  hitTest(side, x, y) {
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (x / this.w) * 2 - 1, y: 1 - (y / this.h) * 2 }, this.camera)
    const hit = ray.intersectObject(this.models[side].g, true).find(({ object }) => {
      // The contact shadows extend beyond the box, but should not intercept desk taps.
      if (object.material.transparent) return false
      for (let o = object; o; o = o.parent) if (!o.visible) return false
      return true
    })
    if (!hit) return null
    for (let obj = hit.object; obj; obj = obj.parent)
      if (obj.userData.gun !== undefined) return { point: hit.point, gun: obj.userData.gun }
    return { point: hit.point }
  }
  previewStage(width, height, side) {
    if (!this.previewRenderer) {
      this.previewRenderer = new T.WebGLRenderer({ antialias: false, alpha: true })
      this.previewSketch = new Sketch(this.previewRenderer)
      this.previewRenderer.shadowMap.enabled = true
      this.previewRenderer.shadowMap.type = T.PCFSoftShadowMap
    }
    this.previewRenderer.setSize(width, height, false)
    const scene = new T.Scene()
    scene.add(new T.HemisphereLight(0xd0deff, 0xffb47f, 1.48))
    const sun = new T.DirectionalLight(0xffe0b4, 3.36)
    sun.position.set(side ? 13 : -13, 17, side ? 12 : -12)
    sun.castShadow = true
    sun.shadow.normalBias = 0.009
    scene.add(sun)
    const rim = new T.DirectionalLight(0xc4d9ff, 0.62)
    rim.position.set(3, 4, 5)
    scene.add(rim)
    return { scene, sun, canvas: this.previewRenderer.domElement }
  }
  preview(spec, side, ammo = 0, skin = -1, teamPaint = false) {
    const { scene, sun, canvas } = this.previewStage(460, 312, side)
    const camera = new T.OrthographicCamera(-4.08, 4.08, 2.77, -2.77, 0.1, 48)
    if (spec) {
      const mid = lidSide({ side }) * lidDepth(spec) * 0.5
      camera.position.set(mid + (side ? -13 : 13), 15, side ? -5 : 5)
      camera.lookAt(mid, 0.63, -0.48)
      const model = boat(scene, { ...spec, side, skin, loads: spec.guns.map(() => ammo) }, teamPaint)
      // Fit the actual raised lid, tools and launcher in camera space. Exclude
      // invisible ammo and the oversized transparent contact shadow plane.
      const bounds = new T.Box3(), part = new T.Box3(), toCamera = new T.Matrix4()
      camera.updateMatrixWorld()
      model.base.updateMatrixWorld()
      model.base.traverseVisible((o) => {
        if (!o.isMesh || o.material.transparent) return
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        toCamera.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
        bounds.union(part.copy(o.geometry.boundingBox).applyMatrix4(toCamera))
      })
      const center = bounds.getCenter(new T.Vector3()), size = bounds.getSize(new T.Vector3())
      camera.translateX(center.x)
      camera.translateY(center.y)
      camera.zoom = 0.9 * Math.min(8.16 / size.x, 5.54 / size.y)
      camera.updateProjectionMatrix()
    } else {
      const model = rubber(scene, ammo)
      model.rotation.y = -0.41
      model.scale.setScalar(AMMO[ammo].model === 'brick' ? 3.46 : 4.15)
      camera.position.set(2, 18, 9)
      camera.lookAt(0, 0, 0)
    }
    this.previewSketch.render(scene, camera)
    sun.shadow.dispose()
    return canvas.toDataURL()
  }
  inspectCase(spec) {
    const { scene, sun, canvas } = this.previewStage(1152, 768, 0)
    sun.shadow.mapSize.set(1024, 1024)
    const camera = new T.PerspectiveCamera(28, 1.5, 0.1, 110)
    const model = boat(scene, spec)
    const offset = lidSide(spec) * lidDepth(spec) * 0.5
    model.base.position.x = -offset
    const wood = tex('wood', art.wood, { color: 0xe4d7d2, roughness: 0.69 })
    flat(scene, 140, 93.33, wood, 0, 0, 0)
    const center = new T.Vector3(0, spec.h, -0.43)
    // Orbit a stationary model. Sun, contact shadows and surface grain stay put.
    const radius = spec.d * 2.43 + 2.15
    function orbit(yaw, tilt) {
      camera.position.setFromSphericalCoords(radius, tilt, yaw - Math.PI / 2).add(center)
      camera.lookAt(center)
    }
    return {
      canvas,
      draw: (yaw, tilt) => {
        orbit(yaw, tilt)
        this.previewSketch.render(scene, camera)
      },
      dispose: () => sun.shadow.dispose(),
    }
  }
  pick(x, y, height = 0) {
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (x / this.w) * 2 - 1, y: 1 - (y / this.h) * 2 }, this.camera)
    return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -height), new T.Vector3())
  }
  displayState(g) {
    if (this.voyage) {
      const { age, duration, side, from, pose } = this.voyage
      const k = clamp((age / duration - 0.06) / 0.88, 0, 1),
        u = k * k * (3 - 2 * k)
      this.voyage.survey?.(u)
      const display = { ...pose }
      for (const key of ['x', 'z', 'angle']) display[key] = from[key] + u * (pose[key] - from[key])
      if (this.voyage.orbit) {
        const { x, z, r, a, delta } = this.voyage.orbit
        display.x = x + r * Math.cos(a + delta * u)
        display.z = z + r * Math.sin(a + delta * u)
      }
      seatBoat(display, mapFor(g))
      g = { ...g, boats: g.boats.map((b, i) => (side === i ? display : b)) }
    }
    return g
  }
  frame(g, dt, time, flight, kick = 0, impact = 0) {
    const cam = this.camera,
      w = this.w,
      h = this.h
    if (!this.locked) this.high += ((this.top ? 1 : 0) - this.high) * (1 - Math.exp(-dt * 9))
    const high = this.high,
      elev = 0.808 + high * 0.69,
      portrait = w / h < 1.18
    const map = mapFor(g), arena = !!map.arena, scoped = arena && this.scope && !flight
    const yaw = (this.yaw = portrait && !this.home ? (arena ? -Math.PI / 2 : -1.115) : (map.cameraYaw ?? 0)),
      dist = 40 * this.arenaScale
    const mid = g.boats.map(silhouette)
    const chartView = homeChart(g)
    this.mist(chartView, time, this.reduced)
    const shown = (i) => detected(g, g.boats[i]) && boatVisible(g.boats[i], flight)
    const live = mid.filter((_, i) => shown(i))
    const xs = live.map((o) => o.x),
      zs = live.map((o) => o.z)
    const focus = new T.Vector3(
      (Math.max(...xs) + Math.min(...xs)) / 2,
      0.35,
      (Math.max(...zs) + Math.min(...zs)) / 2 + 0.22,
    )
    if (arena) focus.multiplyScalar(chartView ? 0 : 1 - high)
    const axis = new T.Vector3(Math.sin(yaw) * Math.cos(elev), Math.sin(elev), Math.cos(yaw) * Math.cos(elev))
    cam.position.copy(focus).addScaledVector(axis, dist)
    cam.lookAt(focus)
    cam.updateMatrixWorld()
    const breadth = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
    let visibleH = Math.max(
      11 + high * 1.55,
      Math.min(14.6, breadth) + high * 2.4,
      ((portrait ? 12.8 : Math.min(25.9, breadth + 6.96)) * h) / w,
    )
    const phone = portrait && w <= 690
    const verticalPadding = phone ? h / Math.max(h * 0.205, h * 0.5 - 186) : 0
    const bounds = g.boats.map((b, i) => {
      const points = []
      for (const k of [-1, 1])
        for (const j of [-1, 1]) {
          const v = point(mid[i], k * mid[i].w * 0.5, j * mid[i].d * 0.5)
          const y = b.y + b.h + (k === lidSide(b) ? b.w * Math.sin(b.lid * RAD) : 0)
          points.push({ ...v, y }, { ...v, y: k === lidSide(b) && b.lid !== null ? y - 0.1 : b.y })
        }
      return points
    })
    for (const p of bounds.filter((_, i) => shown(i)).flat()) {
      const v = new T.Vector3(p.x, p.y, p.z).applyMatrix4(cam.matrixWorldInverse)
      visibleH = Math.max(
        visibleH,
        (dist / -v.z) *
          Math.max(
            (Math.abs(v.x) * 2.19 * h) / w,
            Math.abs(v.y) * Math.max(verticalPadding, v.y > 0 ? 2.81 : 2.98),
          ),
      )
    }
    // Reserve space above the control strip for the whole buoy. Keep the
    // framing through the shot, even after commitPosition consumes the drop.
    if (this.turnStart !== g.start) {
      this.turnStart = g.start
      this.frameDrop = g.supply
    }
    if (this.frameDrop && g.boats.length > 2) {
      const s = this.frameDrop
      const v = new T.Vector3(s.x, s.y, s.z).applyMatrix4(cam.matrixWorldInverse)
      const space = Math.max(h * 0.2, h * 0.5 - (phone ? 147 : h < 520 ? 85 : 123))
      visibleH = Math.max(
        visibleH,
        (dist / -v.z) * h * Math.max(((Math.abs(v.x) + 1.35) * 2.1) / w, (-v.y + 1.1) / space),
      )
    }
    if (g.ground?.exit !== undefined) visibleH *= 1.19
    // In the world trial the normal view fits the live fleet. Top view
    // zooms out to the entire printed chart including its measured border.
    if (arena) {
      const across = portrait ? 19.1 : 29
      const along = portrait ? 29 : 19.1
      const chart = 1.19 * map.scale * Math.max(along, across * h / w)
      // A camera framed on the hidden fleet would betray its position.
      visibleH = chartView ? chart * (.86 + .14 * high) : Math.max(visibleH, Math.min(32, chart), chart * high)
    }
    if (!portrait && h <= 560) visibleH *= 1.065
    if (this.home) {
      focus.set(0, 0.56, 0)
      visibleH = Math.max(11.6, (18 * h) / w)
      if (w / h < 1.12) {
        focus.set(3.7, 0.4, 4)
        visibleH = Math.max(16, (12 * h) / w)
      }
    }
    // Track the airborne eraser on selected shots. Keep the base framing
    // separate so returning to it never depends on the frame rate.
    const t =
      flight?.result?.fall && flight.stop !== undefined
        ? 0.17 - flight.stop + flight.sinkAge
        : (flight?.fxAge ?? 2)
    const amplitude = !this.reduced && t < 0.32 ? (flight.result?.fall ? 0.225 : 0.136) * Math.exp(-t * 9) : 0
    const zoom = (this.zoom = closeup(flight))
    const blend = 1 - Math.exp(-dt * 8)
    if (!this.locked || !this.focus) {
      if (!this.focus) this.focus = focus.clone()
      else this.focus.lerp(focus, blend)
      this.vis = this.vis === undefined ? visibleH : this.vis + (visibleH - this.vis) * blend
    }
    cam.position.copy(this.focus)
    if (zoom) {
      const p = flight.result?.hit || flight.relay?.body.position || flight.ball.position,
        b = flight.target
      const follow = flight.result?.fall || flight.sinking ? 0.18 : 0.55
      cam.position.lerp(
        new T.Vector3(b.x + (p.x - b.x) * follow, Math.max(0.68, p.y * 0.7), b.z + (p.z - b.z) * follow),
        zoom * 0.8,
      )
    }
    cam.position.addScaledVector(axis, dist)
    cam.position.x += Math.sin(t * 109 + 0.94) * amplitude
    cam.position.y += Math.sin(t * 83 - 1) * amplitude
    cam.position.z += Math.cos(t * 134) * amplitude * 0.6
    cam.updateMatrixWorld()
    cam.near = arena ? Math.max(0.1, this.arenaScale * 0.5) : 0.1
    cam.far = 80 * this.arenaScale
    cam.fov = (2 * Math.atan((this.vis * (1 - zoom * 0.325)) / (dist * 2)) * 180) / Math.PI
    if (phone) cam.setViewOffset(w, h, 0, h <= 700 ? 40 : 31, w, h)
    else if (cam.view?.enabled) cam.clearViewOffset()
    cam.updateProjectionMatrix()
    this.moving =
      !this.locked && (Math.abs(visibleH - this.vis) > 0.01 || focus.distanceTo(this.focus) > 0.015)
    const actor = g.boats[g.turn]
    const sight = scoped && this.ghost?.mode === 'aim' ? this.ghost.pose : actor
    if (scoped) {
      this.scopeCenter = sightCamera(cam, sight, g.gun, w, h, map)
      this.scene.background = this.sky ??= atlasSky()
      this.sky.repeat.x = Math.min(1, w / h / 2.5)
      this.sky.offset.x = (1 - this.sky.repeat.x) * (0.5 - 0.34 * Math.sin(sight.angle))
      this.scene.fog = this.haze ??= new T.Fog(0xffedcc, 127, 186)
    } else if (this.scopeCenter) {
      this.scopeCenter = null
      this.scene.background = this.woodBackground
      this.scene.fog = null
    }
    const previewPose = this.ghost?.mode === 'move' && !this.ghost.issue ? this.ghost.pose : actor
    this.pickup =
      !g.followUp && ['aim', 'charge'].includes(g.phase) && inSupply(g, previewPose) ? g.supply.kind : null
    this.models.forEach((m, i) => {
      const current = g.turn === i,
        b = scoped && current ? sight : g.boats[i]
      if (!detected(g, b)) {
        m.base.visible = false
        m.ghost(null)
        this.imagine(b, null, null, time, true)
        this.status[i](null)
        return
      }
      const victim = flight?.result?.victim === i
      const r = victim ? flight.result : flight?.result?.others?.find((o) => o.victim === i)
      const effectAge = r ? flight.elapsed - flight.impactTime - (flight.fallen ? 0.82 : 0) : 0
      const preview = current ? this.pickup : null
      this.status[i](
        preview ? previewPose : b,
        preview,
        r,
        effectAge,
        this.reduced,
        g.shieldTime,
        flight,
        current && !flight,
      )
      m.ink.update(b.ink, dt, this.reduced, time)

      m.base.visible = !this.imagine(b, this.voyage, flight, time, this.reduced, g.local, m.finish) && shown(i)
      m.clay(b, this.voyage, time, this.reduced)
      m.ghost(scoped ? null : this.ghost)
      m.base.position.set(b.x, b.y, b.z)
      m.base.rotation.set(b.grade, b.angle - Math.PI * 0.5, b.bank, 'YXZ')
      const recoil = current ? kick : 0,
        dmg = r?.damage
      m.g.position.z = 0.11 * recoil + (dmg ? 0.22 : 0) * impact
      m.g.rotation.x = 0.028 * recoil + (dmg ? 0.065 : 0) * impact
      m.activeRing.visible =
        !scoped && !this.ghost && !this.voyage && !this.home && current && g.phase !== 'flight' && g.phase !== 'over'
      const gun = current ? g.gun : 0
      m.arrows.position.x = b.guns[gun] - m.activeRing.position.x
      const armTip = lever(b, gun)
      m.arrows.position.y = armTip.pivotY + armTip.outside * Math.sin(armTip.tilt)
      m.arrows.position.z =
        armTip.lip - armTip.outside * Math.cos(armTip.tilt) - 0.69 - 0.08 * Math.sin(time * 4.4)
      const bounce = flight?.rabbit
      const pose = this.reduced ? b
        : bounce?.first.victim === i && !r?.retracted
          ? rulerPose(b, bounce.first, flight.elapsed - bounce.time)
          : rulerPose(b, r, effectAge)
      m.rulers.forEach(({ r, fulcrum, erasers, adjust, support }, j) => {
        const arm = lever(pose, j)
        adjust(arm)
        const fire = current && j === g.gun
        const tipped = victim && flight?.fallen && !flight.result.rescued && flight.result.index === j
        support.visible = !b.disabled.includes(j)
        fulcrum.visible = !!tipped || support.visible
        if (tipped) {
          fulcrum.updateWorldMatrix(true, false)
          const inv = fulcrum.matrixWorld.clone().invert()
          r.position.copy(flight.fallen.position).applyMatrix4(inv)
          // Convert Cannon's public components before Three reads its private fields.
          r.quaternion
            .copy(flight.fallen.quaternion)
            .premultiply(new T.Quaternion().setFromRotationMatrix(inv))
        } else {
          r.position.set(0, 0, arm.center)
          r.rotation.set(0, 0, 0)
          const hit = victim && flight.result.index === j
          fulcrum.rotation.set(
            arm.tilt + (fire ? kick * (arm.lift - arm.tilt) : 0) - (hit ? 0.18 * impact : 0),
            0,
            hit ? 0.12 * impact : 0,
          )
        }
        erasers.forEach((eraser, i) => {
          eraser.visible = i === b.loads[j] && !tipped && (!current || j > g.gun || (fire && !flight))
          if (eraser.visible) eraser.position.set(0, loadHeight(b, j), arm.seat - arm.center)
        })
      })
    })
    this.balls.forEach((list, i) =>
      list.forEach((ball, j) => {
        const body = i === flight?.ammo && flight.balls[j]
        ball.visible =
          !!body &&
          (!chartView || actor.teamSlot === 0 || inView(g, body.position)) &&
          flight.relay?.ball !== body &&
          !(flight.sinkAge > 0.35) &&
          !(flight.result?.part === 'desk' && flight.elapsed - flight.impactTime > 0.08)
        if (ball.visible) {
          ball.position.copy(body.position)
          ball.quaternion.copy(body.quaternion)
        }
      }),
    )
    this.satchel(g, this.reduced ? 0 : time, this.pickup, !!this.voyage)
    if (this.animateScenery(flight, g, this.reduced ? 0 : time, this.reduced)) {
      this.moving = true
      this.shadows()
    }
    const visibleHit = impactVisible(g, flight?.result)
    this.comic(this.reduced || !visibleHit ? null : flight, cam)
    this.flash(visibleHit ? flight : null, cam)
    const hop = flight?.rabbit
    this.particles(
      this.reduced || !visibleHit
        ? null
        : hop && !flight.result
          ? {
              result: hop.first,
              impactTime: hop.time,
              elapsed: flight.elapsed,
              target: g.boats[hop.first.victim],
            }
          : flight,
    )
    const guide = document.getElementById('guide')
    const a = this.ghost
    const move = a?.mode === 'move' && a.effort > 0.08 && detected(g, actor)
    guide.style.display = move ? 'block' : 'none'
    guide.classList.toggle('denied', !!a?.issue)
    if (move) {
      const from = this.screen({ ...a.from, y: a.from.y + 1.15 })
      const to = this.screen({ ...a.pose, y: a.pose.y + 1.15 })
      guide.querySelector('path').setAttribute('d', 'M' + from.x + ',' + from.y + ' L' + to.x + ',' + to.y)
    }
    this.sketch.render(this.scene, cam, arena ? (scoped ? 100 : dist) : 0, !arena && !map.gap)
    return bounds.map((points, i) => {
      const ps = points.map((p) => this.screen(p))
      // Keep labels clear of the playable end of each ruler and aim arrows.
      if (g.local) this.models[i].rulers.forEach(({ r, fulcrum }, j) => {
        if (!fulcrum.visible) return
        const tip = -lever(g.boats[i], j).length / 2 - (i === g.turn && g.gun === j ? 1.3 : 0)
        for (const x of [-RW / 2, RW / 2])
          ps.push(this.screen(new T.Vector3(x, 0, tip).applyMatrix4(r.matrixWorld)))
      })
      return {
        x: this.screen(mid[i]).x,
        leftEdge: Math.min(...ps.map((p) => p.x)),
        rightEdge: Math.max(...ps.map((p) => p.x)),
        y: Math.min(...ps.map((p) => p.y)),
        bottom: Math.max(...ps.map((p) => p.y)),
      }
    })
  }
}
