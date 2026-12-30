// Check payment identities without reading their inferred actor labels.
// Inputs are pre-burst queue and prices, charge rate, visible costs, settled
// hand and estimated first-hit delay from the five previous runs.
'use strict'
const assert=require('node:assert/strict')
const {L,table,inside,range}=require('./cards.cjs')
const {solve}=require('./solver.cjs')
function paid(q,i){
  const copy=q.slice()
  copy[i]=q[3]
  copy.splice(3,1)
  copy.push(q[i])
  return copy
}
module.exports=function({save,times}){
  const r=table.otogi,rows=[],names=r.p.names
  const first=solve(['field','hestia','snow','city','yumi']).D[0]
  const groups=[[1,3,29.834,30.067,31.867],[2,7,53.567,53.767,54.634]]
  for(const [part,start,a,b,c] of groups){
    const [lo,end,after]=[a,b,c].map(x=>L.f(x))
    const fee=[...r.fee].filter(([t])=>t>=lo&&t<=end).sort(([t],[u])=>t-u)
    assert.equal(fee[0][0],lo)
    assert.equal(fee.at(-1)[0],end)
    const boxes=[]
    for(let k=1;k<fee.length;k++){
      const [before,m]=fee[k-1],[now,n]=fee[k]
      if(m!==n)boxes.push({l:before+1,h:now,cost:m-n,remain:n})
    }
    const actual=r.hand.get(after)
    assert(actual)
    const initial=L.cardsAt(r.b,lo)
    assert.equal(initial.deals[1],2)
    assert(initial.cost+r.p.unit*(after-lo)<10)
    assert.equal(Math.floor(initial.cost+r.p.unit*(end-lo)),fee[0][1])
    let q=r.p.deck
    for(const item of r.timeline.slice(0,start-1))q=paid(q,item.a.idx)
    assert.deepEqual(q.slice(0,3),initial.ids)
    const [x0,x1]=r.bursts[part-1].shots[0]
    const must=[x0-first,x1-first],candidates=[]
    function branch(deck,k,left,seq=[]){
      if(k===boxes.length){
        const slots=deck.slice(0,3).join('')
        const mika=seq.filter(ev=>ev.x===1)
        assert.equal(mika.length,1)
        const ev=mika[0],window=boxes[ev.k],same=seq.filter(x=>x.k===ev.k)
        const idx=same.indexOf(ev)
        // At least one integer tick separates consecutive payments.
        const w=[window.l+idx,window.h-(same.length-1-idx)]
        const slotOK=slots===actual,shotOK=range(w).some(t=>inside(t,must))
        const key=seq.map(ev=>ev.x).join('')
        if(slotOK&&shotOK)candidates.push(key)
        const text=s=>Array.from(s,x=>names[x]).join('·')
        rows.push({轮次:part,费条:[fee[0][1],...boxes.map(z=>z.remain)].join('→'),初始队列:text(q),
          按各付款窗分组:boxes.map((z,i)=>seq.filter(e=>e.k===i).map(e=>names[e.x]).join('→')).join(' | '),
          模拟牌序:text(slots),稍后可辨牌序:text(actual),牌序符合:Number(slotOK),
          仅按费用未花支付刻:times(w),按五局首段反推支付刻:times(must),
          首段符合:Number(shotOK),两者均符合:Number(slotOK&&shotOK)})
        return
      }
      if(!left){branch(deck,k+1,boxes[k+1]?.cost,seq);return}
      if(seq.filter(z=>z.k===k).length>boxes[k].h-boxes[k].l)return
      for(let i=0;i<3;i++){
        const x=deck[i], cost=initial.prices[x]
        if(cost>left)continue
        branch(paid(deck,i),k,left-cost,seq.concat({k,x}))
      }
    }
    branch(q,0,boxes[0].cost)
    assert.deepEqual(candidates,[r.timeline.slice(start-1,start+2).map(z=>z.a.x).join('')])
  }
  save('orders',rows)
}
