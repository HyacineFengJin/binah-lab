'use strict'
const L = require('./model'),
  data = require('./observations.json')
const { auditHand, timingWindow, auditRefill } = require('./evidence')
const fs = require('node:fs'),
  path = require('node:path')
const out = path.resolve(process.argv[2] || 'results')
fs.mkdirSync(out, { recursive: true })
const json = (f, v) => fs.writeFileSync(path.join(out, f), JSON.stringify(v, null, 2) + '\n')
const csv = (f, rows) =>
  fs.writeFileSync(
    path.join(out, f),
    '\uFEFF' +
      rows
        .map((row) => row.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(','))
        .join('\r\n') +
      '\r\n',
  )
function hpAt(b, t) {
  return b.line.filter((x) => x.t <= L.f(t)).at(-1)?.h ?? b.p.hp
}
const secs = (t) => (t === null ? null : +(t / 30).toFixed(3))
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const hpSheet = [
  [
    '样例',
    '视频进度秒',
    '战斗经过秒',
    '录像HP约',
    '模型HP',
    '模型减录像',
    'P5',
    'P50',
    'P95',
    '模型区间覆盖',
    '画面节点',
    '原视频',
  ],
]
const handSheet = [
  [
    '样例',
    '视频进度秒',
    '战斗经过秒',
    '录像费用整数',
    '模型费用',
    '录像牌槽',
    '模型牌槽',
    '观察卡名',
    '卡面费用',
    '模型卡费',
    '一致',
    '备注',
    '原视频',
  ],
]
const axes = [
  [
    '样例',
    '目标',
    '序号',
    '经过秒',
    '剩余秒',
    '技能',
    '目标学生',
    '费用前',
    '费用后',
    '消耗',
    '队列补牌',
    '下轮手牌',
    '备用',
  ],
]
const results = {},
  draws = 5000
function study(id) {
  const c = L.defaults(id),
    b = L.compile(c),
    v = data[id]
  const stats = { name: v?.label ?? '日服文字轴', goal: c.goal, seed: c.seed, draws }
  if (v) {
    const hand = auditHand(L, b, v),
      bands = L.bands(
        c,
        v.checkpoints.map((x) => L.f(x[1])),
        draws,
      )
    let abs = [],
      covered = 0
    const url = 'https://www.bilibili.com/video/' + v.video + '/?t='
    for (let [i, [video, t, h, name]] of v.checkpoints.entries()) {
      let sim = hpAt(b, t),
        band = bands[i]
      let ok = band.p05 <= h && h <= band.p95
      abs.push(Math.abs(sim - h))
      if (ok) covered++
      hpSheet.push([
        v.label,
        video,
        t,
        h,
        sim,
        sim - h,
        band.p05,
        band.median,
        band.p95,
        ok ? '是' : '否',
        name,
        url + Math.floor(video),
      ])
    }
    for (let r of hand.rows)
      handSheet.push([
        v.label,
        r.v,
        r.tm,
        r.expected,
        r.cost.toFixed(4),
        r.expectedNames?.join(' '),
        r.slotNames.join(' '),
        r.actorName,
        r.price,
        r.paid,
        r.ok ? '是' : '否',
        r.note,
        url + Math.floor(r.v),
      ])
    Object.assign(stats, {
      observed: v.duration,
      score: v.score,
      roleTotals: v.totals,
      expectedTotals: b.totals,
      hpCount: abs.length,
      mae: Math.round(mean(abs)),
      maxError: Math.max(...abs),
      covered,
      handCount: hand.total,
      handPass: hand.passed,
      hpAtFinish: hpAt(b, v.duration),
      atNeeded: L.atkNeeded(c),
      autoPhase: secs(L.compile({ ...c, phaseMode: 'estimated' }).kill),
    })
  }
  for (let mode of ['replay', 'time', 'steady']) {
    const z = mode === 'replay' ? { plan: c.plan } : L.search(c, 54, () => {}, [], mode, true)
    const u = { ...c, plan: z.plan, trials: draws },
      q = L.compile(u),
      m = L.trials(u)
    if (mode !== 'replay' && (q.kill !== z.kill || z.damage !== q.damage))
      throw Error('Search replay mismatch')
    stats[mode] = {
      kill: secs(q.kill),
      actions: q.ncasts,
      backup: q.s.casts.length - q.ncasts,
      bursts: q.groups.length,
      last: secs(q.s.t),
      damage: q.damage,
      hpAtGoal: q.goalHP,
      median: secs(m.kills?.median ?? null),
      wins: m.wins,
      kills: m.kills?.n || 0,
      pilot: z.pilot,
      examined: z.count,
    }
    json(id + '-' + mode + '.json', { format: 'binah-lab-4', config: u })
    q.s.casts.forEach((a, i) =>
      axes.push([
        stats.name,
        mode,
        i + 1,
        secs(a.t),
        secs(q.p.limit - a.t),
        q.p.names[a.x],
        a.x >= 4 || (q.p.ui && a.x === 0) ? q.p.names[a.target] : '',
        a.before.toFixed(4),
        a.co.toFixed(4),
        a.cost,
        q.p.names[a.next],
        a.q.map((x) => q.p.names[x]).join(' '),
        i >= q.ncasts ? '是' : '否',
      ]),
    )
  }
  results[id] = stats
  console.log(
    id,
    stats.replay.kill,
    stats.time.kill,
    stats.steady.kill,
    'wins',
    stats.replay.wins,
    stats.time.wins,
    stats.steady.wins,
    'HP MAE',
    stats.mae,
    'covered',
    stats.covered,
  )
}
for (let id of ['field', 'city', 'auto', 'jp', 'wild', 'note', 'hestia', 'snow', 'yumi', 'otogi']) study(id)
// A separated calibration experiment. The first three post-opening anchors
// of the city video are used only here, never for the default loadouts.
const errors = (id, support, min, max) => {
  const b = L.compile({ ...L.defaults(id), support })
  return data[id].checkpoints.filter((a) => a[1] >= min && a[1] <= max).map(([, t, h]) => hpAt(b, t) - h)
}
let best = Infinity,
  fit = 0
