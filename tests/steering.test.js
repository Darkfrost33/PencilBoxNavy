import {manualTurn} from '../src/controls.js'
import {createMatch,propose,accept,active,RAD} from '../src/game.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const c={x:475,y:380}
const start=(x,y)=>manualTurn(c,c.x+x,c.y+y)
const check=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b)
test('clockwise and counterclockwise on either side of the pivot',()=>{
  for(const [x,y,dx,dy] of [[200,0,0,200],[-200,0,0,-200],[0,200,-200,0],[0,-200,200,0]]){
    check(start(x,y)(c.x+dx,c.y+dy),-Math.PI/2)
    check(start(x,y)(c.x-dx,c.y-dy),Math.PI/2)
  }
})
test('tapping, jitter, radial movement and returning to the start cost nothing',()=>{
  const turn=start(80,30)
  for(const [x,y] of [[80,30],[81,32],[160,60],[320,120]])check(turn(c.x+x,c.y+y),0)
  assert.ok(turn(c.x+150,c.y+170)<0)
  check(turn(c.x+80,c.y+30),0)
})
test('same gesture at twice the radius is finer, arbitrary start does not set heading',()=>{
  const a=start(120,0)(c.x+120,c.y-40)
  const b=start(240,0)(c.x+240,c.y-40)
  check(a, Math.atan(1/3));check(b,Math.atan(1/6))
})
test('no seam jump or direction reversal at 180, backtrack reduces AP cost',()=>{
  const turn=start(130,0)
  const g=createMatch([2,0],false)
  const before=active(g).angle
  for(const i of [60,110,170,179,181,220,250,215,180,120,60,0]){
    const a=turn(c.x+130*Math.cos(i*RAD),c.y+130*Math.sin(i*RAD))
    check(a,-i*RAD)
    const r=propose(g,'aim',{angle:a})
    assert.equal(r.issue,'')
    assert.equal(r.cost,Math.ceil(10*i/44))
  }
  check(before,active(g).angle)
})
test('through the centre and out, even in one frame, without a flip',()=>{
 for(const pause of [false,true]){
  const turn=start(150,0)
  if(pause){check(turn(c.x,c.y),0);check(turn(c.x+5,c.y+3),0)}
  check(turn(c.x-150,c.y),0)
  check(turn(c.x-150,c.y+150),Math.PI/4)
 }
})
test('integer AP and overbudget still reject without mutating state',()=>{
 const g=createMatch(), b=active(g)
 g.ap=12;const a=b.angle
 const turn=start(100,0)
 assert.ok(!accept(g,propose(g,'aim',{angle:turn(c.x,c.y+100)})))
 assert.equal(g.ap,12);assert.equal(b.angle,a)
 assert.ok(accept(g,propose(g,'aim',{angle:turn(c.x+100,c.y+50)})))
 assert.equal(g.ap,3);check(b.angle,a-Math.atan(.5))
})
