/*
 * Binah Lab 08. Offline Monte Carlo. This is a count over the model's own
 * pseudo-random rolls with fixed cards, stats and movements. It estimates
 * neither the number of retries in a clip nor a probability for the real game.
 */
'use strict'
const L = require('./frozen/model'),
  V = require('./frozen/observations')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const dir = path.join(__dirname, 'frames')
fs.mkdirSync(dir, { recursive: true })
const n = 500000
// One-sided exact binomial upper bound, solving P_p(X <= k) = alpha.
// Solve above k/n, so computing the lower tail backwards from P(X=k) is stable.
function upper(k, n, alpha = 0.05) {
  if (k === 0) return -Math.expm1(Math.log(alpha) / n)
  if (k === n) return 1
  let logChoose = 0
  for (let i = 1; i <= k; i++) logChoose += Math.log((n - i + 1) / i)
  function cdf(p) {
    let term = Math.exp(logChoose + k * Math.log(p) + (n - k) * Math.log1p(-p)),
      sum = term
    for (let i = k; i > 0; i--) {
      term *= ((i / (n - i + 1)) * (1 - p)) / p
      if (term <= sum * 1e-15) break
      sum += term
    }
    return sum
  }
  let lo = k / n,
    hi = 1
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (cdf(mid) > alpha) lo = mid
    else hi = mid
  }
  const result = (lo + hi) / 2
  assert.ok(Math.abs(cdf(result) - alpha) < 1e-7)
  return result
}
assert.ok(Math.abs(upper(0, 5000) - 0.0005989670023149) < 1e-12)
assert.ok(Math.abs(upper(1, 2) - Math.sqrt(0.95)) < 1e-13)
const atLeastOne = (p, k) => -Math.expm1(k * Math.log1p(-p))
const rows = []
for (const id of ['field', 'wild', 'city', 'jp']) {
  const c = L.defaults(id),
    v = V[id]
  // Keep the v08 seed to nest the 5000-trial checks in the larger experiment.
  const mini = L.trials({ ...c, goal: v.duration }, 5000)
  assert.equal(mini.wins, { field: 5, wild: 32, city: 4, jp: 0 }[id])
  const q = L.trials({ ...c, goal: v.duration }, n)
  const prob = q.wins / n,
    hi = upper(q.wins, n)
  const r = {
    id,
    seed: c.seed,
    clock: +L.sec(L.f(v.duration)).toFixed(3),
    smallN: 5000,
    smallWins: mini.wins,
    smallUpper95: upper(mini.wins, 5000),
    n,
    wins: q.wins,
    estimate: prob,
    upper95: hi,
    oneIn100: atLeastOne(prob, 100),
    oneIn1000: atLeastOne(prob, 1000),
    upperIn100: atLeastOne(hi, 100),
  }
  rows.push(r)
  console.log(r)
}
const csv = [Object.keys(rows[0]).join(','), ...rows.map((row) => Object.values(row).join(','))]
fs.writeFileSync(path.join(dir, 'chances.csv'), csv.join('\n') + '\n')
