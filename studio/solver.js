// Recheck the shortlisted timelines using the exact editor path and paired,
// unseen sample seeds. The worker protocol also runs unchanged under Node.
;(function(root){
  'use strict'
  const R=root.BAStrategy,L=root.BALab,S=root.BAShare
  const key=p=>JSON.stringify([p.deck,p.steps])
  const seedAt=(seed,i)=>(seed+Math.imul(0x9e3779b1,i))&0x7fffffff
  const totals=['kill','damage','hp','goalDamage','goalHP']
  function jobs(plan,options={}){
    const n=options.workers===2?2:1, budget=options.budget||1200
    const seed=options.seed??plan.seed??0
    return Array.from({length:n},(_,i)=>({
      plan,
      options:{...options,seed:seedAt(seed,i*300000),budget:Math.floor((budget+i)/n)}
    }))
  }
  function run(job,progress){
    return R.search(job.plan,root.BAData,{...job.options,progress})
  }
  function verify(c){
    const p=S.clean({...c.plan,mode:'expected'})
    const {battle,replay}=L.run(p)
    if(!replay.valid||!battle.valid||battle.blockedCasts.length||battle.missingBoss)return null
    const changed=totals.some(k=>battle[k]!==c[k])
    const item={...c,plan:p,changed,interrupted:battle.interruptedCasts}
    for(const k of totals)item[k]=battle[k]
    return item
  }
  function sample(list,n,seed,offset,phase,progress){
    // The boss, panel and timeline settings stay identical within each list.
    if(!list.length)return []
    const d=root.BAData, deadline=list[0].plan.goal??list[0].plan.duration
    const compile=root.BACombat.compile(list[0].plan,d)
    const replays=list.map(c=>root.BAEngine.run(c.plan,d))
    const samples=list.map(()=>[])
    for(let i=0;i<n;i++){
      const options={mode:'sample',detail:false,seed:seedAt(seed,offset+i)}
      for(const [j,c] of list.entries()){
        const z=L.recast?L.recast(c.plan,replays[j],d,options,compile).battle:
          compile(replays[j],options,c.plan)
        const invalid=!z.valid||!!z.blockedCasts?.length
        samples[j].push({
          invalid,kill:z.kill,win:!invalid&&z.kill!=null&&z.kill<=deadline+1e-8,
          damage:invalid?0:z.goalDamage
        })
      }
      if(i%Math.ceil(n/80)===0||i+1===n)
        progress?.({phase,count:(i+1)*list.length,budget:n*list.length,fraction:(i+1)/n})
    }
    return samples.map(R.report)
  }
  function finish(plan,options={},results=[],progress){
    const seed=options.seed??plan.seed??0,goal=options.goal||'time'
    const warnings=new Set(),bad=[]
    const candidates=new Map()
    function add(c,base=false){
      const k=key(c.plan)
      if(candidates.has(k))return candidates.get(k)
      const test=verify(c)
      if(!test){bad.push(k);return null}
      if(!base&&test.changed&&!options.auditOnly)warnings.add('部分候选快速估算与完整回放有差异，表中使用完整回放。')
      test.baseline=base
      test.mark=candidates.size
      candidates.set(k,test)
      return test
    }
    const base=add({plan,active:plan.steps.length,continuation:0},true)
    if(base)base.changed=false
    else warnings.add('原轴有费用、手牌或受控冲突，已排除。')
    const winners=[]
    for(const r of results){
      for(const w of r.warnings)if(!w.startsWith('复核样本较少'))warnings.add(w)
      for(const [i,c] of r.candidates.entries()){
        const v=add(c)
        if(v&&i===0&&!winners.includes(v))winners.push(v)
      }
    }
    if(bad.length>(base?0:1))warnings.add('复算时无法执行的候选已剔除。')
    if(!candidates.size)throw Error('当前设置下没有可回放的候选。请检查关卡、目标和起手牌。')
    const list=[...candidates.values()]
    const compare=R.expectedOrder(goal)
    const rank=goal==='stable'?(a,b)=>R.riskOrder(a.screen,b.screen)||compare(a,b):compare
    let extra=0
    if(goal==='stable'&&results.length>1){
      const scores=sample(list,48,seed,700000,'compare',progress)
      list.forEach((v,i)=>v.screen=scores[i])
      list.sort(rank);extra=list.length*48
    }else if(goal!=='stable')list.sort(compare)
    else list.sort((a,b)=>Number(winners.includes(b))-Number(winners.includes(a))||
      Number(a===base)-Number(b===base))
    const selected=list.slice(0,4)
    if(base&&!selected.includes(base))selected.push(base)
    const trials=Math.min(4096,Math.max(1,options.trials||64))
    const samples=sample(selected,trials,seed,900000,'verify',progress)
    selected.forEach((v,i)=>Object.assign(v,samples[i]))
    if(goal==='stable'&&base&&base!==selected[0]&&R.riskOrder(base,selected[0])<0){
      selected.splice(selected.indexOf(base),1);selected.unshift(base)
      warnings.add('原轴在额外复核中表现更好，建议保留原轴。')
    }
    if(results.length&&base&&selected[0]===base)warnings.add('按当前目标，没有找到更好的建议。可以增加预算或放宽起手条件。')
    return {
      candidates:selected,warnings:[...warnings],goal,seed,baseIndex:selected.indexOf(base),
      count:results.reduce((s,r)=>s+r.count,0),extra:extra+trials*selected.length,
      updates:results.reduce((s,r)=>s+r.stats.updates,0),
      trials,workers:results.length,deadline:plan.goal??plan.duration
    }
  }
  const api={jobs,run,finish,sample,verify,seedAt}
  root.BASolver=api
  if(typeof module==='object'&&module.exports)module.exports=api
})(globalThis)
