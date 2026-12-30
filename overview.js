// The reference grid is read-only. No labels are sent to the planning worker.
const labels9 = {
  field: 'S39 野外',
  city: 'S55 市街',
  hestia: '上神 · 六面板',
  snow: '踏雪 · 借人',
  yumi: '佑米子 · 借人',
  otogi: '恋结御伽 · 六面板',
}
function edge9(id, no, part) {
  return records9.edges.filter((r) => r[0] === id && r[1] === no && r[2] === part)
}
function masks9(code) {
  const tags = { M: '真纪', A: '茜', C: '亚子', H: '日鞠', U: '忧', F: '春风华', W: '水忧', N: '水忧 NS' }
  return [...code].map((v) => tags[v]).join(' · ')
}
function sensitive9(id, no) {
  const data = records9.edges.filter((z) => z[0] === id && z[1] === no)
  if (!data.length) return ''
  const step = (text) =>
    text === '推荐'
      ? '复核出手'
      : '第 ' + text.split('@')[0] + ' 步在 ' + sec9(+text.split('@')[1] / 30) + ' 秒'
  return (
    '<details class="explain9"><summary>哪些段会因一刻之差而超出范围</summary><p>固定本局复核面板，允许支付时刻在费用窗内变化，日鞠、亚子和茜的生效延迟各浮动一刻，落点在观测窗内且距预测至多一刻。下表列出存在冲突的例子。当前输入的实算结果见上表。</p>' +
    table(
      ['段', '实读', '复核攻防', '另一种攻防', '此时范围', '付款变化', '弹着秒', '日鞠 / 亚子 / 茜延迟 · 刻'],
      data.map(([, , part, n, good, bad, lo, hi, t, at, h, u, a]) => [
        part,
        fmt(n),
        masks9(good),
        masks9(bad),
        fmt(lo) + ' – ' + fmt(hi),
        step(t),
        sec9(at / 30),
        h + ' / ' + (id === 'city' ? '—' : u) + ' / ' + a,
      ]),
    ) +
    '<p>同类状态只展示一个反例。市街使用春风华，保留她原来的延迟。</p></details>'
  )
}
function jumpCase9(id, round, tab) {
  const v = scenarios(L, id).find((q) => q.recommended)
  if (!v) return
  try {
    valid(v.c)
    L.compile(v.c)
    saveUndo()
    benchmark = null
    c = structuredClone(v.c)
    scoreRun = id
    shotChoice = round || 1
    activePart = shotChoice - 1
    lens = tab || 'hits'
    $('keep').value = 0
    fill()
    run('已载入「' + (labels9[id]||observations[id].label) + '」复核方案，可撤回。')
    $('tabs').scrollIntoView({ block: 'start', behavior: 'smooth' })
  } catch (e) {
    status(e.message, true)
  }
}
function overview9() {
  const summary = Object.keys(labels9).map((id) => {
    const o = observations[id],
      review = scenarios(L, id).find((x) => x.recommended),
      b = L.compile(review.c)
    const samples = records9.bursts.filter((x) => x.run === id)
    const end = endAudit(L, b, o),
      sw = castReview(L, b, records9.swaps[id]),
      fees = traceReview(L, b, records9.traces[id])
    const list = samples.map((d) => compareVolley(L, b, d)),
      timing = list.map(fitStats)
    const n = (key) => timing.reduce((s, z) => s + z[key], 0)
    const alt = evidenceSubstitution(L, b, o, samples)
    return { id, o, b, review, sw, fees, list, end, n, alt }
  })
  const all = summary.flatMap((x) => x.list),
    shots = all.flatMap((x) => x.rows)
  const edgeCount = new Set(records9.edges.map((e) => e.slice(0, 3).join('/'))).size
  const swaps = summary.flatMap((x) => x.sw)
  const totals = (fn) => summary.reduce((a, g) => a + fn(g), 0)
  const cnt = shots.filter((r) => r.known).length
  const ok = shots.filter((r) => r.inside).length
  const repeat = swaps.filter((t) => t.early).length
  const action = (id, r, tab, label) =>
    '<button class="soft" data-case="' +
    id +
    '" data-seq="' +
    r +
    '" data-target="' +
    tab +
    '">' +
    label +
    '</button>'
  let html =
    '<div class="row"><h3>六局录像 · ' +
    all.length +
    ' 发未花</h3><button id="allCSV">导出六局明细</button></div>' +
    grid9([
      ['可拆金额相容', ok + ' / ' + cnt],
      ['实测落点相符', totals((x) => x.n('strict')) + ' / ' + shots.length],
      ['费用按战斗刻去重', totals((x) => x.fees.ok) + ' / ' + totals((x) => x.fees.n)],
      ['换牌及扣费窗相符', swaps.filter((x) => x.inside).length + ' / ' + swaps.length],
    ]) +
    '<p>对照采用各局复核方案，切换当前输入不会改动这份汇总。金额使用录像段前血量和模型增益计算命中范围。' +
    (shots.length - cnt) +
    ' 个混伤窗口只进入时刻统计。点击表格按钮可打开对应复核方案并撤回。</p>' +
    table(
      [
        '录像',
        '面板与时序',
        '可拆金额',
        '落点在窗内',
        '实战秒',
        '模型秒',
        '同期余血',
        '仅换尾击后余血',
        '打开',
      ],
      summary.map((a) => {
        const row = [
          labels9[a.id],
          a.review.name,
          a.list.reduce((s, g) => s + g.inside, 0) + ' / ' + a.list.reduce((s, g) => s + g.compared, 0),
          a.n('strict') + ' / ' + a.n('n'),
          sec9(a.o.duration),
          sec9(a.b.kill / 30),
          fmt(a.end.h),
          fmt(a.alt[2].remain),
          action(a.id, 1, 'late', '慢在哪里'),
        ]
        row.hot = a.id === c.id
        return row
      }),
    ) +
    '<p>上神和恋结御伽完整展示了六人面板。踏雪和佑米子没有展示借用未花的详细装备。S39 面板借用其他录像试算，市街支援含估计。只代入尾击时，未读到的仍取期望。此列仅用于事后查差。</p>'
  html +=
    '<h3>一发之中，哪几段最值得复查</h3><p>在每局的费用窗内改动出手，将三项辅助延迟各前后移动一刻，命中也允许在观察窗内离预测一刻。' +
    (cnt - edgeCount) +
    ' 段在这批设置下始终相容，' +
    edgeCount +
    ' 段会因先后顺序改变结论。下表每行对应一发，点击右侧打开实测伤害。</p>' +
    '<div class="barKey9 glance9"><span>✓ 相容</span><span>! 时点敏感</span><span>— 混伤</span><span>◇ 落点差一刻</span></div>' +
    table(
      ['录像', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '尾击', '定位'],
      summary.flatMap((a) =>
        a.list.map((z) => {
          return [
            labels9[a.id] + ' · ' + z.serial,
            ...z.rows.map((x) => {
              const edge = edge9(a.id, z.serial, x.part).length
              const cat = edge ? 'fragile9' : !x.known ? 'unknown9' : !x.timing ? 'off9' : 'stable9'
              const msg = edge ? '对时刻敏感' : !x.known ? '混伤上界' : !x.timing ? '落点差一刻' : '相容'
              return (
                '<span class="heat9 ' +
                cat +
                '" title="' +
                msg +
                '">' +
                (edge ? '!' : !x.known ? '—' : !x.timing ? '◇' : '✓') +
                '</span>'
              )
            }),
            action(a.id, z.serial, 'hits', '第 ' + z.serial + ' 发'),
          ]
        }),
      ),
    ) +
    '<p>前十段共 190 个窗口，全部匹配。尾击取 126 刻，三局各有一发晚一刻。允许一刻读数误差为 ' +
    totals((x) => x.n('one')) +
    ' / ' +
    shots.length +
    '。即使按支付窗逐发平移，旧等间隔也仅有 ' +
    totals((x) => x.n('old')) +
    ' 段入窗。新段距最初按踏雪前两发选取。</p>' +
    '<h3>费用已经支付，卡面还在切换</h3><p>观察到 ' +
    repeat +
    ' 次同槽再支付早于换牌可辨的下界。恋结御伽第二轮使用过 AUTO，未花到日鞠间隔至多 5 刻。六局统一逻辑等待在 0–5 刻均有可行支付顺序。单靠画面无法确定手动拖牌的最小等待。</p>' +
    table(
      ['录像', '费用点', '换牌窗', '补牌可辨前已支付', '补牌设为零后击杀秒', '打开'],
      summary.map((a) => [
        labels9[a.id],
        a.fees.n,
        a.sw.length,
        a.sw
          .filter((t) => t.early)
          .map((t) => '第 ' + t.step + ' 步后')
          .join('、') || '—',
        sec9(L.compile({ ...a.review.c, draw: 0 }).kill / 30),
        action(a.id, 1, 'swap', '看牌槽'),
      ]),
    )
  $('scopeBody').innerHTML = html
  $('allCSV').onclick = () =>
    csvFile('六局未花逐段核对.csv', [
      [
        '录像',
        '方案',
        '发',
        '段',
        '战斗秒前',
        '战斗秒后',
        '原HP',
        '现HP',
        '血差',
        '实读',
        '证据',
        '模型秒',
        '期望原伤',
        '同血下界',
        '同血上界',
        '入窗',
        '范围相容',
        '时点敏感',
        '读帧说明',
        '原片',
      ],
      ...summary.flatMap((a) =>
        a.list.flatMap((z) =>
          z.rows.map((x) => [
            labels9[a.id],
            a.review.name,
            z.serial,
            x.part,
            x.t0,
            x.t1,
            x.h0,
            x.h1,
            x.drop,
            x.raw,
            quality9[x.k],
            sec9(x.sec),
            x.pred,
            x.low,
            x.high,
            x.timing,
            x.inside,
            x.known ? !!edge9(a.id, z.serial, x.part).length : null,
            x.note,
            videoUrl9(x.v1, a.id),
          ]),
        ),
      ),
    ])
}
// Use the same random draws as the success-rate panel. All bins partition the samples.
function cleanup9(mc) {
  const a = mc.cleanup
  if (!a) return ''
  const wait = (t) => (t == null ? '—' : sec(t) + ' 秒')
  const rows = a.bins.map((r, i) => {
    const lo = i ? a.bins[i - 1].upper : 0
    const label = !i ? '已击杀' : r.upper == null ? '超过 ' + fmt(lo) : fmt(lo + 1) + ' – ' + fmt(r.upper)
    const line = [
      label,
      fmt(r.n),
      pct(r.n / mc.count),
      '<div class="comparebar"><i style="width:' +
        pct(r.n / mc.count) +
        ';background:' +
        (i ? '#1965c2' : '#148673') +
        '"></i></div>',
      i ? fmt(r.delay?.n || 0) : '—',
      i ? wait(r.delay?.p05) : '—',
      i ? wait(r.delay?.median) : '—',
      i ? wait(r.delay?.p95) : '—',
    ]
    line.hot = !i
    return line
  })
  return (
    '<h3>尾击没收掉，还要打多久</h3><p>以期望回放中最后完成的第 ' +
    a.serial +
    ' 发未花尾击为准。' +
    sec9(a.at / 30) +
    ' 秒这一刻结束时，' +
    fmt(a.bins[0].n) +
    ' 局已击杀，其中 ' +
    fmt(a.direct) +
    ' 局由这次尾击击杀。' +
    (a.delay
      ? '仍有余血且最终打完的 ' + fmt(a.delay.n) + ' 局，中位补刀时间为 <b>' + wait(a.delay.median) + '</b>。'
      : '') +
    '</p>' +
    table(
      ['同刻结束后剩余 HP', '局数', '占比', '分布', '随后击杀局数', '补刀 P5', '补刀中位', '补刀 P95'],
      rows,
    ) +
    '<p>余血包含同刻其他攻击。补刀时长从该刻起算，计入后续预设技能或备用操作。超时局计入分布，计算补刀时长时排除。仅反映当前模型的随机浮动。</p>'
  )
}
