// Project observations onto *whole* legal card-payment sequences. No damage
// windows are consulted in this stage. Only files in ./frozen are read.
'use strict'
const assert = require('node:assert/strict')
const L = require('./frozen/model.js')
const D = require('./frozen/microscope.js')
const {scenarios} = require('./frozen/variants.js')
const R = require('./frozen/records.json')
const O = require('./frozen/observations.json')
const labels = {field:'S39',hestia:'上神',snow:'踏雪',city:'市街',yumi:'佑米子',otogi:'恋结御伽'}
const ids = Object.keys(labels)
const ticks = (a,b)=>[L.f(a)+1,L.f(b)]
const range = ([l,h])=>Array.from({length:h-l+1},(_,j)=>l+j)
const inside = (t,[l,h])=>l<=t&&t<=h
const table = {}
for(const id of ids){
  const c=scenarios(L,id).find(x=>x.recommended).c
  const b=L.compile(c), p=b.p
  assert(!p.hoshi && p.phaseMode==='fixed')
  const raw=R.swaps[id], sw=D.castReview(L,b,raw)
  assert(sw.every(s=>s.inside===true))
  const fee=new Map(), hand=new Map(), price=new Map()
  const insert=(db,t,value)=>{
    if(value==null)return
    if(db.has(t))assert.equal(db.get(t),value)
    db.set(t,value)
  }
  for(const [v,t,n] of R.traces[id])insert(fee,L.f(t),n)
  const traced=fee.size
  for(const [v,t,n,q,who,cost] of O[id].hand){
    insert(fee,L.f(t),n)
    insert(hand,L.f(t),q)
    if(who!=null)insert(price,L.f(t),[who,cost].join(','))
  }
  for(const s of sw){
    insert(fee,L.f(s.t0),s.c0)
    insert(fee,L.f(s.t1),s.c1)
  }
  const tests=Array.from(new Set([...fee.keys(),...hand.keys(),...price.keys()])).sort((x,y)=>x-y)
  const timeline=b.s.casts.map((a,i)=>{
    const s=sw.find(z=>z.step===i+1)
    const times=s?ticks(s.t0,s.t1):[a.t,a.t]
    assert(inside(a.t,times))
    return {step:i+1,a,s,times}
  })
  const bursts=R.bursts.filter(d=>d.run===id).map(d=>{
    const {step,a,s,times}=timeline.filter(x=>x.a.x===1)[d.serial-1]
    assert(s)
    const v=D.hitWindows(L,d)
    assert(v.windows.length===11)
    assert(v.from>=times[0]&&v.to<=times[1])
    return {id,n:d.serial,name:labels[id]+'#'+d.serial,step,slot:s.slot,nom:a.t,
      payment:times,visual:[v.from,v.to],shots:v.windows,hits:d.hits,swap:s}
  })
  table[id]={id,c,b,p,name:labels[id],o:O[id],sw,timeline,traced,fee,hand,price,tests,bursts}
}

function match(r,t,cost,ids,prices){
  return (!r.fee.has(t)||r.fee.get(t)===cost) &&
    (!r.hand.has(t)||r.hand.get(t)===ids.join('')) &&
    (!r.price.has(t)||(()=>{const [x,price]=r.price.get(t).split(',').map(Number);return prices[x]===price})())
}

