import { HERO } from '../src/roster.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMatch,active,target,applyImpact,workingGuns,finishShot,propose,accept,RAD} from '../src/game.js'
import {launch,Flight} from '../src/physics.js'
for (const [index,angle,power] of [[0,14,.56],[1,21.5,.565]]) test('physical loss of slot '+index+' only, even at 1 HP',()=>{
 const g=createMatch([0,3],false,[HERO,HERO])
 active(g).angle=angle*RAD
 target(g).hp=1
 const f=launch(g,power)
 const r=f.tick(3)
 assert.equal(r.index,index)
 assert.equal(r.lost,'out')
 assert.equal(r.damage,0)
 assert.equal(r.fall,'')
 assert.deepEqual(target(g).disabled,[])
 applyImpact(g,r)
 assert.equal(target(g).hp,1)
 assert.deepEqual(workingGuns(target(g)),[1-index])
 assert.equal(new Flight(g,power).rulers[index],null)
 finishShot(g)
 assert.equal(g.gun,1-index)
 assert.ok(!g.followUp)
 assert.ok(accept(g,propose(g,'move',{dx:.2})))
 assert.ok(accept(g,propose(g,'aim',{angle:.04})))
 assert.ok(propose(g,'ruler',{gun:index,value:.4}).issue)
 assert.ok(accept(g,propose(g,'ruler',{value:.3})))
 finishShot(g)
 assert.equal(g.turn,0)
})
test('losing the final launcher sinks the twin',()=>{
 const g=createMatch([0,3],false,[HERO,HERO])
 target(g).disabled.push(1)
 active(g).angle=14*RAD
 const r=new Flight(g,.56).tick(3)
 assert.equal(r.fall,'out')
 applyImpact(g,r)
 finishShot(g)
 assert.equal(g.phase,'over')
})
