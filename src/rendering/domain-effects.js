import * as T from 'three'
import {
  DOMAIN_WAVE, DOMAIN_BREAK, DOMAIN_SOLO_END, DOMAIN_CLASH_END, DOMAIN_FADE, DOMAIN_RELEASE,
  domainCue, domainEndCue,
} from '../domain-timing.js'
import { IMPACT_DELAY, IMPACT_RELEASE } from '../effects.js'
import { detected, impactVisible, inView, isHomeTeam } from '../recon.js'

// Resolve visibility and event timing once for the camera and the effects.
// An off-screen participant must not pull the camera into unexplored territory.
export function domainFrame(g, flight, reduced = false, clock = 0) {
  const ending = domainEndCue(g, flight, reduced)
  const owners = g.boats.filter(b =>
    b.hp && b.domainUntil && b.side !== flight?.domainEnd?.side && detected(g, b))
  const visibleHit = impactVisible(g, flight?.result)
  const flash = visibleHit && flight?.blackFlash && (isHomeTeam(g) || inView(g, flight.blackFlash.hit))
    ? flight.blackFlash : null
  const cue = domainCue(g, flight, reduced)
  const silhouette = !!flash && !reduced && flash.age >= IMPACT_DELAY && flash.age < IMPACT_RELEASE &&
    detected(g, g.boats[flash.victim])
  return {
    owners, ending, visibleHit, flash, flashAge: flash?.age ?? null, silhouette, clock,
    expansion: cue?.expansion ?? null, participants: cue?.participants ?? [], clash: !!cue?.clash,
  }
}