// Check all observations from the preceding cast until just *before* the
// following one. A fee label shown on a payment tick is post-payment.
function anchors(r,s,until){
  for(const t of r.tests)if(t>=s.t&&t<until){
    const a=L.cardsAt({p:r.p,s},t)
    if(!match(r,t,Math.floor(a.cost+1e-8),a.ids,a.prices))return false
  }
  return true
}
function mergeKey(s,mika){
  // A past recovery lock has no more effect on costs or logical hands.
  return JSON.stringify([mika,s.t,s.co,s.q,s.ready.map(t=>Math.max(t,s.t)),s.deals,s.pending,s.auras])
}
function enumerate(r, allowEmpty=false){
  const {p}=r
  let nodes=[{s:L.init(p),times:[],mika:[],n:1,shift:0}]
  for(const {a,s:sw,times} of r.timeline){
    const next=new Map()
    for(const z of nodes) for(const t of range(times)){
      if(!anchors(r,z.s,t))continue
      const s=L.advance(p,z.s,{x:a.x,target:a.target,t,w:0})
      if(!s||s.t!==t)continue
      const paid=s.casts.at(-1)
      if(paid.cost!==a.cost||paid.idx!==a.idx||paid.next!==a.next)continue
      if(sw)assert(p.names[paid.x]===sw.old&&p.names[paid.next]===sw.newCard&&paid.idx+1===sw.slot)
      const mika=a.x===1?[...z.mika,t]:z.mika
      const key=mergeKey(s,mika)
      const y=next.get(key)
      const shift=z.shift+Math.abs(t-a.t)
      if(!y||shift<y.shift)next.set(key,{s,mika,times:[...z.times,t],n:(y?.n||0)+z.n,shift})
      else y.n+=z.n
    }
    nodes=[...next.values()]
  }
  const out=new Map()
  for(const z of nodes)if(anchors(r,z.s,Infinity)){
    const key=z.mika.join(','), y=out.get(key)
    if(!y||z.shift<y.shift)out.set(key,{mika:z.mika,times:z.times,n:(y?.n||0)+z.n,shift:z.shift})
    else y.n+=z.n
  }
  const results=[...out.values()].sort((x,y)=>x.shift-y.shift)
  if(!allowEmpty)assert(results.length&&results[0].shift===0)
  return results
}

// Independent integer fee audit. Scale=2 uses half steps, keeping the source
// charge interval, logical draw, motion locks, movement, discount and cap.
function replay(r,scaled,scale=1){
  const {p,timeline}=r
  const U=10000*30*scale, rate=Math.round(10000*p.rate)
  assert(Math.abs(rate/10000-p.rate)<1e-12)
  const q=p.deck.slice(), ready=Array(6).fill(0), deals=Array(6).fill(0)
  const pending=[], receipts=[]
  let money=0,index=0,last=-1000000
  const price=x=>deals[x]?Math.ceil(p.costs[x]/2):p.costs[x]
  const until=Math.max(scaled.at(-1),scale*r.tests.at(-1))
  for(let t=0;t<=until;t++){
    if(t>p.opening*scale)money=Math.min(10*U,money+rate)
    for(const d of pending)if(d.at===t)deals[d.target]=d.uses
    if(t===scaled[index]){
      const {a,s,step,times}=timeline[index]
      const x=a.x, idx=q.indexOf(x), next=q[3], use=price(x)
      assert(idx>=0&&idx<3&&idx===a.idx&&next===a.next)
      assert(t-last>=p.minGap*scale&&t>=ready[x])
      assert(money>=use*U&&use===a.cost)
      if(x>=1&&x<=3)assert(!p.moves.some(([l,h])=>t>=scale*l&&t<scale*h))
      if(s)assert(t>(times[0]-1)*scale&&t<=times[1]*scale)
      receipts.push({step,t,idx:idx+1,x,name:p.names[x],next:p.names[next],use,before:money/U,after:money/U-use})
      money-=use*U
      q[idx]=next
      q.splice(3,1)
      q.push(x)
      ready[next]=Math.max(ready[next],t+scale*p.refill)
      ready[x]=t+scale*p.lock[x]
      if(deals[x])deals[x]--
      if((x===4&&p.fuuka)||(x===0&&p.ui)){
        pending.push({target:a.target,at:t+scale*(x===4?L.f(p.akoLag):77),uses:x===4?1:2})
      }
      last=t
      index++
    }
    if(t%scale===0)assert(match(r,t/scale,Math.floor(money/U),q.slice(0,3),p.costs.map((_,x)=>price(x))),
      'fee/hand mismatch '+r.id+' @'+t+'/'+scale)
  }
  assert.equal(index,timeline.length)
  return receipts
}
for (const r of Object.values(table)) {
  r.options=enumerate(r)
  for(const g of r.options)replay(r,g.times)
}
module.exports={table,ids,labels,range,inside,replay,enumerate,L,D}
