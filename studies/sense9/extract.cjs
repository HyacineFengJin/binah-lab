// Optional snapshot builder; independent replication uses stress.py,
// compare.py and sample.json and never invokes the simulator.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const source = path.resolve(process.argv[2] || path.join(__dirname, '../..'))
const names = ['model.js', 'variants.js', 'records.json', 'observations.json', 'microscope.js']
const [model, variants, records, obs, diagnostic] = names.map(n => require(path.join(source, n)))
const digest = Object.fromEntries(names.map(n=>[n, crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(source,n))).digest('hex')]))
const data = {
  sourceSHA256: digest,
  schema: ['v0', 't0', 'hp0', 'v1', 't1', 'hp1', 'amount', 'quality', 'predicted tick', 'predicted active states', 'predicted cap at zero HP × 1e6, rounded'],
  runs: []
}
const letter = {'茜':'A','真纪':'M','日鞠':'H','忧':'U','亚子':'C','春风华':'F','水忧':'W','水忧NS':'N'}
const order = 'AMHUCFWN'
const mask = names => [...order].filter(c => names.includes(c)).join('')
for (const run of ['hestia','snow','field','city','yumi','otogi']) {
  const policy = variants.scenarios(model, run).find(x=>x.recommended)
  const sim = model.compile(policy.c)
  const {p, spans} = sim
  const st = p.stats[1]
  assert(p.panelStats && p.ue2 && p.storm && p.extra===1 && p.hp===7000000 && p.def===5000)
  const attacks = sim.events.filter(e=>e.kind==='mika')
  const casts = sim.s.casts.filter(a=>a.x===1)
  const stateAt = tick => {
    const tags = []
    for (const x of spans) {
      if (tick<x.t || tick>=x.end) continue
      if (x.key==='akane' && tick===x.t) continue
      switch (x.key) {
        case 'akane':tags.push('A');break
        case 'maki':tags.push('M');break
        case 'attack':tags.push(x.value>1?'H':'U');break
        case 'critical':tags.push(p.fuuka?'F':'C');break
        case 'swim':tags.push('W');break
        case 'clue':tags.push('N');break
      }
    }
    return mask(tags)
  }
  const volleys = records.bursts.filter(b=>b.run===run).map(({serial,cast,hits})=>{
    const cost = casts[serial-1].t
    const before = obs[run].checkpoints.filter(([v,t])=>t<=cast[1]).at(-1)
    const after = obs[run].checkpoints.find(([v,t])=>t>=cast[3] && t<=hits[0][1])
    const amounts = hits.map((r,i)=>{
      const e = attacks[(serial-1)*11+i]
      assert(e.part===i+1 && e.t-cost===p.hitTicks[i])
      const states = mask(e.tags.split(' · ').map(s=>letter[s]))
      assert.equal(states,stateAt(e.t))
      assert(e.pc===1)
      return [...r.slice(0,8),e.t,states,Math.round(e.scale*e.base*e.cm*1e6)]
    })
    const states=[]
    for(let t=cost-3;t<=cost+130;t++) {
      const state=stateAt(t)
      if (state!==states.at(-1)?.[1]) states.push([t,state])
    }
    return {serial,cast,cost,castState:stateAt(cost),states,
      before:before?.slice(0,3)??null,after:after?.slice(0,3)??null,hits:amounts}
  })
  assert.equal(volleys.length*11,attacks.length)
  const feeRead=diagnostic.traceReview(model,sim,records.traces[run])
  assert.equal(feeRead.n,feeRead.ok)
  const traces=feeRead.values.map(x=>[x.tick,x.cost]).sort((a,b)=>a[0]-b[0])
  const steps=sim.s.casts.map((x,i)=>{
    const row=records.swaps[run].find(y=>y[0]===i+1)
    let lo=row?model.f(row[7])+1:x.t,hi=row?model.f(row[8]):x.t
    if(row)assert.equal(row[2],p.names[x.x])
    if(x.x===1){
      const q=volleys[casts.indexOf(x)]
      assert(q)
      lo=Math.max(lo,model.f(q.cast[1])+1)
      hi=Math.min(hi,model.f(q.cast[3]))
    }
    assert(lo<=x.t&&x.t<=hi)
    return {step:i+1,unit:p.names[x.x],x:x.x,next:x.next,target:x.target,
            timing:row?row[4]:'固定推荐',lo,hi,ref:x.t,cost:x.cost,wait:x.op.w??0}
  })
  const ledgers=[]
  const map={akane:'A',maki:'M',attack:'H',critical:p.fuuka?'F':'C',clue:'N',swim:'W'}
  const delays={A:model.f(p.akaneLag),H:model.f(p.himariLag),U:77,
        C:model.f(p.akoLag),F:model.f(p.akoLag),N:72,W:49}
  for(const e of sim.events){
    if(e.kind!=='buff'||!map[e.key]||e.t>casts.at(-1).t+180)continue
    const k=e.key==='attack'&&e.value<1?'U':map[e.key]
    const fee=k==='M'?-1:steps.findIndex(r=>r.ref===e.t-delays[k])
    if(k!=='M')assert(fee!==-1)
    const observed=k==='M'?records.extra[run]?.find(x=>x[0]==='mark'&&x[1]===e.markNo):null
    ledgers.push({k,fee,ref:e.t,len:e.end-e.t,lag:delays[k]??null,
      observed:observed?[model.f(observed[3])+1,model.f(observed[6])]:null})
  }
  const windows=records.bursts.filter(b=>b.run===run).map(b=>{
    const q=diagnostic.compareVolley(model,sim,b)
    assert.equal(q.inside,q.known)
    const kill=q.rows.find(z=>z.k==='kill')
    let other=null
    if(kill)other=sim.events.filter(e=>e.scale&&e.kind!=='mika'&&e.t>model.f(kill.t0)-15&&e.t<=model.f(kill.t1)+15)
      .map(e=>[e.name,e.t,Math.floor(e.base*e.cm*(e.scale+e.bonus*e.segments)+1e-7)])
    return {other,compared:q.inside,timed:q.matched,notes:b.hits.map(h=>h[8])}
  })
  // Count reference-model legal complete payment paths. The offline Python
  // code independently derives the same numbers without calling this engine.
  let legal=0,recorded=0
  function dfs(s,i,ok,j){
    if(i===steps.length){
      legal++
      while(ok&&j<traces.length){
        const [t,n]=traces[j++]
        ok=Math.floor(Math.min(10,model.rawCost(p,s,t))+1e-8)===n
      }
      if(ok)recorded++
      return
    }
    const row=steps[i]
    for(let t=row.lo;t<=row.hi;t++){
      const ns=model.advance(p,s,{...sim.ops[i],t})
      if(!ns||ns.t!==t)continue
      const x=ns.casts[i]
      assert.equal(x.cost,row.cost)
      assert.equal(x.overflow,0)
      let hits=ok,ptr=j
      while(hits&&ptr<traces.length&&traces[ptr][0]<t){
        const [time,n]=traces[ptr++]
        hits=Math.floor(Math.min(10,model.rawCost(p,s,time))+1e-8)===n
      }
      dfs(ns,i+1,hits,ptr)
    }
  }
  dfs(model.init(p),0,true,0)
  console.log(run,{legal,recorded})
  const policyFacts={steps,traces,ledgers,windows,legal,recorded,
    minGap:p.minGap,refill:p.refill,lock:p.lock,rate:p.rate,open:p.opening,
    moves:p.moves,ticks:p.hitTicks,deck:p.deck,baseCosts:p.costs}

  data.runs.push({run,policyFacts,video:obs[run].video,scenario:policy.name,
    attack:p.atk[1],hat:p.gear[1],crit:p.critBase,support:p.support,flat:st.atk,
    volleys})
}
assert.equal(data.runs.flatMap(x=>x.volleys).length,19)
assert.equal(data.runs.at(-2).volleys[2].cast[3],63.634)
// Direct model and microscope cross-check, with reference fee times fixed.
data.recompiled=[]
for(let H=30;H<=34;H++)for(let C=30;C<=34;C++)for(let A=37;A<=47;A++){
  let n=0, time=0
  for(const {run,policyFacts} of data.runs){
    const cfg=variants.scenarios(model,run).find(x=>x.recommended).c
    const b=model.compile({...cfg,himariLag:H/30,akoLag:run==='city'?cfg.akoLag:C/30,akaneLag:A/30})
    assert.deepEqual(b.s.casts.map(q=>q.t),policyFacts.steps.map(q=>q.ref))
    for(const v of records.bursts.filter(x=>x.run===run)){
      const check=diagnostic.compareVolley(model,b,v)
      n+=check.inside
      time+=check.matched
    }
  }
  data.recompiled.push([H,C,A,n,time])
}
fs.writeFileSync(path.join(__dirname,'sample.json'),JSON.stringify(data,null,2)
  .replace(/\[\s*(-?\d+(?:\.\d+)?(?:,\s*(?:-?\d+(?:\.\d+)?|null|"[^"\n]*"))+)\s*\]/g,(_,x)=>'['+x.replace(/,\s*/g,', ')+']')+'\n')
