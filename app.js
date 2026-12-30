'use strict'
const L = createLab(),
  $ = (id) => document.getElementById(id),
  fmt = (x) => Math.round(x).toLocaleString('zh-CN'),
  sec = (t) => L.sec(t).toFixed(2),
  pct = (x) => (x * 100).toFixed(1) + '%',
  delta = (n) => (n > 0 ? '+' : '') + fmt(n)
const clock = (t) => {
  let i = Math.max(0, Math.round((t * 100) / 30))
  return Math.floor(i / 6000) + ':' + ((i % 6000) / 100).toFixed(2).padStart(5, '0')
}
const obs = () => observations[c.id],
  names = () => L.places[c.team]
const palette = ['#2b9283', '#ef917c', '#c78a13', '#db5757', '#6b75be', '#388bcc']
const roles = {
  auto: ['领域回费', '主力爆发', 'EX 降防', '标记降防', '减费 × 1', '增攻回费'],
  field: ['减费 × 2', '主力爆发', 'EX 降防', '标记降防', '暴击伤害', '增攻回费'],
  city: ['贯通特效', '主力爆发', 'EX 降防', '标记降防', '减费 × 1', '增攻回费'],
}
const roleFor = (x) =>
  x === 0
    ? { 忧: '减费 × 2', 水忧: '贯通特效', 水星野: '领域回费' }[names()[0]]
    : x === 4 && names()[4] === '春风华'
      ? '减费 × 1'
      : roles.field[x]
const groups = [
  [
    '关卡与时间',
    [
      ['version', '规则版本', { old: '历史 INS', new: '调整后 INS' }],
      ['terrain', '地形', { field: '野外', city: '市街' }],
      ['time', '战斗时限 / 秒', 10, 300],
      ['hp', '初始及最大 HP', 1, 50000000],
      ['def', '防御', 0, 20000],
      ['groggy', '虚弱阈值', 1, 50000000],
      ['phase2', 'P2 血线', 0, 50000000],
      ['phase3', 'P3 血线', 0, 50000000],
      ['storm', '旧版沙暴', true],
      ['phaseMode', '转场方式', { fixed: '固定时段', estimated: '按血线估算' }],
      ['move', '转场区间 / 秒', 'text'],
      ['auraOff', '水星野圈外时段', 'text'],
    ],
    '规则版本会同步填入血量、虚弱、转场和沙暴参数。转场可填 P2:70-81.5,P3:109-111，留空只标记血线。普通停火可写 70-75。水星野队的圈外时段可填 真纪@0-70,茜@0-70，留空表示全员在圈内。',
  ],
  [
    '转场估算参数',
    [
      ['p2Wait', 'P2 等待 / 秒', 0, 60],
      ['p2Move', 'P2 移动 / 秒', 0, 45],
      ['p3Wait', 'P3 等待 / 秒', 0, 60],
      ['p3Move', 'P3 切场 / 秒', 0, 45],
    ],
    '只在「按血线估算」时生效。等待与移动时间是情景假设。达到血线后等待指定秒数，遇到虚弱则顺延，P2 前已越过 P3 血线则跳过 P2。移动设为 0 可跳过该段。',
  ],
  [
    '回费与动画时间',
    [
      ['rate', '每秒最终回费', 0.1, 1],
      ['open', '起始回费偏移 / 秒', 0, 20],
      ['gap', '操作间隔 / 秒', 0.03, 5],
      ['draw', '补牌等待 / 秒', 0, 5],
      ['firstMark', '首次标记 / 秒', 1.1, 120],
      ['markCycle', '标记间隔 / 秒', 10, 60],
      ['markAt', '指定标记命中 / 轮次@秒', 'text'],
      ['markDelay', '延后时顺推下一轮', true],
      [
        'cadence',
        '未花 EX 段距',
        { measured: '实测非等间隔', uniform: '08 等间隔', custom: '自定 11 个刻度' },
      ],
      ['offsets', '依次填写第 1 至 11 段相对出手刻度，30 刻为一秒', 'text'],
      ['first', '未花首段 / 秒', 0, 5],
      ['interval', '连射间隔 / 秒', 0.034, 0.5],
      ['last', '尾击延迟 / 秒', 1, 12],
      ['akaneLag', '茜降防延迟 / 秒', 0, 6],
      ['himariLag', '日鞠延迟 / 秒', 0, 6],
      ['akoLag', '另一后援延迟 / 秒', 0, 6],
    ],
    '以开战为 0 秒。偏移、补牌和分段时刻是对照录像的模型假设。首次标记指降防生效时间。可单独指定某几轮标记，例如 3@86.7，强制该轮按此秒数生效。改轴时建议清空此项，比较纯推算的差异。',
  ],
  [
    '面板与练度',
    [
      ['atk1', '未花攻击', 1, 40000],
      ['atk3', '真纪攻击', 1, 40000],
      ['atk2', '茜攻击', 1, 40000],
      ['atk0', '首位前排攻击', 1, 40000],
      ['atk5', '日鞠攻击', 1, 40000],
      ['atk4', '第一后援攻击（记录用）', 0, 40000],
      ['support', '前排支援加攻', 0, 5000],
      ['critBase', '未花基础暴伤 %', 100, 500],
      ['extra', '全队额外乘区', 0.1, 5],
      ['markLv', '真纪 NS 等级', 1, 10, 1],
      ['makiEx', '真纪 EX 等级', 1, 5, 1],
      ['makiSteps', '真纪 EX 段距', { legacy: '原间隔', observed: '上神 · 41 刻起每 6 刻' }],
      [
        'makiWeights',
        '真纪 EX 分段',
        { auto: '随面板模式', equal: '总倍率均分 11 段', raw: '试算 11 段各 10%' },
      ],
      ['akaneNs', '茜 NS 等级', 1, 10, 1],
      ['ue2', '未花专二特效', true],
      ['himari2', '日鞠专二延长', true],
    ],
    '填战前面板，不含支援、技能增益。已含支援时将支援加攻设为 0。可点「按后援面板计算」将两位后排各自的攻击乘 10% 后向下取整相加。支援只从「前排支援加攻」读入，不再自动相加。S55 市街未花攻击 5,971 来自录像简介，日服市街沿用该示例。未花默认满级技能，真纪默认野外 SS 适性。',
  ],
  [
    '装备攻击加成',
    [
      ['tier', '非攻击副属性档 T', 7, 8, 1],
      ['gear1', '未花装备攻击 %', 0, 100],
      ['gear3', '真纪装备攻击 %', 0, 100],
      ['gear2', '茜装备攻击 %', 0, 100],
      ['gear0', '首位装备攻击 %', 0, 100],
      ['gear5', '日鞠装备攻击 %', 0, 100],
      ['gear4', '第一后援装备攻击 %（记录用）', 0, 100],
    ],
    '攻击面板已含装备。示例按野外 T7、市街 T8 满强化估算，装备与技能加攻按比例加算。茜两件都满强化时，T7 合计 38%，T8 合计 45%。夜明绘师的茜只有 T1 项链，取鞋的 30%。副属性档只改变手套的命中、会心及真纪和日鞠手表的会心、暴伤。未花暴伤和装备攻击比例请分别填写。',
  ],
  [
    '逐人装备与技能',
    [
      ['usePanel', '启用逐人副属性与战斗数值取整', true],
      ['d_uiGlove', '忧手套 T', 1, 8, 1],
      ['d_uiCharm', '忧护符 T', 1, 8, 1],
      ['d_uiPS', '忧被动', 1, 10, 1],
      ['d_uiNS', '忧普通技能', 1, 10, 1],
      ['d_makiSS', '真纪追加伤害等级', 1, 10, 1],
      ['d_makiGlove', '真纪手套 T', 1, 8, 1],
      ['d_makiWatch', '真纪手表 T', 1, 8, 1],
      ['d_himariWatch', '日鞠手表 T', 1, 8, 1],
      ['d_himariNS', '日鞠普通技能', 1, 10, 1],
      ['d_swimPS', '水忧被动', 1, 10, 1],
      ['d_swimCharm', '水忧护符 T', 1, 8, 1],
    ],
    '启用时使用各人的会心、命中和技能等级，真纪 EX 预设 11 等分。关闭时兼容 08 的副属性档与十段真纪。可单独改真纪分段，11 段各 10% 会使总倍率多 10%，仅供检验。上神段距固定 11 段，前 8 段用片尾跳血估计，后三段顺延。附伤仍按主击同刻计算。此处不改攻击加成比例、支援、未花基础暴伤，请在前两组分别填写。',
  ],
  [
    '普攻与效果开关',
    [
      ['mark', '真纪标记与追加伤害', true],
      ['normal', '普攻与依赖普攻的 NS', true],
      ['sub', '其他自动技能', true],
      [
        'mikaMotion',
        '未花普攻排法',
        {
          packet: '08 按轮合并',
          sequence: '实验 · 起手与换弹',
          flight: '实验 · 三枪与飞行',
          split: '实验 · 普攻逐枪',
        },
      ],
      ['entryTicks', '开局起手 / 刻', 0, 90, 1],
      ['restartTicks', 'EX 后起手 / 刻', 0, 90, 1],
      ['meteorTicks', '陨石相对 NS 起手 / 刻', 49, 150, 1],
      ['makiReload', '真纪换弹额外刻数', 0, 180, 1],
      ['friendPace', '同伴射击与换弹', { manual: '固定间隔', ui10: '实验 · 忧满副技能与茜换弹' }],
      ['start', '普攻起点 / 秒', 0, 20],
      ['period1', '未花间隔 / 秒', 0.6, 8],
      ['period3', '真纪间隔 / 秒', 0.6, 8],
      ['period2', '茜间隔 / 秒', 0.6, 8],
      ['period0', '首位前排间隔 / 秒', 0.6, 8],
    ],
    '每秒 30 刻。未花按轮次实验区分射击、换弹与被 EX 打断。起手模式试用 36、42、48 刻。飞行模式改为 50、54、58 刻，并把各弹能被打断的截止点提前 8 刻，陨石延迟至少 59 刻。逐枪模式把普攻拆到 13、16、19、22、25 刻，普通技能在 50、54、59 刻，陨石延迟至少 60 刻。建议从「情景对比」载入完整假设。同伴实验取忧每次 EX 起 20 秒内本人射击间隔乘 57/82，按每轮开头决定。茜换弹额外 72 刻。',
  ],
  [
    '随机试算',
    [
      ['goal', '目标时间 / 秒', 1, 300],
      ['trials', '试算次数', 50, 5000, 1],
      ['seed', '随机种子', 0, 9999999, 1],
    ],
    '相同配置、操作与种子可复现结果。目标超过战斗时限时按时限算。',
  ],
]
let c,
  LIVE,
  full = false,
  page = 'scope',
  activePart = 0,
  past = null,
  task = null,
  mcCache = null,
  dirty = false,
  benchmark = null
