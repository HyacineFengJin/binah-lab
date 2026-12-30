// Inspect the two new same-tick modifier ambiguities. Amounts are compared
// against observed local HP ranges only. Never feed HP into the simulator.
'use strict'
const assert=require('node:assert/strict')
const {table,L,D,replay,range}=require('./cards.cjs')
const R=require('./frozen/records.json')
module.exports=function({save}){
  const r=table.otogi,obs=R.bursts.filter(x=>x.run===r.id)
  assert.equal(L.f(r.c.akaneLag),39)
  assert.equal(L.f(r.c.akoLag),32)
  const [a,b]=obs[0].hits.slice(2,4),independent=a[5]-b[2]
  const left=L.f(a[4]),right=L.f(b[1])
  assert.deepEqual([left,right,independent],[938,941,27358])
  function scenario(A,B){
    const sim=L.compile({...r.c,akaneLag:A/30,akoLag:B/30})
    const runs=obs.map(x=>D.compareVolley(L,sim,x))
    const amount=runs.reduce((sum,z)=>sum+z.inside,0)
    const q=sim.events.find(e=>e.group===4&&e.kind==='ex')
    const band=k=>[q.low,1].map(v=>Math.floor(q.base*q.scale*k*v))
    return {sim,A,B,q,amount,first:runs[0].rows[3],second:runs[1].rows[0],nc:band(1),crit:band(q.cm)}
  }
  const band=row=>row.low+'–'+row.high
  const rows=[]
  for(const A of range([35,41]))for(const B of range([30,37])){
    const z=scenario(A,B)
    rows.push({茜延迟:A,亚子延迟:B,茜落点刻:z.q.t,亚子二轮生效刻:r.timeline[7].a.t+B,
      第一发第四段实测:z.first.raw,第一发第四段区间:band(z.first),第二发首段实测:z.second.raw,
      第二发首段区间:band(z.second),金额相容段:z.amount,可读总段:30,
      另笔27358在茜落点窗:Number(left<z.q.t&&z.q.t<=right),
      茜非暴击:z.nc.join('–'),茜暴击:z.crit.join('–')})
  }
  save('buff_lag',rows)
  const old=scenario(40,31),now=scenario(39,32)
  assert.equal(old.amount,28)
  assert.equal(now.amount,30)
  assert(rows.every(z=>(z.金额相容段===30)===(z.茜延迟>=36&&z.茜延迟<=39&&z.亚子延迟>=32&&z.亚子延迟<=35)))
  assert.deepEqual(now.crit,[18506,31105])
  assert.deepEqual(now.nc,[11967,20114])
  // Condition on the current six-clip half-tick timing solution and force
  // first Akane payment to 901.5, so the 40-tick application falls BEFORE
  // Mika's fourth shot, yet AFTER the separate 27,358 HP loss. Enumerate
  // all 33 EX shot times and verify the modifier state at each one.
  const cases=[]
  function active(z,t,delta){
    const result=[]
    for(const span of z.sim.spans){
      if(!['attack','critical','akane','maki','swim','clue','dodge'].includes(span.key))continue
      const start=span.t+Number(span.key==='akane'&&span.t===z.q.t)*delta
      if(t<span.end&&(span.key==='akane'?t>start:t>=start))result.push([span.key,span.value])
    }
    return JSON.stringify(result.sort())
  }
  for(const [label,z,sub] of [['整刻参考',now,false],['整刻旧值',old,false],['半刻参考',now,true],['半刻旧值',old,true]]){
    const earlier=sub?(z===old?[5,7,11]:[3,7,11]):[]
    const pay=r.timeline.map(x=>x.a.t*2-Number(earlier.includes(x.step)))
    replay(r,pay,2)
    const delta=pay[4]/2-r.timeline[4].a.t
    let aligned=0,compatible=0
    const mismatches=[]
    for(const shot of r.bursts)for(let j=0;j<11;j++){
      const t=pay[shot.step-1]/2+r.p.hitTicks[j]-Number(sub&&j===10)*.5
      const [l,h]=shot.shots[j]
      if(l-1<t&&t<=h)aligned++
      const nominal=shot.nom+r.p.hitTicks[j]
      if(active(z,t,delta)===active(now,nominal,0))compatible++
      else mismatches.push(shot.n+'.'+(j+1))
    }
    const ak=z.q.t+delta,ako=pay[7]/2+z.B
    const other=left<ak&&ak<=right
    cases.push({比较:label,茜延迟:z.A,亚子延迟:z.B,全局十二次付款刻:pay.map(x=>x/2).join(' '),
      未花首发第四段:pay[2]/2+46,茜降防落点:ak,未花二发第一段:pay[6]/2+34,亚子暴伤起点:ako,
      时点符合段数:aligned,与新参考攻防状态相同段数:compatible,攻防差异发段:mismatches.join(' '),
      茜落点也能解释独立27358:Number(other)})
    if(sub){
      assert.equal(aligned,33)
      assert.equal(compatible,33)
      assert.equal(other,z===now)
    }
  }
  save('buff_order',cases)
}
