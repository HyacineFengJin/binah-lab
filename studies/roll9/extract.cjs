// Optional exporter. Read-only v09. The offline audit uses snapshot.json alone.
'use strict'
const fs = require('node:fs'), path = require('node:path')
const assert = require('node:assert/strict'), crypto = require('node:crypto')
const src = path.resolve(process.argv[2] || path.join(__dirname,'../..'))
const files=['model.js','records.json','variants.js','microscope.js','observations.json']
const [L,R,V,M,O] = files.map(f=>require(path.join(src,f)))
const inputs=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(src,f))).digest('hex')]))
const out={inputs,columns:['volley','part','video0','time0','hp0','video1','time1','hp1','amount','kind','mask','capAtZeroHP','otherDamageCap15'],runs:{}}
const letters={'茜':'A','真纪':'M','日鞠':'H','忧':'U','亚子':'C','春风华':'F','水忧':'W','水忧NS':'N'}
for(const id of ['field','hestia','otogi','snow','yumi','city']){
 const scenario=V.scenarios(L,id).find(o=>o.recommended)
 const b=L.compile(scenario.c),p=b.p
 assert.equal(p.hp,7000000)
 const rows=[]
 const shots=b.events.filter(e=>e.kind==='mika')
 for(const d of R.bursts.filter(z=>z.run===id)){
   const q=M.compareVolley(L,b,d)
   assert.equal(q.inside,q.known)
   for(const h of q.rows){
     const e=shots[(d.serial-1)*11+h.part-1]
     assert(e.pc===1&&e.part===h.part&&e.t===h.tick)
     assert(Math.abs(e.low-(1376/2376+0.1))<1e-12)
     assert.equal(h.raw==null,h.k==='mix')
     const mask=e.tags.split(' · ').map(s=>letters[s]).join('')
     const cap=h.k==='kill'?b.events.filter(x=>x.scale&&x.kind!=='mika'&&x.t>L.f(h.t0)-15&&x.t<=L.f(h.t1)+15)
          .reduce((z,x)=>z+Math.floor(x.base*x.cm*(x.scale+x.bonus*x.segments)+1e-7),0):null
     rows.push([d.serial,h.part,h.v0,h.t0,h.h0,h.v1,h.t1,h.h1,h.raw,h.k,mask,e.base*e.scale*e.cm,cap])
   }
 }
 out.runs[id]={video:O[id].video,scenario:scenario.name,
   panel:[p.atk[1],p.gear[1],p.critBase,p.support],rows}
}
assert.equal(Object.values(out.runs).flatMap(r=>r.rows).filter(h=>h[8]!==null).length,182)
fs.writeFileSync(path.join(__dirname,'snapshot.json'),JSON.stringify(out,null,2)
  .replace(/\[\s*(-?\d+(?:\.\d+)?(?:,\s*(?:-?\d+(?:\.\d+)?|null|"[^"\n]*"))+)\s*\]/g,(_,x)=>'['+x.replace(/,\s*/g,', ')+']')+'\n')
