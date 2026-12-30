const videoCases=globalThis.BAReadings,night=videoCases.find(v=>v.name==='yeming')
const isYeming=()=>BAEvidence.match(plan,night)
let reference=null,reportTab='damage'
function testCount(xs,key){
  return xs.filter(x=>x[key]).length+' / '+xs.filter(x=>x[key]!=null).length
}
function videoHits(report,f){
  const {checks}=report
  const strict=checks.filter(x=>x.matched).length,ok=checks.filter(x=>x.inside).length
  return `<div class="summary-grid">
    <div><small>命中时间入窗</small><b>${strict} / ${checks.length}</b></div>
    <div><small>相差一刻以内</small><b>${checks.filter(x=>Math.abs(x.ticks)<=1).length} / ${checks.length}</b></div>
    <div><small>读数在伤害范围内</small><b>${ok} / ${checks.filter(x=>x.amount!=null).length}</b></div></div>
    <div class="table-box readings"><table><thead><tr><th>轮 · 段</th><th>录像命中窗</th><th>回放时刻</th>
     <th class="right">实读伤害</th><th class="right">回放扣血</th><th class="right">实血下的范围</th><th class="right">实读段前 HP</th><th class="right">回放段前 HP</th></tr></thead><tbody>
    ${checks.map(x=>`<tr class="${x.part===11?'finisher':''}">
       <td>${x.serial} · ${x.part}</td><td>${fmt(x.left,3)} – ${fmt(x.right,3)}</td>
       <td>${x.e?fmt(x.e.t,3)+(x.matched?'':flag((x.ticks>0?'+':'')+x.ticks+'刻','bad')):'未命中'}</td>
       <td class="right">${x.amount==null?'混合':num(x.amount)}</td><td class="right">${num(x.e?.damage)}</td>
       <td class="right ${x.inside===false?'mismatch':''}">${x.e?num(x.min)+' – '+num(x.max):'—'}</td>
       <td class="right">${num(x.hp)}</td><td class="right">${num(x.e?.hpBefore)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="prose">每刻 1/30 秒。录像按前一帧之后到后一帧为观测窗。混合掉血不强行拆分。回放扣血按模拟生命连续推算，右侧范围单独代入录像读到的段前生命，检查当时的倍率。末击还可能包含溢出伤害。</div>`
}
function videoHand(report,f){
  const {hands,replay:r,plan:p}=report
  const show=s=>s?Array.from(s,i=>ident(+i,p)).join(' / '):'—'
  const delayed=r.rows.filter((r,i)=>Math.abs(r.t*30-f.casts[i][2])>.01)
  return `<div class="summary-grid">
    <div><small>费用整数吻合</small><b>${testCount(hands,'costOK')}</b></div>
    <div><small>三张手牌吻合</small><b>${testCount(hands,'handOK')}</b></div>
    <div><small>按推定时刻施放</small><b>${r.rows.length-delayed.length} / ${r.rows.length}</b></div></div>
    <div class="flow"><b>推定牌序</b><span>${h(p.deck.map(i=>ident(i,p)).join(' → '))}</span></div>
    <div class="table-box readings"><table><thead><tr><th>视频秒</th><th>经过</th><th>画面费</th><th>回放费</th><th>画面手牌</th><th>逻辑手牌</th><th>画面记录</th></tr></thead>
     <tbody>${hands.map(x=>`<tr><td><a href="${h(f.video+'?t='+Math.floor(x.video))}" target="_blank" rel="noopener">${fmt(x.video,3)}</a></td><td>${fmt(x.t,3)}</td>
        <td>${x.cost??'—'}</td><td class="${x.costOK===false?'mismatch':''}">${fmt(x.simCost,3)}</td>
        <td>${h(show(x.hand))}</td><td class="${x.handOK===false?'mismatch':''}">${h(show(x.simHand))}</td><td>${h(x.note)}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="prose">只比较清晰可读的整数费用和三张完整手牌。逻辑手牌按支付后的牌序记录，补位卡仍要等待可用时刻。卡槽动画可能滞后，AUTO 还能在画面显示 EMPTY 时扣费。可点击视频秒跳转核对。</div>
    ${delayed.length?messages(delayed.map(x=>'第 '+(x.i+1)+' 步比推定时刻晚 '+fmt(x.late,3)+' 秒。'+x.hold),'warn'):''}`
}
function videoEnd(report,f){
  const {battle:b,plan:p,totals}=report
  const after=b.events.filter(e=>e.kind==='damage'&&e.t>f.goal+1e-7)
  const last=b.events.filter(e=>e.source==='ex'&&e.actor===1&&e.kind==='damage').at(-1)
  const tail=unique(after.map(e=>e.source)).map(k=>sourceTitle(k)+' '+num(sumHit(after.filter(e=>e.source===k)))).join('、')
  const gap=b.kill!=null?b.kill-f.goal:null
  const cmp=gap==null?'回放未击杀':(gap>=0?'慢 ':'快 ')+fmt(Math.abs(gap),3)+' 秒'
  const letter=f.totals?`<div class="table-box"><table><thead><tr><th>学生</th><th>试算攻击</th><th>录像结算</th><th>录像结束时的模拟伤害</th><th>差值</th></tr></thead><tbody>${p.team.map((m,i)=>`<tr>
    <td>${h(display(m))}</td><td>${num(BAStats.calc(m,D).attack)}</td><td>${num(f.totals[i])}</td>
    <td>${num(totals[i])}</td><td>${deltaStr(totals[i]-f.totals[i])}</td></tr>`).join('')}</tbody></table></div>`:inlineHelp('本局没有可核对的结算分项。')
  return `<div class="summary-grid"><div><small>录像结束</small><b>${fmt(f.goal,3)} 秒</b></div>
   <div><small>同时刻模拟余血</small><b>${num(Math.max(0,p.boss.hp-totals.reduce((a,n)=>a+n,0)))}</b></div>
   <div><small>${b.mode==='sample'?'本轮抽样':'期望回放'} · ${cmp}</small><b>${outcome(b)}</b></div></div>
   ${last?inlineHelp('未花最后一段在 '+fmt(last.t,3)+' 秒落地，造成 '+num(last.damage)+' 伤害，剩余 '+num(last.hp)+' HP。'+(after.length?'录像结束后的伤害由这些来源补足。'+tail+'。':'')):''}
   ${letter}
   <p class="prose">实战只提供一次结果，期望伤害会平滑每段波动。某次末击没清空生命，可能还要等下一轮攻击。试算攻击为支援加成前的面板，部分数值来自推定。</p>`
}
function videoCompare(f=night,tab='damage'){
  reference=f
  reportTab=tab
  const same=BAEvidence.match(plan,f)
  const report=BAEvidence.readings(f,same?plan:undefined)
  const options=videoCases.map(v=>opt(v.name,v.label,v.name===f.name)).join('')
  const body=tab==='end'?videoEnd(report,f):tab==='hand'?videoHand(report,f):videoHits(report,f)
  modal('实战录像复核',`<div class="flow">
      <select id="ref-video" class="flex-fill" aria-label="选择录像">${options}</select>
      ${anchor(f.video,'观看实战','open','outline mini')}
      ${anchor(GIT+'/blob/main/studio/combat/VALIDATION.md','验证说明','open','quiet mini')}</div>
    <div class="ref-note">${h(f.note)} <b>${same?'以当前方案回放。':'以该局参考方案回放，未修改当前方案。'}</b></div>
    ${segmented({damage:'未花逐段',hand:'扣费与补牌',end:'击杀时间差'},tab,'ref-tab','stretch')}
    ${body}`,
    button('close','关闭','','quiet')+button('ref-use',same?'还原此示例':'载入参考方案','timeline','primary',f.name),'xl','七局旧比纳 · 牌序与部分参数由录像拟合，仅用于回归检查')
}
on('check-video',()=>videoCompare(videoCases.find(v=>BAEvidence.match(plan,v))||night))
on('ref-tab',v=>videoCompare(reference,v))
listen('change',el=>{if(el.id==='ref-video')videoCompare(videoCases.find(v=>v.name===el.value),reportTab)})
on('ref-use',v=>setPlan(BAEvidence.example(videoCases.find(f=>f.name===v)),{reset:true,toast:'已载入参考方案，录像未知项含假设'}))
