'use strict'
const L=require('./model'),V=require('./variants'),M=require('./microscope'),A=require('node:assert/strict'),fs=require('node:fs')
const H=require('./holdout.json'),O={...require('./observations.json'),...H.observations}
const samples=[...require('./records.json').bursts,...H.records.bursts]
const result=[['样例','方案','复核主例','轮','段','证据','视频前秒','实战前秒','实战后秒','回放秒','回放段前HP','窗口起始HP','窗口全队掉血','回放原伤','换窗前HP','换窗前HP且命中','读取原伤','血量影响','按命中计算的影响','剩余差额','实读减回放','浮动分位下界','浮动分位上界','若其他伤害先扣的命中均伤下界','低于范围或超出上限','回放增益','原片','录像末原余血','只代此段后余血','余血减少量','只代此段后击杀秒']]
const pp=n=>n==null?'':n.toFixed(4)
let main=0,n=0
for(const [id,o] of Object.entries(O)){
 const clips=samples.filter(x=>x.run===id)
 if(!clips.length)continue
 for(const [i,u] of V.scenarios(L,id).entries()){
  if(!u.recommended&&!(i===0&&['city','field'].includes(id))&&!(id==='field'&&u.name==='试专三 T877')) continue
  const b=L.compile(u.c)
  for(const d of clips){
   const q=M.compareVolley(L,b,d)
   for(const r of q.rows){
    const g=M.singleGap9(b,q,r)
    A(g)
    A.equal(g.original,r.pred)
    if(r.known)A.equal(g.hpDelta+g.hitDelta+g.left,r.raw-r.pred)
    else A(g.left==null&&g.rankLow==null)
    if(r.inside)A(g.rankLow>=0&&g.rankLow<=g.rankHigh&&g.rankHigh<=100)
    if(u.recommended){main++;if(r.known)n++}
    if(u.recommended&&r.part===11&&d.serial===2){
      console.log(id,g.original,g.first,g.hit,r.raw,g.hpDelta,g.hitDelta,g.left,g.total,pp(g.rankLow),pp(g.rankHigh))
      if(id==='yeming')A.deepEqual([g.hpDelta,g.hitDelta,g.left,g.total],[-6346,14005,162865,170524])
    }
    const solo=M.onlyThisHit9(L,b,o,clips,q,r)
    const original=M.diagnosticHP(b,L.f(o.duration))
    if(d.serial===2&&r.part===11)console.log('代入',id,u.name,original,solo?.remain,solo?.kill/30)
    if(r.known)A(solo)
    else A.equal(solo,null)
    const link='https://www.bilibili.com/video/'+o.video+'/?'+(id==='snow'?'p=1&':'')+'t='+Math.floor(r.v0)
    result.push([id,u.name,u.recommended?1:0,d.serial,r.part,M.quality9[r.k],r.v0,r.t0,r.t1,r.sec?.toFixed(3),g.pre,r.h0,r.drop,g.original,g.first,g.hit,r.raw,g.hpDelta,g.hitDelta,g.left,g.total,pp(g.rankLow),pp(g.rankHigh),g.hitMin,r.inside==null?'':Number(!r.inside),r.tags,link,original,solo?.remain,solo?original-solo.remain:null,solo?.kill?(solo.kill/30).toFixed(3):null])
   }
  }
 }
}
const q=x=>'"'+String(x??'').replaceAll('"','""')+'"'
fs.writeFileSync(process.argv[2]||'单击拆解.csv','\ufeff'+result.map(r=>r.map(q).join(',')).join('\r\n')+'\r\n')
console.log({main,readable:n,all:result.length-1})
