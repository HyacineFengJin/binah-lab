// Conditional logical refill bounds. Empty slots and visible art are withheld
// until after the payment search. "Wait" is the model's *minimum* delay from
// paying a card to being able to pay its replacement in the same slot.
'use strict'
const assert=require('node:assert/strict')
const {table,ids,range,replay,enumerate,L}=require('./cards.cjs')
const {solve}=require('./solver.cjs')
const same=(x,y)=>String(x)===String(y)
const withWait=(r,w,g=r.p.minGap)=>({...r,p:{...r.p,refill:w,minGap:g}})
function withTick(r,step,t){
  return {...r,timeline:r.timeline.map(x=>x.step===step?{...x,times:[t,t]}:x)}
}
function nextSlot(r,a){return r.timeline.find(j=>j.step>a.step&&j.a.idx===a.a.idx)}
function witness(r){
  const list=enumerate(r,true)
  const fit=list.find(g=>same(g.mika,r.options[0].mika))
  if(fit)replay(r,fit.times)
  return {list,fit}
}
// With *no* draw wait and fixed first-ten payment ticks, project the next
// same-slot event. This explicitly avoids using the default wait as evidence.
function projection(r,a,b){
  const feasible=[]
  const z=withWait(r,0)
  for(const t of range(b.times)){
    const list=enumerate(withTick(z,b.step,t),true)
    if(list.some(g=>same(g.mika,r.options[0].mika)))feasible.push(t-a.a.t)
  }
  assert(feasible.length)
  return feasible
}
function spans(set){
  return set.every((x,i)=>x===set[0]+i)?set[0]+(set.length>1?'–'+set.at(-1):''):set.join('/')
}

