'use strict'
const assert=require('node:assert/strict')
const {isDeepStrictEqual:equal}=require('node:util')
require('./chain.js')
const engine=require('../engine.js')
const data={
  students:require('../catalog/catalog.json'),
  skills:require('../skills/skills.json'),
  rules:require('../rules/rules.json')
}
let seed=285, tested=0, accepted=0
function next(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return Math.floor(seed*n/4294967296)
}
const special=[10050,10062,10074,10086,10102,10109,10111,10122,10134,10143,10145,10149,16014,16018,20041,20060,26017]
for(const id of special){
  for(let trial=0;trial<80;trial++){
    const label='id '+id+', trial '+trial
    const roster=[id>=20000?10086:id,10001,10002,10003,20041,id===16014?20016:id===26017?26017:20060]
    const team=roster.map(k=>({...engine.defaultMember(k),item:2}))
    // Unavailable cards and targets are intentional. A subsequent valid
    // request should still resolve, with no extra draw or negative balance.
    const steps=Array.from({length:65},(_,j)=>{
      const actor=next(6)
      const target=actor>=4?next(4):actor===0&&next(2)?0:null
      const source=actor<4&&next(8)===0?4:null
      return {actor,time:1.9*j,target,source}
    })
    const plan={team,deck:[0,4,5,1,2,3],duration:150,startCost:10,steps}
    if(trial%2)plan.rate=2
    const deadAt=team.map(()=>null)
    deadAt[next(4)]=next(100)
    if(trial%3===0)deadAt[next(4)]=next(100)
    const stuns=team.map((_,i)=>{
      const start=next(80)
      return i<4?[{start,end:start+4}]:[]
    })
    const r=engine.run(plan,data,{deadAt,stuns})
    const lean=engine.run(plan,data,{deadAt,stuns,lean:true})
    assert.ok(equal(r.rows,lean.rows),label+' rows')
    assert.ok(equal(r.status,lean.status),label+' status')
    for(const snap of r.history){
      assert.equal(snap.sources.length,new Set(snap.sources).size,label)
      assert.equal(snap.hand.length,snap.sources.length,label)
      assert.ok(snap.ready.every(Number.isFinite),label)
    }
    for(const row of r.rows.filter(x=>x.valid)){
      assert.ok(row.t<(deadAt[row.actor]??Infinity),label)
      assert.ok(!stuns[row.actor].some(s=>s.start<=row.t&&row.t<s.end),label)
      assert.ok(row.after>=0,label)
      accepted++
    }
    const owners=[...r.sources,...r.deck]
    assert.equal(owners.length,new Set(owners).size,label)
    tested++
  }
}
console.log(tested+' generated cases passed, '+accepted+' valid casts')
