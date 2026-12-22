import * as T from 'three'
import { paint, random } from './art.js'
import { arenaRadius, deskGrid } from './grounds.js'

const tau = Math.PI * 2
const cream = '#fff3c6'

function fill(c, color, path) {
  c.fillStyle = color
  c.fill(new Path2D(path))
}
function disc(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}

// Enamel inset on a rotating, fixed whirlpool token. The crescents are
// deliberately continuous to distinguish it from a broken sonar return.
export function whirlpoolFace() {
  return paint(256, 256, (c) => {
    c.translate(128, 128)
    disc(c, 0, 0, 128, '#164364')
    disc(c, 0, 0, 119, '#3689bf')
    disc(c, 0, 0, 87, '#136199')
    for (let i = 0; i < 5; i++) {
      fill(c, '#d9fff8', 'M-110 -29Q-26 -173 101 -60Q23 -94 -52 -41L-41 -66Q-82 -66 -110 -29')
      fill(c, '#6fe3eb', 'M-60 -4Q6 -107 78 -24Q-13 -52 -60 -4')
      disc(c, -90, -24, 5.5, cream)
      c.rotate(tau / 5)
    }
    disc(c, 0, 0, 23, '#123763')
    disc(c, -8, -8, 6, '#51cadb')
  })
}

// A quiet tournament watermark printed below the grid and the fog.
function regattaSeal(c) {
  c.save()
  c.scale(.13, .13)
  const ink = '#12527a'
  c.globalAlpha = .16
  fill(c, ink, 'M-57 -15L-18 -6L6 -46L28 -7L58 -16L30 21L-29 21ZM-42 -7L-7 13L-17 1ZM1 -27L-9 -5L1 1ZM13 13L42 -6L24 0Z')
  fill(c, ink, 'M-49 26Q-29 32 -9 26Q1 23 12 26Q30 31 49 26Q31 38 10 33Q1 30 -10 33Q-29 38 -49 26Z')
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    for (let i = 0; i < 9; i++) {
      c.rotate(.185)
      fill(c, ink, 'M-8 62Q-3 53 9 54Q3 62 -8 62M-8 64Q4 63 10 72Q-2 72 -8 64')
    }
    c.restore()
  }
  for (const x of [-23, 0, 23]) {
    c.save()
    c.translate(x, x ? -57 : -66)
    c.scale(x ? .64 : 1, x ? .64 : 1)
    fill(c, ink, 'M0 -12L3 -4H12L5 2L8 11L0 6L-8 11L-5 2L-12 -4H-3Z')
    c.restore()
  }
  c.restore()
}

// The original ocean palette, without its numbered binding or scale bars.
export function seaSurface() {
  return paint(1536, 1536, (c, w, h) => {
    const rand = random(401)
    c.translate(w / 2, h / 2)
    c.scale(w / 144, h / 144)
    const sea = c.createLinearGradient(-72, -6, 72, 6)
    for (const [step, color] of [
      [0, '#287da5'], [.21, '#4daacb'], [.46, '#82d1d1'],
      [.68, '#77c9c2'], [.87, '#4eb7b7'], [1, '#237e98'],
    ]) sea.addColorStop(step, color)
    c.fillStyle = sea
    c.fillRect(-72, -72, 144, 144)
    for (let i = 0; i < 170; i++) {
      const x = rand() * 144 - 72, y = rand() * 144 - 72, r = 5 + rand() * 18
      const wash = c.createRadialGradient(x, y, 0, x, y, r)
      const tint = i % 2 ? '#fffaca' : '#156ca0'
      wash.addColorStop(0, tint + (i % 2 ? '32' : '27'))
      wash.addColorStop(1, tint + '00')
      c.fillStyle = wash
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    const edge = c.createRadialGradient(0, 0, 39, 0, 0, 72)
    edge.addColorStop(0, '#15508300')
    edge.addColorStop(.78, '#15508320')
    edge.addColorStop(1, '#15508344')
    c.fillStyle = edge
    c.fillRect(-72, -72, 144, 144)
    for (let i = 0; i < 17000; i++) {
      c.fillStyle = i % 2 ? '#1443521d' : '#fffbe547'
      c.fillRect(rand() * 144 - 72, rand() * 144 - 72, .06 + rand() * .23, .07)
    }
    regattaSeal(c)
  })
}

export function atlasTable(scale, surface = seaSurface()) {
  const table = new T.Group()
  const top = new T.Mesh(new T.CircleGeometry(arenaRadius(scale), 192),
    new T.MeshStandardMaterial({ map: surface, roughness: .95 }))
  top.rotation.x = -Math.PI / 2
  top.receiveShadow = true

  const lines = deskGrid(scale).flatMap(([x, z, u, v]) => [x, 0, z, u, 0, v])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(lines, 3))
  const grid = new T.LineSegments(geometry, new T.LineBasicMaterial({
    color: 0x0e4265, transparent: true, opacity: .41, depthWrite: false,
  }))
  grid.position.y = .006
  grid.renderOrder = .01
  table.add(top, grid)
  return table
}