for (let s = 0; s <= 1200; s++) {
  const err = mean(errors('city', s, 41, 62).map((x) => x * x))
  if (err < best) {
    best = err
    fit = s
  }
}
const split = [640, fit].map((support) => {
  const mae = (...args) => Math.round(mean(errors(args[0], support, args[1], args[2]).map(Math.abs)))
  const rmse = (id, a, b) => Math.round(Math.sqrt(mean(errors(id, support, a, b).map((x) => x * x))))
  return {
    support,
    fitRmse: rmse('city', 41, 62),
    lateRmse: rmse('city', 62.01, 180),
    jpRmse: rmse('jp', 0, 180),
    train: mae('city', 41, 62),
    late: mae('city', 62.01, 180),
    jp: mae('jp', 0, 180),
  }
})
console.log('split', split)
const jp = L.defaults('jp'),
  window = timingWindow(L, L.compile(jp), data.jp, 9)
const timingOutput = [
  [
    '样例',
    '策略',
    '步骤',
    '卡名',
    '原秒数',
    '延后秒数',
    '实际秒数',
    '预计击杀秒',
    '目标剩血',
    '剩血差',
    '完整覆盖段数变化',
  ],
]
const deckOutput = [
  ['样例', '初始三张', '后续三张', '当前牌序', '首个不合法步', '时间与费用都相同', '预计击杀秒', '伤害'],
]
const teamOutput = [
  [
    '场景',
    '第一前排',
    '第一后援',
    '直接换人击杀',
    '直接换人剩余HP',
    '重排击杀',
    '重排主轴',
    '重排备用',
    '达标秒数',
    '达标次数',
    '试算次数',
    '导入文件',
  ],
]
const refillOutput = [['样例', '视频秒', '战斗经过秒', '画面空槽', '模型等待补牌', '一致', '节点', '原视频']]
let decks = {},
  teams = {}
for (const [id, r] of Object.entries(results)) {
  const c = L.defaults(id),
    b = L.compile(c),
    v = data[id],
    a = L.openings(c, b),
    pinned = L.anchorOpening(c, b, a)
  if (v)
    for (const x of auditRefill(L, b, v))
      refillOutput.push([
        r.name,
        x.video,
        x.time,
        x.observed,
        x.predicted,
        x.ok ? '是' : '否',
        x.note,
        'https://www.bilibili.com/video/' + v.video + '/?t=' + Math.floor(x.video),
      ])
  const names = (idx) => idx.map((x) => b.p.names[x]).join(' ')
  for (let group of a.groups)
    for (let row of group.options)
      deckOutput.push([
        r.name,
        names(group.initial),
        names(row.deck.slice(3)),
        row.current ? '是' : '否',
        row.fail || '',
        row.same ? '是' : '否',
        row.kill == null ? '' : secs(row.kill),
        row.damage,
      ])
  decks[id] = {
    current: names(a.current.initial),
    legal: a.current.legal,
    same: a.current.same,
    alternate: names(a.best.initial),
    alternateLegal: a.best.legal,
    alternateSame: a.best.same,
    pinned: pinned?.same,
  }
  if (id === 'field')
    json('field-pinned.json', { format: 'binah-lab-4', config: { ...pinned.config, trials: draws } })
  for (let mode of ['replay', 'time', 'steady']) {
    const { config: u } = JSON.parse(fs.readFileSync(path.join(out, id + '-' + mode + '.json'), 'utf8'))
    const q = L.compile(u)
    for (let dt of [0.1, 0.3, 0.5, 1])
      for (let y of L.delayScan(u, q, dt)) {
        timingOutput.push([
          r.name,
          mode,
          y.index + 1,
          q.p.names[y.x],
          secs(y.t),
          dt,
          secs(y.delayed),
          secs(y.kill),
          y.hp,
          y.diff,
          y.core.map((g) => '第' + g.id + '发 ' + g.prev + '→' + g.after).join(' '),
        ])
      }
  }
}
fs.mkdirSync(path.join(out, 'teams'), { recursive: true })
for (let id of ['field', 'city']) {
  const c = { ...L.defaults(id), trials: draws },
    rows = L.teamStudy(c)
  teams[id] = []
  for (const q of rows) {
    const file = 'teams/' + id + '-' + q.team + '.json'
    teams[id].push({
      team: q.team,
      kill: secs(q.kill),
      wins: q.wins,
      direct: secs(q.direct.kill),
      directHP: c.hp - q.direct.damage,
    })
    json(file, { format: 'binah-lab-4', config: q.config })
    teamOutput.push([
      results[id].name,
      q.front,
      q.special,
      secs(q.direct.kill),
      c.hp - q.direct.damage,
      secs(q.kill),
      q.count,
      q.backup,
      c.goal,
      q.wins,
      draws,
      file,
    ])
  }
}
const other = L.compile(L.defaults('field')),
  wild = data.wild
