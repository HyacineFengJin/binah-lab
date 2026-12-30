'use strict'
const assert=require('node:assert/strict')
const chain=require('./chain.js')
const data={
  students:require('../catalog/catalog.json'),
  rules:require('../rules/rules.json'),
  skills:require('../skills/skills.json')
}
const engine=require('../engine.js')
const ordinary=[10000,10001,10002,10003,20000,20001]
const make=(ids,deck,extra={})=>({
  team:ids.map(id=>id?engine.defaultMember(id):null),
  deck:deck??ids.flatMap((id,i)=>id?[i]:[]),
  duration:180,rate:2,startCost:10,refill:.3,steps:[],...extra
})
const full=(id,sp=20000,sp2=20001)=>[id,10001,10002,10003,sp,sp2]
let checks=0
function check(name,fn){
  try{fn();checks++}
  catch(e){console.error('FAILED:',name);throw e}
}
function close(a,b){assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)}
// Independent replay harness: verify card conservation, purity and timed events
// after every accepted cast without the cost engine's scheduling.
function harness(plan,options={}){
  let now=0
  const hand=plan.deck.slice(0,3), queue=plan.deck.slice(3), ready=hand.map(()=>0)
  const pending=[],warnings=[],discounts=[]
  const later=(at,fn)=>{
    pending.push({at:Math.ceil(at*30-1e-6)/30,fn})
    pending.sort((a,b)=>a.at-b.at)
  }
  const api=chain.create({plan,data,hand,queue,ready,later,options,
    warn:s=>warnings.push(s),discount:(...args)=>discounts.push([now,...args])})
  function conserve(){
    assert.deepEqual([...hand,...queue].sort(),[...plan.deck].sort())
    assert.equal(api.views().length,hand.length)
    assert.ok(ready.every(Number.isFinite))
  }
  function advance(t){
    assert.ok(t>=now)
    while(pending.length&&pending[0].at<=t+1e-7){
      const {at,fn}=pending.shift()
      now=at;fn(at);conserve()
    }
    now=t
  }
  function play(actor,t,attrs={}){
    advance(t)
    const step={actor,...attrs}
    const before=api.status(),p=api.resolve(step,t)
    assert.deepEqual(p,api.resolve(step,t))
    assert.deepEqual(before,api.status())
    assert.ok(p.slot>=0,p.reason)
    assert.ok(t+1e-7>=p.earliest,'actor '+actor+' at '+t+' locked until '+p.earliest)
    const base=engine.base(plan.team[actor],data)
    const row={...p,t,target:step.target,cost:step.cost??api.price(actor,p.source,p.form,base)}
    if(!api.cast(row,step)){
      queue.push(row.source)
      hand[p.slot]=queue.shift()
      ready[p.slot]=t+plan.refill
    }
    conserve()
    return row
  }
  return {hand,queue,ready,api,advance,play,warnings,discounts}
}
check('feature detection',()=>{
  assert.equal(chain.applies(make(ordinary)),false)
  assert.equal(chain.applies(make(full(10086))),true)
  assert.equal(chain.applies(make(full(10086),null,{autoEffects:false})),false)
})
check('Hina: refresh twice, no stale expiration and no free normal draws',()=>{
  const h=harness(make(full(10086)))
  const rows=[0,9,18,27].map(t=>h.play(0,t))
  assert.deepEqual(rows.map(r=>r.form),[0,1,2,3])
  assert.deepEqual(rows.map(r=>r.cost),[6,0,0,0])
  assert.deepEqual(rows.map(r=>r.stanceUntil),[10,19,28,0])
  h.advance(30)
  assert.deepEqual(h.hand,[3,1,2])
  assert.deepEqual(h.queue,[4,5,0])
})
check('Hina: expiry, stun and provoke',()=>{
  const p=make(full(10086))
  const h=harness(p)
  h.play(0,0)
  h.advance(10)
  assert.deepEqual(h.hand,[3,1,2])
  close(h.ready[0],10.3)
  const k=harness({...p,boss:{events:[{kind:'stun',target:1,time:2},{kind:'provoke',target:0,time:3},{kind:'stun',target:0,time:4}]}})
  k.play(0,0);k.advance(3)
  assert.equal(k.api.status()[0].form,1)
  k.advance(4)
  assert.equal(k.api.status()[0].form,0)
  assert.deepEqual(k.hand,[3,1,2])
})
check('Rio: preserve copy, complete Hina cycle twice',()=>{
  const h=harness(make(full(10086,20041),[0,4,1,2,3,5]))
  h.play(4,0,{target:0})
  assert.deepEqual(h.api.views(),[0,0,1])
  assert.equal(h.api.resolve({actor:4,target:0},0).slot,-1)
  close(h.api.resolve({actor:0,source:4},0).earliest,115/30)
  const rows=[1,3,6,9,11,13,16,19].map(t=>h.play(0,t))
  assert.deepEqual(rows.map(r=>r.form),[0,1,2,3,0,1,2,3])
  assert.deepEqual(rows.map(r=>r.source),[0,0,0,0,4,0,0,0])
  assert.deepEqual(rows.map(r=>r.cost),[6,0,0,0,5,0,0,0])
  assert.deepEqual(h.hand,[2,3,1])
  assert.deepEqual(h.queue,[5,4,0])
})
check('Rio: copy first shares a Hina stance without drawing the original twice',()=>{
  const h=harness(make(full(10086,20041),[0,4,1,2,3,5]))
  assert.equal(h.api.resolve({actor:4,target:5},0).slot,-1)
  h.play(4,0,{target:0})
  const copy=h.play(0,4,{source:4})
  assert.equal(copy.cost,5)
  assert.equal(h.api.status()[0].form,1)
  assert.deepEqual(h.hand,[0,2,1])
  assert.deepEqual(h.queue,[3,5,4])
  assert.equal(h.api.resolve({actor:0,source:4},5).slot,-1)
  assert.equal(h.play(0,6).form,1)
})
check('Rio: target dies, original card stays in the slot',()=>{
  const h=harness(make(full(10086,20041),[0,4,1,2,3,5]),{events:[{kind:'death',t:4,target:0}]})
  h.play(4,0,{target:0})
  h.advance(4)
  assert.deepEqual(h.api.views(),[0,4,1])
  close(h.api.resolve({actor:4,target:1},4).earliest,6.7)
})
check('Hanako: two gauges from five other EXs, copy consumes none if original in hand',()=>{
  const h=harness(make([10074,10001,null,null,20041,null],[0,1,4]))
  h.play(4,0,{target:0})
  for(const t of [2,7,12,17])h.play(1,t)
  const copy=h.play(0,18,{source:4})
  assert.deepEqual([copy.gaugeBefore,copy.gaugeAfter],[200,200])
  const shots=[22,26,30].map(t=>h.play(0,t))
  assert.deepEqual(shots.map(r=>r.gaugeAfter),[100,0,0])
  assert.deepEqual(shots.map(r=>!!r.redraw),[true,true,false])
})
check('Hiyori: 45 seconds per charge, cap one',()=>{
  const h=harness(make([10102]))
  assert.equal(h.play(0,44.9).gaugeBefore,90)
  assert.equal(h.play(0,51.3).gaugeAfter,0)
  const shot=h.play(0,160)
  assert.equal(shot.gaugeBefore,100)
  assert.equal(shot.gaugeAfter,0)
})
check('Ibuki: persistent buddies and no shell from zero-cost shots',()=>{
  const h=harness(make([10086,10001,null,null,20060,null],[0,1,4]))
  assert.equal(h.api.resolve({actor:4,target:0,target2:0},0).slot,-1)
  assert.equal(h.play(4,0,{target:0,target2:1}).cost,0)
  for(const t of [1,3,6,9])h.play(0,t)
  assert.equal(h.api.status()[4].shells,3)
  h.play(1,10,{cost:0})
  for(const t of [11,16,21])h.play(1,t)
  const r=h.play(4,22)
  assert.deepEqual(r.buddies,[0,1])
  assert.equal(r.cost,3)
  assert.equal(r.flower,true)
  assert.equal(h.api.status()[4].shells,0)
})
check('Kokona: four NS + one EX, all allies except self',()=>{
  const critTimes=Array.from({length:400},(_,i)=>i/10).reverse()
  const h=harness(make(full(10050)),{critTimes})
  h.play(0,44,{target:1})
  h.advance(48)
  assert.equal(h.discounts.length,0)
  h.advance(49)
  assert.deepEqual(h.discounts.map(a=>a[1]),[1,2,3,4,5])
  assert.ok(h.discounts.every(([t,a,n,k,v])=>n===1&&k==='flat'&&v===1))
  assert.equal(h.api.status()[0].stamps,0)
})
check('Kokona: NS cancelled, manual timestamps override inferred stamps',()=>{
  const h=harness(make(full(10050)),{critTimes:Array(100).fill(10)})
  h.play(0,10.5,{target:1});h.advance(20)
  assert.equal(h.api.status()[0].stamps,1)
  const k=harness(make(full(10050)),{kokonaStampTimes:[1,2,3,4,5]})
  k.play(0,0,{target:1});k.advance(20)
  assert.equal(k.api.status()[0].stamps,0)
  assert.equal(k.discounts.length,5)
})
check('Mika: tap self to enter and leave; shot price by use count',()=>{
  const h=harness(make(full(10122)))
  assert.equal(h.api.resolve({actor:0,form:2},0).slot,-1)
  const start=h.play(0,0,{target:0})
  assert.equal(start.form,1)
  assert.equal(start.cost,2)
  assert.equal(h.api.resolve({actor:0,form:1},2).slot,-1)
  const shots=[4,8,12,16,20].map(t=>h.play(0,t))
  assert.deepEqual(shots.map(r=>r.cost),[4,4,6,6,10])
  assert.ok(shots.every(r=>r.form===3&&r.redraw&&r.stanceUntil===30))
  const end=h.play(0,24,{target:0})
  assert.equal(end.form,2);assert.equal(end.cost,0)
  assert.equal(h.api.price(0,0,3,4),4)
  h.advance(31)
  assert.deepEqual(h.hand,[3,1,2])
})
check('Mika: fixed expiry even while shooting',()=>{
  const h=harness(make(full(10122)))
  h.play(0,0,{form:1})
  h.play(0,25)
  h.advance(30)
  assert.deepEqual(h.hand,[3,1,2])
})
check('Aris: two charges, then fire',()=>{
  const h=harness(make(full(10134)))
  h.play(0,0,{form:2})
  h.play(0,4,{target:0})
  assert.equal(h.api.resolve({actor:0,form:2},8).slot,-1)
  assert.equal(h.play(0,8).charge,2)
  assert.equal(h.api.status()[0].uses,0)
  assert.deepEqual(h.hand,[3,1,2])
})
check('Toki: item-2 requires NS, three shots clear armor',()=>{
  const p=make(full(10062));p.team[0].item=2
  const early=harness(p), late=harness(p)
  assert.equal(early.play(0,20).redraw,undefined)
  assert.equal(late.play(0,36).redraw,true)
  const one=harness(make([10062]))
  assert.deepEqual([0,10,20,30,40].map(t=>one.play(0,t).cost),[2,5,5,5,2])
})
check('Neru and Shun: finite stance, expiry handling',()=>{
  const n=harness(make([10111]))
  assert.equal(n.play(0,0).redraw,true)
  assert.equal(n.play(0,10).duelStacks,1)
  n.advance(70)
  assert.equal(n.api.status()[0].form,0)
  const s=harness(make(full(10143)))
  s.play(0,1)
  assert.equal(s.play(0,7).budStage,3)
  assert.deepEqual(s.hand,[3,1,2])
})
check('Noa, Kisaki, Kokoro: form changes with ordinary rotation',()=>{
  for(const [id,prices,forms] of [[10109,[5,5,3,5],[0,0,1,0]],[10145,[2,0,0,2],[0,1,1,0]],[10149,[2,2,2,2],[0,1,0,1]]]){
    const h=harness(make([id]))
    const r=[0,10,20,30].map(t=>h.play(0,t))
    assert.deepEqual(r.map(x=>x.cost),prices)
    assert.deepEqual(r.map(x=>x.form),forms)
    if(id===10109)assert.equal(r[1].secondBase,true)
  }
})
check('Integration: six-shot Rio sequence, original first, lean/full parity',()=>{
  const p=make(full(10086,20041),[0,4,1,2,3,5])
  p.steps=[{actor:4,target:0},...Array(8).fill({actor:0})]
  const r=engine.run(p,data),lean=engine.run(p,data,{lean:true})
  assert.deepEqual(r.errors,[])
  assert.deepEqual(r.rows.map(x=>x.cost),[2,6,0,0,0,5,0,0,0])
  assert.deepEqual(r.rows.map(x=>x.source),[4,0,0,0,0,4,0,0,0])
  assert.deepEqual(lean.rows,r.rows)
  assert.deepEqual(lean.status,r.status)
})
check('Integration: expiration while waiting for enough cost',()=>{
  const p=make(full(10122),null,{startCost:2,rate:.1})
  p.steps=[{actor:0,target:0},{actor:0}]
  const r=engine.run(p,data)
  assert.equal(r.rows[1].valid,false)
  assert.deepEqual(r.hand,[3,1,2])
})
check('Integration: supply default ally for Rio and Ibuki',()=>{
  for(const id of [20041,20060]){
    const p=make(full(10086,id),[0,4,1,2,3,5])
    p.steps=[{actor:4}]
    const r=engine.run(p,data)
    assert.deepEqual(r.errors,[])
    assert.equal(r.rows[0].target,0)
    if(id===20041)assert.deepEqual(r.hand,[0,0,1])
    else assert.deepEqual(r.rows[0].buddies,[0])
  }
})
check('Integration: scheduled expiry makes a new card legal',()=>{
  const p=make(full(10086))
  p.steps=[{actor:0},{actor:3,time:12}]
  const r=engine.run(p,data)
  assert.deepEqual(r.errors,[])
  assert.deepEqual(r.rows[1].hand,[3,1,2])
  close(r.rows[1].t,12)
})
check('Integration: dated Binah deck and 27 steps',()=>{
  const p=require('./binah-dress-hina.json')
  const r=engine.run(p,data)
  assert.deepEqual(r.errors,[])
  assert.equal(r.rows.length,27)
  assert.equal(r.spent,55)
  assert.deepEqual(r.rows.filter(x=>x.copied).map(x=>x.i),[9,22])
  assert.deepEqual(r.rows.filter(x=>x.id===10086).map(x=>x.form),Array(4).fill([0,1,2,3]).flat())
  assert.deepEqual(r.hand,[3,2,1])
})
check('Integration: smaller party still has actor and hand locks',()=>{
  for(const n of [1,2,3,4,5,6]){
    const p=make(ordinary.slice(0,n))
    p.steps=[{actor:0},...p.deck.slice(3).map(actor=>({actor})),{actor:0}]
    const r=engine.run(p,data)
    assert.deepEqual(r.errors,[])
    assert.ok(r.rows.at(-1).t>=data.skills[10000].Ex.Duration/30)
    assert.equal(r.rows.length,2+Math.max(0,n-3))
  }
})
check('Death: Rio reverts in place without consuming an extra card',()=>{
  const p=make(full(10086,20041),[0,4,1,2,3,5])
  p.steps=[{actor:4,target:0},{actor:4,target:1,time:7}]
  const r=engine.run(p,data,{deadAt:[5]})
  assert.deepEqual(r.errors,[])
  const cards=engine.handAt(r,5)
  assert.deepEqual(cards.map(c=>c.actor),[2,4,1])
  assert.deepEqual(cards.map(c=>c.source),[2,4,1])
  close(cards[0].ready,5.3)
  close(cards[1].ready,6.7)
  assert.deepEqual(r.deck,[3,5])
  assert.deepEqual(r.hand,[2,1,1])
  assert.equal(r.status[0].deadAt,5)
})
check('Death: pending Rio targeting a queued card reverts without a new draw',()=>{
  const p=make(full(10086,20041),[1,4,2,0,3,5])
  p.steps=[{actor:4,target:0},{actor:4,target:1,time:3}]
  const r=engine.run(p,data,{deadAt:[2]})
  assert.deepEqual(r.errors,[])
  const cards=engine.handAt(r,2)
  assert.deepEqual(cards.map(c=>c.actor),[1,4,2])
  close(r.rows[1].t,6.7)
  assert.deepEqual(r.deck,[3,5])
})
check('Death: same-tick Hina stun, expiry and retirement do not double-draw',()=>{
  for(const t of [5,10]){
    const p=make(full(10086,20041),[0,4,1,2,3,5])
    p.steps=[{actor:0},{actor:2,time:12}]
    const r=engine.run(p,data,{deadAt:[t],stuns:[[{start:t,end:t+1}]],events:[{kind:'death',target:0,time:t}]})
    assert.deepEqual(r.errors,[])
    assert.deepEqual(engine.handAt(r,t).map(c=>c.actor),[2,4,1])
    assert.deepEqual(r.hand,[3,4,1])
    assert.deepEqual(r.deck,[5,2])
    assert.equal(r.status[0].form,0)
    assert.equal(r.changes.filter(x=>x.kind==='retire').length,1)
  }
})
check('Death: fewer than three visible cards keep a surviving copy owner aligned',()=>{
  const p=make([10086,10001,null,null,20041,null],[0,4,1])
  p.steps=[{actor:4,target:0},{actor:4,time:8,target:1}]
  const r=engine.run(p,data,{deadAt:[4]})
  assert.deepEqual(r.errors,[])
  assert.deepEqual(engine.handAt(r,4).map(c=>c.actor),[4,1])
  assert.deepEqual(r.sources,[4,1])
  assert.deepEqual(r.hand,[1,1])
  assert.deepEqual(r.deck,[])
})
check('Death: engine cost recovery drops at retirement while capacity remains unchanged',()=>{
  const p=make(ordinary,null,{opening:0,startCost:0,rate:null,duration:30})
  p.team[4].weapon=p.team[5].weapon=60
  const r=engine.run(p,data,{deadAt:[5]})
  close(r.rate,.42)
  close(r.changes.find(x=>x.kind==='retire').rate,.35)
  close(engine.costAt(r,10),3.85)
  assert.equal(r.cap,11)
})
check('Stun: Hina loses stance once, stored copy becomes a discounted opener',()=>{
  const p=make(full(10086,20041),[0,4,1,2,3,5])
  p.steps=[{actor:4,target:0},{actor:0,time:1},{actor:0,source:4,time:6}]
  const r=engine.run(p,data,{stuns:[[{start:5,end:8}]]})
  assert.deepEqual(r.errors,[])
  assert.deepEqual(engine.handAt(r,5).map(c=>c.actor),[2,0,1])
  assert.equal(r.rows[2].form,0)
  assert.equal(r.rows[2].cost,5)
  close(r.rows[2].t,8)
  assert.deepEqual(r.sources,[2,0,1])
  assert.deepEqual(r.deck,[3,5,4])
})
check('Stun: resolved intervals supersede the cancelled planned stun',()=>{
  const p=make(full(10086),null,{boss:{events:[{kind:'stun',target:0,time:4,duration:2}]}})
  p.steps=[{actor:0},{actor:0,time:5}]
  const r=engine.run(p,data,{stuns:[[]]})
  assert.deepEqual(r.errors,[])
  assert.equal(r.rows[1].form,1)
  close(r.rows[1].t,5)
})
check('Stun: a copied ordinary EX waits for its actual caster, keeping Rio in hand',()=>{
  const p=make(full(10000,20041),[0,4,1,2,3,5])
  const h=harness(p,{events:[{kind:'stun',target:0,time:5,duration:3}]})
  h.play(4,0,{target:0})
  h.advance(6)
  assert.deepEqual(h.api.views(),[0,0,1])
  close(h.api.resolve({actor:0,source:4},6).earliest,8)
  assert.equal(h.play(0,8,{source:4}).cost,3)
  assert.deepEqual(h.queue,[3,5,4])
})
check('Redraw: Rio pulls Hanako from inside the queue and preserves the others',()=>{
  const p=make(full(10074,20041,20060),[5,1,4,3,2,0])
  const h=harness(p)
  h.play(5,0,{target:1})
  h.play(1,1)
  h.play(4,2,{target:0})
  assert.deepEqual(h.queue,[2,0,1])
  const copy=h.play(0,6,{source:4})
  assert.deepEqual([copy.cost,copy.gaugeBefore,copy.gaugeAfter],[1,120,20])
  assert.deepEqual(h.hand,[5,3,0])
  assert.deepEqual(h.queue,[2,1,4])
})
check('Retirement invalidates remaining form timers without ordinary card mutation in BAChain',()=>{
  for(const [id,first,limit] of [[10086,{},10],[10122,{target:0},30],[10143,{},9],[10111,{},70]]){
    const h=harness(make(full(id)),{events:[{kind:'death',target:0,time:5}]})
    h.play(0,0,first)
    h.advance(limit+1)
    assert.deepEqual(h.hand,[0,1,2])
    assert.deepEqual(h.queue,[3,4,5])
    assert.equal(h.api.status()[0].until,0)
    assert.equal(h.api.resolve({actor:0},limit+1).slot,-1)
  }
})
check('Stun: Mika still expires on the fixed timer, no inferred Hina-style cancellation',()=>{
  const h=harness(make(full(10122)),{events:[{kind:'stun',target:0,time:5,duration:10}]})
  h.play(0,0,{target:0})
  h.advance(10)
  assert.equal(h.api.status()[0].until,30)
  close(h.api.resolve({actor:0},10).earliest,15)
  h.advance(31)
  assert.deepEqual(h.hand,[3,1,2])
})
check('Death or stun cancels a pending Kokona stamp before its estimated frame',()=>{
  for(const kind of ['death','stun']){
    const h=harness(make(full(10050)),{events:[{kind,target:0,time:1,duration:2}]})
    h.play(0,0,{target:1})
    h.advance(10)
    assert.equal(h.api.status()[0].stamps,0)
  }
})
check('Kokona: no new discounts to retired allies, no posthumous triggers',()=>{
  const p=make(full(10050))
  const h=harness(p,{kokonaStampTimes:[1,2,3,4,5,6,7,8,9,10],
    events:[{kind:'death',target:2,time:4},{kind:'death',target:0,time:9}]})
  h.advance(12)
  assert.deepEqual(h.discounts.map(a=>a[1]),[1,3,4,5])
})
check('Death: Ibuki keeps the surviving friend and collected shells',()=>{
  const p=make(full(10086,20041,20060),[5,1,2,3,0,4])
  const h=harness(p,{events:[{kind:'death',time:3,target:1}]})
  h.play(5,0,{target:1,target2:2})
  h.play(1,1)
  const buff=h.play(5,4)
  assert.deepEqual(buff.buddies,[2])
  assert.equal(h.api.status()[5].shells,3)
})
check('Death: Hanako stops charging and cannot be selected as a new copy target',()=>{
  const h=harness(make(full(10074,20041),[0,4,1,2,3,5]),{events:[{kind:'death',target:0,time:1}]})
  h.play(1,2)
  assert.equal(h.api.status()[0].water,0)
  assert.equal(h.api.resolve({actor:4,target:0},2).slot,-1)
})
check('Timeout: a retained copy remains usable after the original card expires',()=>{
  const h=harness(make(full(10086,20041),[0,4,1,2,3,5]))
  h.play(4,0,{target:0})
  h.play(0,1)
  h.advance(12)
  assert.deepEqual(h.hand,[2,4,1])
  assert.deepEqual(h.api.views(),[2,0,1])
  const r=h.play(0,12,{source:4})
  assert.deepEqual([r.form,r.cost],[0,5])
  assert.deepEqual(h.hand,[2,0,1])
  assert.deepEqual(h.queue,[3,5,4])
})
check('Stun: the first pass ignores unconfirmed planned controls when given an empty event stream',()=>{
  const p=make(full(10086),null,{boss:{events:[{kind:'stun',target:0,time:4,duration:2}]}})
  const h=harness(p,{events:[]})
  h.play(0,0)
  assert.equal(h.play(0,5).form,1)
})
check('Rabu: attack and summon use action-specific cost without redrawing',()=>{
  const h=harness(make([16018]))
  const rows=[h.play(0,0),h.play(0,4,{target:0}),h.play(0,7,{form:2}),h.play(0,10,{form:2}),h.play(0,13,{form:2})]
  assert.deepEqual(rows.map(r=>r.form),[1,2,2,2,2])
  assert.deepEqual(rows.map(r=>r.cost),[4,2,2,2,2])
  assert.deepEqual(rows.slice(1).map(r=>r.summonWeapon),['SG','AR','SR','SG'])
  assert.deepEqual(rows.map(r=>!!r.redraw),Array(5).fill(false))
  const p=make(full(16018))
  p.steps=[{actor:0,target:0}]
  const r=engine.run(p,data)
  assert.deepEqual(r.errors,[])
  assert.equal(r.rows[0].cost,2)
  assert.deepEqual(r.hand,[3,1,2])
})
check('Ibuki: mounting changes cost in place and leaves queue order intact',()=>{
  const p=make(full(16014,20016,20041),[0,4,5,1,2,3])
  const h=harness(p)
  h.play(4,0)
  assert.equal(h.api.status()[0].form,1)
  assert.equal(h.api.resolve({actor:5,target:0},1).slot,-1)
  assert.equal(h.api.price(0,0,1,3),5)
  assert.deepEqual(h.hand,[0,1,5])
  h.advance(55)
  assert.equal(h.api.status()[0].form,0)
  assert.equal(h.play(0,55).cost,3)
  assert.deepEqual(h.hand,[2,1,5])
  const noMount=harness(p,{ibukiMount:false})
  noMount.play(4,0)
  assert.equal(noMount.play(0,4).cost,3)
})
check('Ibuki: early dismount does not remove a card, nor a previously copied skill',()=>{
  const h=harness(make(full(16014,20016,20041),[0,4,5,1,2,3]))
  h.play(5,0,{target:0})
  h.play(4,4,{duration:10})
  assert.equal(h.api.resolve({actor:0,source:5},5).form,1)
  h.advance(14)
  assert.deepEqual(h.api.views(),[0,1,0])
  assert.equal(h.api.resolve({actor:0,source:5},14).form,0)
  assert.equal(h.play(0,14,{source:5}).cost,2)
})
check('Rana: automatic summon and a replacement vehicle do not consume a draw',()=>{
  const p=make(full(10000,20016,26017),[0,4,5,1,2,3])
  const h=harness(p)
  h.advance(0)
  assert.equal(h.api.status()[5].form,1)
  h.play(4,10)
  assert.equal(h.api.status()[5].form,0)
  h.advance(60)
  assert.equal(h.api.status()[5].form,1)
  h.advance(110)
  assert.equal(h.api.status()[5].form,0)
  assert.deepEqual(h.hand,[0,1,5])
  assert.deepEqual(h.queue,[2,3,4])
})
console.log(checks+' scenarios passed')
