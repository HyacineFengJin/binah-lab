const symbols={
  hod:'M18 112H162M35 107V67l12-31h24l11 21v50m6 0V43l13-26h23l12 29v61M54 47l11 5-13 8m52-11h17m-18-13h17m-9 26v30M43 80h32',
  hieronymus:'M67 106 79 84V64L60 44 90 8l30 36-19 20v20l12 22ZM83 31h14v13h13v9H97v20H83V53H70v-9h13ZM53 97H33L14 61l35 7zm74 0h20l19-36-35 7Z',
  shirokuro:'M71 45 54 26 34 25l-8 16 10 10-14 18 13 30 30 8 22-13 2-26-10-12 8-15-10-10ZM48 68l8 5m-2-7-5 9m19 0h4m50-30 14-22 18 6-4 16 11 17-4 24-14 13-32-2-12-15 1-21-6-18 12-13ZM121 70h3m13-3 9 6m-1-7-7 9',
  chesed:'M90 14a48 48 0 1 0 1 0ZM44 48l46 27 46-27M90 31v44l-7 34m8-34 26 25m-27-25L57 99M51 36l39-5 39 5M73 20l17 11 15-12',
  perorodzilla:'M31 71q-7-42 45-46l7-15 12 9 13-6-2 13q48 4 45 43l-10 24-25 12H63L40 93ZM64 54a6 6 0 1 0 1 0Zm43 0a6 6 0 1 0 1 0ZM65 77l25-8 25 8-22 14Z',
  kurokage:'M35 30 58 43 83 31l31 9 25-23 1 29 17 24-20 33-45 11-45-18-22-34 13-10ZM54 63l24 9-9-16m55 7-24 9 9-16M80 84l10 4 10-4m-76 0 26 2m76-1 32-1',
  goz:'M29 57h122L120 42l9-32-83 3 13 32zM51 62l-8 25 17 18 27 8 31-7 17-21-8-23M61 73l16 6m38-6-16 6M66 87q21 24 46 0Z',
  custom:'M90 13a47 47 0 1 0 1 0ZM90 28a32 32 0 1 0 1 0ZM90 47a13 13 0 1 0 1 0ZM90 4v30m0 52v30M32 60h32m52 0h32'
}
function emblem(key){
  const serpent=`<g stroke-linejoin="round" stroke="#82c8ff" stroke-width="1.45">
   <path d="M40 146C82 110 155 149 153 99Q151 71 130 67L116 48C199 42 219 152 146 161L101 179Z" fill="#193787"/>
   <path d="M43 145C83 112 156 150 154 98C153 80 144 72 126 65M71 143Q189 164 173 89L151 56M191 116 160 120 148 129m42-30-27 9-9-9m28-19-22 15-13-12m22-16-18 15-12-10m9 67-10-13-28 6 13 20m-39-9 6-12" fill="none"/>
   <path d="m52 70 36-29 65 3-19 36-34 24-20-4-19 3-16-9Z" fill="#162e6c" stroke-width="2"/>
   <path d="m50 70 29 4 29-17 46-13-35-10-41 2L61 53Z" fill="#365fb1"/>
   <path d="m77 40 28-13 41 3-47 10-27 19-16 8zm43 19 65-32-31 27-27 11-12 17-24 14 9-18z" fill="#4680cf"/>
   <path d="m42 81 23 1 20-8-13 15-26 3z" fill="#2957aa"/><path d="m47 92 26-3 25-12-18 19-22 5-10-2z" fill="#0d2456"/>
   <path d="m49 99 19-1 24-9-13 16-19 4zM119 85l18-13 19-19-6 19-32 26-14 1Z" fill="#3677c8"/>
   <path d="m68 70 33-20-14 22-30 7-11 4 3-9zM95 78l19-15-9 17-20 8Z" fill="#26448b"/>
   <path d="m65 73 28-12-9 10-20 5ZM50 85l7 1-9 3ZM99 81l8-9-3 8Z" stroke="#76faff" fill="#a9fcff"/>
   <path d="m124 45 55-19-26 22-48 8 29-10-30 1z" fill="#1c4190"/>
   <path d="M165 46l24-18m-83 3 35-9m-1 40 24-11M78 97l8-3m69 51 36-17" stroke-width="2.6" stroke="#49dbfe"/>
   <path d="M39 38h22M50 27v22M165 86h34M182 69v34" stroke-width="1" opacity=".7"/>
  </g>`
  return `<svg viewBox="0 0 210 154" class="emblem" aria-hidden="true">
    <g fill="none" stroke="#70c8ff" stroke-width="1" opacity=".55">
    <circle cx="116" cy="86" r="79"/><circle cx="116" cy="86" r="73" stroke-dasharray="2 6"/>
    <path d="M15 118 206 20M12 122 207 23m-44 120 35-79M115 0v154M0 86h209" opacity=".54"/>
    <ellipse cx="116" cy="86" rx="101" ry="46" transform="rotate(-28 116 86)"/></g>
    ${key==='binah'?serpent:`<path transform="translate(26 17)" fill="#102f70" stroke="#79ddff" stroke-width="3" stroke-linejoin="round" d="${symbols[key]||symbols.custom}"/>`}
  </svg>`
}
function stageCard(){
  const b=plan.boss||{},legacy=b.id?.endsWith('-legacy')
  const art=b.mechanic||'custom'
  $('#stage').innerHTML=`<button class="stage-pick" data-do="raids" title="选择关卡与难度">
    ${emblem(art)}
    <span class="stage-meta">${icon('target',15)} 关卡选择 ${icon('next',14)}</span>
    <span class="stage-title">${h(plan.stage||b.name)}</span>
    <span class="stage-tags">${flag(diffTitle(plan.difficulty),'difficulty')}<span>${icon(effectiveTerrain(plan),15)} ${terrainTitle(plan)}</span>${legacy?'<span>旧版</span>':''}</span>
    <span class="stage-life"><small>HP</small> ${num(b.hp)}</span>
    </button>
    <div class="stage-bottom"><div class="stage-facts">
      <span>${icon('shield',15)}${h(armor[b.armor]||'未知装甲')}</span>
      <span>${icon('clock',15)}${clock(plan.duration,0)}</span>
      ${button('stage-edit','关卡设置','gear','quiet mini')}
    </div><div class="result-strip">
      <div><small>${plan.mode==='sample'?'抽样':'期望'}${battle.kill!=null?'击杀用时':'结束余血'}</small>
      <b class="metric-value">${battle.kill!=null?clock(battle.kill):num(battle.hp)}</b></div>
      <div><small>${plan.goal!=null&&plan.goal<plan.duration?clock(plan.goal,1)+' 时余血':'累计伤害'}</small><b>${num(plan.goal!=null&&plan.goal<plan.duration?battle.goalHP:battle.damage)}</b></div>
      ${ib('accuracy','info','查看计算范围与估计项',null,'ghost')}
    </div></div>`
}
const monsters=new Map(D.raids.map(s=>[s.boss.mechanic,s.stage]))
const eventTypes={invulnerable:'首领无敌',defense:'防御变化',vulnerable:'伤害倍率',shield:'首领护盾',attack:'固定伤害',stun:'眩晕学生',cc:'控制首领',groggy:'增加虚弱',wave:'清理波次',relic:'治疗圣遗物',reflect:'反弹'}
let raidPreview=null,raidCustom=false
function applyStage(p,s,custom=false){
  const autoTitle=[p.stage+' · ',p.stage+' '].some(start=>p.title?.startsWith(start))
  if(autoTitle)p.title=s.stage+' · 新方案'
  if(!custom){delete p.goal;p.autoBoss=true}
  Object.assign(p,L.stage(s))
  if(p.goal>p.duration)delete p.goal
}
function stageList(){
  const list=raidCustom?customStages:[...monsters].map(([mech])=>D.raids.find(r=>r.boss.mechanic===mech))
  const query=normalize($('#raid-q')?.value||'')
  const filtered=list.map((s,i)=>({s,i})).filter(({s})=>[s.stage,s.boss.name,s.boss.mechanic,s.boss.id,...(s.aliases||[])].some(n=>normalize(n).includes(query)))
  return filtered.map(({s,i})=>{
    const active=raidCustom?raidPreview===s:s.boss.mechanic===raidPreview?.boss.mechanic
    return `<button data-do="choose-raid" data-v="${i}" aria-pressed="${active}">
      <span class="boss-avatar">${emblem(s.boss.mechanic)}</span>
      <span>${h(s.stage)}<small>${raidCustom?h(diffTitle(s.difficulty)+' · '+terrainTitle(s)):h(armor[s.boss.armor])}</small></span>${active?icon('check',16):''}</button>`
  }).join('')||empty(raidCustom?'没有匹配的自定关卡':'没有找到关卡','试试俗称或英文名')
}
function raidDetails(){
  const s=raidPreview
  if(!s)return empty('导入自己的关卡','也可以编辑当前关卡并另存到本机。',button('import','导入配置','upload','primary','stage'))
  const b=s.boss
  const variants=D.raids.filter(r=>r.stage===s.stage)
  const allowed=variants.filter(r=>r.version===s.version)
  const controls=raidCustom?'':`<div class="field-caption">难度</div>
   <div class="chips">${unique(allowed.map(r=>r.difficulty)).map(d=>button('choose-diff',diffTitle(d),'',s.difficulty===d?'soft selected':'outline',d)).join('')}</div>
   <div class="field-caption">${isTrainCore(s)?'预设地形（核心战固定市街）':'地形'}</div>
   <div class="flow">${unique(allowed.filter(r=>r.difficulty===s.difficulty).map(r=>r.terrain)).map(t=>button('choose-map',terrain[t],t,s.terrain===t?'mini soft selected':'mini outline',t)).join('')}</div>`
  return `<div class="preview-hero">${emblem(b.mechanic)}
      <span>${h(diffTitle(s.difficulty))} · ${terrainTitle(s)} · ${clock(s.duration,0)}</span><b>${h(s.stage)}</b><strong>HP　${num(b.hp)}</strong>
    </div>
    ${!raidCustom&&variants.some(r=>r.version==='legacy')?`<div class="flow revisions">${button('choose-ver','日服数据','','mini '+(s.version==='jp'?'soft selected':'outline'),'jp')}${button('choose-ver','历史版本','','mini '+(s.version==='legacy'?'soft selected':'outline'),'legacy')}</div>`:''}
    ${controls}<div class="summary-grid"><div><small>装甲</small><b>${h(armor[b.armor]||b.armor)}</b></div><div><small>等级</small><b>${num(b.level)}</b></div><div><small>防御</small><b>${num(b.def)}</b></div></div>
    <div class="subtext">${b.phases?.length||0} 次血量转场 · ${b.events?.length||0} 个自定义事件 · ${h(b.autoBoss===false?'手动规则':(monsters.get(b.mechanic)||'自定义')+'机制')}</div>
    ${b.note?inlineHelp(b.note):''}
    <p class="prose">${h(BABoss.describe(b.mechanic).summary)}</p>
    ${raidCustom?button('delete-stage','移除这份本地配置','delete','bad mini'):''}`
}
function refreshRaid(){
  $('#raid-list').innerHTML=stageList()
  $('#raid-info').innerHTML=raidDetails()
  for(const b of $$('[data-do="apply-stage"],[data-do="tune-raid"]'))b.disabled=!raidPreview
  for(const b of $$('[data-do="raid-source"]'))b.classList.toggle('active',b.dataset.v===(raidCustom?'custom':'presets'))
}
function openRaids(){
  raidPreview=D.raids.find(r=>r.boss.id===plan.boss?.id)||D.raids.find(s=>s.stage===plan.stage&&s.difficulty===plan.difficulty)||D.raids.find(s=>s.difficulty==='INSANE')
  raidCustom=false
  modal('选择关卡',`<div class="raid-layout"><div><div class="segmented stretch">
    <button data-do="raid-source" data-v="presets">预设 ${D.raids.length}</button>
    <button data-do="raid-source" data-v="custom">本机 ${customStages.length}</button>
   </div><div class="search-field">${icon('search')}<input id="raid-q" placeholder="首领名或别名" type="search" autocomplete="off"></div>
   <div id="raid-list"></div></div><div id="raid-info"></div></div>`,
   button('import','导入关卡','upload','quiet left','stage')+button('tune-raid','编辑参数','gear','outline')+button('apply-stage','应用关卡','check','primary'),'wide',
   '更换首领时保留编队和原操作，按新关卡重新结算')
  refreshRaid()
  const pick=$('#raid-list [aria-pressed="true"]')
  if(pick)pick.scrollIntoView({block:'nearest',inline:'nearest'})
}
on('raids',openRaids)
listen('input',el=>{if(el.id==='raid-q')$('#raid-list').innerHTML=stageList()})
on('raid-source',v=>{
  raidCustom=v==='custom'
  raidPreview=raidCustom?customStages[0]:D.raids.find(s=>s.boss.id===plan.boss?.id)||D.raids.find(s=>s.difficulty==='INSANE')
  $('#raid-q').value=''
  refreshRaid()
})
on('choose-raid choose-diff choose-map choose-ver',(v,el,e,key)=>{
  if(key==='choose-raid'&&raidCustom){raidPreview=customStages[+v];refreshRaid();return}
  const old=raidPreview,mech=key==='choose-raid'?[...monsters.keys()][+v]:old.boss.mechanic
  const version=key==='choose-ver'?v:key==='choose-raid'&&mech!==old.boss.mechanic?'jp':old.version
  const diff=key==='choose-diff'?v:old.difficulty
  const map=key==='choose-map'?v:old.terrain
  const list=D.raids.filter(r=>r.boss.mechanic===mech&&r.version===version)
  raidPreview=list.find(r=>r.difficulty===diff&&r.terrain===map)||list.find(r=>r.difficulty===diff)||list.find(r=>r.difficulty==='INSANE'&&r.terrain===map)||list.find(r=>r.difficulty==='INSANE')||list[0]
  refreshRaid()
})
on('apply-stage',()=>edit(p=>applyStage(p,raidPreview),{reset:true,toast:'已切换到 '+raidPreview.stage}))
on('tune-raid',()=>stageEditor(raidPreview))
on('delete-stage',()=>ask('移除本机关卡','已保存的方案保留关卡快照。','移除',()=>{
  const list=customStages.filter(s=>s!==raidPreview)
  if(write('stages',list)){customStages=list;openRaids();actions['raid-source']('custom')}
},true))
function mergeStages(stages){
  const old=customStages.slice()
  for(const s of stages){
    const item=L.stage(s)
    const i=old.findIndex(x=>JSON.stringify(x)===JSON.stringify(item))
    if(i<0)old.unshift(item)
  }
  if(!write('stages',old))return false
  customStages=old
  return true
}
let stageEdit=null
function stageFields(s){
  const b=s.boss
  const stat=(k,l,min=0,max=2e9)=>range(k,l,b[k],min,max)
  const info=`<div class="form-grid four">
     ${field('stage','关卡名',s.stage,'required maxlength="40"','text')}
     ${field('difficulty','难度',s.difficulty,'required maxlength="20"','text')}
     ${select('terrain','地形',opts(terrain,s.terrain))}
     ${optionalNum('duration','时限（秒）',s.duration,30,1800,'','required')}
     ${select('mechanic','首领机制',opts({custom:'自定义',...Object.fromEntries(monsters)},b.mechanic||'custom'))}
     ${select('armor','装甲',opts({...armor,Structure:'构造物'},b.armor||'HeavyArmor'))}
     ${select('bullet','攻击类型',opts(bullet,b.bullet||'Normal'))}
     ${stat('level','首领等级',1,120)}
     ${range('hp','生命值',b.hp,1,2e9,'required')+stat('def','防御力')+stat('attack','攻击力')+stat('evade','闪避值')}
    </div>`
  const advanced=`<details><summary>暴击抵抗、虚弱、掩体和前排减益</summary>
    <div class="form-grid four">
    ${stat('critRes','暴击抵抗')+stat('critDmgRes','暴伤抵抗（万分）',0,30000)+stat('damagedRatio','承伤（万分）')+stat('ccRes','控制抵抗')}
    ${stat('groggy','虚弱阈值')+optionalNum('groggyTime','虚弱持续（秒）',b.groggyTime,0,1800)}
    ${select('size','体型',opts({auto:'沿用默认',Small:'小型',Medium:'中型',Large:'大型',XLarge:'超大型'},b.size||'auto'))}
    ${select('cover','掩体',opts({auto:'沿用默认',yes:'有',no:'无'},b.cover==null?'auto':b.cover?'yes':'no'))}
    ${range('stab','前排稳定率修正',b.studentDebuffs?.StabilityRate_Coefficient,-10000,10000,'placeholder="万分数"')}
    ${range('acc','前排命中值修正',b.studentDebuffs?.AccuracyPoint_Coefficient,-10000,10000,'placeholder="万分数"')}
    </div></details>`
  return info+(isTrainCore(s)?inlineHelp('噩梦快车从后半段核心战开始，启用内置机制时按市街地计算。原关卡的地形保留在导出文件中。'):'')+advanced
}
const valueTitle={defense:'防御力',vulnerable:'倍率，如 1.2',attack:'固定扣血',shield:'吸收量',cc:'控制秒数',wave:'波数',relic:'治疗量',groggy:'虚弱点数'}
function phaseControls(item,i){
  const k='ph'+i+'-'
  return `<div class="cfg-row">
   <div class="form-grid four">${range(k+'hp','剩余 HP 触发',item.hp,1,2e9,'required')}
    ${optionalNum(k+'warn','延迟（秒）',item.warn,0,1800,'0')}
    ${optionalNum(k+'move','转场无敌（秒）',item.move,0,1800,'0')}
    ${range(k+'def','新防御力',item.def,0,2e9,'placeholder="不变"')}</div>
    ${ib('phase-delete','close','删除转场',i,'ghost')}
    <details><summary>其余阶段属性</summary><div class="form-grid four">
      ${['attack','evade','critRes','critDmgRes','damagedRatio','groggy','groggyTime'].map((name,j)=>optionalNum(k+name,['攻击力','闪避','暴击抵抗','暴伤抵抗','承伤（万分）','虚弱阈值','虚弱持续秒'][j],item[name],0,2e9,'不变')).join('')}
    </div></details></div>`
}
function eventRow(item,i){
  const k='ev'+i+'-',z=item.kind
  const meta=BABoss.describe($('#modal [name="mechanic"]')?.value).wave
  const timed=['invulnerable','defense','vulnerable','stun','shield'].includes(z)||z==='wave'&&meta?.timed
  const target=z==='attack'||z==='stun'
  const value=z==='wave'&&meta?meta.value:valueTitle[z]
  return `<div class="cfg-row" id="evt-${i}"><div class="form-grid four">
    ${optionalNum(k+'time','经过（秒）',item.time,0,1800,'','required')}
    ${select(k+'kind','事件',opts({...eventTypes,wave:meta?.label||eventTypes.wave},z),'data-event="'+i+'"')}
    ${timed?optionalNum(k+'duration','持续（秒）',item.duration||(z==='stun'?item.value:0),z==='shield'?0:.001,1800,'','required'):''}
    ${value?optionalNum(k+'value',value,item.value,0,2e9,'','required'):''}
    ${target?select(k+'target','目标',opt('','全体前排',item.target==null)+identOptions(item.target,plan,(m,i)=>i<4||z==='stun')):''}
    ${z==='cc'?optionalNum(k+'power','控制强度',item.power??100,0,2e9)+optionalNum(k+'resist','控制抵抗',item.resist,0,2e9,'关卡值'):''}
    ${field(k+'label','事件说明',item.label,'maxlength="100" placeholder="选填"','text')}
   </div>${ib('event-delete','close','删除事件',i,'ghost')}</div>`
}
function stageEditor(s){
  const cfg=L.stage(s||plan),b=cfg.boss
  b.phases??=[];b.events??=[]
  stageEdit={cfg,fromPlan:!s,enemy:clone(b.enemyActions||[])}
  modal('关卡设置',`<div class="flow">
    ${button('raids','选择关卡','target','soft mini')}
    ${button('import','导入关卡','upload','outline mini','stage')}
    ${button('stage-export','导出 JSON','download','quiet mini push')}
    </div>
    ${stageFields(cfg)}
    <div id="stage-info"></div>
    <div class="subhead"><h3>血量转场</h3>${button('phase-add','增加转场','plus','soft mini')}</div>
    <div id="phases"></div>
    <div class="subhead"><h3>定时事件</h3>${button('event-add','增加事件','plus','soft mini')}</div>
    <div class="subtext">按战斗经过秒设置，可模拟眩晕、易伤、固定扣血，或标记波次和绿灯。</div>
    <div id="stage-events"></div>
    <div id="enemy-setup"></div>
    <div class="meta-checks flow">${check('autoBoss','启用首领内置机制',!s?plan.autoBoss!==false:true)}${check('keepStage','将关卡快照存入本机',false)}</div>
    <label class="field"><span>关卡说明</span><textarea name="note" rows="2" maxlength="1000">${h(b.note)}</textarea></label>`,
    modalButtons('stage-apply','应用并重算'),'wide','编辑只影响这份方案，内置关卡保持原样')
  drawStageRows()
  showEnemyInputs()
}
function drawStageRows(){
  const b=stageEdit.cfg.boss
  $('#phases').innerHTML=b.phases.map(phaseControls).join('')||'<div class="subtext">未设置转场，按同一阶段计算。</div>'
  $('#stage-events').innerHTML=b.events.map(eventRow).join('')
}
function readStageLists(f=formData()){
  const b=stageEdit.cfg.boss
  for(const [key,list] of [['ph',b.phases],['ev',b.events]])list.forEach((item,i)=>{
    const prefix=key+i+'-'
    for(const [k,v] of Object.entries(f))if(k.startsWith(prefix)){
      const prop=k.slice(prefix.length)
      if(v==null||v==='')delete item[prop]
      else item[prop]=prop==='target'?Number(v):v
    }
  })
}
function readStageEditor(){
  if(!validateFields())return
  const f=formData()
  readStageLists(f)
  readEnemyInputs(f)
  const s=clone(stageEdit.cfg),b=s.boss
  if(b.mechanic!==f.mechanic)b.id='custom'
  if(s.stage!==f.stage)b.name=f.stage
  for(const k of ['stage','difficulty','terrain','duration'])s[k]=f[k]
  for(const k of ['level','hp','def','attack','evade','critRes','critDmgRes','damagedRatio','ccRes','groggy','groggyTime','mechanic','armor','bullet','size','cover','note']){
    if(f[k]==null||f[k]==='auto')delete b[k]
    else b[k]=k==='cover'?f[k]==='yes':f[k]
  }
  if(f.stab!=null||f.acc!=null)b.studentDebuffs={StabilityRate_Coefficient:f.stab??0,AccuracyPoint_Coefficient:f.acc??0}
  else if(!b.studentDebuffs||Object.keys(b.studentDebuffs).length)delete b.studentDebuffs
  b.phases.sort((x,y)=>y.hp-x.hp)
  b.events.sort((x,y)=>x.time-y.time)
  if(stageEdit.enemy.length)b.enemyActions=BAEnemy.cleanActions(s,stageEdit.enemy)
  else delete b.enemyActions
  const r=BAImport.stage(JSON.stringify(s),D)
  if(r.errors.length)throw Error(r.errors[0].message)
  return r.stages[0]
}
on('stage-edit',()=>stageEditor())
on('phase-delete event-delete phase-add event-add',(v,el,e,key)=>{
  readStageLists()
  const b=stageEdit.cfg.boss
  if(key==='phase-delete')b.phases.splice(+v,1)
  else if(key==='event-delete')b.events.splice(+v,1)
  else if(key==='phase-add'){
    if(b.phases.length>=10)throw Error('每关最多 10 次转场')
    const hp=Math.min(+formData().hp,...b.phases.map(p=>p.hp||Infinity))
    b.phases.push({hp:Math.max(1,Math.floor(hp*.5)),warn:0,move:0})
  }else{
    if(b.events.length>=80)throw Error('每关最多 80 个事件')
    b.events.push({time:Math.min(formData().duration,Math.ceil((b.events.at(-1)?.time||0)+10)),duration:3,kind:'invulnerable',label:''})
  }
  drawStageRows()
  if(key.endsWith('-add'))$(key==='phase-add'?'#phases .cfg-row:last-child':'#stage-events .cfg-row:last-child')?.scrollIntoView({block:'nearest'})
})
listen('change',el=>{
  if(el.dataset.event==null)return
  const i=+el.dataset.event
  readStageLists()
  const b=stageEdit.cfg.boss,k=el.value,old=b.events[i]
  b.events[i]={time:old.time??0,kind:k,label:old.label||'',duration:3,value:k==='vulnerable'?1.2:k==='wave'?1:k==='cc'?5:0}
  if(!['invulnerable','defense','vulnerable','shield','stun'].includes(k)&&!(k==='wave'&&BABoss.describe(formData().mechanic).wave?.timed))delete b.events[i].duration
  $('#evt-'+i).outerHTML=eventRow(b.events[i],i)
})
on('stage-apply',()=>{
  const s=readStageEditor()
  if(!s)return
  const f=formData()
  if(f.keepStage&&!mergeStages([s]))return
  edit(p=>{applyStage(p,s,stageEdit.fromPlan);p.autoBoss=f.autoBoss},{toast:'已按新关卡重新计算',reset:true})
})
on('stage-export',()=>{
  const s=readStageEditor()
  if(s)download(s.stage+'-'+s.difficulty+'.json',BAImport.stageJSON(s))
})
const enemyMoves={
  binah:{laser:'激光',fire:'火场',salvo:'首轮全体导弹',missile:'追踪导弹',storm:'沙暴',normal:'普攻标记'},
  hieronymus:{pulse:'沙漠之苦',basic:'普攻',lion:'狮子的救赎',invitation:'召请'},
  shirokuro:{bomb:'白 · 炸弹',ice:'白 · 冰弹',sticky:'白 · 黏着弹',ball:'白 · 滚球',slow:'黑 · 减速',ride:'黑 · 游乐设施'},
  hod:{circle:'圆形攻击',line:'直线攻击',overload:'过载',glory:'荣光'}
}
function enemyKinds(f){
  const out={...enemyMoves[f.mechanic]},rank=['NORMAL','HARD','VERYHARD','HARDCORE','EXTREME','INSANE','TORMENT','LUNATIC'].indexOf(f.difficulty?.toUpperCase())
  const old=stageEdit.cfg.boss.id?.endsWith('-legacy')
  if(old)delete out.salvo
  if(rank<6){delete out.fire;delete out.sticky}
  if(rank<5){delete out.slow;delete out.ice}
  return out
}
function parseOrder(raw){
  return String(raw??'').trim().split(/[,，、\s]+/).filter(Boolean).map(Number)
}
function readEnemyInputs(f=formData()){
  for(const [i,e] of stageEdit.enemy.entries()){
    const k='foe'+i+'-'
    if(!Object.hasOwn(f,k+'kind'))continue
    for(const attr of ['kind','time','start','phase','scale','stay','targets','ticks']){
      const value=f[k+attr]
      if(value===''||value==null)delete e[attr]
      else e[attr]=attr==='targets'?parseOrder(value).map(v=>v-1):attr==='ticks'?parseOrder(value):value
    }
  }
}
function enemyMove(e,i,f,options){
  const k='foe'+i+'-',type=e.kind
  const allowed=Object.hasOwn(options,type)
  const txt=type==='missile'?'前排由近到远':'受击前排序号'
  const high=['TORMENT','LUNATIC'].includes(f.difficulty?.toUpperCase())
  return `<div class="cfg-row" id="enemy-${i}"><div class="form-grid four">
    ${select(k+'kind','敌方动作',(allowed?'':opt(type,'请更换动作',true))+opts(options,type),'data-foe="'+i+'"')}
    ${optionalNum(k+'time','命中（秒）',e.time,0,1800,'','required')}
    ${field(k+'targets',txt,e.targets?.map(v=>v+1).join(' '),'placeholder="如 1 3" maxlength="15"','text')}
    ${optionalNum(k+'start','起手（秒）',e.start,0,1800,'可选')}
    ${range(k+'phase','限定阶段',e.phase,1,11,'placeholder="可选"')}
    ${type==='laser'&&high?optionalNum(k+'stay','火场停留（秒）',e.stay,0,120,'可选'):''}
    ${['bomb','ice','ride'].includes(type)?optionalNum(k+'scale','倍率',e.scale,0,30,'500% 填 5','required'):''}
    ${type==='glory'?`<div class="span-all">${field(k+'ticks','11 次光束命中经过秒',e.ticks?.join(' '),'placeholder="按时间先后，用空格分隔" required maxlength="240"','text')}</div>`:''}
  </div>${ib('enemy-delete','close','删除动作',i,'ghost')}</div>`
}
function showEnemyInputs(){
  const f=formData(),options=enemyKinds(f),a=stageEdit.enemy,available=Object.keys(options).length>0
  const summary=BABoss.describe(f.mechanic).summary
  $('#stage-info').innerHTML=inlineHelp(summary)
  $('#enemy-setup').innerHTML=available||a.length?labelSection('敌方动作 · 录像校准',button('enemy-add','增加动作','plus','soft mini',null,disabled(!available)))+
   `<p class="subtext">按实际命中时刻和前排槽位 1～4 填写。多个目标按顺序用空格分隔。同一时刻已指定固定伤害的目标不重复扣血。${f.mechanic==='hieronymus'?'录入沙漠之苦后，该招改为整场手填。':''}</p>`+
   a.map((e,i)=>enemyMove(e,i,f,options)).join('')+
   anchor(GIT+'/tree/main/studio/enemy','可填动作与目标说明','open','quiet mini'):''
}
on('enemy-add enemy-delete',(v,el,event,key)=>{
  const f=formData()
  readEnemyInputs(f)
  const a=stageEdit.enemy
  if(key==='enemy-add'){
    if(a.length>=80)throw Error('最多 80 条敌方动作')
    a.push({kind:Object.keys(enemyKinds(f))[0]})
  }else a.splice(+v,1)
  showEnemyInputs()
  if(key==='enemy-add')$('#enemy-'+(a.length-1)+' [name$="-time"]')?.focus()
})
listen('change',el=>{
  if(!$('#enemy-setup')||el.dataset.foe==null&&!['mechanic','difficulty'].includes(el.name))return
  const f=formData()
  readEnemyInputs(f)
  if(el.dataset.foe!=null){
    const e=stageEdit.enemy[+el.dataset.foe]
    for(const k of ['ticks','stay','scale'])delete e[k]
  }
  if(el.name==='mechanic'){readStageLists(f);drawStageRows()}
  showEnemyInputs()
})
