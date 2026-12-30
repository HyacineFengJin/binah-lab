// Read-only projections of the record book. No observations are sent to build().
function useVariant9(i) {
  const v = scenarios(L, c.id)[i]
  if (!v) return
  try {
    valid(v.c)
    L.compile(v.c)
    saveUndo()
    benchmark = null
    c = structuredClone(v.c)
    fill()
    run('已载入「' + v.name + '」。可撤回。')
  } catch (err) {
    status(err.message, true)
  }
}
function choice9() {
  const menu = scenarios(L, c.id)
  const i = menu.findIndex((v) => v.recommended)
  if (i < 0) return ''
  const v = menu[i]
  return JSON.stringify(v.c) === JSON.stringify(c)
    ? '<span class="ok">已按「' + v.name + '」复核</span>'
    : '<button class="soft" data-scenario="' + i + '">载入复核方案 · ' + v.name + '</button>'
}
function swapPeriods9(data) {
  const tally = traceReview(L, LIVE, data)
  const v = castReview(L, LIVE, records9.swaps[c.id])
  if (!v.length) return ''
  const ready = v.filter((x) => x.early)
  const n = v.filter((x) => x.inside !== null).length
  const slots = ['', '左', '中', '右']
  const secBand = (a, b) => (a == null || b == null ? '—' : a === b ? sec9(a / 30) : span9(a / 30, b / 30))
  const bars = (a, b, early = false) => {
    if (a == null || b == null) return '—'
    const left = Math.min(99, (100 * a) / 45),
      width = Math.max(1, Math.min(100, (100 * b) / 45) - left)
    return (
      '<div class="axis9 ' +
      (early ? 'early9' : '') +
      '" title="' +
      a +
      ' 至 ' +
      b +
      ' 刻"><i style="left:' +
      left +
      '%;width:' +
      width +
      '%"></i>' +
      (b > 45 ? '<b>›</b>' : '') +
      '</div>'
    )
  }
  const hasEarly = ready.length
    ? '<p><b>同一槽位有 ' +
      ready.length +
      ' 步在新牌能看清前已经再次扣费。</b>橙色标出这些情况，卡的归属结合后续手牌推断。连按或 AUTO 时，画面可能还在播放上一张牌的动画。</p>'
    : ''
  let html = grid9([
    ['去重后的费用读数', tally.n + ' 个'],
    ['当前费用相符', tally.ok + ' / ' + tally.compared],
    ['同卡同槽扣费在窗内', n ? v.filter((q) => q.inside).length + ' / ' + n : '—'],
    ['当前同槽等待', sec9(LIVE.p.refill / 30) + ' 秒'],
  ])
  html +=
    '<div class="row"><h3>从这步扣费到看清新牌</h3>' +
    choice9() +
    '</div>' +
    hasEarly +
    '<p>图中短线为可能的显示延时，刻度从 0 到 1.5 秒，超出部分见数字。时间按游戏倒计时计算。空白栏表示缺读数。改过牌序后只比对相同步数、槽位和换牌的操作。</p>' +
    table(
      [
        '步',
        '槽与换牌',
        '实测扣费窗',
        '当前出手',
        '费条',
        '见空槽秒',
        '新牌已见秒',
        '可辨延时 · 秒',
        '0　　　　0.75　　　　1.5',
        '同槽再付 · 秒',
        '原片',
      ],
      v.map((x) => {
        const short = (x.c0 ?? '?') + ' → ' + (x.c1 ?? '?')
        const tick = x.sim == null ? '—' : jump(x.sim, sec9(x.sim / 30)) + (x.inside ? '' : ' ◇')
        const line = [
          x.step,
          slots[x.slot] + ' · ' + x.old + ' → ' + x.newCard,
          span9(x.t0, x.t1),
          tick,
          short,
          sec9(x.emptyStart),
          sec9(x.newAt),
          secBand(x.lo, x.hi),
          bars(x.lo, x.hi, x.early),
          x.reused
            ? '<span class="' + (x.early ? 'warn' : '') + '">' + secBand(...x.reused) + '</span>'
            : '—',
          link9(x.v0),
        ]
        line.hot = x.early
        return line
      }),
    ) +
    '<details class="explain9"><summary>费用归属和时间误差</summary><p>每个扣费时刻在最后未变画面之后、首个已变画面之前或同刻。按 30 刻取整，同槽再付只列下次观测时正好使用此补入卡的情况。◇ 表示当前出手在窗外。同一游戏时刻可能有多个槽位读数，上方费用只算一次。</p>' +
    table(
      ['步', '判断', '旧卡末见', '空槽末见', '卡面已见', '读帧备注'],
      v.map((x) => [
        x.step,
        x.kind,
        sec9(x.oldLast),
        sec9(x.emptyLast),
        sec9(x.newAt),
        '<div class="cell9">' + x.note + '</div>',
      ]),
    ) +
    '</details>'
  return html
}
function extra9(o, info) {
  const x = extraReview(L, LIVE, records9.extra[c.id])
  const rows = x.map((a) => {
    const mark = ['mark', 'markEnd', 'critEnd', 'akane'].includes(a.type),
      flat = a.type.startsWith('flat'),
      signal = mark || a.type === 'banner' || flat
    const label = mark
      ? '第 ' +
        a.no +
        ' 次 · ' +
        { mark: '真纪标记', markEnd: '真纪标记结束', akane: '茜降防', critEnd: '亚子暴伤结束（候选）' }[
          a.type
        ]
      : a.type === 'banner'
        ? '普通技能 ' + a.no + ' · 提示'
        : flat
          ? (a.type === 'flat' ? '普攻' : '普通技能') + ' ' + a.no + ' · 血量未动'
          : a.type.startsWith('aa')
            ? '普攻 ' + a.no + ' · 第 ' + a.type[2] + ' 枪'
            : '普通技能 ' + a.no + ' · ' + (a.type === 'meteor' ? '陨石' : '第 ' + a.type[2] + ' 枪')
    const value =
      a.when == null
        ? flat && a.inside === true
          ? '无后续命中'
          : (a.type.startsWith('aa') && c.mikaMotion !== 'split') ||
              (a.type.startsWith('ns') && c.mikaMotion === 'packet')
            ? '整轮合并'
            : '未排入'
        : jump(a.when, sec9(a.when / 30))
    const r = [
      label,
      span9(a.t0, a.t1),
      value,
      a.inside == null
        ? '—'
        : a.inside
          ? '<b class="ok">相符</b>'
          : flat
            ? '<b class="warn">多排了枪</b>'
            : '<b class="warn">窗外</b>',
      signal ? '—' : a.raw == null ? '≤ ' + fmt(a.drop) : fmt(a.raw),
      num9(a.dealt),
      a.low == null
        ? '—'
        : fmt(a.low) + ' – ' + fmt(a.high) + (a.amountOk === false ? '<br><b class="warn">超出范围</b>' : ''),
      link9(a.v0),
      '<div class="cell9">' + a.note + '</div>',
    ]
    r.hot = a.inside === true && a.amountOk !== false
    return r
  })
  const checked = x.filter((a) => a.inside != null),
    sums = x.filter((a) => a.amountOk != null)
  const k = scenarios(L, c.id).findIndex(
    (v) =>
      v.name ===
      (c.id === 'field' ? '逐枪和两次实读标记' : c.id === 'otogi' ? '专三 · 六人面板' : '普攻逐枪'),
  )
  let html =
    '<div class="row"><h3>未花 EX 之外的关键动作</h3>' +
    (k >= 0 ? '<button data-scenario="' + k + '" class="soft">按未花五枪复核</button>' : choice9()) +
    '</div>' +
    grid9([
      ['时刻或空档相符', checked.filter((a) => a.inside).length + ' / ' + checked.length],
      ['可读金额相容', sums.filter((a) => a.amountOk).length + ' / ' + sums.length],
      ['未排入或整轮合并', x.length - checked.length],
      ['给出窗口总数', x.length],
    ]) +
    '<p>陨石来自每第三次「星之呼唤」。没有独立飘字时只列全队掉血上限。标记窗口按蓝盾图标的变化读取。普通技能起手按横幅读取，两种提示和技能实际生效可能有延迟。</p>' +
    (c.id === 'field'
      ? '<p>两轮普攻均有五笔。第 10 轮共 76,903，第 15 轮共 81,737。第 14 轮附近仅见 3,061，随后半秒没有继续掉血。这笔归属按枪口和时刻推断。按 53.033 秒第二次标记，单枪至少 4,505。对照图标取 53.800 秒，范围改为 2,860–4,212。上述金额按复核版 T777 情景。</p>'
      : '') +
    (c.id === 'otogi'
      ? '<p>第二次星之呼唤首枪 35,192 后，蓝盾在 42.200 至 42.234 秒从双层变单层。若按原冷却，后两枪至少 34,318 和 34,328。按图标取第一轮标记 27.233 秒，后两枪 28,366 和 26,725 都在范围内。第二次蓝盾叠层另在 53.500 秒，直接从首轮加 25 秒会漏掉第三发尾击。</p><p>逐枪复核时第 15 轮有四个普攻候选落点晚一刻。真纪也在开枪，归属仍需复核。第二次标记结束早于图标掉层 1～2 刻。</p>'
      : '') +
    (c.id==='yeming'?'<p>首轮双盾在 31.034～31.067 秒出现，模型的茜降防落在窗内。第二次叠盾直到 53.800～53.834 秒才见，固定间隔模型偏早。蓝盾在末击前 67.534 秒仍为两层，随后随血条消失。</p>':'')+
    (c.mikaMotion === 'split'
      ? '<p>普攻从本轮动作开始算，在 13、16、19、22、25 刻分别命中。普通技能取 50、54、59 刻。模型分别提前 5 和 8 刻判断子弹是否已经发出。后续 EX 可以截掉余弹。空档仍可能包含未命中。</p>'
      : '') +
    table(
      ['动作', '录像窗口 · 秒', '模型秒', '时刻', '实读', '回放期望', '命中范围', '视频秒', '依据'],
      rows,
    ) +
    '<p>可以在「战斗参数」切换未花普攻排法，或在「情景对比」切换普攻和标记假设。按普攻轮次排程时，EX 插入时刻可能改变是否计入上一轮普攻。录像时刻仅用于上表的对照。</p>'
  if (c.mikaMotion !== 'packet' && c.normal && c.sub) {
    const log = L.emitMika(LIVE.p, LIVE.s, () => {})
    const cuts = log.interrupts
      .filter((i) => i.kind === 'ex' && i.from <= (LIVE.kill ?? LIVE.p.limit))
      .slice(0, 3)
    const p = log.skills.find((z) => z.serial === 3 && z.t <= (LIVE.kill ?? LIVE.p.limit))
    if (p)
      html +=
        '<h3>为什么第三次普通技能会错开</h3>' +
        '<p>本方案在前三次未花 EX 前累计开始了 <b>' +
        cuts.map((s) => s.count).join(' / ') +
        '</b> 轮普攻。第 15 轮从 ' +
        sec9(log.attacks[14].t / 30) +
        ' 秒开始，第三次普通技能从 ' +
        sec9(p.t / 30) +
        ' 秒开始。' +
        (p.cutAt ? '它在 ' + sec9(p.cutAt / 30) + ' 秒被 EX 或转场打断。' : '') +
        '按当前假设，开始但未射完的一轮仍计数。进入 EX 前已经发射的子弹可能在之后才命中。</p>'
  }
  if (c.id === 'otogi')
    html +=
      '<h3>从第三发到真纪收尾</h3><p>68.134 秒第三发尾击落地后仍有 66,541。71.300 至 74.667 秒间多次读到 20,021。真纪在 73.400 至 73.500 秒间已扣费，74.867 秒跳出 14,142，随后可辨 7,369，血条消失。后一笔最多有效 5,879。</p>'
  if (c.id === 'hestia') {
    const a = records9.late
    const first = LIVE.line.find(
      (e) => e.x === 3 && e.kind === 'ex' && LIVE.s.casts[e.group]?.t === LIVE.s.casts[11]?.t,
    )
    const limit = first ? Math.floor(first.base * first.scale * first.cm) : null
    html +=
      '<h3>片尾 1.53 秒 · 真纪 EX 与全队同窗掉血</h3><p>79.634 秒还剩 187,563。最早两笔分别是 20,522 和 5,075。后面两次可见 22,197 与 22,180。' +
      (limit != null ? '当前回放第 12 步真纪 EX 的首段暴击上限为 <b>' + fmt(limit) + '</b>。' : '') +
      '若两笔大字都是真纪主伤，原有 11 等分值得复查。切换分段可试算，无法据此确认每笔来源。</p>' +
      table(
        ['经过秒', '可见血量', '本次全队掉血', '可读飘字', '视频秒', '说明'],
        a.map(([v, t, h, val, note], i) => {
          const row = [
            sec9(t),
            fmt(h),
            i ? fmt(a[i - 1][2] - h) : '—',
            val
              ? val
                  .split('+')
                  .map((x) => fmt(+x))
                  .join(' + ')
              : '—',
            link9(v),
            '<div class="cell9">' + note + '</div>',
          ]
          row.hot = val.includes('22197') || val.includes('22180') || val === '12088'
          return row
        }),
      )
  }
  $('scopeBody').innerHTML = html
}
function attribution9(o, list) {
  const z = evidenceSubstitution(L, LIVE, o, list)
  if (!z) return ''
  const base = z[0].remain,
    fmtSec = (t) => (t == null ? '—' : sec9(t / 30))
  return (
    '<div class="row"><h3>如果换成录像里的未花伤害</h3>' +
    choice9() +
    '</div>' +
    '<p>固定当前出牌、增益和转场时刻，按轮次把可辨的原伤逐段代回。每次从满血开始重算，过杀只扣剩余 HP。这里单独查缺口，结果不会写回时间线、随机试算或自动排轴。</p>' +
    table(
      ['诊断条件', '结算前代入段数', '同期剩血', '比原期望少剩', '末发尾击后 HP', '击杀秒'],
      z.map((x) => {
        const r = [
          x.label,
          x.substituted,
          fmt(x.remain),
          delta(base - x.remain),
          num9(x.tailPost),
          fmtSec(x.kill),
        ]
        r.hot = x.id === 'capped'
        return r
      }),
    ) +
    '<p>前四行未读出的段仍按各自路径的期望计算。第五行把每个未分离段限制在同一窗口的全队掉血以内。这个上界可能还包括队友。若原轴缺段、阵容不同或按血线动态转场，则不做代入。</p>' +
    (z.some((r) => r.id === 'narrow')
      ? c.id==='yeming'?'<p>条件检验会从首发第 2、3、9、10 段的上界分别扣除候选小字 1,237、814、5,376、2,100。若第三发第 7 段的 4,209 和第 8 段的 16,501 也都在各自窗口，主击上界分别降至 59,464 和 65,746。这六处仍不计为单击读数。</p>':'<p>另列条件上界。若首发尾击前景 3,076、第三发首击前景 3,144 各自同窗，主击上界为 1,032,983 和 77,904。两笔都不计入可读金额。</p>'
      : '')
  )
}

