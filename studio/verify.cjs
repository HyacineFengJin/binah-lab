'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const data = require('./node.cjs')
const {BAEngine:E, BALab:L, BASolver:solver, BAShare:S, BAEvidence:V} = globalThis
const sample = key => L.example(key)
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8')
const observed = {...require('../observations.json'), ...require('../holdout.json').observations}
const films = require('./combat/fixtures.json').map(f => ({...f,hand:observed[f.name].hand,label:observed[f.name].label,note:observed[f.name].note}))
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' != '+b)

test('Catalog, raid identities and presets',()=>{
  assert.equal(data.students.length,286)
  assert.equal(data.raids.length,192)
  assert.equal(new Set(data.raids.map(s=>s.stage)).size,15)
  assert.equal(new Set(data.raids.map(s=>s.boss.id)).size,data.raids.length)
  assert.equal(new Set(data.students.map(s=>s.id)).size,data.students.length)
  for(const s of data.students){
    assert.ok(data.rules[s.id] && data.stats[s.id] && data.skills[s.id])
    assert.ok(BAAvatars.has(s.id))
  }
  for(const s of data.raids){
    const obj=BAImport.stage(BAImport.stageJSON(s),data)
    assert.deepEqual(obj.errors,[])
    assert.equal(obj.stages[0].boss.hp,s.boss.hp)
    const p=S.clean({...sample(),...L.stage(s)})
    assert.equal(p.boss.id,s.boss.id)
  }
})
test('Five examples replay, save, share, and reload deterministically',async()=>{
  for(const {key} of L.exampleInfo){
    const plan=sample(key),before=JSON.stringify(plan)
    const decoded=await S.decode(await S.encode(plan))
    assert.deepEqual(decoded,plan)
    for(const mode of ['expected','sample']){
      const a=L.run(plan,data,{mode}),b=L.run(decoded,data,{mode,detail:false})
      assert.deepEqual(a.replay.errors,[])
      assert.equal(a.battle.valid,true)
      assert.equal(a.battle.maxHP,plan.boss.hp)
      for(const k of ['damage','hp','goalHP','kill','deadAt','stuns','totals','interruptedCasts'])assert.deepEqual(a.battle[k],b.battle[k],key+' '+k)
      assert.equal(a.battle.events.reduce((v,x)=>x.kind==='damage'?v+x.damage:v,0),a.battle.damage)
      assert.equal(a.battle.damage+a.battle.hp,plan.boss.hp)
      assert.ok(a.replay.rows.every(r=>r.before>=r.cost-1e-8&&r.after>=0&&r.before<=a.replay.cap+1e-8))
      assert.ok(a.replay.points.every((v,i,arr)=>v.cost>=0&&v.cost<=a.replay.cap&&(i===0||v.t>=arr[i-1].t)))
    }
    const text=BAText.format(plan,data)
    const result=BAText.parse(text,plan,data)
    assert.deepEqual(result.errors,[])
    assert.equal(result.steps.length,plan.steps.length)
    assert.equal(JSON.stringify(plan),before)
  }
})
test('Seven independent input ledgers. Fitted payment times are not held out',()=>{
  const sum=Array(10).fill(0)
  for(const f of films){
    const r=V.readings(f),hands=r.hands,hits=r.checks
    assert.equal(V.match(r.plan,f),true)
    assert.equal(r.replay.valid,true)
    const counts=[hands.filter(x=>x.costOK).length,hands.filter(x=>x.costOK!=null).length,
      hands.filter(x=>x.handOK).length,hands.filter(x=>x.handOK!=null).length,
      hits.filter(h=>h.matched).length,hits.filter(h=>Math.abs(h.ticks)<=1).length,hits.length,
      hits.filter(h=>h.inside).length,hits.filter(h=>h.amount!=null).length,hits.filter(h=>h.amount==null).length]
    counts.forEach((v,i)=>sum[i]+=v)
    if(f.name==='yeming')assert.deepEqual(counts,[109,109,49,49,32,33,33,27,27,6])
    if(f.name==='snow')assert.equal(counts[1]-counts[0],2)
  }
  assert.deepEqual(sum,[422,424,168,168,238,242,242,204,209,33])
})
test('Yeming sample, absolute operation ticks, 11-hit EX, remaining HP and cleanup',()=>{
  const plan=sample(),{replay,battle}=L.run(plan)
  close(replay.rate,.5052)
  assert.deepEqual(replay.rows.map(x=>Math.round(x.t*30)),[270,828,877,889,893,1311,1590,1599,1604,1727,1902])
  assert.equal(E.handAt(replay,9)[1].waiting,true)
  assert.equal(E.handAt(replay,9+4/30)[1].waiting,false)
  const events=battle.events.filter(x=>x.kind==='damage')
  const ex=events.filter(x=>x.actor===1&&x.source==='ex')
  assert.equal(ex.length,33)
  assert.equal(ex.at(-1).t,67.6)
  assert.equal(battle.goalHP,239557)
  close(battle.kill,2515/30)
  const tail=events.filter(x=>x.t>plan.goal)
  assert.ok(tail.every(x=>x.source!=='ex'))
  assert.equal(tail.reduce((a,x)=>a+x.damage,0),battle.goalHP)
})
test('Opener edits and raw observations are kept separate',()=>{
  const p=sample()
  p.steps[0].time+=1
  assert.equal(films.some(f=>V.match(p,f)),false)
  const manifest=require('./manifest.json')
  assert.ok(!manifest.core.includes('evidence.js'))
  assert.ok(!Object.values(manifest.data).includes('combat/fixtures.json'))
  for(const file of manifest.core)assert.doesNotMatch(read(file),/BAReadings|BAEvidence/)
})
test('Borrowing and cost modifiers',()=>{
  const p=sample()
  p.team[2].borrowed=true
  assert.equal(E.run(p).valid,false)
  delete p.team[2].borrowed
  p.team[4].weaponStars=4
  assert.equal(E.run(p).cap,10.5)
  p.team[5].weaponStars=4
  assert.equal(E.run(p).cap,11)
  p.boss.mechanic='geburah'
  assert.equal(E.economy(p).per[0],1017)
  assert.equal(E.economy(p).per[5],842)
  p.autoBoss=false
  assert.equal(E.economy(p).per[0],842)
})
test('A retreat changes the draw pile and recovery. Stuns move the next legal cast',()=>{
  const p=sample()
  p.boss.events=[{kind:'attack',time:15,target:3,value:50000000},{kind:'stun',time:28,target:1,duration:4}]
  const {replay,battle,iterations}=L.run(p)
  assert.ok(iterations>=2)
  assert.equal(battle.deadAt[3],15)
  assert.equal(battle.valid,true)
  assert.deepEqual(E.handAt(replay,15).map(x=>x.actor),[1,4,2])
  close(replay.rows[1].rate,.421)
  assert.equal(replay.rows[2].t,32)
  assert.equal(replay.rows[2].hold,'等待控制结束')
  assert.ok(replay.rows.at(-1).t>p.goal)
  assert.deepEqual(L.run(p,data,{detail:false}).battle.totals,battle.totals)
  p.steps.push({actor:3,time:78})
  const r=L.run(p)
  assert.equal(r.battle.valid,false)
  assert.match(r.replay.errors.at(-1),/退场/)
})
test('All opening hands and draw-pile orders are available',()=>{
  const p=sample(), order=BAStrategy.decks(p.deck,true,true)
  assert.equal(order.length,120)
  assert.deepEqual(order[0],p.deck)
  assert.equal(new Set(order.map(x=>x.slice(0,3).sort().join()+':'+x.slice(3).join())).size,120)
  for(const d of order)assert.deepEqual(d.slice().sort(),[0,1,2,3,4,5])
})
test('Worker jobs replay in the editor. No setting spawns more than two jobs',()=>{
  const p=sample()
  for(const settings of [
     {workers:1,goal:'time',allowOpening:true},
     {workers:2,goal:'stable',allowDeck:true},
     {workers:9,goal:'damage'}]){
    const opt={budget:120,keep:1,trials:16,seed:39,...settings}
    const jobs=solver.jobs(p,opt)
    assert.equal(jobs.length,opt.workers===2?2:1)
    assert.equal(jobs.reduce((a,j)=>a+j.options.budget,0),opt.budget)
    const result=solver.finish(p,opt,jobs.map(j=>solver.run(j)))
    assert.ok(result.candidates.length&&result.baseIndex>=0)
    for(const c of result.candidates){
      const r=solver.verify(c)
      assert.ok(r&&!r.changed)
      assert.deepEqual(c.plan.steps[0],p.steps[0])
      assert.equal(c.trials,16)
      assert.equal(c.rate,c.wins/c.trials)
      assert.ok(c.interval[0]>=0&&c.interval[1]<=1)
      assert.equal(c.plan.mode,'expected')
    }
    const base=result.candidates[result.baseIndex]
    assert.equal(base.goalHP,239557)
  }
})
test('Calibrated enemy actions survive stage and plan round trips',async()=>{
  const p=sample()
  p.boss.enemyActions=[{time:7,kind:'laser',targets:[1],start:5}]
  const exported=BAImport.stage(BAImport.stageJSON(p),data)
  assert.deepEqual(exported.errors,[])
  assert.deepEqual(exported.stages[0].boss.enemyActions,p.boss.enemyActions)
  const rebuilt=await S.decode(await S.encode(p))
  assert.deepEqual(rebuilt,p)
  assert.ok(L.run(rebuilt).battle.events.some(e=>e.kind==='incoming'&&e.target===1&&e.t===7))
})

test('The default ally skips a retreat during a wait. Explicit targets remain strict',()=>{
  const p=sample()
  p.steps=[{actor:0,time:9}]
  assert.equal(E.run(p).rows[0].target,1)
  const control={deadAt:[null,3]}
  const r=E.run(p,data,control)
  assert.equal(r.valid,true)
  assert.equal(r.rows[0].target,3)
  p.steps[0].target=1
  assert.match(E.run(p,data,control).errors[0],/退场/)
})
test('Stance windows refresh twice and expire on the last shot',()=>{
  const r=E.run(sample('dress'))
  const v=r.effects.filter(e=>e.stance)
  assert.equal(v.length,12)
  for(const e of v){
    assert.ok(e.end>e.start)
    assert.equal(e.target,e.actor)
    assert.equal(e.recipient,'self')
    assert.equal(e.end,r.rows[e.replacedBy].t)
    assert.equal(r.rows[e.replacedBy].form,r.rows[e.i].form+1)
  }
})
