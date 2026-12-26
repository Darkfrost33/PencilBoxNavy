import * as T from 'three'
import { IMPACT_DELAY, IMPACT_RELEASE } from '../effects.js'
import { detected, impactVisible, inView, isHomeTeam } from '../recon.js'

// Resolve visibility and event timing once for the camera and the effects.
// An off-screen participant must not pull the camera into unexplored territory.
export function domainFrame(g, flight, reduced = false) {
  const owners = g.boats.filter(b => b.hp && b.domainUntil && detected(g, b))
  const visibleHit = impactVisible(g, flight?.result)
  const flash = visibleHit && flight?.blackFlash && (isHomeTeam(g) || inView(g, flight.blackFlash.hit))
    ? flight.blackFlash : null
  const expansion = flight?.expansion && owners.some(b => b.side === g.turn)
    ? flight.elapsed - flight.expansion.time - (flash ? .25 : 0) : null
  const silhouette = !!flash && !reduced && flash.age >= IMPACT_DELAY && flash.age < IMPACT_RELEASE &&
    detected(g, g.boats[flash.victim])
  return { owners, visibleHit, flash, flashAge: flash?.age ?? null, expansion, silhouette }
}

const fragmentShader = `
varying vec2 pos;
uniform sampler2D depthMap;
uniform mat4 inverseVP;
uniform vec4 origins[4];
uniform vec2 axis;
uniform int count;
uniform bool silhouette;
uniform float radius, burst, progress, aspect;
float zig(float x) { return abs(fract(x)-.5)-.25; }
// Each strip has one tapered highlight. Move the tip along the incoming
// tangent, keeping the gaps stable even while the impact camera shakes.
float streaks(vec2 uv, float rows, float seed){
  float row = uv.y*rows;
  float id = floor(row)+seed;
  vec3 rnd = fract(sin(id*vec3(7.53,34.71,17.21))*1543.7);
  float tip = rnd.x*1.65-.84 + (progress-.36)*(.92+rnd.z*.61);
  float u = (tip-uv.x)/(.12+.37*rnd.z);
  float y = abs(fract(row)-.18-.64*rnd.y);
  float width = (.026+.094*rnd.x*rnd.x)*(1.-clamp(u,0.,1.));
  float aa = .55*fwidth(row);
  float body = 1.-smoothstep(width-aa,width+aa,y);
  return body*smoothstep(0.,.045,u)*(1.-smoothstep(.25,1.,u))*(.44+.56*rnd.y);
}
void main(){
  // Recover actual surface points so a wave follows the hills, clips at
  // cover and stays anchored to the desk during a moving camera shot.
  float depth = texture2D(depthMap,pos).r;
  vec4 p = inverseVP*vec4(pos*2.-1.,depth*2.-1.,1.);
  vec3 world = p.xyz/p.w;
  if(count == 0){
    vec2 offset = (pos-.5)*vec2(aspect,1.)/max(1.,aspect);
    vec2 uv = vec2(dot(offset,axis),dot(offset,vec2(-axis.y,axis.x)));
    float speed = max(streaks(uv,55.,41.),.62*streaks(uv,102.,98.));
    if(silhouette){
      gl_FragColor = vec4(vec3(1.),step(.99999,depth)*smoothstep(.10,.22,speed));
      return;
    }
    float background = 1.-smoothstep(.04,.21,world.y);
    float fade = 1.-smoothstep(.38,1.,progress);
    gl_FragColor = vec4(1.,.96,.82,speed*background*fade);
    return;
  }
  float shade = smoothstep(.24,.67,length(pos-.5));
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
    depthMap: sketch.uniforms.depthMap, inverseVP: sketch.uniforms.inverseVP, silhouette: sketch.uniforms.silhouette,
    axis: { value: new T.Vector2() }, aspect: { value: 1 }, progress: { value: 0 },
    origins: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    count: { value: 0 }, radius: { value: 0 }, burst: { value: 0 },
  }
  const layer = new T.Mesh(sketch.quad.geometry, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: sketch.quad.material.vertexShader, fragmentShader,
  }))
  layer.frustumCulled = false
  const contact = new T.Vector3(), start = new T.Vector3()
  return ({ owners, expansion, flash, flashAge: t }, centres, camera, reduced) => {
    const duration = .32, streakAge = t - IMPACT_DELAY
    if (!reduced && flash && streakAge >= 0 && streakAge < duration) {
      uniforms.count.value = 0
      contact.copy(flash.hit).project(camera)
      start.copy(flash.hit).addScaledVector(flash.incoming, -.03).project(camera)
      uniforms.aspect.value = camera.aspect
      uniforms.progress.value = streakAge / duration
      const axis = uniforms.axis.value.set((contact.x - start.x) * camera.aspect, contact.y - start.y)
      if (axis.lengthSq() < 1e-6) axis.set(1, 0)
      axis.normalize()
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