function ledger9(o,list) {
 const a=alignedLedger9(L,LIVE,o,list)
 if(!a)return ''
 const m=Math.max(1,...a.map(r=>Math.abs(r.diff)))
 const largest=[...a].sort((u,v)=>v.diff-u.diff)[0]
 const bar=(n)=>'<span class="diff9"><i style="'+(n>=0?'left:50%;background:var(--warm)':'right:50%;background:var(--cyan)')+';width:'+(48*Math.abs(n)/m).toFixed(2)+'%"></i></span>'
 const spot=largest.diff>0?'本次差额增加最多的是 <b>'+largest.label+'</b>，全队少打 '+fmt(largest.diff)+'。':''
 return '<h3>按每发对齐，差额在哪一段增加</h3><p>'+spot+'每行从上一行终点继续。比较双方各自的首段前、尾击前和尾击后，避免一边的尾击已经结算、另一边还在飞。橙色为模型少打，绿色为多打。</p>'+
 table(['比较终点','实战秒','模型秒','实战扣血','模拟扣血','本段少打','差额变化','累计差额','按实战秒硬比'],a.map(x=>{
  const row=[x.label, x.v==null?sec9(x.at):link9(x.v,sec9(x.at)),jump(x.t,sec9(x.t/30)),fmt(x.actual),fmt(x.predicted),'<b class="'+(x.diff>0?'warn':x.diff<0?'ok':'')+'">'+delta(x.diff)+'</b>',bar(x.diff),delta(x.gap),delta(x.wall)]
  row.hot=x===largest&&x.diff>0
  return row
 }))+
 '<p>这里累计全队实际扣血，包含队友、普通攻击和同窗小字。尾击只计有效伤害。相同技能未必在同一秒落地，分段差额只用于定位，不等于某一招的独立影响。最右列对照同一战斗秒，当一边的尾击还未命中时，可能出现很大的瞬时差。最末行两边再对齐到录像结束的同一刻。</p>'+
 '<button id="ledgerCsv">导出分段差额</button>'
}
function attachLedger9(o,list){
 if(!$('ledgerCsv'))return
 $('ledgerCsv').onclick=()=>csvFile('Binah-'+c.id+'-分段差额.csv',[
  ['节点','实战秒','模型秒','实战剩血','模型剩血','实战区间伤害','模型区间伤害','实际减模型','累计差额','按实战秒硬比','原片'],
  ...alignedLedger9(L,LIVE,o,list).map(z=>[z.label,sec9(z.at),sec9(z.t/30),z.h,z.model,z.actual,z.predicted,z.diff,z.gap,z.wall,z.v==null?'':videoUrl9(z.v)])
 ])
}

