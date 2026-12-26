import * as T from 'three'
import { paint, random } from '../art.js'
import { detected, impactVisible, inView, isHomeTeam } from '../recon.js'

// Resolve visibility and event timing once for both the camera and the ink.
// An off-screen participant must not pull the camera into unexplored territory.
export function domainFrame(g, flight) {
  const owners = g.boats.filter(b => b.hp && b.domainUntil && detected(g, b))
  const visibleHit = impactVisible(g, flight?.result)
  const flash = visibleHit && flight?.blackFlash && (isHomeTeam(g) || inView(g, flight.blackFlash.hit))
    ? flight.blackFlash : null
  const expansion = flight?.expansion && owners.some(b => b.side === g.turn)
    ? flight.elapsed - flight.expansion.time - (flash ? .25 : 0) : null
  return { owners, visibleHit, flash, flashAge: flash ? flight.elapsed - flash.time : null, expansion }
}

// Keep the lightning still through the hit stop. The branching ink silhouette
// is shared by every impact and never draws from the match's random stream.
function lightning() {
  const map = paint(768, 768, (c) => {
    const rand = random(146)
    c.translate(384, 384)
    const strokes = []
    function bolt(x, y, angle, length, width, fork) {
      const path = new Path2D()
      const steps = fork ? 9 : 5
      const left = [], right = []
      const dx = Math.cos(angle), dy = Math.sin(angle)
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const v = (rand() - .5) * length * (i && i < steps ? .16 : 0)
        const u = t * length + (v < 0 ? v : 0)
        const a = x + u * dx - v * dy, b = y + u * dy + v * dx
        const r = width * (1 - t) * (.36 + .74 * rand())
        left.push([a - r * dy, b + r * dx])
        right.push([a + r * dy, b - r * dx])
        if (fork && i === 4) bolt(a, b, angle + (rand() < .5 ? -.66 : .66), length * .49, width * .41, false)
      }
      for (const p of [...left, ...right.reverse()]) path.lineTo(...p)
      path.closePath()
      strokes.push(path)
    }
    for (const [a, length, width] of [[-.48, 382, 25], [.36, 223, 12], [1.08, 302, 19], [2.65, 384, 32],
      [3.36, 232, 15], [4.13, 335, 18], [5.02, 138, 11]]) {
      bolt(0, 0, a, length, width, length > 250)
    }
    c.lineJoin = 'round'
    c.shadowColor = '#ff0020'
    c.shadowBlur = 13
    c.lineWidth = 7
    c.strokeStyle = '#ff0b2c'
    for (const path of strokes) c.stroke(path)
    c.shadowBlur = 0
    c.fillStyle = '#08030e'
    for (const path of strokes) c.fill(path)
    c.fillStyle = '#fff5de'
    c.beginPath()
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 7 : 18 + rand() * 34
      c.lineTo(r * Math.cos(i * Math.PI / 8), r * Math.sin(i * Math.PI / 8))
    }
    c.fill()
  }, true)
  // This layer composites directly onto the already printed sRGB page.
  map.colorSpace = T.NoColorSpace
  return map
}

