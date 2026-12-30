function sequence(){
  const bad=allErrors(),badIndices=new Set(battle.blockedCasts),total=plan.steps.length
  const rows=replay.rows.map((r,i)=>{
    const a=r.actor,step=plan.steps[i]
    const after=battle.kill!=null&&r.t>battle.kill
    const err=!r.valid||badIndices.has(i)
    const target=r.target!=null&&r.target!==a?`<span class="step-target">${icon('arrow',12)} ${h(shortName(ident(r.target)))}</span>`:''
    const k=r.late>.034?'晚 '+fmt(r.late)+'s':r.overflow>.02?'溢 '+fmt(r.overflow)+' 费':r.copied?'副本':r.form?'形态 '+r.form:after?'击破后':''
    const note=err?(r.reason||'技能受阻'):step.note||k
    return `<div class="step-row ${i===selected?'selected':''} ${err?'invalid':''} ${after?'finished':''}" id="row-${i}" data-v="${i}" style="--tone:${colors[a]}" draggable="true">
      <button class="step-grip" data-do="step-menu" data-v="${i}" title="拖动排序或打开操作菜单" aria-label="第 ${i+1} 步操作">
        ${step.lock?icon('lock',13):'<em>'+pad(i+1)+'</em>'+icon('drag',14)}
      </button>
      <button class="step-clock" data-do="focus-step" data-v="${i}" title="在时间轴上定位">${r.t==null?'未施放':clockAt(r.t)}</button>
      <button class="step-actor" data-do="edit-step" data-v="${i}" title="${h(note||'编辑第 '+(i+1)+' 步')}">
        ${portrait(plan.team[a])}<div><div class="step-main"><strong>${h(shortName(ident(a)))}</strong>${target}</div>
        ${note?'<small>'+h(note)+'</small>':''}</div></button>
      <button class="step-price" data-do="edit-step" data-v="${i}" aria-label="编辑第 ${i+1} 步费用" title="${h('费用 '+fmt(r.before)+' → '+fmt(r.after))}">${err?icon('alert',17):h(r.cost)}</button>
      ${ib('step-menu','dots','更多操作',i,'ghost row-menu')}</div>`
  }).join('')
  $('#sequence').innerHTML=`<div class="panel-head">
     <div class="heading"><h2>技能顺序</h2><span class="muted">${total} 步</span></div>
     <div class="tools compact">${button('notation','文字轴','text','quiet mini')}${ib('batch','dots','批量操作',null,'ghost')}</div>
    </div>
    <div class="sequence-head"><span>#</span><button data-do="clock">${clockMode==='remain'?'倒计时':'经过'}${icon('cycle',12)}</button><span>施放者 / 目标</span><span>费用</span></div>
    <div id="steps-list">${rows||empty('还没有出牌','点下方手牌添加技能，或搜索整场。',button('solve','自动找轴','sparkle','soft mini'))}</div>
    <div class="next-box">
      ${bad.length?`<button class="problem" data-do="resolve">${icon('alert',16)}${h(bad[0])} ${icon('next',15)}</button>`:''}
      <div class="heading"><h3>追加技能</h3><span class="muted">${total?fmt(replay.spent)+' 费已用':'起手牌'}</span>${ib('add-step','plus','手动指定技能',null,'ghost push',disabled(!plan.deck.length))}</div>
      <div class="play-cards">${replay.choices.map((c,k)=>{
        const {actor,cost}=c
        return `<button data-v="${k}" data-do="quick" style="--tone:${colors[actor]}" title="${h('在末尾使用 '+ident(actor))}">${portrait(plan.team[actor])}<span>${h(shortName(ident(actor)))}</span><b>${h(cost)}</b>${c.actor!==c.source?'<small>副本</small>':''}</button>`
      }).join('')||button('roster','从练度库组队','group','soft wide-btn')}</div>
    </div>`
}
on('focus-step',v=>{
  stopPlayback()
  const i=+v
  if(i===selected||replay.rows[i]?.t==null)return editStep(i)
  if(pane!=='axis'){pane='axis';simulation()}
  selected=i
  seek(replay.rows[i].t,false)
  for(const el of $$('.step-row,.cast'))el.classList.toggle('selected',Number(el.dataset.v)===i)
  revealRow(i)
})
on('quick',v=>{
  const c=replay.choices[+v]
  const s={actor:c.actor,target:E.targetFor(plan,c.actor,D)}
  if(c.source!==c.actor)s.source=c.source
  edit(p=>p.steps.push(s),{focus:plan.steps.length})
})
function moveStep(i,j){
  if(i===j||j>=plan.steps.length||j<0)return
  edit(p=>p.steps.splice(j,0,p.steps.splice(i,1)[0]),{focus:j})
}
let dragging=-1
document.addEventListener('dragstart',e=>{
  const row=e.target.closest('.step-row')
  if(!row)return
  dragging=+row.dataset.v;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragging));row.classList.add('dragging')
})
document.addEventListener('dragover',e=>{
  const row=e.target.closest('.step-row')
  if(dragging<0||!row)return
  e.preventDefault()
  $$('.step-row.over').forEach(el=>el.classList.remove('over'))
  row.classList.add('over')
})
document.addEventListener('drop',e=>{
  const row=e.target.closest('.step-row')
  if(dragging<0||!row)return
  e.preventDefault();moveStep(dragging,+row.dataset.v);dragging=-1
})
document.addEventListener('dragend',()=>{dragging=-1;$$('.step-row').forEach(el=>el.classList.remove('dragging','over'))})
let editingStep=null
function brief(r,p=plan){
  if(!r?.valid)return inlineHelp(r?.reason||'没有可用的施放记录','bad')
  const items=[['实际施放',clock(r.t)],['游戏倒计时',clock(p.duration-r.t)],['费用',fmt(r.before)+' → '+fmt(r.after)]]
  const hand=r.hand.map((a,k)=>`<span class="${r.slot===k?'used':''}">${portrait(p.team[a])}${h(shortName(ident(a,p)))}</span>`).join('')
  return `<div class="summary-grid step-status">${items.map(([k,v])=>'<div><small>'+k+'</small><b>'+h(v)+'</b></div>').join('')}</div>
    <div class="slot-preview">${hand}${icon('arrow')}<span>${portrait(p.team[r.next])}${h(shortName(ident(r.next,p)))}</span></div>
    <p class="subtext">${h(['第 '+(r.slot+1)+' 槽',r.discount?(r.discount+' 减费'):'',r.override?'手填实付费用':'',r.hold,r.late>1/30?'比触发时间晚 '+fmt(r.late)+' 秒':'',r.overflow>.01?'溢出 '+fmt(r.overflow)+' 费':'','同槽可用 '+clock(r.nextReady)].filter(Boolean).join(' · '))}</p>`
}
function timeString(t){
  return t==null?'':fmt(t,6)
}
function parseSeconds(input,empty=null){
  if(input==null||String(input).trim()==='')return empty
  const s=String(input).trim().normalize('NFKC')
  if(/^\d{1,3}:\d{1,2}(\.\d+)?$/.test(s)){
    const [m,n]=s.split(':').map(Number)
    if(n<60)return m*60+n
  }
  if(/^(\d+(\.\d*)?|\.\d+)$/.test(s))return Number(s)
  throw Error('时间请用秒数或分:秒，例如 72.5 或 1:12.5')
}
function editStep(i,insert=false){
  if(!plan.deck.length)return openPicker(0)
  const before=L.run({...plan,steps:plan.steps.slice(0,i)}).replay
  const s=insert?{actor:before.choices[0]?.actor??plan.deck[0]}:clone(plan.steps[i])
  if(insert&&before.choices[0]?.source!==s.actor)s.source=before.choices[0]?.source
  editingStep={i,insert,s,before,mode:clockMode}
  const current=s.time==null?'':clockMode==='remain'?timeString(plan.duration-s.time):timeString(s.time)
  const f=`<div id="step-edit">
    <div id="step-live"></div>
    <div class="form-grid">
     ${select('actor','施放学生',identOptions(s.actor))}
     ${select('target','目标',opt('','按技能自动选择',s.target==null)+identOptions(s.target))}
    </div><div class="form-grid three">
     <label class="field"><button class="time-kind" type="button" data-do="step-clock-kind">${clockMode==='remain'?'倒计时':'经过秒'} ${icon('cycle',13)}</button>
     <input type="text" inputmode="decimal" name="time" placeholder="尽早" value="${h(current)}"></label>
     ${optionalNum('minCost','最低费用',s.minCost,0,11,'够费即放')}
     ${optionalNum('wait','距上一步（秒）',s.wait,0,1800,'自动')}
    </div>
    ${field('note','备注',s.note,'maxlength="160" placeholder="例如，等真纪挂减防"','text')}
    <details ${s.form!=null||s.source!=null||s.target2!=null||s.cost!=null||s.delay!=null||s.duration!=null?'open':''}><summary>技能形态、复制牌和手填数值</summary>
      <div class="form-grid three">
       ${select('form','技能形态',opt('','自动',s.form==null)+[0,1,2,3].map(n=>opt(n,'形态 '+n,n===s.form)).join(''))}
       ${select('source','卡牌来源',opt('','自动',s.source==null)+identOptions(s.source,plan,(m,j)=>m.id===20041||j===s.actor))}
       ${select('target2','第二目标',opt('','无',s.target2==null)+identOptions(s.target2,plan,(m,j)=>j<4))}
       ${optionalNum('cost','本次实付费用',s.cost,0,11,'自动')}
       ${optionalNum('delay','生效延迟（秒）',s.delay,0,1800,'自动')}
       ${optionalNum('duration','效果持续（秒）',s.duration,0,1800,'自动')}
      </div>
      <p class="subtext">泳装未花的 1、2、3 分别表示进入连射、退出与对敌射击。临战爱丽丝的 1 是射击，2 是蓄能。手填数值仅适合有实测依据的修正。</p>
    </details>
    ${check('lock','搜索时保留到这一步为止的操作',s.lock)}
    <div id="step-notes"></div>
  </div>`
  modal(insert?'插入技能 · 第 '+(i+1)+' 步':'编辑技能 · 第 '+(i+1)+' 步',f,
    (insert?'':button('remove-step','删除','delete','bad left',i))+modalButtons('step-apply',insert?'插入':'应用'),
    '','时间是最早触发点，按操作顺序等待费用与补牌')
  stepPreview()
}
function readStep(){
  const f=formData(),{s,mode}=editingStep
  const row={actor:+f.actor}
  if(s.key&&row.actor===s.actor)row.key=s.key
  const t=parseSeconds(f.time)
  if(t!=null){
    row.time=mode==='remain'?plan.duration-t:t
    if(!(row.time>=0&&row.time<=1800))throw Error('触发时间超出范围')
    if(s.time!=null&&Math.abs(row.time-s.time)<1e-6)row.time=s.time
  }
  for(const k of ['target','target2','source','form','minCost','cost','duration','delay','wait'])if(f[k]!=null&&f[k]!=='')row[k]=+f[k]
  if(f.note?.trim())row.note=f.note.trim()
  if(f.lock)row.lock=true
  return row
}
function currentSteps(){
  const {i,insert}=editingStep
  const steps=plan.steps.slice()
  steps.splice(i,insert?0:1,readStep())
  return steps
}
function stepPreview(){
  try{
    const {i}=editingStep
    const steps=currentSteps(),r=L.run({...plan,steps}).replay,row=r.rows[i]
    $('#step-live').innerHTML=brief(row)
    const note=D.rules[row.id]?.note
    const hand=row.valid?'':'可选手牌 · '+row.hand.map(a=>ident(a)).join('、')
    $('#step-notes').innerHTML=(hand?inlineHelp(hand):'')+(note?inlineHelp(note):'')
  }catch(err){$('#step-live').innerHTML=inlineHelp(err.message,'bad')}
}
on('step-clock-kind',(v,b)=>{
  const el=$('#step-edit [name=time]'),t=parseSeconds(el.value)
  if(t!=null&&t>plan.duration)throw Error('时间超出关卡时限，无法换算倒计时')
  if(t!=null)el.value=timeString(plan.duration-t)
  const remain=editingStep.mode!=='remain'
  editingStep.mode=remain?'remain':'elapsed'
  b.innerHTML=(remain?'倒计时':'经过秒')+' '+icon('cycle',13)
  stepPreview()
})
listen('input',el=>{
  if(!el.closest('#step-edit'))return
  if(el.name==='actor'){
    const i=+el.value
    for(const k of ['form','source','target','target2','cost','delay','duration'])$('#step-edit [name='+k+']').value=''
    $('#step-edit [name=source]').innerHTML=opt('','自动',true)+identOptions(null,plan,(m,j)=>m.id===20041||j===i)
  }
  stepPreview()
})
on('step-apply',()=>{
  if(!validateFields())return
  const steps=currentSteps(),i=editingStep.i
  edit(p=>{p.steps=steps},{focus:i})
})
on('edit-step',v=>editStep(+v))
on('add-step',()=>editStep(plan.steps.length,true))
on('remove-step',v=>edit(p=>p.steps.splice(+v,1),{focus:Math.min(+v,plan.steps.length-2),toast:'已删除一步，可撤销'}))
on('step-menu',v=>{
  const i=+v,r=replay.rows[i]
  const hits=battle.events.filter(e=>e.kind==='damage'&&e.i===i)
  modal('第 '+(i+1)+' 步 · '+ident(r.actor),brief(r)+
   `<div class="op-grid">
   ${button('edit-step','编辑条件','edit','outline',i)}
   ${button('insert','插入到前面','plus','outline',i)}
   ${button('insert','插入到后面','plus','outline',i+1)}
   ${button('move-up','提前一步','up','outline',i,disabled(i===0))}
   ${button('move-down','推后一步','down','outline',i,disabled(i===plan.steps.length-1))}
   ${button('toggle-lock',plan.steps[i].lock?'解除锁定':'锁到这步','lock','outline',i)}
   ${button('copy-step','复制到末尾','copy','outline',i)}
   ${button('cost-audit','费用明细','bolt','outline',i)}
   ${button('step-hits','逐段伤害','chart','outline',i,disabled(!hits.length))}
   </div>`,
   button('remove-step','删除','delete','bad left',i)+button('close','完成','check','primary'),'sm')
})
on('cost-audit',v=>costLedger(+v))
on('insert',v=>editStep(+v,true))
on('move-up',v=>moveStep(+v,+v-1))
on('move-down',v=>moveStep(+v,+v+1))
on('copy-step',v=>edit(p=>{
  const s=clone(p.steps[v])
  delete s.time;delete s.lock;delete s.key
  p.steps.push(s)
},{focus:plan.steps.length,toast:'已复制到末尾，去掉固定时刻与锁定'}))
on('toggle-lock',v=>edit(p=>{
  const next=!p.steps[v].lock
  for(const [i,s] of p.steps.entries()){
    if(next&&i<=+v)s.lock=true
    else if(!next&&i>=+v)delete s.lock
  }
},{toast:'已更新搜索锁定范围'}))
on('batch',()=>{
  const n=plan.steps.length
  modal('批量操作',`<div class="choice-list">
  <button data-do="deck">${icon('cards',21)}<span><strong>调整起手与补牌</strong><small>自动寻找可执行的起手顺序，或手动调整。</small></span>${icon('next')}</button>
  <button data-do="repeat" ${disabled(!n)}>${icon('cycle',21)}<span><strong>重复一段操作</strong><small>选择起止步骤并添加循环。</small></span>${icon('next')}</button>
  <button data-do="earliest" ${disabled(!n)}>${icon('clock',21)}<span><strong>尽早施放</strong><small>去掉时间、额外等费与间隔，按手牌和费用重新计算。</small></span>${icon('next')}</button>
  <button data-do="cost-audit">${icon('bolt',21)}<span><strong>费用明细</strong><small>查看全部扣费、补牌、覆盖和溢出。</small></span>${icon('next')}</button>
  </div>`,button('clear-steps','清空顺序','delete','bad left',null,disabled(!n))+button('close','关闭','','outline'),'sm')
})
on('repeat',()=>{
  const n=plan.steps.length
  modal('重复一段操作',`<div class="form-grid three">
   ${range('from','从第几步',1,1,n,'required')+range('until','到第几步',n,1,n,'required')+range('times','追加几次',1,1,239,'required')}
   </div>${check('offset','按原操作节奏保留段内间隔',true)}${inlineHelp('新循环加在现有轴末尾，保留目标、等费与相对等待，去掉原来的绝对时刻和搜索锁定。')}`,modalButtons('repeat-go','追加循环'),'sm')
})
on('repeat-go',()=>{
  if(!validateFields())return
  const {from,until,times,offset}=formData()
  if(from>until)throw Error('起始步骤不能晚于结束步骤')
  if(plan.steps.length+(until-from+1)*times>240)throw Error('循环后超过 240 步，请减少次数')
  const group=plan.steps.slice(from-1,until).map((op,n)=>{
    const s=clone(op),i=n+from-1
    delete s.time;delete s.lock;delete s.key
    if(offset&&n&&replay.rows[i].valid&&replay.rows[i-1].valid)s.wait=Math.max(0,replay.rows[i].t-replay.rows[i-1].t)
    return s
  })
  edit(p=>{for(let i=0;i<times;i++)p.steps.push(...clone(group))},{focus:plan.steps.length})
})
on('earliest',()=>edit(p=>{for(const s of p.steps){delete s.time;delete s.minCost;delete s.wait}},{toast:'已重算最早施放时刻'}))
on('clear-steps',()=>ask('清空技能顺序','只清空当前方案的 '+plan.steps.length+' 步，保留编队与关卡。','清空',()=>edit(p=>{p.steps=[]},{reset:true,toast:'已清空，可撤销'}),true))
let deckDraft=null,moveCard=null
function openDeck(){
  if(!plan.deck.length)return openPicker(0)
  deckDraft=plan.deck.slice();moveCard=null
  modal('起手与补牌',`<div id="change-deck"></div><div id="check-deck"></div>
    <div class="flow">${button('fit','按操作匹配牌序','sparkle','soft mini')}${button('fit-keep','只调整补牌','cycle','outline mini')}</div>
    ${inlineHelp('前三张为起手，后面依次补入打出的槽位。点两张牌可交换顺序。备牌顺序需结合区服版本和实际开场确认。')}`,
    modalButtons('deck-save','应用牌序'))
  updateDeck()
}
function updateDeck(){
  $('#change-deck').innerHTML=`<div class="change-cards">${deckDraft.map((a,i)=>`<button class="${moveCard===i?'picked':''}" data-do="deck-card" data-v="${i}">
    <small>${i<3?'起手 '+(i+1):'补牌 '+(i-2)}</small>
    ${portrait(plan.team[a])}
    <b>${h(shortName(ident(a)))}</b>
    <span>${E.base(plan.team[a],D)} 费</span>
  </button>`).join('')}</div>`
  const r=L.run({...plan,deck:deckDraft}).replay
  $('#check-deck').innerHTML=r.errors.length?messages(r.errors.slice(0,4),'bad'):inlineHelp('当前 '+plan.steps.length+' 步均可按这套牌序扣费。','ok')
}
on('deck-card',v=>{
  const i=+v
  if(moveCard==null)moveCard=i
  else{[deckDraft[i],deckDraft[moveCard]]=[deckDraft[moveCard],deckDraft[i]];moveCard=null}
  updateDeck()
})
on('fit fit-keep',(v,b,e,key)=>{
  const best=E.fitDeck({...plan,deck:deckDraft},D,{keepFirst:key==='fit-keep'})
  deckDraft=best.deck;moveCard=null;updateDeck()
  if(!best.valid)notify('已尝试全部可选牌序，仍有无法出牌的步骤',true)
})
on('deck-save',()=>edit(p=>{p.deck=deckDraft.slice()},{toast:'已应用新牌序'}))
on('deck',openDeck)
on('resolve',()=>{
  const i=replay.rows.findIndex(r=>!r.valid||battle.blockedCasts.includes(r.i))
  modal('排轴检查',messages(allErrors(),'bad')+`<div class="flow">${button('deck','调整牌序','cards','outline')}${i>=0?button('edit-step','修改第 '+(i+1)+' 步','edit','primary',i):button('roster','练度库','group','primary')}</div>`+
   inlineHelp('出牌条件不合法时该步不扣费。被敌人打断或无法起手的技能请调整时间，再核对后续操作。'),
   button('close','关闭','','quiet'),'sm')
})
function costLedger(focus=-1){
  const cards=xs=>xs.map(a=>ident(a)).join(' / ')
  const trs=replay.rows.map(r=>`<tr data-do="edit-step" data-v="${r.i}" ${r.i===focus?'class="highlight"':''}>
    <td>${r.i+1} · ${h(ident(r.actor))}</td><td>${clock(r.t,3)}</td><td>${fmt(r.before,3)}</td><td>${fmt(r.cost)}</td>
    <td>${fmt(r.after,3)}</td><td>${fmt(r.overflow,3)}</td><td>${h(cards(r.hand))}</td>
    <td>${r.valid?h((r.slot+1)+' → '+ident(r.next)):'—'}</td><td>${r.valid?clock(r.nextReady,3):'—'}</td>
    <td>${h(r.reason||r.discount||r.hold||'—')}</td></tr>`).join('')
  modal('费用与补牌',`<div class="summary-grid"><div><small>开场费用</small><b>${fmt(replay.startCost,4)}</b></div><div><small>总消耗</small><b>${fmt(replay.spent)}</b></div><div><small>出牌前溢出</small><b>${fmt(replay.overflow,3)}</b></div></div>
    <div class="table-box"><table><thead><tr><th>操作</th><th>经过</th><th>扣前</th><th>消耗</th><th>扣后</th><th>溢出</th><th>出牌前手牌</th><th>槽位 → 补入</th><th>补牌就绪</th><th>影响</th></tr></thead><tbody>${trs}</tbody></table></div>
    ${labelSection('回费力与减费生效')}
    <div class="subtext">${replay.per.map((n,i)=>plan.team[i]?h(ident(i))+' '+num(n):'').filter(Boolean).join('　')}　·　每秒 ${fmt(replay.rate,4)} 费</div>
    ${messages(replay.changes.map(c=>clock(c.t,3)+' · '+(c.kind==='retire'?ident(c.target)+' 退场 · 移出牌组':c.kind==='rate'?'回费速度调整为 '+fmt(c.rate,4)+'/秒':c.label+' → '+ident(c.target)+'，'+c.count+' 次'+(c.value===.5?'半费':'减 '+fmt(c.value)+' 费')+(c.previous?'，覆盖剩余 '+c.previous+' 次':''))))}
    ${inlineHelp('补牌就绪表示卡槽的逻辑可用时刻，不代表画面已显示或角色动作已结束。最后一次操作以后的溢出费用单独留在曲线中。')}`,
    button('settings','模拟设置','gear','outline')+button('close','完成','','primary'),'xl')
  $('.highlight',dialog)?.scrollIntoView({block:'center'})
}
let typed=null
function notation(){
  if(!plan.deck.length){notify('请先导入练度或选择学生');return}
  const original=BAText.format(plan,D)
  modal('文字轴',`<div class="flow">
     ${button('text-original','恢复当前操作','history','outline mini')}
     ${button('text-copy','复制','copy','quiet mini')}
     ${button('text-clear','清空输入','delete','quiet mini push')}</div>
   <textarea class="codebox" id="typed" rows="9" spellcheck="false" placeholder="在这里粘贴技能顺序">${h(original)}</textarea>
   <div class="flow">
    ${check('infer','按操作匹配牌序',false)}
    ${check('append','追加到末尾',false)}
   </div>
   <div id="typed-issues"></div>
   <details><summary>常见写法和示例</summary>
     <div class="notation-guide"><code>忧&gt;未花@3　亚子&gt;未花</code><span>等到 3 费施放忧，接亚子。</span>
     <code>02:03.4 9.5C 未花</code><span>按游戏倒计时，且至少有 9.5 费。</span>
     <code>t=29.1 未花+0.3 [等破甲]</code><span>战斗经过 29.1 秒，且离上一步至少 0.3 秒。</span>
     <code>(茜 未花 日鞠&gt;未花)×2</code><span>循环两次。用空格、逗号或换行分步。</span>
     <code>莉音&gt;未花 未花&lt;莉音</code><span>复制并用副本释放。可写「形态1」指定分支。</span>
     <code>$1&gt;$2　$3!2</code><span>按队伍位置指定人选，感叹号指定手填实付费用。</span></div>
   </details>`,modalButtons('use-text','应用文字轴'),'wide','只识别已在队中的学生，可用中文、昵称和其他语言名字。')
  textPreview()
}
function textPreview(){
  const text=$('#typed').value,f=formData()
  const result=BAText.parse(text,plan,D)
  const {errors,warnings}=result
  const steps=f.append?plan.steps.concat(result.steps):result.steps
  const valid=!errors.length&&result.steps.length>0&&steps.length<=240
  let html=messages(errors,'bad')+messages(warnings,'warn')
  typed=null
  if(valid){
    const p={...plan,steps}
    if(f.infer)p.deck=E.fitDeck(p,D).deck
    const r=L.run(p).replay
    typed=p
    html+=inlineHelp('读入 '+result.steps.length+' 步 · '+(r.valid?'预计末次扣费 '+clock(r.end):'可作为草稿使用，需修正出牌冲突')+(f.infer?' · 起手 '+p.deck.slice(0,3).map(a=>ident(a)).join('、'):''),r.valid?'ok':'warn')+messages(r.errors.slice(0,4),'bad')
  }else if(steps.length>240)html+=inlineHelp('合并后超过 240 步，请删减或取消追加。','bad')
  $('#typed-issues').innerHTML=html
  $('[data-do="use-text"]').disabled=!valid
}
on('notation',notation)
listen('input',el=>{if(el.id==='typed'||['append','infer'].includes(el.name))textPreview()})
on('text-original',()=>{$('#typed').value=BAText.format(plan,D);textPreview()})
on('text-copy',()=>copyText($('#typed').value))
on('text-clear',()=>{$('#typed').value='';textPreview();$('#typed').focus()})
on('use-text',()=>{textPreview();if(typed)setPlan(typed,{reset:true,toast:'已应用文字轴'})})
on('settings',()=>{
  modal('模拟设置',`<div class="form-grid">
    ${select('mode','结算方式',opts({expected:'期望伤害',sample:'固定种子抽样'},plan.mode||'expected'))}
    ${range('seed','随机种子',plan.seed??39,0,2147483647)}
    ${optionalNum('goal','目标时刻（经过秒）',plan.goal,0,plan.duration,'计算到时限')}
    ${select('display','时间显示',opts({elapsed:'战斗经过时间',remain:'游戏倒计时'},clockMode))}
    ${optionalNum('startCost','额外起始费用',plan.startCost,0,11,'0')}
    ${optionalNum('rate','全队每秒回费（留空自动）',plan.rate,.0001,10,fmt(E.economy({...plan,rate:null},D).rate,4))}
    ${optionalNum('opening','开始回费（秒）',fmt(plan.opening,6),0,1800,2)}
    ${optionalNum('gap','最小出牌间隔（秒）',fmt(plan.gap,6),0,1800,.2)}
    ${optionalNum('refill','同槽补牌等待（秒）',fmt(plan.refill,6),0,1800,.3)}
    </div><div class="flow">
    ${check('autoEffects','自动减费、回费和形态变化',plan.autoEffects!==false)}
    ${check('autoBoss','启用首领内置机制',plan.autoBoss!==false)}</div>
    ${inlineHelp('手填每秒回费时停用技能对回费速度的动态影响。起始费用会叠加开场技能。关闭内置机制后，关卡的显式转场、虚弱阈值和定时事件仍然保留。')}
    <div class="flow">${button('cost-audit','扣费明细','bolt','quiet mini')}${button('accuracy','查看模型范围','info','quiet mini')}</div>`,
    button('default-timing','恢复通用时序','cycle','quiet left')+modalButtons('settings-go','重新计算'))
})
on('default-timing',()=>{
  for(const [k,n] of Object.entries({opening:2,gap:.2,refill:.3,startCost:0,rate:''}))$('[name='+k+']',dialog).value=n
})
on('settings-go',()=>{
  if(!validateFields())return
  const f=formData()
  clockMode=f.display;write('clock',clockMode,false)
  edit(p=>{
    for(const [k,val] of Object.entries({opening:2,gap:.2,refill:.3,startCost:0,rate:null,mode:'expected',seed:39,autoBoss:true,autoEffects:true})){
      if(['opening','gap','refill'].includes(k)&&Math.abs(p[k]-f[k])<1e-6)continue
      p[k]=f[k]??val
    }
    if(f.goal!=null)p.goal=f.goal
    else delete p.goal
  },{toast:'模拟设置已更新'})
})
