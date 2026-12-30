let raf=0,speed=1,prevNow=0,scaleSeconds=1,shownSeconds=0,chartWidth=0
let pointer=null
const timeStop=()=>plan.duration
const bar=(t,span=0)=>`left:${100*t/scaleSeconds}%;width:${100*span/scaleSeconds}%`
const absoluteAt=t=>clamp(t,0,scaleSeconds)/scaleSeconds*100+'%'
function overview(){
  const local=Math.max(30,replay.end+6,battle.kill!=null?battle.kill+2:plan.duration)
  return Math.min(plan.duration,Math.ceil(local/(local>120?30:5))*(local>120?30:5))
}
function pulsePath(fee){
  const x=t=>(1000*t/scaleSeconds).toFixed(3)
  let pts=fee?replay.points.map(p=>[p.t, p.cost/replay.cap]):[[0,1],...battle.events.filter(e=>e.kind==='damage'&&e.hp!=null).map(e=>[e.t,e.hp/Math.max(1,plan.boss?.hp||1)])]
  let d='',last=1
  for(const [t,v] of pts){
    const y=(4+(1-clamp(v,0,1))*72).toFixed(2)
    if(t>scaleSeconds)break
    if(fee)d+=(d?'L':'M')+x(t)+' '+y
    else if(d)d+='H'+x(t)+'V'+y
    else d='M0 '+y
    last=y
  }
  const y=fee?(4+72*(1-E.costAt(replay,scaleSeconds)/replay.cap)):last
  return d+'L1000 '+Number(y).toFixed(2)
}
function ticks(){
  const every=[.5,1,2,5,10,15,20,30,60,90,120,180,300,600].find(v=>v*chartWidth/scaleSeconds>=54)||600
  let bars=''
  for(let t=0;t<scaleSeconds-0.01;t+=every/2){
    const major=Math.abs(t/every-Math.round(t/every))<0.00001
    const tick=clockMode==='remain'?plan.duration-t:t
    const text=clockMode==='remain'||scaleSeconds>=100?clock(tick,every<1?1:0):fmt(tick,1)+'s'
    const fits=(scaleSeconds-t)*chartWidth/scaleSeconds>text.length*6.6+6
    bars+=`<div class="gridline ${major?'major':''}" style="left:${absoluteAt(t)}">${major&&fits?'<span>'+text+'</span>':''}</div>`
  }
  return bars
}
function laneBlocks(i){
  const casts=replay.rows.filter(r=>r.valid&&r.actor===i&&r.t<=scaleSeconds)
  const windows=battle.spans.filter(s=>s.actor===i&&s.source==='ex'&&s.i!=null&&s.end>s.start&&s.start<=scaleSeconds)
  for(const e of replay.effects){
    if(e.actor===i&&e.stance&&e.start<=scaleSeconds&&e.end>e.start&&!battle.blockedCasts.includes(e.i)){
      windows.push({...e,label:e.label+(replay.rows[e.i].form?' · 形态 '+replay.rows[e.i].form:'')+'（牌面）'})
    }
  }
  const buffs=new Set()
  let bars=''
  for(const e of replay.stuns[i]||[]){
    if(e.start>=scaleSeconds)continue
    const text=ident(i)+' 受控 · '+clockAt(e.start)+' 至 '+clockAt(e.end)
    bars+=`<span class="loss cc" style="${bar(e.start,Math.min(scaleSeconds,e.end)-e.start)}" data-tip="${h(text)}"></span>`
  }
  if(replay.deadAt[i]!=null&&replay.deadAt[i]<scaleSeconds){
    const t=replay.deadAt[i]
    bars+=`<span class="loss out" style="${bar(t,scaleSeconds-t)}" data-tip="${h(ident(i)+' 退场 · '+clockAt(t))}">退场</span>`
  }
  for(const fx of windows){
    const key=fx.i+'-'+fx.start+'-'+fx.end
    if(buffs.has(key))continue
    buffs.add(key)
    bars+=`<span class="buff" data-tip="${h(fx.label+' · '+clock(fx.start)+' — '+clock(fx.end))}" style="${bar(fx.start,Math.max(0,Math.min(fx.end,scaleSeconds,battle.kill??Infinity)-fx.start))}"></span>`
  }
  const hits=battle.events.filter(e=>e.actor===i&&e.kind==='damage'&&e.t<scaleSeconds&&e.source==='ex')
  for(const hit of hits)bars+=`<i class="hit ${hit.blocked?'blocked':''}" style="left:${absoluteAt(hit.t)}" data-tip="${h(hit.label+' · '+clock(hit.t)+' · '+num(hit.damage))}"></i>`
  return bars+casts.map((r,n)=>{
    const label=ident(i)+' · '+clockAt(r.t)+' · '+fmt(r.cost)+' 费'+(r.target!=null&&r.target!==i?' → '+ident(r.target):'')
    const bad=battle.blockedCasts.includes(r.i),late=battle.kill!=null&&r.t>battle.kill
    const next=casts[n+1],crowded=(next&&next.t-r.t<22*scaleSeconds/chartWidth)
    const alt=casts[n-1]&&r.t-casts[n-1].t<22*scaleSeconds/chartWidth
    return `<button class="cast ${bad?'blocked':''} ${late?'faded':''} ${selected===r.i?'selected':''} ${crowded||alt?'crowd':''}" aria-label="${h('第 '+(r.i+1)+' 步 '+label)}" data-do="focus-step" data-v="${r.i}" data-tip="${h(label)}" style="left:${absoluteAt(r.t)};--shift:${n%2?1:-1}">${r.cost}</button>`
  }).join('')
}
function bossBand(){
  const icons={phase:'P',groggy:'虚',invulnerable:'免',stun:'晕',attack:'击',vulnerable:'伤',cc:'控',shield:'盾',defense:'防',relic:'灯',wave:'波',reflect:'反'}
  let nodes='',lastPos=-50
  const tracks=[]
  for(const e of battle.events){
    if(e.kind==='phase'&&e.phase)tracks.push({t:e.t,s:'P'+e.phase,label:e.label})
    if(e.kind==='groggy')tracks.push({t:e.t,s:'虚',label:e.label})
  }
  for(const e of plan.boss?.events||[]){
    tracks.push({t:e.time,span:e.duration||0,label:e.label||icons[e.kind],s:icons[e.kind]||'·'})
  }
  if(battle.kill!=null)tracks.push({t:battle.kill,s:'击破',label:'预计击破',kill:true})
  if(battle.wipe!=null)tracks.push({t:battle.wipe,s:'全灭',label:'前排全员退场'})
  for(const e of tracks.sort((a,b)=>a.t-b.t)){
    if(e.t>scaleSeconds)continue
    const pos=e.t/scaleSeconds*chartWidth,far=pos>=lastPos+23
    const tooltip=e.label+' · '+clock(e.t)+(e.span?' 持续 '+fmt(e.span)+'s':'')
    nodes+=`<button class="bossmark ${e.kill?'done':''} ${far?'':'crowd'}" data-do="seek" data-v="${e.t}" aria-label="${h(tooltip)}" data-tip="${h(tooltip)}" style="${bar(e.t,e.span)}">${far||e.kill?h(e.s):''}</button>`
    if(far)lastPos=pos
  }
  return nodes||'<span class="no-events">暂无阶段变化</span>'
}
function timeline(){
  const width=Math.max(250,$('#sim').getBoundingClientRect().width)
  const labelW=width<600?78:103
  const available=width-labelW-38
  scaleSeconds=plan.duration
  shownSeconds=zoom?Math.min(plan.duration,zoom):overview()
  chartWidth=Math.max(available,available*scaleSeconds/shownSeconds)
  const feePath=pulsePath(true),hpPath=pulsePath(false)
  return `<div class="axis-tools">
    <div class="flow controls">
     ${ib('reset-player','back','回到开头',null,'ghost')}
     ${ib('play','play','播放时间轴',null,'blueplay')}
     <b id="time-now">${clockAt(cursor)}</b>
     <button class="speed" data-do="speed">${speed}×</button>
    </div>
    <div class="flow scale">${button('clock',clockMode==='remain'?'倒计时':'已过时间','clock','ghost mini')}
    <span class="bar-divider"></span>${ib('zoom-out','minus','缩小时间轴',null,'ghost',disabled(shownSeconds>=plan.duration))}
    <button data-do="zoom-reset" class="zoom-reset" title="适应有效操作时长">${zoom?fmt(shownSeconds,1)+'s':'适应'}</button>
    ${ib('zoom-in','plus','放大时间轴',null,'ghost',disabled(shownSeconds<=5))}</div>
   </div>
   <div class="tracks" style="--legend:${labelW}px">
     <div class="legend"><div class="legend-row rulertext">时间</div>
       <div class="legend-chart"><span class="fee-text">COST <b id="fee-now">0.00</b></span>
       <span class="hp-text">HP <b id="hp-now">100%</b></span></div>
       <div class="legend-row boss-text">${icon('target',15)} 首领</div>
       ${plan.team.map((m,i)=>`<button class="legend-row student-row" data-do="member" data-v="${i}" title="${h(ident(i))}" style="--tone:${colors[i]}">${portrait(m)}<span>${h(shortName(ident(i)))}</span></button>`).join('')}
     </div>
     <div id="track-scroll" tabindex="0" role="region" aria-label="时间轴，点击定位，左右方向键微调">
       <div id="track" style="width:${chartWidth}px">
         <div class="ruler"></div><div class="gridlines">${ticks()}</div>
         <div class="chart">
           <svg viewBox="0 0 1000 80" preserveAspectRatio="none" aria-label="费用与首领血量曲线">
             <defs><linearGradient id="fees" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2676ec" stop-opacity=".24"/><stop offset="100%" stop-color="#2676ec" stop-opacity=".025"/></linearGradient></defs>
             <path d="${feePath}L1000 80H0Z" fill="url(#fees)"/>
             <path d="${feePath}" vector-effect="non-scaling-stroke" stroke="#2974ea" stroke-width="2" fill="none"/>
             <path d="${hpPath}" vector-effect="non-scaling-stroke" stroke="#eb7a6e" stroke-width="1.9" fill="none"/>
           </svg>
         </div>
         <div class="lane boss-lane">${bossBand()}</div>
         ${plan.team.map((m,i)=>`<div class="lane" style="--tone:${colors[i]}">${laneBlocks(i)}</div>`).join('')}
         ${battle.kill!=null?`<div class="after-kill" style="left:${absoluteAt(battle.kill)}"></div>`:''}
         <div id="playhead" style="left:${absoluteAt(cursor)}"><span></span></div>
       </div>
     </div>
   </div>
   <div class="axis-caption">
    <div><i class="dot-skill">3</i> EX 费用 <i class="dot-span"></i> 效果持续 <i class="dot-hit"></i> 命中</div>
    <span id="hand-at"></span>
   </div>`
}
function simulation(){
  const issues=allErrors(),tabs={axis:'时间轴',damage:'伤害分析',events:'战斗记录'}
  $('#sim').innerHTML=`<div class="sim-head">
    <div class="tabs">${Object.entries(tabs).map(([k,v])=>`<button data-do="pane" data-v="${k}" class="${pane===k?'active':''}">${h(v)}</button>`).join('')}</div>
    <div class="tools">${button('accuracy',issues.length?issues.length+' 处冲突':'计算说明',issues.length?'alert':'info','mini '+(issues.length?'warn':'ghost clear'))}${ib('settings','gear','模拟设置',null,'ghost')}</div></div>
    <div id="surface">${pane==='axis'?timeline():pane==='damage'?damageView():eventView()}</div>`
}
function revealRow(i,center=true){
  const row=$('#row-'+i),box=$('#steps-list')
  if(row&&box){
    const b=box.getBoundingClientRect(),r=row.getBoundingClientRect()
    if(r.top<b.top||r.bottom>b.bottom)box.scrollTop+=r.top-b.top-(center?(b.height-r.height)*0.5:b.height-r.height)
  }
  const s=$('#track-scroll')
  if(s){
    const x=cursor/scaleSeconds*chartWidth
    if(x<s.scrollLeft+5||x>s.scrollLeft+s.clientWidth-18)s.scrollLeft=Math.max(0,x-s.clientWidth*(center?.45:.15))
  }
}
let lastHand=''
function refreshCursor(autoFollow=false){
  const time=$('#time-now')
  if(!time)return
  time.textContent=clockAt(cursor)
  $('#playhead').style.left=absoluteAt(cursor)
  $('#fee-now').textContent=(E.costAt(replay,cursor)??0).toFixed(2)
  $('#hp-now').textContent=pct(remaining(cursor)/Math.max(1,plan.boss?.hp||1),0)
  const r=firstRowAt(cursor)
  const hands=E.handAt(replay,cursor)
  const key=hands.map(c=>ident(c.actor)+(c.waiting?'（补牌中）':'')).join(' · ')
  const beyond=cursor>(battle.kill??battle.wipe??plan.duration)
  const label=beyond?'战斗结束 · 费用为后续计划':key?'手牌　'+key:''
  if(lastHand!==label||!$('#hand-at').textContent){
    $('#hand-at').textContent=label
    $('#hand-at').title=label
    lastHand=label
  }
  if(autoFollow){
    let i=r?.i??-1
    if(selected!==i){
      selected=i
      for(const el of $$('.step-row,.cast'))el.classList.toggle('selected',Number(el.dataset.v)===i)
    }
    revealRow(i,false)
  }
}
function seek(t,follow=true){
  cursor=clamp(t,0,timeStop())
  refreshCursor(follow)
}
function stopPlayback(){
  if(raf)cancelAnimationFrame(raf)
  raf=0
  const b=$('[data-do="play"]')
  if(b){b.innerHTML=icon('play');b.title='播放时间轴';b.setAttribute('aria-label',b.title)}
}
function advanceFrame(now){
  if(!raf)return
  seek(cursor+Math.min(.2,(now-prevNow)/1000)*speed)
  prevNow=now
  if(cursor>=(battle.kill??battle.wipe??timeStop())){
    seek(battle.kill??battle.wipe??timeStop())
    stopPlayback();return
  }
  raf=requestAnimationFrame(advanceFrame)
}
on('play',(v,b)=>{
  if(raf){stopPlayback();return}
  if(cursor>=(battle.kill??battle.wipe??timeStop())-.001)seek(0)
  b.innerHTML=icon('pause');b.title='暂停播放';b.setAttribute('aria-label',b.title)
  prevNow=performance.now()
  raf=requestAnimationFrame(advanceFrame)
})
on('reset-player',()=>{stopPlayback();seek(0)})
on('speed',(v,b)=>{speed=({1:2,2:4,4:8,8:.5,.5:1})[speed];b.textContent=speed+'×'})
on('pane',v=>{stopPlayback();pane=v;simulation();refreshCursor();revealRow(selected)})
on('zoom-in zoom-out zoom-reset',(v,b,e,key)=>{
  zoom=key==='zoom-reset'?0:clamp(key==='zoom-in'?shownSeconds/2:shownSeconds*2,5,plan.duration)
  simulation();refreshCursor();revealRow(selected)
})
on('seek',v=>{stopPlayback();if(pane!=='axis'){pane='axis';simulation()};seek(+v)})
function timeFromX(x,track){
  const rect=track.getBoundingClientRect()
  return Math.floor(clamp((x-rect.left)/rect.width,0,1)*scaleSeconds*30+0.5)/30
}
function showTip(s,e){
  const t=$('#hint')
  t.textContent=s;t.hidden=false
  const r=t.getBoundingClientRect()
  t.style.left=clamp(e.clientX-r.width/2,8,window.innerWidth-r.width-8)+'px'
  t.style.top=(e.clientY<r.height+22?e.clientY+24:e.clientY-r.height-12)+'px'
}
function hideTip(){$('#hint').hidden=true}
document.addEventListener('pointerdown',e=>{
  const track=e.target.closest('#track')
  if(!track||e.button!==0||e.target.closest('.bossmark'))return
  const cast=e.target.closest('.cast')
  if(e.pointerType!=='mouse'&&!cast&&!e.target.closest('.ruler,.chart'))return
  stopPlayback()
  pointer={x:e.clientX,track,cast,t:cursor,id:e.pointerId,moved:false}
  ;(cast||track).setPointerCapture(e.pointerId)
  if(!cast)seek(timeFromX(e.clientX,track))
})
document.addEventListener('pointermove',e=>{
  if(pointer){
    const {track,cast,x}=pointer
    if(e.pointerId!==pointer.id)return
    if(Math.abs(e.clientX-x)>4)pointer.moved=true
    const t=timeFromX(e.clientX,track)
    if(!cast)seek(t)
    else if(pointer.moved){cast.style.left=absoluteAt(t);showTip('最早于 '+clockAt(t)+' 释放',e)}
    return
  }
  if(dialog.open||e.pointerType!=='mouse')return hideTip()
  const tip=e.target.closest('[data-tip]')
  if(tip)return showTip(tip.dataset.tip,e)
  const el=e.target.closest('#track')
  if(el){const t=timeFromX(e.clientX,el);showTip(clockAt(t)+'  ·  '+fmt(E.costAt(replay,t))+' 费  ·  HP '+num(remaining(t)),e)}
  else hideTip()
})
document.addEventListener('pointerup',e=>{
  if(!pointer||e.pointerId!==pointer.id)return
  const {cast,track,moved}=pointer
  pointer=null;hideTip()
  if(!cast||!moved)return
  const t=timeFromX(e.clientX,track),i=Number(cast.dataset.v)
  cast.dataset.clickOff=1
  edit(p=>{p.steps[i].time=t},{focus:i,toast:'已调整第 '+(i+1)+' 步的最早释放时间'})
})
document.addEventListener('pointercancel',()=>{if(pointer?.cast)simulation();pointer=null;hideTip()})
document.addEventListener('scroll',hideTip,true)
document.addEventListener('pointerleave',hideTip)
document.addEventListener('keydown',e=>{
  if(e.target.id!=='track-scroll'||!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault();stopPlayback()
  seek(cursor+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1/30:1))
})
let redraw
window.addEventListener('resize',()=>{
  clearTimeout(redraw)
  redraw=setTimeout(()=>{if(pane==='axis'){stopPlayback();simulation();refreshCursor();revealRow(selected)}},80)
})