const fragmentShader = `
varying vec2 pos;
uniform sampler2D depthMap, bolt;
uniform mat4 inverseVP;
uniform vec4 origins[4];
uniform vec2 flashCentre, flashScale;
uniform int count;
uniform float opacity, radius, burst;
float zig(float x) { return abs(fract(x)-.5)-.25; }
void main(){
  float shade = smoothstep(.24,.67,length(pos-.5));
  if(count == 0){
    vec2 uv = (pos-flashCentre)*flashScale+.5;
    vec4 ink = texture2D(bolt,uv);
    float veil = .29+.42*shade;
    float coverage = mix(veil,1.,ink.a);
    gl_FragColor = vec4(mix(vec3(.06,.012,.04)*veil,ink.rgb,ink.a)/coverage,coverage*opacity);
    return;
  }
  // Recover actual surface points so a wave follows the hills, clips at
  // cover and stays anchored to the desk during a moving camera shot.
  vec4 p = inverseVP*vec4(pos*2.-1.,texture2D(depthMap,pos).r*2.-1.,1.);
  vec3 world = p.xyz/p.w;
  float floorMask = 1.-smoothstep(.22,1.6,world.y);
  float x = world.x+.86*world.z;
  float noise = zig(x*.81)+.27*zig(x*2.5)+.12*zig(x*6.1);
  float first = 1e3, second = 1e3, ring = 1e3;
  vec3 accent = vec3(0.);
  // Nearest and runner-up distances describe one shared seam even in a
  // four-way clash. Never stack multiple translucent domes on the same pixel.
  for(int i=0;i<4;i++){
    if(i>=count) break;
    float distanceOnDesk = length(world.xz-origins[i].xy);
    float d = distanceOnDesk + (i == 0 ? noise : -noise)*.53*burst;
    if(d<first){
      second = first;
      first = d;
      ring = abs(distanceOnDesk-origins[i].w);
      accent = origins[i].z<.5 ? vec3(.32,.73,1.) : vec3(1.,.56,.22);
    }else second = min(second,d);
  }
  float band = radius-first;
  float border = second-first;
  float gap = min(abs(band),border*.5);
  float feather = clamp(fwidth(first),.012,.10);
  float rim = 1.-smoothstep(.032,.062+feather,gap);
  float halo = 1.-smoothstep(.0,.74,gap);
  float area = smoothstep(-.62,.04,band);
  float wash = area*(.36+.24*shade)*burst;
  vec3 colour = mix(vec3(.034,.022,.134)+accent*.055,accent,halo*.87);
  colour = mix(colour,vec3(.94,.98,1.),rim*.9);
  float strength = max(wash,(rim*.92+halo*.56)*smoothstep(-.72,-.05,band)*burst);
  // A quiet ground mark identifies each active owner after expansion.
  float seal = (1.-smoothstep(.028,.06+feather,ring))*.6 + (1.-smoothstep(.0,.34,ring))*.3;
  if(seal>strength){
    colour = accent;
    strength = seal;
  }
  gl_FragColor = vec4(colour,mix(.1*shade*burst,min(.95,strength),floorMask));
}`

// One optional draw after the paper pass. Nothing accumulates between
// frames, so pausing, changing speed and restarting need no effect cleanup.
export function domainEffects(sketch) {
  const uniforms = {
    depthMap: sketch.uniforms.depthMap, inverseVP: sketch.uniforms.inverseVP,
    origins: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    flashCentre: { value: new T.Vector2() }, flashScale: { value: new T.Vector2() },
    count: { value: 0 }, radius: { value: 0 }, opacity: { value: 0 }, burst: { value: 0 }, bolt: { value: null },
  }
  const layer = new T.Mesh(sketch.quad.geometry, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: sketch.quad.material.vertexShader, fragmentShader,
  }))
  layer.frustumCulled = false
  const contact = new T.Vector3()
  return ({ owners, expansion, flash, flashAge: t }, centres, camera, reduced) => {
    if (flash && t >= 0 && t < .29) {
      uniforms.count.value = 0
      uniforms.bolt.value ??= lightning()
      contact.copy(flash.hit).project(camera)
      uniforms.flashCentre.value.set(contact.x, contact.y).multiplyScalar(.5).addScalar(.5)
      const ratio = camera.aspect
      const size = reduced ? .55 : .76 + .32 * Math.sqrt(t / .29)
      uniforms.flashScale.value.set(Math.max(1, ratio) / size, Math.max(1, 1 / ratio) / size)
      uniforms.opacity.value = (reduced ? .45 : 1) * (1 - T.MathUtils.smoothstep(t, .04, .29))
    } else {
      const count = owners.length
      if (!count) return
      owners.forEach((b, i) => {
        const mid = centres[b.side]
        uniforms.origins.value[i].set(mid.x, mid.z, b.teamSlot, .5 * Math.hypot(mid.w, mid.d) + .61)
      })
      const age = expansion ?? 1
      uniforms.count.value = count
      uniforms.burst.value = reduced || age < 0 ? 0 : 1 - T.MathUtils.smoothstep(age, .4, .69)
      uniforms.radius.value = 3.66 + age * (count > 1 ? 30 : 36)
    }
    const renderer = sketch.renderer
    const clear = renderer.autoClear
    try {
      renderer.autoClear = false
      renderer.render(layer, sketch.camera)
    } finally {
      renderer.autoClear = clear
    }
  }
}
