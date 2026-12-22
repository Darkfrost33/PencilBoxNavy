import { HERO } from '../src/roster.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMatch,active,target,applyImpact,finishShot,bearing,accept,propose} from '../src/game.js'
import {launch} from '../src/physics.js'
function shot(i,p,seed=.3,shield=false,cinema=false){
 const g=createMatch([0,1],false,[HERO,HERO],[i,0])
 g.shotSeed=seed
 target(g).shield=Number(shield);g.shieldTime=2.2
 accept(g,propose(g,'aim',{angle:bearing(active(g),target(g),0)}))
 const f=launch(g,p,cinema)
 let r
 for(let k=0;k<400&&!r;k++)r=f.tick(.016)
 assert.ok(r)
 return {f,g,r}
}
test('triple hits are separate contacts, shield intercepts one pellet, others can hit',()=>{
 const {f,r}=shot(4,.74)
 assert.equal(f.contacts.length,3)
 assert.equal(f.balls.length,3)
 assert.ok(r.damage)
 assert.equal(f.contacts.reduce((n,c)=>n+c.damage,0),r.damage)
 const blocked=shot(4,.74,.3,true)
 assert.equal(blocked.r.breaks.length,1)
 assert.equal(blocked.r.hits,2)
 assert.ok(blocked.r.damage>0 && blocked.r.damage<r.damage)
})
test('rabbit can score two real contacts; same seed replays same outcome',()=>{
 let twice
 for(const p of [.67,.7,.72,.73,.74,.75,.76,.77,.78,.79,.8]){
  const {f,r}=shot(3,p)
  if(r.hits===2){
   twice=p
   const replay=shot(3,p,.3,false,true)
   assert.equal(replay.r.damage,r.damage)
   assert.ok(r.damage>0 && f.rabbit.first.damage>0)
   assert.equal(r.opening.damage,f.rabbit.first.damage)
   const t=target(replay.g)
   assert.equal(t.hp,t.max)
   applyImpact(replay.g,replay.r)
   assert.equal(t.hp,t.max-r.damage-r.opening.damage)
   break
  }
 }
 assert.ok(twice)
 const a=shot(3,.4,.1),b=shot(3,.4,.9)
 assert.ok(a.f.rabbit.jumped)
 assert.notEqual(a.r.hit.z,b.r.hit.z)
})
test('clay sticks only on direct hit for exactly one opponent turn',()=>{
 const {g,r}=shot(2,.68)
 applyImpact(g,r)
 finishShot(g)
 assert.equal(g.ap,40)
 finishShot(g)
 finishShot(g)
 assert.equal(g.ap,60)
})
