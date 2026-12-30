/*
 * Standalone, deterministic. Only the frozen event engine is used. All times
 * below are observations on the battle clock, converted to 30 Hz for comparison.
 * No observed HP is used to alter plans, ATK, defense, crit or roll assumptions.
 */
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const L = require('./frozen.cjs')
const input = require('./inputs.json')
const info = {
  field: ['BV13vwJeBEt4', 67.6, 413396, 2593],
  wild: ['BV1QGwEeeEGo', 67.6, 357302, 2536],
  city: ['BV11D421p7MY', 92.666, 350722, 3349],
  jp: ['BV1NV411c72p', 87.5, 448252, 3232],
  auto: ['BV1Q5cZekEre', 142.866, 3877, 4306],
  hestia: ['BV1Vu4y167GG', 81.166, 161397, 2694],
}
const f = L.f,
  sec = (t) => +(t / 30).toFixed(3)
const sum = (values) => values.reduce((v, w) => v + w, 0)
function csv(name, rows) {
  const fields = Object.keys(rows[0])
  fs.writeFileSync(
    path.join(__dirname, name + '.csv'),
    [fields, ...rows.map((row) => fields.map((k) => row[k]))].map((r) => r.join(',')).join('\n') + '\n',
  )
}
function run(c, edit = null) {
  const p = L.prep(c),
    s = L.schedule(p, L.parse(c)),
    events = L.build(p, s)
  if (edit) edit(events, p, s)
  events.sort((a, b) => a.t - b.t || a.priority - b.priority)
  const spans = L.prepare(p, events)
  return { ...L.battle(p, events, true), p, s, events, spans }
}
const mark = (e) => e.key === 'maki'
const makiEx = (e) => e.kind === 'ex' && e.x === 3
const firstDue = (c) => (f(c.open) + f(c.markCycle) + 32) / 30
const rows = [],
  sweep = []
function measure(b, id, scenario) {
  const [video, duration] = info[id]
  const shots = b.line.filter((e) => e.t <= f(duration))
  const mika = shots.filter((e) => e.kind === 'mika')
  const marks = b.spans.filter((e) => mark(e) && e.t <= f(duration))
  return {
    id,
    video,
    scenario,
    deadline: sec(f(duration)),
    kill: sec(b.kill),
    atEnd: shots.at(-1).h,
    marks: marks.map((e) => sec(e.t)).join('/'),
    mikaMarked: mika.filter((e) => e.tags.split(' · ').includes('真纪')).length,
    mikaHits: mika.length,
    tails: mika.filter((e) => e.part === 11 && e.tags.split(' · ').includes('真纪')).length,
    makiEX: sum(shots.filter(makiEx).map((e) => e.d)),
    makiTotal: sum(shots.filter((e) => e.x === 3).map((e) => e.d)),
    mikaTotal: sum(shots.filter((e) => e.x === 1).map((e) => e.d)),
  }
}
for (const [id, c] of Object.entries(input)) {
  const a = run(c),
    b = run({ ...c, firstMark: firstDue(c) })
  assert.equal(a.kill, info[id][3])
  const r = measure(a, id, 'baseline')
  assert.equal(r.atEnd, info[id][2])
  rows.push(r, measure(b, id, 'clock'))
  const clear = run(c, (events, p) => {
    for (let e of events.filter(mark)) for (let [t] of p.moves) if (e.t < t && t < e.end) e.end = t
  })
  rows.push(measure(clear, id, 'clearAtMove'))
  if (id === 'auto') rows.push(measure(run({ ...c, markAt: '' }), id, 'withoutManual'))
  for (let i = -45; i <= 45; i++) {
    const t = f(c.firstMark) + i
    const z = run({ ...c, firstMark: t / 30 })
    const q = measure(z, id, 'sweep')
    sweep.push({
      id,
      firstMark: sec(t),
      deltaTicks: i,
      atEnd: q.atEnd,
      kill: q.kill,
      mikaMarked: q.mikaMarked,
      tails: q.tails,
      makiEX: q.makiEX,
    })
  }
}
const H = input.hestia,
  early = { ...H, firstMark: firstDue(H) }
