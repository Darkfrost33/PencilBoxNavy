import * as T from 'three'
import { paint } from './art.js'
import { rangeNumbers } from './arena-art.js'
import { NAVAL_CELL } from './grounds.js'

// One low-resolution mask, in chart coordinates. Punch each explored union
// through the dark field before filling the holes with a lighter wash. This
// keeps repeatedly visited water dim until a live sight circle returns.
function expose(c, circles) {
  c.globalCompositeOperation = 'destination-out'
  for (const { x, z, r } of circles) {
    const edge = c.createRadialGradient(x, z, Math.max(0, r - 1.7), x, z, r + 1.7)
    edge.addColorStop(0, '#000')
    edge.addColorStop(1, '#0000')
    c.fillStyle = edge
    c.fillRect(x - r - 2, z - r - 2, r * 2 + 4, r * 2 + 4)
  }
}

function paintMask(canvas, scale, circles, explored) {
  const c = canvas.getContext('2d')
  c.save()
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#061b44ae'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.translate(canvas.width / 2, canvas.height / 2)
  c.scale(canvas.width / (29 * scale), canvas.height / (19.1 * scale))
  if (explored.length) {
    expose(c, explored)
    c.globalCompositeOperation = 'destination-over'
    c.fillStyle = '#194e748a'
    c.fillRect(-15 * scale, -10 * scale, 30 * scale, 20 * scale)
  }
  expose(c, circles)
  // Overprint the ruler only where the mask would otherwise bury it.
  c.globalCompositeOperation = 'source-atop'
  c.strokeStyle = '#a3edff9c'
  c.lineWidth = 0.19
  c.beginPath()
  const dx = 14.5 * scale, dz = 9.55 * scale
  const step = NAVAL_CELL
  for (let i = -Math.floor(dx / step); i <= dx / step; i++) {
    c.moveTo(i * step, -dz)
    c.lineTo(i * step, dz)
    if (Math.abs(i * step) <= dz) {
      c.moveTo(-dx, i * step)
      c.lineTo(dx, i * step)
    }
  }
  c.stroke()
  c.globalCompositeOperation = 'destination-out'
  c.strokeStyle = '#000'
  c.fillStyle = '#000'
  rangeNumbers(c, scale)
  c.restore()
}

function trace(memory) {
  return paint(256, 256, (c) => {
    c.translate(128, 128)
    c.lineCap = 'round'
    if (memory) {
      c.setLineDash([13, 12])
      c.beginPath()
      c.arc(0, 0, 95, 0, Math.PI * 2)
      c.strokeStyle = '#563917'
      c.lineWidth = 11
      c.stroke()
      c.strokeStyle = '#ffdc6b'
      c.lineWidth = 7
      c.stroke()
      c.setLineDash([])
      c.beginPath()
      c.moveTo(-20, -20)
      c.lineTo(20, 20)
      c.moveTo(20, -20)
      c.lineTo(-20, 20)
      c.stroke()
      return
    }
    // Broken, slightly elliptical crests. Deliberately no pinpoint centre
    // or heading, and the same artwork for true and false contacts.
    c.scale(1, 0.79)
    c.shadowColor = '#38f8ff'
    c.shadowBlur = 12
    for (let j = 0; j < 3; j++) {
      c.beginPath()
      const start = 0.3 + 1.83 * j
      c.arc(0, 0, 106, start, start + 1.48)
      c.lineWidth = 6 - j
      c.strokeStyle = '#c7fffc'
      c.stroke()
    }
  }, true)
}

// The caller passes only public sight data. No access to opponent models,
// seats or precise hidden positions is required to draw this layer.
export function seaMist(scene) {
  const layer = new T.Group()
  layer.visible = false
  scene.add(layer)
  const plane = new T.PlaneGeometry()
  function decal(map, height) {
    const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    const part = new T.Mesh(plane, material)
    part.rotation.x = -Math.PI / 2
    part.position.y = height
    part.renderOrder = height
    layer.add(part)
    return part
  }
  let mask, lastKey, wave, marker
  const ripples = [], fixes = []
  return (view, time = 0, reduced = false) => {
    layer.visible = !!view
    if (!view) return
    const { scale, circles = [], explored = [], waves = [], memory = [] } = view
    if (!mask) {
      const map = paint(768, 506, () => {}, true)
      map.generateMipmaps = false
      map.minFilter = T.LinearFilter
      mask = decal(map, 0.024)
    }
    const points = (list) => list.map(({ x, z, r }) => [Math.round(x * 8), Math.round(z * 8), r]).join('/')
    const key = scale + ':' + points(circles) + ':' + points(explored)
    if (lastKey !== key) {
      mask.scale.set(29 * scale, 19.1 * scale, 1)
      paintMask(mask.material.map.image, scale, circles, explored)
      mask.material.map.needsUpdate = true
      lastKey = key
    }
    for (const p of ripples) p.visible = false
    for (const p of fixes) p.visible = false
    for (const [i, { x, z }] of waves.entries()) {
      for (let j = 0; j < 3; j++) {
        const p = ripples[3 * i + j] ??= decal(wave ??= trace(false), 0.107)
        const phase = ((reduced ? 0.14 : time * 0.39 + i * 0.17) + j / 3) % 1
        p.visible = true
        p.position.set(x, 0.107, z)
        p.scale.setScalar(4.4 + phase * 11.2)
        p.rotation.z = 1.17 * j + 0.15 * phase
        p.material.opacity = 0.96 * Math.sin(Math.PI * phase)
      }
    }
    for (const [i, { x, z }] of memory.entries()) {
      const p = fixes[i] ??= decal(marker ??= trace(true), 0.115)
      p.visible = true
      p.position.set(x, 0.115, z)
      p.scale.setScalar(7.5)
    }
  }
}
