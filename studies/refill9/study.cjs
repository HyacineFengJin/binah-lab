'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const L = require('./engine.cjs')
const { clips, cases } = require('./data.json')
const W = require('./windows.cjs')
const tick = L.f
const sec = (k) => (k == null ? null : +(k / 30).toFixed(3))
assert.equal(tick(1), 30)
const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"'
function csv(file, rows) {
  assert.ok(rows.length > 0)
  const keys = Object.keys(rows[0])
  assert.ok(
    rows.every((r) => Object.keys(r).join() === keys.join()),
    file,
  )
  fs.writeFileSync(
    path.join(__dirname, file + '.csv'),
    '\uFEFF' +
      [keys, ...rows.map((r) => keys.map((k) => r[k]))].map((a) => a.map(quote).join(',')).join('\r\n') +
      '\r\n',
  )
}
const link = (id, v) => 'https://www.bilibili.com/video/' + clips[id].video + '/?t=' + Math.floor(v || 0)
function sample(id, t) {
  if (!t) return null
  const all = [...clips[id].hand, ...clips[id].traces].filter((x) => tick(x[1]) === tick(t))
  const z =
    all.findLast((x) => x[2] != null && x[0] != null) ?? all.findLast((x) => x[0] != null) ?? all.at(-1)
  assert.ok(z, id + ' no reading at t=' + t)
  return z
}
const video = (id, t) => sample(id, t)?.[0] ?? null
const fee = (id, t) => sample(id, t)?.[2] ?? null
function nearby(id, t) {
  const v = video(id, t)
  return v ?? clips[id].traces.filter((r) => r[0] != null && r[1] < t).at(-1)?.[0] ?? 0
}
const base = (id) => cases.find((c) => c.id === id && c.key === 'base').config
const clipsWithWindows = Object.keys(W)
const orders = {},
  annotations = []
