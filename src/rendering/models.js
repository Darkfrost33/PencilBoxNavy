import * as T from 'three'
import palettes from '../../data/palettes.json' with { type: 'json' }
import { editions, fittings } from '../editions.js'
import { caseShape, clayLayer } from '../case-shape.js'
import { worldCases } from '../world-cases.js'
import { AMMO } from '../roster.js'
import * as art from '../art.js'
import { RW, lidSide, loadHeight, RAD, lever, lidDepth } from '../game.js'
import { mat, tex, group, mesh, box, rod, flat, shell, contact, cream, silver, shapes } from './primitives.js'

export function rubber(p, index, pellet = null) {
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

const buildWorldCase = worldCases({ group, mesh, box, rod, flat, shell, contact, mat, tex })
export function boat(parent, b, teamPaint = false) {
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

export function previewGhost(parent, b) {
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
