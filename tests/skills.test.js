import { HERO } from '../src/roster.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {active,target,createMatch,applyImpact,finishShot,propose,accept,restore,gauge,RAD} from '../src/game.js'
import {launch,Flight} from '../src/physics.js'
import {CLASS} from '../src/roster.js'
const game=(i,j=HERO,map=0)=>createMatch([0,1],false,[i,j],[0,0],map)
const hit=(g,damage=12)=>applyImpact(g,{part:'hull',damage})
test('12 different mechanic keys, no character stat bars',()=>assert.equal(new Set(CLASS.slice(0,12).map(p=>p.skill)).size,12))
test('no bonus turns; alternating long and short builds at most three spring stacks',()=>{
 const g=game(10), b=active(g)
 for(const [end,n] of [[1,0],[0,1],[.7,2],[.3,3],[1,3],[1,0],[.5,0],[0,0]]) {
 b.extensions[0]=end
 hit(g,1)
 assert.equal(b.springCount,n)
 finishShot(g)
 assert.equal(g.turn,1)
 finishShot(g)
 }
 const r=game(0)
 hit(r,0)
 assert.equal(active(r).shield,2)
 finishShot(r)
 assert.equal(r.turn,1)
})
test('snack only heals once and cannot revive',()=>{
 const g=game(HERO,1)
 hit(g,70)
 assert.equal(target(g).hp,85)
 hit(g,20)
 assert.equal(target(g).hp,65)
 const h=game(HERO,1)
 hit(h,130)
 assert.equal(target(h).hp,0)
})
test('prank retracts, detention disables only one turn, VIP starts shielded',()=>{
 const g=game(2)
 hit(g);assert.equal(target(g).extensions[0],0)
 const h=game(11)
 hit(h);finishShot(h)
 assert.ok(propose(h,'ruler',{value:1}).issue)
 finishShot(h);finishShot(h)
 assert.ok(!propose(h,'ruler',{value:1}).issue)
 assert.ok(active(game(3)).shield)
})
test('sprint refund once per turn with undo and directional gauge memory',()=>{
 const g=game(4)
 const a=propose(g,'move',{dx:2.1})
 assert.ok(accept(g,a));assert.equal(g.ap,60)
 restore(g,a.from)
 assert.ok(accept(g,a));assert.equal(g.ap,60)
 assert.ok(accept(g,propose(g,'move',{dx:-2.1})));assert.ok(g.ap<60)
 const b=active(game(5))
 b.lastPower=.5
 for(const t of [.78,.98,2.7,2.8])assert.ok(Math.abs(gauge(t,b)-.5)<.001)
})
test('paint alternates mark and detonation, no simulated side effects',()=>{
 const g=game(6)
 const damage=()=>launch(g,.67).tick(4)
 const a=damage()
 assert.ok(a.damage>0);assert.ok(!target(g).painted)
 applyImpact(g,a)
 const b=damage()
 assert.equal(b.damage,a.damage+18)
 applyImpact(g,b);assert.ok(!target(g).painted)
})
test('home run pierces a book stack and a short shot bounces toward the opponent',()=>{
 const g=game(7,HERO,2)
 active(g).angle=22*RAD
 assert.equal(new Flight(g,.68).tick(3).part,'cover')
 assert.ok(new Flight(g,.7).tick(3).damage>0)
 const h=game(9)
 active(h).angle=22*RAD
 const f=new Flight(h,.44)
 assert.ok(f.tick(3).damage>0&&f.skipped)
})
test('a bookmark rescues only one real lethal drop',()=>{
 const g=game(HERO,8)
 active(g).angle=23*RAD
 const r=launch(g,.59).tick(3)
 assert.ok(r.rescued)
 assert.ok(!target(g).spent)
 applyImpact(g,r)
 assert.ok(new Flight(g,.59).tick(3).fall)
})
