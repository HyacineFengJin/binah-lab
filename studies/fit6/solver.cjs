'use strict'
const assert = require('node:assert/strict')
const {table,ids,range,inside}=require('./cards.cjs')
const all = ids.flatMap(id=>table[id].bursts)
const nominal=table.field.p.hitTicks
assert(ids.every(id=>String(table[id].p.hitTicks)===String(nominal)))
const zero={n:0,count:0,sum:0,max:0}
const compare=(a,b)=>a.count-b.count||a.sum-b.sum
const add=(a,b)=>({n:a.n+b.n,count:a.count+b.count,sum:a.sum+b.sum,max:Math.max(a.max,b.max)})
const gap=(x,[l,h])=>Math.max(l-x,0,x-h)
const clip=(s,d)=>Math.max(s[0],Math.min(d,s[1]))
function* combos(choices,k=0,selected=[]){
  if(k===choices.length){yield selected.slice();return}
  for(const x of choices[k]){
    selected.push(x)
    yield* combos(choices,k+1,selected)
    selected.pop()
  }
}
function options(id,source){
  const r=table[id]
  if(source==='original')return [r.options[0]]
  if(source==='visual')return r.options.filter(p=>p.mika.every((t,i)=>inside(t,r.bursts[i].visual)))
  assert(!source||source==='fee')
  return r.options
}
function dist(d,windows){
  let count=0,sum=0,max=0
  for(const w of windows){
    const a=gap(d,w)
    if(a>0){count++;sum+=a;max=Math.max(max,a)}
  }
  return {n:windows.length,count,sum,max}
}
function choice(windows,d){
  if(d!=null)return {...dist(d,windows),values:[d]}
  // For nonempty data, an independent maximizer of the number of covered
  // intervals lies in their union. Keep all ties to test strict ordering.
  assert(windows.length)
  let best={count:Infinity,sum:Infinity,values:[]}
  for(let t=Math.min(...windows.map(w=>w[0]));t<=Math.max(...windows.map(w=>w[1]));t++){
    const score=dist(t,windows)
    const c=compare(score,best)
    if(c<0)best={...score,values:[t]}
    if(c===0)best.values.push(t)
  }
  return best
}

function columns(bursts,T,parts=11,filter=()=>true,pad=0){
  const by=Array.from({length:parts},()=>[])
  for(let i=0;i<bursts.length;i++)for(let j=0;j<parts;j++){
    const b=bursts[i]
    if(!filter(b,j))continue
    const [l,h]=b.shots[j]
    by[j].push([l-T[i]-pad,h-T[i]+pad])
  }
  return by
}
function scoreVector(bursts,T,D){
  const misses=[]
  for(let i=0;i<bursts.length;i++){
    const b=bursts[i]
    for(let j=0;j<D.length;j++){
      const t=T[i]+D[j], w=b.shots[j]
      if(!inside(t,w))misses.push({key:b.name+'.'+(j+1),gap:t-clip(w,t)})
    }
  }
  return misses
}

// Enumerate *whole* legal payment tuples, then use column optima as a
// lower bound. Verify it can be attained by strictly increasing offsets.
// For strict cases and ordinary best fits report every tied common vector.
function solve(selected=ids,{source,parts=11,fixed=[],filter,pad=0,project=false,alternate}={}){
  const bursts=selected.flatMap(id=>table[id].bursts)
  const choices=selected.map(id=>alternate?.[id]??options(id,source))
  let best={count:Infinity,sum:Infinity},total=0,rows=[]
  for(const plan of combos(choices)){
    total++
    const T=plan.flatMap(x=>x.mika)
    const lists=columns(bursts,T,parts,filter,pad).map((w,j)=>choice(w,fixed[j]))
    const score=lists.reduce(add,zero)
    const c=compare(score,best)
    if(c>0)continue
    if(c<0){best=score;rows=[]}
    rows.push({T,options:lists.map(x=>x.values),paths:plan.reduce((a,b)=>a*b.n,1)})
  }
  const vectors=new Map()
  const domains=Array.from({length:parts},()=>new Set())
  let joint=0,tuples=0,paths=0,witness
  for(const row of rows){
    // Keep only values with a feasible prefix and suffix. A greedy extreme
    // prefix/suffix works because adjacent variables require strict order.
    const vals=row.options.map(x=>x.slice())
    for(let j=1;j<parts;j++)vals[j]=vals[j].filter(x=>x>vals[j-1][0])
    for(let j=parts-2;j>=0;j--)vals[j]=vals[j].filter(x=>x<vals[j+1].at(-1))
    if(vals.some(x=>!x.length))continue
    const d=vals.map(x=>x[0])
    assert(d.every((x,i)=>x>=0&&x<=360&&(!i||x>d[i-1])))
    for(let j=0;j<parts;j++)for(const x of vals[j])domains[j].add(x)
    tuples++
    paths+=row.paths
    if(!witness)witness={D:d,T:row.T}
    if(!project)for(const D of combos(vals)){
      if(!D.every((x,i)=>!i||x>D[i-1]))continue
      vectors.set(D.join(' '),D)
      joint++
    }
  }
  // A feasible witness attains the global lower bound (no hidden monotonicity penalty).
  assert(witness)
  const check=columns(bursts,witness.T,parts,filter,pad).map((w,j)=>dist(witness.D[j],w)).reduce(add,zero)
  assert.equal(compare(check,best),0)
  const domainsList=domains.map(s=>[...s].sort((a,b)=>a-b))
  const misses=scoreVector(bursts,witness.T,witness.D).filter(e=>{
    const [name,no]=e.key.split('.')
    return (!filter||filter(bursts.find(b=>b.name===name),Number(no)-1)) && Math.abs(e.gap)>pad
  })
  assert.equal(misses.length,best.count)
  return {n:best.n,count:best.count,sum:best.sum,total,tuples,paths,joint,dom:domainsList,
    vectors:[...vectors.values()],...witness,misses}
}
module.exports={all,nominal,solve,combos,options,scoreVector}