// For an isolated counterfactual keep previous marks at their baseline times.
// Third application at 78.5 is possible only if a thrown projectile survives EX.
rows.push(measure(run({ ...H, markAt: '3@78.5' }), 'hestia', 'survive'))
const altWeight = (events) => events.filter(makiEx).forEach((e) => (e.scale = 10.8189 / 10))
rows.push(measure(run(early, altWeight), 'hestia', 'clockRawWeight'))
for (let firstMark of [28.3, 28 + 10 / 30])
  rows.push(measure(run({ ...H, firstMark }), 'hestia', 'edge' + sec(f(firstMark))))
for (const mikaMotion of ['sequence']) {
  for (const c of [H, early])
    rows.push(measure(run({ ...c, mikaMotion }), 'hestia', 'motion' + sec(f(c.firstMark))))
}
csv('scenarios', rows)
csv('sweep', sweep)
const ranges = []
const range = (e, k, m = 1) => [Math.floor(e.base * k * m * e.low), Math.floor(e.base * k * m)]
const top = (e) => Math.floor(e.base * (e.scale + e.segments * e.bonus) * e.cm)
const last = (b, t0, t1) => b.events.filter((e) => e.scale && e.t > f(t0) && e.t <= f(t1))
const bins = []
const checkpoints = [
  [79.6, 187563],
  [79.8, 161966],
  [79.867, 161966],
  [80.034, 130068],
  [80.067, 130068],
  [80.2, 91789],
  [80.9, 12797],
  [81.167, 0],
]
for (const [active, c] of [
  [0, H],
  [1, early],
])
  for (const divisor of [11, 10]) {
    const b = run(c, divisor === 10 ? altWeight : null)
    const e = b.events.find(makiEx)
    assert.equal(e.hit, 1)
    const w = last(b, 79.6, 81.167)
    const crit = range(e, e.scale, e.cm),
      bonus = range(e, e.bonus, e.cm)
    const limits = {
      active,
      divisor,
      def: e.def,
      atk: e.atk,
      critLow: crit[0],
      critHigh: crit[1],
      bonusLow: bonus[0],
      bonusHigh: bonus[1],
      critCapCombined: top(e),
      firstToEndCap: sum(w.map(top)),
    }
    ranges.push(limits)
    for (let i = 1; i < checkpoints.length; i++) {
      const [t0, h0] = checkpoints[i - 1],
        [t1, h1] = checkpoints[i]
      const shots = last(b, t0, t1),
        cap = sum(shots.map(top)),
        observed = h0 - h1
      const otherCap = sum(shots.filter((e) => !makiEx(e)).map(top))
      const need = Math.max(0, Math.ceil((observed - otherCap) / top(e)))
      bins.push({
        active,
        divisor,
        t0,
        t1,
        observed,
        makiHits: shots.filter(makiEx).length,
        otherCap,
        cap,
        deficit: Math.max(0, observed - cap),
        minMakiHits: need,
      })
    }
  }
csv('ranges', ranges)
csv('intervals', bins)
// The model's designated first 5 early hits can be tested independently of
// the rest. Assume one and only one Maki EX hit in the first window, no other
// damage or misses, and neither canceled nor delayed additive hits.
const grid = []
const b = run(early),
  cast = b.s.casts.find((a) => a.x === 3).t
for (let lag = 37; lag <= 44; lag++)
  for (let step = 2; step <= 6; step++) {
    const t = Array.from({ length: 11 }, (_, i) => cast + lag + i * step)
    const counts = checkpoints
      .slice(1, 6)
      .map(([t1], i) => t.filter((z) => f(checkpoints[i][0]) < z && z <= f(t1)).length)
    const possible =
      counts[0] === 1 &&
      counts[1] === 0 &&
      counts[2] >= 2 &&
      counts[3] === 0 &&
      counts[4] >= 2 &&
      t[0] > f(79.6)
    grid.push({
      lag,
      step,
      first: sec(t[0]),
      last: sec(t.at(-1)),
      counts: counts.join('/'),
      possible: +possible,
    })
  }