for (const [id, rows] of Object.entries(W)) {
  const b = L.compile(base(id))
  const exact = (a) => !['约读', '遮费', '缺前帧', '遮时'].includes(a)
  orders[id] = rows.map(([step, slot, old, next, p0, p1, o, z0, z1, n, q, note]) => {
    const a = b.s.casts[step - 1]
    assert.equal(a.idx + 1, slot, id + step + ' slot')
    assert.equal(b.p.names[a.x], old, id + step + ' used')
    if (next && next !== '后援') assert.equal(b.p.names[a.next], next, id + step + ' replacement')
    for (const value of [p0, p1, o, z0, z1, n].filter(Boolean)) sample(id, value)
    assert.ok((!p0 || p0 < p1) && (!z1 || z0 <= z1) && (!z1 || !n || z1 < n) && (!o || !z0 || o < z0))
    return { id, step, slot, old, next, p0, p1, o, z0, z1, n, q, note, usable: exact(q) }
  })
}
// Each measured time is an integer battle tick. For the sensitivity tests
// every positive or negative observation may move independently by +/- pad.
// These are necessary outer bounds rather than jointly fitted timestamps.
const plus = (t, pad) => (t ? tick(t) + 1 - pad : null)
const upto = (t, pad) => (t ? tick(t) + pad : null)
const diff = (a, b) => (a == null || b == null ? null : Math.max(0, a - b))
function bounds(r, pad = 0) {
  const payL = plus(r.p0, pad),
    payH = upto(r.p1, pad)
  const offL = plus(r.o, pad),
    offH = upto(r.z0 || r.n, pad)
  const onL = plus(r.z1 || r.o, pad),
    onH = upto(r.n, pad)
  return {
    payL,
    payH,
    offL,
    offH,
    onL,
    onH,
    offMin: diff(offL, payH),
    offMax: diff(offH, payL),
    showMin: diff(onL, payH),
    showMax: diff(onH, payL),
    emptyMin: r.z0 ? Math.max(1, diff(onL, offH)) : null,
    emptyMax: r.z0 ? diff(onH, offL) : null,
  }
}
const rows = Object.values(orders).flat()
for (const r of rows) {
  const { id, step, slot, old, next, p0, p1, o, z0, z1, n, q, note } = r,
    b = bounds(r)
  assert.ok(b.showMax == null || b.showMin == null || b.showMin <= b.showMax)
  annotations.push({
    样例: id,
    步: step,
    槽: slot,
    消耗: old,
    换入: next,
    扣费依据: q,
    扣前视频秒: video(id, p0),
    扣后视频秒: video(id, p1),
    最后扣前战斗秒: p0 || null,
    首次已扣战斗秒: p1,
    扣前费: fee(id, p0),
    扣后费: fee(id, p1),
    旧牌末见战斗秒: o || null,
    空槽首见战斗秒: z0 || null,
    空槽末见战斗秒: z1 || null,
    新牌已见战斗秒: n || null,
    旧牌末见视频秒: video(id, o),
    空槽首见视频秒: video(id, z0),
    空槽末见视频秒: video(id, z1),
    新牌已见视频秒: video(id, n),
    扣至旧消失最少刻: b.offMin,
    扣至旧消失最多刻: b.offMax,
    空槽最少刻: b.emptyMin,
    空槽最多刻: b.emptyMax,
    扣至新牌最少刻: b.showMin,
    扣至新牌最多刻: b.showMax,
    扣至新牌最少秒: sec(b.showMin),
    扣至新牌最多秒: sec(b.showMax),
    说明: note,
    原片: link(id, nearby(id, p0 || p1)),
  })
}
csv('windows', annotations)
// A repeated slot can constrain the minimum logical delay even if the actual
// payment was later than the first usable moment. Never use the time at which
// a future card is first drawn on screen as a lower bound on readiness.
const pairs = []
for (const [id, seq] of Object.entries(orders)) {
  const b = L.compile(base(id))
  for (const r of seq) {
    const x = b.s.casts.findIndex((a, j) => j >= r.step && a.idx === r.slot - 1)
    const v = seq.find((w) => w.step === x + 1)
    if (!v || !v.p0) continue
    if (r.next) assert.equal(r.next, v.old)
    const u = bounds(r),
      w = bounds(v)
    const before = diff(u.onL, w.payH)
    pairs.push({
      样例: id,
      原步: r.step,
      再用步: v.step,
      槽: r.slot,
      首张: r.old,
      次张: v.old,
      原扣前: r.p0 || null,
      原扣后: r.p1,
      次扣前: v.p0,
      次扣后: v.p1,
      两扣最少刻: diff(w.payL, u.payH),
      两扣最多刻: diff(w.payH, u.payL),
      两扣最多秒: sec(diff(w.payH, u.payL)),
      付款早于可辨至少刻: before,
      付款早于可辨至少秒: sec(before),
      扣后仍见旧牌刻数: r.o ? Math.max(0, tick(r.o) - w.payH) : null,
      归属: v.q,
      原片: link(id, nearby(id, r.p0 || r.p1)),
    })
  }
}
csv('payments', pairs)
// Constant visual-delay test. Intersection is a necessary condition only.
// Empty intersection falsifies the hypothesis under this timing convention.
const visual = []
function overlap(list, pad, dimension, subset) {
  const data = list.filter((r) => r.usable).map((r) => ({ key: r.id + '-' + r.step, ...bounds(r, pad) }))
  const min = dimension + 'Min',
    max = dimension + 'Max'
  const lo = data.filter((x) => x[min] != null).sort((a, b) => b[min] - a[min])[0]
  const hi = data.filter((x) => x[max] != null).sort((a, b) => a[max] - b[max])[0]
  if (!lo || !hi) return
  visual.push({
    样本: subset,
    度量: dimension,
    各端点放宽刻: pad,
    下界数: data.filter((x) => x[min] != null).length,
    上界数: data.filter((x) => x[max] != null).length,
    公共下界刻: lo[min],
    下界来源: lo.key,
    公共上界刻: hi[max],
    上界来源: hi.key,
    区间相交: +(lo[min] <= hi[max]),
  })
}
for (const pad of [0, 1, 2, 3, 4, 5, 6, 7]) {
  for (const dimension of ['off', 'show', 'empty']) {
    overlap(rows, pad, dimension, 'all')
    for (const id of clipsWithWindows) overlap(orders[id], pad, dimension, id)
    overlap(
      orders.city.filter((r) => [7, 11].includes(r.step)),
      pad,
      dimension,
      'city7+11',
    )
  }
}
csv('visual', visual)
// Feasibility in a deliberately small timing-only model. G = global minimum
// spacing, D = minimum time to reuse the same slot, both in battle ticks.
// Earlier choices can only relax later lower bounds. Greedy earliest therefore
// proves infeasibility when it exceeds an upper bound. Omitted actions,
// affordability, targeting and actor-specific locks are outside this test.
function feasible(seq, D, G, pad) {
  const slots = [-Infinity, -Infinity, -Infinity, -Infinity]
  let prev = -Infinity,
    times = []
  for (const r of seq.filter((r) => r.usable)) {
    const { payL, payH } = bounds(r, pad)
    const t = Math.max(payL, prev + G, slots[r.slot] + D)
    if (t > payH) return { ok: false, at: r.id + '-' + r.step, times }
    prev = t
    slots[r.slot] = t
    times.push(r.step + '@' + sec(t))
  }
  return { ok: true, times }
}
const locks = []
for (const pad of [0, 1, 2, 3]) {
  for (const G of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    const tests = Array.from({ length: 46 }, (_, D) =>
      Object.fromEntries(clipsWithWindows.map((id) => [id, feasible(orders[id], D, G, pad)])),
    )
    const maxFor = (id) => tests.findLastIndex((r) => (id ? r[id].ok : Object.values(r).every((x) => x.ok)))
    const bound = maxFor(null),
      fail = tests[bound + 1]
    locks.push({
      各端点放宽刻: pad,
      全局最小间隔刻: G,
      共同最大同槽锁刻: bound,
      ...Object.fromEntries(clipsWithWindows.map((id) => [id, maxFor(id)])),
      再加一刻首先失败: fail
        ? Object.values(fail)
            .filter((x) => !x.ok)
            .map((x) => x.at)
            .join('/')
        : '扫描上界',
      可行示例:
        bound < 0
          ? ''
          : Object.entries(tests[bound])
              .map(([id, z]) => id + ' ' + z.times.join(' '))
              .join(' | '),
    })
  }
}
csv('logic', locks)
console.table(pairs.filter((p) => p.付款早于可辨至少刻 > 0).map(({ 原片, ...x }) => x))
console.table(visual.filter((r) => !r.各端点放宽刻 && r.度量 === 'show'))
console.table(locks.filter((r) => r.全局最小间隔刻 <= 2).map(({ 可行示例, ...x }) => x))
// Independent of whether all input plans match the observations. Only the
// replacement delay is changed in the one-factor sweep. A second sweep sets
// the global minimum gap to one tick as a separate stress test.
const changes = [],
  schedule = [],
  overview = []
