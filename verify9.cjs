'use strict'
const A = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
const L = require('./model'),
  M = require('./microscope'),
  V = require('./variants'),
  R = require('./records'),
  O = require('./observations'),
  F = require('./factors')
const totals = (a) => a.reduce((x, y) => x + y, 0),
  n = (xs, f) => xs.filter(f).length,
  reference = (id) => V.scenarios(L, id).find((v) => v.recommended).c
const expectations = {
  field: [2452, 242528, 50, 7, 30, 33, 13439, 0],
  city: [2886, 52143, 83, 16, 37, 44, 0, 0],
  hestia: [2490, 62412, 53, 9, 28, 32, 0, 0],
  snow: [2078, 44075, 32, 7, 29, 33, 0, 0],
  yumi: [2490, 311970, 134, 11, 28, 32, 81800, 26751],
  otogi: [2462, 253447, 117, 12, 30, 32, 48400, 16497],
}
const old = {
  field: [2593, 413396],
  city: [3349, 350722],
  wild: [2536, 357302],
  jp: [3232, 448252],
  auto: [4306, 3877],
}
let cases = 0,
  shots = 0,
  actual = 0,
  strict = 0,
  one = 0,
  oldBest = 0,
  swaps = 0,
  early = 0,
  fees = 0,
  obsTests = 0
const evidence = {}
for (const [id, [t, h]] of Object.entries(old)) {
  const b = L.compile(L.defaults(id)),
    e = M.endAudit(L, b, O[id])
  A.deepEqual([b.kill, e.h], [t, h], id)
  A.equal(totals(Object.values(e.cleanup)), e.h)
}
const joint = config => M.secondTailBound9(L,L.compile(config),O.field,R.bursts.filter(d=>d.run==='field'))
const ceiling = joint(L.defaults('field'))
A.deepEqual([ceiling.need,ceiling.limit,ceiling.cap,ceiling.bound,ceiling.remaining,ceiling.compatible],[3499889,3438147,998789,1026057,45478,false])
A.equal(joint({...L.defaults('field'),hp:6900000}), null)
const oldField = L.compile(L.defaults('field')),
  end = M.endAudit(L, oldField, O.field)
