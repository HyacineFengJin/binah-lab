/*
 * Binah Lab 08. Two diagnostics, both independent of fit parameters.
 * 1. Split the variance of continuous, uncapped HP at the clip deadline by
 *    chronological innovations. Verify with a separate random stream.
 * 2. Shift a pair of NS impacts in two old outdoor runs, then re-check buffs.
 */
'use strict'
const L = require('./frozen/model'),
  V = require('./frozen/observations')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const dir = path.join(__dirname, 'frames')
fs.mkdirSync(dir, { recursive: true })
const sum = (x) => x.reduce((a, b) => a + b, 0)
const sec = (t) => +L.sec(t).toFixed(3)
const round = (x) => +x.toFixed(4)
function write(name, rows) {
  const csv = [Object.keys(rows[0]).join(','), ...rows.map((row) => Object.values(row).join(','))]
  fs.writeFileSync(path.join(dir, name + '.csv'), csv.join('\n') + '\n')
}
// Per independent segment, yield I * (d * CS + r * J * C'S').
// I and J are independent Bernoulli hits with probability p. C is the
// critical multiplier, S the uniform stability factor. The sum is scaled by A.
function moments(e) {
  const { segments: n, hit: p, base: A, bonus: r, low: l, cm, pc } = e
  const d = e.scale / n
  const m = ((1 + pc * (cm - 1)) * (1 + l)) / 2
  const q = ((1 + pc * (cm * cm - 1)) * (1 + l + l * l)) / 3
  const mean = p * (d + r * p) * m
  const second = p * ((d * d + r * r * p) * q + 2 * d * r * p * m * m)
  const variance = n * A * A * (second - mean * mean)
  assert.ok(Math.abs(n * A * mean - e.mean) < 1e-6 && variance >= 0)
  return variance
}
function split(id, n) {
  const v = V[id],
    b = L.compile(L.defaults(id)),
    H = b.p.hp
  const shots = b.events.filter((e) => e.t <= L.f(v.duration) && e.scale)
  const parts = [0, 0, 0, 0],
    factors = [0, 0, 0, 0]
  let hp = H
  for (const e of shots) {
    const s2 = moments(e),
      ex = e.kind === 'mika'
    e.category = ex ? (e.part === 11 ? 0 : 1) : e.x === 1 ? 2 : 3
    e.factor = ex ? 1 + hp / H : 1
    if (ex) {
      // Y'=Y-X(1+Y/H), X is independent of Y. Each older variance
      // contribution scales by E[(1-X/H)^2]. The new one is Var(X)(1+E[Y]/H)^2.
      const a2 = (1 - e.mean / H) ** 2 + s2 / H ** 2
      for (let k = 0; k < 4; k++) {
        parts[k] *= a2
        factors[k] *= a2
      }
      assert.ok(e.pc === 1 && e.segments === 1 && e.bonus === 0)
      const max = e.base * e.scale * e.cm * e.factor
      factors[0] += (e.hit * max ** 2 * (1 - e.low) ** 2) / 12
      factors[1] += e.hit * (1 - e.hit) * ((max * (1 + e.low)) / 2) ** 2
    } else factors[e.category] += s2
    parts[e.category] += s2 * e.factor ** 2
    hp -= e.mean * e.factor
  }
  const total = sum(parts)
  assert.ok(Math.abs(sum(factors) / total - 1) < 1e-10)
  const old = b.line.filter((e) => e.t <= L.f(v.duration)).at(-1).h
  assert.ok(hp <= old && old - hp <= shots.length)
  // Independent xorshift32 for the check, intentionally separate from the model's seed stream.
  let seed = 8388617
  const rand = () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  function draw(e) {
    let x = 0
    const base = e.scale / e.segments
    const unit = () => (rand() < e.pc ? e.cm : 1) * (e.low + (1 - e.low) * rand())
    for (let j = 0; j < e.segments; j++) {
      if (rand() >= e.hit) continue
      x += base * unit()
      if (e.bonus && rand() < e.hit) x += e.bonus * unit()
    }
    return x * e.base
  }
  let sampled = 0
  const estimated = [0, 0, 0, 0]
  for (let i = 0; i < n; i++) {
    let y = H
    const err = [0, 0, 0, 0]
    for (const e of shots) {
      const x = draw(e)
      if (e.kind === 'mika') {
        for (let j = 0; j < 4; j++) err[j] *= 1 - x / H
        y -= x * (1 + y / H)
      } else y -= x
      err[e.category] -= (x - e.mean) * e.factor
    }
    assert.ok(Math.abs(y - hp - sum(err)) < 1e-5)
    sampled += (y - hp) ** 2 / n
    for (let j = 0; j < 4; j++) estimated[j] += err[j] ** 2 / n
  }
  const pct = (x) => round((x * 100) / total)
  const checkPct = (x) => round((x * 100) / sampled)
  const biggestDiff = Math.max(...parts.map((x, j) => Math.abs(pct(x) - checkPct(estimated[j]))))
  assert.ok(biggestDiff < 1.5 && Math.abs(sampled / total - 1) < 0.05)
  return {
    id,
    rawMean: round(hp),
    old,
    sd: round(Math.sqrt(total)),
    tailsPct: pct(parts[0]),
    smallEXpct: pct(parts[1]),
    mikaOtherPct: pct(parts[2]),
    othersPct: pct(parts[3]),
    stabilityEXpct: pct(factors[0]),
    hitEXpct: pct(factors[1]),
    n,
    sdSampled: round(Math.sqrt(sampled)),
    tailsSampledPct: checkPct(estimated[0]),
    largestDiffPctPt: round(biggestDiff),
  }
}
function shift(id, delta) {
  const c = L.defaults(id),
    v = V[id],
    b = L.compile(c)
  const events = L.build(b.p, b.s)
  const ns = events.filter((e) => e.kind === 'ns' && e.x === 1 && e.t >= L.f(59) && e.t <= L.f(63))
  assert.equal(ns.length, 2)
  for (let e of ns) e.t += delta
  assert.ok(ns[1].t < b.groups.at(-1).t)
  events.sort((a, b) => a.t - b.t || a.priority - b.priority)
  L.prepare(b.p, events)
  const result = L.battle(b.p, events, true)
  if (!delta) assert.deepEqual(b.totals, result.totals)
  const hit = result.line.find((e) => e.name === ns[1].name)
  return v.checkpoints
    .filter(([, tm]) => tm > 57)
    .map(([vt, tm, obs]) => {
      const hp = result.line.filter((e) => e.t <= L.f(tm)).at(-1).h
      return {
        id,
        delta,
        ns: sec(ns[0].t),
        meteor: sec(ns[1].t),
        meteorDmg: hit.d,
        video: vt,
        time: tm,
        obs,
        hp,
        err: hp - obs,
        kill: sec(result.kill),
      }
    })
}
const table = ['field', 'wild', 'city', 'jp', 'auto'].map((id) => split(id, 50000))
const timings = ['field', 'wild'].flatMap((id) => [0, 30].flatMap((d) => shift(id, d)))
console.table(table)
write('split', table)
write('shift', timings)
