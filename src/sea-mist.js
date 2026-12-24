import * as T from 'three'
import { paint } from './art.js'
import { deskGrid, NAVAL_CELL } from './grounds.js'
import { WAKE_LIFETIME } from './recon.js'

// Draw each union once, then feather it. Repeatedly subtracting a separate
// gradient per observation would cut hard scallops along the shell trail.
function expose(c, circles, alpha) {
  c.globalAlpha = alpha
  c.beginPath()
  for (const { x, z, r } of circles) {
    c.moveTo(x + r, z)
    c.arc(x, z, r, 0, 2 * Math.PI)
  }
  c.fill()
}

function paintMask(canvas, field, circles, explored) {
  const c = canvas.getContext('2d')
  c.save()
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.fillStyle = '#08244fce'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.translate(canvas.width / 2, canvas.height / 2)
  const pixels = canvas.width / (2 * field.halfWidth)
  c.scale(pixels, canvas.height / (2 * field.halfDepth))
  c.globalCompositeOperation = 'destination-out'
  c.fillStyle = '#000'
  c.filter = 'blur(' + (pixels * field.cell * .225) + 'px)'
  expose(c, explored, .49)
  expose(c, circles, 1)
  // Reverse the contrast of the same grid where the fog is dark.
  c.filter = 'none'
  c.globalCompositeOperation = 'source-atop'
  c.strokeStyle = '#b1ecff42'
  c.lineWidth = .24
  c.beginPath()
  for (const [x, z, u, v] of field.round ? deskGrid(field.scale) : []) {
    c.moveTo(x, z)
    c.lineTo(u, v)
  }
  c.stroke()
  c.restore()
}

function lastSighting() {
  return paint(96, 96, (c) => {
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(23, 23)
    c.lineTo(73, 73)
    c.moveTo(23, 73)
    c.lineTo(73, 23)
    c.strokeStyle = '#563917'
    c.lineWidth = 15
    c.stroke()
    c.strokeStyle = '#ffdc6b'
    c.lineWidth = 8
    c.stroke()
  }, true)
}

// Open crests swept back at the tips. The lower edge of the texture faces
// the splash. Each trailing crest is fainter and the ends dissolve into blue.
function reflectedWater() {
  return paint(512, 192, (c) => {
    const tint = c.createLinearGradient(0, 0, 512, 0)
    for (const [stop, alpha] of [[0, 0], [.2, .32], [.45, 1], [.63, .85], [.85, .18], [1, 0]])
      tint.addColorStop(stop, 'rgba(190,255,248,' + alpha + ')')
    c.strokeStyle = tint
    c.lineCap = 'round'
    c.shadowColor = '#00d7e9'
    c.shadowBlur = 12
    const crest = (alpha, width, x, y, a, b, d, e, u, v) => {
      c.globalAlpha = alpha
      c.lineWidth = width
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(a, b, d, e, u, v)
      c.stroke()
    }
    crest(.16, 24, 20, 83, 149, 152, 355, 172, 484, 94)
    crest(.95, 6, 10, 87, 170, 166, 344, 177, 505, 86)
    crest(.52, 4, 46, 45, 115, 81, 212, 114, 299, 102)
    crest(.42, 4, 281, 102, 377, 103, 426, 77, 476, 42)
    crest(.21, 3, 101, 22, 223, 73, 330, 69, 428, 20)
  }, true)
}

// The band occupies only the source-facing half of an uncertain patch.
// One short outward movement per impact, with no orbit or repeating pulse.
export function wakePose(wave, step, elapsed, cell = NAVAL_CELL) {
  const travel = 1 - Math.exp(-Math.max(0, elapsed) * 2.4)
  const offset = (.48 + .26 * travel) * cell
  const remaining = Math.max(0, (wave.until - step) / WAKE_LIFETIME)
  return {
    x: wave.x + Math.sin(wave.yaw) * offset,
    z: wave.z + Math.cos(wave.yaw) * offset,
    width: cell * (2.25 + .48 * travel),
    depth: cell * .93,
    opacity: (.98 - .18 * travel) * Math.sqrt(remaining),
  }
}

// The caller passes only public sight data. No access to opponent models,
// seats or precise hidden positions is required to draw this layer.
export function seaMist(scene) {
  const layer = new T.Group()
  layer.visible = false
  scene.add(layer)
  const plane = new T.PlaneGeometry()
  const bounds = { value: new T.Vector3() }
  function decal(map, height, geometry = plane) {
    const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    // Keep broad wakes and sighting crosses off the trim, even at the rim.
    if (geometry === plane) material.onBeforeCompile = (shader) => {
      shader.uniforms.chartBounds = bounds
      shader.vertexShader = 'varying vec2 chartPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nchartPoint = (modelMatrix * vec4(position, 1.)).xz;',
      )
      shader.fragmentShader = 'uniform vec3 chartBounds; varying vec2 chartPoint;\n' +
        shader.fragmentShader.replace('#include <map_fragment>', `
          bool outsideChart = chartBounds.z > 0.0
            ? length(chartPoint) > chartBounds.x
            : any(greaterThan(abs(chartPoint), chartBounds.xy));
          if (outsideChart) discard;
          #include <map_fragment>
        `)
    }
    const part = new T.Mesh(geometry, material)
    part.rotation.x = -Math.PI / 2
    part.position.y = height
    part.renderOrder = height
    layer.add(part)
    return part
  }
  let mask, disk, lastKey, crests, marker
  const ripples = [], fixes = []
  return (view, time = 0, reduced = false) => {
    layer.visible = !!view
    if (!view) return
    const { field, circles = [], explored = [], waves = [], memory = [] } = view
    const { halfWidth, halfDepth, cell, round } = field
    if (!mask) {
      const map = paint(512, 512, () => {}, true)
      map.generateMipmaps = false
      map.minFilter = T.LinearFilter
      disk = new T.CircleGeometry(.5, 192)
      mask = decal(map, 0.024, disk)
    }
    const points = (list) => list.map(({ x, z, r }) => [Math.round(x * 8), Math.round(z * 8), r]).join('/')
    const key = [round, halfWidth, halfDepth, points(circles), points(explored)].join(':')
    if (lastKey !== key) {
      bounds.value.set(halfWidth, halfDepth, +round)
      mask.geometry = round ? disk : plane
      mask.scale.set(2 * halfWidth, 2 * halfDepth, 1)
      paintMask(mask.material.map.image, field, circles, explored)
      mask.material.map.needsUpdate = true
      lastKey = key
    }
    for (const p of ripples) p.visible = false
    for (const p of fixes) p.visible = false
    for (const [i, wave] of waves.entries()) {
      const p = ripples[i] ??= decal(crests ??= reflectedWater(), 0.107)
      if (p.userData.echo !== wave) {
        p.userData.echo = wave
        p.userData.start = time
      }
      const pose = wakePose(wave, view.step, reduced ? 1 : time - p.userData.start, cell)
      p.visible = true
      p.position.set(pose.x, 0.107, pose.z)
      p.scale.set(pose.width, pose.depth, 1)
      p.rotation.z = wave.yaw
      p.material.opacity = pose.opacity
    }
    for (const [i, { x, z }] of memory.entries()) {
      const p = fixes[i] ??= decal(marker ??= lastSighting(), 0.115)
      p.visible = true
      p.position.set(x, 0.115, z)
      p.scale.setScalar(.44 * cell)
    }
  }
}
