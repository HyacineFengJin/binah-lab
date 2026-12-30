const rosterDemo=`未花 85 专三50 羁绊50 T777 5MMM 5669
真纪 85 专二40 羁绊30 T777 5MMM
茜 85 4星 羁绊20 T787 5M77
忧 85 3星 羁绊20 T777 5/7/7/7
亚子 85 3星 羁绊20 T777 5M7M
日鞠 85 专二40 羁绊30 T777 5MMM`
const sources={roster:'学生练度',stage:'关卡配置',plan:'完整方案',text:'文字轴'}
let currentImport='roster',incoming=null,importJob=0,importText={}
function segmented(items,current,act,extra=''){
  return `<div class="segmented ${extra}">${Object.entries(items).map(([k,label])=>`<button data-do="${act}" data-v="${h(k)}" class="${k===current?'active':''}" aria-pressed="${k===current}">${h(label)}</button>`).join('')}</div>`
}
function openImport(kind='roster',preserve=false){
  if(!preserve)importText={}
  if(kind==='text')return notation()
  currentImport=kind;incoming=null;importJob++
  const tips={
    roster:'支持 JSON、CSV、表格粘贴、练度简写、Justin163 Planner 和 Schale DB 收藏。未填项按默认练度试算。',
    stage:'粘贴关卡 JSON，可一次导入多个。选择现有关卡也可以从首领预设开始。',
    plan:'拖入导出的方案 JSON、旧版比纳文件，或粘贴朋友分享的完整链接。'}
  const placeholder={roster:rosterDemo.split('\n').slice(0,2).join('\n'),stage:'{"stage":"训练场","duration":180,"terrain":"outdoor","boss":{"hp":7000000,"def":5000,"armor":"HeavyArmor"}}',plan:SITE+'#p=...'}
  modal('导入',segmented(sources,kind,'import-kind','stretch')+
    `<label class="file-pick" id="file-drop">
      <input type="file" id="load-file" accept=".json,.txt,.tsv,.csv,application/json,text/*" class="visually-hidden">
      ${icon('upload',22)} <span>点此选择文件，或拖到这里</span>
    </label>
    <div class="subtext">${h(tips[kind])}</div>
    <textarea class="codebox" rows="6" id="import-input" spellcheck="false" placeholder="${h(placeholder[kind])}">${h(importText[kind])}</textarea>
    <div class="flow">
      ${button('import-demo','填入示例','text','quiet mini')}
      ${kind==='roster'?button('roster-template','下载 CSV 模板','download','quiet mini'):kind==='stage'?button('raids','直接选关卡','target','quiet mini'):''}
      ${button('input-clear','清空','','ghost mini push')}
    </div>
    <div id="import-preview"></div>`,
    button('close','取消','','quiet')+button('preview-import','检查内容','search','outline')+
    button('apply-import','确认导入','check','primary',null,'disabled'),'wide','文件只在本机读取，确认后才合并')
  if(importText[kind])previewImport().catch(fail)
}
on('import',v=>openImport(v||'roster'))
on('import-kind',v=>{importText[currentImport]=$('#import-input').value;openImport(v,true)})
on('roster-template',()=>download('练度模板.csv',BAImport.rosterCSV(BAImport.roster(rosterDemo,D).members,D),'text/csv;charset=utf-8'))
on('import-demo',()=>{
  $('#import-input').value=currentImport==='roster'?rosterDemo:currentImport==='stage'?BAImport.stageJSON(L.example('sandbox')):JSON.stringify(L.example('mika'),null,2)
  return previewImport()
})
function resetPreview(){
  importJob++;incoming=null
  const panel=$('#import-preview')
  if(!panel)return
  panel.innerHTML=''
  $('[data-do="apply-import"]').disabled=true
}
let parseTimer=0
listen('input',el=>{
  if(el.id!=='import-input')return
  resetPreview();clearTimeout(parseTimer)
  parseTimer=setTimeout(()=>{if(el.isConnected&&el.value.trim())previewImport(false).catch(fail)},320)
})
on('input-clear',()=>{$('#import-input').value='';$('#import-input').focus();resetPreview()})
async function importFile(file){
  if(!file)return
  if(file.size>5*1024*1024)throw Error('请选择小于 5 MB 的配置文件。')
  const el=$('#import-input')
  const raw=await file.text()
  if(!el?.isConnected)return
  let kind=currentImport
  if(raw.trim().startsWith('{')){
    try{
      const x=JSON.parse(raw)
      if(x.format==='binah-lab-4'||(x.team&&x.steps))kind='plan'
      else if(x.boss||x.stages||x.raids)kind='stage'
      else if(x.students||x.members||x.roster||x.characters)kind='roster'
    }catch{}
  }else if(/\.(csv|tsv)$/i.test(file.name))kind='roster'
  if(kind!==currentImport)openImport(kind,true)
  $('#import-input').value=raw
  $('#file-drop span').textContent=file.name
  await previewImport()
}
listen('change',el=>{
  if(el.id==='load-file')importFile(el.files?.[0]).catch(fail)
})
document.addEventListener('dragover',e=>{if(e.target.closest('#file-drop,#import-input'))e.preventDefault()})
document.addEventListener('drop',e=>{
  if(!e.target.closest('#file-drop,#import-input'))return
  e.preventDefault();importFile(e.dataTransfer.files?.[0]).catch(fail)
})
async function parsePlan(raw){
  const txt=raw.trim()
  let p
  if(txt.startsWith('#p=')||/^https?:\/\/[^#]+#p=/.test(txt))p=await S.decode(txt)
  else{
    let v
    try{v=JSON.parse(txt)}catch{throw Error('方案格式无法识别，请粘贴完整 JSON 或带 #p= 的分享链接。')}
    p=S.clean(v)
  }
  if(!p.boss?.hp){
    const match=D.raids.find(s=>p.boss?.id?s.boss.id===p.boss.id:s.stage===p.stage&&s.difficulty===p.difficulty&&s.terrain===p.terrain)
    if(match)p.boss={...clone(match.boss),...p.boss}
    else throw Error('此方案缺少可识别的首领参数，请先补充 boss.hp 或内置关卡编号。')
  }
  return p
}
function planSummary(p){
  const r=L.run(p).replay
  return `<div class="plan-stub"><b>${h(p.title)}</b><small>${h(p.stage)} · ${h(p.difficulty)} · ${terrainTitle(p)} · ${p.steps.length} 步</small>${lineup(p.team)}
     ${p.notes?'<p>'+h(p.notes)+'</p>':''}</div>${messages(r.errors,'warn')}`
}
function importTeam(items){
  const front=items.filter(m=>(student(m.id)?.slot||m.slot)==='striker')
  const back=items.filter(m=>(student(m.id)?.slot||m.slot)==='special')
  if(front.length>4||back.length>2||front.length+back.length!==items.length)return null
  const team=Array(6).fill(null)
  front.forEach((m,i)=>team[i]=m)
  back.forEach((m,i)=>team[i+4]=m)
  try{allowedTeam(team)}catch{return null}
  return team
}
function rosterPreview(raw,items){
  raw.team=importTeam(items)
  const updated=members.length+items.length-mergeMembers(items).length
  const matches=plan.team.filter(m=>m&&items.some(x=>m.id===x.id)).length
  return labelSection('已识别 '+items.length+' 名学生',flag('库内更新 '+updated))+
    `<div class="preview-roster">${items.map(m=>`<div><b>${h(display(m))}${m.borrowed?' · 借':''}</b><span>${h(gradeLabel(m))}</span><span>${h(m.gear?.map(x=>'T'+x).join(' ')||'默认装备')}</span><span>${[m.ex,m.ns,m.ps,m.ss].map(x=>h(x??'–')).join('/')}</span></div>`).join('')}</div>`+
    select('rosterOp','导入后',opt('equip','直接上场，清空原步骤',!!raw.team,!raw.team)+opt('draft','从更新后的练度库自动编队',!raw.team)+opt('update','更新队内同名学生 · '+matches+' 人，保留步骤',false,!matches)+opt('save','只存入本机练度库'))+
    `<div class="subtext">合并时按学生编号和借用状态更新。${raw.team?'上场按输入顺序分为前排和后援。':'直接上场要求不超过 4 名前排、2 名后援、1 名助战，且角色不互斥。'}</div>`
}
async function previewImport(scroll=true){
  clearTimeout(parseTimer)
  resetPreview()
  const job=importJob,kind=currentImport
  const text=$('#import-input').value.trim(),dest=$('#import-preview')
  let raw,body='',ok=false
  try{
    if(!text)throw Error('请选择文件或粘贴内容。')
    if(text.length>5*1024*1024)throw Error('内容过长，请拆成多个文件。')
    if(kind==='plan'){
      const p=await parsePlan(text)
      if(job!==importJob||!dest.isConnected)return
      allowedTeam(p.team)
      L.run(p,D,{detail:false})
      body=labelSection('方案预览')+planSummary(p)
      raw={plan:p};ok=true
    }else{
      raw=BAImport[kind](text,D)
      const items=kind==='roster'?raw.members:raw.stages
      ok=!!items?.length&&!raw.errors?.length
      body=messages(raw.errors,'bad')+messages(raw.warnings,'warn')
      if(items?.length&&kind==='roster')body+=rosterPreview(raw,items)
      if(items?.length&&kind==='stage'){
        body+=labelSection('已识别 '+items.length+' 个关卡')+
          select('stageOp','全部存入本机关卡后',items.map((s,i)=>opt(i,'使用 '+s.stage+' · '+s.difficulty+' · '+terrainTitle(s)+' · HP '+num(s.boss.hp)+' · '+s.duration+' 秒',i===0)).join('')+opt(-1,'只保存，暂不切换'))
      }
      if(!body)throw Error('没有读到可用条目，请对照示例检查格式。')
    }
  }catch(e){body=inlineHelp(e.message,'bad');ok=false}
  if(job!==importJob||!dest.isConnected)return
  dest.innerHTML=body
  incoming=ok?raw:null
  $('[data-do="apply-import"]',dialog).disabled=!ok
  if(scroll)dest.scrollIntoView({block:'nearest'})
}
on('preview-import',()=>previewImport())
on('apply-import',()=>{
  const v=formData(),x=incoming
  if(!x)return
  if(x.plan)return setPlan(x.plan,{reset:true,toast:'已导入方案，可撤销'})
  if(x.stages){
    if(!mergeStages(x.stages))return
    if(+v.stageOp>=0)return edit(p=>applyStage(p,x.stages[+v.stageOp]),{reset:true,toast:'已保存并使用关卡'})
    closeModal();notify('已存入本机关卡')
    return
  }
  const op=v.rosterOp,t=op==='equip'?x.team:op==='update'?updatedTeam(x.members):null
  if(t)allowedTeam(t)
  if(!saveRoster(mergeMembers(x.members)))return
  if(t){
    edit(p=>{
      replaceTeam(p,t,op!=='equip')
      if(op==='equip'){
        p.deck=E.deckOf({...p,deck:[]})
        delete p.notes;delete p.goal
        p.title=(p.stage+' · 新方案').slice(0,60)
      }
    },{reset:op==='equip',toast:'已保存练度并更新队伍'})
  }else if(op==='draft')autoTeam()
  else{closeModal();notify('已存入 '+x.members.length+' 人的练度')}
})
let linkedPlan=null
async function loadHash(){
  const hash=location.hash
  let p,err
  try{
    p=await parsePlan(hash)
    allowedTeam(p.team)
    L.run(p,D,{detail:false})
  }catch(e){err=e}
  if(location.hash!==hash)return
  linkedPlan=null
  if(err)modal('分享链接无法打开',inlineHelp(err.message,'bad')+'<p class="prose">请对方重新复制完整链接，或试试导入方案 JSON。</p>',button('close','关闭','','quiet')+button('import','导入方案','upload','primary','plan'),'sm')
  else{
    modal('朋友分享的方案',planSummary(p)+inlineHelp('打开后将用这份副本替换本机草稿，可撤销。你的练度库不会改变。'),modalButtons('take-link','打开这条轴','check'))
    linkedPlan=p
  }
  dialogEnd=()=>{
    if(location.hash===hash){try{history.replaceState(null,'',location.pathname+location.search)}catch{}}
  }
}
on('take-link',()=>{if(linkedPlan)setPlan(linkedPlan,{reset:true,toast:'已打开分享副本'})})
on('share',async()=>{
  modal('分享方案',`<div class="link-plate">
    ${labelSection('可编辑的方案链接',flag('本机生成','blue'))}
    <div class="flow"><input id="copy-link" aria-label="分享链接" readonly placeholder="正在生成…">${button('copy-link','复制链接','link','primary',null,'disabled')}</div>
    <p id="link-tip" class="subtext">包含出战练度、关卡、步骤和备注。任何拿到链接的人都能读取。请勿填写个人信息。</p></div>
    ${labelSection('发给朋友')}
    <div class="choice-list">
      <button data-do="poster">${icon('photo',21)}<span><strong>生成长图</strong><small>编队、技能倒计时与出牌提示，可保存为 PNG</small></span>${icon('next')}</button>
      <button data-do="guide">${icon('text',21)}<span><strong>复制文字攻略</strong><small>用于群聊或备忘录，附技能时刻和操作提示</small></span>${icon('next')}</button>
    </div>
    ${labelSection('下载文件')}
    <div class="flow">${button('save-plan','完整方案 JSON','download','outline')+button('save-csv','轴表 CSV','download','outline')+button('save-stage','关卡 JSON','download','outline')}</div>
    ${messages(allErrors(),'warn')}`,button('save-as','另存到方案库','save','quiet')+button('close','完成','','primary'))
  const el=$('#copy-link')
  try{
    const hash=await S.encode(plan)
    if(!el.isConnected)return
    el.value=SITE+hash
    el.addEventListener('focus',()=>el.select())
    $('[data-do="copy-link"]',dialog).disabled=false
    if(hash.length>2000)$('#link-tip').textContent+=' 链接较长，聊天软件可能会截断，建议同时发送 JSON。'
  }catch(e){if(el.isConnected){el.placeholder='请下载方案文件';$('#link-tip').textContent=e.message}}
})
on('copy-link',()=>copyText($('#copy-link').value))
on('save-plan',()=>download(plan.title+'.json',JSON.stringify(S.clean(plan),null,2)))
on('save-csv',()=>download(plan.title+'.csv',BAPoster.csv(plan,replay,D),'text/csv;charset=utf-8'))
on('save-stage',()=>download(plan.stage+'-'+plan.difficulty+'.json',BAImport.stageJSON(plan)))
on('guide',()=>modal('文字攻略',`<textarea class="codebox" rows="15" id="share-guide" readonly>${h(BAText.guide(plan,replay,D))}</textarea>`,button('share','返回','back','quiet')+button('copy-guide','复制全文','copy','primary'),'wide'))
on('copy-guide',()=>copyText($('#share-guide').value))
let posterOptions=null,posterPages=0
async function showPoster(page){
  modal('轴表长图','<div id="poster-preview" class="poster-preview">正在排版…</div>',button('share','返回','','quiet')+'<div class="flow" id="poster-nav"></div>'+button('png','保存 PNG','download','primary',null,'disabled'),'wide')
  const view=$('#poster-preview')
  try{
    if(!posterOptions){
      const opt={width:1200,brand:{name:'BA 排轴器',site:'ba.littleica.com'},portraits:await BAAvatars.portraits(plan.team)}
      const n=await BAPoster.count(plan,replay,D,opt)
      if(!view.isConnected)return
      posterOptions=opt;posterPages=n
    }
    const [canvas]=await BAPoster.render(plan,replay,D,{...posterOptions,page})
    if(!view.isConnected)return
    view.replaceChildren(canvas)
    if(posterPages>1)$('#poster-nav').innerHTML=ib('poster-page','prev','上一页',page-1,'outline',disabled(page<=1))+page+' / '+posterPages+ib('poster-page','next','下一页',page+1,'outline',disabled(page>=posterPages))
    $('[data-do="png"]',dialog).disabled=false
    dialogEnd=()=>{canvas.width=canvas.height=1}
  }catch(e){if(view.isConnected)view.innerHTML=inlineHelp('排版失败。'+e.message,'bad')}
}
on('poster',()=>{posterOptions=null;return showPoster(1)})
on('poster-page',v=>showPoster(+v))
on('png',async()=>{
  const canvas=$('#poster-preview canvas'),name=plan.title+(posterPages>1?'-'+canvas.dataset.page:'')+'.png'
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('图片生成失败，请改用文字攻略。')
  download(name,blob)
})
function library(tab=libraryTab){
  libraryTab=tab
  const demo=tab==='examples'
  const entries=demo?L.exampleInfo:savedPlans
  const panel=entries.length?`<div class="lib-grid">${entries.map((e,i)=>{
    const p=demo?L.example(e.key):e.plan
    return `<article>
      <div class="subtext">${h(demo?e.line:[p.stage,p.difficulty,terrainTitle(p)].join(' · '))}${flag(p.steps.length+' 步')}</div>
      <h3>${h(p.title||'未命名轴')}</h3>
      ${lineup(p.team)}
      <p>${h(demo?e.desc:(p.notes||'未填写备注'))}</p>
      <div class="flow">
        ${demo?(e.source?anchor(e.source,'原始资料','open','ghost mini'):''):ib('lib-delete','delete','移除存档',i,'ghost')+`<small>${h(new Date(e.time).toLocaleDateString())}</small>`}
        ${button('lib-use','打开','next','outline mini push',i)}
      </div></article>`
  }).join('')}</div>`:empty('暂时没有存档','点「另存当前轴」保留一份副本，之后就能在这里打开。')
  modal('方案库',segmented({saved:'本机存档 · '+savedPlans.length,examples:'内置示例'},tab,'lib-tab','stretch')+panel,
    button('import','导入文件','upload','quiet','plan')+button('save-as','另存当前轴','save','primary'),'wide','本机存档仅保存在当前浏览器，打开其他方案可以撤销')
}
on('library',()=>library(savedPlans.length?'saved':'examples'))
on('examples',()=>library('examples'))
on('lib-tab',v=>library(v))
on('lib-use',v=>{
  const p=libraryTab==='examples'?L.example(L.exampleInfo[+v].key):savedPlans[+v].plan
  setPlan(p,{reset:true,toast:'已打开副本，可撤销'})
})
on('lib-delete',v=>ask('从本机移除这份存档','将移除「'+savedPlans[+v].plan.title+'」的这一份副本。当前草稿不变。','移除存档',()=>{
  const list=savedPlans.filter((_,i)=>i!==+v)
  if(write('plans',list)){savedPlans=list;library('saved')}
},true))
on('save-as',()=>modal('另存一份方案',field('title','存档名称',plan.title,'autofocus maxlength="60" required','text')+
  inlineHelp('存为独立副本，之后的编辑不会覆盖它。跨设备使用请导出 JSON 或分享链接。'),
  modalButtons('save-now','存到方案库','save'),'sm'))
on('save-now',()=>{
  if(!validateFields())return
  const p=S.clean({...plan,title:formData().title.trim()||plan.title})
  const list=[{plan:p,time:Date.now()},...savedPlans]
  if(write('plans',list)){savedPlans=list;closeModal();notify('已另存「'+p.title+'」')}
})
