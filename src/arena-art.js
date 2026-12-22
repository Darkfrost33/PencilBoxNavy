import * as T from 'three'
import { paint } from './art.js'
import { deskGrid } from './grounds.js'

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

export function atlasTable(wood, scale) {
  const table = new T.Group()
  // Extend the classroom desktop past the sight's far plane without stretching
  // the grain or changing the shared wood material for the smaller desks.
  const boards = new T.PlaneGeometry(300 * scale, 200 * scale)
  const uv = boards.attributes.uv
  const repeat = boards.parameters.width / (140 * 1.79)
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (uv.getX(i) - .5) * repeat + .5, (uv.getY(i) - .5) * repeat + .5)
  const top = new T.Mesh(boards, wood)
  top.rotation.x = -Math.PI / 2
  top.receiveShadow = true

  const lines = deskGrid(scale).flatMap(([x, z, u, v]) => [x, 0, z, u, 0, v])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(lines, 3))
  const grid = new T.LineSegments(geometry, new T.LineBasicMaterial({
    color: 0x2e1d15, transparent: true, opacity: .46, depthWrite: false,
  }))
  grid.position.y = .006
  grid.renderOrder = .05
  table.add(top, grid)
  return table
}