module.exports=function({save,times,diff,total,head,best,cases,summarize}){
  const draw=[],short=[],caps={},loose={},upper={}
  const T=head.T
  assert.deepEqual(T,ids.flatMap(id=>table[id].options[0].mika))
  for(const r of Object.values(table)){
    const pairs=r.timeline.map(a=>[a,nextSlot(r,a)]).filter(([a,b])=>b)
    const ceiling=Math.min(...pairs.map(([a,b])=>b.times[1]-a.times[0]))
    // Increasing a lower bound cannot add plans. Test one impossible
    // point above a direct ceiling from raw same-slot payment windows.
    let prev=Infinity,prevAll=Infinity
    for(let w=0;w<=ceiling+1;w++){
      const z=withWait(r,w)
      const {list,fit}=witness(z)
      const n=total(list.map(g=>g.n)),m=fit?.n||0
      assert(n<=prevAll&&m<=prev)
      prevAll=n;prev=m
      if(fit)caps[r.id]=w
      draw.push({录像:r.name,最短等待设定刻:w,已用设定:Number(w===r.p.refill),仅费用手牌整局解:n,
        仅费用手牌未花组合:list.length,再要求前十段吻合的整局解:m,
        整局例扣费刻:fit?.times.join(' '),与参考轴相差总刻:fit?.shift})
    }
    assert(!prevAll&&!prev)
    const cap=caps[r.id], top=witness(withWait(r,cap)).fit.times
    upper[r.id]=Infinity
    for(const [a,b] of pairs){
      if(a.a.x!==1||!a.s||!b.s||b.times[0]-a.times[1]>60)continue
      const q=r.bursts.find(z=>z.step===a.step)
      assert.equal(b.a.x,a.a.next)
      const A=a.a.t, B=b.a.t, w=projection(r,a,b)
      const raw=diff(b.times,a.times)
      const empty=L.f(a.s.emptyLast),newAt=L.f(a.s.newAt)
      assert(empty<newAt)
      const minPay=Math.max(a.times[0]-1,...q.shots.slice(0,10).map(([l],j)=>l-1-head.D[j]))
      const excl=b.times[1]-minPay
      upper[r.id]=Math.min(upper[r.id],excl)
      assert(cap<excl)
      short.push({录像发数:q.name,槽位:b.a.idx+1,步骤:a.step+'→'+b.step,补牌:r.p.names[b.a.x],
        支付类别:a.s.kind+'→'+b.s.kind,未花付款窗刻:times(a.times),后继付款窗刻:times(b.times),
        单看支付两窗间隔刻:times([Math.max(1,raw[0]),raw[1]]),锁定前十段后未花扣费刻:A,
        不预设补牌等待的可行间隔刻:spans(w),预设间隔下参考轴实际间隔刻:B-A,
        该录像允许的最大整数等待:cap,满足最大等待的后继付款刻:top[b.step-1],
        亚刻间隔严格小于:excl,该牌较未花付款可辨延迟刻:times([empty+1-A,newAt-A]),
        后继最晚付款领先可辨最少刻:Math.max(0,empty+1-b.times[1])})
    }
    loose[r.id]=enumerate(withWait(r,0,1),true)
  }
  save('draw',draw)
  save('reuse',short)
  const cap=Math.min(...Object.values(caps))
  const bound=Math.min(...Object.values(upper))
  assert.equal(cap+1,bound)
  assert.equal(cap,5)
  assert.equal(caps.otogi,5)
  // Relax the input assumptions which already differ across clips.
  // Confirm that the nominal solution is not induced by configured waits.
  const weak=solve(ids,{alternate:loose})
  const weakHead=solve(ids,{alternate:loose,parts:10})
  for(const [before,after] of [[best,weak],[head,weakHead]]){
    assert.equal(before.count,after.count)
    assert.equal(before.tuples,after.tuples)
    assert.deepEqual(before.vectors,after.vectors)
    assert.deepEqual(before.T,after.T)
  }
  cases.push(summarize('所有局统一补牌等待 0 刻，出牌最小间隔 1 刻',weak))
  cases.push(summarize('同一放宽条件，只看前十段',weakHead))
  const sameCap=Object.fromEntries(ids.map(id=>[id,enumerate(withWait(table[id],cap,1),true)]))
  const packed=solve(ids,{alternate:sameCap})
  assert.deepEqual(packed.vectors,best.vectors)
  assert.deepEqual(packed.T,best.T)
  cases.push(summarize('所有局统一补牌等待 '+cap+' 刻，出牌最小间隔 1 刻',packed))
  // Fractional examples below use integer arithmetic at a finer time scale.
  // They test event compatibility only. Attack modifiers need not stay constant.
  const witnesses=[]
  for(const sub of [0,50,99]){
    const scale=100
    const wait=cap+sub/scale
    const tail=125+sub/scale
    let hits=0
    for(const r of Object.values(table)){
      const z=withWait(r,wait,1)
      const x=sameCap[r.id].find(g=>same(g.mika,r.options[0].mika))
      const pay=x.times.map((t,i)=>scale*t-(r.id!=='city'&&r.timeline[i].a.x===1?sub:0))
      const checks=replay(z,pay,scale)
      let good=0
      for(const b of r.bursts)for(let j=0;j<11;j++){
        const y=pay[b.step-1]+(j===10?125*scale+sub:head.D[j]*scale)
        const [l,h]=b.shots[j]
        if(scale*(l-1)<y&&y<=scale*h)good++
      }
      hits+=good
      witnesses.push({共同最短等待刻:wait,最小出牌间隔:1,尾击刻:tail,录像:r.name,支付窗:r.sw.length,
        费用点:r.fee.size,三张牌组合:r.hand.size,价格点:r.price.size,
        全部支付刻:checks.map(y=>y.t/scale).join(' '),吻合命中窗:good,总命中窗:r.bursts.length*11})
    }
    assert.equal(hits,sub?best.n:best.n-best.count)
  }
  save('draw_witnesses',witnesses)
  console.log('Refill ceiling (whole ticks)',caps,'| common',cap,'| continuous <',bound)
}
