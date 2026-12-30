// A second solver for the half-tick grid. Compute tight difference constraints
// on raw windows alone. Then enumerate the surviving vectors and verify ALL
// their payment tuples by entire-clip fee replays, fixing other payments.
'use strict'
const assert=require('node:assert/strict')
const {ids,table,range,inside,replay}=require('./cards.cjs')
const {combos}=require('./solver.cjs')
const half=([l,h])=>[2*l-1,2*h]
function domains(bursts,scale){
  const base=1+bursts.length,n=base+11
  // x[0] = 0, x[i+1] = payment i, x[base+j] = -delay j.
  // W[a][b] bounds x[b] - x[a]. Integer grid translates (p,q] to
  // [scale*p + 1,scale*q]. All edge costs are integers.
  const W=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:Infinity))
  function put(a,b,[l,h]){
    W[a][b]=Math.min(W[a][b],scale*h)
    W[b][a]=Math.min(W[b][a],-scale*(l-1)-1)
  }
  for(let i=0;i<bursts.length;i++){
    put(0,i+1,bursts[i].payment)
    for(let j=0;j<11;j++)put(base+j,i+1,bursts[i].shots[j])
  }
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    W[i][j]=Math.min(W[i][j],W[i][k]+W[k][j])
  }
  if(W.some((r,i)=>r[i]<0))return null
  return W.slice(base).map((r,j)=>range([-W[0][base+j],r[0]]))
}

function project(r,D){
  const candidates=r.bursts.map(z=>range(half(z.payment)).filter(t=>
    z.shots.every((w,j)=>inside(t+D[j],half(w)))))
  let n=0
  const phases=[]
  for(const v of combos(candidates)){
    let i=0
    const t=r.timeline.map(({a})=>a.x===1?v[i++]:2*a.t)
    // Every one of the upper-bound tuples admits this legal payment extension.
    // Failure means this proof is insufficient and must be tightened.
    replay(r,t,2)
    n++
    phases.push(v.map((x,i)=>2*r.bursts[i].nom-x))
  }
  return {n,phases}
}

module.exports=function({save}){
  const old=ids.filter(x=>x!=='otogi'),training=old.flatMap(id=>table[id].bursts)
  const all=ids.flatMap(id=>table[id].bursts)
  const parameters=domains(training,2),full=domains(all,2)
  assert(!domains(all,1)&&!domains(training,1))
  assert.deepEqual(parameters[10],[251])
  assert.deepEqual(full[10],[251])
  const rows=[],keys=new Set()
  for(const D of combos(parameters)){
    if(!D.every((d,j)=>j===0||d>D[j-1]))continue
    let n=1
    for(const id of old){
      n*=project(table[id],D).n
      if(!n)break
    }
    if(!n)continue
    const test=project(table.otogi,D)
    if(test.n)keys.add(D.join())
    rows.push({五局半刻延迟:D.map(x=>x/2).join(' '),五局相容扣费组合:n,
      恋结御伽三发均符合的付款组合:test.n,六局相容扣费组合:n*test.n,
      恋结御伽每发较显示刻提前量:test.phases.map(set=>set.map(x=>x/2).join(' ')).join(' | ')})
  }
  for(const D of combos(full)){
    if(!D.every((d,j)=>j===0||d>D[j-1]))continue
    if(ids.every(id=>project(table[id],D).n))assert(keys.delete(D.join()))
  }
  assert(!keys.size)
  save('half_grid',rows)
  const passed=rows.filter(r=>r.六局相容扣费组合)
  assert.equal(rows.length,11)
  assert.equal(passed.length,9)
  assert.equal(passed.reduce((n,x)=>n+x.六局相容扣费组合,0),8302)
  console.log('Half-tick offset vectors, five clips',rows.length,'⇒ six',passed.length,
    '| six-clip payment/offset tuples',passed.reduce((n,x)=>n+x.六局相容扣费组合,0))
}