csv('cadence', grid)
const mika = []
for (const id of ['field', 'hestia'])
  for (const active of [0, 1]) {
    const c = { ...input[id], mikaMotion: 'sequence' }
    const b = run(c, (events) => {
      if (!active) events.filter(mark)[1].value = 0
    })
    for (const [kind, observed, hp] of id === 'field'
      ? [['meteor', 282989, 0]]
      : [
          ['meteorDrop', 243553, 0],
          ['tail', 711387, 972629],
        ]) {
      const e = b.events.find(
        (e) => e.t > f(61) && e.t < f(70) && (kind === 'tail' ? e.part === 11 : e.name.includes('陨石')),
      )
      const [lo, hi] = range(e, e.scale, e.cm * (1 + hp / c.hp))
      mika.push({
        id,
        kind,
        active,
        t: sec(e.t),
        observed,
        lo,
        hi,
        within: +(lo <= observed && observed <= hi),
      })
    }
  }
csv('mika', mika)
// Necessary, conditional bounds only. A mark occupies [d,d+450).
// Assume d3 >= d2+750 and d3 < EX payment (same-tick ordering unknown).
const tail = f(67.567),
  secondLow = tail - 450 + 1
const windows = []
for (const payment of [f(78.333), f(78.367)]) {
  const thirdHigh = payment - 1,
    secondHigh = thirdHigh - 750
  windows.push({
    payment: sec(payment),
    secondLow: sec(secondLow),
    secondHigh: sec(secondHigh),
    thirdLow: sec(secondLow + 750),
    thirdHigh: sec(thirdHigh),
    nSecond: secondHigh - secondLow + 1,
  })
}
csv('windows', windows)
console.table(rows.filter((r) => r.scenario !== 'clearAtMove'))
console.table(ranges)
console.table(bins.filter((r) => r.active && r.divisor === 11))
console.table(mika)
console.table(grid.filter((r) => r.possible))
console.table(windows)
for (const id of Object.keys(input)) {
  const q = sweep.filter((r) => r.id === id)
  const span = (key) => [Math.min(...q.map((r) => r[key])), Math.max(...q.map((r) => r[key]))]
  console.log(id, span('atEnd'), span('kill'))
}
// Check interval lower as well as upper bounds under two AA calendars.
// Reducing Maki EX from the baseline 39..84 ticks to 44..74 is for
// falsification of one narrowly specified candidate only.
function clipBounds(b) {
  const result = []
  for (let i = 1; i < checkpoints.length; i++) {
    const [t0, h0] = checkpoints[i - 1],
      [t1, h1] = checkpoints[i]
    const shots = last(b, t0, t1)
    const high = sum(shots.map(top)),
      low = sum(
        shots.map((e) =>
          e.hit === 1
            ? Math.floor(e.base * (e.scale + e.bonus * e.segments) * e.low * (e.pc === 1 ? e.cm : 1))
            : 0,
        ),
      )
    const drop = h0 - h1
    result.push({
      t0,
      t1,
      drop,
      n: shots.filter(makiEx).length,
      mika: +shots.some((e) => e.x === 1),
      low,
      high,
      feasible: +(high >= drop && (h1 === 0 || low <= drop)),
    })
  }
  return result
}
const cases = []
for (let mikaMotion of ['packet', 'sequence'])
  for (let divisor of [11, 10])
    for (let mode of ['old', 'three', 'split']) {
      const b = run({ ...early, mikaMotion }, (events) => {
        if (divisor === 10) altWeight(events)
        events.filter(makiEx).forEach((e, i) => {
          if (mode === 'three') e.t = cast + 44 + 3 * i
          // A constructive counterexample to uniqueness. Four 3-tick gaps and
          // six gaps rounded across the remaining 29 ticks. This is not a fit.
          if (mode === 'split')
            e.t = cast + 44 + 3 * Math.min(4, i) + Math.round((29 * Math.max(0, i - 4)) / 6)
        })
      })
      const limits = clipBounds(b)
      for (let r of limits) cases.push({ mikaMotion, divisor, mode, ...r })
    }
