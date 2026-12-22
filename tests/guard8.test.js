import { HERO } from '../src/roster.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMatch,active,target,applyImpact,commitPosition,prepareTurn,RAD,accept,propose,aimError,finishShot} from '../src/game.js'
import {guardPose} from '../src/guard.js'
import {launch} from '../src/physics.js'
import {schoolMatch,rookie} from '../src/season.js'
import {shotBonus} from '../src/roster.js'
test('a lethal shot can hit a moving shield or fly through the gap; flight probes do not consume plates',()=>{
 for(const clock of [0,2,5.2]){
 const g=createMatch([0,1],false,[HERO,3])
 const b=target(g)
 active(g).angle=23*RAD;g.shieldTime=clock;g.shotSeed=.32
 const a=launch(g,.59),probe=launch(g,.59,false).tick(4)
 let r;for(let i=0;i<250&&!r;i++)r=a.tick(.027)
 assert.equal(r.part,probe.part)
 assert.equal(b.shield,2)
 assert.equal(!!r.blocked,clock===2)
 applyImpact(g,r)
 assert.equal(b.shield,clock===2?1:2)
 assert.equal(b.hp,clock===2?b.max:0)
 }
})
test('pickups stack at full hp on later turns, even spacing, only struck slot gone',()=>{
 const g=createMatch([0,1],false,[HERO,3])
 g.turn=1;g.round=3;prepareTurn(g)
 const b=active(g)
 assert.ok(accept(g,propose(g,'move',{dx:g.supply.x-b.x,dz:g.supply.z-b.z})))
 commitPosition(g);assert.equal(b.shield,4)
 const p=guardPose(b,0,1),q=guardPose(b,2,1)
 assert.ok(Math.abs(q.yaw-p.yaw-Math.PI)<1e-5)
 const h=createMatch([0,1],false,[HERO,3]);target(h).shield=2
 active(h).angle=23*RAD;h.shieldTime=2
 const r=launch(h,.59).tick(4)
 assert.equal(r.breaks.length,1)
 const survivor=guardPose(target(h),1-r.breaks[0].index,4)
 applyImpact(h,r)
 assert.equal(target(h).shield,1)
 assert.deepEqual(survivor,guardPose(target(h),0,4))
})
test('book defense precedes wider three player recipe; class leader second gun counterplay',()=>{
 const a=schoolMatch(rookie(),4),b=schoolMatch(rookie(),5)
 assert.ok(a.ground.arcLesson && a.boats.length===2)
 assert.equal(b.ground.blocks.filter(o=>o.kind==='books').length,2)
 assert.ok(b.ground.scale>1.2 && b.ground.hills.length && b.props.length)
 const g=schoolMatch(rookie(),9);finishShot(g)
 const c=active(g),power=shotBonus(c,0),error=aimError(g)
 finishShot(g);assert.equal(shotBonus(c,1),power*1.25)
 assert.equal(aimError(g),error*.5)
 c.disabled=[0];assert.equal(shotBonus(c,1),power)
})
test('second hop can sink a target with less HP than the unscaled collision',()=>{
 const g=createMatch([0,1],false,[5,5],[3,0]);g.shotSeed=.3
 const t=target(g), b=active(g)
 b.angle=Math.atan2(b.z-t.z,t.x-b.x);t.hp=21
 const r=launch(g,.75).tick(4)
 assert.equal(r.opening.damage,15)
 assert.equal(r.damage,6)
 assert.equal(t.hp,21)
 applyImpact(g,r)
 assert.equal(t.hp,0)
})
test('repair can add a real plate before bounce two, with no mutation from the camera probe',()=>{
 const g=createMatch([0,1],false,[5,5],[3,0]);g.shotSeed=.3
 const t=target(g),b=active(g)
 b.angle=Math.atan2(b.z-t.z,t.x-b.x);t.hp=77;t.boss={id:'spare'}
 const f=launch(g,.75);const r=f.tick(4)
 assert.equal(f.plates.length,2)
 assert.equal(t.hp,77);assert.equal(t.shield,0)
 applyImpact(g,r)
 assert.equal(t.shield,2);assert.equal(t.hp,77-15+25-r.damage)
})
test('all starting loadouts can reach the authored opening supplies for both large maps',()=>{
 for(const stage of [5,6]) for(let hull=0;hull<4;hull++){
  const g=schoolMatch({...rookie(),hull},stage)
  g.round=3
  for(g.turn=0;g.turn<3;g.turn++){
   prepareTurn(g)
   const {x,z}=g.ground.drops[g.turn]
   assert.deepEqual([g.supply.x,g.supply.z],[x,z])
   assert.equal(propose(g,'move',{dx:x-active(g).x,dz:z-active(g).z}).issue,'')
  }
 }
})