const fragmentShader = `
varying vec2 pos;
uniform sampler2D depthMap;
uniform mat4 inverseVP;
uniform vec4 origins[4];
uniform vec2 axis, centre;
uniform int count, fronts;
uniform bool silhouette;
uniform float radius, burst, progress, aspect;
uniform float clock, push, fracture, releasePhase;
float zig(float x) { return abs(fract(x)-.5)-.25; }
float stroke(float distance, float width, float pixel){
  return clamp((width-abs(distance))/pixel+.5,0.,1.)*min(1.,2.*width/pixel);
}
// A moving swell gives each full-length pen stroke a sense of direction.
// Different spacing for the hairlines keeps the bundles irregular.
float speedLines(vec2 uv){
  float row = uv.y*15.;
  float pixel = length(vec2(dFdx(row),dFdy(row)));
  float id = floor(row)+37.;
  vec4 rnd = fract(sin(id*vec4(7.53,34.71,17.21,8.97))*1543.7);
  float d = fract(row)-(.14+.72*rnd.x);
  float sweep = progress*(1.8+.85*rnd.z)-.41+1.08*(rnd.w-.5);
  float along = uv.x-sweep;
  float pressure = max(0.,1.-abs(along)*mix(1.45,5.,step(0.,along)));
  float width = .012+(.018+.093*rnd.y*rnd.y)*pressure;
  float mainLine = stroke(d,width,pixel);
  float side = rnd.x < .5 ? 1. : -1.;
  float twin = stroke(d-side*(.08+.24*rnd.z),.006+.012*pressure,pixel);
  float fineRow = row*1.83;
  vec2 bristle = fract(sin((floor(fineRow)+51.)*vec2(4.91,12.23))*959.6);
  float fine = stroke(fract(fineRow)-.1-.8*bristle.x, .012+.01*bristle.y, pixel*1.83);
  // Leave a clear lane through the hit so the ruler reads in silhouette.
  float bundle = step(1.,abs(row))*max(mainLine,step(.24,rnd.y)*twin);
  return max(bundle,step(2.,abs(fineRow))*step(.35,bristle.y)*fine);
}
float grain(vec2 cell){
  vec3 p = fract(cell.xyx*vec3(.1031,.1030,.0973));
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 ink(float team){
  if(team<.5) return vec3(.14,.69,1.);
  if(team<1.5) return vec3(1.,.43,.075);
  return team<2.5 ? vec3(.08,.96,.68) : vec3(.78,.39,1.);
}
// The broken inner orbit and a few moving four-point glints distinguish
// active domains from the dashed aiming circle on the current player.
vec4 seal(vec2 delta, float distanceToRing, float team, float aa){
  float u = atan(delta.y,delta.x)*.159155 + clock*.052;
  float rim = stroke(distanceToRing,.054,aa);
  float halo = 1.-smoothstep(.0,.41,abs(distanceToRing));
  float arc = stroke(distanceToRing+.16,.019,aa)*smoothstep(.3,.46,abs(fract(u*5.)-.5));
  float cell = u*9.;
  float id = grain(vec2(mod(floor(cell),9.),team+1.));
  vec2 ray = abs(vec2((fract(cell)-.5)*2.8,distanceToRing-.12-.34*id));
  float star = 1.-smoothstep(.20,.20+aa,max(ray.x,ray.y)+min(ray.x,ray.y)*4.);
  star *= .53+.47*sin(id*49.+clock*4.);
  return vec4(mix(ink(team),vec3(1.),star*.96+rim*.18),
              max(star,min(.96,.32*halo+.69*rim+.68*arc)));
}
// The seal loosens into spinning arcs. Stagger the glints around the
// circumference so they lift off one by one as the arcs curl inwards.
vec4 dissolveSeal(vec2 delta, float ring, float radius, float team, float aa){
  float t = releasePhase;
  vec4 base = seal(delta,ring,team,aa);
  float pull = smoothstep(.24,.95,t);
  float boost = smoothstep(.0,.27,t);
  float angle = atan(delta.y,delta.x)*.159155;
  float line = ring-.42*boost+radius*.71*pull;
  float sector = fract(angle*5.+t*t*1.9);
  float trail = smoothstep(.07,.87,sector)*(1.-smoothstep(.91,1.,sector));
  float arc = line+.57*(sector-.5)*pull;
  float rim = stroke(arc,.095,aa)+.45*stroke(arc+.21,.032,aa);
  float glow = 1.-smoothstep(.0,.62,abs(arc));
  float wave = (rim+.54*glow)*mix(1.,trail,boost)*(1.-smoothstep(.41,.84,t));
  float cell = (angle-.074*t*t)*24.;
  float id = grain(vec2(mod(floor(cell),24.),team+3.));
  float life = clamp((t-.1*id-.11)/(.53+.25*id),0.,1.);
  float travel = life*(2.-life);
  vec2 p = vec2((fract(cell)-.5)*1.18,ring-travel*(.56+1.96*id)+life*life*.33);
  p = abs(p);
  float size = (.11+.19*id)*sin(life*3.14159);
  float star = (1.-smoothstep(size,size+aa,max(p.x,p.y)+2.9*min(p.x,p.y)))*
               smoothstep(.0,.13,life)*(1.-smoothstep(.7,1.,life));
  float echo = stroke(ring-1.62*travel,.036,aa)*.36*(1.-pull);
  vec3 accent = ink(team);
  vec3 tint = mix(accent,vec3(1.,.99,.83),max(star,.74*min(1.,rim)));
  return mix(base,vec4(tint,clamp(max(wave+echo,star),0.,1.)),smoothstep(.0,.17,t));
}
// Back-project two departing sheets of shattered glass. A skewed triangle
// lattice with a random diagonal splits into shards at different speeds.
vec4 shards(vec2 xy, vec3 accent, float aa){
  vec2 local = vec2(dot(xy,axis),dot(xy,vec2(-axis.y,axis.x)));
  float t = fracture;
  float r = length(local);
  float travel = t*(1.8-t);
  vec2 glass = vec2(abs(local.x)-travel*3.3,local.y)/(1.+.65*travel);
  vec2 grid = mat2(.62,.1,-.23,.57)*glass+sign(local.x)*2.7;
  grid += vec2(.44,.53)*vec2(zig(grid.y*.66),zig(grid.x*.52));
  vec2 cell = floor(grid), uv = fract(grid);
  if(grain(cell)>.5) uv.x = 1.-uv.x;
  if(uv.x+uv.y>1.) { uv=1.-uv; cell+=34.; }
  float id = grain(cell+7.);
  float edge = min(min(uv.x,uv.y),(1.-uv.x-uv.y)*.707);
  float cut = edge-travel*(.14+.26*id);
  float piece = smoothstep(-aa,aa,cut)*(1.-smoothstep(.13+.32*id,.7+.3*id,t));
  piece *= smoothstep(-.08,.02,glass.x);
  float glitter = max(1.-smoothstep(.0,.03+aa,cut),1.-smoothstep(.0,.09,abs(uv.y+id-t*2.)));
  vec3 colour = mix(accent*(.23+id*.89),vec3(1.),glitter*(1.-t));
  float pulse = 1.-smoothstep(.0,.96,abs(r-26.*travel));
  float spoke = atan(local.y,local.x)*17.;
  float ray = grain(vec2(floor(spoke),2.));
  float slash = (1.-smoothstep(.01,.10,abs(fract(spoke)-.18-.64*ray))) *
                (1.-smoothstep(.0,3.+3.*ray,abs(r-(15.+11.*ray)*travel)));
  float light = max(pulse,slash)*(1.-smoothstep(.26,.68,t));
  return vec4(mix(colour,vec3(1.),light),max(piece*(.68+.30*glitter),light));
}
void main(){
  // Recover actual surface points so a wave follows the hills, clips at
  // cover and stays anchored to the desk during a moving camera shot.
  float depth = texture2D(depthMap,pos).r;
  vec4 p = inverseVP*vec4(pos*2.-1.,depth*2.-1.,1.);
  vec3 world = p.xyz/p.w;
  if(count == 0){
    // Project the viewport onto the tangent and its normal. Both axes now
    // span a whole screen, including steep shots on a portrait display.
    vec2 size = vec2(aspect,1.);
    vec2 normal = vec2(-axis.y,axis.x);
    vec2 uv = vec2(dot((pos-.5)*size,axis)/dot(size,abs(axis)),
                   dot((pos-centre)*size,normal)/dot(size,abs(normal)));
    float speed = speedLines(uv);
    if(silhouette){
      // Keep a narrow black gutter between the white lid and any passing line.
      vec2 pad = .012*min(1.,aspect)/size;
      float edge = min(texture2D(depthMap,pos+axis*pad).r,texture2D(depthMap,pos-axis*pad).r);
      edge = min(edge,min(texture2D(depthMap,pos+normal*pad).r,texture2D(depthMap,pos-normal*pad).r));
      gl_FragColor = vec4(vec3(1.),step(.99999,min(depth,edge))*speed);
      return;
    }
    float background = 1.-smoothstep(.04,.21,world.y);
    float fade = 1.-smoothstep(.38,1.,progress);
    gl_FragColor = vec4(1.,.96,.82,speed*background*fade*.55);
    return;
  }
  // Reject steep faces of the case and other cover to avoid stretching a
  // fragment of glass vertically. Low slopes still carry the wave.
  vec3 normal = cross(dFdx(world),dFdy(world));
  float floorMask = (1.-smoothstep(.19,1.25,world.y)) *
                    smoothstep(.48,.85,abs(normal.y)/max(length(normal),.000001));
  float aa = clamp(max(fwidth(world.x),fwidth(world.z)),.012,.095);
  float first = 1e3, second = 1e3, team = 0.;
  vec4 orbit = vec4(0.);
  vec2 xy = world.xz-centre;
  float x = dot(xy,vec2(-axis.y,axis.x));
  float noise = zig(x*.83+progress*3.)+.38*zig(x*2.8-progress*5.)+.17*zig(x*7.1+progress*8.);
  // Event participants lead the array. An allied bystander keeps its seal
  // throughout the burst but cannot steal part of the shared boundary.
  for(int i=0;i<4;i++){
    if(i>=count) break;
    vec2 delta = world.xz-origins[i].xy;
    float d = length(delta);
    float ring = d-origins[i].w;
    // Leave the raised tray inside each seal legible through the break.
    if(ring<0.) floorMask*=1.-smoothstep(.04,.17,world.y)*(1.-smoothstep(-.72,-.25,ring));
    if(i==0 && releasePhase>=0.){
      if(ring<2.65) orbit=dissolveSeal(delta,ring,origins[i].w,origins[i].z,aa);
    }else if(abs(ring)<.82 && (i>=fronts || fracture<=0.)){
      vec4 mark = seal(delta,ring,origins[i].z,aa);
      if(mark.a>orbit.a) orbit=mark;
    }
    if(i>=fronts) continue;
    if(fronts>1) d += (i==fronts-1 ? 1. : -1.)*(push+noise*.85);
    if(d<first){
      second = first;
      first = d;
      team = origins[i].z;
    }else second = min(second,d);
  }
  if(burst<=0.){
    gl_FragColor=vec4(orbit.rgb,orbit.a*floorMask);
    return;
  }
  vec3 accent = ink(team);
  vec4 paint;
  if(fracture>0.){
    paint=shards(xy,accent,aa);
  }else{
    float n = world.x+world.z*.79;
    float band = radius-first+.36*zig(n+.7*progress)+.12*zig(n*5.-progress*5.);
    float border = .5*(second-first);
    float gap = min(abs(band),border);
    float rim = 1.-smoothstep(.032,.085+aa,gap);
    float glow = 1.-smoothstep(.0,.99,gap);
    float area = smoothstep(-.72,.06,band);
    float echo = stroke(band-.74,.034,aa)*(.5+zig(n*.3));
    float fork = stroke(border-.36-noise,.037,aa)*smoothstep(-.12,.27,noise);
    float dots = 1.-smoothstep(.14,.14+aa*3.,length(fract(world.xz*3.2)-.5));
    float shade = smoothstep(.18,.68,length(pos-.5));
    vec3 tint = mix(vec3(.026,.022,.115),accent,.18+.14*dots);
    tint = mix(tint,accent,min(1.,glow+echo+fork));
    paint.rgb = mix(tint,vec3(.98,1.,1.),max(rim,fork*.74));
    paint.a = area*min(.99,.46+.2*shade+.6*glow+.46*echo+.31*fork);
  }
  paint.a*=burst;
  if(orbit.a>paint.a) paint=orbit;
  gl_FragColor=vec4(paint.rgb,paint.a*floorMask);
}`

