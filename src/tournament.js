import * as T from 'three'
import { paint } from './art.js'
import { delegationCodes, drawFlag } from './delegations.js'
import { t } from './i18n.js'

export const rimWidth = 5.8
const turn = 2 * Math.PI
const segments = 192

// The inlay follows the lip of the table. RingGeometry uses planar UVs,
// so text and stars keep their proportions at every viewing angle.
function inlay(radius) {
  const outer = radius + rimWidth, middle = radius + rimWidth / 2
  return paint(2048, 2048, (c, size) => {
    c.translate(size / 2, size / 2)
    c.scale(size / (2 * outer), size / (2 * outer))
    const brass = c.createLinearGradient(-outer, -outer * .5, outer, outer * .5)
    for (const [i, colour] of ['#aa6426', '#fff4bd', '#d39238', '#ffea99', '#be7024', '#fff3ae', '#d69a41'].entries())
      brass.addColorStop(i / 6, colour)
    c.fillStyle = brass
    c.fillRect(-outer, -outer, outer * 2, outer * 2)
    const ring = (r, width, ink) => {
      c.strokeStyle = ink
      c.lineWidth = width
      c.beginPath()
      c.arc(0, 0, r, 0, turn)
      c.stroke()
    }
    ring(middle, 4.6, '#071631')
    ring(middle, 3.9, '#12386a')
    ring(middle, 3.4, '#0c2449')
    ring(radius + .04, .24, '#ffc964')
    ring(radius + .23, .16, '#fffdd2')
    ring(outer - .13, .24, '#fff3b5')
    const star = new Path2D('M0 -1L.27 -.32L.99 -.31L.42 .14L.6 .84L0 .45L-.6 .84L-.42 .14L-.99 -.31L-.27 -.32Z')
    const jewel = (a, size) => {
      c.save()
      c.rotate(a)
      c.translate(0, middle)
      c.scale(size, size)
      c.fillStyle = '#ffe186'
      c.fill(star)
      c.restore()
    }
    const title = (a, text) => {
      c.save()
      c.rotate(a)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '900 3.05px Arial, Microsoft YaHei, sans-serif'
      c.fillStyle = '#fff1b6'
      const step = Math.min(.049, .42 / text.length)
      for (let i = 0; i < text.length; i++) {
        c.save()
        c.rotate((text.length / 2 - i - .5) * step)
        c.fillText(text[i], 0, middle + .14)
        c.restore()
      }
      c.restore()
    }
    for (const a of [0, Math.PI]) {
      if (a === 0) title(a, t('international.title').toUpperCase())
      else {
        jewel(a, 1.65)
        for (const side of [-1, 1]) jewel(a + side * .064, 1.05)
      }
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 3; i++) jewel(a + sign * (.25 + i * .055), i === 1 ? 1.6 : 1)
        c.save()
        c.rotate(a)
        c.scale(sign, 1)
        // Two long folded streamers sweep from the medal to the side.
        for (const [start, end, ink, side] of [
          [.41, 1.28, '#1f6ab1', 1], [.47, 1.22, '#40bed9', 1],
          [.63, 1.06, '#ffe198', -1],
        ]) {
          c.fillStyle = ink
          c.beginPath()
          const edge = middle + side * 1.68
          c.arc(0, 0, edge, Math.PI / 2 - start, Math.PI / 2 - end, true)
          c.arc(0, 0, middle - side * .27, Math.PI / 2 - end - .06, Math.PI / 2 - start, false)
          c.fill()
        }
        c.restore()
      }
      for (let i = -1; i <= 1; i++) jewel(a + Math.PI / 2 + i * .06, i ? 1.1 : 1.65)
    }
  })
}

function flags(radius) {
  const group = new T.Group()
  const n = delegationCodes.length, columns = 4, rows = Math.ceil(n / columns)
  if (!n) return group
  const tile = paint(columns * 288, rows * 192, (c) => {
    delegationCodes.forEach((code, i) => drawFlag(c, code, i % columns * 288, Math.floor(i / columns) * 192, 288, 192))
  })
  const fabric = new T.MeshBasicMaterial({ map: tile, vertexColors: true, side: T.DoubleSide })
  const gold = new T.MeshStandardMaterial({ color: 0xffdc7d, roughness: .36, metalness: .22 })
  const pole = new T.CylinderGeometry(.18, .28, 18, 8)
  const finial = new T.SphereGeometry(.58, 10, 8)
  const perSide = Math.ceil(n / 2)
  const stride = 1.1 / perSide, width = Math.min(10.5, (radius + 9) * stride * .68)
  for (let i = 0; i < n; i++) {
    const a = (i < perSide ? i - perSide : i - perSide + 1) * stride
    const mast = new T.Group()
    mast.rotation.y = -a * .66
    mast.position.set((radius + 9) * Math.sin(a), 0, -(radius + 9) * Math.cos(a))
    const staff = new T.Mesh(pole, gold), tip = new T.Mesh(finial, gold)
    staff.position.set(-width / 2, 4, 0)
    tip.position.set(-width / 2, 13.25, 0)
    const geometry = new T.PlaneGeometry(width, width * 2 / 3, 20, 6)
    const { position, uv } = geometry.attributes
    const tint = []
    for (let k = 0; k < position.count; k++) {
      const u = uv.getX(k), v = uv.getY(k)
      const phase = u * 8 + v * .86 + i * .5
      position.setZ(k, .96 * Math.sin(phase) * Math.sqrt(u))
      position.setY(k, position.getY(k) - .58 * Math.sin(u * 3.1) + .4 * u * Math.cos(phase))
      const light = .84 + .19 * Math.sin(phase - .75)
      tint.push(light, light, light)
      uv.setXY(k, (i % columns + .01 + .98 * u) / columns, 1 - (Math.floor(i / columns) + .99 - .98 * v) / rows)
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    const flag = new T.Mesh(geometry, fabric)
    flag.position.y = 9
    mast.add(staff, tip, flag)
    group.add(mast)
  }
  return group
}

export function championshipRim(radius) {
  const rim = new T.Group(), outer = radius + rimWidth
  rim.name = 'honours'
  const face = new T.Mesh(new T.RingGeometry(radius, outer, segments), new T.MeshBasicMaterial({ map: inlay(radius) }))
  face.rotation.x = -Math.PI / 2
  face.position.y = .18
  rim.add(face, flags(radius))
  function band(r, y, h, color) {
    const geo = new T.CylinderGeometry(r, r, h, segments, 1, true)
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ color, side: T.DoubleSide }))
    mesh.position.y = y
    rim.add(mesh)
  }
  band(radius, .08, .2, 0x985429)
  band(outer, -2.51, 5.38, 0x0c2347)
  band(outer + .04, -.15, .62, 0xb57936)
  band(outer + .08, -1.26, .33, 0x81ebff)
  band(outer + .04, -3.92, .53, 0xf7c369)
  return rim
}