function explainHit9(q, o, list){
 const a=q.rows.map(row=>singleGap9(LIVE,q,row))
 if(!a.some(Boolean))return ''
 const tail=a[10]
 const count=x=>x==null?'—':delta(x)
 const rank=x=> x.rankLow==null?'—':x.rankLow.toFixed(2)+' – '+x.rankHigh.toFixed(2)
 const hint=tail&&tail.total!=null?'尾击原伤相差 '+delta(tail.total)+'，其中换用窗前血量为 '+delta(tail.hpDelta)+'，按命中算为 '+delta(tail.hitDelta)+'，余差 '+delta(tail.left):'把每段的血量、是否命中与剩余差额分开'
 return '<details id="explainHit9" class="explain9"><summary>'+hint+'</summary>'+
 '<p>从左到右先换成录像窗口开始时的 HP，再假设这段命中。血量影响、命中影响和余差相加等于实读原伤减回放原伤。余差可来自稳定浮动、练度、增益时点或读数。与实战同窗的队友可能先扣血，表中按未花先扣计算。</p>'+
 table(['段','回放原伤','换窗前 HP','再按命中','实读原伤','血量影响','命中影响','余差','浮动分位范围','只代此段后余血'],q.rows.map((r,i)=>{
   const g=a[i]
   const row=g?[r.part===11?'尾击':r.part,fmt(g.original),fmt(g.first),fmt(g.hit),num9(r.raw),count(g.hpDelta),count(g.hitDelta),count(g.left),rank(g),num9(onlyThisHit9(L,LIVE,o,list,q,r)?.remain)]:[r.part,...Array(9).fill('—')]
   row.hot=i===10
   return row
 }))+
 '<p>分位范围另按可能的先后顺序和向下取整计算。50 约在浮动中间，100 接近当前面板能打出的上限。金额超界、未分离或没有模型落点的段留空。击杀行按飘字比较，实际扣掉的血量可能更少。</p><p>最后一列每次只代入一段实读原伤，其他段随新的血量重算，显示录像结束时的模拟余血。固定行动日历，逐行独立检验，不能直接相加。出手顺序不符、动态转场或该段还未结算时留空。</p></details>'
}

