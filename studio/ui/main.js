function header(){
  $('#header').innerHTML=`<div class="wrap nav">
    <a class="brand" href="${isLocal?'#workspace':'/'}" aria-label="BA 排轴器首页">
    <svg viewBox="0 0 48 42" aria-hidden="true">
      <path d="M3 37 20 5h8L14 37Z" fill="#2465f2"/>
      <path d="M19 37 30 12l13 25h-9l-4-10-3 10Z" fill="#1c40a1"/>
      <path d="M6 26c-3.5-3 2.5-8 14-12s23-5 25-2-6 8-18 12-18 4-21 2Z" stroke="#2ccaea" fill="none" stroke-width="2.6"/>
      <circle cx="39" cy="18.5" r="3" fill="#2285fa"/>
    </svg><b>BA</b><strong>排轴器</strong></a>
    <nav aria-label="主导航">
      <button class="nav-current" data-do="home">${icon('timeline',18)}<span>排轴台</span></button>
      <button data-do="roster">${icon('group',18)}<span>练度库</span>${members.length?'<em>'+members.length+'</em>':''}</button>
      <button data-do="library">${icon('folder',18)}<span>方案库</span></button>
    </nav>
    <div class="nav-tools">
      ${button('help','使用说明','help','ghost header-help',null,'aria-label="使用说明"')}
      ${button('share','分享方案','share','outline share-top',null,'aria-label="分享方案"')}
    </div>
  </div>`
}
function titlebar(){
  $('#titlebar').innerHTML=`<div class="planhead">
    <button class="planname" data-do="rename" title="编辑标题和备注"><h1>${h(plan.title||'未命名轴')}</h1>${icon('edit',16)}</button>
    <div class="save-state">${saved?icon('check',14)+'已保存到本机':'<span class="dot"></span>本机试算'}</div></div>
    <div class="tools">
    <div class="history-tools">${ib('undo','undo','撤销 (Ctrl+Z)',null,'ghost',disabled(!undoStack.length))}${ib('redo','redo','重做 (Ctrl+Shift+Z)',null,'ghost',disabled(!redoStack.length))}</div>
    ${button('new','新建','plus','outline',null,'aria-label="新建方案"')}
    ${button('import','导入','upload','outline',null,'aria-label="导入方案或配置"')}
    ${button('solve','自动找轴','sparkle','primary solve-top')}
    </div>`
}
function foot(){
  $('#footer').innerHTML=`<div class="foot-links"><span>BA 排轴器 · 非官方</span>
    <button data-do="accuracy">计算范围</button>
    <a href="${isLocal?'BinahLab09.html':'/binah/'}" target="_blank" rel="noopener">比纳实验室 ${icon('open',13)}</a>
    ${isLocal?'':'<a href="/" download="BATimeline.html">下载离线版 '+icon('download',13)+'</a>'}
    <a href="${GIT}" target="_blank" rel="noopener">GitHub ${icon('open',13)}</a>
    <button data-do="help">使用说明</button>
  </div><span>本机计算 · 方案不上传</span>`
}
function render(reset=false){
  const left=reset?0:$('#track-scroll')?.scrollLeft??0
  const offset=reset?0:$('#steps-list')?.scrollTop??0
  header(); titlebar(); squad();stageCard(); simulation();sequence();foot()
  document.title=(plan.title||'未命名轴')+' · BA 排轴器'
  const scroll=$('#track-scroll')
  if(scroll)scroll.scrollLeft=left
  const steps=$('#steps-list')
  if(steps)steps.scrollTop=offset
  refreshCursor()
}
on('home',()=>{pane='axis';render();$('#workspace').focus({preventScroll:true});window.scrollTo(0,0)})
on('new',()=>{
  modal('新建方案',`<div class="choice-list">
    <button data-do="blank">${icon('plus',22)}<span><strong>空白编队</strong><small>从练度库选人，或导入自己的角色配置。</small></span>${icon('next')}</button>
    <button data-do="same">${icon('group',22)}<span><strong>沿用当前编队和关卡</strong><small>保留练度和起手牌，重新排轴。</small></span>${icon('next')}</button>
    <button data-do="examples">${icon('folder',22)}<span><strong>从示例开始</strong><small>未花、礼服日奈、控制、蓄积与自定义首领。</small></span>${icon('next')}</button></div>`,
    button('save-as','先把当前轴存入方案库','save','quiet'),'sm','新建后可以撤销')
})
on('blank',()=>setPlan(L.example('empty'),{reset:true,toast:'请选择学生或导入练度'}))
on('same',()=>edit(p=>{p.title=p.stage+' · 新方案';p.steps=[];delete p.goal;delete p.notes},{reset:true}))
on('rename',()=>{
  modal('方案信息',field('title','名称',plan.title,'maxlength="60" autofocus','text')+
   `<label class="field"><span>备注</span><textarea rows="6" name="notes" maxlength="1000">${h(plan.notes)}</textarea></label>`,
   modalButtons('title-apply','保存'),'sm')
})
on('title-apply',()=>{
  const v=formData()
  edit(p=>{p.title=v.title.trim()||'未命名轴';p.notes=v.notes.trim()})
})
on('help',()=>{
  modal('第一次排轴',`<div class="guide">
    <article><b>1</b><div><h3>选择关卡，带上自己的学生</h3><p>点右侧的首领就能换关卡。点「导入」可以粘贴练度、关卡或已保存的整条轴。导入练度后，先确认角色和装备，再放入编队。</p>
    ${button('import','打开导入','upload','outline mini')} ${button('raids','选关卡','target','outline mini')}</div></article>
    <article><b>2</b><div><h3>手排或从自动搜索开始</h3><p>现在的队伍和首领会实时参与计算。选一张手牌追加技能，或在「文字轴」里粘贴顺序。时间是最早触发点，费用未满、正在补牌或动作未结束时会顺延。点开任意一步查看原因。</p>
    ${button('notation','文字轴','text','outline mini')} ${button('solve','自动找轴','sparkle','primary mini')}</div></article>
    <article><b>3</b><div><h3>对比每次命中，再分享</h3><p>拖动时间线的刻度查看当时手牌、费用与血量。打开「伤害分析」看每次 EX 的命中明细。战斗记录还会列出换弹、增益、技能伤害与转场。手动方案可以随时撤销或另存。</p>
    ${button('share','导出与分享','share','outline mini')}</div></article>
  </div>
  ${inlineHelp('计算在这台设备上完成。按 Ctrl / ⌘ + Z 撤销，按 Ctrl / ⌘ + S 另存。清除浏览器数据会移除本机练度与方案。')}
  <p class="subtext">本工具为玩家自制。角色与游戏相关名称归原权利人所有，无官方关联。头像为独立绘制的示意图。</p>`,button('accuracy','计算范围与来源','info','quiet')+button('close','开始排轴','check','primary'))
})
on('accuracy',()=>{
  const bad=allErrors(), warn=allWarnings()
  modal('这条轴算到了什么',`<div class="summary-grid">
   <div><small>出牌合法</small><b>${replay.rows.filter(r=>r.valid&&!battle.blockedCasts.includes(r.i)).length} / ${plan.steps.length}</b></div>
   <div><small>每秒回费</small><b>${fmt(replay.rate,4)}</b></div>
   <div><small>实测命中时序</small><b>${battle.events.filter(v=>v.kind==='damage'&&v.timing==='recording').length} 段</b></div></div>
   ${bad.length?labelSection('要先处理的问题')+messages(bad,'bad'):''}
   ${labelSection('当前模拟的假设')+messages(warn)}
   ${plan.boss?.note?inlineHelp(plan.boss.note):''}
   ${labelSection('编队机制')}
   <div class="details-list">${plan.team.map((m,i)=>!m?'':`<details><summary>${portrait(m)}${h(display(m))}${icon('down')}</summary><p>${h(D.rules[m.id]?.note||'按公开技能效果和面板计算。依赖场上站位、特殊目标的部分可能缺失。')}</p>${messages(D.coverage?.[m.id]?.notes)}${m.id>0?anchor('https://schaledb.com/student/'+Number(m.id),'查学生数据','open','quiet mini'):''}</details>`).join('')}</div>
   ${labelSection('如何解读结果')}
   <p class="prose">按每秒 30 个计算刻度处理扣费，瞬间的命中时刻可能由录像、技能帧或距离估算。多数关卡只计算本体或指定目标。没有可靠时间或站位证据的敌方行动请用关卡事件补充。技能覆盖条按本模型的生效与替换时间绘制。</p>
   <p class="prose">期望模式把命中、会心和稳定值换算成平均伤害。击杀时间取平均伤害首次清空血量的时刻。多次抽样才会得到给定轴在模型内的击杀比例。实际结果还受站位、操作、被击和版本差异影响。</p>
   <div class="flow">${anchor('https://schaledb.com','Schale DB')+anchor('https://bluearchive.wikiru.jp/','日服 Wiki')+anchor(GIT+'/tree/main/studies','七局录像读数')+anchor(GIT+'/tree/main/studio','数据与模型')}</div>`,
   button('close','知道了','check','primary'),'wide','共 '+D.students.length+' 个学生条目 · '+D.raids.length+' 个关卡预设')
})
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-do]')
  if(!b||b.disabled||b.getAttribute('aria-disabled')==='true')return
  if(b.dataset.clickOff){delete b.dataset.clickOff;return}
  const name=b.dataset.do,fn=actions[name]
  if(!fn){notify('当前功能暂不可用',true);return}
  try{const r=fn(b.dataset.v,b,e,name);r?.catch?.(fail)}catch(err){fail(err)}
})
for(const kind of ['input','change'])document.addEventListener(kind,e=>{
  try{for(const hook of hooks[kind])hook(e.target,e)}catch(err){fail(err)}
})
document.addEventListener('keydown',e=>{
  if(dialog.open||e.target.closest('input,textarea,select,[contenteditable]'))return
  if(e.ctrlKey||e.metaKey){
    const k=e.key.toLowerCase()
    if(k==='s'){e.preventDefault();actions['save-as']()}
    if(k==='z'||k==='y'){e.preventDefault();travel(k==='z'&&!e.shiftKey)}
  }
})
async function start(){
  syncPlan();render(true)
  if(location.hash.startsWith('#p='))await loadHash()
}
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#p='))loadHash().catch(fail)})
start().catch(err=>{fail(err);if(!$('#header').innerHTML)$('#workspace').innerHTML=empty('打开方案失败',err.message,button('blank','新建方案','plus','primary'))})
