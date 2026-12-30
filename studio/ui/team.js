function squad(){
  const count=plan.team.filter(Boolean).length
  const group=(indices,label)=>`<div class="unit-group">
    <span class="group-label">${label}</span>
    <div class="group-row">${indices.map(i=>{
      const m=plan.team[i]
      return `<button class="unit ${m?'':'vacant'}" data-do="member" data-v="${i}" title="${h(noteSlot(i)+' · '+(m?display(m)+' · 编辑练度或换人':'选择学生'))}" style="--tone:${colors[i]}" aria-label="${h(noteSlot(i)+' '+(m?display(m):'选择学生'))}">
        <div class="unit-picture">${m?`<span class="price">${E.base(m,D)}</span>`:''}${portrait(m)}${m?.borrowed?'<span class="borrow">助</span>':''}</div>
        <div class="unit-name">${m?h(shortName(display(m))):'添加学生'}</div>
        <div class="unit-level">${m?gradeLabel(m):noteSlot(i)}</div>
      </button>`
    }).join('')}</div></div>`
  $('#squad').innerHTML=`<div class="panel-head">
    <div class="heading"><h2>出战编队</h2><span class="muted">${count} / 6</span></div>
    <div class="tools compact">${button('import','导入练度','upload','quiet mini','roster')}${button('auto-team','自动编队','group','soft mini')}</div>
  </div>
  <div class="units">${group([0,1,2,3],'STRIKER')}${group([4,5],'SPECIAL')}</div>
  <div class="deck-line">
    <button class="deck-open" data-do="deck" aria-label="调整起手和补牌顺序">
      <span class="deck-title">起手</span>
      ${plan.deck.map((a,i)=>(i===3?icon('arrow',14)+'<span class="deck-title">补牌</span>':'')+`<span class="deck-card" style="--tone:${colors[a]}">${h(shortName(ident(a)))}</span>`).join('')}
      ${plan.deck.length?icon('edit',14):'<span>选择学生后可调整</span>'}
    </button>
    <button class="rate" data-do="settings" title="回费、时限及模拟设置">${icon('bolt',14)}${fmt(replay.rate,4)}<small>/s</small>${icon('gear',16)}</button>
  </div>`
}
function replaceTeam(p,newTeam,keep=true){
  const prior=p.team
  p.team=clone(newTeam)
  p.deck=E.deckOf(p)
  if(!keep){p.steps=[];return}
  p.steps=p.steps.filter(s=>p.team[s.actor]).map(s=>{
    if(prior[s.actor]?.id!==p.team[s.actor]?.id){
      for(const k of ['form','cost','duration','delay','target','target2','source'])delete s[k]
      s.target=E.targetFor(p,s.actor,D)
    }
    for(const k of ['target','target2','source'])if(s[k]!=null&&!p.team[s[k]])delete s[k]
    if(s.source!=null&&prior[s.source]?.id!==p.team[s.source]?.id)delete s.source
    return s
  })
}
function reorderTeam(p,i,j){
  const slot=x=>x===i?j:x===j?i:x
  ;[p.team[i],p.team[j]]=[p.team[j],p.team[i]]
  p.deck=p.deck.map(slot)
  for(const s of p.steps)for(const k of ['actor','target','target2','source'])if(s[k]!=null)s[k]=slot(s[k])
  for(const e of p.boss?.events||[])if(e.target!=null)e.target=slot(e.target)
  for(const e of p.boss?.enemyActions||[])if(e.targets)e.targets=e.targets.map(slot)
}
let editingMember=null
const gearTypes={Hat:'帽子',Gloves:'手套',Shoes:'鞋子',Bag:'背包',Badge:'徽章',Hairpin:'发夹',Charm:'护符',Watch:'手表',Necklace:'项链'}
const allStats={attack:'攻击',hp:'生命',def:'防御',heal:'治疗'}
function memberKey(m){return m.id+'/'+(m.borrowed?'b':'m')}
function mergeMembers(items,stored=members){
  const map=new Map(stored.map(m=>[memberKey(m),m]))
  for(const m of items)if(m)map.set(memberKey(m),clone(m))
  return [...map.values()]
}
function saveRoster(list){
  if(!write('roster',list))return false
  members=list
  header()
  return true
}
const range=(k,label,val,min,max,extra='')=>field(k,label,val,`min="${min}" max="${max}" step="1" ${extra}`)
const optionalNum=(k,label,val,min,max,placeholder='',extra='')=>field(k,label,val,`min="${min}" max="${max}" step="any" placeholder="${h(placeholder)}" ${extra}`)
function readMember(){
  const {value}=editingMember,f=formData()
  const m={id:value.id}
  if(value.role!=null)m.role=value.role
  for(const k of ['level','stars','weapon','weaponStars','bond','ex','ns','ps','ss','item','attack','hp','def','heal','cost','regen','slot','name'])
    if(f[k]!=null&&f[k]!==''&&f[k]!=='auto')m[k]=k==='slot'||k==='name'?f[k]:+f[k]
  if(f.borrowed)m.borrowed=true
  if(f.cover&&f.cover!=='auto')m.cover=f.cover==='yes'
  if(value.name&&!m.name&&value.id>0)m.name=value.name
  if(m.stars<5){m.weapon=0;delete m.weaponStars}
  if(m.weapon===0)delete m.weaponStars
  m.gear=[0,1,2].map(i=>f['g'+i]??0)
  m.potential=[0,1,2].map(i=>f['p'+i]??0)
  if(!m.potential.some(Boolean))delete m.potential
  for(const [k,v] of Object.entries(f))if(k.startsWith('bond-')&&v!=null)(m.altBonds??={})[+k.slice(5)]=v
  if(!m.altBonds&&!D.stats[m.id]?.alts?.length&&value.altBond)m.altBond=value.altBond
  return m
}
function statGrid(input){
  const st=BAStats.explain(input,D), row=st.breakdown?.attack
  return `<div class="panel-stats">${Object.entries(allStats).map(([k,l])=>`<div><small>${l}</small><b>${num(st[k])}</b></div>`).join('')}</div>
    ${row?`<div class="stat-line">${row.override!=null?'手填攻击面板 · 按装备反推基础值 '+num(row.before):'升星 '+num(row.star)+' + 专武 '+num(row.weapon)+' + 羁绊 '+num(row.bond+row.alts)+' + 其他 '+num(row.fixed+row.talent)+'，装备加成 '+pct(row.rate/10000)}</div>`:''}
    ${messages(st.warnings,'warn')}`
}
function memberEditor(m,i,rosterIndex=null){
  const inRoster=rosterIndex!=null
  const id=m.id,st=student(id),meta=D.stats[id],ps=BAStats.calc(m,D)
  const v={...E.defaultMember(id),...clone(m)}
  editingMember={i,value:v,rosterIndex}
  const alt=(meta?.alts||[]).map((key,n)=>range('bond-'+key,(student(key)?.cn||key)+' 羁绊',v.altBonds?.[key]??(!n?v.altBond:null),0,100,'placeholder="0"')).join('')
  const gear=[0,1,2].map(j=>range('g'+j,'T · '+(gearTypes[meta?.gear?.[j]]||'装备 '+(j+1)),v.gear[j],0,12,'required')).join('')
  const identity=`<div class="identity">
    ${portrait(m,'portrait-large')}<div>
    <h3>${h(display(m))} ${st?flag(bullet[st.attack]||st.attack):flag('手填')}</h3>
    <div class="subtext">${h([roleOf(m),armor[st?.armor],ps.weaponType,terrainTitle(plan)+' ×'+fmt(ps.terrain?.[effectiveTerrain(plan)])].filter(Boolean).join(' · '))}</div>
    </div>${!inRoster?button('pick','换人','move','outline mini push',i):''}</div>`
  const manual=id<0?`<div class="form-grid">${field('name','显示名',v.name,'required maxlength="40"','text')+select('slot','站位',opts({striker:'前排',special:'后援'},v.slot),inRoster?'':'disabled')}</div>`:''
  const info=D.rules[id]?.note
  const actualStar=v.weaponStars??ps.weaponStars
  const form=`<div class="form-grid four">
     ${range('level','等级',v.level,1,100,'required')}
     ${range('stars','星级',v.stars,meta?.stars??1,5,'required')}
     ${range('weapon','专武等级',v.weapon,0,60,'required')}
     ${select('weaponStars','专武星级',opts({auto:'按等级推算',1:'专一',2:'专二',3:'专三',4:'专四'},v.weaponStars??'auto'))}
     ${range('bond','羁绊等级',v.bond,1,100,'required')}
     ${gear}
     ${range('ex','EX 技能',v.ex,1,5,'required')+range('ns','普通技能',v.ns,1,10,'required')+range('ps','被动技能',v.ps,1,10,'required')+range('ss','辅助技能',v.ss,1,10,'required')}
    </div>
    <div class="flow meta-checks">${check('borrowed','借入助战',v.borrowed)}
      ${meta?.item||v.item?select('item','爱用品',opts({0:'未装备',1:'T1',2:'T2'},v.item)):''}
      ${!inRoster?check('save_member','同步到练度库',false):''}
      ${!inRoster&&i>=0?select('position','编队槽位',plan.team.map((_,j)=>(i<4)===(j<4)?opt(j,noteSlot(j),j===i):'').join('')):''}
    </div>`
  const extra=`<details ${Object.keys(allStats).some(k=>v[k]!=null)||v.cost!=null?'open':''}>
    <summary>手填面板、费用和掩体</summary>
    <div class="subtext">可直接填游戏内面板值。留空时按练度计算，表中使用各阶满级装备。</div>
    <div class="form-grid four">
      ${Object.entries(allStats).map(([k,l])=>range(k,l,v[k],k==='heal'||k==='def'?0:1,2e9,'placeholder="'+(ps[k]??'')+'"')).join('')}
      ${optionalNum('cost','基础费用',v.cost,0,10,st?.cost?.[v.ex-1])}
      ${range('regen','回费力',v.regen,0,100000,'placeholder="'+(st?.regen||700)+'"')}
      ${select('cover','掩体',opts({auto:'按角色',yes:'有',no:'无'},v.cover==null?'auto':v.cover?'yes':'no'))}
    </div></details><details><summary>能力解放和换装羁绊</summary>
    <div class="form-grid three">${['生命','攻击','治疗'].map((k,j)=>range('p'+j,k+'解放',v.potential?.[j]??0,0,25)).join('')}${alt}</div>
    <div class="subtext">借入助战不计其他换装羁绊。能力解放按 90 级五星生效。</div>
    </details>`
  modal(inRoster?'编辑练度':noteSlot(i)+' · 练度设置',`<div id="member-edit">${identity}${manual}<div id="stat-live">${statGrid(v)}</div>${form}${extra}
    ${info?inlineHelp(info):''}
    ${st?anchor('https://schaledb.com/student/'+id,'技能资料','open','quiet mini'):''}</div>`,
    (inRoster?rosterIndex>=0:plan.team[i]!=null)?button('remove-member',inRoster?'移除记录':'移出编队','delete','bad left')+modalButtons('member-apply',inRoster?'保存练度':'应用练度'):modalButtons('member-apply',inRoster?'保存练度':'加入编队'),'',inRoster?'仅保存在此浏览器':null)
}
function validateFields(box=dialog){
  for(const el of $$('input,textarea,select',box)){
    if(!el.checkValidity()){
      let parent=el.closest('details')
      if(parent)parent.open=true
      el.reportValidity()
      return false
    }
  }
  return true
}
function allowedTeam(team){
  const ids=new Set(),forms=new Set()
  let borrowed=0
  for(let i=0;i<team.length;i++){
    const m=team[i]
    if(!m)continue
    const st=student(m.id)
    if(st?.slot&&(i<4)!==(st.slot==='striker'))throw Error(display(m)+' 的站位不匹配')
    if(ids.has(m.id)||st?.exclusive&&forms.has(st.exclusive))throw Error('同一学生或互斥形态不能重复出战')
    ids.add(m.id)
    if(st?.exclusive)forms.add(st.exclusive)
    if(m.borrowed&&++borrowed>1)throw Error('请只保留一名借入助战')
  }
}
listen('input',el=>{
  if(!el.closest('#member-edit'))return
  const m=readMember()
  $('#stat-live').innerHTML=statGrid(m)
})
on('member',v=>{
  const i=+v
  if(!plan.team[i])openPicker(i)
  else memberEditor(plan.team[i],i)
})
on('member-apply',()=>{
  if(!validateFields())return
  const {i,rosterIndex}=editingMember
  const m=readMember()
  if(m.id<0&&!m.name?.trim())throw Error('请填学生名称')
  if(m.weaponStars&&m.weapon>20+m.weaponStars*10)throw Error('专武等级高于当前星级上限')
  if(rosterIndex!=null){
    const list=members.slice()
    if(rosterIndex>=0)list.splice(rosterIndex,1)
    if(saveRoster(mergeMembers([m],list)))roster()
    return
  }
  const values=formData(),p=clone(plan),team=p.team.slice()
  team[i]=m
  allowedTeam(team)
  replaceTeam(p,team)
  if(+values.position!==i&&values.position!=null)reorderTeam(p,i,+values.position)
  if(values.save_member&&!saveRoster(mergeMembers([m])))return
  setPlan(p,{toast:'已更新 '+display(m)})
})
on('remove-member',()=>{
  const {i,rosterIndex}=editingMember
  if(rosterIndex!=null){
    ask('从练度库移除','将移除 '+display(members[rosterIndex])+' 的记录。已保存方案不受影响。','移除',()=>{
      if(saveRoster(members.filter((_,j)=>j!==rosterIndex)))roster()
    },true)
    return
  }
  const count=plan.steps.filter(s=>s.actor===i).length
  const clear=()=>edit(p=>{const team=p.team.slice();team[i]=null;replaceTeam(p,team)},{toast:'已移出编队，可撤销'})
  if(count)ask('移出编队','会一并去掉 '+ident(i)+' 的 '+count+' 步操作。','移出',clear,true)
  else clear()
})
let picking=-1,pickPage=0
const normalize=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s._·～~()（）\-]/gu,'')
const catalogSearch=D.students.map(s=>({s,keys:[s.cn,s.en,s.jp,s.id,...s.aliases].filter(Boolean).map(normalize)}))
function openPicker(i=-1){
  picking=i;pickPage=0
  const current=i<0?null:plan.team[i]
  const filters=`<div class="finder">
    <div class="search-field">${icon('search')}<input type="search" name="q" placeholder="姓名、别名或学生 ID" autocomplete="off" autofocus></div>
    <select name="category" aria-label="角色来源">${opt('all','全部学生',!members.length||i<0)}${opt('own','练度库',members.length&&i>=0)}</select>
    <select name="region" aria-label="按区服筛选">${opts({all:'全部区服',0:'日服',1:'国际服',2:'国服'},'all')}</select>
    <select name="bullet" aria-label="攻击类型">${opt('all','全部属性')+opts(bullet)}</select>
  </div><div class="flow picker-sub"><select name="role" aria-label="定位">${opt('all','全部定位')+opts(roles)}</select>
  <span id="pick-count" class="subtext"></span><span class="subtext push">${current?'当前为 '+h(display(current)):''}</span></div>`
  modal(i<0?'加入练度库':'选择学生 · '+noteSlot(i),filters+'<div class="student-grid" id="pick-list"></div><div id="pick-next"></div>',
    button('manual-member','自定义学生','plus','quiet left')+button('import','导入练度','upload','outline','roster'),
    'wide',i<0?'选择学生后设置练度':'换人会保留原槽位的出牌顺序')
  refreshPicker()
}
function refreshPicker(more=false){
  if(!$('#pick-list'))return
  const {q,category,region,bullet:filter,role}=formData()
  const key=normalize(q)
  if(!more)pickPage=0
  const position=picking<0?'':picking<4?'striker':'special'
  let source=catalogSearch.map(({s,keys})=>({s,keys,owned:members.find(m=>m.id===s.id)}))
  if(category==='own')source=members.map((m,index)=>({
    s:student(m.id)||{id:m.id,cn:display(m),slot:m.slot},
    keys:[...(catalogSearch.find(x=>x.s.id===m.id)?.keys||[]),normalize(display(m))],owned:m,index}))
  const pool=source.filter(({s,keys})=>(!position||s.slot===position)&&(role==='all'||s.role===role)&&(filter==='all'||s.attack===filter)
    &&(region==='all'||s.released?.[Number(region)])&&(!key||keys.some(t=>t.includes(key))))
    .map(x=>({...x,rank:(x.keys.includes(key)?10:0)+(x.owned?4:0)+(x.s.id===plan.team[picking]?.id?3:0)}))
    .sort((a,b)=>b.rank-a.rank)
  $('#pick-count').textContent=pool.length+' 个可选条目'
  const start=more?pickPage*48:0,end=(pickPage+1)*48
  const html=pool.slice(start,end).map(({s,owned,index})=>{
    const m=owned||{id:s.id}
    const used=plan.team.findIndex(t=>t&&t.id===s.id)
    const inUse=picking>=0&&used>=0&&used!==picking
    const subtitle=owned?gradeLabel(owned):[bullet[s.attack],roles[s.role]].filter(Boolean).join(' · ')
    return `<button class="pick-card" data-do="pick-id" data-v="${index!=null?'r'+index:s.id}" style="--tone:${typeColor[s.attack]||colors[0]}" title="${h(display(m))}">
    ${portrait(m)}<b>${h(shortName(display(m)))}</b><small>${inUse?'已在队中 · 换位':h(subtitle)}</small>
    ${owned?`<em>${owned.borrowed?'助':'有'}</em>`:''}</button>`
  }).join('')
  if(more)$('#pick-list').insertAdjacentHTML('beforeend',html)
  else $('#pick-list').innerHTML=html||empty('找不到可用学生','试试其他名字或筛选条件')
  $('#pick-next').innerHTML=pool.length>end?button('pick-next','继续显示 · 还有 '+(pool.length-end)+' 位','down','quiet wide-btn'):''
}
listen('input',el=>{if(el.closest('.finder,.picker-sub'))refreshPicker()})
on('pick-next',()=>{pickPage++;refreshPicker(true)})
on('pick',v=>openPicker(+v))
on('pick-id',v=>{
  const index=v.startsWith('r')?+v.slice(1):members.findIndex(m=>m.id===+v)
  const m=index>=0?members[index]:E.defaultMember(+v)
  const i=picking,j=plan.team.findIndex(t=>t&&t.id===m.id)
  if(i<0){memberEditor(m,-1,index);return}
  if(j>=0&&j!==i){
    edit(p=>reorderTeam(p,i,j),{toast:'已互换两个槽位'});return
  }
  memberEditor(j===i&&index<0?plan.team[j]:m,i)
})
on('manual-member',()=>{
  let id=-1
  while([...members,...plan.team].some(m=>m?.id===id))id--
  memberEditor({...E.defaultMember(id),name:'自定义学生',slot:picking>=4?'special':'striker',cost:3,regen:700},picking,picking===-1?-1:null)
})
function roster(){
  const tools=`<div class="flow">
    ${button('import','导入练度','upload','soft','roster')}
    ${button('pick','添加学生','plus','outline',-1)}
    ${button('collect','收录出战队','group','outline',null,disabled(!plan.team.some(Boolean)))}
    ${button('roster-export','导出','download','quiet push',null,disabled(!members.length))}
   </div>`
  const grid=members.length?`<div class="search-field roster-filter">${icon('search')}<input type="search" name="roster-q" placeholder="在练度库中搜索学生" autocomplete="off"></div>
   <div class="table-box roster-table"><table><thead><tr><th>学生</th><th>站位</th><th>练度</th><th>装备</th><th>EX / 普 / 被 / 辅</th><th>攻击</th><th>操作</th></tr></thead>
   <tbody>${members.map((m,i)=>{
     const stats=BAStats.calc(m,D)
     const key=catalogSearch.find(z=>z.s.id===m.id)?.keys.join(' ')||''
     return `<tr data-do="roster-edit" data-v="${i}" data-keys="${h(key+' '+normalize(display(m)))}">
       <td>${portrait(m)}<b>${h(display(m))}</b> ${m.borrowed?flag('助','dim'):''}</td>
       <td>${stats.slot==='striker'?'前排':'后援'}</td>
       <td>${h(gradeLabel(m))}</td><td>${stats.gear.join(' / ')}</td>
       <td>${[m.ex??5,m.ns??10,m.ps??10,m.ss??10].join(' / ')}</td>
       <td>${num(stats.attack)}</td>
       <td>${button('roster-equip','上阵','','soft mini',i)} ${ib('roster-edit','edit','编辑练度',i,'ghost')}</td>
     </tr>`
   }).join('')}</tbody></table></div>
   <div class="subtext">调整单人练度后，点「同步到编队」更新出战学生。已保存的其他方案保持原样。</div>`:
   empty('还没有本机记录','导入 JSON、表格或练度简写，也可以先收录正在使用的队伍。',button('import','粘贴练度','upload','primary','roster'))
  modal('我的练度库',tools+grid,button('roster-update','同步到编队','cycle','quiet',null,disabled(!members.length||!plan.team.some(m=>m&&members.some(a=>a.id===m.id))))+
    button('auto-team','自动编队','group','primary',null,disabled(!members.length)),'wide',members.length+' 条本机记录 · 不会上传账号数据')
}
on('roster',roster)
on('roster-edit',v=>memberEditor(members[+v],-1,+v))
on('collect',()=>{
  const apply=()=>{if(saveRoster(mergeMembers(plan.team)))roster()}
  if(plan.team.some(m=>m&&members.some(x=>memberKey(x)===memberKey(m))))ask('合并出战练度','同一学生且借入状态相同的记录会更新为当前编队值。','合并',apply)
  else apply()
})
function updatedTeam(source=members){
  return plan.team.map(m=>m?(source.find(x=>memberKey(x)===memberKey(m))||source.find(x=>m.id===x.id)||m):null)
}
on('roster-update',()=>{
  const team=updatedTeam()
  allowedTeam(team)
  edit(p=>replaceTeam(p,team),{toast:'已按练度库更新出战学生'})
})
on('roster-export',()=>modal('导出练度',inlineHelp('JSON 保留换装羁绊等信息，CSV 可用表格软件打开。'),button('download-roster','存为 CSV','download','outline','csv')+button('download-roster','存为 JSON','download','primary','json'),'sm'))
on('download-roster',kind=>{
  if(kind==='csv')download('BA-练度.csv',BAImport.rosterCSV(members,D),'text/csv;charset=utf-8')
  else download('BA-练度.json',BAImport.rosterJSON(members))
})
on('roster-equip',v=>{
  const m=members[+v]
  const slot=student(m.id)?.slot||m.slot
  const options=plan.team.map((t,i)=>{
    if((slot==='striker')!==(i<4))return ''
    return `<button data-do="equip-slot" data-v="${v},${i}">${portrait(t)}<span><b>${h(noteSlot(i))} · ${h(display(t))}</b><small>${t?'替换当前学生':'加入空位'}</small></span>${icon('next')}</button>`
  }).join('')
  modal('安排 '+display(m)+' 上阵','<div class="choice-list">'+options+'</div>',button('roster','返回练度库','prev','quiet'),'sm')
})
on('equip-slot',v=>{
  const [k,i]=v.split(',').map(Number),m=members[k]
  const j=plan.team.findIndex(t=>t?.id===m.id)
  edit(p=>{
    if(j>=0&&i!==j)reorderTeam(p,i,j)
    const team=p.team.slice()
    team[i]=m
    allowedTeam(team)
    replaceTeam(p,team)
  },{toast:'已安排 '+display(m)+' 上阵'})
})
let draftList=[]
const lineup=team=>`<div class="thumbs">${team.map((m,i)=>`<div title="${h(display(m))}" style="--tone:${colors[i]}">${portrait(m)}<b>${h(shortName(display(m)))}</b></div>`).join('')}</div>`
function autoTeam(){
  const pool=members.length?'own':'all'
  const body=`<div class="flow auto-scope"><select name="pool" aria-label="自动编队来源">
    ${opt('own','仅用我的练度库 · '+members.length+' 人',pool==='own',!members.length)}
    ${opt('all','从图鉴试组 · '+D.students.length+' 人',pool==='all')}
    ${opt('current','仅当前六个位置',false,!plan.deck.length)}</select>
    ${button('import','导入练度','upload','outline mini','roster')}</div>
    <div class="subhead"><h3>保留指定学生</h3><span class="subtext">点头像锁定</span></div>
    <div class="team-locks">${plan.team.map((m,i)=>`<button data-do="lock-member" data-v="${i}" aria-pressed="false" ${disabled(!m)}>${portrait(m)}<span>${h(shortName(display(m)))}</span>${icon('lock',13)}</button>`).join('')}</div>
    <div id="drafts"></div>`
  modal('自动编队',body,button('close','取消','','quiet')+button('use-team','应用编队','check','outline')+button('team-solve','应用并找轴','sparkle','primary'),'wide',
    [plan.stage,plan.difficulty,terrainTitle(plan),'换队会清空原步骤，可撤销'].join(' · '))
  recDraft()
}
function recDraft(){
  const source=formData().pool,locked=$$('.team-locks button[aria-pressed=true]').map(el=>+el.dataset.v)
  const stock=source==='own'?members:source==='current'?plan.team.filter(Boolean):[]
  const result=BADraft.suggest(plan,stock,D,{keep:4,locked,unrestricted:source==='all'})
  draftList=result.teams
  $('#drafts').innerHTML=(source==='all'?inlineHelp('图鉴试组不代表已持有。未锁定学生按 85 级、五星、专三 50、羁绊 20、5MMM 和 T777 试算。'):'')+
    messages(result.warnings,'warn')+labelSection('推荐阵容')+
    draftList.map((d,i)=>`<label class="draft-row"><input type="radio" name="draft" value="${i}" ${!i?'checked':''}>
       <div>${lineup(d.team)}<p>${h(d.reason)}</p>
       ${d.warnings?.length?`<div class="subtext">${h(d.warnings.join(' '))}</div>`:''}</div></label>`).join('')+
    (draftList.length?'':empty('还不能组成队伍','请检查锁定位置和练度库。'))
  for(const b of $$('[data-do="team-solve"],[data-do="use-team"]'))b.disabled=!draftList.length
}
on('auto-team',autoTeam)
on('lock-member',(v,b)=>{b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')==='true'?'false':'true');recDraft()})
listen('change',el=>{if(el.name==='pool')recDraft()})
listen('input',el=>{
  if(el.name==='roster-q'){
    const q=normalize(el.value)
    $$('.roster-table tr[data-keys]').forEach(row=>row.hidden=!row.dataset.keys.includes(q))
  }
})
on('use-team team-solve',(v,b,e,key)=>{
  const d=draftList[Number(formData().draft)]
  if(!d)return
  allowedTeam(d.team)
  edit(p=>{
    replaceTeam(p,d.team,false)
    p.deck=clone(d.deck)
    p.title=(p.stage+' · '+(d.team[d.carry]?display(d.team[d.carry])+'队':'新方案')).slice(0,60)
    p.notes=d.reason||''
    delete p.goal
  },{reset:true,toast:'已切换编队，可撤销'})
  if(key==='team-solve')openSolver()
})
