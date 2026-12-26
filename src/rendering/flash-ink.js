import * as T from 'three'
import { random } from '../art.js'

// Paths are pressure samples (distance, offset, half-width) in the firing plane.
// The two long lashes run back through the point of impact at different depths.
const lashes = [
  [[-570, 186, 11], [-260, 40, 8], [-162, 62, 3], [-114, -17, 13], [-38, 12, 24],
    [41, -9, 13], [150, 11, 7], [127, -32, 5], [215, -51, 16], [552, -222, 2]],
  [[-131, -440, 0], [-167, -193, 5], [-116, -172, 7], [-87, -67, 3],
    [17, 10, 19], [83, 125, 7], [79, 76, 5], [206, 154, 3], [286, 412, 0]],
  [[-503, -148, 0], [-225, -41, 4], [-180, -96, 2], [-20, 26, 10],
    [8, 95, 4], [-74, 152, 7], [-77, 198, 2], [-341, 245, 0]],
  [[37, 78, 1], [48, -34, 7], [183, -124, 6], [202, -226, 2],
    [107, -201, 2], [113, -284, 5], [367, -394, 0]],
  [[-323, 162, 0], [-184, 143, 4], [-145, 26, 3], [65, -56, 6],
    [183, 31, 1], [285, -6, 5], [432, 100, 0]],
]

// Each segment has a rough solid belly, a frayed edge and occasional dry bristles.
function stroke(c, rand, a, b, pressure, rough) {
  const [x, y, w] = a, dx = b[0] - x, dy = b[1] - y
  const length = Math.hypot(dx, dy)
  const steps = Math.max(4, Math.ceil(length / 5))
  c.save()
  c.translate(x, y)
  c.rotate(Math.atan2(dy, dx))
  c.beginPath()
  for (const sign of [1, -1]) {
    for (let i = 0; i <= steps; i++) {
      const u = sign === 1 ? i / steps : 1 - i / steps
      const r = (w + (b[2] - w) * u) * pressure
      c.lineTo(length * u, sign * r * (1 + (rand() - .5) * rough))
    }
  }
  c.fill()
  if (rough > .28) {
    for (let i = 0; i < 6; i++) {
      const side = (rand() < .5 ? -1 : 1) * pressure * (1 + rand() * .6)
      c.beginPath()
      c.moveTo(0, w * side)
      c.lineTo(length * (1.15 + rand() * .4), b[2] * side)
      c.lineTo(0, w * side * .88)
      c.fill()
    }
  }
  c.restore()
}

function drawInk(c, frame) {
  const rand = random(799 + frame * 37)
  const impact = frame < 2
  const fade = T.MathUtils.smoothstep(frame, 3, 11)
  c.clearRect(0, 0, 1024, 1024)
  c.save()
  c.translate(512, 512)
  // The first two drawings are a single, directional ink smear. The broken
  // arcs underneath separate, bend and peel away as the paper shows through.
  if (impact) {
    c.rotate(frame ? .32 : -.22)
    for (let i = 0; i < 18; i++) {
      const y = (rand() - .5) * 750
      const width = i < 3 ? 9 + rand() * 25 : 1 + rand() * 5
      stroke(c, rand, [-520, y * .49, width], [520, y, width * .46], 1, .43)
    }
  }
  for (const [j, path] of lashes.entries()) {
    const jitter = (j % 2 ? -1 : 1) * (frame - 2)
    const size = .75 + .085 * frame + rand() * .12
    let last
    for (const [x, y, w] of path) {
      const p = [x * size + 9 * jitter + (rand() - .5) * 35,
        y * size + jitter * (j % 3 + 2) * 4 + (rand() - .5) * 37, w]
      const pressure = (impact ? .88 : 1.14) * (1 - .8 * fade)
      if (last && (frame < 6 || rand() > fade * .6))
        stroke(c, rand, last, p, pressure, frame < 4 ? .52 : .2)
      last = p
    }
  }
  // Stable per-particle velocities keep flecks moving between stepped drawings.
  const dust = random(83)
  for (let i = 0; i < 120; i++) {
    const a = dust() * Math.PI * 2, speed = dust() ** 2
    const r = (7 + speed * 170) * (1 + .37 * frame) + frame * frame
    const w = (i < 16 ? 3 + dust() * 12 : .5 + dust() * 3) * (1 - .86 * fade)
    c.beginPath()
    c.ellipse(1.55 * Math.cos(a) * r, Math.sin(a) * r, w * (1 + speed * 2), w, a, 0, Math.PI * 2)
    c.fill()
  }
  if (impact) {
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 44; i++) {
      const y = (rand() - .5) * 230
      stroke(c, rand, [-385, y, rand() * 6], [rand() * 360, y * .23, 0], 1, .25)
    }
    c.globalCompositeOperation = 'source-over'
  }
  c.restore()
}

// One reusable alpha mask. A 25 Hz drawing cadence is independent of both
// the physics step and display refresh. Mip levels supply the two glow radii.
export function flashMask() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  let last = -1
  return (age, reduced) => {
    const frame = reduced ? 5 : Math.min(11, Math.floor(age * 25 + 1e-5))
    if (frame !== last) {
      drawInk(c, frame)
      texture.needsUpdate = true
      last = frame
    }
    return texture
  }
}