csv('candidates', cases)
console.table(cases.filter((r) => r.divisor === 11 && r.mode !== 'old' && r.t0 >= 80.2))
// Conditional one-sided probabilities for the late 78,992 drop.
// Given the number of crits on main and added hits the unfloored sum is a
// constant plus independent uniforms of up to four different widths.
// Inclusion-exclusion over the sides of their box gives an exact CDF.
// Rounding each combined main+bonus down changes the sum by < n HP.
const fact = (n) => (n < 2 ? 1 : n * fact(n - 1))
const choose = (n, k) => fact(n) / (fact(k) * fact(n - k))
const binom = (n, k, p) => choose(n, k) * p ** k * (1 - p) ** (n - k)
function box(groups, x) {
  const len = sum(groups.map(([n]) => n)),
    total = sum(groups.map(([n, w]) => n * w))
  if (x <= 0) return 0
  if (x >= total) return 1
  if (x > total / 2) return 1 - box(groups, total - x)
  const den = groups.reduce((z, [n, w]) => z * w ** n, fact(len))
  function recur(i, y) {
    if (y <= 0) return 0
    if (i === groups.length) return y ** len
    const [n, w] = groups[i]
    let z = 0
    for (let k = 0; k <= n; k++) z += (-1) ** k * choose(n, k) * recur(i + 1, y - w * k)
    return z
  }
  return recur(0, x) / den
}
function cdf(e, n, limit) {
  assert.equal(e.hit, 1)
  let prob = 0
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const terms = [
        [n - i, e.scale],
        [i, e.scale * e.cm],
        [n - j, e.bonus],
        [j, e.bonus * e.cm],
      ]
      const start = sum(terms.map(([m, k]) => m * k)) * e.low * e.base
      const c = box(
        terms.map(([m, k]) => [m, k * e.base * (1 - e.low)]),
        limit - start,
      )
      assert.ok(c >= -1e-8 && c <= 1 + 1e-8)
      prob += c * binom(n, i, e.pc) * binom(n, j, e.pc)
    }
  return prob
}
const tailProb = []
for (const divisor of [11, 10]) {
  const e = run(early, divisor === 10 ? altWeight : null).events.find(makiEx)
  for (let n of [4, 5, 6]) {
    const drop = 78992,
      pLow = cdf(e, n, drop),
      pHigh = cdf(e, n, drop + n)
    assert.ok(0 <= pLow && pLow <= pHigh && pHigh <= 1)
    tailProb.push({ n, divisor, drop, meanUnrounded: Math.round(e.mean * n), pLow, pHigh })
  }
}
csv('tails', tailProb)
console.table(tailProb)
// Hestia. Treat each identified Mika EX number as an individual damage
// observation. Other hits may occur within the same sampling bracket, so
// HP immediately before the chosen hit is in [after+number,before].
const bursts = require('./hestia.json')
const named = []
const marked = run(H).events.filter((e) => e.kind === 'mika')
const unmarked = run(H, (events) => events.filter(mark).forEach((e) => (e.value = 0))).events.filter(
  (e) => e.kind === 'mika',
)
const maxPower = Math.max(...unmarked.map((e) => e.base * e.cm))
for (const z of bursts)
  for (const [i, h] of z.hits.entries()) {
    const [v0, t0, h0, v1, t1, h1, amount, quality] = h
    if (!amount) continue
    const idx = (z.serial - 1) * 11 + i
    const yes = marked[idx],
      no = unmarked[idx]
    assert.ok(yes.part === i + 1 && no.part === i + 1 && yes.tags.includes('真纪'))
    assert.ok(h0 >= h1 + amount)
    const low = Math.floor(yes.base * yes.cm * yes.scale * yes.low * (1 + (h1 + amount) / H.hp))
    const high = Math.floor(yes.base * yes.cm * yes.scale * (1 + h0 / H.hp))
    const capNo = Math.floor(no.base * no.cm * no.scale * (1 + h0 / H.hp))
    const generous = Math.floor(maxPower * no.scale * (1 + h0 / H.hp))
    named.push({
      serial: z.serial,
      part: i + 1,
      v0,
      t0,
      h0,
      v1,
      t1,
      h1,
      amount,
      quality,
      model: sec(yes.t),
      low,
      high,
      within: +(low <= amount && amount <= high),
      capNo,
      generous,
      above: +(amount > capNo),
      aboveGenerous: +(amount > generous),
    })
  }
csv('observed', named)
for (const q of [named, named.filter((r) => r.quality === 'both')]) {
  console.log(
    'N, within, aboveNo, aboveBestNo',
    q.length,
    ...['within', 'above', 'aboveGenerous'].map((k) => sum(q.map((r) => r[k]))),
  )
}
