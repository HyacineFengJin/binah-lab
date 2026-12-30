'use strict'
// The engine is the pre-existing six-run snapshot. Only the identity of
// the seventh run is added for the diagnostic routines. No HP or EX hits
// from run seven enter this file. A frozen T777 primary plus T877 alternative.
const A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const L = require('../yeming1/model')
const E = require('./entry.json')
const cards = [0,4,1,5,2,0,1,5,4,2,1]
const deck = [1,0,3,4,2,5]
const rates = E.panels.map(r => r[6])
const panel = {
 ...L.defaults('yumi'), id:'yeming', deck,
 support:Math.floor(rates[4]/10)+Math.floor(rates[5]/10),
 atk:rates.map((v,i)=>i===1?5669:v),
 gear:[35,40,30,35,43,30],
 panelStats:{uiGlove:7,uiCharm:4,uiPS:4,uiNS:7,makiGlove:7,makiWatch:7,makiSS:10,himariWatch:7,himariNS:4},
 akaneNs:4, makiEx:3, himari2:true,
 mikaMotion:'split', entryTicks:55, restartTicks:20, meteorTicks:65,
 open:2, rate:0.5052, draw:0.133, gap:0.033, firstMark:28.5,markCycle:25,markAt:'',
 akaneLag:1.3, akoLag:1.067, himariLag:1.033, cadence:'measured', goal:67.633,plan:''
}
A.equal(panel.support,758)
A.equal(cards.includes(3),false) // The old EX simulator used Lv 4 or 5 only. No Maki EX here.
const bands = cards.map((x,i)=>{
 const a=E.slots.filter(r=>r[6]===i).at(-1), z=E.slots.find(r=>r[6]===i+1)
 return {x,step:i+1,a,z,lo:L.f(a[1])+1,hi:L.f(z[1])}
})
// A stable 3-card read constrains logical identities and shown prices.
// A grayed-out/empty slot does not by itself constrain the logical deck.
const matches=(p,s,k)=>{
 for(const row of E.slots.filter(v=>v[6]===k)){
  const t=L.f(row[1]), hand=L.cardsAt({p,s},t)
  if(t<s.t || (row[2]!=null && Math.floor(hand.cost+1e-8)!==row[2]))return false
  if(row[7]){
   if(hand.ids.join('')!==row[7])return false
   for(let i=0;i<3;i++){
    const m = /^(未花|亚子|真纪|日鞠|茜|忧)(\d+)/.exec(row[3+i])
    if(!m||m[1]!==p.names[hand.ids[i]]||Number(m[2])!==hand.prices[hand.ids[i]])return false
   }
  }
 }
 return true
}
const solve=(open,refill)=>{
 const p=L.prep({...panel,open:open/30,draw:refill/30})
 const result=[]
 const step=(k,s,times)=>{
  if(!matches(p,s,k))return
  if(k===bands.length){result.push(times);return}
  const {x,lo,hi}=bands[k]
  for(let t=lo;t<=hi;t++){
   const a=L.advance(p,s,{x,t,target:1,w:0})
   if(a && a.t===t)step(k+1,a,[...times,t])
  }
 }
 step(0,L.init(p),[])
 return result
}
const scenarios=[]
for(const open of [60,59])for(let draw=0;draw<=12;draw++){
 const ok=solve(open,draw)
 scenarios.push({open,draw,n:ok.length,first:ok[0]??null})
}
const times=solve(60,4)
A(times.length,'No solution to the registered fee/slot constraints')
const build=(ticks,hat=7)=>{
 const c=structuredClone(panel)
 if(hat===8){c.atk[1]=5871;c.gear[1]=45;c.critBase=241}
 c.plan=L.print(c,ticks.map((t,i)=>({t,x:cards[i]})))
 return c
}
const prior=build(times[0]),Z=build(times[0],8)
const f=L.compile(prior)
A.deepEqual(f.s.casts.map(a=>a.t), times[0])
A.deepEqual(L.hitSchedule(prior),[34,38,42,46,57,61,66,70,75,79,126])
const write=(name,value)=>fs.writeFileSync(path.join(__dirname,name+'.json'),JSON.stringify(value,null,2)+'\n')
if(require.main===module){
 write('payments',{bands,times,scenarios})
 write('prior',prior)
 const projections = times.map(ticks=>{
  const b=L.compile(build(ticks))
  return {ticks,ex:b.s.casts.filter(a=>a.x===1).map(a=>a.t),
   projection:b.line.filter(e=>e.kind==='mika').map(e=>[e.t,e.raw,e.h,e.tags]),finish:b.kill}
 })
 write('predictions',projections)
 console.log(JSON.stringify({earliest:times[0],plans:times.length,earliestText:prior.plan,strictlyFee:scenarios.map(x=>x.n),kill:f.kill,events:projections[0].projection.map(a=>a[0])}))
}
module.exports={L,prior,Z,cards,times,build,bands,scenarios,write}