function ceiling9(o,list){
 const g=secondTailBound9(L,LIVE,o,list)
 if(!g)return ''
 const z=list.find(d=>d.serial===2).hits[10]
 const verdict=!g.compatible?'当前参数无法同时达到第二发尾击原伤和录像用时。':g.cap<g.target?'即便时限容许，当前面板仍打不出这个窗口的金额。':'只看这两项，当前参数仍有可能。'
 return '<section id="ceiling9" class="highlight9"><h3>第二发尾击够高，还来得及清场吗</h3><p><b>'+verdict+'</b> '+link9(z[3],'实读尾击 '+fmt(g.target))+'。如果从窗口开始的 '+fmt(g.h0)+' HP 起算，这击最高 '+fmt(g.cap)+'。下方再放宽一次，暂时不限制第二发尾击前的血量。</p>'+
 grid9([['打出实读值至少要',g.need===null?'超出满血':fmt(g.need)+' HP'],['按时清场最多容许',fmt(g.limit)+' HP'],['兼顾时限时的伤害上限',fmt(g.bound)],['满足实读后最少剩血',g.remaining===null?'无解':fmt(g.remaining)]])+
 '<p>把第二发尾击前的剩血当成一个未知数。血越多，未花这一击越高，后面也越难收掉。让从 '+jump(g.at,sec9(g.at/30))+' 到 '+sec9(g.T/30)+' 秒的 '+g.events+' 个伤害事件全部命中、暴击并取上限，未花每段随剩血重算。'+
 (g.compatible?'两段范围有交集，只说明这项检验没有排除当前参数。':'两个条件不能同时成立。')+'固定本次行动、增益和转场时刻，未检验前半场能否走到相应血量。</p></section>'
}
