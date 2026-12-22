import { t as message } from '../src/i18n.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {active, target, createMatch, prepareTurn, finishShot, commitPosition, propose, accept} from '../src/game.js'
import {rookie, schoolMatch} from '../src/season.js'
import {cpuPlan} from '../src/tactics.js'
import {coach} from '../src/training.js'

test('both tutorial rivals have full scaled HP, no drops on either turn even when hurt',()=>{
  for(const [i,hp] of [39,67].entries()){
    const g=schoolMatch(rookie(),i)
    assert.deepEqual([target(g).hp,target(g).max,active(g).hp,active(g).max],[hp,hp,100,100])
    if(!i)assert.ok(accept(g,propose(g,'move',{dz:-3.43})))
    for(const b of g.boats)b.hp=12
    for(let j=0;j<20;j++){
      assert.equal(g.supply,null)
      assert.equal(commitPosition(g),'')
      assert.equal(active(g).hp,12)
      if(g.turn && i===1)assert.ok(cpuPlan(g,()=>.5).move.orbit)
      finishShot(g)
    }
  }
  assert.equal(target(schoolMatch(rookie(),2)).hp,78)
  assert.deepEqual(createMatch([2,0]).boats.map(b=>b.hp),[78,100])
})
test('all boats play two complete rounds before drops, even with two guns',()=>{
  const matches=[...Array.from({length:10},(_,i)=>schoolMatch(rookie(),i+2))]
  for(const n of [2,3,4])for (const cpu of [false,true])
    matches.push(createMatch(Array(n).fill(3),cpu,Array(n).fill(5),Array(n).fill(0)))
  for(const g of matches){
    const seen=new Set()
    while(g.round<=3){
      if(g.round<=2 || g.followUp)assert.equal(g.supply,null)
      else {assert.ok(g.supply);seen.add(g.turn)}
      commitPosition(g);finishShot(g)
    }
    assert.equal(seen.size,g.boats.length)
  }
})
test('first drop cooldown and lesson cover both repair and shield',()=>{
  const ui={coach:{},coachPoint:{style:{}},harbor:{},lessonTitle:{},lessonText:{}}
  const board={screen:p=>p}
  for(const hurt of [false,true]){
    const g=schoolMatch(rookie(),3), b=active(g)
    if(hurt)b.hp=15
    coach(g,ui,board);assert.ok(ui.coach.hidden)
    g.round=3;prepareTurn(g);coach(g,ui,board)
    assert.equal(ui.lessonTitle.textContent,message('coach.supply'))
    assert.ok(ui.lessonText.textContent.includes(message(hurt ? 'coach.repair' : 'coach.shield')))
    assert.ok(accept(g,propose(g,'move',{dx:g.supply.x-b.x,dz:g.supply.z-b.z})))
    commitPosition(g)
    assert.equal(hurt?b.hp:b.shield,hurt?35:2)
    for(let round=4;round<=6;round++){
      finishShot(g);commitPosition(g);finishShot(g)
      assert.equal(g.round,round)
      assert.equal(!!g.supply,round===6)
    }
  }
})
