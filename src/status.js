import * as T from 'three'
import { paint, random } from './art.js'
import { lidDepth, lidSide, clamp, local, lever } from './game.js'

// Test the real tray, lid and protruding ruler separately. A passing ship
// should never cut through a box just because its centre missed the pickup.
export function bagClearance(b, s) {
  const p = local(b, s),
    lid = lidDepth(b)
  let d = Math.hypot(
    Math.max(0, Math.abs(p.x - lidSide(b) * lid * 0.5) - (b.w + lid) * 0.5),
    Math.max(0, Math.abs(p.z) - b.d * 0.5),
  )
  b.guns.forEach((x, j) => {
    if (!b.disabled.includes(j))
      d = Math.min(
        d,
        Math.hypot(
          Math.max(0, Math.abs(p.x - x) - 0.37),
          Math.max(0, -p.z - b.d / 2 - lever(b, j).outside, p.z + b.d / 2),
        ),
      )
  })
  return d
}

// A transparent overprint follows the actual hinged panel. Twin trays use
// narrow splashes along their floor and the outside wall of the box.
let inkMaterial
function inkPrint() {
  const rnd = random(816)
  return paint(
    512,
    384,
    (c) => {
      const dot = (x, y, r, fill) => {
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.fillStyle = fill
        c.fill()
      }
      c.save()
      c.translate(249, 187)
      c.rotate(-0.26)
      const splash = new Path2D()
      splash.moveTo(-135, -18)
      for (let i = 0; i < 13; i++) {
        const a = (i * Math.PI * 2) / 13 + Math.PI,
          mid = a + 0.22,
          end = a + (Math.PI * 2) / 13
        const len = 135 + rnd() * 87
        splash.bezierCurveTo(
          Math.cos(a) * 90,
          Math.sin(a) * 92,
          Math.cos(mid) * len,
          Math.sin(mid) * len * 0.83,
          Math.cos(mid) * len * 0.85,
          Math.sin(mid) * len * 0.68,
        )
        splash.quadraticCurveTo(
          Math.cos(mid) * 86,
          Math.sin(mid) * 70,
          Math.cos(end) * 110,
          Math.sin(end) * 97,
        )
      }
      splash.closePath()
      c.lineJoin = 'round'
      for (const [stroke, width] of [
        ['#6d124d', 18],
        ['#fff5d5', 11],
      ]) {
        c.strokeStyle = stroke
        c.lineWidth = width
        c.stroke(splash)
      }
      c.fillStyle = '#f52583'
      c.fill(splash)
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          x = Math.cos(a) * (173 + rnd() * 45),
          y = Math.sin(a) * (120 + rnd() * 33),
          r = 5 + rnd() * 11
        dot(x, y, r + 3, '#fff6ce')
        dot(x, y, r, '#ef1977')
      }
      dot(-56, -54, 17, '#ffb3d2')
      dot(-22, -71, 8, '#ffc7d3')
      c.restore()
      c.beginPath()
      c.moveTo(253, 115)
      c.lineTo(203, 201)
      c.lineTo(248, 196)
      c.lineTo(236, 263)
      c.lineTo(307, 166)
      c.lineTo(263, 172)
      c.lineTo(288, 115)
      c.closePath()
      c.strokeStyle = '#8b1644'
      c.lineWidth = 9
      c.stroke()
      c.fillStyle = '#ffe358'
      c.fill()
    },
    true,
  )
}
export function inkStamp(parent, w, d, x, y, z, turn = 0, wall = false) {
  if (!inkMaterial)
    inkMaterial = new T.MeshBasicMaterial({
      map: inkPrint(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: T.DoubleSide,
    })
  const stamp = new T.Mesh(unitPanel, inkMaterial)
  stamp.position.set(x, y, z)
  stamp.scale.set(w, d, 1)
  stamp.rotation.set(wall ? 0 : -Math.PI / 2, 0, turn)
  stamp.visible = false
  stamp.renderOrder = 2
  parent.add(stamp)
  return stamp
}

const unitPanel = new T.PlaneGeometry(1, 1)
const sphere = new T.SphereGeometry(1, 20, 14)
const bubble = new T.SphereGeometry(1, 48, 32)
const gem = new T.OctahedronGeometry(1)
const mistVertex = `
 varying vec3 vLocal; varying float rim;
 void main(){
   vLocal=position;
   vec4 p=modelViewMatrix*vec4(position,1.);
   rim=1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
   gl_Position=projectionMatrix*p;
 }`
const mistFragment = `
 varying vec3 vLocal; varying float rim;
 uniform float clock,power;
 void main(){
  vec3 p=vLocal;
  float a=atan(p.z,p.x);
  float wave=.09*sin(6.*a+clock*1.7)+.044*cos(11.*a-clock*1.9);
  float band=1.-smoothstep(0.,.4,abs(p.y-.22-wave));
  float curls=.5+.5*sin(18.*p.y-3.*clock+4.*sin(4.*a+.7*clock));
  float gloss=smoothstep(.65,1.,rim);
  float fog=.055+pow(rim,2.)*.56+band*(.13+.14*curls)+.49*gloss;
  vec3 color=mix(vec3(.015,.50,1.),vec3(.78,1.,1.),gloss+.24*curls);
  gl_FragColor=vec4(color,fog*power*smoothstep(-.1,.12,p.y));
  #include <colorspace_fragment>
 }`
function child(parent, geo, mat) {
  const o = new T.Mesh(geo, mat)
  parent.add(o)
  return o
}
const mint = new T.MeshStandardMaterial({ color: 0x15c9a3, roughness: 0.26 })
const mintLight = new T.MeshStandardMaterial({ color: 0x89f4cb, roughness: 0.24 })
const shine = new T.MeshBasicMaterial({ color: 0xe4ffff })
const colors = [0xff2479, 0xffc72a, 0xb035d5, 0x22d8c0, 0x54cfff, 0xfffefe].map(
  (color) => new T.MeshBasicMaterial({ color }),
)

// A pair of reusable effect groups lives as long as the board. None of its
// meshes belong to the aiming raycaster, physics world or selection previews.
export function effectsForBoat(scene) {
  const root = new T.Group(),
    mist = new T.Group(),
    goo = new T.Group(),
    burst = new T.Group()
  scene.add(root)
  root.add(mist, goo, burst)
  const uniforms = { clock: { value: 0 }, power: { value: 1 } }
  const globe = child(
    mist,
    bubble,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: mistVertex,
      fragmentShader: mistFragment,
      transparent: true,
      depthWrite: false,
    }),
  )
  globe.renderOrder = 4
  const sparks = Array.from({ length: 11 }, () => child(mist, gem, shine))
  const gel = Array.from({ length: 22 }, (_, i) => child(goo, sphere, i % 4 ? mint : mintLight))
  const threads = Array.from({ length: 6 }, () => child(goo, sphere, mintLight))
  const debris = Array.from({ length: 24 }, () => child(burst, gem, colors[0]))
  return (b, preview, time, result, age, reduced) => {
    if (!b) {
      root.visible = false
      return
    }
    const clock = reduced ? 0 : time
    const shatter = result?.blocked
    const detonate = result?.detonated
    const shielding = b.shield || preview === 'shield'
    const breaking = shatter && age < 0.42 && !reduced
    root.visible = !!(
      shielding ||
      b.stuck ||
      breaking ||
      ((detonate || result?.inked) && age < 0.73 && !reduced)
    )
    if (!root.visible) return
    root.position.set(b.x, b.y || 0, b.z)
    root.rotation.set(b.grade || 0, b.angle - Math.PI * 0.5, b.bank || 0, 'YXZ')
    mist.visible = !!(shielding || breaking)
    if (mist.visible) {
      const lid = lidDepth(b)
      mist.position.set(lidSide(b) * lid * 0.5, 0.09, 0)
      const swell = breaking ? 1 + 0.28 * age : 1 + 0.014 * Math.sin(clock * 3.1)
      const sx = ((b.w + lid) * 0.69 + 0.32) * swell,
        sz = (b.d * 0.699 + 0.29) * swell
      globe.scale.set(sx, (b.h + 2.27) * swell, sz)
      uniforms.clock.value = clock
      uniforms.power.value = breaking
        ? Math.max(0, 1 - age / 0.42)
        : b.shield
          ? 0.88
          : 0.58 + 0.18 * Math.cos(clock * 4.2)
      for (let i = 0; i < sparks.length; i++) {
        const a = clock * 0.46 + i * 2.4,
          t = 0.5 + 0.5 * Math.sin(clock * 3.6 + i * 3.7)
        const f = 0.92 + 0.04 * Math.sin(a * 3)
        const o = sparks[i]
        o.position.set(sx * f * Math.cos(a), 0.37 + 0.7 * t, sz * f * Math.sin(a))
        o.scale.set(0.085, 0.17, 0.085).multiplyScalar(t * (breaking ? 0 : 1))
      }
    }
    goo.visible = !!b.stuck
    if (goo.visible) {
      const w = b.w * 0.52,
        d = b.d * 0.51
      // Elastic putty clings to the outside seam and stretches to the desk.
      gel.forEach((o, i) => {
        const side = i < 11 ? -1 : 1
        const z = (d * ((i % 11) - 5)) / 5.4
        const k = 0.5 + 0.5 * Math.sin(clock * 3.7 + i * 0.87)
        o.position.set(side * (w + 0.06 + 0.09 * k), 0.085 + 0.067 * k, z)
        o.scale.set(0.23 + 0.12 * k, 0.123 + 0.19 * k, d * 0.29)
      })
      threads.forEach((o, i) => {
        const k = 0.5 + 0.5 * Math.sin(clock * 4.7 + i * 1.8)
        const h = (0.25 + 0.54 * k) * b.h
        o.position.set((i < 3 ? -1 : 1) * (w + 0.07), h * 0.5 + 0.12, d * ((i % 3) - 1) * 0.68)
        o.scale.set(0.087 + 0.041 * k, h * 0.56, 0.16 - 0.04 * k)
      })
    }
    burst.visible = !!(!reduced && (detonate || shatter || result?.inked) && age >= 0 && age < 0.73)
    if (burst.visible)
      debris.forEach((o, i) => {
        const k = clamp((age - 0.019 * (i % 5)) / 0.63, 0, 1),
          a = 2.4 * i
        const r = (shatter ? 1.78 : 0.15) + (detonate ? 5.3 : 3.68) * k
        o.geometry = shatter ? gem : sphere
        o.material = colors[shatter ? 4 + (i % 2) : detonate ? i % 4 : 0]
        o.position.set(Math.sin(a) * r, b.h + k * (10 + (i % 4) - 13 * k), Math.cos(a) * r)
        o.rotation.set(i + k * 5, a, k * 6)
        o.scale.set(0.21, 0.39, 0.16).multiplyScalar(Math.sin(Math.PI * k) * (detonate ? 1.35 : 1))
      })
  }
}
