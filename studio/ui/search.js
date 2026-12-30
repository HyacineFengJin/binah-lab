const goalNames={time:'尽快击杀',stable:'稳定通关',damage:'限时伤害'}
const phaseName={baseline:'回放原轴',start:'试排起手',beam:'展开不同出牌路线',learn:'学习高分出牌顺序',tune:'调整增益和命中时刻',trim:'去掉多余操作',pilot:'抽样预筛',audit:'复核优选轴',compare:'对比两组搜索',verify:'用新的种子复算',done:'整理候选'}
let solverOptions={},solverResults=null,solverPlan=null,solverPick=0
function openSolver(again=false){
  if(!plan.deck.length)return modal('先选择学生',inlineHelp('请添加至少一名学生，或试试自动编队。'),button('import','导入练度','upload','outline')+button('auto-team','自动编队','group','primary'),'sm')
  const lock=plan.steps.findLastIndex(v=>v.lock)+1
  const prev=again?solverOptions:{}
  const keep=clamp(prev.keep??lock,lock,plan.steps.length)
  const invalid=allErrors(),goal=prev.goal||'time'
  const budget=prev.budget||1200
  const deadline=again?solverPlan.goal:plan.goal
  const t=prev.trials||64
  modal('自动找轴',`<div class="solve-team"><div class="flow"><strong>${h(plan.stage)} · ${h(plan.difficulty)}</strong>${flag(terrainTitle(plan))}<span class="subtext">时限 ${clock(plan.duration,0)}</span>${button('auto-team','换队','group','quiet mini push')}</div>${lineup(plan.team)}</div>
    ${labelSection('优化目标')}
    <div class="radio-card-row">${Object.entries(goalNames).map(([k,label],i)=>`<label>
      <input type="radio" name="goal" value="${k}" ${k===goal?'checked':''}><b>${label}</b>
      <small>${['优先缩短期望击杀用时','优先提高限时击杀比例','尽量打掉更多血量'][i]}</small></label>`).join('')}</div>
    <div class="form-grid three">
      ${optionalNum('finish','统计截止（经过秒）',deadline,0,plan.duration,'整场 · '+plan.duration+' 秒')}
      ${select('keep','保留开局',Array.from({length:plan.steps.length+1},(_,n)=>opt(n,n?'前 '+n+' 步'+(lock&&lock===n?' · 已锁定':''):'从头搜索',n===keep,n<lock)).join(''))}
      ${select('cards','起手与补牌',opts({fixed:'保持现有牌序',reserve:'固定起手，调整备牌',full:'同时调整起手和备牌'},prev.cards||'fixed'))}
    </div>
    <div class="form-grid">
      ${select('budget','搜索预算',opts({240:'快速 · 240 次模拟',1200:'标准 · 1,200 次模拟',6000:'深入 · 6,000 次模拟',24000:'长时 · 24,000 次模拟'},budget))}
      ${select('trials','额外复核每条轴',opts({32:'32 次抽样',64:'64 次抽样',256:'256 次抽样',512:'512 次抽样',2048:'2,048 次抽样'},t))}
    </div>
    <div class="form-grid">
      ${optionalNum('minGap','最短操作间隔（秒）',tickInput(again?solverPlan.gap:plan.gap),0,1800,'沿用原设置')}
      ${optionalNum('drawGap','同槽补牌（秒）',tickInput(again?solverPlan.refill:plan.refill),0,1800,'沿用原设置')}
    </div>
    <div class="subtext">新间隔对原轴与候选都生效，按 1/30 秒向上取整。可按手速放宽最短间隔。原轴的触发条件和锁定操作不变。</div>
    <details class="fold"><summary>搜索设置与方法 ${icon('down')}</summary>
      <div class="form-grid">${range('seed','随机种子',prev.seed??plan.seed??39,0,2147483647)}
      ${select('workers','后台线程',opts({1:'单线程 · 默认',2:'双线程 · 平分搜索预算'},prev.workers||1))}</div>
      <p class="prose">本机 AI 搜索会在模拟器里尝试不同顺序，学习高分轴的目标和攒费习惯，再对照命中段调整时刻。更高预算通常需要更长时间，无法保证全局最优。复核用新种子，固定名单逐条比较。可在计算中停止。</p>
      ${anchor(GIT+'/tree/main/studio/strategy','算法与基准','open','quiet mini')}
    </details>
    ${invalid.length?messages(invalid.slice(0,4),'warn'):''}
    ${inlineHelp('已锁定的步骤保留手填参数。请核对首领转场、敌方攻击与站位假设，推荐结果仅适用于当前模型。')}`,
    button('audit-plan','只复核当前轴','chart','outline left',null,disabled(invalid.length))+
    button('close','取消','','quiet')+button('start-solver','开始搜索','sparkle','primary'),'wide','本机计算 · 实验功能')
}
on('solve',()=>openSolver())
on('solve-again',()=>openSolver(true))
function solverWorker(){
  self.onmessage=e=>{
    const {kind,job,plan,options,results}=e.data
    try{
      const progress=state=>postMessage({kind:'progress',state})
      const result=kind==='search'?BASolver.run(job,progress):BASolver.finish(plan,options,results,progress)
      postMessage({kind:'result',result})
    }catch(err){postMessage({kind:'error',message:err.message||String(err)})}
  }
}
function makeWorker(ref){
  const worker=new Worker(ref,{name:'BA 本机找轴'})
  return {
    run(data,tick){
      return new Promise((resolve,reject)=>{
        worker.onmessage=e=>{
          const m=e.data
          if(m.kind==='progress')tick(m.state)
          else if(m.kind==='result')resolve(m.result)
          else reject(Error(m.message))
        }
        worker.onmessageerror=()=>reject(Error('后台计算数据无法读取，请重试。'))
        worker.onerror=e=>reject(Error(e.message||'浏览器未能启动后台线程，请在新版浏览器打开。'))
        worker.postMessage(data)
      })
    },
    stop(){worker.terminate()}
  }
}
on('start-solver audit-plan',async(v,b,e,key)=>{
  if(!validateFields())return
  const f=formData()
  const auditOnly=key==='audit-plan'
  const options=solverOptions={goal:f.goal,budget:+f.budget,keep:+f.keep,cards:f.cards,allowDeck:f.cards!=='fixed',
    allowOpening:f.cards==='full',workers:+f.workers,seed:f.seed??plan.seed??39,trials:+f.trials,auditOnly}
  solverPlan=clone(plan)
  for(const [name,key] of [['minGap','gap'],['drawGap','refill']]){
    if(f[name]!=null&&f[name]!==tickInput(plan[key]))solverPlan[key]=f[name]
  }
  solverPlan=S.clean(solverPlan)
  if(f.finish==null)delete solverPlan.goal
  else solverPlan.goal=f.finish
  const jobs=auditOnly?[]:BASolver.jobs(solverPlan,options)
  const pool=[],states=jobs.map(()=>({fraction:0,count:0}))
  const startTime=performance.now()
  const ref=URL.createObjectURL(new Blob([$('#core').textContent,'\n;('+solverWorker.toString()+')()'],{type:'text/javascript'}))
  modal(auditOnly?'复核当前轴':'正在找轴',`<div id="solve-progress">
      <div class="solver-indicator">${icon(auditOnly?'chart':'sparkle',27)}</div>
      <h3 id="solve-phase" aria-live="polite">准备模拟数据…</h3>
      <div class="meter"><i id="solve-meter"></i></div>
      <div class="flow"><span id="solve-count"></span><span class="push" id="solve-elapsed">0.0 秒</span></div>
      <div id="solve-score"></div></div>`,
      button('stop-solver','停止计算','','outline'),'sm',plan.stage+' · '+(auditOnly?'固定当前操作':goalNames[options.goal])+' · '+(jobs.length||1)+' 个后台线程')
  const view=$('#solve-progress')
  const timer=setInterval(()=>{if(view.isConnected)$('#solve-elapsed').textContent=((performance.now()-startTime)/1000).toFixed(1)+' 秒'},200)
  dialogEnd=()=>{for(const wk of pool)wk.stop();URL.revokeObjectURL(ref);clearInterval(timer)}
  function tick(state,index=-1){
    if(!view.isConnected)return
    const final=index===-1
    if(!final)states[index]=state
    const fraction=final?(auditOnly?state.fraction:state.phase==='compare'?.75+.07*state.fraction:.82+.18*state.fraction)
      :.75*states.reduce((s,x)=>s+x.fraction,0)/jobs.length
    const count=final?state.count:states.reduce((s,x)=>s+x.count,0)
    $('#solve-phase').textContent=phaseName[state.phase]||'试排新方案'
    $('#solve-meter').style.width=(100*clamp(fraction,0,1))+'%'
    $('#solve-count').textContent=num(count)+' / '+num(final?state.budget:options.budget)+(final?' 场复核':' 场搜索')
    const best=states.filter(x=>x.kill!=null).sort((a,b)=>a.kill-b.kill)[0]
    $('#solve-score').textContent=final?'逐条比较相同的随机种子':best?'搜索中最短期望用时 '+clock(best.kill,3):'已尝试的最高伤害 '+compact(Math.max(0,...states.map(x=>x.damage||0)))
  }
  try{
    for(let i=0;i<(jobs.length||1);i++)pool.push(makeWorker(ref))
    const results=await Promise.all(jobs.map((job,i)=>pool[i].run({kind:'search',job},state=>tick(state,i))))
    if(!view.isConnected)return
    const final=await pool[0].run({kind:'verify',plan:solverPlan,options,results},state=>tick(state))
    if(!view.isConnected)return
    const checked=final.candidates.map(c=>BASolver.verify(c))
    if(checked.some(c=>!c||c.changed))throw Error('候选回放结果不一致，已保留原轴。')
    final.elapsed=(performance.now()-startTime)/1000
    solverResults=final;solverPick=0
    showSolutions()
  }catch(err){
    if(view.isConnected)modal('计算未完成',inlineHelp(err.message,'bad'),button('close','关闭','','quiet')+button('solve-again','调整条件','gear','primary'),'sm')
  }
})
on('stop-solver',()=>{closeModal();notify('已停止计算，保留当前轴')})
const outcome=c=>c?.kill==null?'未击杀':clock(c.kill,3)
function comparison(c,base){
  if(!base||c.baseline)return c.baseline?'当前轴':'可执行'
  const crit=solverOptions.goal
  if(crit==='stable'){
    const delta=c.wins-base.wins
    if(delta)return (delta>0?'多':'少')+'过 '+Math.abs(delta)+' 次'
  }
  if(crit==='damage'&&c.goalDamage!==base.goalDamage)return (c.goalDamage>base.goalDamage?'+':'')+compact(c.goalDamage-base.goalDamage)+' 伤害'
  if(c.kill!=null&&base.kill==null)return '完成击杀'
  if(c.kill==null&&base.kill!=null)return '未完成击杀'
  if(c.kill!=null&&Math.abs(c.kill-base.kill)>1e-5)return (c.kill<base.kill?'快 ':'慢 ')+fmt(Math.abs(c.kill-base.kill),3)+' 秒'
  const delta=c.damage-base.damage
  return delta?(delta>0?'+':'')+compact(delta)+' 伤害':'期望相同'
}
function showSolutions(){
  const r=solverResults,base=r.candidates[r.baseIndex],only=solverOptions.auditOnly
  const cards=r.candidates.map((c,i)=>`<button data-do="result-pick" data-v="${i}" role="radio" aria-checked="${i===solverPick}">
    <span><b>${c.baseline?'原轴':i===0?'建议轴':'候选 '+(i+1)}</b>${i===0&&!only?flag('首选','blue'):''}</span>
    <strong>${outcome(c)}</strong><span>${num(c.goalDamage)}</span>
    <span title="${c.wins} / ${c.trials}">${pct(c.rate)}<small>${c.wins}/${c.trials}</small></span>
    <span>${comparison(c,base)}</span></button>`).join('')
  const title=only?'当前轴复核':'比较候选轴'
  modal(title,`<div class="result-grid" role="radiogroup" aria-label="候选方案">
      <div><span>方案</span><span>期望击杀</span><span>限时伤害</span><span>限时通关</span><span>较原轴</span></div>
      ${cards}</div>
    <div id="candidate-data"></div>
    <details class="fold"><summary>如何看抽样结果 ${icon('down')}</summary>
      <p class="prose">期望击杀按平均伤害累计。限时通关看每条轴用相同的 ${num(r.trials)} 个新种子抽样，在 ${fmt(r.deadline,3)} 秒内能否击杀。受控导致出牌失败也计入总样本。区间只表示模型内的抽样误差。成功样本的 P90 指其中约 90% 在该时间内完成。</p>
      <p class="prose">${only?'固定同一组操作。':'搜索 '+num(r.count)+' 场，更新出牌偏好 '+num(r.updates)+' 轮。'}额外抽样 ${num(r.extra)} 场，用时 ${fmt(r.elapsed,1)} 秒，随机种子 ${r.seed}。${!only&&r.goal==='stable'?'按预筛结果选择候选。若复核中原轴更稳则保留原轴。':''}</p>
      ${messages(r.warnings)}</details>`,
    button('solve-again','调整条件','gear','quiet left')+button('close','保留原轴','','outline')+
      (only?'':button('use-result','应用此轴','check','primary')),'wide',
    [plan.stage,only?'固定操作':goalNames[r.goal],'统计至 '+clock(r.deadline,3),'额外复核 '+r.trials+' 次 / 轴'].join(' · '))
  renderCandidate()
}
function renderCandidate(){
  const c=solverResults.candidates[solverPick],p=c.plan
  const schedule=L.run(p).replay
  const fast=schedule.rows.filter((r,i,arr)=>i&&r.valid&&arr[i-1].valid&&r.t-arr[i-1].t<.2-1e-8)
  const changed=plan.gap!==p.gap||plan.refill!==p.refill
  const note=c.invalidTrials?' · 操作受阻 '+c.invalidTrials+' 次':''
  const clockLabel=t=>clock(clockMode==='remain'?p.duration-t:t,2)
  const isChanged=p.deck.join()!==plan.deck.join()
  $('#candidate-data').innerHTML=`<div class="result-compare">${comparison(c,solverResults.candidates[solverResults.baseIndex])}</div><div class="summary-grid">
    <div><small>通关率 95% 区间</small><b>${pct(c.interval[0])} – ${pct(c.interval[1])}</b></div>
    <div><small>成功局中位 / P90</small><b>${c.median==null?'无成功样本':fmt(c.median)+' / '+fmt(c.p90)+' 秒'}</b></div>
    <div><small>限时平均伤害</small><b>${num(c.meanGoalDamage)}</b></div></div>
    <div class="flow"><b>${p.steps.length} 步</b><span class="subtext">${clockMode==='remain'?'倒计时':'已过时间'} · 消耗 ${fmt(schedule.spent)} 费${h(note)}</span>
    ${button('copy-candidate','复制攻略','copy','quiet mini push')}</div>
    <div class="solution-deck">${isChanged?flag('换牌','warn'):''}起手　${h(p.deck.slice(0,3).map(i=>ident(i,p)).join(' · '))}　${p.deck.length>3?'补牌　'+h(p.deck.slice(3).map(i=>ident(i,p)).join(' · ')):''}</div>
    <div class="solution-steps">${schedule.rows.map(r=>`<div style="--tone:${colors[r.actor]}">
      <small>${r.i+1}</small><time>${clockLabel(r.t)}</time><b>${h(ident(r.actor,p))}</b>
      ${r.target>=0&&r.target!=null?' → '+h(ident(r.target,p)):''}${r.form>0?' · 形态 '+r.form:''}
      <em>${fmt(r.cost)} 费</em></div>`).join('')||'<span class="subtext">不使用 EX</span>'}</div>
    ${changed?inlineHelp('当前比较按最短间隔 '+fmt(p.gap??.2,4)+' 秒、补牌 '+fmt(p.refill??.3,4)+' 秒重排。应用时同步这两项。'):''}
    ${fast.length?inlineHelp('第 '+fast.slice(0,8).map(r=>r.i+1).join('、')+(fast.length>8?' 等':'')+' 步距离前一步不足 0.2 秒。若难以操作，可放宽最短间隔后重搜。','warn'):''}
    ${c.interrupted?.length?inlineHelp('第 '+c.interrupted.map(i=>i+1).join('、')+' 步在施放后被打断，部分效果无法结算。','warn'):''}
    ${!c.baseline&&isChanged?inlineHelp('应用后会更换牌序，实战需核对抽牌。','warn'):''}
    ${!c.baseline&&plan.mode==='sample'?inlineHelp('应用后将切换到期望模式。'):''}`
  const apply=$('[data-do="use-result"]',dialog)
  if(apply)apply.disabled=c.baseline&&!changed&&p.goal===plan.goal
  for(const b of $$('[data-do="result-pick"]',dialog))b.setAttribute('aria-checked',String(+b.dataset.v===solverPick))
}
on('result-pick',v=>{solverPick=+v;renderCandidate()})
function chosenPlan(){
  const c=solverResults.candidates[solverPick],p=clone(c.plan)
  if(!c.baseline){
    p.title=(p.title||'新方案').replace(/ · 自动轴$/,'').slice(0,53)+' · 自动轴'
    p.notes=('本机自动轴 · '+goalNames[solverOptions.goal]+' · 搜索种子 '+solverOptions.seed+'。'+(p.notes?'\n原方案备注\n'+p.notes:'')).slice(0,1000)
  }
  return S.clean(p)
}
on('copy-candidate',()=>{
  const p=chosenPlan()
  return copyText(BAText.guide(p,L.run(p).replay,D))
})
on('use-result',()=>setPlan(chosenPlan(),{reset:true,toast:'已应用并重新回放，可撤销'}))
