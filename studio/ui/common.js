const D=globalThis.BAData, E=BAEngine, S=BAShare,L=BALab, clone=L.clone
const SITE='https://ba.littleica.com/', GIT='https://github.com/HyacineFengJin/binah-lab'
const $=(q,parent=document)=>parent.querySelector(q)
const $$=(q,parent=document)=>Array.from(parent.querySelectorAll(q))
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
const unique=xs=>[...new Set(xs)]
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const int=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0})
const num=n=>Number.isFinite(n)?int.format(n):'—'
const fmt=(n,d=2)=>Number.isFinite(n)?(Math.round(n*10**d)/10**d).toString():'—'
const pct=(n,k=1)=>Number.isFinite(n)?fmt(n*100,k)+'%':'—'
const compact=n=>n>=10000?fmt(n/10000,1)+'万':num(n)
const pad=n=>String(n).padStart(2,'0')
const tickInput=t=>Number.isFinite(t)?Math.floor(t*100000+1e-5)/100000:''
function clock(t,dp=2){
  if(!Number.isFinite(t))return '—'
  const factor=10**dp,units=Math.round(Math.max(0,t)*factor)
  const m=Math.floor(units/factor/60),s=Math.floor(units/factor)%60
  return m+':'+pad(s)+(dp?'.'+String(units%factor).padStart(dp,'0'):'')
}
const terrain={outdoor:'室外',indoor:'室内',urban:'市街'}
const isTrainCore=p=>p.boss?.mechanic==='nightmare'&&p.autoBoss!==false
const effectiveTerrain=p=>isTrainCore(p)?'urban':p.terrain
const terrainTitle=p=>isTrainCore(p)?'核心市街':terrain[p.terrain]
const armor={LightArmor:'轻装甲',HeavyArmor:'重装甲',Unarmed:'特殊装甲',ElasticArmor:'弹性装甲',CompositeArmor:'复合装甲',Normal:'普通'}
const bullet={Pierce:'贯穿',Mystic:'神秘',Explosion:'爆发',Sonic:'振动',Corrosive:'侵蚀',Normal:'普通'}
const roles={DamageDealer:'输出',Supporter:'辅助',Tanker:'坦克',Healer:'治疗',Vehicle:'支援载具'}
const colors=['#306ce5','#dc548c','#089782','#ba7b19','#7e60cf','#178eb2']
const typeColor={Pierce:'#af7618',Mystic:'#327ac7',Explosion:'#da4f51',Sonic:'#9062c0',Corrosive:'#079668',Normal:'#7187a1'}
const diffTitle=d=>d==='CUSTOM'?'自定义':d==='VERYHARD'?'VERY HARD':d
const student=id=>E.info({id},D)
const display=m=>E.label(m,D)
const ident=(a,p=plan)=>a===-1?p.stage:a==null?'无':display(p.team[a])
const shortName=s=>String(s).replace(/（([^）]+)）/g,'·$1')
const roleOf=m=>roles[student(m.id)?.role]||(student(m.id)?.slot==='special'?'后援':'前排')
const starLabel=m=>m?.weapon?('专'+(m.weaponStars||Math.max(1,Math.ceil((m.weapon-20)/10)))):((m?.stars??5)+'★')
const gradeLabel=m=>m?'Lv.'+(m.level??85)+' · '+starLabel(m):'未选择'
const paths={
  plus:'M12 5v14M5 12h14',minus:'M5 12h14', close:'M6 6l12 12M6 18 18 6',
  down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',next:'M9 6l6 6-6 6',prev:'M15 6l-6 6 6 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',open:'M14 4h6v6m0-6-9 9M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  upload:'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  download:'M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  save:'M5 3h11l5 5v12H3V3zM7 3v6h9V3M7 20v-7h10v7',
  share:'M8.5 10.5l7-4M8.5 13.5l7 4M9 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0m12-7a3 3 0 1 0-6 0 3 3 0 0 0 6 0m0 14a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
  sparkle:'M10 3c.9 6 2 7.2 8 8-6 .9-7.1 2-8 8-.9-6-2-7.1-8-8 6-.8 7.1-2 8-8ZM19 2v5m-2.5-2.5h5M18 15v6m-3-3h6',
  edit:'M15 5l4 4m-9 9-6 2 2-6L17 3a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2zM14 20h7',
  copy:'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM4 16H3V3h13v2',
  check:'M4 12l5 5L20 6', undo:'M4 11h10a6 6 0 1 1 0 12M9 6l-5 5 5 5', redo:'M20 11H10a6 6 0 1 0 0 12m5-17 5 5-5 5',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 5 5',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9v.2',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9c0-3.8 6.6-4 6.6 0 0 2.3-3.6 2.7-3.6 4.8m0 3v.2',
  alert:'M10 4 2 18c-.7 1 0 2 1.4 2h17.2c1.4 0 2.1-1 1.4-2L14 4q-2-3-4 0M12 9v4m0 3v.2',
  group:'M14.5 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20c0-7 15-7 15 0M17 5a3.3 3.3 0 0 1 0 6m1 4q4 1 4 5',
  folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  cards:'M7 8h13v13H7zM4 17 2 5l13-2 .5 3m-5 6h6m-6 4h3',
  text:'M5 6h14M5 12h14M5 18h8',list:'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  chart:'M3 4v16h18M7 15l4-6 4 3 5-7', target:'M12 3a9 9 0 1 1-9 9M12 7a5 5 0 1 1-5 5m5 0L4 4M3 2v4h4V3z',
  gear:'M4 7h7m5 0h4M4 17h3m5 0h8M16 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM12 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  move:'M5 9l-3-3 3-3M2 6h19M19 15l3 3-3 3m3-3H3',
  cycle:'M3 11a9 9 0 0 1 16-5l2 3V4m0 5h-5M21 13a9 9 0 0 1-16 5l-2-3v5m0-5h5',
  delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4 0v-7',
  clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 6v6l4 2',
  bolt:'M13 2 4 14h7l-1 8 10-13h-8z',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
  link:'M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 6 6l2-2',
  photo:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  play:'M7 4v16l13-8z',pause:'M7 5h2v14H7zM15 5h2v14h-2z',back:'M6 5v14M18 5 9 12l9 7z',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  timeline:'M5 4v16m5-13h7m-4 5h8m-13 5h6',
  heart:'M12 21 3 12a5.7 5.7 0 0 1 9-7 5.7 5.7 0 0 1 9 7z',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5z',
  sword:'M9 13 19 3h2v4L11 17M4 11l9 9M3 21l5-5',
  outdoor:'m2 19 7-13 5 9 3-5 5 9zM17.5 5a2 2 0 1 0 0 .1',
  indoor:'m3 11 9-8 9 8M5 10v11h14V10m-9 11v-7h4v7',
  urban:'M3 21V8h6V3h7v9h5v9zM9 8v13m7-9v9M12.5 7v1m0 4v1',
  drag:'M9 5h.1M9 12h.1M9 19h.1M15 5h.1M15 12h.1M15 19h.1',
  dots:'M5 12h.1M12 12h.1M19 12h.1',
  history:'M3 11a9 9 0 1 1 1 6m-1-7h5M3 10V5m9 2v6l4 2'
}
function icon(k,n=17){return `<svg class="icon" aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" fill="${['pause','play','back'].includes(k)?'currentColor':'none'}" stroke-width="${['drag','dots'].includes(k)?3.2:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]||paths.info}"/></svg>`}
function button(act,label,ic='',cls='',v=null,extra=''){
  return `<button type="button" class="btn ${cls}" data-do="${act}" ${v==null?'':'data-v="'+h(v)+'"'} ${extra}>${ic?icon(ic):''}${label?'<span>'+h(label)+'</span>':''}</button>`
}
function ib(act,ic,title,v=null,cls='',extra=''){
  return button(act,'',ic,'iconbtn '+cls,v,`aria-label="${h(title)}" title="${h(title)}" ${extra}`)
}
function anchor(href,label,ic='open',cls=''){
  return `<a target="_blank" rel="noopener noreferrer" href="${h(href)}" class="btn ${cls}">${ic?icon(ic):''}${h(label)}</a>`
}
function portrait(m,cls=''){
  if(!m)return `<span aria-hidden="true" class="portrait space ${cls}">${icon('plus',22)}</span>`
  const art=globalThis.BAAvatars?.has(m.id)?BAAvatars.svg(m.id):''
  return `<span aria-hidden="true" class="portrait ${cls}">${art||'<b>'+h(display(m).slice(0,1))+'</b>'}</span>`
}
const flag=(s,cls='')=>`<span class="tag ${cls}">${h(s)}</span>`
function opt(v,label,selected=false,disabled=false){
  return `<option value="${h(v)}" ${selected?'selected':''} ${disabled?'disabled':''}>${h(label)}</option>`
}
function opts(map,v){return Object.entries(map).map(([k,l])=>opt(k,l,String(v)===k)).join('')}
function field(k,label,value,attrs='',type='number'){
  return `<label class="field"><span>${h(label)}</span><input type="${type}" name="${k}" value="${h(value??'')}" ${attrs}></label>`
}
function select(k,label,html,attrs=''){
  return `<label class="field"><span>${h(label)}</span><select name="${k}" ${attrs}>${html}</select></label>`
}
function check(k,label,val){
  return `<label class="check"><input type="checkbox" name="${k}" ${val?'checked':''}><span>${h(label)}</span></label>`
}
const inlineHelp=(txt,cls='')=>`<div class="notice ${cls}">${icon(cls==='bad'?'alert':'info')}<span>${h(txt)}</span></div>`
const empty=(title,desc='',btn='')=>`<div class="empty"><b>${h(title)}</b>${desc?'<p>'+h(desc)+'</p>':''}${btn}</div>`
const labelSection=(s,right='')=>`<div class="subhead"><h3>${h(s)}</h3>${right}</div>`
const disabled=b=>b?' disabled':''
function formData(selector='#modal'){
  const values={}
  for(const el of $$('input[name],select[name],textarea[name]',$(selector))){
    let v=el.value
    if(el.type==='radio'&&!el.checked)continue
    if(el.type==='checkbox')v=el.checked
    else if(el.type==='number'||el.type==='range')v=v===''?null:+v
    values[el.name]=v
  }
  return values
}
const actions=Object.create(null), hooks={input:[],change:[]}
function on(names,fn){names.split(' ').forEach(name=>actions[name]=fn)}
function listen(kind,fn){hooks[kind].push(fn)}
function notify(message,bad=false){
  let t=$('#toast')
  if(dialog.open){
    t.hidden=true
    t=$('#mod-toast')||document.createElement('div')
    if(!t.isConnected){t.id='mod-toast';t.setAttribute('role','status');dialog.append(t)}
  }
  clearTimeout(notify.timer)
  t.hidden=false;t.className=bad?'bad':''
  t.innerHTML=icon(bad?'alert':'check',18)+'<span>'+h(message)+'</span>'
  notify.timer=setTimeout(()=>{t.hidden=true},bad?6200:2800)
}
const fail=err=>{console.warn(err);notify(err?.message??String(err),true)}
const dialog=$('#modal')
let dialogEnd=null
function modal(title,html,footer='',cls='',tip=''){
  stopPlayback()
  hideTip()
  $('#toast').hidden=true
  if(dialogEnd){const f=dialogEnd;dialogEnd=null;f()}
  dialog.className=cls
  dialog.innerHTML=`<div class="mod-top"><div><h2 id="modal-title">${h(title)}</h2>${tip?'<div class="subtext">'+h(tip)+'</div>':''}</div>${ib('close','close','关闭')}</div><div class="mod-body">${html}</div>${footer?'<div class="mod-foot">'+footer+'</div>':''}`
  if(!dialog.open)dialog.showModal()
  document.body.classList.add('modal-open')
  $('.mod-body',dialog).scrollTop=0
  dialog.querySelector('[autofocus]')?.focus({preventScroll:true})
}
function closeModal(){
  if(dialogEnd){const f=dialogEnd;dialogEnd=null;f()}
  if(dialog.open)dialog.close()
  document.body.classList.remove('modal-open')
  dialog.replaceChildren()
}
function modalButtons(ok,txt,ic='check',val=null,back='close',bad=false){
  return button(back,'取消','','quiet')+button(ok,txt,ic,bad?'danger':'primary',val)
}
let confirmAction
function ask(title,text,buttonText,then,destructive=false){
  confirmAction=then
  modal(title,'<p class="prose">'+h(text)+'</p>',modalButtons('yes',buttonText,destructive?'delete':'check',null,'close',destructive),'sm')
}
on('yes',()=>{const fn=confirmAction;closeModal();fn?.()})
on('close',closeModal)
dialog.addEventListener('cancel',e=>{e.preventDefault();closeModal()})
let outside=false
dialog.addEventListener('pointerdown',e=>outside=e.target===dialog)
dialog.addEventListener('click',e=>{if(outside&&e.target===dialog)closeModal()})
function read(key,def){
  try{
    const v=localStorage.getItem('ba.timeline.v1.'+key)
    if(v!=null)return JSON.parse(v)
  }catch{}
  return clone(def)
}
function write(key,value,warn=true){
  try{localStorage.setItem('ba.timeline.v1.'+key,JSON.stringify(value));return true}
  catch{if(warn)notify('本机存储不可用，请导出方案留存',true);return false}
}
function loadPlan(){
  const p=read('draft',null)
  if(p){try{return S.clean(p)}catch{}}
  return L.example()
}
let plan=loadPlan(), replay,battle, saved=Boolean(read('draft',null)),undoStack=[],redoStack=[]
let members=read('roster',[]),savedPlans=read('plans',[]),customStages=read('stages',[])
let selected=-1,cursor=0,pane='axis',zoom=0,clockMode=read('clock','elapsed'),libraryTab='examples'
const isLocal=location.protocol==='file:'
const clockAt=(t,dp=2)=>clock(clockMode==='remain'?plan.duration-t:t,dp)
function syncPlan(){
  const r=L.run(plan,D,{detail:true})
  replay=r.replay;battle=r.battle
}
function setPlan(next,{toast='',close=true,reset=false,focus=null,track=true}={}){
  const p=S.clean(next)
  // Calculate before replacing the current editor state so bad imports are reversible.
  const nextState=L.run(p,D,{detail:true})
  stopPlayback()
  if(track&&JSON.stringify(plan)!==JSON.stringify(p)){
    undoStack.push(plan)
    if(undoStack.length>70)undoStack.shift()
    redoStack=[]
  }
  plan=p;replay=nextState.replay;battle=nextState.battle
  if(close)closeModal()
  if(reset){cursor=0;selected=-1;zoom=0;pane='axis'}
  if(focus!=null){
    selected=Math.min(focus,plan.steps.length-1)
    if(replay.rows[selected]?.t!=null)cursor=replay.rows[selected].t
  }
  if(selected>=plan.steps.length)selected=-1
  cursor=clamp(cursor,0,plan.duration)
  saved=write('draft',plan,false)
  render(reset)
  if(focus!=null)revealRow(selected)
  if(toast)notify(toast)
}
function edit(fn,opts={}){
  const p=clone(plan)
  fn(p)
  setPlan(p,opts)
}
function travel(back=true){
  const from=back?undoStack:redoStack,to=back?redoStack:undoStack
  if(!from.length)return
  to.push(plan)
  setPlan(from.pop(),{track:false,toast:back?'已撤销':'已重做'})
}
on('undo',()=>travel());on('redo',()=>travel(false))
on('clock',()=>{
  clockMode=clockMode==='remain'?'elapsed':'remain'
  write('clock',clockMode,false)
  render()
})
async function copyText(text){
  try{await navigator.clipboard.writeText(text);notify('已复制')}
  catch{
    modal('复制内容',`<textarea class="codebox" id="copy-fallback" readonly>${h(text)}</textarea>`+inlineHelp('浏览器无法直接访问剪贴板，请复制已选内容。'),button('close','完成','','primary'))
    $('#copy-fallback').select()
  }
}
function download(name,content,type='application/json;charset=utf-8'){
  const blob=content instanceof Blob?content:new Blob([content],{type})
  const ref=URL.createObjectURL(blob), a=document.createElement('a')
  a.href=ref;a.download=name.replace(/[\\/:*?"<>|]/g,'-').slice(0,180)
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(ref),30000)
}
function messages(issues,cls=''){
  if(!issues?.length)return ''
  return `<ul class="issues ${cls}">${unique(issues.map(v=>!v?.message?String(v):(v.line?'第 '+v.line+' 行 · ':'')+v.message)).slice(0,60).map(s=>'<li>'+h(s)+'</li>').join('')}</ul>`
}
function allErrors(){
  const blocked=battle.blockedCasts.map(i=>'第 '+(i+1)+' 步 · '+ident(replay.rows[i]?.actor)+' 受控、转场或已退场，不能按时出牌')
  return unique([...replay.errors,...blocked])
}
function allWarnings(){
  return unique([...replay.warnings,...battle.warnings,...(battle.interruptedCasts?.length?['有 '+battle.interruptedCasts.length+' 个技能途中被打断，部分效果可能无法生效。']:[])])
}
function remaining(t){
  const ev=battle.events
  let lo=-1,hi=ev.length
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(ev[mid].t<=t+1e-7)lo=mid
    else hi=mid
  }
  for(let j=lo;j>=0;j--)if(ev[j].kind==='damage'&&ev[j].hp!=null)return ev[j].hp
  return plan.boss?.hp??battle.maxHP??0
}
function firstRowAt(t){return replay.rows.findLast(r=>r.valid&&r.t<=t+1e-7)}
function noteSlot(i){return i<4?'前排 '+(i+1):'后援 '+(i-3)}
function identOptions(v,p=plan,filter=(m,i)=>true){
  return p.team.map((m,i)=>m&&filter(m,i)?opt(i,display(m),i===v):'').join('')
}