function replay(c, byStep = null) {
  const p = L.prep(c),
    ops = L.parse(c)
  assert.equal(c.phaseMode, 'fixed')
  let s = L.init(p),
    last
  for (const [i, o] of ops.entries()) {
    const prev = s
    const delay = byStep?.[i + 1] ?? p.refill
    s = L.advance({ ...p, refill: delay }, s, o, true)
    assert.ok(s)
    const a = s.casts.at(-1)
    if (a.x !== 1) continue
    const src = prev.casts.findLastIndex((x) => x.next === 1)
    const lastUse = prev.casts.findLast((e) => e.x === 1)
    const origin = src < 0 ? 0 : prev.casts[src].t
    const drawGate = src < 0 ? 0 : origin + (byStep?.[src + 1] ?? p.refill)
    const actorGate = lastUse ? lastUse.t + p.lock[1] : 0
    assert.equal(prev.ready[1], Math.max(drawGate, actorGate))
    const costGate = Math.max(prev.t, L.afford(p, prev, a.cost))
    last = {
      step: i + 1,
      src: src + 1,
      origin,
      drawGate,
      actorGate,
      costGate,
      threshold: o.w,
      manual: o.t,
      paid: a.t,
    }
  }
  const events = L.build(p, s)
  L.prepare(p, events)
  const b = L.battle(p, events, true)
  assert.ok(b.kill != null && last && b.groups.at(-1).t === last.paid)
  return { ...b, p, s, funding: last }
}
function trial(job, b, d, g, scenario = 'scan', byStep = null) {
  const { id, key, config: c } = job
  const v = clips[id],
    deadline = tick(v.duration)
  const r = replay({ ...c, draw: d / 30, gap: g / 30 }, byStep)
  const a = r.funding
  const changed = r.s.casts
    .map((e, i) => (e.t === b.s.casts[i].t ? '' : i + 1 + '@' + (e.t - b.s.casts[i].t)))
    .filter(Boolean)
  const record = {
    样例: id,
    方案: key,
    实验: scenario,
    同槽锁刻: d,
    全局间隔刻: g,
    末发步: a.step,
    补入步: a.src,
    补入来源秒: sec(a.origin),
    同槽锁到秒: sec(a.drawGate),
    上次动作锁到秒: sec(a.actorGate),
    末发费用足够秒: sec(a.costGate),
    手填最早秒: sec(a.manual),
    末发支付秒: sec(a.paid),
    末发变化刻: a.paid - b.funding.paid,
    四项增益段数: r.groups.map((x) => x.full).join('/'),
    录像终点秒: sec(deadline),
    终点余血: r.line.filter((e) => e.t <= deadline).at(-1).h,
    击杀秒: sec(r.kill),
    击杀变化刻: r.kill - b.kill,
    各步起手变化刻: changed.join(' '),
  }
  changes.push(record)
  return record
}
for (const job of cases) {
  const { id, key, config: c } = job
  const b = replay(c),
    ref = L.compile(c)
  assert.deepEqual(
    b.line.map((e) => [e.t, e.h, e.name]),
    ref.line.map((e) => [e.t, e.h, e.name]),
  )
  const d = b.p.refill,
    g = b.p.minGap
  const fixed = trial(job, b, d, g, 'fixed')
  const delayed = (orders[id] || []).filter((r) => r.usable && bounds(r).showMin != null)
  const byStep = Object.fromEntries(delayed.map((r) => [r.step, bounds(r).showMin]))
  // This is deliberately wrong physically. It shows what happens if the
  // smallest observed display delay is used as a lock, one slot at a time.
  if (delayed.length) trial(job, b, d, g, 'visualStress', byStep)
  const list = Array.from({ length: 46 }, (_, i) => trial(job, b, i, g))
  const single = Array.from({ length: 14 }, (_, i) => trial(job, b, i, 1, 'oneGap'))
  const instant = list[0],
    same = list[d]
  assert.equal(same.击杀变化刻, 0)
  const cap = locks.find((r) => r.各端点放宽刻 === 0 && r.全局最小间隔刻 === 1).共同最大同槽锁刻
  const short = single.filter((r) => r.同槽锁刻 <= cap)
  const span = (arr, k) => [Math.min(...arr.map((x) => x[k])), Math.max(...arr.map((x) => x[k]))]
  const endRange = span(list, '末发变化刻')
  overview.push({
    样例: id,
    方案: key,
    方案名: job.name,
    同槽锁刻: d,
    全局间隔刻: g,
    录像秒: fixed.录像终点秒,
    同槽锁到秒: fixed.同槽锁到秒,
    动作锁到秒: fixed.上次动作锁到秒,
    费用满足秒: fixed.末发费用足够秒,
    手填最早秒: fixed.手填最早秒,
    末发秒: fixed.末发支付秒,
    清零后末发秒: instant.末发支付秒,
    全扫描末发最早变化刻: endRange[0],
    全扫描末发最晚变化刻: endRange[1],
    基准击杀秒: fixed.击杀秒,
    清零后击杀秒: instant.击杀秒,
    提前秒: sec(-instant.击杀变化刻),
    基准终点余血: fixed.终点余血,
    清零后终点余血: instant.终点余血,
    清零后各步变化刻: instant.各步起手变化刻,
    基准四效段: fixed.四项增益段数,
    清零后四效段: instant.四项增益段数,
    单刻间隔同槽上限刻: cap,
    单刻间隔区间最早击杀秒: span(short, '击杀秒')[0],
    单刻间隔区间最晚击杀秒: span(short, '击杀秒')[1],
    说明: job.why,
  })
  for (const [j, x] of b.s.casts.entries()) {
    const w = orders[id]?.find((r) => r.step === j + 1),
      q = w && bounds(w)
    schedule.push({
      样例: id,
      方案: key,
      步: j + 1,
      槽: x.idx + 1,
      消耗: b.p.names[x.x],
      模型换入: b.p.names[x.next],
      基准支付秒: sec(x.t),
      观测扣前秒: w?.p0 || null,
      观测已扣秒: w?.p1 || null,
      基准命中窗口: q?.payL == null ? null : +(x.t >= q.payL && x.t <= q.payH),
      付款变化刻:
        instant.各步起手变化刻
          .split(' ')
          .find((s) => s.startsWith(j + 1 + '@'))
          ?.split('@')[1] || 0,
    })
  }
}
csv('sweep', changes)
csv('summary', overview)
csv('actions', schedule)
console.table(
  overview.map((r) => [
    r.样例,
    r.方案,
    r.末发秒,
    r.全扫描末发最早变化刻,
    r.全扫描末发最晚变化刻,
    r.提前秒,
    r.基准击杀秒,
    r.清零后击杀秒,
  ]),
)
// Distinguish unchanged timing instructions from a manual replay where
// observed pre-payment frames forbid an earlier cast. Neither test fits HP.
const conditional = []
for (const { id, key, config: c } of cases.filter((job) => orders[job.id])) {
  const seq = orders[id],
    clip = clips[id],
    stamps = new Map()
  for (const [v, t, x] of [...clip.traces, ...clip.hand]) {
    if (x === null) continue
    if (stamps.has(tick(t))) assert.equal(x, stamps.get(tick(t)))
    stamps.set(tick(t), x)
  }
  for (const guard of [0, 1])
    for (let d = 0; d <= 45; d++) {
      const v = { ...c, draw: d / 30 },
        ops = L.parse(v)
      if (guard)
        for (const r of seq)
          if (r.p0) {
            const o = ops[r.step - 1]
            o.t = Math.max(o.t, tick(r.p0) + 1)
          }
      const b = L.compile(v, ops)
      const actual = (step) => b.s.casts[step - 1].t
      const miss = (pad) =>
        seq
          .filter((r) => {
            const { payL, payH } = bounds(r, pad)
            return (payL != null && actual(r.step) < payL) || actual(r.step) > payH
          })
          .map((r) => r.step)
      const bad = miss(0),
        near = miss(1)
      const wrong = [...stamps].filter(([t, x]) => Math.floor(L.cardsAt(b, t).cost + 1e-8) !== x)
      conditional.push({
        样例: id,
        方案: key,
        加入录像下界: guard,
        同槽锁刻: d,
        全局间隔刻: b.p.minGap,
        支付窗口数: seq.length,
        支付越界步: bad.join('/'),
        支付全在窗内: +!bad.length,
        宽一刻越界步: near.join('/'),
        同刻费用数: stamps.size,
        费用不符数: wrong.length,
        费用不符战斗秒: wrong.map(([t, x]) => sec(t)).join('/'),
        末发秒: sec(b.groups.at(-1).t),
        击杀秒: sec(b.kill),
        终点余血: b.line.filter((e) => e.t <= tick(clip.duration)).at(-1).h,
        各步支付秒: b.s.casts.map((e) => sec(e.t)).join('/'),
      })
    }
}
csv('conditional', conditional)
for (const { id, key } of cases.filter((job) => orders[job.id])) {
  for (const guard of [0, 1]) {
    const ys = conditional.filter(
      (o) => o.样例 === id && o.方案 === key && o.加入录像下界 === guard && o.支付全在窗内,
    )
    console.log(
      id,
      key,
      guard,
      'D',
      ys.map((r) => r.同槽锁刻).join('/'),
      'kills',
      [...new Set(ys.map((r) => r.击杀秒))],
      'fee mismatches',
      [...new Set(ys.map((r) => r.费用不符战斗秒))],
    )
  }
}
// Verify replacement identities without assuming an unseen permutation.
// This uses the simulator's FIFO hypothesis, actual/effective prices in the
// local chain, stable hand snapshots and, last, a direct visual cue.
const permutations = (q) =>
  q.length === 0 ? [[]] : q.flatMap((x) => permutations(q.filter((y) => x !== y)).map((p) => [x, ...p]))
