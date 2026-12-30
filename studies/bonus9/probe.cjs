'use strict'
// Optional cross-check against an existing Binah Lab v09 directory.
// Does not copy the model, feed it damage labels, or alter its defaults.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
// The trial used a model from before the second shield review.
const trial=process.argv[2] && path.resolve(process.argv[2])
const v=trial || path.join(__dirname,'frozen')
const e=trial || path.join(__dirname,'../late9/frozen')
const dest=trial ? path.join(__dirname,'new-model') : __dirname
const L=require(path.join(v,'model.js'))
const {auditHand}=require(path.join(e,'evidence.js'))
const config=require('./replay.json')
const obs=require('./observations.json').otogi
const inputs=[[v,'model.js'],[e,'evidence.js']].map(([folder,f])=>[f,createHash('sha256').update(fs.readFileSync(path.join(folder,f))).digest('hex')])
if(!trial) assert.deepEqual(Object.fromEntries(inputs),require('./version.json').source)
const p={...L.defaults('otogi'),plan:config.plan,deck:config.deck,rate:config.rate,open:config.open,draw:config.draw,gap:config.gap,atk:config.atk,support:config.support}
const scenario=L.compile(p)
const check=auditHand(L,scenario,obs)
assert.ok(check.passed===check.total && check.total===obs.hand.length)
const timings=fs.readFileSync(path.join(__dirname,'timings.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(row=>row.split(',').map(Number))
const hr=(b,t)=>b.line.filter(x=>x.t<=t).at(-1)?.h ?? b.p.hp
const summary=[]
for(const D of [0,3,4,5,6,9]) {
  const q={...p,draw:D/30}
  const out=[]
  for(const [allowed,...ticks] of timings) {
    const ops=scenario.ops.map((o,i)=>({...o,t:ticks[i],w:0}))
    const b=L.compile(q,ops)
    const exact=b.s.casts.length===ticks.length && b.s.casts.every((a,i)=>a.t===ticks[i])
    if(exact) {
      assert.ok(allowed>=D)
      assert.equal(auditHand(L,b,obs).passed,obs.hand.length)
      const ex=b.line.filter(e=>e.kind==='mika' && e.part===11)
      assert.ok(ex.length===3)
      out.push([b.kill,b.s.casts[10].t,ex[2].h,hr(b,L.f(obs.duration)),b.groups[0].full,b.groups[1].full,b.groups[2].full])
    }
  }
  const col=i=>out.map(r=>r[i])
  const span=i=>out.length?[Math.min(...col(i)),Math.max(...col(i))]:['','']
  summary.push([D,timings.filter(x=>x[0]>=D).length,out.length,...Array.from({length:7},(_,i)=>span(i)).flat()])
}
const headings=['draw_ticks','eligible_cost_only','eligible_model','kill_min_tick','kill_max_tick','third_mika_min_tick','third_mika_max_tick','left_after_mika_min','left_after_mika_max','left_at_finish_min','left_at_finish_max','mika1_buff_min','mika1_buff_max','mika2_buff_min','mika2_buff_max','mika3_buff_min','mika3_buff_max']
fs.mkdirSync(dest,{recursive:true})
const save=(f,x)=>fs.writeFileSync(path.join(dest,f),x)
save('probe.csv',[headings,...summary].map(row=>row.join(',')).join('\n')+'\n')
save('version.json',JSON.stringify({source:Object.fromEntries(inputs),score:check.score},null,1)+'\n')
console.log('Hand probe',check.score)
console.log(fs.readFileSync(path.join(dest,'probe.csv'),'utf8'))
