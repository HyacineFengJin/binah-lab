'use strict'
// Fit the action clock separately from any HP comparison. Count both
// windows aligned and exact tick distances, including negative evidence.
const fs = require('node:fs'),
  path = require('node:path'),
  A = require('node:assert/strict')
const L = require('./model'),
  V = require('./variants'),
  M = require('./microscope'),
  R = require('./records')
const out = path.resolve(process.argv[2] || 'results/normal')
fs.mkdirSync(out, { recursive: true })
const states = Object.fromEntries(
  Object.keys(R.extra).map((id) => {
    const c = V.scenarios(L, id).find(
      (v) =>
        v.name === (id === 'field' ? '逐枪和两次实读标记' : id === 'otogi' ? '专三 · 六人面板' : '普攻逐枪'),
    ).c
    return [id, L.compile(c)]
  }),
)
const csv = (name, rows) => {
  A(rows.length >= 1 && rows.every((r) => r.length === rows[0].length))
  fs.writeFileSync(
    path.join(out, name + '.csv'),
    '\ufeff' +
      rows
        .map((a) => a.map((u) => '"' + String(u ?? '').replaceAll('"', '""') + '"').join(','))
        .join('\r\n') +
      '\r\n',
  )
}
const span = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => i + a)
const windows = (id) =>
  R.extra[id]
    .filter((r) => /^(?:aa[1-5]|ns[1-3]|banner|flat|flatNS|meteor)$/.test(r[0]))
    .map(([kind, n, v0, t0, h0, v1, t1, h1, amount]) => ({
      kind,
      n,
      v0,
      v1,
      l: L.f(t0) + 1,
      r: L.f(t1),
      amount,
      loss: h0 - h1,
    }))
function timeline(id, opt = {}) {
  const b = states[id]
  return L.emitMika(b.p, b.s, () => {}, opt)
}
const within = (t, a) => t != null && a.l <= t && t <= a.r
function coherent(id, options, omitTruncated = false) {
  const log = timeline(id, options)
  return windows(id).every((a) => {
    if (a.kind === 'banner') return within(log.skills[a.n - 1]?.t, a)
    const aa = a.kind.startsWith('aa') || a.kind === 'flat',
      seq = aa ? log.attacks : log.skills
    const row = seq[a.n - 1]
    if (!row) return false
    const hits = log.hits.filter((h) => h.serial === a.n && h.kind === (aa ? 'aa' : 'ns'))
    if (a.kind.startsWith('flat')) return !hits.some((h) => within(h.t, a))
    if (omitTruncated && aa && row.cutAt != null) return true
    const h = hits.find((h) => (a.kind === 'meteor' ? h.meteor : h.part === +a.kind[2]))
    return within(h?.t, a)
  })
}
// Each distinct hit type must use a single shared offset from its action.
// The field run is used for fitting. Do not infer a time from the size of a hit.
const training = windows('field')
const fit = [
  [
    '开场额外刻',
    'EX后起手刻',
    '首枪刻',
    '枪距刻',
    'NS第一枪',
    'NS第二枪',
    'NS第三枪',
    '陨石',
    '兼容普攻提前刻',
    '默认打断假设相容',
  ],
]
let bannerPairs = 0
for (let opening = 0; opening <= 90; opening++)
  for (let reentry = 0; reentry <= 60; reentry++) {
    const cal = timeline('field', { opening, reentry })
    if (training.some((a) => a.kind === 'banner' && !within(cal.skills[a.n - 1]?.t, a))) continue
    bannerPairs++
    const ranges = {},
      offsets = ['aa1', 'aa2', 'aa3', 'aa4', 'aa5', 'ns1', 'ns2', 'ns3', 'meteor']
    for (const k of offsets) {
      let lo = 0,
        hi = k === 'meteor' ? 150 : 90
      for (const a of training.filter((a) => a.kind === k)) {
        const t = (k.startsWith('aa') ? cal.attacks : cal.skills)[a.n - 1]?.t
        if (t == null) {
          lo = 1
          hi = 0
          break
        }
        lo = Math.max(lo, a.l - t)
        hi = Math.min(hi, a.r - t)
      }
      ranges[k] = span(lo, hi)
    }
    if (offsets.some((k) => !ranges[k].length)) continue
    for (const d of ranges.aa1)
      for (const g of span(1, 8)) {
        const aaOffsets = span(0, 4).map((n) => d + g * n)
        if (aaOffsets.some((t, i) => !ranges['aa' + (i + 1)].includes(t))) continue
        for (const x of ranges.ns1)
          for (const y of ranges.ns2)
            for (const z of ranges.ns3)
              for (const meteorOffset of ranges.meteor) {
                if (!(x < y && y < z && z < meteorOffset)) continue
                const opt = { opening, reentry, aaOffsets, nsOffsets: [x, y, z], meteorOffset }
                const lead = span(0, d).filter((aaLead) => coherent('field', { ...opt, aaLead }))
                if (lead.length)
                  fit.push([
                    opening,
                    reentry,
                    d,
                    g,
                    x,
                    y,
                    z,
                    meteorOffset,
                    lead.join('/'),
                    +coherent('field', opt),
                  ])
              }
      }
  }
