'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const digest=fs.readdirSync(path.join(__dirname,'frozen')).sort().map(file=>
 crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'frozen',file))).digest('hex')+'  frozen/'+file)
assert.equal(fs.readFileSync(path.join(__dirname,'sha256.txt'),'utf8').trim(),digest.join('\n'))
const {table,ids,labels,inside,range,replay,L,D}=require('./cards.cjs')
const {all,nominal,solve,scoreVector}=require('./solver.cjs')
const times=w=>w[0]===w[1]?String(w[0]):w[0]+'–'+w[1]
const diff=(b,a)=>[b[0]-a[1],b[1]-a[0]]
const total=v=>v.reduce((x,y)=>x+y,0)
const fitDomains=dom=>dom.map(list=>list.length===1?list[0]:'('+list.join('/')+')').join(' ')
function save(name,rows){
  const cell=x=>'"'+String(x??'').replace(/"/g,'""')+'"'
  const keys=Object.keys(rows[0])
  const lines=[keys,...rows.map(r=>keys.map(k=>r[k]))]
  fs.writeFileSync(path.join(__dirname,name+'.csv'),'\ufeff'+lines.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n')
}
function summaryMiss(misses){return misses.map(m=>m.key+' '+(m.gap>0?'+':'')+m.gap).join('，')}
function summarize(label,s){
  return {情景:label,参照窗:s.n,严格吻合:s.n-s.count,偏离总刻:s.sum,
    候选未花扣费组合:s.total,最优扣费组合:s.tuples,最优段距种数:s.vectors.length||null,
    各段可行刻:fitDomains(s.dom),偏出正晚负早_并列时仅示首个解:summaryMiss(s.misses)}
}
const best=solve(), head=solve(ids,{parts:10})
assert.equal(best.count,3)
assert.equal(best.total,2304)
assert.equal(best.vectors.length,2)
assert.equal(best.tuples,1)
assert.deepEqual(best.vectors,[125,126].map(x=>nominal.slice(0,10).concat(x)))
assert.deepEqual(best.T,all.map(x=>x.nom))
assert.equal(head.count,0)
assert.equal(head.tuples,1)
assert.equal(head.vectors.length,1)
assert.deepEqual(head.T,best.T)
assert.deepEqual(head.D,best.D.slice(0,10))
const cases=[
  summarize('五局基线（留出恋结御伽）',solve(ids.filter(id=>id!=='otogi'))),
  summarize('全部六局付费窗',best),
  summarize('只看前十段',head),
  summarize('固定推荐扣费刻',solve(ids,{source:'original'})),
  summarize('以市街二发变灰刻收窄扣费',solve(ids,{source:'visual'})),
  summarize('仅飘字和血差一致',solve(ids,{filter:(b,j)=>b.hits[j][7]==='both'})),
  summarize('排除混伤上界',solve(ids,{filter:(b,j)=>b.hits[j][7]!=='mix'})),
  summarize('排除击杀飘字',solve(ids,{filter:(b,j)=>b.hits[j][7]!=='kill'}))
]
for(const d of [124,125,126,127])cases.push(summarize('尾击固定为 '+d,solve(ids,{fixed:{10:d}})))
for(const k of ids)cases.push(summarize('单独 '+labels[k],solve([k])))

const soft=solve(ids,{pad:1,project:true})
assert(soft.count===0&&soft.dom.every((v,j)=>v.join(',')===(j===10?'125,126':[nominal[j]-1,nominal[j],nominal[j]+1].join(','))))
// All projected values fit with the same unmodified receipt tuple, so their
// Cartesian product is a tight count, not an optimistic upper bound.
assert(soft.dom.every((v,j)=>v.every(d=>all.every(b=>inside(b.nom+d,[b.shots[j][0]-1,b.shots[j][1]+1])))))
const relaxed=soft.dom.reduce((p,d)=>p*d.length,1)
assert.equal(relaxed,118098)
const held=[], heldoutCount=[]
for(const id of ids){
 const train=solve(ids.filter(x=>x!==id))
 const results=new Set()
 for(const schedule of train.vectors){
    const test=solve([id],{fixed:schedule})
    held.push({留出局:labels[id],训练窗:train.n,训练吻合:train.n-train.count,训练并列解:train.vectors.length,
      训练得段距:schedule.join(' '),留出窗:test.n,留出吻合:test.n-test.count,
      留出冲突:summaryMiss(test.misses),留出局扣费刻:test.T.join(' ')})
    results.add(test.n-test.count)
    if(id==='otogi'){
      assert.equal(train.n,176)
      assert.equal(train.n-train.count,174)
      assert.equal(train.vectors.length,1)
      assert.equal(schedule[10],126)
      assert.equal(test.n-test.count,32)
      assert.deepEqual(test.misses,[{key:'恋结御伽#3.11',gap:1}])
    }
 }
 assert.equal(results.size,1) // both tied training fits give same test score
 heldoutCount.push([...results][0])
}
save('heldout',held)
assert.equal(total(heldoutCount),203)

// Pairwise contradictions in the difference of two landings. The unknown
// cast time cancels exactly. Search ALL pairs, excluding payment observations.
const conflicts=[]
for(let i=0;i<10;i++)for(let j=i+1;j<11;j++){
 for(const a of all)for(const b of all){
  const x=diff(a.shots[j],a.shots[i]),y=diff(b.shots[j],b.shots[i])
  if(x[0]<=y[1])continue
  assert(j===10)
  conflicts.push({甲局:a.name,乙局:b.name,前段:i+1,后段:j+1,
   甲前段刻:times(a.shots[i]),甲后段刻:times(a.shots[j]),甲间隔:times(x),
   乙前段刻:times(b.shots[i]),乙后段刻:times(b.shots[j]),乙间隔:times(y),最小矛盾刻:x[0]-y[1],
   甲前证据:a.hits[i][7],甲后证据:a.hits[j][7],乙前证据:b.hits[i][7],乙后证据:b.hits[j][7]})
 }
}
assert.equal(conflicts.length,16)
assert(conflicts.some(c=>c.甲局==='市街#2'&&c.乙局==='恋结御伽#3'&&c.前段===2))
assert(conflicts.some(c=>c.甲局==='市街#3'&&c.乙局==='上神#3'&&c.前段===10))
assert(conflicts.some(c=>c.甲局==='市街#4'&&c.乙局==='佑米子#3'&&c.前段===1))
save('conflicts',conflicts)

const operations=[],anchors=[],landings=[],costRows=[],audit=[]
for(const r of Object.values(table)){
 const phase=Number(['hestia','yumi','otogi'].includes(r.id))
 const f30=r.options[0].times
 // One latent sub-step for *all* Mika payments in each of three clips.
 // No other payment moves. Neither the old observations nor the simulator
 // are modified. This is a separate temporal witness, not a damage replay.
 const f60=r.timeline.map(({a})=>2*a.t-(a.x===1?phase:0))
 const view30=replay(r,f30), view60=replay(r,f60,2)
 assert(f30.every((t,i)=>Math.ceil(f60[i]/2)===t))
 const seen=r.sw.length
 for(let i=0;i<r.timeline.length;i++){
  const {step,s,times:allowed}=r.timeline[i],a=view30[i],b=view60[i]
  if(!s)continue
  operations.push({录像:r.name,步骤:step,槽:a.idx,用牌:a.name,补入:a.next,类别:s.kind,扣费:a.use,
      窗前秒:s.t0,窗后秒:s.t1,可行窗刻:times(allowed),推荐刻:a.t,子刻例折算:b.t/2,
      例中扣费前:+b.before.toFixed(6),例中扣费后:+b.after.toFixed(6),观测前费:s.c0,观测后费:s.c1})
 }
 costRows.push({录像:r.name,总步骤:r.timeline.length,观测步:seen,固定其余步:r.timeline.length-seen,
    逐格去重费条:r.traced,合并去重费用:r.fee.size,三牌组合:r.hand.size,牌价点:r.price.size,
    费用手牌均相容的整局组合:total(r.options.map(g=>g.n)),不同未花扣费组合:r.options.length,
    未花推荐刻:r.options[0].mika.join(' '),子刻例折算:view60.filter(a=>a.x===1).map(a=>a.t/2).join(' ')})
 for(const b of r.bursts){
  const s=b.swap, empty=[L.f(s.oldLast)+1,L.f(s.emptyStart)],fresh=[L.f(s.emptyLast)+1,L.f(s.newAt)]
  assert(inside(b.nom,b.payment)&&empty[0]<=empty[1]&&fresh[0]<=fresh[1])
  const last=b.shots[10],t=b.nom
  anchors.push({录像发数:b.name,槽位:s.slot,扣费候选:times(b.payment),按原变灰记录候选:times(b.visual),联合扣费刻:t,
    首段较扣费:times(diff(b.shots[0],b.payment)),首段较空槽:times(diff(b.shots[0],empty)),
    首段较补牌:times(diff(b.shots[0],fresh)),空槽较联合扣费:times(diff(empty,[t,t])),
    补牌较联合扣费:times(diff(fresh,[t,t])),尾击刻:times(last),尾击减联合扣费:times(diff(last,[t,t])),
    用125:inside(t+125,last)?'相容':t+125<last[0]?'早':'晚',用126:inside(t+126,last)?'相容':t+126<last[0]?'早':'晚',
    尾击视频前秒:b.hits[10][0],尾击视频后秒:b.hits[10][3]})
  for(let j=0;j<11;j++){
   const d=nominal[j],c=f60[b.step-1],e=2*d-Number(j===10)
   const [left,right]=b.shots[j]
   const signed=t+d<left?t+d-left:t+d>right?t+d-right:0
   const fit=2*(left-1)<c+e&&c+e<=2*right
   assert(fit)
   // The visible effect windows from the model are only consulted for
   // detecting whether this fractional shift would cross an attack modifier.
   for(const span of r.b.spans.filter(x=>['attack','critical','akane','maki','swim','clue','dodge'].includes(x.key))){
     const on=u=>u<span.end&&(span.key==='akane'?u>span.t:u>=span.t)
     assert.equal(on(t+d),on((c+e)/2))
   }
   const [v0,t0,,v1,t1,,,kind]=b.hits[j]
   landings.push({录像发数:b.name,段:j+1,证据:kind,视频前秒:v0,视频后秒:v1,战斗前秒:t0,战斗后秒:t1,
     整数最早刻:left,整数最晚刻:right,联合扣费:t,统一延迟:d,整数落点126方案:t+d,越界刻126方案:signed,
     整数落点125方案:t+d-Number(j===10),越界刻125方案:j!==10?signed:Math.min(0,t+125-left)+Math.max(0,t+125-right),
     半刻例扣费:c/2,半刻例延迟:e/2,半刻例落点:(c+e)/2,窗口内:Number(fit)})
  }
 }
 for(const tail of [125,126]){
  const c={...r.c,cadence:'custom',offsets:nominal.slice(0,10).concat(tail).join(',')}
  const b=L.compile(c),end=D.endAudit(L,b,r.o)
  assert.deepEqual(b.s.casts.map(a=>a.t),f30)
  const mismatch=scoreVector(r.bursts,r.options[0].mika,L.hitSchedule(c))
  audit.push({录像:r.name,尾击延迟:tail,实录终点秒:r.o.duration,预期终点剩血:end.h,
    模型击杀刻:b.kill,模型击杀秒:+(b.kill/30).toFixed(3),严格命中窗:r.bursts.length*11-mismatch.length,
    偏出位置:mismatch.map(x=>x.key).join(' ')})
 }
}
assert.equal(operations.length,62)
assert.equal(landings.length,209)
assert.equal(total(costRows.map(r=>r.逐格去重费条)),469)
assert.equal(total(costRows.map(r=>r.总步骤)),74)
assert.equal(total(costRows.map(r=>r.合并去重费用)),472)
assert.equal(total(landings.map(r=>Number(r.越界刻126方案!==0))),3)
assert.equal(total(landings.map(r=>Number(r.越界刻125方案!==0))),3)
assert.equal(total(costRows.map(r=>r.三牌组合)),119)
assert.equal(total(costRows.map(r=>r.牌价点)),94)
save('payments',operations)
save('cards',costRows)
save('anchors',anchors)
save('landings',landings)
save('endpoints',audit)

function rateAnchor(label,makeWindow){
 const lags=all.map(b=>diff(b.shots[0],makeWindow(b)))
 const candidates=range([Math.min(...lags.map(x=>x[0])),Math.max(...lags.map(x=>x[1]))])
 const score=d=>lags.filter(w=>inside(d,w)).length
 const cap=Math.max(...candidates.map(score))
 return {参照:label,共同延迟最优候选刻:candidates.filter(d=>score(d)===cap).join(' '),
   可解释首段数上限:cap,总发数:all.length}
}
save('visual',[
 rateAnchor('同槽扣费窗',b=>b.payment),
 rateAnchor('旧牌消失至首次空槽',b=>[L.f(b.swap.oldLast)+1,L.f(b.swap.emptyStart)]),
 rateAnchor('末次空槽至新牌可辨',b=>[L.f(b.swap.emptyLast)+1,L.f(b.swap.newAt)])
])
// A single interior point suffices as a constructive witness. Check more
// grid choices to make clear that 125.5 itself is not identified.
const fractions=[]
for(const epsilon of [1,25,50,75,99]){
  const scale=100
  let fitted=0,paid=0
  for(const r of Object.values(table)){
    const shift=['hestia','yumi','otogi'].includes(r.id)?epsilon:0
    const times=r.timeline.map(({a})=>scale*a.t-(a.x===1?shift:0))
    replay(r,times,scale)
    paid+=r.sw.length
    for(const b of r.bursts)for(let j=0;j<11;j++){
      const t=times[b.step-1]+(j===10?scale*125+epsilon:scale*nominal[j])
      const [l,h]=b.shots[j]
      assert(t>scale*(l-1)&&t<=scale*h)
      fitted++
    }
  }
  fractions.push({尾击延迟刻:125+epsilon/scale,上神佑米子恋结御伽每次未花扣费提前刻:epsilon/scale,
    其他付款提前刻:0,通过扣费窗:paid,通过掉血窗:fitted})
}
save('subticks',fractions)

require('./draw.cjs')({save,times,diff,total,head,best,cases,summarize})
require('./orders.cjs')({save,times})
require('./grid.cjs')({save})
require('./boundary.cjs')({save})
save('fits',cases)

console.log('6 clips •',operations.length,'observed actions •',total(costRows.map(r=>r.合并去重费用)),'fee points •',all.length,'volleys')
console.log('Mika payment tuples',best.total,'| strict fit',best.n-best.count,'/',best.n,'| offsets',fitDomains(best.dom))
console.log('Leave-one-clip-out',total(heldoutCount),'/',best.n,'| schedules within ±1 tick',relaxed,'| half-tick witness',landings.filter(z=>z.窗口内===1).length,'/',best.n)
