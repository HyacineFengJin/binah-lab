'use strict'
// Cost-only analysis. No simulator timing or HP labels in the inverse problem.
// A known total at a frame is enough to test the cost clock. Infer a total
// only when the order and pre/post observations uniquely determine it.
module.exports = function clocks({ clips, cases, orders, tick, sec, csv, L, link }) {
  const assert = require('node:assert/strict')
  const counts = {
    field: [3, 3, 3, 3, 2, 3, 3, 3, 3, 2, 3],
    city: [2, 2, 4, 3, 3, 2, 2, 3, 3, 2, 2, 3, 3, 2, 2, 3],
  }
  counts.hestia = counts.field.concat(5, 3)
  counts.snow = counts.yumi = counts.field
  // This check names the source of cost labels separately from the clock.
  const fitCases = { city: 'cityReview', field: 'fieldReview', hestia: 'base', snow: 'base', yumi: 'base' }
  const profile = [0.505, 0.5052, 0.505218]
  const { regen } = require('./data.json')
  assert.equal(regen.stat, 'RegenCost_Coefficient')
  assert.ok(regen.members.every((x) => x.base === 700) && regen.members.length === 8)
  const a = regen.members[0].base * (1 + regen.level10 / 10000)
  assert.equal((Math.floor(a) * 6) / 10000, profile[1])
  assert.ok(Math.abs((a * 6) / 10000 - profile[2]) < 1e-10)
  const charges = [],
    fits = [],
    bands = [],
    probes = [],
    series = {},
    holdout = []
  const round = (x) => Number(x.toFixed(8))

  function stamp(id) {
    const data = new Map(),
      clip = clips[id],
      rows = [...clip.hand, ...clip.traces]
    for (const [v, t, f] of rows) {
      if (f == null || t == null) continue
      if (data.has(tick(t))) assert.equal(f, data.get(tick(t)).f, id + ' fee t=' + t)
      data.set(tick(t), { k: tick(t), v, t, f })
    }
    return Array.from(data.values()).sort((a, b) => a.k - b.k)
  }
  for (const [id, seq] of Object.entries(orders)) {
    const costs = counts[id],
      job = cases.find((z) => z.id === id && z.key === fitCases[id])
    const b = L.compile(job.config)
    assert.deepEqual(
      b.s.casts.map((e) => e.cost),
      costs,
      id + ' price sequence',
    )
    assert.ok(!b.p.hoshi && b.s.waste === 0)
    const total = [0]
    for (const n of costs) total.push(total.at(-1) + n)
    const anchors = new Map()
    function put(k, n) {
      if (anchors.has(k)) assert.equal(anchors.get(k), n, id + ' anchor conflict ' + k)
      anchors.set(k, n)
    }
    const groups = new Map()
    for (const r of seq) {
      // An unreadable fee/time pair can give an outer action window but
      // should not add a fictitious point to the fixed-cost data.
      const key = [r.p0, r.p1].join('/')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(r)
    }
    for (const group of groups.values()) {
      const a = group[0],
        z = group.at(-1)
      if (a.p0) put(tick(a.p0), a.step - 1)
      if (z.p1) put(tick(z.p1), z.step)
    }
    // Between interrupted payment sequences a visible, stable hand can
    // sometimes identify the last paid card. Do not apply this rule to a
    // slot seen mid-animation. The counts remain conditional on no extra EX.
    const extra = {
      field: [
        [29, 2, '未茜真，未花瞄准'],
        [31.434, 5, '忧日真'],
        [52.967, 6, '未日真，未花瞄准'],
        [55.934, 9, '茜仍在且仅一费'],
        [61.334, 10, '未忧真，未花在手'],
      ],
      snow: [
        [54.7, 6, '日未真，未花瞄准'],
        [55.834, 9, '茜忧真'],
        [63.234, 10, '未忧真'],
      ],
      hestia: [
        [31.2, 2, '未亚真'],
        [53.067, 6, '日未真，未花瞄准'],
        [63, 10, '未忧真'],
      ],
    }
    const marked = new Map()
    for (const [t, n, why] of extra[id] || []) {
      if (!stamp(id).some((m) => m.k === tick(t))) continue
      put(tick(t), n)
      marked.set(tick(t), why)
    }
    const known = Array.from(anchors).sort((a, b) => a[0] - b[0])
    for (let j = 1; j < known.length; j++) assert.ok(known[j][1] >= known[j - 1][1])
    const assigned = []
    const all = stamp(id)
    for (const m of all) {
      const { k, t, f, v } = m
      const prior = known.findLast(([i]) => i <= k)?.[1] ?? 0
      const after = known.find(([i]) => i >= k)?.[1] ?? costs.length
      const keep = prior === after
      const paid = keep ? total[prior] : null
      const received = keep ? paid + f : null
      if (keep) assigned.push({ ...m, paid, received, prior })
      const fromReplay = b.s.casts.filter((e) => e.t <= k).reduce((s, e) => s + e.cost, 0)
      charges.push({
        样例: id,
        视频秒: v,
        战斗秒: t,
        战斗刻: k,
        画面费用: f,
        最少已付步数: prior,
        最多已付步数: after,
        按观测唯一已付费用: paid,
        按观测累计所得整数: received,
        用于反推: +keep,
        手牌辅助: marked.get(k) ?? null,
        复核方案同期已付: fromReplay,
        复核方案同期逻辑费条: +L.cardsAt(b, k).cost.toFixed(6),
        原片: link(id, v),
      })
    }
    series[id] = assigned
    // Fit k0 with a prefix only. Every integer k0 passing the prefix gets
    // its own row. The later tests use the observed payment totals, not the
    // simulator schedule. Retrospective diagnostic, no unseen validation set.
    for (const split of [35, 55])
      for (const q of profile) {
        const train = assigned.filter((m) => m.k <= tick(split))
        const test = assigned.filter((m) => m.k > tick(split))
        const matches = (k0, m) => Math.floor(((m.k - k0) * q) / 30 + 1e-8) === m.received
        const candidates = Array.from({ length: 91 }, (_, i) => i).filter((k0) =>
          train.every((m) => matches(k0, m)),
        )
        for (const k0 of candidates.length ? candidates : [null]) {
          const missed = k0 === null ? null : test.filter((m) => !matches(k0, m))
          holdout.push({
            样例: id,
            前段截止秒: split,
            回费率: q,
            前段读数: train.length,
            前段全对的起点数: candidates.length,
            开费刻: k0,
            后段读数: test.length,
            后段相同数: missed === null ? null : test.length - missed.length,
            后段不符战斗秒: missed?.map((m) => m.t).join('/') ?? null,
          })
        }
      }
    // At fixed velocity q, each observed whole count N locates a possible
    // onset k0 in the open-left, closed-right range (k-30*(N+1)/q, k-30*N/q].
    for (const q of profile) {
      for (const pad of [0, 1, 2]) {
        let lo = -Infinity,
          hi = Infinity,
          lr,
          hr
        for (const m of assigned) {
          const l = m.k - pad - (30 * (m.received + 1)) / q,
            h = m.k + pad - (30 * m.received) / q
          if (l > lo) {
            lo = l
            lr = m
          }
          if (h < hi) {
            hi = h
            hr = m
          }
        }
        const ok = Array.from(
          { length: Math.max(0, Math.floor(hi + 1e-9) - Math.floor(lo + 1e-9)) },
          (_, i) => Math.floor(lo + 1e-9) + i + 1,
        )
        if (!pad)
          for (const start of ok) {
            for (const m of assigned) assert.equal(Math.floor(((m.k - start) * q) / 30 + 1e-8), m.received)
          }
        fits.push({
          样例: id,
          回费率: q,
          去重读数: all.length,
          可唯一确定累计费用的读数: assigned.length,
          端点放宽刻: pad,
          偏移下界开区间: round(lo),
          下界战斗秒: lr.t,
          偏移上界闭区间: round(hi),
          上界战斗秒: hr.t,
          可容整数偏移刻: ok.join('/'),
          可容小数偏移: +(hi > lo + 1e-10),
        })
      }
    }
    for (const q of profile)
      for (const k0 of [58, 59, 60]) {
        const c = { ...job.config, rate: q, open: k0 / 30 }
        const r = L.compile(c)
        const mismatched = all.filter((m) => Math.floor(L.cardsAt(r, m.k).cost + 1e-8) !== m.f)
        const changed = r.s.casts
          .map((a, i) => (a.t === b.s.casts[i].t ? '' : i + 1 + '@' + (a.t - b.s.casts[i].t)))
          .filter(Boolean)
        probes.push({
          样例: id,
          方案: job.key,
          回费率: q,
          开费刻: k0,
          总读数: all.length,
          费用相同数: all.length - mismatched.length,
          费用不符战斗秒: mismatched.map((m) => m.t).join('/'),
          各步支付变化刻: changed.join(' '),
          溢费: round(r.s.waste),
          末发秒: sec(r.groups.at(-1).t),
          击杀秒: sec(r.kill),
        })
      }
  }
  // For a fixed offset k0, q must lie in the closed-left, open-right range
  // [30*N/(k-k0),30*(N+1)/(k-k0)) for each independent interval.
  function rateBand(id, rows, k0, pad) {
    let lo = 0,
      hi = Infinity,
      lr,
      hr
    for (const m of rows) {
      assert.ok(m.k > k0 + pad, id)
      const l = (30 * m.received) / (m.k + pad - k0),
        h = (30 * (m.received + 1)) / (m.k - pad - k0)
      if (l > lo) {
        lo = l
        lr = m
      }
      if (h < hi) {
        hi = h
        hr = m
      }
    }
    const ok = hi > lo + 1e-12
    if (!pad && ok)
      for (const m of rows) assert.equal(Math.floor(((m.k - k0) * (lo + hi)) / 60 + 1e-8), m.received)
    return {
      样例: id,
      有效读数: rows.length,
      开费刻: k0,
      端点放宽刻: pad,
      速率下界含: round(lo),
      下界战斗秒: lr.t,
      速率上界不含: round(hi),
      上界战斗秒: hr.t,
      存在可行值: +ok,
      通过的候选速率: profile.filter((q) => lo <= q + 1e-11 && q < hi - 1e-11).join('/'),
      lo,
      hi,
    }
  }
  const teamBands = [],
    summaries = []
  const allStages = ['field', 'snow', 'hestia', 'yumi', 'city']
  for (const pad of [0, 1, 2]) {
    const intervals = {}
    for (const [id, rows] of Object.entries(series)) {
      intervals[id] = []
      for (let k0 = 0; k0 <= 90; k0++) {
        const { lo, hi, ...b } = rateBand(id, rows, k0, pad)
        if (b.存在可行值) intervals[id].push({ lo, hi, k0 })
        if (b.存在可行值 || (k0 >= 57 && k0 <= 61)) bands.push(b)
      }
    }
    function narrow(ids, key) {
      const spans = []
      function next(lo, hi, chosen, j) {
        if (j === ids.length) {
          const same = new Set(chosen).size === 1
          spans.push([lo, hi, same])
          if (pad !== 0 && !same) return
          teamBands.push({
            样例: key,
            端点放宽刻: pad,
            偏移次序: ids.join('/'),
            开费刻: chosen.join('/'),
            公共速率下界含: round(lo),
            公共速率上界不含: round(hi),
            通过的候选速率: profile.filter((q) => lo <= q + 1e-11 && q < hi - 1e-11).join('/'),
          })
          return
        }
        for (const r of intervals[ids[j]]) {
          const l = Math.max(lo, r.lo),
            h = Math.min(hi, r.hi)
          if (h <= l + 1e-12) continue
          next(l, h, chosen.concat(r.k0), j + 1)
        }
      }
      next(0, Infinity, [], 0)
      for (const equal of [false, true]) {
        const a = spans.filter((r) => !equal || r[2]).sort((x, y) => x[0] - y[0])
        const union = []
        for (const [lo, hi] of a) {
          if (!union.length || union.at(-1)[1] < lo - 1e-11) union.push([lo, hi])
          else union.at(-1)[1] = Math.max(union.at(-1)[1], hi)
        }
        summaries.push({
          样例: key,
          端点放宽刻: pad,
          要求同开费刻: +equal,
          有解偏移组合: a.length,
          回费率并集左闭右开: union.map(([l, h]) => '[' + round(l) + ', ' + round(h) + ')').join(' | '),
          通过的候选速率: profile
            .filter((q) => union.some(([l, h]) => l <= q + 1e-11 && q < h - 1e-11))
            .join('/'),
        })
      }
    }
    narrow(allStages, '五局')
    narrow(['field', 'hestia'], '旧野外与六面板')
  }
  csv('charge', charges)
  csv('clock', fits)
  csv('rates', bands)
  csv('shared', teamBands)
  csv('shared-ranges', summaries)
  csv('rate-probe', probes)
  csv('holdout', holdout)
  console.table(
    fits
      .filter((r) => !r.端点放宽刻)
      .map((r) => [
        r.样例,
        r.回费率,
        r.去重读数,
        r.可唯一确定累计费用的读数,
        r.偏移下界开区间,
        r.偏移上界闭区间,
        r.可容整数偏移刻,
      ]),
  )
  console.table(probes.filter((x) => x.费用相同数 === x.总读数 && x.回费率 === 0.5052))
  console.log('Exact joint fit', teamBands.filter((r) => !r.端点放宽刻 && r.样例 === '五局').length)
}