const chosen = [55, 20, 13, 3, 50, 54, 59, 65]
A(fit.some((r) => chosen.every((v, i) => r[i] === v) && r[9]))
const check = [
  [
    '样例',
    '数据用途',
    '类别',
    '轮',
    '原片前秒',
    '原片后秒',
    '左刻含',
    '右刻含',
    '模型刻',
    '相差刻数',
    '符合时间窗',
    '总血差',
    '可拆金额',
    '下界',
    '上界',
    '金额符合',
    '两端放宽一刻',
    '普攻全提前一刻',
    '增益标签',
  ],
]
const summary = [
  ['样例', '校验数', '严格命中', '放宽一刻', '金额可读', '金额相容', '普攻提前一刻后符合时间窗数'],
]
for (const [id, b] of Object.entries(states)) {
  const rows = windows(id)
  const test = M.extraReview(
    L,
    b,
    R.extra[id].filter((r) => /^(?:aa[1-5]|ns[1-3]|banner|flat|flatNS|meteor)$/.test(r[0])),
  )
  const result = []
  for (const [i, a] of rows.entries()) {
    const q = test[i],
      when = q.when,
      flat = a.kind.startsWith('flat')
    const event = flat
      ? null
      : b.line.find((e) => e.x === 1 && e.t === when && (e.kind === 'ns' || e.kind === 'aa'))
    const dist = flat ? (q.inside ? 0 : null) : when == null ? null : Math.max(0, a.l - when, when - a.r)
    const early = a.kind.startsWith('aa') && when != null ? within(when - 1, a) : q.inside
    let use =
      id === 'field'
        ? '建模'
        : id === 'otogi' && (a.kind.startsWith('aa') || a.n < 3)
          ? '追加核对'
          : '与其他局对照'
    if (id === 'hestia') use = '打断假设参考'
    check.push([
      id,
      use,
      a.kind,
      a.n,
      a.v0,
      a.v1,
      a.l,
      a.r,
      when,
      dist,
      +q.inside,
      a.loss,
      a.amount,
      q.low,
      q.high,
      q.amountOk == null ? null : +q.amountOk,
      +(dist != null && dist <= 1),
      +early,
      event?.tags,
    ])
    result.push({
      good: q.inside,
      near: dist != null && dist <= 1,
      read: q.raw != null,
      in: q.amountOk,
      early,
    })
  }
  summary.push([
    id,
    result.length,
    ...['good', 'near', 'read', 'in', 'early'].map((k) => result.filter((q) => q[k]).length),
  ])
}
// Cancellations are unobservable if an actual shot can miss. Require every
// registered shot in a silent window to be absent only for this sensitivity test.
const grid = [['NS提前刻', '陨石不可取消刻', '野外一致', '上神一致', '合计一致']]
for (const shotLead of span(0, 30))
  for (const meteorCommit of span(0, 65)) {
    const opt = { shotLead, meteorCommit }
    const good = ['field', 'hestia'].map((id) => coherent(id, opt))
    grid.push([shotLead, meteorCommit, ...good.map(Number), +good.every(Boolean)])
  }
const good = grid.slice(1).filter((r) => r[4])
A(good.some(([x, y]) => x === 8 && y === 50))
const pick = (j) => [...new Set(good.map((r) => r[j]))]
csv('fit', fit)
csv('review', check)
csv('summary', summary)
csv('cancel', grid)
console.log(
  'banner pairs',
  bannerPairs,
  'solutions',
  fit.length - 1,
  'chosen',
  fit.find((r) => chosen.every((v, i) => r[i] === v)),
)
console.log(
  'cancel possibilities',
  good.length,
  'shot lead',
  pick(0),
  'commit',
  Math.min(...pick(1)),
  Math.max(...pick(1)),
)
console.table(summary)
