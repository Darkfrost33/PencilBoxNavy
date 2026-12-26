import * as T from 'three'
import { FLASH_DURATION } from '../effects.js'
import { flashMask } from './flash-ink.js'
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
  return { owners, visibleHit, flash, flashAge: flash?.age ?? null, expansion }
}

const fragmentShader = `
varying vec2 pos;
uniform sampler2D depthMap, bolt, desk;
uniform mat4 inverseVP;
uniform vec4 origins[4];
uniform vec2 flashCentre, flashScale, axis;
uniform int count;
uniform float opacity, radius, burst, contrast;
float zig(float x) { return abs(fract(x)-.5)-.25; }
void main(){
  float shade = smoothstep(.24,.67,length(pos-.5));
  if(count == 0){
    vec2 p = (pos-flashCentre)*flashScale;
    vec2 uv = vec2(dot(p,axis),dot(p,vec2(-axis.y,axis.x)))+.5;
    // Soften the ends on tall phones and in the smaller motion-reduced mask.
    vec2 edge = abs(uv-.5);
    float taper = 1.-smoothstep(.42,.5,max(edge.x,edge.y));
    float mask = texture2D(bolt,uv).a*taper;
    float rim = texture2D(bolt,uv,2.7).a*taper;
    float haze = texture2D(bolt,uv,4.7).a*taper;
    // Push the actual struck hull into silhouette for one accented beat.
    // The directional zoom comes from the live scene, including the ruler.
    vec2 delta = pos-flashCentre;
    vec3 ink = vec3(0.);
    for(int i=0;i<5;i++)
      ink += texture2D(desk,pos-delta*(.016*float(i)*opacity)).rgb*.2;
    float light = dot(ink,vec3(.3,.6,.1));
    vec3 normal = sqrt(ink)*vec3(1.18,.86,.77)*(1.-.6*shade);
    vec3 paper = mix(vec3(.018,.004,.01),vec3(1.,.96,.87),smoothstep(.083,.145,light));
    vec3 back = mix(normal,paper,contrast);
    float heat = min(1.,rim*1.25+haze*1.5);
    back = mix(back,vec3(1.,.013,.063),heat*(1.-contrast*.6));
    back.r += .38*haze;
    gl_FragColor = vec4(mix(back,vec3(.009,.002,.016),mask),opacity);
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
    depthMap: sketch.uniforms.depthMap, inverseVP: sketch.uniforms.inverseVP, desk: sketch.uniforms.paint,
    axis: { value: new T.Vector2() }, contrast: { value: 0 },
    origins: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    flashCentre: { value: new T.Vector2() }, flashScale: { value: new T.Vector2() },
    count: { value: 0 }, radius: { value: 0 }, opacity: { value: 0 }, burst: { value: 0 }, bolt: { value: null },
  }
  const layer = new T.Mesh(sketch.quad.geometry, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: sketch.quad.material.vertexShader, fragmentShader,
  }))
  layer.frustumCulled = false
  const contact = new T.Vector3(), start = new T.Vector3()
  let mask
  return ({ owners, expansion, flash, flashAge: t }, centres, camera, reduced) => {
    if (flash && t >= 0 && t < FLASH_DURATION) {
      uniforms.count.value = 0
      mask ??= flashMask()
      uniforms.bolt.value = mask(t, reduced)
      contact.copy(flash.hit).project(camera)
      start.copy(flash.origin).project(camera)
      uniforms.flashCentre.value.set(contact.x, contact.y).multiplyScalar(.5).addScalar(.5)
      const ratio = camera.aspect
      const axis = uniforms.axis.value.set((contact.x - start.x) * ratio, contact.y - start.y)
      if (axis.lengthSq() < 1e-6) axis.set(1, 0)
      axis.normalize()
      const scale = (reduced ? 1.25 : .49) / Math.min(1, ratio)
      uniforms.flashScale.value.set(ratio * scale, scale)
      uniforms.opacity.value = (reduced ? .34 : 1) * (1 - T.MathUtils.smoothstep(t, .16, FLASH_DURATION))
      uniforms.contrast.value = reduced ? 0 : 1 - T.MathUtils.smoothstep(t, .025, .10)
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
