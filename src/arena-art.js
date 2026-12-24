import * as T from 'three'
import { paint, random } from './art.js'
import { arenaRadius, deskGrid } from './grounds.js'
import { oceanPalette } from './arena-palette.js'
import { shoreline } from './coastal-landmarks.js'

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

// Open foam fingers extend beyond the obstacle. The last unbroken ring of
// water matches the width used for movement, with no raised plastic rim.
export function whirlpoolFace() {
  return paint(384, 384, (c) => {
    c.translate(192, 192)
    const pool = c.createRadialGradient(0, 0, 4, 0, 0, 171)
    for (const [s, color] of [[0, '#050e34'], [.25, '#072355'], [.58, '#0967ac'], [.84, '#0d92cd'], [1, '#168fa900']])
      pool.addColorStop(s, color)
    disc(c, 0, 0, 172, pool)
    for (let i = 0; i < 3; i++) {
      fill(c, '#85f2f0', 'M-166 -57Q-94 -200 44 -125C137 -73 92 44 26 60C119 -14 50 -93 -3 -91Q-119 -94 -166 -57')
      fill(c, '#fffbe9', 'M-181 -39Q-93 -183 26 -131L10 -130Q90 -98 81 -38C66 -92 -10 -116 -69 -92L-57 -105Q-130 -97 -181 -39')
      fill(c, '#22bcd6', 'M-102 -52C-28 -102 66 -48 35 23Q40 -51 -102 -52')
      fill(c, '#daeefa', 'M-100 -135Q-42 -177 11 -151Q-46 -166 -100 -135')
      for (const [x, y, r] of [[-104,-108,7], [-140,-88,4], [-25,-168,3], [-50,-62,4], [12,-41,3]])
        disc(c, x, y, r, cream)
      c.rotate(tau / 3)
    }
  }, true)
}
// The shoreline is sampled from the land outline so the foam meets the cliffs.
function shelves(c, block, palette, rand) {
  const { x, z, kind, w, d } = block
  const points = shoreline(block)
  const scale = kind === 'beacon' ? .47 : kind === 'reef' ? .72 : 1
  const phase = rand() * tau
  const coast = (offset) => {
    const p = new Path2D()
    points.forEach(([u, v], i) => {
      const a = tau * i / points.length
      const r = offset * (1 + .14 * Math.sin(5 * a + phase) + .09 * Math.cos(8 * a) + .29 * Math.sin(2 * a - phase))
      p.lineTo(u + 2 * (u - x) * r / w, v + 2 * (v - z) * r / d)
    })
    p.closePath()
    return p
  }
  // Broad overlapping sandbanks, with irregular scallops at the breaker line.
  for (const [distance, tint] of [[9, 2], [6, 2], [4, 3], [2.5, 3], [1.4, 3]]) {
    const edge = coast(distance * scale)
    c.fillStyle = palette[tint] + (distance > 4 ? '2e' : '48')
    c.fill(edge)
    c.lineWidth = .16
    c.strokeStyle = palette[3] + '59'
    c.stroke(edge)
  }
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = '#dbfffb'
  c.lineWidth = .29
  c.stroke(coast(.09))
  for (const [distance, width, alpha] of [[.48, .16, .92], [1, .12, .64], [1.78, .1, .47]]) {
    c.setLineDash(Array.from({length: 8}, () => .12 + rand() * 1.7))
    c.lineWidth = width
    c.globalAlpha = alpha
    c.stroke(coast(distance * scale))
  }
  c.setLineDash([])
  c.globalAlpha = 1
}

export function seaSurface({ scale = 5, blocks = [] } = {}) {
  const colors = oceanPalette
  const r = arenaRadius(scale)
  return paint(1536, 1536, (c, w) => {
    const rand = random(401)
    c.translate(w / 2, w / 2)
    c.scale(w / (2 * r), w / (2 * r))
    const sea = c.createRadialGradient(-r * .15, -r * .18, 0, 0, 0, r)
    for (const [step, ink] of [[0, colors[2]], [.6, colors[1]], [1, colors[0]]]) sea.addColorStop(step, ink)
    c.fillStyle = sea
    c.fillRect(-r, -r, r * 2, r * 2)
    // Long sunlit swells on opposing diagonals. Keep open water quieter
    // than the moving shot reflections and the bright crests by land.
    for (let i = 0; i < 95; i++) {
      c.save()
      c.translate((2 * rand() - 1) * r, (2 * rand() - 1) * r)
      c.rotate(-.43 + rand() * .27)
      c.scale(9 + rand() * 29, 1.7 + rand() * 9)
      const wash = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      const tint = i % 3 ? colors[2] : colors[0]
      wash.addColorStop(0, tint + '66')
      wash.addColorStop(1, tint + '00')
      c.fillStyle = wash
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (const block of blocks) shelves(c, block, colors, rand)
  })
}

// Two differently stretched samples of a single repeating texture turn the
// high window light into broken, slowly moving reflections. The UVs belong
// to the flat sea, independent of boat visibility and of the aiming camera.
let noise
function glints(material, tide) {
  if (!noise) {
    const rand = random(206)
    const data = Uint8Array.from({ length: 128 * 128 }, () => rand() * 256)
    noise = new T.DataTexture(data, 128, 128, T.RedFormat)
    noise.wrapS = noise.wrapT = T.RepeatWrapping
    noise.generateMipmaps = true
    noise.minFilter = T.LinearMipmapLinearFilter
    noise.magFilter = T.LinearFilter
    noise.needsUpdate = true
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tide = tide
    shader.uniforms.ripple = { value: noise }
    shader.fragmentShader = 'uniform float tide; uniform sampler2D ripple;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec2 p = vMapUv - .5;
        vec2 right = vec2(viewMatrix[0].x,-viewMatrix[2].x);
        vec2 rippleUV = vec2(dot(p,right),dot(p,vec2(-right.y,right.x)));
        rippleUV.x += .27*rippleUV.y;
        float a = texture2D(ripple, rippleUV * vec2(.32, 1.75) + tide * vec2(.002,.005)).r;
        float b = texture2D(ripple, rippleUV * vec2(.74, 2.85) - tide * vec2(.001,.009)).r;
        float wave = a * .54 + b * .46;
        float windowLight = 1. - smoothstep(.05, .25, abs(p.x - .5 * p.y + .19));
        float sparkle = smoothstep(.76, .94, wave);
        float light = .024 * smoothstep(.58,.74,wave) + (.085 + .43*windowLight) * sparkle;
        diffuseColor.rgb *= .945 + .11 * smoothstep(.22,.58,wave);
        diffuseColor.rgb += vec3(.78,1.,1.) * light;
      `)
  }
}

export function atlasTable(scale, surface = seaSurface({ scale }), tide = { value: 0 }) {
  const table = new T.Group()
  const top = new T.Mesh(new T.CircleGeometry(arenaRadius(scale), 192),
    new T.MeshStandardMaterial({ map: surface, roughness: .95 }))
  top.rotation.x = -Math.PI / 2
  glints(top.material, tide)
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
