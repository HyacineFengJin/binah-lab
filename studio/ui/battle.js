const sourceNames={aa:'普攻',ex:'EX',ns:'普通技能',ps:'被动',ss:'子技能',dot:'持续伤害',release:'蓄积结算',reflect:'反弹',trap:'场地'}
const timingNames={recording:'录像校准',frame:'技能帧',estimate:'动作估算',manual:'手动修正'}
const eventNames={cast:'扣费',damage:'伤害',buff:'增益',debuff:'减益',expire:'到期',reload:'换弹',interrupt:'中断',groggy:'虚弱',heal:'治疗',phase:'转场',kill:'击破',shield:'护盾',cc:'控制',boss:'首领',incoming:'受击',stun:'眩晕',accumulate:'蓄积',death:'退场',wipe:'全灭',miss:'未命中',summon:'召唤'}
const sourceTitle=x=>sourceNames[x]||x||'其他'
const timingTitle=x=>timingNames[x]||'触发效果'
const atDamage=(time=Infinity)=>battle.events.filter(e=>e.kind==='damage'&&e.t<=time+1e-7)
const sumHit=xs=>xs.reduce((s,v)=>s+(v.damage||0),0)
const deltaStr=n=>n>0?'+'+num(n):num(n)
let damageUntil='end'
function damageView(){
  const limit=plan.goal!=null&&plan.goal<plan.duration
  if(!limit)damageUntil='end'
  const at=damageUntil==='end'?plan.duration:plan.goal
  const damage=atDamage(at),total=sumHit(damage)
  const groups=plan.team.map((m,i)=>{
    const hits=damage.filter(e=>e.actor===i),value=sumHit(hits)
    return {i,m,hits,value}
  }).filter(x=>x.m).sort((a,b)=>b.value-a.value)
  const max=groups[0]?.value||1
  const rows=groups.map(({i,m,hits,value})=>{
    const spl=['ex','aa','rest'].map(k=>sumHit(hits.filter(e=>k==='rest'?!['aa','ex'].includes(e.source):e.source===k)))
    const desc='EX '+num(spl[0])+' · 普攻 '+num(spl[1])+' · 其他 '+num(spl[2])
    return `<button class="dmg-row" data-do="unit-hits" data-v="${i}" style="--tone:${colors[i]}" title="${h(desc)}">
      ${portrait(m)}<b>${h(shortName(display(m)))}</b>
      <span class="dmg-bar">${spl.map(n=>`<i style="width:${100*n/max}%"></i>`).join('')}</span>
      <strong>${num(value)}</strong><small>${pct(value/(total||1))}</small>${icon('next',14)}
    </button>`
  }).join('')
  const steps=new Map()
  for(const e of damage)if(e.i!=null){
    if(!steps.has(e.i))steps.set(e.i,[])
    steps.get(e.i).push(e)
  }
  const ex=[...steps.entries()].map(([i,hits])=>{
    const r=replay.rows[i]
    return `<button class="burst" data-do="step-hits" data-v="${i}" style="--tone:${colors[r.actor]}">
       <time>${clockAt(r.t)}</time><b>${h(ident(r.actor))}</b>
       <span>${hits.length} 段</span><strong>${num(sumHit(hits))}</strong>${icon('next',14)}
    </button>`
  }).join('')
  const after=limit?atDamage().filter(v=>v.t>plan.goal+1e-7):[]
  const gap=battle.kill==null?null:battle.kill-plan.goal
  return `<div class="battle-scroll">
    <div class="dmg-head flow"><b>有效伤害　${num(total)}</b>
     ${limit?segmented({end:'全场',goal:'至 '+clock(plan.goal,2)},damageUntil,'dmg-until','push'):flag(battle.mode==='expected'?'期望模式':'抽样 · '+battle.seed)}
     ${button('check-video','录像复核','history','quiet mini'+(limit?'':' push'))}
    </div>
    <div class="dmg-layout">
      <div class="unit-chart">
       <div class="damage-key"><b>伤害分布</b><span>EX</span><span>普攻</span><span>其他</span></div>
       ${rows||empty('队伍为空','选择学生后可查看伤害')}
      </div>
      <div class="burst-list"><div class="flow"><b>按施放看伤害</b><small class="push">点击查看每段</small></div>
       ${ex||empty('暂无直接伤害','施放伤害技能后可查看每段落点。')}</div>
    </div>
    ${limit?`<div class="after-dmg"><div><b>${h(clock(plan.goal,3))} 后</b>　${battle.goalHP?'剩 '+num(battle.goalHP)+' HP':'已击破'}
         ${gap>0?'，再过 '+fmt(gap,3)+' 秒击破':battle.kill==null?'，时限内未击破':''}</div>
        ${after.length?`<button data-do="show-tail">${h(unique(after.map(e=>e.source)).map(k=>sourceTitle(k)+' '+num(sumHit(after.filter(e=>e.source===k)))).join(' · '))} ${icon('next',14)}</button>`:''}</div>`:''}
    <div class="flow chart-notes"><span class="subtext">${damage.length} 次伤害结算 · 按实际扣血统计${battle.shieldDamage?' · 另有护盾吸收 '+num(battle.shieldDamage):''}</span>
      ${button('audit-direct','抽样复核','chart','quiet mini push')}</div>
  </div>`
}
on('dmg-until',v=>{damageUntil=v;simulation()})
on('audit-direct',()=>{openSolver();if($('[data-do="audit-plan"]',dialog)?.disabled===false)$('[data-do="audit-plan"]',dialog).click()})
function hitList(rows,title,step=null,unit=null){
  const actor=unit??replay.rows[step]?.actor
  const status=actor!=null?battle.students[actor]:null
  const sum=sumHit(rows),first=rows[0]?.t,last=rows.at(-1)?.t
  const sources=unique(rows.map(e=>e.source))
  const bySource=sources.map(k=>sourceTitle(k)+' '+num(sumHit(rows.filter(e=>e.source===k)))).join('  ·  ')
  const r=step==null?null:replay.rows[step]
  const state=status?(status.deadAt!=null?'于 '+clockAt(status.deadAt,3)+' 退场':'结算时生命 '+num(status.hp)+' / '+num(status.maxHP)):''
  const tbl=rows.map((e,j)=>`<tr data-do="hit-detail" data-v="${battle.events.indexOf(e)}">
    <td><button class="hit-link">${clockAt(e.t,3)}</button></td>
    <td>${h(actor==null?ident(e.actor):sourceTitle(e.source))} ${actor!=null?'· '+(e.part??j+1):'· '+h(sourceTitle(e.source))}</td>
    <td class="right"><b>${num(e.damage)}</b></td>
    <td class="right">${num(e.hp)}</td>
    <td>${e.blocked?flag('阻挡','bad'):e.landed===false?flag('未命中','dim'):e.critical?flag('暴击'):h(timingTitle(e.timing))}</td>
    <td class="right">${num(e.atk)}</td><td class="right">${num(e.def)}</td>
    <td class="right">${fmt(e.hpScale,4)}</td><td class="right">${num(e.min)} – ${num(e.max)}</td>
   </tr>`).join('')
  modal(title,`<div class="summary-grid">
   <div><small>有效伤害</small><b class="primary">${num(sum)}</b></div>
   <div><small>首段</small><b>${clockAt(first,3)}</b></div>
   <div><small>末段</small><b>${clockAt(last,3)}</b></div></div>
   <div class="flow"><b>${h(bySource)}</b><span class="push subtext">${h(state)}</span></div>
   ${r?`<p class="prose">第 ${r.i+1} 步 · ${clockAt(r.t,3)} 扣 ${fmt(r.cost)} 费。${first!=null?'首段延迟 '+fmt(first-r.t,3)+' 秒。':''}</p>`:''}
   ${tbl?`<div class="table-box hits"><table><thead><tr><th>${clockMode==='remain'?'倒计时':'经过'}</th><th>来源</th><th class="right">扣血</th><th class="right">首领余血</th><th>标记</th><th class="right">攻击</th><th class="right">防御</th><th class="right">血量倍率</th><th class="right">伤害范围</th></tr></thead><tbody>${tbl}</tbody></table></div>
    <p class="subtext">点击任意一段，展开倍率和增益。范围按该段当时面板计算，暴击与命中另看详情。</p>`:empty('没有记录到直接伤害')}
    ${actor!=null&&unit!=null?unitStates(actor):''}`,
    (r?button('edit-step','编辑这一步','edit','outline left',step):'')+
    (actor===1&&isYeming()?button('check-video','对照实战','history','outline'): '')+
    button('close','完成','','primary'),'xl',rows.length+' 段 · '+(battle.mode==='sample'?'固定种子 '+battle.seed:'期望模式'))
}
function unitStates(i){
  const states=battle.spans.filter(s=>s.target===i&&s.source!=='ps')
  return states.length?`<details class="fold"><summary>增益和状态 · ${states.length} 条 ${icon('down')}</summary>
    <div class="table-box"><table><tbody>${states.map(s=>`<tr><td>${clockAt(s.start,3)} – ${clockAt(s.end,3)}</td><td>${h(s.label)}</td><td>${fmt(s.end-s.start,3)} 秒</td></tr>`).join('')}</tbody></table></div></details>`:''
}
on('step-hits',v=>hitList(atDamage().filter(e=>e.i===+v),ident(replay.rows[+v].actor)+' · 逐段伤害',+v))
on('unit-hits',v=>hitList(atDamage(damageUntil==='goal'?plan.goal:Infinity).filter(e=>e.actor===+v),ident(+v)+' · 伤害构成',null,+v))
on('show-tail',()=>hitList(atDamage().filter(e=>e.t>plan.goal+1e-7),'截止时间后的补伤害'))
let eventFilter={type:'all',actor:'all',text:'',page:0}
const evTypes={all:'全部记录',ex:'EX 与出牌',damage:'伤害',normal:'普攻与换弹',buff:'增减益',enemy:'首领与转场',health:'受击与治疗',stop:'受控与退场'}
function eventView(){
  if(eventFilter.actor!=='all'&&!plan.team[eventFilter.actor])eventFilter.actor='all'
  return `<div class="battle-scroll log-view">
    <div class="event-tools">
      <select id="log-type" aria-label="事件类别">${opts(evTypes,eventFilter.type)}</select>
      <select id="log-actor" aria-label="队员筛选">${opt('all','全队',eventFilter.actor==='all')+identOptions(+eventFilter.actor)}</select>
      <input id="log-query" type="search" placeholder="搜索事件" aria-label="搜索事件" value="${h(eventFilter.text)}">
      ${ib('clock','cycle','切换经过时间和倒计时',null,'outline')}</div>
    <div id="event-log">${eventRows()}</div></div>`
}
function eventRows(){
  const {actor,type,text}=eventFilter,query=normalize(text),perPage=50
  const indices=[]
  for(const [i,e] of battle.events.entries()){
    if(actor!=='all'&&e.actor!==+actor&&e.target!==+actor)continue
    const k=e.kind
    if(type==='ex'&&e.source!=='ex'&&e.i==null)continue
    if(type==='damage'&&k!=='damage')continue
    if(type==='normal'&&e.source!=='aa'&&k!=='reload')continue
    if(type==='buff'&&!['buff','debuff','expire','shield'].includes(k))continue
    if(type==='enemy'&&e.actor!==-1&&!['phase','groggy','boss','cc','kill','wipe'].includes(k))continue
    if(type==='health'&&!['incoming','heal','death','shield','wipe'].includes(k))continue
    if(type==='stop'&&!['stun','interrupt','death','wipe'].includes(k))continue
    if(query&&!normalize([e.label,ident(e.actor),eventNames[k]||k,e.damage].join(' ')).includes(query))continue
    indices.push(i)
  }
  const pages=Math.max(1,Math.ceil(indices.length/perPage))
  const page=eventFilter.page=clamp(eventFilter.page,0,pages-1)
  const rows=indices.slice(page*perPage,(page+1)*perPage).map(i=>{
    const e=battle.events[i],v=e.damage!=null?num(e.damage):e.heal!=null?'+'+num(e.heal):e.end!=null?fmt(e.end-e.t,2)+' 秒':e.shield?num(e.shield):''
    return `<button class="event-row kind-${h(e.kind)}" data-do="event-detail" data-v="${i}">
      <time>${clockAt(e.t,3)}</time><span>${h(eventNames[e.kind]||'事件')}</span>
      <b>${h(e.label||ident(e.actor))}</b><em>${v}</em>${icon('next',14)}</button>`
  }).join('')
  return `<div class="flow log-caption"><span>${num(indices.length)} 条 · ${clockMode==='remain'?'倒计时':'经过时间'}</span>
    <span class="push"></span>${ib('event-page','prev','上一页',page-1,'ghost',disabled(page===0))}
    ${page+1} / ${pages}${ib('event-page','next','下一页',page+1,'ghost',disabled(page===pages-1))}</div>
    <div class="event-rows">${rows||empty('没有匹配记录','试试清空筛选，或更换学生。',button('event-clear','清空筛选','','outline mini'))}</div>`
}
function refreshLog(){
  eventFilter={type:$('#log-type').value,actor:$('#log-actor').value,text:$('#log-query').value,page:0}
  $('#event-log').innerHTML=eventRows()
}
listen('input',el=>{if(el.id==='log-query')refreshLog()})
listen('change',el=>{if(['log-type','log-actor'].includes(el.id))refreshLog()})
on('event-page',v=>{eventFilter.page=+v;$('#event-log').innerHTML=eventRows()})
on('event-clear',()=>{eventFilter={type:'all',actor:'all',text:'',page:0};simulation()})
function facts(list){
  return `<dl class="facts">${list.filter(r=>r[1]!=null).map(([k,v])=>`<div><dt>${h(k)}</dt><dd>${h(v)}</dd></div>`).join('')}</dl>`
}
on('event-detail',v=>{
  const e=battle.events[+v]
  if(e.kind==='damage')return hitDetail(e)
  const kind=eventNames[e.kind]||'战斗事件'
  const until=e.end??e.until
  const info=[['经过',clock(e.t,3)],['剩余',clock(plan.duration-e.t,3)]]
  if(e.i!=null)info.push(['步骤',e.i+1])
  if(e.source)info.push(['来源',sourceTitle(e.source)])
  if(until!=null)info.push(['结束或下次触发',clockAt(until,3)],['间隔',fmt(until-e.t,3)+' 秒'])
  if(e.timing)info.push(['时刻来源',timingTitle(e.timing)])
  if(e.damage!=null)info.push(['实际受伤',num(e.damage)],['护盾吸收',num(e.absorbed)])
  if(e.heal!=null)info.push(['有效治疗',num(e.heal)],['过量治疗',num(e.overheal)])
  if(e.shield!=null)info.push(['护盾',num(e.shield)])
  if(e.hp!=null)info.push([['incoming','heal','death'].includes(e.kind)?'学生生命':'首领余血',num(e.hp)])
  if(e.def!=null)info.push(['防御',num(e.def)])
  if(e.value!=null)info.push(['效果值',/Coefficient$/.test(e.stat)?pct(e.value/10000,2):num(e.value)])
  modal(kind,`<h3>${h(e.label||kind)}</h3>`+facts(info),
    (e.i!=null?button('edit-step','编辑步骤','edit','outline left',e.i):'')+button('goto-event','定位时间轴','timeline','primary',e.t),'sm')
})
on('goto-event',v=>{closeModal();actions.seek(v);$('#sim').scrollIntoView({block:'nearest'})})
on('hit-detail',v=>hitDetail(battle.events[+v]))
function hitDetail(e){
  const f=e.formula||{},timing=timingTitle(e.timing)
  const buffs=unique(battle.spans.filter(s=>(s.target===e.actor||s.target===-1)&&s.start<=e.t+1e-7&&s.end>e.t+1e-7&&s.source!=='ps')
     .map(s=>s.label+' · '+clockAt(s.start,3)+' – '+clockAt(s.end,3)))
  const summary=`<div class="summary-grid">
     <div><small>扣血</small><b class="primary">${num(e.damage)}</b></div>
     <div><small>段前血量</small><b>${num(e.hpBefore)}</b></div>
     <div><small>段后血量</small><b>${num(e.hp)}</b></div></div>`
  const special=unique([e.blocked?'本段被阻挡':'',e.landed===false?'未命中':'',e.absorbed?'护盾吸收 '+num(e.absorbed):'',e.overkill?'过量伤害 '+num(e.overkill):'',e.critical?'发生暴击':''].filter(Boolean))
  const values=[['经过',clock(e.t,3)],['倒计时',clock(plan.duration-e.t,3)],['时间依据',timing],
    ['起手至结算',e.start!=null?fmt(e.t-e.start,3)+' 秒':null],['攻击',num(e.atk)],['有效防御',num(e.def)],
    ['技能倍率',pct(e.scale,2)],['分段比例',pct(e.weight,2)],['血量倍率',fmt(e.hpScale,4)],
    ['命中率',pct(e.hit,2)],['暴击率',pct(e.crit,2)],['暴击倍率',fmt(f.cm,4)],
    ['克制倍率',fmt(f.type,4)],['地形倍率',fmt(f.terrain,4)],['等级倍率',fmt(f.level,4)],
    ['防御倍率',fmt(f.defense,4)],['增伤倍率',fmt(f.amp,4)],['受伤倍率',fmt(f.received,4)],
    ['安定下限',pct(f.low,2)],['本段范围',e.min!=null?num(e.min)+' – '+num(e.max):null],['结算前伤害',num(e.rawDamage)]]
  const info=facts(values.filter(v=>v[1]!=='—'))
  modal(e.label||sourceTitle(e.source),summary+(special.length?inlineHelp(special.join(' · ')):'')+info+
    (buffs.length?labelSection('当时覆盖的状态')+messages(buffs):'')+
    '<div class="subtext">状态按生效时段列出。同刻结算次序、被动、叠加规则和上限会影响实际倍率。</div>',
    (e.i!=null?button('step-hits','本次技能','list','outline left',e.i):e.actor>=0?button('unit-hits','学生明细','list','outline left',e.actor):'')+
       button('goto-event','定位时间轴','timeline','primary',e.t),'wide',battle.mode==='sample'?'抽样 · 种子 '+battle.seed:'期望模式')
}
