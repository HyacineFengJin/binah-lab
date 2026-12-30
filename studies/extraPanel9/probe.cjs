'use strict'
// Exercise the pre-existing scheduling functions only, without invoking damage, HP or ranking.
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict')
const model=path.resolve(process.argv[2] || path.join(__dirname,'../yeming1'))
const L=require(path.join(model,'model.js')), E=require(path.resolve(process.argv[3] || path.join(__dirname,'../late9/frozen'),'evidence.js'))
const ref=require('./observations.json').yeming,r=require('./replay.json')
const tc=fs.readFileSync(path.join(__dirname,'timings.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(x=>x.split(',').map(Number).slice(1))
const config={...L.defaults('otogi'),deck:r.deck,plan:r.plan,rate:r.rate,open:r.open,gap:r.gap,move:''}
const table=[['开费刻','同槽等待刻','待检时序','支付逐刻及费条全符','最少相符费用','最多相符费用','最少相符整手','最少相符卡价','第八步扣费最早刻','第八步扣费最晚刻']]
for(const offset of [60,59]) for(let d=0;d<=18;d++){
  const work={...config,open:offset/30,draw:d/30},p=L.prep(work)
  const ops=L.parse(work)
  const rows=tc.map(ticks=>{
    const s=L.schedule(p,ops.map((o,j)=>({...o,t:ticks[j],w:0})))
    const h=E.auditHand(L,{p,s},ref)
    const exact=s.casts.length===ticks.length&&s.casts.every((a,i)=>a.t===ticks[i])
    if(d<=9&&offset===60){
      assert(exact)
      assert.equal(h.passed,ref.hand.length)
      assert.equal(s.casts.map(a=>a.x).join(''),r.order)
    }
    return [exact&&h.passed===ref.hand.length,...h.score.map(q=>q.yes),s.casts[7].t]
  })
  const lo=i=>Math.min(...rows.map(a=>a[i])),hi=i=>Math.max(...rows.map(a=>a[i]))
  table.push([offset,d,rows.length,rows.filter(a=>a[0]).length,lo(1),hi(1),lo(2),lo(3),lo(4),hi(4)])
}
fs.writeFileSync(path.join(__dirname,'probe.csv'),table.map(a=>a.join(',')).join('\n')+'\n')
console.log('Timing-only schedule audit complete.',table[5],table[11],table[24])