const across = {
  copiedHand: auditHand(L, other, wild).passed,
  copiedMae: Math.round(mean(wild.checkpoints.map((a) => Math.abs(hpAt(other, a[1]) - a[2])))),
  n: wild.hand.length,
}
const sweep = [['补牌刻度', '补牌秒数', '费用和牌槽一致数', '费用和牌槽总数', '空槽一致数', '空槽总数']]
for (let frames = 0; frames <= 45; frames++) {
  let matches = 0,
    all = 0,
    blank = 0,
    total = 0
  for (let [id, v] of Object.entries(data)) {
    const u = { ...L.defaults(id), draw: frames / 30 },
      b = L.compile(u)
    const a = auditHand(L, b, v),
      r = auditRefill(L, b, v)
    matches += a.passed
    all += a.total
    blank += r.filter((x) => x.ok).length
    total += r.length
  }
  sweep.push([frames, secs(frames), matches, all, blank, total])
}
csv('refill.csv', refillOutput)
csv('refill-sweep.csv', sweep)
csv('teams.csv', teamOutput)
csv('delays.csv', timingOutput)
csv('openings.csv', deckOutput)

json('summary.json', {
  results,
  decks,
  teams,
  across,
  split,
  window: {
    start: secs(window.accepted[0]),
    end: secs(window.accepted.at(-1)),
    count: window.accepted.length,
  },
})
csv('hp.csv', hpSheet)
csv('hands.csv', handSheet)
csv('plans.csv', axes)

// Compare the fixed-window optimum with a version retuned for its own phases.
const phaseSheet = [
  [
    '样例',
    '原轴固定秒',
    '原轴估算秒',
    '速度轴固定秒',
    '同轴改估算秒',
    '估算转场重排秒',
    '重排尝试转场数',
    '重排P2/P3',
    '重排主轴',
    '重排备用',
    '目标秒',
    '达标次数',
    '试算次数',
    '方案文件',
  ],
]
fs.mkdirSync(path.join(out, 'phases'), { recursive: true })
for (let id of Object.keys(results)) {
  let config = { ...L.defaults(id), trials: draws, phaseMode: 'estimated' }
  let v = results[id]
  let fixed = JSON.parse(fs.readFileSync(path.join(out, id + '-time.json'), 'utf8')).config
  let old = L.compile(config),
    carried = L.compile({ ...fixed, phaseMode: 'estimated' })
  const reranked = L.search(config, 54, () => {}, [], 'time', true)
  let source = { ...config, plan: reranked.plan }
  let q = L.compile(source),
    m = L.trials(source)
  const phases = q.p.moves.map(([a, b, i]) => 'P' + i + ' ' + secs(a) + '–' + secs(b)).join(' / ') || '无转场'
  if (q.kill !== reranked.kill || q.damage !== reranked.damage) throw Error('Phase replay mismatch')
  const name = 'phases/' + id + '.json'
  json(name, { format: 'binah-lab-4', config: source })
  phaseSheet.push([
    v.name,
    v.replay.kill,
    secs(old.kill),
    v.time.kill,
    secs(carried.kill),
    secs(q.kill),
    reranked.pass,
    phases,
    q.ncasts,
    q.s.casts.length - q.ncasts,
    v.goal,
    m.wins,
    m.count,
    name,
  ])
  console.log('phase', id, secs(carried.kill), '->', secs(q.kill), phases)
}
csv('phases.csv', phaseSheet)
