'use strict'
// Sum realized team damage at corresponding EX boundaries. Timelines
// remain independent and neither trajectory is moved to fit a boundary.
const L=require('./model'),V=require('./variants'),M=require('./microscope')
const H=require('./holdout.json'),O={...require('./observations.json'),...H.observations}
const samples=[...require('./records.json').bursts,...H.records.bursts]
const A=require('node:assert/strict'),fs=require('node:fs')
const result=[['样例','方案','复核主例','节点','轮','节点类型','原片位置秒','实战秒','模型秒','实战剩血','模型剩血','实战区间伤害','模型区间伤害','模型本段少打','模型累计少打','按实战秒硬比的累计差额','原片']]
const print=n=>n==null?'':n.toFixed(3)
let total=0,skipped=[]
for(const [id,o] of Object.entries(O)){
 const clips=samples.filter(x=>x.run===id)
 if(!clips.length)continue
 const variants=V.scenarios(L,id)
 for(const [i,u] of variants.entries()){
  const b=L.compile(u.c)
  const a=M.alignedLedger9(L,b,o,clips)
  if(!a){
    A(!u.recommended)
    skipped.push(id+' / '+u.name)
    continue
  }
  let x=0,y=0
  for (const z of a){
   x+=z.actual
   y+=z.predicted
   A.equal(x-y,z.gap)
   A.equal(z.model-z.h,z.gap)
   const link='https://www.bilibili.com/video/'+o.video+'/?'+(id==='snow'?'p=1&':'')+'t='+Math.floor(z.v??0)
   result.push([id,u.name,u.recommended?1:0,z.label,z.serial||'',z.kind,print(z.v),print(z.at),print(z.t/30),z.h,z.model,z.actual,z.predicted,z.diff,z.gap,z.wall,link])
  }
  A.equal(x,b.p.hp)
  A.equal(a.at(-1).wall,a.at(-1).gap)
  A.equal(a.at(-1).gap,M.endAudit(L,b,o).h)
  if(id==='field'&&i===0){
    A.deepEqual(a.filter(x=>x.kind==='tail').map(x=>x.gap),[130524,297316,413396])
  }else if(id==='yeming'&&u.recommended){
    A.deepEqual(a.filter(x=>x.kind==='tail').map(x=>x.gap),[45648,248636,270526])
    A.equal(a[2].wall,1129769)
  }
  total++
 }
}
const q=x=>'"'+String(x??'').replaceAll('"','""')+'"'
fs.writeFileSync(process.argv[2]||'分段差额.csv','\ufeff'+result.map(r=>r.map(q).join(',')).join('\r\n')+'\r\n')
console.log('已对齐',total,'组',result.length-1,'行。录像结束时末发不全，跳过',skipped)
