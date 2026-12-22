import { t as message } from '../src/i18n.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createMatch,active,prepareTurn,isCPU,applyImpact,finishShot,accept,propose,legal,commitPosition,inSupply,workingGuns,target,ended,bearing} from '../src/game.js'
import {schoolMatch,rookie,graduate,availableGear,prizeAt} from '../src/season.js'
import {mapFor} from '../src/grounds.js'
import {cpuPlan} from '../src/tactics.js'
import {Flight,launch} from '../src/physics.js'
const clean=(n=4,map=0)=>createMatch(Array(n).fill(0),false,Array(n).fill(5),Array(n).fill(0),map)
test('all combinations of starting hulls for 3/4 players, on all maps, clear every other ship and obstacle',()=>{
 for(const n of [3,4])for(let i=0;i<4**n;i++){
  const types=Array.from({length:n},(_,j)=>Math.floor(i/4**j)%4)
  for(let map=0;map<8;map++){
   const g=createMatch(types,false,undefined,undefined,map)
   for(const b of g.boats)assert.equal(legal(b,g.boats.filter(c=>b!==c),mapFor(g),g.props),'')
  }
 }
})
test('ruler and case cannot run over a third player, gone after knockout',()=>{
 const g=clean()
 const c=g.boats[3]
 Object.assign(c,{x:.7,z:4.25})
 g.foe=1
 assert.equal(propose(g,'move',{dx:4}).issue, message('move.boat'))
 c.hp=0
 assert.equal(propose(g,'move',{dx:4}).issue,'')
})
test('counter rotates past eliminated players including host, increments and resolves on last survivor',()=>{
 const g=clean()
 finishShot(g);assert.equal(g.turn,1)
 applyImpact(g,{victim:0,part:'hull',damage:100});finishShot(g)
 assert.equal(g.turn,2);assert.equal(g.phase,'aim')
 applyImpact(g,{victim:3,part:'hull',damage:100});finishShot(g)
 assert.equal(g.turn,1);assert.equal(g.round,2);assert.equal(g.phase,'aim')
 applyImpact(g,{victim:2,part:'hull',damage:100});finishShot(g)
 assert.equal(g.phase,'over');assert.equal(g.turn,1)
})
test('twin can eliminate 2 distinct players in one turn',()=>{
 const g=createMatch([3,0,0],false)
 applyImpact(g,{victim:1,part:'hull',damage:100})
 finishShot(g)
 assert.equal(g.turn,0);assert.equal(g.gun,1);assert.equal(g.foe,2)
 applyImpact(g,{victim:2,part:'hull',damage:100});finishShot(g)
 assert.equal(g.phase,'over')
})
test('four-player shots hit the actual hull, not assumed opponent; no phantom obstacles',()=>{
 const g=clean();g.shotSeed=.5;g.foe=1;g.boats[0].angle=0;g.boats[3].angle=Math.PI
 let found
 for(let i=69;i<76;i++){let f=launch(g,i/100),r=f.tick(4);if(r.damage&&r.part==='hull'){found=r;assert.equal(f.target.side,3);break}}
 assert.equal(found.victim,3)
 applyImpact(g,found);assert.equal(g.boats[1].hp,100);assert.ok(g.boats[3].hp<100)
 g.boats[3].hp=0;g.foe=1
 const f=new Flight(g,.63);assert.equal(f.racks.size,2);assert.equal(f.tick(4).damage,0)
})
test('two boats in a spread resolve shield, paint, damage independently',()=>{
 const g=clean();const [b,r,v,w]=g.boats;b.angle=0;r.angle=w.angle=Math.PI;b.loads[0]=4;b.pilot=6;b.perk={skill:'paint',trait:message('skill.paint.name')}
 g.shieldTime=2;Object.assign(r,{z:1.6,shield:1});Object.assign(w,{z:6.3,painted:true});v.hp=0
 const f=new Flight(g,.64)
 const result=f.tick(4)
 const hit=[result,...(result.others||[])]
 assert.equal(hit.length,1)
 assert.ok(hit.find(o=>o.victim===3)?.detonated)
 assert.equal(result.breaks[0].victim,1)
 applyImpact(g,result);assert.equal(r.shield,0);assert.equal(r.hp,100);assert.ok(w.hp<=82);assert.equal(w.painted,false)
})
test('mixed stages rotate CPU targets (including other CPU) and require all opponents down for the prize',()=>{
 for(const [stage,n] of [[5,3],[6,3],[8,4]]){
  const s={...rookie(),cleared:stage},g=schoolMatch(s)
  assert.equal(g.boats.length,n)
  finishShot(g);assert.ok(isCPU(g));assert.ok(g.foe>0)
  assert.notEqual(g.foe,g.turn)
  const defeated=schoolMatch(s);finishShot(defeated)
  applyImpact(defeated,{victim:0,part:'hull',damage:100});finishShot(defeated);assert.ok(ended(defeated));assert.ok(!graduate(s,defeated))
  g.turn=0;g.phase='over';g.boats[1].hp=0
  assert.ok(!graduate(s,g))
  g.boats.slice(2).forEach(b=>b.hp=0)
  assert.ok(graduate(s,g))
 }
})
test('boss-exclusive powers, consumable repair, no borrowed rule on student or free teachers',()=>{
 for(let i of [10,11]){
  const g=schoolMatch({...rookie(),trait:i},i),[b,t]=g.boats
  assert.ok(t.boss);assert.ok(!b.boss)
  assert.equal(createMatch([0,0],false,[10,11]).boats.some(o=>o.boss),false)
  if(i===10){
    assert.equal(t.hp,150);applyImpact(g,{part:'hull',damage:80})
    assert.equal(t.hp,95);assert.equal(t.shield,2)
    applyImpact(g,{part:'shield',damage:0,blocked:true,breaks:[{victim:1,index:0}]})
    applyImpact(g,{part:'hull',damage:25});assert.equal(t.hp,70);assert.equal(t.shield,1)
  }else{
    assert.equal(t.hp,153);assert.equal(t.shield,2)
    finishShot(g);applyImpact(g,{part:'hull',damage:2});finishShot(g)
    applyImpact(g,{part:'hull',damage:2});finishShot(g);assert.equal(g.ap,40)
    assert.equal(propose(g,'ruler',{value:.75}).issue, message('move.detained'))
    finishShot(g);assert.ok(!b.punished&&!b.detained)
  }
 }
})
test('CPU plans actual supply pickups and still affords aiming on round three of eligible challenges',()=>{
 let pickups=0
 for(let i=2;i<12;i++){
   const g=schoolMatch(rookie(),i);g.round=3;finishShot(g)
   if(!g.supply)continue
   const {angle,move}=cpuPlan(g,()=>.5)
   if(accept(g,move)&&inSupply(g)){
      assert.ok(accept(g,propose(g,'aim',{angle})))
      assert.ok(commitPosition(g));pickups++
   }
 }
 assert.ok(pickups>=7,'pickups '+pickups)
})
test('progressive gear names and stable filtered indices',()=>{
 assert.deepEqual(availableGear(0),{types:[0],ammo:[0]})
 assert.deepEqual([1,2,3,4,5,6,7].map(prizeAt),[message('hull.fish.name'),message('ammo.clay.name'),message('ammo.brick.name'),message('hull.sun.name'),message('ammo.spread.name'),message('ammo.bunny.name'),message('hull.twins.name')])
 assert.deepEqual(availableGear(7),{types:[0,1,2,3],ammo:[0,1,2,3,4]})
})
