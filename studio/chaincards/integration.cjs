'use strict'
const assert=require('node:assert/strict')
require('./chain.js')
const engine=require('../engine.js')
const data={
  students:require('../catalog/catalog.json'),
  rules:require('../rules/rules.json'),
  skills:require('../skills/skills.json'),
  stats:require('../stats/stats.json')
}
globalThis.BAData=data
for(const m of ['stats','skills','action','boss','damage','combat'])require('../'+m+'/'+m+'.js')
const text=require('../notation/notation.js')
const share=require('../sharing/sharing.js')
const lab=require('../lab.js')
function interrupts(example){
  const p={...example,duration:35,startCost:10,rate:2,deck:[0,4,1,2,3,5],
    steps:[{actor:4,target:0},{actor:0,time:1},{actor:0,source:4,time:6}],
    boss:{...example.boss,id:'custom',mechanic:'custom',hp:99999999,phases:[],
      events:[{kind:'stun',target:0,time:5,duration:3}]}}
  const stun=lab.run(p,data)
  assert.deepEqual(stun.replay.errors,[])
  assert.deepEqual(stun.battle.blockedCasts,[])
  assert.deepEqual(stun.battle.stuns[0],[{start:5,end:8}])
  const copy=stun.replay.rows[2]
  assert.deepEqual([copy.t,copy.cost,copy.source,copy.form],[8,5,4,0])
  const hit={...p,boss:{...p.boss,events:[{kind:'attack',target:0,time:5,value:99999999}]},
    steps:[...p.steps.slice(0,2),{actor:4,target:1,time:7}]}
  const death=lab.run(hit,data)
  assert.deepEqual(death.replay.errors,[])
  assert.deepEqual(death.battle.blockedCasts,[])
  assert.equal(death.battle.deadAt[0],5)
  assert.deepEqual(death.replay.sources,[2,4,1])
  assert.deepEqual(death.replay.deck,[3,5])
  assert.deepEqual(death.replay.hand,[2,1,1])
  return {stun:stun.iterations,death:death.iterations}
}
async function run(){
  const example=require('./binah-dress-hina.json')
  const plan=await share.decode(await share.encode(share.clean(example)))
  const parsed=text.parse(text.format(plan,data),plan,data)
  assert.deepEqual(parsed.errors,[])
  const replay=engine.run(plan,data)
  assert.deepEqual(replay.errors,[])
  const reimport=engine.run({...plan,steps:parsed.steps},data)
  assert.deepEqual(reimport.errors,[])
  for(const field of ['t','form','source','cost','handAfter']){
    assert.deepEqual(replay.rows.map(r=>r[field]),reimport.rows.map(r=>r[field]))
  }
  const schedule=BAAction.schedule(plan,replay,data)
  const hits=schedule.events.filter(e=>e.actor===0&&e.kind==='ex'&&e.fx?.Type==='Damage')
  const segments=replay.rows.filter(r=>r.id===10086&&r.form).map(r=>hits.filter(h=>h.i===r.i).length)
  assert.deepEqual(segments,Array(4).fill([3,3,7]).flat())
  const result=BACombat.simulate(plan,replay,data)
  assert.deepEqual(result.blockedCasts,[])
  const damage=result.events.filter(e=>e.kind==='damage'&&e.source==='ex'&&e.actor===0)
  assert.ok(damage.every(e=>e.target===-1 && e.damage>=0))
  // A subsequent combat model may defeat the target earlier.
  if(result.kill==null)assert.equal(damage.length,52)
  const r22=replay.rows[21],goal=plan.duration-(60+28.6)
  console.log(JSON.stringify({steps:replay.rows.length,spent:replay.spent,segments,feedback:interrupts(plan),
    thirdShot:r22.t,guide:goal,delta:r22.t-goal,lastCast:replay.end,
    estimatedDamage:result.damage,remaining:result.hp,warnings:result.warnings},null,2))
}
run().catch(err=>{console.error(err);process.exitCode=1})
