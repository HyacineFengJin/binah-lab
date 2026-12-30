'use strict'
// Read EX observations only after enumerating all legal payment vectors.
// This script deliberately imports the original snapshot, not the updated UI.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {L:base,prior,Z,times,bands,build,scenarios,write}=require('./prior.cjs')
const M=require('../yeming1/microscope')
const {totals}=require('./entry.json')
const L={...base,defaults:id=>id==='yeming'?structuredClone(prior):base.defaults(id)}
const pay=require('../extraPanel9/records')
const observations=structuredClone(require('../extraPanel9/observations'))
const o=observations.yeming
const s=require('../extraPanel9/replay')
A.deepEqual(totals,o.totals)
A.deepEqual(s.windows,bands.map(q=>[q.lo,q.hi]))
const recordedTimes=fs.readFileSync(path.join(__dirname,'../extraPanel9/timings.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(r=>r.split(',').map(Number).slice(1))
A.deepEqual(times,recordedTimes)
const study= [1,2,3].map(serial=>{
 const hits=serial===3?require('../yeming3/subcheck/b3.cross.json'):serial===1?require('../firstcross7/b1.cross.json'):require('../yeming2/b2.json')
 const alt=require('../yeming'+serial+'/cast.json')
 const r=pay.swaps.yeming[[2,6,10][serial-1]]
 const cast=[r[5],r[7],r[6],r[8]]
 // The score always uses the full fee log, even where a later independent
 // observation narrows the possible time. Report any difference separately.
 A.equal(hits.length,11)
 for(const [v,t,h,V,T,H,n,k,note] of hits){
  A(Number.isFinite(h)&&h>H&&H>=0&&T>t&&L.f(T)>L.f(t))
  A(Number.isFinite(v)&&Number.isFinite(V))
  A(typeof note==='string' && k in M.quality9)
  if(n==null)A.equal(k,'mix')
  else if(k==='both'||k==='hp')A.equal(n,h-H)
  else if(k==='kill')A(H===0 && n>=h)
  else A(n>0&&n<=h-H)
 }
 return {run:'yeming',serial,hits,cast,alt,...(serial===3?{possibleOther:{7:4209,8:16501}}:serial===1?{possibleOther:require('../firstcross7/conditions.json').clearCandidates}:{})}
})
let points=[]
const add=(v,t,h,n)=>{
 const prev=points.find(r=>L.f(r[1])===L.f(t))
 if(prev){A.equal(prev[2],h);prev[3]+='、'+n}
 else points.push([v,t,h,n])
}
for(const {serial,hits} of study){
 for(const [i,h] of hits.entries()){
  add(...h.slice(0,3),serial+' 发 '+(i+1)+' 段前')
  add(...h.slice(3,6),serial+' 发 '+(i+1)+' 段后')
 }
}
add(42,22.534,6822697,'首发准备期')
// The old 28.400 / 6,779,941 pair conflicts with the earlier verified
// 28.367 frame. See firstcross7/README.md and initial/ref-before-cross.json.
add(46.5645,27.834,6782631,'尚未见蓝盾')
add(49.0777,28.367,6777884,'瞄准框遮挡')
add(50.2323,28.600,6769829,'仍未见蓝边，图标区被遮挡')
add(50.3184,28.634,6769829,'疑似盾顶首次露出')
add(50.5171,28.667,6762902,'另扣 6,927')
add(53.100,29.167,6762902,'单盾清晰可见')
add(53.186,29.200,6761076,'未花扣费前')
add(53.195,29.300,6757600,'未花扣费后')
add(76.67,53.8,4015529,'单层蓝盾')
add(76.691,53.834,4015529,'出现 ×2 上标')
add(86.152,63.3,1762630,'第三次陨石前')
add(86.224,63.367,1510982,'陨石同窗合计，费用 3')
add(86.241,63.434,1510982,'第三发已付费')
add(54.968,31.034,6525959,'一层蓝盾')
add(54.999,31.067,6508205,'两层蓝盾')
add(86.4997,63.700,1490026,'右格双盾仍在，另一个图标变化')
add(88.3327,65.467,1022594,'第六段外另扣 2,918')
add(89.6088,66.834,731505,'尾击前另掉 19,333')
add(89.7141,66.934,726689,'另扣 4,816')
add(89.7938,66.967,721813,'另扣 4,876')
add(89.8775,67.100,720068,'尾击前最后的余血')
for(let [v,t,h,n] of o.checkpoints)add(v,t,h,n)
o.checkpoints=points.sort((a,b)=>a[1]-b[1])
for(const [i,v] of points.entries())if(i)A(points[i-1][2]>=v[2],JSON.stringify([points[i-1],v]))
const pct=(a,b)=>+(100*a/b).toFixed(1)
const sum=(a,f=x=>x)=>a.reduce((s,x)=>s+f(x),0)
const miss=(t,r)=>Math.max(L.f(r.t0)+1-t,t-L.f(r.t1),0)
const timing=(rows,delta=0)=>{
 const d=rows.map(r=>miss(r.tick+delta,r))
 return {strict:d.filter(x=>!x).length,one:d.filter(x=>x<=1).length,max:Math.max(...d),delta}
}
const scores=(ticks,code='126')=>{
 const c=build(ticks,code==='T877'?8:7)
 if(code==='125'){c.cadence='custom';c.offsets=c.offsets.replace(/126$/,'125')}
 if(code==='08')c.cadence='uniform'
 const b=L.compile(c)
 A.deepEqual(b.s.casts.map(a=>a.t),ticks)
 const reviews=study.map(d=>M.compareVolley(L,b,d))
 const rows=reviews.flatMap(q=>q.rows)
 const end=M.endAudit(L,b,o)
 A.equal(rows.length,33); A(rows.every(r=>r.tick!=null))
 const shift=Array.from({length:41},(_,i)=>timing(rows,i-20))
 const paired=shift.toSorted((a,b)=>b.strict-a.strict||b.one-a.one||Math.abs(a.delta)-Math.abs(b.delta)||a.delta-b.delta)[0]
 const air=rows.filter(x=>x.known)
 const pairs=reviews.map(q=>[q.matched,q.inside,q.known])
 const mixedFail=rows.flatMap((r,j)=>r.k==='mix'&&r.low>r.drop?[[Math.floor(j/11)+1,r.part,r.low,r.drop]]:[])
 const fit={code,mixedFail,ticks,paid:[ticks[2],ticks[6],ticks[10]],...timing(rows),paired,pairs,read:air.length,inside:air.filter(r=>r.inside).length,kill:b.kill,remain:end.h,pass:study.every((d,i)=>ticks[[2,6,10][i]]>L.f(d.alt[1])&&ticks[[2,6,10][i]]<=L.f(d.alt[3]))}
 return {b,end,fit,reviews,rows}
}
const schemes=['126','125','08','T877']
const all=schemes.flatMap(code=>times.map(t=>scores(t,code).fit))
write('combinations',all)
const sample=scores(times[0])
const summarize=(code)=>{
 const full=all.filter(q=>q.code===code)
 const front=full[0]
 const stats=key=>[Math.min(...full.map(r=>r[key])),Math.max(...full.map(r=>r[key]))]
 return {code,front,strict:stats('strict'),one:stats('one'),inside:stats('inside'),kill:stats('kill'),remain:stats('remain'),withShift:Math.max(...full.map(r=>r.paired.strict)),strictAll:full.filter(q=>q.strict===33).length,oneAll:full.filter(q=>q.one===33).length}
}
const brief=schemes.map(summarize)
const fee=M.traceReview(L,sample.b,pay.traces.yeming)
const draws=M.castReview(L,sample.b,pay.swaps.yeming)
A.equal(fee.n,fee.ok);A(draws.every(z=>z.inside))
const budget=M.amountBudget(L,sample.b,o,study)
A(budget)
const diffs=sample.rows.map((v,i)=>({
 serial:1+Math.floor(i/11),part:v.part,lower:L.f(v.t0)+1,upper:L.f(v.t1),
 tick:v.tick,off:miss(v.tick,v),raw:v.raw,expect:v.pred,low:v.low,high:v.high,
 in:v.inside,k:v.k,before:v.h0,drop:v.drop,after:v.h1,tags:v.tags,
 timeOverAll:[...new Set(times.map(t=>t[[2,6,10][Math.floor(i/11)]]+v.offset))],
}))
const effects=M.evidenceSubstitution(L,sample.b,o,study)
A(effects)
const altRows=scores(times[0],'T877').rows
const firstPass=study.map((r,i)=>({...r,hits:require('../yeming'+(i+1)+'/b'+(i+1)+'.json')}))
const firstRead=firstPass.map(d=>M.compareVolley(L,sample.b,d)).map(q=>[q.matched,q.inside,q.known])
const rounds=sample.reviews.map((q,i)=>{
 const read=q.rows.filter(v=>v.known),h=q.rows[0].h0-q.rows.at(-1).h1
 return {serial:i+1,strict:q.matched,touch:M.fitStats(q).one,known:q.known,inside:q.inside,
  individual:sum(read,v=>v.raw),cap:sum(q.rows,v=>v.known?Math.min(v.raw,v.drop):v.drop),
  others:h-sum(q.rows,v=>v.known?Math.min(v.raw,v.drop):v.drop),
  expected:sum(q.rows,v=>v.pred),
  actualAtEnd:q.rows.at(-1).h1,modelAtEnd:M.diagnosticHP(sample.b,L.f(q.rows.at(-1).t1)),
  correction:q.rows.filter(v=>v.timing===false).map(v=>v.part),amountFail:q.rows.filter(v=>v.inside===false).map(v=>v.part)}
})
const independent=all.filter(x=>x.code==='126'&&x.pass)
const extra= [
 ['mark',2,76.67,53.800,4015529,76.691,53.834,4015529,null,'一层蓝盾变为两层。漆弹横幅先前出现，图标未直接标明来源。'],
 ['meteor',3,86.152,63.300,1762630,86.224,63.367,1510982,null,'多字重叠。此时费用 3，尚未扣除第三发 EX。按窗口合计记上界。'],
]
extra.push(...require('../firstcross7/icons.json'))
extra.sort((a,b)=>a[3]-b[3])
const records={
 ...pay,bursts:study,extra:{yeming:extra},
 info:{yeming:['夜明绘师 · 五张面板','实录结算未花带助战 A，羁绊 50 来自简介。未花专武、装备和攻击没有详情页，默认试专三 Lv.50、满技能、T777、攻击 5,669。其他五人按片尾面板，真纪 EX 为 3 级，原轴没有使用。','本局在前六局测完后独立核对。录像结算和最后一击在选片时已知，未用于选择段距或出手。']},
 clues:{yeming:[
 '第一轮先开亚子。付款观察可能跨多个刻度，主检验固定为最早可行组合，其他组合的对照见「第七局验证」。',
 '第二发第 4 段的 92,849 含 3,849 和 1,259。尾击只见部分主字，1,025,661 是由 1,027,744 减去 2,083 的拆分值。',
 '第三次普通技能陨石在 EX 扣费前。首击复读出 85,099，第 6 段按中间血量拆得 61,455。尾击大字 724,715，末击前余 720,068，至少有 4,647 溢出。']},
}
const summary={times,firstRead,fees:fee.n,slots:draws.length,options:times.length,unique:new Set(all.map(x=>x.paid.join(','))).size,first:times[0],last:times.at(-1),rounds,brief,budget,effects,dates:study.map(d=>[d.cast,d.alt]),fixed:sample.fit,end:sample.end,
  shifts:all.filter(q=>q.code==='126'&&q.ticks[9]===times[0][9]).map(z=>({paid:z.paid,pairs:z.pairs,strict:z.strict,one:z.one,inside:z.inside,remain:z.remain,kill:z.kill,pass:z.pass,shift:z.paired})),
  exceptions:diffs.filter(z=>z.off||z.in===false),altFail:altRows.map((z,i)=>[1+Math.floor(i/11),z.part,z.raw,z.low,z.high,z.inside]).filter(x=>x[5]===false),
  replicated:[independent.length,independent.length?Math.min(...independent.map(z=>z.strict)):null,independent.length?Math.max(...independent.map(z=>z.strict)):null],
  normal:extra
}
write('details',diffs)
write('holdout',{observations,records,summary})
console.log(JSON.stringify({fees:summary.fees,options:summary.options,unique:summary.unique,checkpoints:o.checkpoints.length,rounds,counts:brief.map(z=>[z.code,z.front.strict,z.strict,z.one,z.inside,z.strictAll,z.oneAll,z.front.paired]),exceptions:summary.exceptions.map(z=>[z.serial,z.part,z.off,z.in]),t8:summary.altFail,budget,effects:effects.map(x=>[x.id,x.remain,x.kill]),replicated:summary.replicated}))