A.deepEqual(
  [end.fee.t, end.fee.ready, end.fee.paid, end.best.left, end.ex, end.cleanup.aa, end.cleanup.ns],
  [1900, 1768, 1900, 285964, 0, 353694, 59702],
)
A.equal(M.lastFunding(L, L.compile({ ...L.defaults('field'), draw: 0 })).t, 1900)
for (const [id, o] of Object.entries(O)) {
  const opts = V.scenarios(L, id),
    samples = R.bursts.filter((q) => q.run === id)
  A.equal(new Set(opts.map((q) => q.name)).size, opts.length)
  if (o.totals) A.equal(totals(o.totals), 7000000)
  for (const v of opts) {
    const b = L.compile(v.c),
      test = M.endAudit(L, b, o)
    A(b.kill != null && test != null)
    A.equal(totals(test.before) + test.h, b.p.hp)
    A.equal(test.h, totals(Object.values(test.cleanup)))
    const rez = M.evidenceSubstitution(L, b, o, samples)
    if (rez) {
      A.equal(rez[0].remain, test.h)
      A.equal(rez[0].kill, b.kill)
      for (const q of rez) A.equal(q.remain + q.mika + q.others, b.p.hp)
    }
    const trial = L.trials(v.c, 177, true),
      control = L.trials(v.c, 177)
    const { cleanup, ...rest } = trial
    A.deepEqual(control, rest)
    if (cleanup) {
      A.equal(totals(cleanup.bins.map((v) => v.n)), trial.count)
      A.equal(cleanup.bins[0].n + (cleanup.delay?.n || 0), trial.kills.n)
      A(cleanup.bins[0].n >= cleanup.direct)
    }
    cases++
  }
  if (!samples.length) continue
  A.equal(
    n(opts, (q) => q.recommended),
    1,
  )
  const c = reference(id),
    b = L.compile(c)
  const ar = samples.map((d) => M.compareVolley(L, b, d)),
    list = ar.flatMap((q) => q.rows)
  const scans = ar.map(M.fitStats),
    amount = n(list, (x) => x.known)
  const fee = M.traceReview(L, b, R.traces[id]),
    sw = M.castReview(L, b, R.swaps[id])
  A.equal(
    amount,
    n(list, (x) => x.inside),
  )
  A.equal(
    sw.length,
    n(sw, (x) => x.inside),
  )
  A.equal(fee.n, fee.ok)
  A.equal(fee.n, fee.compared)
  const trial = M.evidenceSubstitution(L, b, o, samples)
  A.deepEqual(
    [
      b.kill,
      M.endAudit(L, b, o).h,
      fee.n,
      sw.length,
      amount,
      n(list, (x) => x.timing),
      trial[2].remain,
      trial[3].remain,
    ],
    expectations[id],
    id,
  )
  const budget = M.amountBudget(L, b, o, samples)
  A(budget)
  A(budget.min <= budget.max && budget.max <= budget.capOnly)
  A(budget.conditional && budget.conditional[0] <= budget.conditional[1])
  A.equal(budget.n, samples.length * 11)
  if (id === 'field') {
    A.equal(budget.otherObserved[0], 983756)
    A.deepEqual([trial[4].remain, trial[4].over], [0, 2761])
    A.deepEqual([trial[5].id, trial[5].remain, trial[5].kill], ['narrow', 288, 2045])
  }
  if (id === 'yumi') A.equal(budget.otherObserved[0], 946839)
  for (const [i, x] of list.entries()) {
    A(x.t1 > x.t0 && x.h0 >= x.h1 && x.h1 >= 0)
    if (i) A(list[i - 1].h1 >= x.h0 && list[i - 1].t1 <= x.t0)
    if (x.k === 'both') A.equal(x.raw, x.drop)
    if (x.k === 'mix') A.equal(x.raw, null)
    if (x.k === 'kill') A(x.raw >= x.drop && x.h1 === 0)
    if (x.part !== 11) A(x.timing)
    if (x.known) A(x.raw >= x.low && x.raw <= x.high)
    evidence[x.k] = (evidence[x.k] || 0) + 1
  }
  // Altering labels can change a diagnostic but cannot change a compiled event.
  const v = samples[0].hits[0],
    prev = v[6],
    hp = v[2],
    base = trial[0]
  try {
    v[6] = 1
    v[2] = 1
    const b2 = L.compile(c)
    A.equal(b2.kill, b.kill)
    A.deepEqual(b2.events, b.events)
    A.deepEqual(M.evidenceSubstitution(L, b2, o, samples)[0], base)
    obsTests++
  } finally {
    v[6] = prev
    v[2] = hp
  }
  shots += list.length
  actual += amount
  strict += n(list, (x) => x.timing)
  one += totals(scans.map((x) => x.one))
  oldBest += totals(scans.map((x) => x.old))
  fees += fee.n
  swaps += sw.length
  early += n(sw, (a) => a.early)
}
A.deepEqual(
  { shots, actual, strict, one, oldBest, swaps, early, fees, obsTests },
  {
    shots: 209,
    actual: 182,
    strict: 206,
    one: 209,
    oldBest: 10,
    swaps: 62,
    early: 7,
    fees: 469,
    obsTests: 6,
  },
)
A.deepEqual(evidence, { both: 134, text: 18, split: 18, hp: 9, kill: 3, mix: 27 })
A.equal(new Set(R.edges.map((r) => r.slice(0, 3).join('/'))).size, 11)
for (const [id, s, k, raw] of R.edges)
  A.equal(R.bursts.find((d) => d.run === id && d.serial === s).hits[k - 1][6], raw)