const prices = [3, 3, 2, 5, 3, 3] // These particular Mika casts are discounted.
const names = ['忧', '未花', '茜', '真纪', '亚子', '日鞠']
const identity = []
function identify(id, start, costs, stable, known, cue, cueSource, v, first = 3) {
  const hand = [...start].map(Number)
  const permutations6 = permutations([0, 1, 2, 3, 4, 5].filter((x) => !hand.includes(x)))
  assert.equal(permutations6.length, 6)
  const paths = []
  function visit(queue, moves, hidden) {
    const i = moves.length
    if (stable[i] && queue.slice(0, 3).join('') !== stable[i]) return
    if (i === costs.length) {
      paths.push({ hidden, moves })
      return
    }
    for (let slot = 0; slot < 3; slot++) {
      const x = queue[slot]
      if (prices[x] !== costs[i]) continue
      const q = queue.slice()
      q[slot] = q.splice(3, 1)[0]
      q.push(x)
      visit(q, moves.concat({ slot: slot + 1, x, next: q[slot] }), hidden)
    }
  }
  for (const hidden of permutations6) visit(hand.concat(hidden), [], hidden)
  const kept = paths.filter((p) => Object.entries(known).every(([k, x]) => p.moves[+k - 1].x === x))
  const selected = kept.filter((p) => cue(p.moves))
  assert.equal(selected.length, 1, id + ' selected')
  for (const p of paths) {
    const { moves, hidden } = p
    identity.push({
      样例: id,
      起始手牌: hand.map((x) => names[x]).join('/'),
      费用序列: costs.join('/'),
      隐藏牌: hidden.map((x) => names[x]).join('/'),
      消耗序列: moves.map((m) => names[m.x]).join('/'),
      槽序列: moves.map((m) => m.slot).join('/'),
      换入序列: moves.map((m) => names[m.next]).join('/'),
      稳定手牌筛后: paths.length,
      指定未花后: kept.length,
      指定未花相容: +kept.includes(p),
      辅助帧后保留: +selected.includes(p),
      辅助帧: cueSource,
      原片: link(id, v),
    })
  }
  for (const r of orders[id].filter((r) => r.step >= first && r.step < costs.length + first)) {
    const m = selected[0].moves[r.step - first]
    assert.equal(names[m.x], r.old)
    assert.equal(m.slot, r.slot)
    if (r.next && r.next !== '后援') assert.equal(names[m.next], r.next)
  }
}
identify(
  'field',
  '123',
  [3, 3, 2, 3, 3, 3, 3, 2, 3],
  { 3: '053', 4: '153', 7: '203', 8: '103', 9: '403' },
  { 1: 1, 5: 1, 9: 1 },
  (m) => m[0].next === 4,
  'v29.844 t29.467 左槽亚子可辨，v48.232 第二轮未花横幅。',
  29.844,
)
identify(
  'snow',
  '143',
  [3, 3, 2, 3, 3, 3, 3, 2, 3],
  { 3: '503', 4: '513', 7: '203', 8: '103', 9: '503' },
  { 1: 1, 5: 1, 9: 1 },
  (m) => m[0].next === 2,
  't31.834 左槽茜。视频秒只取附近有读数的 v28.118。',
  28.118,
)
identify(
  'hestia',
  '143',
  [3, 3, 2, 3, 3, 3, 3, 2, 3, 5, 3],
  { 4: '513', 8: '103', 9: '503', 10: '504', 11: '204' },
  { 1: 1, 5: 1, 9: 1 },
  (m) => m[0].next === 2,
  'v26.003 t32.367 左槽茜，v26.640 t33.000 左槽日鞠。',
  26.003,
)
identify(
  'yumi',
  '104',
  [3, 3, 3, 3, 2, 3, 3, 3, 3, 2, 3],
  { 1: '124', 2: '125', 5: '340', 6: '341', 9: '320', 10: '310', 11: '340' },
  { 3: 1, 7: 1, 11: 1 },
  (m) => m[2].next === 3,
  'v46.139 左槽真纪，v47.060 三张手牌可辨。',
  46.139,
  1,
)
csv('identity', identity)
require('./clock.cjs')({ clips, cases, orders, tick, sec, csv, L, link })
require('./timeline.cjs')({ orders, bounds, pairs, tick, sec, link, nearby })
require('./intervals.cjs')({ orders, clips, cases, L, bounds, tick, sec, csv })