const flat = groups.flatMap((g) => g[1])
function value(o, k, v) {
  if (k === 'usePanel') {
    if (v !== undefined) o.panelStats = v ? o.panelStats || {} : false
    return !!o.panelStats
  }
  if (k.startsWith('d_')) {
    const key = k.slice(2),
      initial = { uiPS: 10, uiNS: 7, himariNS: 10, swimPS: 10, makiSS: 10 }[key] ?? o.tier
    if (
      v !== undefined &&
      o.panelStats &&
      (Object.hasOwn(o.panelStats, key) ||
        v !== initial ||
        (key === 'uiCharm' && L.patterns[o.team][0] === '忧') ||
        (key === 'swimCharm' && L.patterns[o.team][0] === '水忧'))
    )
      o.panelStats[key] = v
    return o.panelStats?.[key] ?? initial
  }
  let m = k.match(/^(atk|period|gear)(\d)$/),
    target = m ? o[m[1]] : o,
    key = m ? +m[2] : k
  if (v !== undefined) target[key] = v
  return target[key]
}
function status(s = '', bad = false) {
  $('info').textContent = s
  $('info').className = bad ? 'error' : ''
}
function assert(ok, msg) {
  if (!ok) throw Error(msg)
}
function valid(o) {
  assert(
    typeof o.id === 'string' &&
      Object.hasOwn(L.reference, o.id) &&
      typeof o.team === 'string' &&
      Object.hasOwn(L.patterns, o.team),
    '预设和队伍不一致。',
  )
  assert(
    typeof o.plan === 'string' &&
      o.plan.length <= 4000 &&
      Array.isArray(o.atk) &&
      o.atk.length === 6 &&
      Array.isArray(o.gear) &&
      o.gear.length === 6 &&
      Array.isArray(o.period) &&
      o.period.length === 4 &&
      Array.isArray(o.deck) &&
      o.deck.length === 6 &&
      o.deck.every(Number.isInteger),
    '格式不符，请选择本工具导出的 JSON。',
  )
  for (let [k, n, t, h, step] of flat) {
    let v = value(o, k)
    if (t === true) assert(typeof v === 'boolean', '参数无效 ' + n)
    else if (t === 'text') assert(typeof v === 'string' && v.length < 300, '转场参数太长。')
    else if (typeof t === 'object') assert(Object.hasOwn(t, v) && typeof v === 'string', '选项无效 ' + n)
    else
      assert(
        Number.isFinite(v) && v >= t && v <= h && (step !== 1 || Number.isInteger(v)),
        n + ' 应在 ' + t + ' 到 ' + h + ' 之间。',
      )
  }
  assert(o.phase2 >= o.phase3, 'P2 血线应不低于 P3。')
  assert(
    o.panelStats === false ||
      (o.panelStats !== null && typeof o.panelStats === 'object' && !Array.isArray(o.panelStats)),
    '逐人练度设置无效。',
  )
  L.prep(o)
  return o
}
function makeControls() {
  $('settings').innerHTML = groups
    .map(
      ([title, fields, note], i) =>
        '<details ' +
        (!i ? 'open' : '') +
        '><summary>' +
        title +
        '</summary><div class="fields">' +
        fields
          .map(([k, n, t, h, step]) => {
            let id = 'v' + k,
              html =
                typeof t === 'object'
                  ? '<select id="' +
                    id +
                    '">' +
                    Object.entries(t)
                      .map(([a, b]) => '<option value="' + a + '">' + b + '</option>')
                      .join('') +
                    '</select>'
                  : '<input id="' +
                    id +
                    '" ' +
                    (t === true
                      ? 'type="checkbox"'
                      : t === 'text'
                        ? 'type="text" maxlength="280"'
                        : 'type="number" min="' + t + '" max="' + h + '" step="' + (step || 'any') + '"') +
                    '>'
            return t === true
              ? '<label class="chk">' + html + n + '</label>'
              : '<label' + (t === 'text' ? ' class="long"' : '') + '>' + n + html + '</label>'
          })
          .join('') +
        '</div><p>' +
        note +
        '</p></details>',
    )
    .join('')
  $('vcadence').onchange = showOptionalFields
  $('vusePanel').onchange = showOptionalFields
  $('vmikaMotion').onchange = showOptionalFields
  $('vsupport')
    .closest('.fields')
    .insertAdjacentHTML(
      'afterend',
      '<div class="tools"><button type="button" id="supportBtn">按后援面板计算</button><span class="minor" id="supportTip"></span></div>',
    )
  $('supportBtn').onclick = () => {
    const a = $('vatk4').valueAsNumber,
      h = $('vatk5').valueAsNumber
    const support = Math.floor(a / 10) + Math.floor(h / 10)
    if (!(a > 0 && h > 0 && support <= 5000)) {
      $('supportTip').textContent = '请先填两位后援的有效攻击面板。'
      return
    }
    $('vsupport').value = support
    $('supportTip').textContent = Math.floor(a / 10) + ' + ' + Math.floor(h / 10) + ' = ' + support
    invalidate()
  }
  $('vphaseMode').onchange = () => {
    showPhaseFields()
    invalidate()
  }
  $('vversion').onchange = () => {
    const old = $('vversion').value === 'old'
    for (const [k, v] of Object.entries(
      old
        ? { hp: 7e6, groggy: 21e5, phase2: 4e6, phase3: 15e5 }
        : { hp: 77e5, groggy: 231e4, phase2: 462e4, phase3: 1925e3 },
    ))
      $('v' + k).value = v
    $('vstorm').checked = old
    invalidate()
  }
}
function showOptionalFields() {
  const mode = $('vcadence').value
  for (const k of ['first', 'interval', 'last']) $('v' + k).closest('label').hidden = mode !== 'uniform'
  $('voffsets').closest('label').hidden = mode !== 'custom'
  for (const k of ['entryTicks', 'restartTicks', 'meteorTicks'])
    $('v' + k).closest('label').hidden = $('vmikaMotion').value === 'packet'
  const role = names()[0]
  for (const [k] of flat)
    if (k.startsWith('d_')) {
      $('v' + k).closest('label').hidden =
        !$('vusePanel').checked ||
        (k.startsWith('d_ui') && role !== '忧') ||
        (k.startsWith('d_swim') && role !== '水忧')
    }
}
function showPhaseFields() {
  let auto = $('vphaseMode').value === 'estimated'
  $('vmove').closest('label').hidden = auto
  const pane = $('vp2Wait').closest('details')
  pane.hidden = !auto
  if (auto) pane.open = true
}
function read() {
  let o = structuredClone(c)
  o.plan = $('plan').value
  for (let [k, , t] of flat) {
    let el = $('v' + k)
    value(o, k, t === true ? el.checked : typeof t === 'number' ? el.valueAsNumber : el.value)
  }
  return valid(o)
}
function showDeck() {
  const choices = (list, x) =>
    '<select data-slot="' +
    x +
    '">' +
    list.map((v) => '<option ' + (names()[x] === v ? 'selected' : '') + '>' + v + '</option>').join('') +
    '</select>'
  $('deck').innerHTML =
    '<div class="hextra"><label>首位前排 ' +
    choices(['忧', '水忧', '水星野'], 0) +
    '</label><label>第一后援 ' +
    choices(['亚子', '春风华'], 4) +
    '</label><span class="minor">另四位固定为未花、茜、真纪和日鞠。换人会替换输入中对应角色和该位面板示例。</span></div><div class="fields">' +
    c.deck
      .map(
        (x, i) =>
          '<label>' +
          (i < 3 ? '起手 ' + (i + 1) : '后续 ' + (i - 2)) +
          '<select data-ix="' +
          i +
          '">' +
          names()
            .map((n, j) => '<option value="' + j + '" ' + (x === j ? 'selected' : '') + '>' + n + '</option>')
            .join('') +
          '</select></label>',
      )
      .join('') +
    '</div><p class="minor">选另一张牌会交换两个位置。手牌从左到右，打出的牌进入队尾。后续抽取顺序为预设推断。</p><button id="fixOpening" class="soft">按出牌推荐起手</button>'
  $('fixOpening').onclick = fixOpening
}
function fill() {
  for (let [k, , t] of flat) $('v' + k)[t === true ? 'checked' : 'value'] = value(c, k)
  showPhaseFields()
  showOptionalFields()
  $('supportTip').textContent = ''
  $('plan').value = c.plan
  $('vauraOff').closest('label').hidden = names()[0] !== '水星野'
  $('plan').rows = Math.min(7, Math.max(4, c.plan.split('\n').length))
  document.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('active', b.dataset.p === c.id))
  $('crew').innerHTML = names()
    .map(
      (n, x) =>
        '<button class="member" data-add="' +
        x +
        '" style="--accent:' +
        palette[x] +
        '" title="在末尾加上' +
        n +
        '"><span><b>' +
        n +
        '</b><i>' +
        L.costs[c.team][x] +
        '</i></span><small>' +
        (x < 4 ? '前排' : '后援') +
        ' · ' +
        roleFor(x) +
        '</small></button>',
    )
    .join('')
  $('syntax').textContent =
    '空格分隔　·　' +
    names()[0] +
    '@' +
    L.costs[c.team][0] +
    ' 为最低费用　·　未花:29 为最早秒数　·　' +
    names()[4] +
    '>真纪 指定目标'
  showDeck()
}
function handHint() {
  try {
    const o = read(),
      ops = L.parse(o),
      s = o.phaseMode === 'estimated' ? L.compile(o, ops).s : L.schedule(L.prep(o), ops)
    $('handHint').textContent =
      s.casts.length < ops.length
        ? '已超时'
        : '末尾牌槽　' +
          s.q
            .slice(0, 3)
            .map((x) => names()[x])
            .join(' · ')
  } catch {
    $('handHint').textContent = ''
  }
}
function stop() {
  resetSquads()
  if (task) task.terminate()
  task = null
  $('auto').textContent = '自动排轴'
}
function invalidate() {
  stop()
  dirty = true
  mcCache = null
  benchmark = null
  $('results').hidden = true
  $('caption').textContent = '已修改输入，等待回放。'
  handHint()
  status('点击「回放输入」更新结果，或点击「自动排轴」重新搜索。')
}
function saveUndo() {
  past = structuredClone(c)
  $('undo').disabled = false
}
function load(o) {
  stop()
  c = valid(o)
  past = null
  benchmark = null
  $('undo').disabled = true
  $('keep').value = 0
  full = false
  activePart = 0
  fill()
  run()
}
function run(msg = '') {
  stop()
  try {
    c = read()
    LIVE = L.compile(c)
    mcCache = null
    dirty = false
    $('results').hidden = false
    let b = LIVE
    $('caption').textContent =
      (c.terrain === 'field' ? '野外' : '市街') +
      '　/　' +
      (c.version === 'old' ? '历史' : '调整后') +
      ' INS　/　' +
      fmt(c.hp) +
      ' HP　/　防御 ' +
      fmt(c.def) +
      '　·　按期望伤害回放'

    let note =
      (b.s.casts.length > b.ncasts ? '击杀后另有 ' + (b.s.casts.length - b.ncasts) + ' 步备用。' : '') +
      (b.s.casts.length < b.ops.length ? '超时跳过 ' + (b.ops.length - b.s.casts.length) + ' 步。' : '')
    $('benchmark').hidden = !benchmark
    if (benchmark) {
      const { before, after, count, goal, mode } = benchmark
      $('benchmark').innerHTML =
        '<span>' +
        (mode === 'steady' ? '达标优先' : '速度优先') +
        '　' +
        goal +
        ' 秒内击杀，独立试算 ' +
        count +
        ' 局　<b>' +
        pct(before / count) +
        ' → ' +
        pct(after / count) +
        '</b></span><button data-mc="1">查看随机细节 ↘</button>'
    }
    status(
      (msg || '已回放 ' + b.ncasts + ' 次出牌。') + ' ' + note + ' 面板、普攻与弹时含估计，血量为模拟值。',
    )
    renderEntry()
    activePart = Math.min(activePart, Math.max(0, b.groups.length - 1))
    handHint()
    renderChart()
    openPage(page)
  } catch (e) {
    invalidate()
    status(e.message, true)
  }
}
function toggle(id, btn, label) {
  $(id).hidden = !$(id).hidden
  $(btn).textContent = $(id).hidden ? label : '收起' + label.slice(-2)
}
$('cfgBtn').onclick = () => toggle('settings', 'cfgBtn', '战斗参数')
$('deckBtn').onclick = () => toggle('deck', 'deckBtn', '换人与牌序')
$('loopBtn').onclick = () => {
  try {
    const o = read(),
      n = $('loopCount').valueAsNumber
    let z = L.repeatToEnd(o, n)
    assert(z.plan.length <= 4000, '展开后文字过长，请改用（…）×次数。')
    c = o
    saveUndo()
    benchmark = null
    c = { ...o, plan: z.plan }
    fill()
    run('循环末尾 ' + n + ' 步，已追加 ' + z.added + ' 步。')
  } catch (e) {
    status(e.message, true)
  }
}
$('deck').onchange = (e) => {
  if (e.target.dataset.slot !== undefined) {
    try {
      const original = read(),
        f = $('deck').querySelector('[data-slot="0"]').value,
        g = $('deck').querySelector('[data-slot="4"]').value
      let next = L.changeTeam(original, f, g)
      c = original
      saveUndo()
      c = next
      benchmark = null
      fill()
      run('已替换 ' + (+e.target.dataset.slot === 0 ? f : g) + '。改队后保留原轴，建议检查费用或重新排轴。')
    } catch (err) {
      showDeck()
      status(err.message, true)
    }
    return
  }
  let j = +e.target.value,
    i = +e.target.dataset.ix
  c.deck[c.deck.indexOf(j)] = c.deck[i]
  c.deck[i] = j
  showDeck()
  invalidate()
}
$('presets').onclick = (e) => {
  if (e.target.dataset.p) load(L.defaults(e.target.dataset.p))
}
$('restore').onclick = () => load(L.defaults(c.id))
$('settings').oninput = $('plan').oninput = invalidate
$('crew').onclick = (e) => {
  let b = e.target.closest('button')
  if (b) {
    $('plan').value = ($('plan').value.trim() + ' ' + names()[+b.dataset.add]).trim()
    invalidate()
  }
}
$('play').onclick = () => run()
$('undo').onclick = () => {
  if (past) {
    let a = c
    c = past
    past = a
    benchmark = null
    fill()
    run('已交换优化前后的输入。')
  }
}
function download(name, data, type) {
  let a = document.createElement('a'),
    u = URL.createObjectURL(new Blob([data], { type }))
  a.href = u
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 3000)
}
$('save').onclick = () => {
  try {
    let o = read()
    L.compile(o)
    download(
      'Binah-' + o.id + '.json',
      JSON.stringify({ format: 'binah-lab-4', config: o }, null, 2),
      'application/json',
    )
    status('已生成包含牌序、面板和技能轴的 JSON。')
  } catch (e) {
    status(e.message, true)
  }
}
$('load').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  try {
    let file = e.target.files[0]
    if (!file) return
    assert(file.size < 75000, '方案文件太大。')
    let z = JSON.parse(await file.text())
    assert(z.format === 'binah-lab-4', '请选择本版导出的方案。')
    let raw = z.config,
      clean = L.defaults(raw.id)
    for (let k of Object.keys(clean)) if (Object.hasOwn(raw, k)) clean[k] = raw[k]
    valid(clean)
    L.compile(clean)
    load(clean)
  } catch (err) {
    status('导入失败。' + err.message, true)
  } finally {
    e.target.value = ''
  }
}
$('auto').onclick = () => {
  if (task) {
    stop()
    status('已取消本次搜索，当前输入保持不变。')
    return
  }
  try {
    resetSquads()
    if (page === 'teams') teams()
    let input = read(),
      n = $('keep').valueAsNumber,
      mode = $('objective').value,
      carry = $('carry').checked
    let ops = L.parse(input)
    assert(
      Number.isInteger(n) && n >= 0 && n <= ops.length,
      '保留步数需为 0 到 ' + ops.length + ' 之间的整数。',
    )
    let prefix = ops.slice(0, n)
    L.schedule(L.prep(input), prefix)
    let workerText =
      $('core').textContent +
      '\nonmessage=e=>{try{const a=createLab().search(e.data.c,54,v=>postMessage({progress:v}),e.data.prefix,e.data.mode,e.data.carry);postMessage({a})}catch(x){postMessage({error:x.message})}}'
    let url = URL.createObjectURL(new Blob([workerText], { type: 'text/javascript' }))
    const worker = new Worker(url)
    task = worker
    URL.revokeObjectURL(url)
    $('auto').textContent = '停止搜索'
    status('正在比较费用和命中窗口…')
    worker.onmessage = (e) => {
      if (task !== worker) return
      let { progress, a, error } = e.data
      if (progress?.stage === 'tune') {
        status('正在微调出牌顺序和时刻 ' + progress.i + ' / ' + progress.total + '…')
        return
      }
      if (progress?.stage === 'pilot') {
        status('正在用独立种子试算候选 ' + progress.i + ' / ' + progress.total + '…')
        return
      }
      if (progress) {
        status(
          (progress.pass ? '转场方案 ' + progress.pass + '　' : '') +
            '正在搜索第 ' +
            progress.depth +
            ' 步　·　已检查 ' +
            fmt(progress.count) +
            ' 个候选　·　当前最佳 ' +
            (progress.kill ? sec(progress.kill) + ' 秒' : fmt(progress.damage) + ' 伤害'),
        )
        return
      }
      stop()
      if (error) {
        status(error, true)
        return
      }
      try {
        let updated = { ...input, plan: a.plan },
          r = L.compile(updated)
        assert(r.kill === a.kill && r.damage === a.damage, '候选回放不一致，保留原轴。')
        let change = '已生成可回放的轴。'
        benchmark = null
        let base = null
        try {
          base = L.compile(input)
        } catch {}
        if (base) {
          if (base.kill !== null && r.kill !== null) {
            change =
              r.kill === base.kill
                ? '预计用时同为 ' +
                  sec(r.kill) +
                  ' 秒，末击溢出伤害 ' +
                  fmt(base.margin) +
                  ' → ' +
                  fmt(r.margin) +
                  '。'
                : '预计用时 ' + sec(base.kill) + ' → ' + sec(r.kill) + ' 秒。'
          } else change = '预计扣血 ' + fmt(base.damage) + ' → ' + fmt(r.damage) + '。'
          if (a.plan === input.plan) change = '候选未超过原方案，已保留输入。'
          const before = L.trials(input),
            after = L.trials(updated)
          benchmark = {
            before: before.wins,
            after: after.wins,
            count: before.count,
            goal: Math.min(input.goal, input.time),
            mode,
          }
        }
        c = input
        saveUndo()
        c = updated
        fill()
        const pilot = a.pilot ? '先以每条 192 局筛选 ' + a.pilot.n + ' 条候选。' : ''
        run(
          '搜索 ' +
            fmt(a.count) +
            ' 个候选，' +
            (a.pass ? '比较 ' + a.pass + ' 套转场时段，' : '') +
            '固定前 ' +
            n +
            ' 步。' +
            pilot +
            change,
        )
      } catch (err) {
        status(err.message, true)
      }
    }
    worker.onerror = () => {
      stop()
      status('浏览器未能运行本地搜索线程，请用 Chrome 或 Edge 打开完整文件。', true)
    }
    worker.postMessage({ c: input, prefix, mode, carry })
  } catch (err) {
    stop()
    status(err.message, true)
  }
}
$('keep').oninput =
  $('objective').onchange =
  $('carry').onchange =
    () => {
      if (task) {
        stop()
        status('已更改搜索设置，请重新搜索。')
      }
    }