const raw = (id, no) => R.bursts.find((d) => d.run === id && d.serial === no).hits.map((v) => v[6])
const f2 = raw('field', 2)
A.deepEqual([totals(f2.slice(0, 3)), totals(f2.slice(3, -1)), f2[10]], [97971, 667585, 1032127])
A.equal(totals(raw('otogi', 1)), 2041638)
for (const [id, entries] of Object.entries(F))
  for (const q of entries) {
    const total = totals(q.fields.map((f) => f.mean)),
      a = L.defaults(id),
      b = V.scenarios(L, id).find((v) => v.name === q.name).c
    A.equal(2 ** q.fields.length, q.size)
    A(Math.abs(q.delta - total) < 0.001)
    const config = { ...a }
    for (const group of q.fields) for (const k of group.keys) config[k] = b[k]
    A.deepEqual(config, b)
    A(Math.abs((L.compile(a).kill - L.compile(b).kill) / 30 - total) < 0.001)
  }
for (const id of ['hestia', 'otogi']) {
  const c = reference(id)
  const rows = R.panels[id]
  A.equal(rows.length, 6)
  A.deepEqual(
    c.atk,
    rows.map((r) => r[6]),
  )
  A.equal(c.support, Math.floor(rows[4][6] / 10) + Math.floor(rows[5][6] / 10))
}
const split = V.scenarios(L, 'field').find((q) => q.name === '逐枪和两次实读标记').c
const base = L.compile(split),
  extra = M.extraReview(L, base, R.extra.field)
A.equal(
  n(extra, (r) => r.inside),
  27,
)
A.equal(
  n(extra, (r) => r.amountOk),
  19,
)
A.deepEqual(
  extra.filter((r) => r.type === 'aa1' && r.no === 14).map((r) => [r.raw, r.low, r.high]),
  [[3061, 2860, 4212]],
)
const candidate = reference('otogi')
const corrected = L.compile({ ...candidate, markAt: '1@27.233,2@53.500' })
const ns = M.extraReview(L, corrected, R.extra.otogi).filter((r) => r.type.startsWith('ns') && r.no === 2)
A.deepEqual(
  ns.map((r) => [r.when, r.raw, r.low, r.high]),
  [
    [1263, 35192, 34318, 50533],
    [1267, 28366, 21789, 32084],
    [1272, 26725, 21795, 32093],
  ],
)
A(ns.every((r) => r.inside && r.amountOk))
const flat = M.extraReview(L, L.compile({ ...candidate, firstMark: 28.5, markAt: '' }), R.extra.otogi)
A.equal(
  n(flat, (q) => q.amountOk === false),
  2,
)
A.equal(
  M.evidenceSubstitution(
    L,
    L.compile({ ...split, phaseMode: 'estimated' }),
    O.field,
    R.bursts.filter((d) => d.run === 'field'),
  ),
  null,
)
A.throws(() =>
  M.traceReview(L, base, [
    [0, 1, 1],
    [1, 1, 2],
  ]),
)
A.equal(L.trials({ ...split, plan: '' }, 100, true).cleanup, null)
const file = path.join(__dirname, 'results/audit/audit.json')
if (process.argv.includes('--artifacts')) {
  const a = JSON.parse(fs.readFileSync(file, 'utf8'))
  let files = 0
  for (const [id, d] of Object.entries(a)) {
    for (const [i, v] of V.scenarios(L, id).entries()) {
      const r = d.cases[i]
      A.equal(v.name, r.name)
      const z = JSON.parse(fs.readFileSync(path.resolve(path.dirname(file), r.config), 'utf8'))
      A.equal(z.format, 'binah-lab-4')
      A.deepEqual(z.config, v.c)
      const b = L.compile(v.c),
        o = O[id]
      A.equal(r.remaining, M.endAudit(L, b, o).h)
      A.deepEqual(r.outside, M.extraReview(L, b, R.extra[id]))
      A.deepEqual(
        r.effects,
        M.evidenceSubstitution(
          L,
          b,
          o,
          R.bursts.filter((v) => v.run === id),
        ),
      )
      A.equal(r.trial.count, 100000)
      files++
    }
  }
  A.equal(files, cases)
}
console.log(
  JSON.stringify({ cases, shots, actual, strict, one, oldBest, swaps, early, fees, obsTests, evidence }),
)
