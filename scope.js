// The UI keeps recorded readings outside the simulator and its workers.
let lens = 'hits',
  shotChoice = null,
  scoreRun = null
function recordedHits9() {
  return records9.bursts.filter((r) => r.run === c.id)
}
function num9(x) {
  return x == null ? '—' : fmt(x)
}
function sec9(x) {
  return x == null ? '—' : Number(x).toFixed(3)
}
function span9(x, y) {
  return x == null || y == null ? '—' : sec9(x) + ' – ' + sec9(y)
}
function videoUrl9(v = 0, id = c.id) {
  return (
    'https://www.bilibili.com/video/' +
    observations[id].video +
    '/?' +
    (id === 'snow' ? 'p=1&' : '') +
    't=' +
    Math.max(0, Math.floor(v))
  )
}
function link9(v, t) {
  return v == null
    ? '—'
    : '<a target="_blank" rel="noopener" href="' + videoUrl9(v) + '">' + (t || v.toFixed(2) + 's') + ' ↗</a>'
}
function grid9(rows) {
  return (
    '<div class="cards cards9">' +
    rows.map(([l, v]) => '<div>' + l + '<b>' + v + '</b></div>').join('') +
    '</div>'
  )
}
function go9(tab, anchor = 'tabs') {
  if (scoreRun !== c.id) shotChoice = null
  lens = tab
  scoreRun = c.id
  openPage('scope')
  $(anchor)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
function renderEntry() {
  const s = records9.info[c.id],
    o = obs(),
    box = $('entryPoint')
  box.hidden = !s || !o
  if (box.hidden) return
  const ref = recordedHits9()
  const avail = ref.flatMap((r) => r.hits).filter((r) => r && r[6] != null).length
  const text = ref.length ? avail + ' 段有金额' : '核对终盘'
  const mode = { uniform: '等间隔', measured: '非等间隔', custom: '自定段距' }[c.cadence]
  box.innerHTML =
    '<div><strong>' +
    s[0] +
    '</strong><span>未花 ' +
    fmt(c.atk[1]) +
    ' 攻击　·　支援 ' +
    fmt(c.support) +
    '　·　' +
    mode +
    '</span></div><div class="tools"><button data-j="panels">练度来源</button><button data-j="late">慢在哪里</button><button class="soft" data-j="' +
    (ref.length ? 'hits' : 'tests') +
    '">' +
    text +
    ' ↘</button></div>'
  box.onclick = (e) => {
    let v = e.target.closest('[data-j]')?.dataset.j
    if (v && dirty) status('请先回放已修改的输入。', true)
    else if (v) go9(v)
  }
}
function attachVerification(b, g) {
  const d = recordedHits9().find((x) => x.serial === g.id)
  if (!d) return
  const q = compareVolley(L, b, d)
  $('parts').insertAdjacentHTML(
    'beforeend',
    '<div class="holdout row"><div>第 ' +
      g.id +
      ' 发有 ' +
      q.known +
      ' 个单段读数。按当前增益，' +
      q.inside +
      ' / ' +
      q.compared +
      ' 个读数在估算范围内。</div><button class="soft" id="inspectVolley">核对这一发 ↗</button></div>',
  )
  $('inspectVolley').onclick = () => {
    shotChoice = g.id
    scoreRun = c.id
    go9('hits')
  }
}
function showScope() {
  const z = $('scope'),
    o = obs()
  if (!o) {
    z.innerHTML =
      '<h3>文字轴没有逐段录像</h3><p>请选择「专二 · 六面板」「踏雪 · 借未花」或「S55 市街」查看单击证据。文字记录见「录像对照」。</p>'
    return
  }
  const list = recordedHits9()
  const info = records9.info[c.id]
  const options = [
    ['hits', '实测伤害', list.length],
    ['swap', '扣费与补牌', records9.traces[c.id]?.length],
    ['extra', '陨石与标记', records9.extra[c.id]?.length],
    ['late', '慢在哪里', true],
    ['tests', '情景对比', true],
    ['panels', '练度来源', true],
    ['overview', '六局汇总', true],
    ['holdout', '第七局验证', true],
  ].filter((x) => x[2])
  if (scoreRun !== c.id) {
    scoreRun = c.id
    shotChoice = null
    lens = list.length ? 'hits' : 'late'
  }
  if (!options.some((x) => x[0] === lens)) lens = options[0][0]
  z.innerHTML =
    '<div class="row scopeHead"><div class="auditbar">' +
    options
      .map(
        ([id, t]) =>
          '<button aria-pressed="' +
          (id === lens) +
          '" class="' +
          (id === lens ? 'solid9' : '') +
          '" data-sub="' +
          id +
          '">' +
          t +
          '</button>',
      )
      .join('') +
    '</div>' +
    (lens==='holdout'?'<a href="https://www.bilibili.com/video/BV1VF411S7ZT/" rel="noopener" target="_blank">夜明绘师 · 原片 ↗</a>':lens==='overview'?'':link9(0, o.label + ' · 原片')) +
    '</div><div id="scopeBody"></div>'
  z.onclick = (e) => {
    const a = e.target.closest('button')
    if (!a) return
    if (a.dataset.case) {
      jumpCase9(a.dataset.case, Number(a.dataset.seq), a.dataset.target)
      return
    }
    if (a.dataset.sub) {
      lens = a.dataset.sub
      showScope()
    }
    if (a.dataset.round) {
      shotChoice = +a.dataset.round
      activePart = Math.min(shotChoice - 1, Math.max(0, LIVE.groups.length - 1))
      showScope()
    }
    if (a.dataset.scenario != null) useVariant9(+a.dataset.scenario)
  }
  ;({
    hits: realShots9,
    swap: swaps9,
    extra: extra9,
    panels: panels9,
    late: late9,
    tests: tests9,
    overview: overview9,
    holdout: holdout9,
  })[lens](o, info, list)
}
function panels9(o, info) {
  const list = records9.panels[c.id],
    same = c.team === L.defaults(c.id).team
  const where = $('scopeBody')
  let html = '<h3>' + info[0] + '</h3><p>' + info[1] + '</p>'
  if (list) {
    const original = L.places[L.defaults(c.id).team]
    html += table(
      ['学生', '等级', '星级', '专武 Lv.', '羁绊', '装备', '技能', '资料攻击', '当前输入', '依据'],
      list.map(([, lv, stars, w, bond, gear, atk, skills, v], i) => {
        const row = [
          original[i],
          lv,
          stars == null ? '—' : stars + '★',
          w ? (v == null ? '约 ' : '') + w : '—',
          bond ?? '—',
          gear ? 'T' + gear : '—',
          skills ?? '—',
          num9(atk),
          names()[i] === original[i] ? num9(c.atk[i]) : '已换人',
          v == null ? (c.id === 'city' ? '片头与简介' : '助战 · 缺项') : link9(v),
        ]
        row.hot = i === 1
        return row
      }),
    )
    const a = list[4][6],
      h = list[5][6]
    html +=
      '<p>装备与技能按画面顺序记录，M 表示满级。未知项留空。' +
      (a && h
        ? '两名后援各自取攻击的 10% 并向下取整，得到 ' +
          Math.floor(a / 10) +
          ' + ' +
          Math.floor(h / 10) +
          ' = ' +
          (Math.floor(a / 10) + Math.floor(h / 10)) +
          '。'
        : c.id === 'field'
          ? '片头只读到等级和星级。5.140 秒能确定助战未花专三。'
          : '专武等级为按星级推算的上限。') +
      '当前输入的支援为 ' +
      fmt(c.support) +
      '。</p>'
  }
  if (o.totals) {
    const a = endAudit(L, LIVE, o)
    html +=
      '<h3>个人结算 · 统一截至 ' +
      sec9(o.duration) +
      ' 秒</h3>' +
      table(
        ['学生', '录像结算', '同期回放', '回放 − 录像'],
        L.places[L.defaults(c.id).team].map((name, i) => [
          name,
          fmt(o.totals[i]),
          same && a ? fmt(a.before[i]) : '—',
          same && a ? delta(a.before[i] - o.totals[i]) : '—',
        ]),
      )
    html += '<p>包含普攻和全部技能。超出输入时限或更换阵容时不做逐人比较。</p>'
  }
  where.innerHTML =
    html +
    '<p>资料可对照<a href="https://bluearchive.wikiru.jp/?ミカ" target="_blank" rel="noopener">日服 Wiki 未花</a>及<a href="https://github.com/SchaleDB/SchaleDB/blob/98fc5f8a15e20e90a3ceec33aeb23195e3d6dcb9/js/common.js#L2596-L2626" target="_blank" rel="noopener">同期 Schale DB 逐击计算</a>。更换输入后，录像栏保留原始数值。</p>'
}
function tests9(o, info, list) {
  const z = scenarios(L, c.id)
  const reports = z.map((a, i) => {
    const b = L.compile(a.c),
      end = endAudit(L, b, o)
    const reviews = list.map((d) => compareVolley(L, b, d))
    const sum = (k) => reviews.reduce((s, r) => s + r[k], 0)
    const row = [
      a.name,
      fmt(a.c.support),
      b.groups.map((g) => g.full).join(' · '),
      list.length ? sum('inside') + ' / ' + sum('compared') : '—',
      num9(end?.h),
      b.kill == null ? '超时' : sec9(b.kill / 30),
      '<button data-scenario="' + i + '" class="soft">载入</button>',
      '<div class="cell9">' + a.why + '</div>',
    ]
    row.hot = JSON.stringify(a.c) === JSON.stringify(c)
    return row
  })
  const e = endAudit(L, LIVE, o)
  $('scopeBody').innerHTML =
    '<h3>同一场录像，分别改哪些输入</h3><p>点击「载入」将整套样例写入排轴器，也可撤回。浅绿行表示当前方案。下表为预设之间的比较，独立于自行修改的输入。</p>' +
    grid9([
      ['当前回放', LIVE.kill === null ? '超时' : sec9(LIVE.kill / 30) + ' 秒'],
      ['录像用时', sec9(o.duration) + ' 秒'],
      ['当前回放同期剩血', num9(e?.h)],
      ['当前支援', num9(c.support)],
    ]) +
    table(
      ['方案', '支援', '各轮四效齐段数', '金额在范围内', '同期剩血', '击杀秒', '选择', '改动与假设'],
      reports,
    ) +
    '<p>四效指茜和真纪的降防、日鞠增攻、后援暴伤。按段取期望后，最后一发差几万血就可能多等几轮普攻。改动的影响相互关联，不宜直接相加。</p><p>' +
    info[2] +
    '</p>'
}
function swaps9(o, info) {
  const data = records9.traces[c.id]
  const rows = data.map(([v, t, fee, slot, card, stage, note]) => {
    const tick = L.f(t),
      s = L.cardsAt(LIVE, tick),
      cost = tick > LIVE.p.limit ? null : s.cost
    let line = [
      link9(v),
      tick > LIVE.p.limit ? sec9(t) : jump(tick, sec9(t)),
      ['', '左', '中', '右'][slot],
      card || '—',
      stage,
      fee ?? '—',
      cost === null ? '—' : cost.toFixed(2),
      cost === null ? '—' : names()[s.ids[slot - 1]],
      '<div class="cell9">' + note + '</div>',
    ]
    line.hot = stage === '空槽'
    return line
  })
  const lead = {
    otogi:
      '第一轮连开 AUTO，29.834 秒有 8 费，29.900 秒只剩 2，30.067 秒已归零。左槽仍有未花，茜的卡面到 30.734 秒才可辨。第二轮 53.634 秒剩 6，53.700 秒剩 3，53.767 秒归零。中槽 54.100 秒已能认出日鞠，按后续牌序推定这张已经支付。第三发手动，63.934 秒见 3 费，63.967 秒归零。',
    city: '第二发未花扣费约 57.13 秒。左槽 57.30 至 57.47 秒为空，57.57 秒见日鞠，57.60 秒瞄准，57.67 秒已扣费。',
    snow: '首发费用从 8 到 5、2、0。第三笔已经付完时，左槽甚至还留着旧未花。自动连扣和手拖要分开看。',
    hestia:
      '31.400 秒仍有 8 费，31.434 秒降到 5，31.534 秒已是 2。中间空槽补忧。左侧在 32.367 秒可见茜，32.600 秒空，33.000 秒见日鞠。',
    field:
      '第三发扣费前已有未花。63.334 秒仍见 3 费，63.367 秒已经扣完。63.600 秒左槽空白，63.867 秒可见亚子。',
    yeming: '两轮左槽未花后都接日鞠。29.634 与 53.300 秒左槽还显示 EMPTY，费用已分别从 4 降到 1、从 5 降到 2。后续整手支持这两步都是日鞠。首轮复用与显示延迟都要减去同一次未花扣费，直接比较同一战斗刻即可。连按 AUTO 的结果不能外推手拖。',
    yumi: '第二发后 53.600 秒已付亚子，右槽仍空。53.700 秒右槽见日鞠，53.967 秒右卡已扣费。',
  }[c.id]
  $('scopeBody').innerHTML =
    '<div class="row"><h3>把扣费、空槽和新牌分开</h3><button id="swapsCsv">导出读数</button></div><p>' +
    lead +
    '</p>' +
    swapPeriods9(data) +
    '<h3>逐帧费用与牌面</h3>' +
    table(
      ['视频位置', '经过秒', '槽', '涉及卡', '画面 / 判断', '显示费', '模型费', '逻辑牌', '补充说明'],
      rows,
    ) +
    '<p>模型在扣费时轮换逻辑牌，再用补牌等待限制下一次释放。画面可能继续显示旧牌、淡影或空槽。只凭卡面出现或消失，不能确定最早可拖动时刻。浅绿是空槽记录。</p>'
  $('swapsCsv').onclick = () =>
    csvFile(c.id + '-补牌.csv', [
      ['视频秒', '经过秒', '费', '槽号', '卡', '状态', '注', '链接'],
      ...data.map((t) => [...t, t[0] != null ? videoUrl9(t[0]) : '']),
    ])
}
function late9(o, info, list) {
  const a = endAudit(L, LIVE, o)
  const el = $('scopeBody')
  if (!a) {
    el.innerHTML = '<p>当前时限短于录像，请将时限至少设为 ' + Math.ceil(o.duration) + ' 秒后再回放。</p>'
    return
  }
  const series = auditWindows(L, LIVE, o)
  const l = a.fee,
    best = a.best
  const late =
    a.delta === null
      ? '未击杀'
      : a.delta === 0
        ? '同一刻'
        : (a.delta > 0 ? '晚 ' : '早 ') + sec9(Math.abs(a.delta)) + ' 秒'
  let html =
    '<div class="row"><h3>把模型停在录像结束的那一刻</h3><button data-sub="tests" class="soft">用不同假设复算</button></div>' +
    grid9([
      ['录像结束', sec9(o.duration) + ' 秒'],
      ['回放还剩', fmt(a.h) + ' HP'],
      ['击杀差距', late],
      ['末发未花', l ? l.reason : '没有出手'],
    ])
  if (a.h) {
    html +=
      '<p>之后又打出 ' +
      a.ex +
      ' 次 EX。普攻补掉 ' +
      fmt(a.cleanup.aa || 0) +
      '，自动技能补掉 ' +
      fmt(a.cleanup.ns || 0) +
      '，其余技能补掉 ' +
      fmt((a.cleanup.mika || 0) + (a.cleanup.ex || 0)) +
      '。' +
      (LIVE.hp ? '到时限仍剩 ' + fmt(LIVE.hp) + '。' : '') +
      '</p>'
  } else
    html +=
      '<p>当前期望路径已在录像结束前或同刻击杀。可切换「情景对比」检查对练度、出手与段距的敏感程度。</p>'
  if (o.totals && c.team === L.defaults(c.id).team)
    html +=
      '<p>同期未花共打出 ' +
      fmt(a.before[1]) +
      '，录像个人结算为 ' +
      fmt(o.totals[1]) +
      '，相差 ' +
      delta(a.before[1] - o.totals[1]) +
      '。这里包括普攻、自动技能和 EX。</p>'
  html += ceiling9(o,list) + factorLayout9() + ledger9(o, list) + attribution9(o, list) + budget9(o, list)
  if (best && a.h)
    html +=
      '<p>只把 ' +
      jump(best.t, sec9(best.t / 30) + ' 秒') +
      ' 的尾击从 ' +
      fmt(best.base) +
      ' 提到模型上限 ' +
      fmt(best.max) +
      '，其后继续按期望结算，同一时点还剩 <b>' +
      fmt(best.left) +
      '</b>。</p>'
  if (l) {
    const noDelay = L.compile({ ...c, draw: 0 }),
      oth = lastFunding(L, noDelay)
    html +=
      '<div class="highlight9"><h3>末发未花在等什么</h3><p>第 ' +
      (l.idx + 1) +
      ' 步实际需要 ' +
      l.price +
      ' 费。上一段锁定和补牌限制在 ' +
      sec9(l.ready / 30) +
      ' 秒已解除，' +
      (l.sale ? '减费在 ' + sec9(l.sale / 30) + ' 秒生效，' : '') +
      '达到费用条件要到 ' +
      sec9(Math.max(0, l.paid) / 30) +
      ' 秒。模型在 ' +
      jump(l.t, sec9(l.t / 30) + ' 秒') +
      ' 出手。</p><p>单把补牌等待改为 0，' +
      (oth && oth.idx === l.idx
        ? '同一步会在 ' + sec9(oth.t / 30) + ' 秒打出。'
        : '末发的步数或击杀前出手发生变化。') +
      '预计击杀 ' +
      (noDelay.kill == null ? '超时' : sec9(noDelay.kill / 30) + ' 秒') +
      '。这只隔离模型内的逻辑等待。</p></div>'
  }
  html +=
    '<h3>逐个区间找差额</h3><p>正数表示这一段模拟少打。最右列把全队攻击都设为命中、暴击、最高浮动，前后多给 0.5 秒，两端血量各让 1 万。仍有缺口的话，需要复查攻击时机、面板或画面读数。</p>' +
    table(
      ['经过秒', '实战总掉血', '模型总掉血', '这段少打', '同窗理论上限', '放宽后仍少', '定位'],
      series.map((x) => {
        const row = [
          span9(x.t0 / 30, x.t1 / 30),
          fmt(x.drop),
          num9(x.expected),
          x.lost == null ? '—' : delta(x.lost),
          num9(x.strict?.cap),
          x.loose?.short ? '<b class="warn">' + fmt(x.loose.short) + '</b>' : x.loose ? '0' : '—',
          link9(x.v0),
        ]
        return row
      }),
    ) +
    '<p>上限检验从该区间的实读血量开始，固定当前的命中日历与增益。此条件检验不会改变回放，也不参与自动排轴。' +
    info[2] +
    '</p>'
  el.innerHTML = html
  if ($('factors9')) attachFactors9()
  attachLedger9(o,list)
}
function dotBars9(rows) {
  const factor = (r) => (r.part === 11 ? 10 : 1)
  const max = Math.max(
    1,
    ...rows.map(
      (r) => Math.max(r.high ?? 0, r.raw ?? 0, r.pred ?? 0, r.known ? 0 : (r.drop ?? 0)) / factor(r),
    ),
  )
  return (
    '<div class="scroll barsWrap9"><div class="bars9">' +
    rows
      .map((r) => {
        const y = (n) => 5 + ((n ?? 0) / factor(r) / max) * 87
        const read = r.known ? r.raw : r.drop
        let badge = r.k === 'bound' ? '≥' : r.known ? '' : '≤'
        let str = read == null ? '—' : badge + fmt(read)
        return (
          '<div class="one9"><span class="num9">' +
          str +
          '</span><div class="well9">' +
          (r.high == null
            ? ''
            : '<i class="band9" style="bottom:' +
              y(r.low) +
              '%;height:' +
              (y(r.high) - y(r.low)) +
              '%"></i>') +
          (r.pred == null ? '' : '<i class="avg9" style="bottom:' + y(r.pred) + '%"></i>') +
          (read == null
            ? ''
            : '<i class="dot9 ' +
              (r.known ? (r.inside === false ? 'out9' : '') : 'hollow9') +
              '" style="bottom:' +
              y(read) +
              '%"></i>') +
          '</div><span>' +
          (r.part === 11 ? '尾击 ÷10' : r.part) +
          '</span></div>'
        )
      })
      .join('') +
    '</div></div><div class="barKey9"><span>● 单段读数</span><span>○ 仅血差边界</span><span>▰ 同血量命中范围</span><span>━ 回放期望</span><span>● 范围外</span></div>'
  )
}
function realShots9(o, info, list) {
  const d =
    list.find((x) => x.serial === shotChoice) ||
    list.find((x) => x.serial === (c.id === 'city' ? 2 : 1)) ||
    list[0]
  shotChoice = d.serial
  const q = compareVolley(L, LIVE, d)
  const r = q.rows
  const ratio = (a, b) => (b ? a + ' / ' + b : '—')
  const v = recordedHits9()
  let html =
    '<div class="row"><div class="auditbar">' +
    v
      .map(
        (u) =>
          '<button class="' +
          (d.serial === u.serial ? 'soft' : '') +
          '" data-round="' +
          u.serial +
          '">第 ' +
          u.serial +
          ' 发</button>',
      )
      .join('') +
    '</div><button id="csvShots">导出本局逐段 CSV</button></div>'
  if (!q.g) html += '<p class="warn">当前回放没有这一发，下面仅显示录像证据。</p>'
  html += grid9([
    ['本发单段金额', q.known + ' / 11'],
    ['金额在命中范围内', ratio(q.inside, q.compared)],
    ['当前轴落在时间窗', ratio(q.matched, q.timed)],
    ['本轴出手', q.g ? jump(q.g.t, sec9(q.g.t / 30) + ' 秒') : '—'],
  ])
  html +=
    '<div class="row clues9"><p>' +
    (records9.clues[c.id]?.[d.serial - 1] || info[2]) +
    '</p>' +
    choice9() +
    '</div>' +
    dotBars9(r)
  html +=
    '<p>数字标出原始金额，尾击仅在图上缩为 1/10。蓝线按当前轴自身血量取期望。浅绿范围另按实测段前血量估计，假设命中，保留当前轴的增益。空心点不参与金额统计。若混伤总额已低于单击下限，将按命中假设标警。</p>'
  html += table(
    ['段', '录像命中窗口 · 秒', '回放秒', '实读金额', '命中范围', '依据', '全队掉血', '视频秒', '本轴增益'],
    r.map((x) => {
      const tm =
        x.tick == null
          ? '—'
          : jump(x.tick, sec9(x.sec)) + (x.timing === false ? ' <span class="warn">◇</span>' : '')
      const amount = x.known ? fmt(x.raw) : x.drop == null ? '—' : (x.k === 'bound' ? '≥' : '≤') + fmt(x.drop)
      const below = x.k==='mix' && x.low!=null && x.drop!=null && x.h1>0 && x.drop<x.low
      const row = [
        x.part === 11 ? '尾击' : x.part,
        span9(x.t0, x.t1),
        tm,
        '<b class="' + (x.inside === false || below ? 'warn' : x.known ? 'ok' : '') + '">' + amount + '</b>',
        x.low == null ? '—' : fmt(x.low) + ' – ' + fmt(x.high),
        (quality9[x.k] || x.k) + (below?' <span class="warn">· 低于命中下限</span>':'') +
          (edge9(c.id, d.serial, x.part).length
            ? ' <span class="warn" title="见表下方生效时点检验">· 时点敏感</span>'
            : ''),
        num9(x.drop),
        link9(x.v1),
        x.tags || '—',
      ]
      row.hot = x.part === 11
      return row
    }),
  )
  html += explainHit9(q, o, list) + sensitive9(c.id, d.serial)
  const stats = fitStats(q)
  if (q.fit)
    html += table(
      ['时间窗比较', '窗口内', '放宽 1 刻', '放宽 2 刻'],
      [
        ['当前回放', ratio(stats.strict, stats.n), ratio(stats.one, stats.n), ratio(stats.two, stats.n)],
        [
          '当前段距，允许整发平移',
          ratio(stats.fit, stats.fitTotal),
          ratio(stats.fitOne, stats.fitTotal),
          ratio(stats.fitTwo, stats.fitTotal),
        ],
        [
          '旧等间隔，允许整发平移',
          ratio(stats.old, stats.fitTotal),
          ratio(stats.oldOne, stats.fitTotal),
          ratio(stats.oldTwo, stats.fitTotal),
        ],
      ],
    )
  if (q.fit)
    html +=
      '<p>◇ 表示当前回放在观察窗外。1 刻约 0.033 秒，放宽只扩展命中窗口两端。单独检验段距时，把整发出手限制在扣费窗口（' +
      span9(d.cast[1], d.cast[3]) +
      ' 秒），每种段距只选一个最合适的出手刻。08 等间隔命中 ' +
      ratio(q.oldFit.inside, q.oldFit.total) +
      ' 个窗口，当前间隔命中 ' +
      ratio(q.fit.inside, q.fit.total) +
      ' 个。此项允许整发平移，和上方当前回放分开。段距以踏雪前两发起步，再用前六局复核。夜明绘师不参与选取。</p>'
  html +=
    '<details class="explain9"><summary>逐段血量、叠字和读帧说明</summary>' +
    table(
      ['段', '视频起点', '视频终点', '原 HP', '跳后 HP', '说明'],
      r.map((x) => [
        x.part,
        link9(x.v0),
        link9(x.v1),
        num9(x.h0),
        num9(x.h1),
        '<div class="cell9">' + (x.note || '—') + '</div>',
      ]),
    ) +
    '<p>视频秒用于定位附近，拖动进度条后可能相差几帧，偶有先后倒置。以游戏倒计时为准，命中在前一帧之后、后一帧或之前。压缩、跳帧、不同播放速度和伤害飘字延后都会影响判断。击杀时扣血封顶，飘字可以更大。独立血差仍可能含同帧小额伤害。</p></details>'
  $('scopeBody').innerHTML = html
  $('csvShots').onclick = () =>
    csvFile('Binah-' + c.id + '-逐段.csv', [
      [
        '轮',
        '段',
        '视频前秒',
        '经过前秒',
        'HP前',
        '视频后秒',
        '经过后秒',
        'HP后',
        '全队掉血',
        '实读单击',
        '依据',
        '本轴秒',
        '期望原伤',
        '同血下界',
        '同血上界',
        '本轴增益',
        '窗口内',
        '范围内',
        '说明',
        '链接',
      ],
      ...v.flatMap((t) =>
        compareVolley(L, LIVE, t).rows.map((x) => [
          t.serial,
          x.part,
          x.v0,
          x.t0,
          x.h0,
          x.v1,
          x.t1,
          x.h1,
          x.drop,
          x.raw,
          quality9[x.k],
          x.sec,
          x.pred,
          x.low,
          x.high,
          x.tags,
          x.timing,
          x.inside,
          x.note,
          x.v1 == null ? '' : videoUrl9(x.v1),
        ]),
      ),
    ])
}
function budget9(o, list) {
  const m = amountBudget(L, LIVE, o, list)
  if (!m) return ''
  const range = (a) => (a == null ? '—' : fmt(a[0]) + ' – ' + fmt(a[1]))
  const rows = [['未花 EX', fmt(m.ex), range([m.min, m.max]), range(m.conditional)]]
  if (m.otherObserved)
    rows.push(['未花普攻与自动技能', fmt(m.other), range(m.otherObserved), range(m.otherConditional)])
  return (
    '<h3>总数接近，分项也接近吗</h3><p>录像 ' +
    m.total +
    ' 段中有 ' +
    m.known +
    ' 段可单读。回放截至结算时打出 ' +
    m.n +
    ' 段。' +
    (m.otherObserved ? '用录像个人结算减去 EX，估算其余攻击。' : '') +
    '</p>' +
    table(['分项', '回放同期', '录像有效伤害区间', '再假设都命中'], rows) +
    (m.nonExFloor != null
      ? '<p>即使把这 ' +
        m.total +
        ' 个窗口的全队掉血 ' +
        fmt(m.capOnly) +
        ' 全算作未花 EX，她的普攻与普通技能也至少打了 ' +
        fmt(m.nonExFloor) +
        '。' +
        (m.other < m.nonExFloor
          ? '当前回放这两项至少少了 <b>' + fmt(m.nonExFloor - m.other) + '</b>。'
          : '') +
        '</p>'
      : '') +
    '<p>混伤段取 0 至对应时间窗的全队掉血。' +
    (m.lethal ? '按未花尾击击杀计算，其有效伤害取 1 至剩血和飘字的较小值，溢出不计入结算。' : '') +
    '最后一列要求可读金额都在当前增益的命中范围内，且假设混伤段全部命中，再与该段血差取交集。横线表示当前条件无法解释这些读数。两列都不会写回模拟。</p>'
  )
}