let ox = 96,
  ow = 961,
  chartWidth = 1080
const arc = {
  aura: '#1d9fbc',
  attack: '#159885',
  maki: '#e49432',
  akane: '#bc722c',
  critical: '#826bd1',
  swim: '#4399c0',
  clue: '#6f94a8',
}
function moveSummary(p) {
  const windows = p.moves.map(([a, b, w]) => (w ? 'P' + w + ' ' : '') + sec(a) + '–' + sec(b) + ' 秒')
  return p.phaseMode === 'estimated'
    ? '按血线估算　' + (windows.join('，') || '预计无转场') + '。虚弱和等待时间会影响估算。'
    : windows.length
      ? '灰色竖带是固定转场区间，改轴后不会随血量移动。'
      : ''
}
let graphEnd, chosen
function hpAt(t) {
  let a = LIVE.line,
    l = 0,
    h = a.length
  while (l < h) {
    let m = (l + h) >> 1
    if (a[m].t <= t) l = m + 1
    else h = m
  }
  return l ? a[l - 1].h : c.hp
}
function inventory(t) {
  return L.cardsAt(LIVE, t, false)
}
const xof = (t) => ox + (t * ow) / graphEnd,
  yhp = (h) => 31 + 105 * (1 - h / c.hp),
  yco = (q) => 193 - q * 4.2
