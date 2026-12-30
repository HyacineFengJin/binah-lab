// The first six-run grid and search worker never read these new observations.
// Keep the earliest fee-only replay fixed while allowing alternate payments.
function holdout9() {
 const s=records9.holdout, ref=L.defaults('yeming'), o=observations.yeming
 const clips=records9.bursts.filter(d=>d.run==='yeming')
 const url=(v,text)=>'<a target="_blank" rel="noopener" href="'+videoUrl9(v,'yeming')+'">'+text+' ↗</a>'
 const btn=(tab,serial,text)=>'<button class="soft" data-case="yeming" data-target="'+tab+'" data-seq="'+serial+'">'+text+'</button>'
 const count=(k,n)=>k+' / '+n
 const band=([a,z])=>a===z?String(a):a+' – '+z
 const fixed=s.fixed
 const hint=s.rounds.flatMap(q=>q.correction.map(p=>'第 '+q.serial+' 发第 '+p+' 段'))
 const fail=s.rounds.flatMap(q=>q.amountFail.map(p=>'第 '+q.serial+' 发第 '+p+' 段'))
 const intro='<div class="row"><h3>夜明绘师 · 先定段距，再看新片</h3><button id="extra7Csv">导出 18 组扣费对照</button></div>'+
  '<p>前六局的 11 段延迟和辅助生效时间已固定。这局用 '+url(108,'片尾五人面板')+' 和简介中的羁绊 50。借来的未花攻击、装备、专武未显示，主检验取 5,669 攻击、专三、T777。选片时已知道结算和最后一击。此表与六局汇总分开，当前方案不会改动这里的基准。</p>'+
  grid9([['最早组合 · 严格入窗',count(fixed.strict,33)],['允许前后一刻',count(fixed.one,33)],['可读金额在范围内',count(fixed.inside,fixed.read)],['录像末模型余血',fmt(s.end.h)]])+
  '<p>画面在 '+sec9(o.duration)+' 秒结束。模型末发尾击在 '+sec9(s.end.best.t/30)+' 秒，期望击杀要到 <b>'+sec9(fixed.kill/30)+' 秒</b>，晚 '+s.end.delta.toFixed(3)+' 秒。只把末击提高到模型上限，仍剩 '+fmt(s.end.best.left)+'。</p>'+
  table(['未花 EX','扣费窗 · 秒','采用秒','时刻入窗','可拆金额相容','全发有效上界','核对'],s.rounds.map((r,i)=>[
    url(clips[i].hits[0][0],'第 '+r.serial+' 发'),
    span9(clips[i].cast[1],clips[i].cast[3]),sec9(fixed.paid[i]/30),count(r.strict,11),count(r.inside,r.known),fmt(r.cap),btn('hits',r.serial,'看 11 段')
  ]))+
  '<p>'+(hint.length?'落在时间窗外的只有 '+hint.join('、')+'。':'最早组合的落点都与观测相容。')+(fail.length?'金额超界的有 '+fail.join('、')+'。':'所有能拆分的金额均在主检验的命中范围内。')+'混伤只作上界。第二发尾击从 1,027,744 扣去 2,083 拆得 1,025,661。第三发尾击大字为 724,715，但最多计入 720,068。</p>'+
  '<div class="tools">'+btn('swap',1,'看 11 笔扣费')+btn('panels',1,'练度与分伤')+btn('extra',1,'陨石和蓝盾')+btn('late',1,'为什么收不掉')+'</div>'
 const comparison='<h3>扣费窗不只一种解</h3>'+
  '<p>'+s.fees+' 次读费和 49 次整手用于筛选，给出 '+s.options+' 组合法支付，含 '+s.unique+' 种未花出手组合。主检验取最早一组。下表同时保留最差与最佳结果。每一发只允许一个共同的支付时刻。</p>'+
  table(['段距与装备','最早 · 严格','全部组合 · 严格','允许一刻','最早 · 金额相容','33 段全中组合'],s.brief.map(q=>{
    let r=[{'126':'126 刻 · T777','125':'125 刻 · T777','08':'08 等间隔 · T777','T877':'126 刻 · T877 跨版本'}[q.code],count(q.front.strict,33),band(q.strict),band(q.one),count(q.front.inside,q.front.read),count(q.strictAll,s.options)]
    r.hot=q.code==='126';return r
  }))+
  '<p>各组合共享相同读数，组合数不表示概率。第 1 发尾击实测在 (33.334, 33.400]，用 126 刻得到 33.433 秒，改成 125 刻落在 33.400 秒。两种方案的终盘剩血相同。</p><p>首发第 3 段全队合计 45,664。若把首发从第 877 刻推到 878，按固定日鞠延迟，未花若命中至少 57,525，超过整窗。试把下方首发时间改为 29.267 秒看差异。这项检查依赖命中、延迟及同刻结算次序。</p><p>按<a target="_blank" rel="noopener" href="https://forum.nexon.com/bluearchiveTW/board_view?board=3352&amp;thread=2285700">9 月 26 日更新公告</a>，这局 9 月 20 日的国际服装备上限仍为 T7。只作跨版本测试，改用满级 T8 帽时第三发第 2 段下界为 59,142，略高于 '+url(87,'实读 58,993')+'。这个差距依赖支援、练度与取整假设，无法据此认定帽子等级。</p>'
 const picker=(id,label,index)=>'<label>'+label+'<select id="'+id+'">'+[...new Set(s.times.map(r=>r[index]))].map(t=>'<option value="'+t+'">'+sec9(t/30)+' 秒 · '+t+' 刻</option>').join('')+'</select></label>'
 const lab='<div class="highlight9"><h3>试一组合法时刻</h3><div class="tools trial7">'+picker('yFirst','首发',2)+picker('yAkane','第二次茜',9)+picker('yThird','第三发',10)+
  '<label>尾击延迟<select id="yTail"><option value="126">126 刻</option><option value="125">125 刻</option></select></label>'+
  '<label>未花装备<select id="yGear"><option value="7">T777</option><option value="8">T877 跨版本</option></select></label></div><div id="yPreview"></div>'+
  '<div class="tools"><button class="soft" id="yLoad">载入这套输入</button><button id="yReset">恢复最早组合</button></div><p>选择只影响此处的试算。载入后可在排轴器继续修改或撤回。</p></div>'
 const end='<h3>扣费和画面补牌有时差</h3><p>第一轮 '+url(53,'29.634 秒')+' 左槽还是空的，费用从 4 到 1。第二轮 '+url(76,'53.300 秒')+' 同一槽仍为空，费用从 5 到 2，53.434 秒才认出日鞠。按后续三张牌，第二轮未花和日鞠相隔 9 刻。统一的同槽等待取 0～9 刻都能解释本局，取 10 刻会错过第二轮。两次连按都涉及 AUTO。</p><p>回费速率固定为每秒 0.5052。将开费从 2.000 秒提前到 1.967 秒，在 27.700、43.567、53.434 秒都会多算 1 费。若计时器与费用画面存在一刻错位，结论会变弱。</p>'
 $('scopeBody').innerHTML=intro+comparison+lab+end
 const report=(times,tail,hat)=>{
  let probe=structuredClone(hat===8?scenarios(L,'yeming')[1].c:ref)
  const ops=L.parse(probe).map((a,i)=>({...a,t:times[i]}))
  probe.plan=L.print(probe,ops)
  if(tail===125){probe.cadence='custom';probe.offsets=probe.offsets.replace(/126$/,'125')}
  const b=L.compile(probe)
  const shots=clips.map(d=>compareVolley(L,b,d))
  const all=shots.flatMap(d=>d.rows)
  return {probe,b,shots,all,strict:all.filter(q=>q.timing).length,inRange:all.filter(q=>q.inside).length,one:shots.reduce((n,q)=>n+fitStats(q).one,0),end:endAudit(L,b,o)}
 }
 let trial
 const refresh=()=>{
  const a=s.times.find(t=>t[2]===+$('yFirst').value&&t[9]===+$('yAkane').value&&t[10]===+$('yThird').value)
  if(!a){$('yPreview').textContent='此组合没有通过费用与手牌核对。';$('yLoad').disabled=true;return}
  $('yLoad').disabled=false
  trial=report(a,+$('yTail').value,+$('yGear').value)
  const misses=trial.all.flatMap((e,i)=>e.timing&&e.inside!==false?[]:['第 '+(Math.floor(i/11)+1)+' 发第 '+e.part+' 段'+(!e.timing?'时间窗外':'')+(e.inside===false?'金额超界':'')])
  const mixed=trial.all.flatMap((e,i)=>e.k==='mix' && e.low>e.drop?['第 '+(Math.floor(i/11)+1)+' 发第 '+e.part+' 段最低 '+fmt(e.low)+' 超过全队合计 '+fmt(e.drop)]:[])
  $('yPreview').innerHTML=grid9([['严格入窗',count(trial.strict,33)],['金额相容',count(trial.inRange,fixed.read)],['同期余血',fmt(trial.end.h)],['期望击杀',sec9(trial.b.kill/30)+' 秒']])+
   (mixed.length?'<p class="warn">假设命中时，'+mixed.join('、')+'。</p>':'')+
   '<p>'+(misses.length?misses.join('、')+'。':'时间和可拆金额均相容。')+'允许一刻时 '+trial.one+' / 33 段入窗。</p>'
 }
 const controls=['yFirst','yAkane','yThird','yTail','yGear'].map($)
 controls.forEach(e=>e.onchange=refresh)
 $('yReset').onclick=()=>{controls.forEach(e=>e.selectedIndex=0);refresh()}
 $('yLoad').onclick=()=>{
  valid(trial.probe);saveUndo();benchmark=null;c=structuredClone(trial.probe);scoreRun=c.id;shotChoice=1;activePart=0;lens='hits';$('keep').value=0;fill()
  run('已载入夜明绘师的试算组合。可撤回。');$('tabs').scrollIntoView({block:'start'})
 }
 $('extra7Csv').onclick=()=>csvFile('夜明绘师-合法支付组合.csv',[
  ['组合',...L.parse(ref).map((a,i)=>'第'+(i+1)+'步'+L.places.field[a.x]+'刻'),'严格入窗','放宽一刻','可读金额相容','可读段数','同期余血','期望击杀秒','尾击延迟刻','装备','低于单击下限的混伤窗数'],
  ...s.times.map((ticks,i)=>{const u=report(ticks,126,7);return [i+1,...ticks,u.strict,u.one,u.inRange,fixed.read,u.end.h,sec9(u.b.kill/30),126,'T777',u.all.filter(e=>e.k==='mix'&&e.low>e.drop).length]})
 ])
 refresh()
}
