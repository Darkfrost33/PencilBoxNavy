import { HERO } from '../src/roster.js'
import { t as message } from '../src/i18n.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {active,target,createMatch,RAD,restore,prepareTurn,applyImpact,inSupply,commitPosition,propose,finishShot,accept,aimError} from '../src/game.js'
import {rookie,schoolMatch} from '../src/season.js'
import {launch} from '../src/physics.js'
function step(g) {
 const b=active(g), s=g.supply
 assert.ok(s)
 const a=propose(g,'move',{dx:s.x-b.x,dz:s.z-b.z})
 assert.ok(accept(g,a))
 assert.ok(inSupply(g))
 return a
}
test('all starting loadouts in stages 3-12 have a reachable first drop and undo cannot collect it',()=>{
 for(let i=2;i<12;i++)for(let hull=0;hull<4;hull++){
   const g=schoolMatch({...rookie(),hull},i)
   assert.equal(g.supply,null)
   g.round=3
   for(g.turn=0;g.turn<2;g.turn++){
     g.ap=60
     active(g).shield=false
     prepareTurn(g)
     const a=step(g)
     restore(g,a.from)
     assert.ok(!inSupply(g))
     assert.equal(commitPosition(g),'')
     assert.ok(!active(g).shield)
     prepareTurn(g)
     step(g)
     assert.equal(commitPosition(g), message('supply.shieldPickup', { count: 2 }))
     assert.equal(commitPosition(g),'')
     assert.ok(active(g).shield)
     assert.ok(active(g).evaded)
     prepareTurn(g)
     assert.equal(g.supply,null)
   }
 }
})
test('a shield blocks an actual would-be KO, consumed only on live impact',()=>{
 const g=createMatch([0,1],true,[HERO,HERO])
 target(g).shield=1;g.shieldTime=2
 active(g).angle=23*RAD
 const f=launch(g,.59)
 const r=f.tick(3)
 assert.ok(r.blocked)
 assert.equal(r.damage,0)
 assert.equal(r.slip,'')
 assert.ok(target(g).shield)
 applyImpact(g,r)
 assert.ok(!target(g).shield)
 assert.ok(launch(g,.59).tick(3).fall)
})
test('repair caps at max, moving breaks CPU aim, campaign accuracy improves each stage',()=>{
 const g=createMatch()
 active(g).lastPickup='shield'
 g.round=3
 active(g).hp-=8
 prepareTurn(g)
 step(g)
 assert.equal(commitPosition(g), message('supply.repairPickup', { amount: 8 }))
 assert.equal(active(g).hp,active(g).max)
 finishShot(g)
 const evaded=aimError(g)
 target(g).evaded=false
 assert.ok(evaded>aimError(g))
 for(let i=1;i<12;i++)assert.ok(aimError(schoolMatch(rookie(),i-1))>aimError(schoolMatch(rookie(),i)))
})