// One optional draw after the paper pass. Nothing accumulates between
// frames, so pausing, changing speed and restarting need no effect cleanup.
export function domainEffects(sketch) {
  const uniforms = {
    depthMap: sketch.uniforms.depthMap, inverseVP: sketch.uniforms.inverseVP, silhouette: sketch.uniforms.silhouette,
    axis: { value: new T.Vector2() }, centre: { value: new T.Vector2() },
    aspect: { value: 1 }, progress: { value: 0 },
    origins: { value: Array.from({ length: 4 }, () => new T.Vector4()) },
    count: { value: 0 }, fronts: { value: 0 }, radius: { value: 0 }, burst: { value: 0 },
    clock: { value: 0 }, push: { value: 0 }, fracture: { value: 0 }, releasePhase: { value: -1 },
  }
  const layer = new T.Mesh(sketch.quad.geometry, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: sketch.quad.material.vertexShader, fragmentShader,
  }))
  layer.frustumCulled = false
  const contact = new T.Vector3(), start = new T.Vector3()
  return ({ owners, ending, participants, clash, clock, expansion, flash, flashAge: t }, centres, camera, reduced) => {
    const duration = .32, streakAge = t - IMPACT_DELAY
    if (!reduced && flash && streakAge >= 0 && streakAge < duration) {
      uniforms.count.value = 0
      contact.copy(flash.hit).project(camera)
      start.copy(flash.hit).addScaledVector(flash.incoming, -.03).project(camera)
      uniforms.aspect.value = camera.aspect
      uniforms.progress.value = streakAge / duration
      uniforms.centre.value.set(.5+.5*contact.x, .5+.5*contact.y)
      const axis = uniforms.axis.value.set((contact.x - start.x) * camera.aspect, contact.y - start.y)
      if (axis.lengthSq() < 1e-6) axis.set(1, 0)
      axis.normalize()
    } else {
      const age = expansion ?? -1
      const end = clash ? DOMAIN_CLASH_END : DOMAIN_SOLO_END
      const showing = !reduced && age >= 0 && age < end
      const fronts = showing ? participants.length : 0
      const releasing = ending && !reduced
      if (!fronts && !owners.length && !releasing) return
      let count = 0
      function addOrigin(b) {
        const mid = centres[b.side]
        uniforms.origins.value[count++].set(mid.x, mid.z, b.teamSlot, .5 * Math.hypot(mid.w, mid.d) + .61)
      }
      uniforms.releasePhase.value = releasing
        ? Math.max(0, (ending.elapsed - DOMAIN_RELEASE) / (DOMAIN_FADE - DOMAIN_RELEASE)) : -1
      if (releasing) addOrigin(ending.boat)
      if (fronts) participants.forEach(addOrigin)
      for (const b of owners) if (!fronts || !participants.includes(b)) addOrigin(b)
      uniforms.count.value = count
      uniforms.fronts.value = fronts
      uniforms.clock.value = reduced ? 0 : clock
      const wave = Math.max(0, age - DOMAIN_WAVE)
      const smooth = T.MathUtils.smoothstep
      uniforms.burst.value = fronts ? smooth(wave, 0, .075) * (1 - smooth(age, end - .34, end)) : 0
      uniforms.fracture.value = clash ? Math.max(0, (age - DOMAIN_BREAK) / (end - DOMAIN_BREAK)) : 0
      if (fronts) {
        const centre = uniforms.centre.value, axis = uniforms.axis.value
        const near = uniforms.origins.value[0], far = uniforms.origins.value[fronts - 1]
        centre.set((near.x + far.x) / 2, (near.y + far.y) / 2)
        axis.set(far.x - near.x, far.y - near.y)
        const span = axis.length()
        if (span > 0) axis.normalize()
        else axis.set(1, 0)
        uniforms.radius.value = 3.25 + wave * Math.max(32, span * 1.65)
        uniforms.progress.value = Math.min(wave, DOMAIN_BREAK - DOMAIN_WAVE)
        const tension = smooth(wave, .12, .32) * (1 - smooth(age, DOMAIN_BREAK - .14, DOMAIN_BREAK))
        uniforms.push.value = Math.sin(wave * 19) * .92 * tension
      }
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