function renderChart() {
  const b = LIVE,
    p = b.p,
    ref = obs(),
    points = ref?.checkpoints || [],
    finish = b.kill ?? p.limit
  chartWidth = Math.max(252, Math.min(1080, $('plot').clientWidth))
  ox = chartWidth < 680 ? 64 : 93
  ow = chartWidth - ox - (chartWidth < 680 ? 16 : 24)
  $('chart').setAttribute('viewBox', '0 0 ' + chartWidth + ' 356')
  graphEnd = full
    ? p.limit
    : Math.min(p.limit, Math.max(300, Math.ceil(Math.max(finish, L.f(points.at(-1)?.[1] || 0)) / 300) * 300))
  $('span').textContent = full ? '适合内容' : '全长 ' + c.time + ' 秒'
  $('span').disabled = !full && graphEnd === p.limit
  $('stats').innerHTML = [
    ['预计击杀', b.kill !== null ? sec(b.kill) + ' 秒' : '未击杀'],
    ['累计扣血', fmt(b.damage)],
    ['剩余 HP', fmt(b.hp)],
    ['未花 EX / 出牌', b.groups.length + ' / ' + b.ncasts],
    [
      '尾击双破甲',
      b.groups.filter((g) => g.tail?.dual).length + ' / ' + b.groups.filter((g) => g.tail).length,
    ],
  ]
    .map(([n, v]) => '<div><small>' + n + '</small><b>' + v + '</b></div>')
    .join('')
  $('legend').innerHTML = [
    ['#155ed3', '模拟 HP'],
    ...(ref ? [['#c96316', '原录像参照']] : []),
    ['#008679', '费用'],
    ['#8399ac', '虚弱阈值'],
    ['#e28b81', '未花尾击'],
  ]
    .map(([k, v]) => '<span><i class="dot" style="--c:' + k + '"></i>' + v + '</span>')
    .join('')
  const step =
    [1, 2, 5, 10, 15, 20, 25, 30, 45, 60, 75, 100].find(
      (a) => graphEnd / 30 / a <= Math.max(3, Math.min(12, Math.floor(ow / 51))),
    ) || 100
  const txt = (x, y, s, anchor = 'end', cl = '') =>
    '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" class="' + cl + '">' + s + '</text>'
  const rect = (x, y, w, h, color, r = 0) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    Math.max(0, w) +
    '" height="' +
    h +
    '" fill="' +
    color +
    '" rx="' +
    r +
    '"/>'
  let html = ''
  for (let t = 0; t <= graphEnd; t += 30 * step) {
    let x = xof(t)
    html += rect(x, 24, 1, 315, '#e4ebf1') + txt(x, 15, t / 30 + 's', 'middle')
  }
  for (let n of [1, 0.5, 0])
    html += txt(ox - 9, yhp(n * c.hp) + 4, n * 100 + '%') + rect(ox, yhp(n * c.hp), ow, 1, '#e5ecf3')
  for (let [a, z] of p.moves)
    if (a < graphEnd) html += rect(xof(a), 24, xof(Math.min(z, graphEnd)) - xof(a), 317, '#e1e7ed')
  let path = 'M' + ox + ' 31'
  for (let e of b.line) if (e.d) path += ' H' + xof(e.t) + ' V' + yhp(e.h)
  path += ' H' + xof(graphEnd)
  html +=
    '<path d="' +
    path +
    ' V136 H' +
    ox +
    ' Z" fill="#e2effc" opacity=".8"/><path d="' +
    path +
    '" fill="none" stroke="#175fd0" stroke-width="2.6"/>'
  for (let m of b.markers) {
    const x = xof(m.t)
    if (m.kind === 'stun') html += rect(x, 25, xof(Math.min(m.t + 300, graphEnd)) - x, 5, '#97acbd', 2)
    else
      html +=
        '<path d="M' +
        x +
        ' 32V135" stroke="#7795ad" stroke-dasharray="2 4"/>' +
        txt(Math.max(x - 2, ox + 15), m.name.startsWith('P2') ? 44 : 58, m.name.slice(0, 2))
  }
  for (let [v, tm, h] of points)
    if (L.f(tm) <= graphEnd)
      html +=
        '<circle cx="' +
        xof(L.f(tm)) +
        '" cy="' +
        yhp(Math.min(h, c.hp)) +
        '" r="' +
        (chartWidth < 680 ? 2.9 : 4.5) +
        '" fill="white" stroke="#cb6b22" stroke-width="1.8" ><title>录像 ' +
        tm +
        ' 秒，剩余 ' +
        fmt(h) +
        '</title></circle>'
  for (let g of b.groups)
    if (g.tail) {
      let x = xof(g.tail.t),
        y = yhp(g.hp)
      html += '<path fill="#dd7768" d="M' + x + ' ' + (y - 5) + 'l5 5 -5 5 -5 -5Z"/>'
    }
  html += txt(ox - 9, 176, '费用 0–10', 'end', 'axis') + rect(ox, 193, ow, 1, '#c9d7e5')
  let cp = 'M' + ox + ' 193 H' + xof(Math.min(finish, p.opening)),
    prev = { t: p.opening, co: 0 }
  for (let a of [...b.casts, { t: finish, before: inventory(finish).cost }]) {
    let cap = L.afford(p, prev, 10)
    if (p.hoshi)
      for (let u of (prev.auras || []).flat()) {
        if (u > prev.t && u < Math.min(a.t, cap)) cp += ' L' + xof(u) + ' ' + yco(L.rawCost(p, prev, u))
      }
    if (cap < a.t) cp += ' L' + xof(cap) + ' 151'
    cp += ' L' + xof(a.t) + ' ' + yco(a.before)
    if (a.x !== undefined) {
      cp += ' V' + yco(a.co)
      html +=
        '<circle cx="' +
        xof(a.t) +
        '" cy="' +
        yco(a.co) +
        '" r="3.5" fill="' +
        palette[a.x] +
        '"><title>' +
        p.names[a.x] +
        ' ' +
        sec(a.t) +
        's</title></circle>'
    }
    prev = a
  }
  html += '<path d="' + cp + '" stroke="#008679" stroke-width="1.8" fill="none"/>'
  let tracks = [
    ['maki', '真纪标记'],
    ['akane', '茜降防'],
    ['attack', '未花增攻'],
    ['critical', '未花暴伤'],
    ...(p.hoshi ? [['aura', '水星野圈']] : []),
    ...(p.city
      ? [
          ['swim', '水忧 EX'],
          ['clue', '水忧 NS'],
        ]
      : []),
  ]
  let pitch = p.city ? 21 : p.hoshi ? 25 : 28
  tracks.forEach(([key, title], i) => {
    let y = 208 + i * pitch
    html += txt(ox - 9, y + 12, title, 'end', 'axis') + rect(ox, y, ow, 15, '#f0f4f8', 4)
    for (let a of b.spans)
      if (a.key === key && a.t < finish) {
        let color = key === 'attack' && a.x === 0 ? '#8acabb' : arc[key],
          z = Math.min(a.end, finish)
        html += rect(xof(a.t), y, xof(z) - xof(a.t), 15, color, 3)
        if (xof(z) - xof(a.t) > 49 && key === 'attack')
          html +=
            '<text style="fill:#fff;font-size:11px" x="' +
            (xof(a.t) + 5) +
            '" y="' +
            (y + 11) +
            '">' +
            p.names[a.x] +
            '</text>'
      }
  })
  for (let e of b.line)
    if (e.kind === 'mika') {
      let x = xof(e.t)
      html += rect(
        x,
        e.part === 11 ? 205 : 336,
        e.part === 11 ? 2 : 1.5,
        e.part === 11 ? 140 : 8,
        e.part === 11 ? '#bc4e42' : '#5c7c96',
      )
    }
  html +=
    txt(ox - 9, 346, '未花命中', 'end', 'axis') +
    '<g id="cross" pointer-events="none"><path stroke="#152f46" stroke-width="1.5" stroke-dasharray="4 2" d="M0 22V349"/><circle id="hpDot" r="5" fill="#123858" stroke="white" stroke-width="2"/></g>'
  $('chart').innerHTML = html
  $('scrub').max = graphEnd
  $('explain').textContent =
    '点击时间线看手牌。红竖线是尾击，短线是前十段。P2 / P3 表示越过转场血线，灰色横条表示模型虚弱期。' +
    (p.ui ? '浅绿是忧，深绿是日鞠。' : '') +
    moveSummary(p) +
    (p.hoshi ? '水星野圈显示领域存续时间，个人覆盖以逐段标签为准。' : '')
  goto(b.groups[activePart]?.tail?.t ?? b.casts[0]?.t ?? 0)
}
function goto(t, follow = true) {
  let b = LIVE
  t = Math.min(graphEnd, Math.max(0, Math.round(t)))
  chosen = t
  let x = xof(t),
    h = hpAt(t),
    iv = inventory(Math.min(t, b.kill ?? t))
  $('cross').setAttribute('transform', 'translate(' + x + ' 0)')
  $('hpDot').setAttribute('cy', yhp(h))
  $('scrub').value = t
  if (follow) {
    let el = $('graphArea'),
      pos = (x / chartWidth) * el.scrollWidth
    if (pos - el.scrollLeft < 80 || pos - el.scrollLeft > el.clientWidth - 24)
      el.scrollLeft = pos - el.clientWidth * 0.55
  }
  let tags = b.spans
    .filter(
      (a) =>
        a.t <= t &&
        t < a.end &&
        ['maki', 'akane', 'aura', 'critical', 'attack', 'swim', 'clue'].includes(a.key),
    )
    .map((a) =>
      a.key === 'attack'
        ? b.p.names[a.x]
        : a.key === 'aura' && b.p.off[1].some(([s, z]) => s <= t && t < z)
          ? '圈外'
          : L.labels[a.key],
    )
  $('readout').innerHTML = [
    ['经过 / 倒计时', sec(t) + 's　' + clock(b.p.limit - t)],
    ['剩余 HP', fmt(h)],
    ['费用', h ? iv.cost.toFixed(2) : '—'],
    [
      '当前手牌 · 费用',
      h ? iv.hand.map((n, i) => (n === '补牌中' ? n : n + iv.prices[iv.ids[i]])).join('　') : '已结束',
    ],
    ['未花相关效果', h ? tags.join(' · ') || '—' : '—'],
  ]
    .map(([a, z]) => '<div><small>' + a + '</small><b>' + z + '</b></div>')
    .join('')
}
$('chart').onclick = (e) => {
  let r = $('chart').getBoundingClientRect()
  goto(((((e.clientX - r.left) * chartWidth) / r.width - ox) * graphEnd) / ow, false)
}
let resizeToken = 0
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeToken)
  resizeToken = requestAnimationFrame(() => {
    if (!dirty && LIVE) {
      let t = chosen
      renderChart()
      goto(t)
    }
  })
})
$('scrub').oninput = (e) => goto(+e.target.value)
$('span').onclick = () => {
  let t = chosen
  full = !full
  renderChart()
  goto(t)
}
function nav(dir) {
  const indices = [
    ...new Set([
      0,
      ...LIVE.line.filter((e) => e.kind === 'cast' || e.kind === 'buff' || e.part === 11).map((e) => e.t),
      graphEnd,
    ]),
  ].sort((a, b) => dir * (a - b))
  goto(indices.find((t) => (t - chosen) * dir > 0) ?? chosen)
}
$('next').onclick = () => nav(1)
$('prev').onclick = () => nav(-1)
function jump(t, label) {
  return '<button class="jump" data-go="' + t + '">' + (label || sec(t)) + '</button>'
}
function table(head, rows) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    head.map((n) => '<th>' + n + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (a) =>
          '<tr class="' +
          (a.muted ? 'muted' : a.hot ? 'hit' : '') +
          '">' +
          a.map((v) => '<td>' + v + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  )
}
function parts() {
  let b = LIVE
  if (!b.groups.length) {
    $('parts').innerHTML = '<p>本轴没有在时限内释放未花。其他伤害可在事件日志中查看。</p>'
    return
  }
  let html =
    '<div class="burst">' +
    b.groups
      .map((g, i) => {
        let hits = b.line.filter((e) => e.kind === 'mika' && e.group === g.cast)
        return (
          '<button data-part="' +
          i +
          '" class="' +
          (activePart === i ? 'active' : '') +
          '">EX ' +
          (i + 1) +
          '　' +
          sec(g.t) +
          ' 秒<strong>' +
          fmt(g.damage) +
          '</strong><span class="partsbar">' +
          Array.from({ length: 11 }, (_, j) => {
            let e = hits.find((r) => r.part === j + 1)
            return (
              '<i style="flex:' +
              (j === 10 ? 10 : 1) +
              ';background:' +
              (!e
                ? '#d4dfe9'
                : e.dual && e.himari && e.critical
                  ? '#098677'
                  : e.dual
                    ? '#efb655'
                    : '#c48373') +
              '"></i>'
            )
          }).join('') +
          '</span><small>双破甲 ' +
          g.dual +
          '/' +
          g.count +
          '　' +
          (g.tail ? '尾击 ' + sec(g.tail.t) + 's' : '无尾击记录') +
          '</small></button>'
        )
      })
      .join('') +
    '</div>'
  const g = b.groups[activePart],
    shots = b.line.filter((e) => e.kind === 'mika' && e.group === g.cast)
  html +=
    '<h3>第 ' +
    g.id +
    ' 次未花　·　' +
    jump(g.t, '定位出手') +
    '</h3><p>绿色为双破甲、日鞠和暴伤同时覆盖，黄色为双破甲但辅助不齐，棕红为破甲不齐。条宽按倍率绘制。灰色段未发生，可能因击杀、转场或超时。</p>'
  html += table(
    ['段', '经过秒', '增益与减益', '有效防御', '攻击', '暴击倍率', '扣血', '剩余 HP'],
    shots.map((e) => {
      let row = [
        e.part === 11 ? '尾击 50%' : e.part + ' · 5%',
        jump(e.t),
        e.tags || '—',
        fmt(e.def),
        fmt(e.atk),
        e.cm.toFixed(3),
        fmt(e.d),
        fmt(e.h),
      ]
      row.hot = e.part === 11
      return row
    }),
  )
  $('parts').innerHTML = html
  attachVerification(b, g)
}
function fixOpening() {
  try {
    let original = read(),
      a = L.openings(original)
    if (!a.best.best) throw Error('120 种起手和补牌都无法执行这条轴。请检查四步内是否重复使用同一张牌。')
    const deck = a.best.best.deck
    L.compile({ ...original, deck })
    c = original
    saveUndo()
    benchmark = null
    c = { ...original, deck }
    fill()
    page = 'routine'
    run('已按当前出牌选择起手。原文保留，补牌等待可能影响时间。')
  } catch (err) {
    status(err.message, true)
  }
}
function openReport() {
  const b = LIVE
  const o = L.openings(c, b),
    here = o.current,
    alt = o.best,
    anchored = L.anchorOpening(c, b, o)
  const title = (v) => v.map((x) => b.p.names[x]).join('、')
  const heading =
    '起手检查　·　六种补牌中 ' + here.legal + ' 种牌序可行，' + here.same + ' 种时刻与费用也相同'
  $('openReport').innerHTML =
    '<details id="openCheck"><summary>' +
    heading +
    '</summary>' +
    '<p>保持起手 ' +
    title(here.initial) +
    '，检查其余三张牌的所有排列。可行只看手里有没有这张牌，包括输入中的备用牌与超时牌。时刻相同还要求时限内步数、出手刻度与实付费用全部相同。这里的组合数不代表抽牌概率。</p>' +
    table(
      ['后续补牌顺序', '手牌检查', '首处差别', '预计击杀'],
      here.options.map((r) => {
        let how = '—'
        if (r.fail) how = '第 ' + r.fail + ' 步缺 ' + b.p.names[b.ops[r.fail - 1].x]
        else if (!r.same) {
          const z = L.compile({ ...c, deck: r.deck })
          const at = z.s.casts.findIndex((a, i) => a.t !== b.s.casts[i]?.t || a.cost !== b.s.casts[i]?.cost)
          how =
            at < 0
              ? '时限内少出 ' + (b.s.casts.length - z.s.casts.length) + ' 张'
              : '第 ' + (at + 1) + ' 步 ' + b.p.names[z.s.casts[at].x] + ' ' + sec(z.s.casts[at].t) + ' 秒'
        } else how = '时刻与费用相同'
        const row = [
          title(r.deck.slice(3)) + (r.current ? '　当前' : ''),
          r.fail ? '缺牌' : '可行',
          how,
          r.fail ? '—' : r.kill === null ? '未击杀' : sec(r.kill) + ' 秒',
        ]
        row.hot = r.current
        return row
      }),
    ) +
    '<p>20 组起手 × 6 种补牌中，' +
    o.total +
    ' 种可按顺序出牌。' +
    (alt.legal
      ? '建议起手 ' + title(alt.initial) + '，可行 ' + alt.legal + ' / 6，保持原时刻 ' + alt.same + ' / 6。'
      : '时限外仍有非法步骤，请先删去。') +
    (anchored && anchored.same > alt.same
      ? '将前四步改为本次出手秒数可保持 ' + anchored.same + ' / 6。采用时会重新排列文本并移除备注。'
      : '') +
    '</p>' +
    '<div class="tools">' +
    (alt.best && !alt.current ? '<button id="useDeck">只改起手与补牌</button>' : '') +
    (anchored && anchored.same > alt.same
      ? '<button id="anchor" class="soft">采用建议并锁定开局时刻</button>'
      : '') +
    '<button id="decksCsv">导出 120 种组合</button></div></details>'
  function use(n) {
    saveUndo()
    c = n
    benchmark = null
    fill()
    run('已采用建议起手，可点击「撤回改轴」恢复原输入。')
    $('openCheck').open = true
  }
  if ($('useDeck')) $('useDeck').onclick = () => use({ ...c, deck: alt.best.deck })
  if ($('anchor')) $('anchor').onclick = () => use(anchored.config)
  $('decksCsv').onclick = () => {
    const rows = [
      [
        '起手集合',
        '补牌顺序',
        '当前牌序',
        '首个缺牌步骤',
        '保持时间与费用',
        '时限内操作数',
        '预计击杀秒',
        '预计伤害',
      ],
    ]
    for (const g of o.groups)
      for (const r of g.options)
        rows.push([
          title(g.initial),
          title(r.deck.slice(3)),
          r.current ? '是' : '否',
          r.fail || '',
          r.same ? '是' : '否',
          r.count,
          r.kill == null ? '' : sec(r.kill),
          r.damage,
        ])
    csvFile('Binah-' + c.id + '-openings.csv', rows)
  }
}
function lagPanel() {
  const b = LIVE
  if (!b.casts.length) return
  const container = $('lagPanel')
  const goal = Math.min(c.time, c.goal)
  container.innerHTML =
    '<details id="lagCheck"><summary>哪一步最怕按慢了</summary><div class="row"><label>逐步单独延后 <select id="lagChoice" aria-label="单步延后时间"><option value="0.1">0.10 秒</option><option value="0.3" selected>0.30 秒</option><option value="0.5">0.50 秒</option><option value="1">1.00 秒</option></select></label><button id="lagCsv">导出延后对照</button></div><p>只改表中这一步，后续仍受原触发条件、费用与转场约束。差值按 ' +
    goal +
    ' 秒的剩余血量计算，正数表示 Boss 剩血变多。完整覆盖指未花各段命中时同时有茜、真纪、日鞠和暴伤增益。结果使用期望伤害，默认不抽样。</p><div id="lagContent"></div></details>'
  let last = null
  const draw = () => {
    const wait = Number($('lagChoice').value)
    if (wait === last) return
    last = wait
    const rows = L.delayScan(c, b, wait)
    const sort = rows
      .slice()
      .sort(
        (x, y) =>
          y.diff - x.diff ||
          y.hp - x.hp ||
          (y.kill ?? Infinity) - (x.kill ?? Infinity) ||
          x.damage - y.damage ||
          x.index - y.index,
      )
    const name = (r) => b.p.names[r.x]
    const best = sort[0],
      full = (r) => r.core.map((g) => '第 ' + g.id + ' 发 ' + g.prev + ' → ' + g.after).join('、') || '—'
    const message =
      best.diff > 0
        ? '第 ' +
          (best.index + 1) +
          ' 步 ' +
          name(best) +
          ' 对目标时血量影响最大，多剩 ' +
          fmt(best.diff) +
          ' HP。'
        : '单独推迟任一步都没有增加该目标时刻的剩血。请同时检查击杀时间。'
    $('lagContent').innerHTML =
      '<p><strong>' +
      message +
      '</strong></p>' +
      table(
        ['步骤', '角色', '原时间', '改后', '预计击杀', '目标剩血', '剩血差值', '完整覆盖段数变化'],
        sort.map((r, i) => {
          const row = [
            r.index + 1,
            name(r),
            jump(r.t),
            r.delayed === null ? '未执行' : sec(r.delayed),
            r.kill === null ? '未击杀' : sec(r.kill),
            fmt(r.hp),
            delta(r.diff),
            full(r),
          ]
          row.hot = i === 0 && r.diff > 0
          return row
        }),
      )
    $('lagCsv').onclick = () =>
      csvFile('Binah-' + c.id + '-delays.csv', [
        [
          '步骤',
          '学生',
          '原时间',
          '单步延后秒',
          '改后时间',
          '改后击杀',
          '目标秒',
          '目标时剩血',
          '变化量',
          '完整覆盖段数变化',
        ],
        ...rows.map((r) => [
          r.index + 1,
          name(r),
          sec(r.t),
          wait,
          r.delayed === null ? '' : sec(r.delayed),
          r.kill === null ? '' : sec(r.kill),
          goal,
          r.hp,
          r.diff,
          full(r),
        ]),
      ])
  }
  $('lagCheck').ontoggle = () => {
    if ($('lagCheck')?.open && container.isConnected) draw()
  }
  $('lagChoice').onchange = draw
}
function routine() {
  let b = LIVE,
    p = b.p
  let rows = b.s.casts.map((a, i) => {
    const targeted = a.x >= 4 || (a.x === 0 && !p.hoshi && !p.city)
    let op = p.names[a.x] + (targeted ? ' → ' + p.names[a.target] : '')
    let fallback = i >= b.ncasts
    let row = [
      i + 1,
      fallback ? sec(a.t) : jump(a.t),
      clock(p.limit - a.t),
      op,
      a.before.toFixed(2) + ' → ' + a.co.toFixed(2),
      a.cost + (a.cost < p.costs[a.x] ? ' ✓' : ''),
      p.names[a.next],
      a.q.map((x) => p.names[x]).join('　'),
      fallback ? '备用' : '已执行',
    ]
    row.hot = a.x === 1
    row.muted = fallback
    return row
  })
  $('routine').innerHTML =
    '<div id="openReport"></div><div id="lagPanel"></div><div class="row"><h3>整场出牌计划</h3><button id="deckCsv">导出计划 CSV</button></div><p>期望路径实际执行 ' +
    b.ncasts +
    ' 步。共排入 ' +
    rows.length +
    ' 步，灰色为预计击杀后的备用牌，存活时才会执行。✓ 表示减费。补牌列表示将补入的角色，需等待 ' +
    sec(p.refill) +
    ' 秒才可操作。' +
    (b.ops.length > rows.length ? '另有 ' + (b.ops.length - rows.length) + ' 步超出时限。' : '') +
    '</p>' +
    table(['序号', '经过秒', '倒计时', '操作与目标', '扣费前后', '实付', '补牌', '补牌后手牌', '状态'], rows)
  openReport()
  lagPanel()
  $('deckCsv').onclick = () => {
    const rows = [
      [
        '序号',
        '经过秒',
        '倒计时',
        '学生',
        '单体目标',
        '费用前',
        '费用后',
        '实付',
        '溢费',
        '补牌',
        '左槽',
        '中槽',
        '右槽',
        '期望路径',
      ],
    ]
    b.s.casts.forEach((a, i) =>
      rows.push([
        i + 1,
        sec(a.t),
        clock(p.limit - a.t),
        p.names[a.x],
        a.x >= 4 || (a.x === 0 && !p.hoshi && !p.city) ? p.names[a.target] : '',
        a.before.toFixed(4),
        a.co.toFixed(4),
        a.cost,
        a.overflow.toFixed(4),
        p.names[a.next],
        ...a.q.map((x) => p.names[x]),
        i < b.ncasts ? '已执行' : '备用',
      ]),
    )
    csvFile('Binah-' + c.id + '-plan.csv', rows)
  }
}
function handPanel(a, baseUrl, hand) {
  const b = LIVE
  const score = [{ yes: hand.passed, n: hand.total }, ...hand.score]
  const cards = ['整行一致', '费用整数', '三槽次序', '卡面费用']
    .map(
      (k, i) => '<div>' + k + '<b>' + (score[i].n ? score[i].yes + ' / ' + score[i].n : '—') + '</b></div>',
    )
    .join('')
  let sheet = [
    [
      '视频秒',
      '倒计时',
      '经过秒',
      '录像费用整数',
      '模型费用',
      '录像三槽',
      '模型三槽',
      '录像卡名',
      '录像卡费',
      '模型卡费',
      '一致',
      '画面节点',
      '视频链接',
    ],
  ]
  let rows = hand.rows.map((o) => {
    const { t, tm, v, expected, expectedNames, actorName, price, note, inTime, paid, ok } = o
    let real = expectedNames?.join(' · '),
      plan = inTime ? o.slotNames.join(' · ') : null
    const issue = o.checks
      .map((x, i) => (x === false ? ['费用', '牌序', '卡费'][i] : ''))
      .filter(Boolean)
      .join('、')
    const url = baseUrl + '?t=' + Math.floor(v)
    const outcome = ok === null ? '超时' : ok ? '一致' : issue + '有差异'
    sheet.push([
      v,
      clock(5400 - t),
      tm,
      expected,
      inTime ? o.cost.toFixed(3) : '',
      real,
      plan,
      actorName,
      price,
      inTime ? paid : '',
      outcome,
      note,
      url,
    ])
    let value = (a, b) => (a === null ? '—' : a + ' / ' + (inTime ? b : '—'))
    let row = [
      '<a target="_blank" rel="noopener" href="' + url + '">' + v.toFixed(2) + 's ↗</a>',
      inTime ? jump(t) : tm.toFixed(2),
      '<span class="' + (ok ? 'ok' : 'warn') + '">' + outcome + '</span>',
      value(expected, o.cost.toFixed(2)),
      actorName ? actorName + ' ' + value(price, paid ?? '不在手') : '—',
      real || '—',
      plan || '—',
      note,
    ]
    row.hot = ok === false
    return row
  })
  $('auditBody').innerHTML =
    '<div class="cards">' +
    cards +
    '</div><p>按画面可辨项比对。费用比较整数，卡费比较指定学生在该时刻的牌面数字，三槽从左到右。补牌位置按将补入的角色计。空白项不参与统计。原轴使用过这些线索推断牌序与操作时刻，因此一致率只衡量回放是否自洽。预计击杀后按备用牌序延续。</p><div class="row"><span class="minor">费用列按「录像 / 模型」排列</span><button id="handCsv">导出费用 CSV</button></div>' +
    table(['视频位置', '经过秒', '校对', '费用', '卡面费用', '录像三槽', '模型三槽', '画面节点'], rows)
  $('handCsv').onclick = () => csvFile('Binah-' + c.id + '-hand.csv', sheet)
  if (!b.s.casts.length || c.team !== L.defaults(c.id).team || hand.total === 0) return
  $('auditBody').insertAdjacentHTML(
    'beforeend',
    '<h3>哪段出手时间符合录像</h3><p>保留其他操作的触发条件，将所选牌的触发条件换成一个固定秒数，在当前出手时间前后各 3 秒内逐刻度测试。只比对本页有记录的费用和牌槽。后续牌仍会因费用、补牌或转场推迟。本项固定采用当前转场时段。</p><div class="hextra"><select id="testStep" aria-label="要核对的出牌">' +
      b.s.casts
        .map(
          (a, i) =>
            '<option value="' +
            i +
            '">第 ' +
            (i + 1) +
            ' 步　' +
            b.p.names[a.x] +
            '　' +
            sec(a.t) +
            ' 秒</option>',
        )
        .join('') +
      '</select><button id="findWindow">检查这一步</button></div><p id="foundTimes" role="status"></p>',
  )
  const select = $('testStep')
  select.value = Math.min(
    c.id === 'jp' ? 9 : c.id === 'auto' ? 13 : c.id === 'city' ? 3 : 2,
    b.s.casts.length - 1,
  )
  select.onchange = () => {
    $('foundTimes').textContent = ''
  }
  $('findWindow').onclick = () => {
    let j = +select.value,
      m = timingWindow(L, b, a, j)
    if (!m || !m.accepted.length) {
      $('foundTimes').textContent = '这个区间内没有可执行的时刻。'
      return
    }
    let ranges = m.ranges.map(([t, z]) => (t === z ? sec(t) : sec(t) + '–' + sec(z))).join('、')
    $('foundTimes').textContent =
      '在 ' +
      sec(m.lower) +
      '–' +
      sec(m.upper) +
      ' 秒内，最好能对上 ' +
      m.peak +
      ' / ' +
      hand.total +
      ' 个有记录的时点。符合这一结果的出手时间为 ' +
      ranges +
      ' 秒，共 ' +
      m.accepted.length +
      ' 个刻度。' +
      (m.peak < hand.total
        ? '仍有其他不一致，单改此牌不能全部消除。'
        : '这只能给出与采样相容的范围，无法据此确定按下技能的那一帧。')
  }
}
let auditPage = 'hp'
function showIndependent(a, b, baseUrl) {
  if (c.id === 'wild') {
    const original = L.defaults('field')
    const originalB = L.compile(original),
      unchecked = auditHand(L, originalB, a)
    const measure = (z) =>
      fmt(
        a.checkpoints.reduce(
          (sum, [, ts, h]) => sum + Math.abs((z.line.filter((e) => e.t <= L.f(ts)).at(-1)?.h ?? z.p.hp) - h),
          0,
        ) / a.checkpoints.length,
      )
    $('compare').insertAdjacentHTML(
      'beforeend',
      '<div class="holdout"><h3>同分的两局，能否直接照搬</h3><p>使用第一段 S39 的原始参数和操作，费用或牌槽对上 ' +
        unchecked.passed +
        ' / ' +
        unchecked.total +
        '，血量平均绝对误差 ' +
        measure(originalB) +
        '。当前输入的血量误差为 ' +
        measure(b) +
        '。点击下面的按钮可以在同一段录像上切换两套操作，面板和参数同步恢复到原始野外预设。</p><div class="tools"><button id="crossReplay">照搬第一段操作</button><button id="thisReplay">恢复本段操作</button></div></div>',
    )
    function switchPlan(useFirst) {
      saveUndo()
      benchmark = null
      c = L.defaults('wild')
      if (useFirst) c.plan = original.plan
      activePart = 0
      fill()
      run('正在将' + (useFirst ? '第一段 S39' : '本段复核') + '的操作对照第五段录像。')
    }
    $('crossReplay').onclick = () => switchPlan(true)
    $('thisReplay').onclick = () => switchPlan(false)
  }
  const probe = auditRefill(L, b, a)
  if (!probe.length) return
  const n = probe.filter((r) => r.inTime).length,
    m = probe.filter((r) => r.ok).length
  $('compare').insertAdjacentHTML(
    'beforeend',
    '<details id="blankProbe"><summary>单独检查补牌动画　·　' +
      m +
      ' / ' +
      n +
      ' 个画面的空槽数相同</summary><p>这里试验一个简化假设，刚打出的槽在接下来的 ' +
      sec(b.p.refill) +
      ' 秒内显示为空。游戏里卡片重新可见、可以拖动、可以释放的时刻可能不同，手动读帧也有偏差。本项单独统计，不合并进费用、顺序和卡费。可在「战斗参数」调整补牌等待来比较。</p>' +
      table(
        ['视频进度', '经过秒', '画面空槽', '模型等待补牌', '判断', '依据'],
        probe.map((r) => [
          '<a href="' +
            baseUrl +
            '?t=' +
            Math.floor(r.video) +
            '" target="_blank" rel="noopener">' +
            r.video.toFixed(2) +
            's ↗</a>',
          r.inTime ? jump(r.t) : r.time.toFixed(2),
          r.observed,
          r.inTime ? r.predicted : '—',
          !r.inTime ? '时限外' : r.ok ? '一致' : '有差异',
          r.note,
        ]),
      ) +
      '</details>',
  )
}
function compare() {
  const a = obs(),
    b = LIVE
  if (!a) {
    $('compare').innerHTML =
      '<h3><a href="https://note.com/oyooyoririri/n/n4fbe86df224c">日服手动轴原文</a></h3><p>这里只核对文字记录。原作者的首次击倒与二次爆发后 HP 是近似值。第二次忧与第三次未花依赖自动技能时机，这里用时间和费用估计。</p>' +
      table(
        ['节点', '作者记录', '本轴尾击后'],
        [0, 1].map((i) => [
          i + 1,
          i ? '约 220 万' : '460–470 万',
          b.groups[i]?.tail ? fmt(b.groups[i].hp) : '—',
        ]),
      )
    return
  }
  const hand = auditHand(L, b, a)
  const baseUrl = 'https://www.bilibili.com/video/' + a.video + '/'
  let same = JSON.stringify(c) === JSON.stringify(L.defaults(c.id))
  $('compare').innerHTML =
    '<div class="row"><h3><a target="_blank" rel="noopener" href="' +
    baseUrl +
    '">' +
    a.label +
    ' 原录像 ↗</a>　' +
    fmt(a.score) +
    ' 分</h3><span class="badge">' +
    (same ? '预设回放' : '已改输入 · 仅供对照') +
    '</span></div><div class="auditbar"><button id="byHp" class="' +
    (auditPage === 'hp' ? 'soft' : '') +
    '">血量 ' +
    a.checkpoints.length +
    ' 点</button><button id="byHand" class="' +
    (auditPage === 'hand' ? 'soft' : '') +
    '">费用与牌槽 ' +
    a.hand.length +
    ' 点</button></div><p>' +
    a.note +
    '</p><div id="auditBody"></div>'
  showIndependent(a, b, baseUrl)
  $('byHp').onclick = () => {
    auditPage = 'hp'
    compare()
  }
  $('byHand').onclick = () => {
    auditPage = 'hand'
    compare()
  }
  if (auditPage === 'hand') {
    handPanel(a, baseUrl, hand)
    return
  }
  let rows = [],
    errors = [],
    covered = 0,
    exports = [
      [
        '视频秒',
        '倒计时',
        '经过秒',
        '录像HP约',
        '模型HP',
        '差值',
        'P5',
        '中位数',
        'P95',
        '落入区间',
        '画面节点',
        '来源',
      ],
    ]
  const ticks = a.checkpoints.map((r) => L.f(r[1]))
  const bands = (b.bands ??= L.bands(c, ticks))
  for (let [i, [v, tm, h, msg]] of a.checkpoints.entries()) {
    let t = ticks[i],
      ok = t <= b.p.limit,
      sim = hpAt(t),
      d = sim - h,
      z = bands[i]
    let inside = z && h >= z.p05 && h <= z.p95
    let url = baseUrl + '?t=' + Math.floor(v)
    if (ok) errors.push(Math.abs(d))
    if (inside) covered++
    let row = [
      '<a target="_blank" rel="noopener" href="' + url + '">' + v.toFixed(2) + 's ↗</a>',
      ok ? jump(t, clock(5400 - t)) : clock(5400 - t),
      tm.toFixed(2),
      fmt(h),
      ok ? fmt(sim) : '—',
      ok ? '<span class="' + (inside ? 'ok' : 'warn') + '">' + delta(d) + '</span>' : '—',
      z ? fmt(z.p05) + ' – ' + fmt(z.p95) : '—',
      ok ? (inside ? '范围内' : '范围外') : '—',
      msg,
    ]
    row.error = ok ? Math.abs(d) : -1
    rows.push(row)
    exports.push([
      v,
      clock(5400 - t),
      tm,
      h,
      ok ? sim : '',
      ok ? d : '',
      z?.p05,
      z?.median,
      z?.p95,
      ok ? (inside ? '是' : '否') : '',
      msg,
      url,
    ])
  }
  let n = errors.length
  let diff = b.kill === null ? null : b.kill / 30 - a.duration
  let comparison =
    diff === null
      ? '模拟超时'
      : Math.abs(diff) < 1 / 60
        ? '相差不足一刻度'
        : (diff < 0 ? '模型早 ' : '模型晚 ') + Math.abs(diff).toFixed(2) + ' 秒'
  let cards = [
    ['实况用时', a.duration.toFixed(3) + ' 秒'],
    ['预计击杀对比', comparison],
    ['平均绝对差', n ? fmt(errors.reduce((s, v) => s + v, 0) / n) + ' HP' : '—'],
    ['位于 P5–P95 的点', covered + ' / ' + n],
  ]
  $('auditBody').innerHTML =
    '<div class="cards">' +
    cards.map(([n, v]) => '<div>' + n + '<b>' + v + '</b></div>').join('') +
    '</div>' +
    '<p>按游戏倒计时取样，小字为人工估读，视频进度仅供跳转。正差表示模型剩血更多。出牌、开费和部分动作参考了同一局。每个时间点的范围来自 ' +
    c.trials +
    ' 次随机回放，仅体现伤害波动。晚几帧爆炸也会造成很大的差值，样本之间有关联。</p>' +
    '<div class="row"><label><input type="checkbox" id="sortErrors"> 优先看差距大的节点</label><button id="obsCsv">导出对照 CSV</button></div><div id="obsTable"></div>'
  const draw = () => {
    $('obsTable').innerHTML = table(
      [
        '视频位置',
        '录像倒计时',
        '经过秒',
        '录像 HP ≈',
        '模型 HP',
        '差值',
        '模型 HP · P5–P95',
        '位置',
        '画面节点',
      ],
      $('sortErrors').checked ? [...rows].sort((a, b) => b.error - a.error) : rows,
    )
  }
  draw()
  $('sortErrors').onchange = draw
  $('obsCsv').onclick = () => csvFile('Binah-' + c.id + '-comparison.csv', exports)
}
function actors() {
  const b = LIVE,
    tot = c.team === L.defaults(c.id).team ? obs()?.totals : null
  let rows = names().map((n, i) => [
    n,
    fmt(b.totals[i]),
    pct(b.totals[i] / (b.damage || 1)),
    '<div class="comparebar"><i style="width:' +
      pct(b.totals[i] / (b.damage || 1)) +
      ';background:' +
      palette[i] +
      '"></i></div>',
    ...(tot ? [fmt(tot[i]), delta(b.totals[i] - tot[i])] : []),
  ])
  $('actors').innerHTML =
    '<h3>模型实际扣血 · 不计溢出</h3><p>按模型击杀或时限统计。' +
    (tot
      ? '右侧是原录像的最终伤害报告，计时不同也会影响总量。'
      : obs()
        ? '当前队伍与原录像不同，已隐藏逐人对照。'
        : '') +
    '</p>' +
    table(['角色', '模型伤害', '占比', '贡献', ...(tot ? ['录像结算', '差值'] : [])], rows) +
    '<p>' +
    [
      ['mika', '未花 EX'],
      ['aa', '普攻及追伤'],
      ['ex', '其他 EX'],
      ['ns', '自动技能'],
    ]
      .map(([k, n]) => n + ' ' + fmt(b.dmgByKind[k] || 0))
      .join('　') +
    '</p>'
}
function log() {
  let filter = $('filter').value
  const b = LIVE
  $('table').innerHTML = table(
    ['经过秒', '倒计时', '事件', '费用变化', '效果 / 覆盖', '扣血', '剩余 HP'],
    b.line
      .filter(
        (e) =>
          filter === 'all' ||
          (filter === 'key' ? ['cast', 'buff'].includes(e.kind) || e.part === 11 : e.kind === filter),
      )
      .map((e) => {
        let row = [
          jump(e.t),
          clock(b.p.limit - e.t),
          e.name,
          e.a ? e.a.before.toFixed(2) + ' → ' + e.a.co.toFixed(2) : '—',
          description(e),
          e.d ? fmt(e.d) : '—',
          fmt(e.h),
        ]
        row.hot = e.part === 11
        return row
      }),
  )
}
function description(e) {
  if (e.a)
    return '补入 ' + names()[e.a.next] + (e.a.overflow > 0.005 ? ' · 溢费 ' + e.a.overflow.toFixed(2) : '')
  if (e.kind === 'buff') return (e.override ? '覆盖 ' + e.override + '，' : '') + '至 ' + sec(e.end) + 's'
  return e.tags || '—'
}
function drawTrials() {
  let b = LIVE,
    mc = (mcCache ??= L.trials(c, c.trials, true)),
    goal = Math.min(c.goal, c.time)
  let chance = mc.wins / mc.count
  const z = 1.959964,
    n = mc.count,
    center = (chance + (z * z) / (2 * n)) / (1 + (z * z) / n),
    rad = (z * Math.sqrt((chance * (1 - chance) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n)
  let data = [
    ['目标 ' + goal + ' 秒内击杀', pct(chance)],
    ['时限内击杀', (mc.kills?.n || 0) + ' / ' + mc.count],
    ['击杀局中位用时', mc.kills ? sec(mc.kills.median) + ' 秒' : '—'],
    ['目标时平均剩血', fmt(mc.goal.mean)],
  ]
  const needed = L.atkNeeded(c)
  const rows = L.sensitivity(c)
  $('mc').innerHTML =
    '<div class="cards">' +
    data.map(([a, v]) => '<div>' + a + '<b>' + v + '</b></div>').join('') +
    '</div><p>随机种子 ' +
    c.seed +
    '，目标内击杀 ' +
    mc.wins +
    ' / ' +
    mc.count +
    ' 局。模型内达标率的 95% Wilson 区间约 ' +
    pct(Math.max(0, center - rad)) +
    ' 至 ' +
    pct(Math.min(1, center + rad)) +
    '。区间只反映抽样误差。每段的命中、暴击和稳定浮动独立取样。操作固定，转场按期望路径确定，各局共用同一时段。不含走位、敌方伤害、演出随机性或操作失误。可在「战斗参数 → 随机试算」中调整。</p>' +
    (mc.byHit.length
      ? table(
          ['尾击后剩余 HP', '发生局数', 'P5', '中位数', 'P95'],
          mc.byHit.map((a, i) => ['第 ' + a.id + ' 次', a.n, fmt(a.p05), fmt(a.median), fmt(a.p95)]),
        ) +
        '<p>只有实际发生该次尾击的局才进入统计。若部分 EX 在转场中断，序号按大招出手顺序保留。试算数值不代表真实通关概率。</p>'
      : '') +
    cleanup9(mc) +
    '<h3>哪项假设影响最大</h3><p>保持操作和其他参数不变，每行只改一项。以期望伤害结算，目标时间 ' +
    goal +
    ' 秒。' +
    (needed === null
      ? '未花面板攻击设为 40,000 仍不能在目标时刻击杀。'
      : needed === 1
        ? '即便未花面板攻击设为 1，其他输出也达到目标。'
        : '固定当前转场，只改变未花攻击，模型达到目标需要面板约 <strong>' +
          fmt(needed) +
          '</strong>，当前 ' +
          fmt(c.atk[1]) +
          '。这个数只用于判断差距，可能超过游戏可达到的面板。') +
    '</p>' +
    table(
      ['单独调整的项目', '预计击杀', '时间变化', '目标时剩血', '剩血变化', '尾击双破甲'],
      rows.map((x, i) => {
        let dt = x.kill !== null && b.kill !== null ? x.kill - b.kill : null
        let a = [
          x.name,
          x.kill !== null ? sec(x.kill) + ' 秒' : '未击杀',
          dt === null ? '—' : (dt > 0 ? '+' : '') + sec(dt) + ' 秒',
          fmt(x.hp),
          delta(x.hp - rows[0].hp),
          x.dual,
        ]
        a.hot = i === 0
        return a
      }),
    )
}
let squadJob = null,
  squadResults = null,
  squadMode = 'time',
  squadNotice = ''
function resetSquads() {
  if (squadJob) squadJob.terminate()
  squadJob = null
  squadResults = null
  squadNotice = ''
}
function teams() {
  const goal = Math.min(c.goal, c.time)
  $('teams').innerHTML =
    '<div class="row"><h3>同时比较六种编队</h3><div class="tools"><select id="squadMode" aria-label="编队比较目标"><option value="time">最快击杀</option><option value="steady">限时达标率</option></select><button id="squads" class="primary"></button></div></div>' +
    '<p>未花、茜、真纪和日鞠固定。先按位置替换当前轴，再为每一队从空白重新排到 ' +
    c.time +
    ' 秒，附带备用步骤。六队使用相同牌位顺序、地形和关卡参数，忽略上方的保留步数。重新排轴不参考原轴。每条新轴用种子 ' +
    c.seed +
    ' 独立于搜索试算 ' +
    fmt(c.trials) +
    ' 局。</p>' +
    '<p>替换学生时采用该位置的示例面板与技能延迟。支援加攻与回费基础值统一沿用输入。换入水星野时默认全队在圈内。当前转场按' +
    (c.phaseMode === 'estimated' ? '血线分别估算。' : '预填时段固定。') +
    (c.markAt ? '所有队均保留指定标记时刻。' : '') +
    ' 六队中有三种组合没有视频对照，结果仅用于筛选试打方案。</p>' +
    '<div id="squadStatus" class="minor" role="status"></div><div id="squadTable"></div>'
  $('squadMode').value = squadMode
  $('squadMode').disabled = !!squadJob
  $('squadMode').onchange = (e) => {
    squadMode = e.target.value
    squadResults = null
    squadNotice = ''
    draw()
  }
  $('squads').onclick = () => {
    if (squadJob) {
      squadJob.terminate()
      squadJob = null
      squadNotice = '已停止比较。已完成的方案仍可查看。'
      draw()
      return
    }
    if (task) {
      squadNotice = '上方还在自动排轴，请稍候。'
      draw()
      return
    }
    try {
      const source =
        $('core').textContent +
        '\nonmessage=e=>{try{let rows=createLab().teamStudy(e.data.c,e.data.mode,progress=>postMessage({progress}));postMessage({rows})}catch(ex){postMessage({error:ex.message})}}'
      let url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
      const w = new Worker(url)
      squadJob = w
      URL.revokeObjectURL(url)
      squadResults = []
      squadNotice = '正在准备六种编队…'
      draw()
      w.onmessage = (e) => {
        if (w !== squadJob) return
        const { rows, progress, error } = e.data
        if (progress) {
          if (progress.row) squadResults.push(progress.row)
          else
            squadNotice =
              '正在搜索 ' + progress.step + ' / 6　' + progress.front + '、' + progress.special + '…'
        } else {
          w.terminate()
          squadJob = null
          if (error) squadNotice = error
          else {
            squadResults = rows
            squadNotice =
              '已完成六队重排。按' +
              (squadMode === 'time' ? '模型击杀时间' : '本次试算达标率') +
              '排序，未击杀看剩余 HP。'
          }
        }
        if (page === 'teams') draw()
      }
      w.onerror = () => {
        if (w !== squadJob) return
        resetSquads()
        squadNotice = '无法运行本地搜索，请用 Chrome 或 Edge 打开完整文件。'
        if (page === 'teams') draw()
      }
      w.postMessage({ c, mode: squadMode })
    } catch (e) {
      resetSquads()
      squadNotice = e.message
      draw()
    }
  }
  function draw() {
    $('squads').textContent = squadJob ? '取消比较' : '六队分别排轴'
    $('squadMode').disabled = !!squadJob
    $('squadStatus').textContent = squadNotice
    const show = (r) => (!r ? '不兼容' : r.kill === null ? '剩 ' + fmt(c.hp - r.damage) : sec(r.kill) + ' 秒')
    const rows = squadResults || []
    if (!rows.length) {
      $('squadTable').innerHTML = ''
      return
    }
    $('squadTable').innerHTML =
      table(
        ['首位前排', '第一后援', '直接换人', '从头重排', '主轴 + 备用', goal + ' 秒达标', '达标局数', '操作'],
        rows.map((r, i) => {
          const row = [
            r.front,
            r.special,
            show(r.direct),
            show(r),
            r.count + ' + ' + r.backup,
            pct(r.wins / r.draws),
            r.wins + ' / ' + r.draws,
            '<button data-pick="' + i + '" ' + (squadJob ? 'disabled' : '') + '>采用新轴</button>',
          ]
          row.hot = r.team === c.team
          return row
        }),
      ) +
      '<div class="row"><span class="minor">着色行是当前阵容。采用后可撤回。</span><button id="squadCsv">导出编队比较</button></div>'
    $('squadCsv').onclick = () =>
      csvFile('Binah-' + c.id + '-squads.csv', [
        [
          '首位前排',
          '第一后援',
          '直接换人',
          '重排',
          '主轴步数',
          '备用步数',
          '达标时限',
          '达标局数',
          '试算次数',
          '搜索候选',
          '新轴',
        ],
        ...rows.map((r) => [
          r.front,
          r.special,
          show(r.direct),
          show(r),
          r.count,
          r.backup,
          goal,
          r.wins,
          r.draws,
          r.examined,
          r.config.plan,
        ]),
      ])
    $('squadTable').onclick = (e) => {
      if (e.target.dataset.pick === undefined || squadJob) return
      const chosen = rows[+e.target.dataset.pick]
      if (!chosen) return
      const next = valid(chosen.config)
      const b = L.compile(next)
      if (b.kill !== chosen.kill || b.damage !== chosen.damage) {
        squadNotice = '当前参数已改变，请重新比较。'
        draw()
        return
      }
      saveUndo()
      c = next
      benchmark = null
      page = 'routine'
      activePart = 0
      $('keep').value = 0
      fill()
      run('已采用 ' + chosen.front + '、' + chosen.special + ' 重排方案。可点击「撤回改轴」恢复。')
      $('stats').scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }
  draw()
}
function openPage(id) {
  page = id
  document.querySelectorAll('[data-page]').forEach((n) => {
    n.classList.toggle('active', n.dataset.page === id)
    $(n.dataset.page).hidden = n.dataset.page !== id
  })
  ;({ parts, scope: showScope, actors, compare, routine, teams, events: log, mc: drawTrials })[id]()
}
$('tabs').onclick = (e) => {
  if (e.target.dataset.page) openPage(e.target.dataset.page)
}
$('filter').onchange = log
$('results').addEventListener('click', (e) => {
  let a = e.target.closest('button')
  if (!a) return
  if (a.dataset.scope) {
    openPage('scope')
    $('tabs').scrollIntoView({ block: 'start' })
  }
  if (a.dataset.mc) {
    openPage('mc')
    $('tabs').scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  if (a.dataset.part !== undefined) {
    activePart = +a.dataset.part
    parts()
    let g = LIVE.groups[activePart]
    goto(g.tail?.t ?? g.t)
  }
  if (a.dataset.go !== undefined) {
    goto(+a.dataset.go)
    $('readout').scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
})
$('csv').onclick = () => {
  let rows = [
    [
      '经过秒',
      '倒计时',
      '事件',
      '费用前',
      '费用后',
      '扣费',
      '溢费',
      '补入',
      '状态说明',
      '有效防御',
      '预计攻击',
      '暴击倍率',
      '命中率',
      '分段原伤害',
      '实际扣血',
      '剩余HP',
      '左槽',
      '中槽',
      '右槽',
    ],
  ]
  for (let e of LIVE.line) {
    let iv = inventory(e.t)
    rows.push([
      sec(e.t),
      clock(LIVE.p.limit - e.t),
      e.name,
      e.a?.before.toFixed(4),
      iv.cost.toFixed(4),
      e.a?.cost,
      e.a?.overflow.toFixed(4),
      e.a ? names()[e.a.next] : '',
      description(e),
      e.def?.toFixed(2),
      e.atk?.toFixed(2),
      e.cm?.toFixed(5),
      e.hit?.toFixed(5),
      e.raw,
      e.d,
      e.h,
      ...iv.hand,
    ])
  }
  csvFile('Binah-' + c.id + '.csv', rows)
}
function csvFile(file, rows) {
  download(
    file,
    '\uFEFF' +
      rows.map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  )
}
makeControls()
load(L.defaults('hestia'))
