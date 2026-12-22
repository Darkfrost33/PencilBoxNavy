import { HERO } from '../src/roster.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMatch,active,prepareTurn,applyImpact,commitPosition,inSupply} from '../src/game.js'
import {guardPose,period} from '../src/guard.js'
import {Flight} from '../src/physics.js'
import {schoolMatch,rookie} from '../src/season.js'

test('supplies grant pairs at 180 and 90 degrees, cap at four and never trigger an empty pickup',()=>{
 const g=createMatch([0,1],false,[HERO,HERO]), b=active(g)
 const bag=()=>{g.supply={kind:'shield',x:b.x,z:b.z}}
 assert.equal(b.shield,0)
 for(const n of [2,4]){
  bag()
  assert.ok(inSupply(g))
  assert.ok(commitPosition(g))
  assert.equal(b.shield,n)
  const origin=guardPose(b,0,0)
  for(let i=0;i<n;i++)assert.ok(Math.abs(guardPose(b,i,0).yaw-origin.yaw-i*2*Math.PI/n)<1e-8)
  assert.ok(Math.abs(guardPose(b,0,period/4).yaw-origin.yaw-Math.PI/2)<1e-8)
  g.round+=3
 }
 prepareTurn(g);assert.equal(g.supply,null)
 const old=b.resupply
 bag()
 assert.ok(!inSupply(g))
 assert.equal(commitPosition(g),'')
 assert.equal(b.shield,4)
 assert.equal(b.resupply,old)
 b.hp-=10
 prepareTurn(g)
 assert.equal(g.supply.kind,'repair')
 g.turn=1
 assert.equal(new Flight(g,.6).plates.length,4)
 applyImpact(g,{part:'shield',blocked:true,damage:0,breaks:[{victim:0,index:1}]})
 assert.equal(b.shield,3)
 g.turn=0;bag()
 assert.ok(commitPosition(g))
 assert.equal(b.shield,4)
})
test('VIP, review and teacher shields grant a pair, spare parts respect the cap',()=>{
 const g=schoolMatch({...rookie(),trait:3},11)
 assert.deepEqual(g.boats.map(b=>b.shield),[2,2])
 for(const initial of [0,1,2,3,4]){
  const h=schoolMatch(rookie(),10),teacher=h.boats[1]
  teacher.shield=initial
  applyImpact(h,{part:'hull',damage:80,victim:1})
  assert.equal(teacher.shield,Math.min(4,initial+2))
  assert.equal(teacher.hp,95)
 }
 const r=createMatch([1,1],false,[0,3])
 applyImpact(r,{part:'desk',damage:0})
 assert.deepEqual(r.boats.map(b=>b.shield),[2,2])
})
