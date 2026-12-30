'use strict'
const A = require('node:assert/strict')
const L = require('./model')
const { auditHand, timingWindow, auditRefill } = require('./evidence')
const allObservations = require('./observations.json')
const observations = Object.fromEntries(
  ['field', 'city', 'auto', 'jp', 'wild'].map((id) => [id, allObservations[id]]),
)
const close = (a, b, tol = 1e-6) =>
  A.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol, a + ' ≠ ' + b)
const sum = (a) => a.reduce((x, y) => x + y, 0)
let groups = 0,
  ledgers = 0,
  cards = 0,
  solvers = 0
function test(title, fn) {
  fn()
  groups++
  console.log('✓', title)
}
function run(id, plan, params = {}) {
  return L.compile({ ...L.defaults(id), plan, ...params })
}
function sanity(b) {
  A.equal(b.damage + b.hp, b.p.hp)
  A.equal(sum(b.totals), b.damage)
  A.equal(sum(Object.values(b.dmgByKind)), b.damage)
  A.equal(b.ncasts, b.line.filter((x) => x.kind === 'cast').length)
  A.equal(b.groups.length, b.casts.filter((x) => x.x === 1).length)
  A.equal(b.kill !== null, b.hp === 0)
  let hp = b.p.hp,
    prior = -1
  for (const e of b.line) {
    A.ok(Number.isInteger(e.t) && e.t >= prior && e.t <= b.p.limit)
    A.ok(e.d >= 0 && Number.isFinite(e.d) && e.d <= hp)
    if (e.kind === 'mika') A.equal(e.raw, Math.floor(e.mean * (1 + hp / b.p.hp)))
    hp -= e.d
    A.equal(hp, e.h)
    if (hp === 0) A.equal(e, b.line.at(-1))
    prior = e.t
  }
  A.equal(hp, b.hp)
  for (const g of b.groups) {
    A.ok(g.full <= g.dual && g.dual <= g.count && g.count <= 11)
    A.equal(g.damage, sum(b.line.filter((x) => x.kind === 'mika' && x.group === g.cast).map((x) => x.d)))
  }
  A.equal(sum(b.groups.map((x) => x.damage)), b.core)
}
// Independent reference for the cost engine. Run every tick, never use
// rawCost(), afford(), advance(), schedule() or the optimizer in this routine.
function naive(c, ops) {
  const f = (x) => Math.round(x * 30),
    names = L.places[c.team],
    base = L.costs[c.team]
  const hand = c.deck.slice(0, 3),
    queue = c.deck.slice(3),
    fuuka = names[4] === '春风华',
    ui = names[0] === '忧',
    hoshi = names[0] === '水星野'
  const mins = [hoshi ? 70 : ui ? 123 : 128, 177, 130, 110, fuuka ? 250 : 60, 90],
    ready = Array(6).fill(0),
    discount = Array(4).fill(0)
  const windows = c.move
    ? c.move.split(',').map((x) =>
        x
          .replace(/^P[23]:/, '')
          .split('-')
          .map((y) => f(Number(y))),
      )
    : []
  const events = [],
    fields = [],
    result = []
  let co = 0,
    lost = 0,
    free = 0
  for (let t = 0; t <= f(c.time) && result.length < ops.length; t++) {
    if (t > f(c.open)) {
      let gain = c.rate / 30
      if (fields.some(([a, z]) => a <= t - 1 && t - 1 < z)) gain += ((c.rate / 30) * 684) / 4200
      co += gain
      if (co > 10) {
        lost += co - 10
        co = 10
      }
    }
    for (let j = 0; j < events.length; ) {
      const a = events[j]
      if (a.t <= t) {
        discount[a.x] = a.n
        events.splice(j, 1)
      } else j++
    }
    const op = ops[result.length],
      x = op.x,
      k = hand.indexOf(x)
    A.ok(k >= 0)
    if (t < free || t < (op.t || 0) || t < ready[x]) continue
    if (x >= 1 && x <= 3 && windows.some(([a, z]) => a <= t && t < z)) continue
    const cost = discount[x] ? base[x] - Math.floor(base[x] / 2) : base[x]
    if (co + 1e-9 < Math.max(cost, op.w || 0)) continue
    if (discount[x]) discount[x]--
    if ((x === 0 && ui) || (x === 4 && fuuka))
      events.push({ x: op.target ?? 1, n: x === 0 ? 2 : 1, t: t + (x === 0 ? 77 : f(c.akoLag)) })
    if (x === 0 && hoshi) fields.push([t + 20, t + 1520])
    free = t + Math.max(1, f(c.gap))
    ready[x] = t + mins[x]
    const refill = queue.shift()
    ready[refill] = Math.max(ready[refill], t + f(c.draw))
    hand[k] = refill
    queue.push(x)
    result.push({ t, x, cost, before: co, q: hand.slice(), next: refill, overflow: lost })
    co = Math.max(0, co - cost)
    lost = 0
  }
  return result
}
function checkCost(c, ops = L.parse(c)) {
  let fast = L.schedule(L.prep(c), ops).casts,
    slow = naive(c, ops)
  A.equal(fast.length, slow.length)
  for (let i = 0; i < fast.length; i++) {
    const a = fast[i],
      b = slow[i]
    for (let k of ['t', 'x', 'q', 'cost', 'next'])
      A.deepEqual(a[k], b[k], c.team + ' step ' + (i + 1) + ' ' + k + ' ' + a[k] + ' != ' + b[k])
    close(a.before, b.before)
    close(a.overflow, b.overflow)
    close(a.co, a.before - a.cost)
    A.ok(a.co >= 0 && a.before <= 10 + 1e-8)
    cards++
  }
  ledgers++
}
test('录像、牌槽和伤害守恒', () => {
  let n = 0,
    h = 0,
    total = 0
  for (let [id, a] of Object.entries(observations)) {
    const c = L.defaults(id),
      b = L.compile(c)
    sanity(b)
    checkCost(c)
    let audit = auditHand(L, b, a)
    A.equal(audit.total, audit.passed)
    h += a.hand.length
    n += a.checkpoints.length
    if (a.totals) {
      total++
      A.equal(sum(a.totals), 7000000)
      A.equal(a.totals.length, 6)
    }
    close(a.duration, a.checkpoints.at(-1)[1], 0.002)
    for (let i = 1; i < a.checkpoints.length; i++) {
      let prev = a.checkpoints[i - 1],
        cur = a.checkpoints[i]
      A.ok(cur[0] > prev[0] && cur[1] > prev[1] && cur[2] <= prev[2] && cur[2] >= 0, id + ' sample ' + i)
    }
  }
  A.equal(h, 58)
  A.equal(n, 104)
  A.equal(total, 3)
  const c = L.defaults('jp'),
    b = L.compile(c),
    m = timingWindow(L, b, observations.jp, 9)
  A.equal(m.peak, 22)
  A.equal(m.accepted.length, 76)
  A.deepEqual(m.ranges, [[1651, 1726]])
  let v = L.compile({ ...c, plan: c.plan.replace('春风华:56', '春风华') })
  A.equal(auditHand(L, v, observations.jp).passed, 21)
  A.equal(b.kill, v.kill)
  A.equal(b.casts[10].t, v.casts[10].t)
})
test('同分异轴、原样跨录像与空槽分开验证', () => {
  const first = L.defaults('field'),
    second = L.defaults('wild'),
    vid = observations.wild
  A.deepEqual({ ...first, id: 'wild', plan: second.plan }, second)
  A.equal(auditHand(L, L.compile(first), vid).passed, 16)
  A.equal(auditHand(L, L.compile(second), vid).passed, 20)
  const blank = Object.keys(observations).flatMap((id) =>
    auditRefill(L, L.compile(L.defaults(id)), observations[id]),
  )
  A.equal(blank.length, 5)
  A.equal(blank.filter((r) => r.ok).length, 1)
})
test('非法指令、牌序、目标、转场和配置边界', () => {
  for (let v of [
    '茜',
    '日鞠',
    '忧 忧',
    '忧>忧',
    '未花>茜',
    '亚子>日鞠',
    '忧@11',
    '未花:-1',
    '忧:301',
    '(忧)*0',
    '(忧)×61',
    '(忧 未花',
    '未知',
  ])
    A.throws(() => run('field', v))
  for (let z of [
    { move: '75-70' },
    { move: 'P2:20-50,P3:30-55' },
    { deck: [1, 3, 2, 3, 4, 5] },
    { deck: [1, 2, 3, 4, 5] },
    { markAt: '1@37,2@30' },
    { markCycle: 0 },
    { last: 1.8 },
    { rate: 0 },
    { period: [2, 0, 3, 1] },
  ])
    A.throws(() => L.compile({ ...L.defaults(), ...z }))
  A.throws(() => run('auto', '', { auraOff: '水星野@0-50' }))
  const x = run('field', '忧@10 # 注释\n 未花:150', { time: 25 })
  A.equal(x.s.casts.length, 1)
  close(x.casts[0].before, 10)
  A.ok(run('field', '忧:60').s.waste > 10)
  A.equal(run('field', '', { time: 10, normal: false, sub: false }).damage, 0)
  A.equal(run('field', '未花:179', { normal: false, sub: false }).groups[0].count, 0)
})
test('三张手牌、减费延时、费用取整和同目标覆盖', () => {
  const b = L.compile(L.defaults('auto')),
    g = L.compile(L.defaults('field'))
  A.deepEqual(
    b.s.casts.map((a) => a.cost),
    [5, 5, 2, 3, 2, 3, 5, 5, 2, 3, 2, 5, 3, 2, 3, 3, 2, 5, 6, 2, 5, 3, 2, 3],
  )
  A.deepEqual(
    g.casts.filter((a) => a.x === 1).map((a) => a.cost),
    [3, 3, 3],
  )
  const z = b.casts[2].t
  A.equal(L.cardsAt(b, z + 59).prices[1], 6)
  A.equal(L.cardsAt(b, z + 60).prices[1], 3)
  A.equal(L.cardsAt(b, L.f(86)).prices[3], 3)
  A.equal(L.cardsAt(b, L.f(129.234)).prices[0], 3)
  const u = { ...L.changeTeam(L.defaults(), '忧', '春风华'), deck: [0, 4, 1, 2, 5, 3] }
  for (let [plan, n1, n3] of [
    ['忧@10 春风华:23 未花:27', 0, 0],
    ['忧@10 春风华 未花:27', 1, 0],
    ['忧@10 春风华>真纪 未花:27', 1, 1],
  ]) {
    const c = { ...u, plan },
      a = L.compile(c)
    A.equal(a.casts[2].cost, 3)
    A.equal(a.s.deals[1], n1)
    A.equal(a.s.deals[3], n3)
    checkCost(c)
  }
  const s = run('field', '忧@10 未花')
  A.equal(s.casts[1].cost, 6)
  A.equal(L.cardsAt(s, s.casts[0].t).hand[1], '补牌中')
})
test('伤害权重、动态 HP、两种降防和增益覆盖', () => {
  const b = L.compile(L.defaults())
  const volley = b.line.filter((e) => e.kind === 'mika' && e.group === b.groups[0].cast)
  A.equal(volley.length, 11)
  close(sum(volley.map((e) => e.scale)), 15.4036)
  close(volley[10].scale, volley[0].scale * 10)
  close(volley[10].def, 1368)
  A.ok(volley[0].def > volley[10].def)
  const e = volley[10]
  close(e.atk, (b.p.atk[1] / 1.4 + b.p.support) * (1 + 0.4 + 0.266 + 1.0503))
  A.ok(b.line.some((e) => e.kind === 'buff' && e.override?.startsWith('忧')))
  A.ok(b.spans.filter((x) => x.key === 'attack').every((x, i, a) => !i || a[i - 1].end <= x.t))
  const early = run('field', '忧 日鞠 未花', { hp: 3 })
  A.equal(early.damage, 3)
  A.equal(early.casts.length, 0)
  A.equal(early.s.casts.length, 3)
  const a = run('field', '未花:30', { normal: false, sub: false, mark: false })
  A.ok(a.line.filter((e) => e.kind === 'mika').every((e) => e.def === 5000 && e.pc === 1))
  A.ok(a.line[0].kind === 'cast')
  for (let x of [b, early, a]) sanity(x)
})
test('转场、强制停火、标记与水星野覆盖', () => {
  const p = { normal: false, sub: false, mark: false }
  const a = run('field', '未花:30', { ...p, move: 'P2:32-33' })
  const b = run('field', '未花:30', { ...p, move: 'P3:32-33' })
  const d = run('field', '未花:30', { ...p, move: '32-33' })
  A.equal(a.groups[0].count, 11)
  A.ok(b.groups[0].count < 11 && !b.groups[0].tail)
  A.ok(d.groups[0].count < 11 && d.groups[0].tail)
  A.equal(run('field', '未花:30', { move: 'P2:29-45' }).casts[0].t, L.f(45))
  const u = L.compile(L.defaults('auto')),
    v = L.compile({ ...L.defaults('auto'), auraOff: '' })
  A.equal(u.spans.filter((s) => s.key === 'maki')[2].t, L.f(86.7))
  A.equal(u.s.casts.length, 24)
  A.deepEqual(
    u.s.casts.map((z) => z.t),
    v.s.casts.map((z) => z.t),
  )
  A.ok(
    u.line.find((x) => x.x === 3 && x.t > L.f(15) && x.scale).atk <
      v.line.find((x) => x.x === 3 && x.t > L.f(15) && x.scale).atk,
  )
  close(
    L.rawCost(u.p, { t: 0, co: 0, auras: [[0, 400]] }, 300),
    u.p.unit * (300 - u.p.opening) * (1 + 684 / 4200),
  )
})
test('六种编队、循环展开和回放文本往返', () => {
  for (let [front, special] of Object.values(L.patterns)) {
    let c = L.changeTeam({ ...L.defaults(), plan: '' }, front, special),
      seq = c.deck.map((i) => L.places[c.team][i]).join(' ')
    const a = { ...c, plan: '（' + seq + '）×3' }
    A.equal(L.parse(a).length, 18)
    A.deepEqual(L.parse({ ...a, plan: L.print(c, L.parse(a)) }), L.parse(a))
    let v = { ...c, plan: seq },
      r = L.repeatToEnd(v, 6)
    A.ok(r.added >= 12)
    const full = { ...c, plan: r.plan },
      b = L.compile(full)
    A.equal(b.s.casts.length, 6 + r.added)
    A.ok(b.s.t <= b.p.limit && b.s.t > b.p.limit - L.f(17))
    checkCost(full)
    sanity(b)
  }
  A.throws(() => L.repeatToEnd({ ...L.defaults(), plan: '忧' }, 1))
})
test('固定种子、分位数、面板门槛与目标时间一致', () => {
  for (let id of Object.keys(L.reference)) {
    let c = L.defaults(id),
      m = L.trials(c, 250),
      d = L.bands(c, [L.f(c.goal), L.f(c.time), L.f(c.time + 1)], 250)
    A.deepEqual(m, L.trials(c, 250))
    A.notDeepEqual(m, L.trials({ ...c, seed: 222 }, 250))
    A.equal(d[2], null)
    for (let k of ['p05', 'median', 'p95']) A.equal(d[0][k], m.goal[k])
    A.ok(m.goal.p95 >= m.goal.median && m.goal.median >= m.goal.p05)
    let x = L.atkNeeded(c)
    A.ok(x > 1 && x < 40000)
    c.atk[1] = x
    A.ok(L.compile(c).goalHP === 0)
    c.atk[1]--
    A.ok(L.compile(c).goalHP > 0)
  }
  const c = { ...L.defaults(), move: 'P3:32-33' }
  A.deepEqual(
    L.trials(c, 100).byHit.map((r) => r.id),
    [2, 3],
  )
})
let seed = 1029
function rnd() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
function pick(a) {
  return a[Math.floor(rnd() * a.length)]
}
test('逐刻度独立交叉核算 1,200 组随机战斗', () => {
  for (let k = 0; k < 1200; k++) {
    const [front, special] = pick(Object.values(L.patterns))
    const c = L.changeTeam({ ...L.defaults(), plan: '' }, front, special)
    c.open = pick([0, 1.93, 3.15, 8])
    c.time = pick([30, 60, 90, 180, 300])
    c.move = pick(['', 'P2:60-75,P3:99-105', '31-36', '0-5,61-64,78-106'])
    c.rate = pick([0.1, 0.42, 0.505, 0.505218, 0.7, 0.84, 1])
    c.gap = pick([0.03, 0.17, 0.3, 1, 3.5])
    c.draw = pick([0, 0.3, 0.8, 2, 5])
    c.akoLag = pick([0, 0.4, 1, 2, 3, 6])
    for (let i = 5; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[c.deck[i], c.deck[j]] = [c.deck[j], c.deck[i]]
    }
    const hand = c.deck.slice(0, 3),
      queue = c.deck.slice(3),
      ops = []
    for (let j = 0; j < 185; j++) {
      let i = pick([0, 1, 2]),
        x = hand[i]
      const target = x === 4 || x === 5 ? pick([0, 1, 2, 3]) : x === 0 && front === '忧' ? pick([1, 2, 3]) : 1
      let w = pick([0, 0, 0, 0, 5, 7.5, 9.7, 10]),
        t = w === 0 && rnd() < 0.12 ? L.f(rnd() * Math.min(j * 9, c.time)) : 0
      ops.push({ x, w, t, target })
      hand[i] = queue.shift()
      queue.push(x)
    }
    try {
      checkCost(c, ops)
      if (k % 12 === 0) sanity(L.compile(c, ops))
    } catch (e) {
      console.error('Case', k, JSON.stringify(c))
      throw e
    }
  }
})
test('全场优化、备用牌、从头起排、锁定目标、低输出与极短时限', () => {
  const checks = []
  for (let id of Object.keys(L.reference)) {
    const c = L.defaults(id)
    checks.push([c, 0, 'time', true], [c, 0, 'steady', true], [{ ...c, plan: '' }, 0, 'time', true])
  }
  checks.push(
    [L.defaults('auto'), 16, 'time', true],
    [L.defaults('auto'), 21, 'steady', false],
    [{ ...L.defaults(), hp: 100 }, 9, 'time', true],
    [{ ...L.defaults(), time: 10 }, 0, 'time', true],
    [{ ...L.defaults(), normal: false, sub: false, hp: 50000000, time: 180 }, 2, 'time', true],
    [
      {
        ...L.defaults(),
        plan: '',
        time: 180,
        hp: 7700000,
        storm: false,
        groggy: 2310000,
        phase2: 4620000,
        phase3: 1925000,
      },
      0,
      'time',
      true,
    ],
  )
  for (const [c, n, mode, carry] of checks) {
    let orig = L.compile(c),
      prefix = L.parse(c).slice(0, n)
    let z = L.search(c, 54, () => {}, prefix, mode, carry)
    let u = { ...c, plan: z.plan },
      r = L.compile(u)
    A.equal(z.kill, r.kill)
    A.equal(z.damage, r.damage)
    A.deepEqual(L.parse(u).slice(0, n), prefix)
    A.ok(r.s.casts.every((x) => x.t <= r.p.limit))
    A.equal(r.s.casts.length, L.parse(u).length)
    if (mode === 'time') {
      A.ok(r.damage >= orig.damage)
      if (orig.kill !== null) A.ok(r.kill !== null && r.kill <= orig.kill)
    } else A.ok(z.pilot?.samples === 192)
    if (carry && r.kill && r.kill < L.f(c.time - 35))
      A.ok(r.s.casts.length > r.ncasts && r.s.t > L.f(c.time - 25))
    sanity(r)
    checkCost(u)
    solvers++
  }
  let c = L.defaults()
  A.throws(() => L.search({ ...c, time: 10 }, 25, () => {}, L.parse(c).slice(0, 3)))
  const v = L.search(c, 30)
  A.deepEqual(v, L.search(c, 30))
})
test('按血线重算阶段、虚弱延后、强制跳过和估算模式搜索', () => {
  for (let id of Object.keys(observations)) {
    const c = { ...L.defaults(id), phaseMode: 'estimated' },
      b = L.compile(c)
    sanity(b)
    let prev = -1
    for (let [a, z, w] of b.p.moves) {
      A.ok(z > a && a >= prev && (w === 2 || w === 3))
      A.ok(a < (b.kill ?? Infinity))
      prev = z
      A.ok(b.markers.some((e) => e.t < a && e.kind === 'phase' && e.name.startsWith('P' + w)))
      A.ok(!b.markers.some((e) => e.kind === 'stun' && e.t < a && a < e.t + 300))
      A.ok(!b.s.casts.some((e) => e.x >= 1 && e.x <= 3 && a <= e.t && e.t < z))
    }
    const disabled = L.compile({ ...c, p2Move: 0, p3Move: 0 })
    A.equal(disabled.kill, L.compile({ ...c, phaseMode: 'fixed', move: '' }).kill)
    if (id === 'field')
      A.deepEqual(
        b.p.moves.map((x) => x[2]),
        [3],
      )
    if (id === 'city') {
      A.deepEqual(
        b.p.moves.map((x) => x[2]),
        [2, 3],
      )
      A.ok(b.groups.at(-1).tail === null && b.groups.at(-1).count > 0)
    }
    const prefix = L.parse(c).slice(0, 3)
    let result = L.search(c, 36, () => {}, prefix, 'time', true)
    const q = L.compile({ ...c, plan: result.plan })
    A.ok(result.pass > 0 && result.pass <= 3)
    A.deepEqual(q.ops.slice(0, 3), prefix)
    A.equal(result.kill, q.kill)
    A.equal(result.damage, q.damage)
    A.ok(q.kill !== null && q.kill <= b.kill)
    sanity(q)
    solvers++
  }
  const slow = { ...L.defaults('auto'), phaseMode: 'estimated', goal: 128 }
  let result = L.search(slow, 26, () => {}, [], 'steady', false)
  A.equal(result.kill, L.compile({ ...slow, plan: result.plan }).kill)
  solvers++
})
test('穷举起手、验证换序、锁住时刻与死轴提示', () => {
  for (const id of Object.keys(L.reference)) {
    const c = L.defaults(id),
      b = L.compile(c),
      rep = L.openings(c, b)
    A.equal(rep.groups.length, 20)
    const options = rep.groups.flatMap((r) => r.options)
    A.equal(options.length, 120)
    A.equal(new Set(options.map((o) => o.deck.join())).size, 120)
    A.equal(options.filter((o) => o.current).length, 1)
    A.equal(rep.total, 27)
    A.equal(rep.best.legal, 6)
    A.ok(rep.current.options.find((o) => o.current).same)
    for (const v of options) {
      const changed = { ...c, deck: v.deck }
      if (v.fail) {
        A.throws(() => L.compile(changed), /不在手中/)
        continue
      }
      const z = L.compile(changed)
      A.equal(z.kill, v.kill)
      if (v.same) {
        A.equal(b.kill, v.kill)
        A.equal(b.damage, v.damage)
        A.deepEqual(
          b.s.casts.map((a) => [a.t, a.cost]),
          z.s.casts.map((a) => [a.t, a.cost]),
        )
      }
    }
    if (id === 'field') {
      A.equal(rep.current.legal, 2)
      A.equal(rep.current.same, 1)
      A.equal(rep.best.same, 2)
      const pinned = L.anchorOpening(c, b, rep)
      A.equal(pinned.same, 6)
      const u = pinned.config,
        w = L.compile(u)
      A.equal(w.kill, b.kill)
      A.equal(w.damage, b.damage)
      A.equal(L.openings(u, w).current.same, 6)
    }
  }
  A.equal(L.openings({ ...L.defaults(), plan: '忧 忧' }).total, 0)
  A.equal(L.openings({ ...L.defaults(), plan: '' }).total, 120)
})
test('同一装备档下换队不会误改真纪和日鞠的副属性', () => {
  for (const id of ['field', 'city']) {
    const c = L.defaults(id),
      p = L.prep(c)
    A.equal(p.stats[3].cp, c.tier === 7 ? 955 : 1015)
    A.equal(p.stats[5].cp, c.tier === 7 ? 598 : 638)
    A.equal(p.gear[2], c.tier === 7 ? 38 : 45)
    for (const [front, special] of Object.values(L.patterns)) {
      const q = L.prep(L.changeTeam(c, front, special))
      for (const x of [1, 2, 3, 5])
        for (const key of ['crit', 'cp', 'ground', 'acc', 'atk', 'low', 'type'])
          A.equal(p.stats[x][key], q.stats[x][key])
    }
  }
})
test('六队横向对照和从空白求解、回放一致性', () => {
  const start = { ...L.defaults('field'), trials: 80, plan: '忧>真纪' }
  const seen = []
  const results = L.teamStudy(
    start,
    'time',
    (s) => {
      if (s.row) seen.push(s.team)
    },
    20,
  )
  A.equal(new Set(seen).size, 6)
  A.equal(new Set(results.map((r) => r.team)).size, 6)
  A.equal(start.plan, '忧>真纪')
  A.equal(results.filter((r) => r.direct).length, 2)
  for (const [i, r] of results.entries()) {
    const b = L.compile(r.config)
    sanity(b)
    checkCost(r.config)
    solvers++
    A.equal(r.config.team, r.team)
    A.equal(r.config.time, start.time)
    A.deepEqual(r.config.deck, start.deck)
    A.equal(r.kill, b.kill)
    A.equal(r.damage, b.damage)
    A.equal(r.wins, L.trials(r.config).wins)
    if (i) A.ok((results[i - 1].kill ?? Infinity) <= (r.kill ?? Infinity))
  }
})
test('单步按慢时的连锁延后和完整覆盖变化', () => {
  for (const id of Object.keys(L.reference)) {
    let c = L.defaults(id),
      b = L.compile(c)
    A.ok(
      L.delayScan(c, b, 0).every(
        (v) => v.diff === 0 && v.core.length === 0 && v.t === v.delayed && v.kill === b.kill,
      ),
    )
    const rows = L.delayScan(c, b, 0.3)
    A.equal(rows.length, b.casts.length)
    if (id === 'field') {
      const r = rows[7]
      A.equal(r.x, 4)
      A.equal(r.diff, 107577)
      A.deepEqual(r.core, [{ id: 2, prev: 10, after: 7, delta: -3 }])
    }
  }
  A.deepEqual(L.delayScan({ ...L.defaults(), plan: '' }), [])
})
console.log(JSON.stringify({ groups, ledgers, cards, solvers, randomSchedules: 1200 }))
