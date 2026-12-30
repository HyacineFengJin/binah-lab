'use strict'
// 只读数值样本。对照期望轴并对每一段单独代入当时的实读 HP。
const { data } = require('./fixture.cjs')
const assert = require('node:assert/strict')
const fixtures = require('./fixtures.json')
const summary = []
const shift = Number(process.argv.find((s) => s.startsWith('--buff='))?.split('=')[1] ?? 0)
const shiftByRun = process.argv.includes('--source-lags')
const tickGoal = process.argv.includes('--tick-goal')
for (const { name, team, goal, terrain, opening, invulnerable, casts, observed, lags, totals } of fixtures) {
  const rows = casts.map(([actor, target, tick], i) => {
    const m = team[actor]
    let delay
    if (shift && [4, 5].includes(actor)) delay = (data.skills[m.id].Ex.Effects[0].ApplyFrame + shift) / 30
    if (shiftByRun && lags?.[actor]) delay = Math.round(lags[actor] * 30) / 30
    return { i, actor, target, t: tick / 30, id: m.id, ex: m.ex, form: 0, valid: true, delay }
  })
  const boss = {
    id: 'custom',
    name: '比纳',
    level: 80,
    hp: 7000000,
    def: 5000,
    evade: 100,
    armor: 'HeavyArmor',
    bullet: 'Pierce',
    critRes: 20,
    critDmgRes: 8000,
    studentDebuffs: { StabilityRate_Coefficient: -5000, AccuracyPoint_Coefficient: -2000 },
    events: invulnerable.map(([time, duration]) => ({ kind: 'invulnerable', time, duration })),
  }
  const plan = {
    team,
    boss,
    goal: tickGoal ? Math.round(goal * 30) / 30 : goal,
    terrain,
    duration: 180,
    opening,
    steps: rows.map((r) => ({ ...r, time: r.t })),
  }
  const out = BACombat.simulate(plan, { rows }, data)
  const panel = BAStats.calc(team[1], data)
  const fx = BASkills.resolve(team[1], data).ex.Effects[0]
  const mika = out.events.filter((e) => e.kind === 'damage' && e.actor === 1 && e.source === 'ex')
  let timed = 0,
    one = 0,
    read = 0,
    compatible = 0
  const checks = []
  for (const [serial, part, left, right, hp, amount] of observed) {
    const e = mika.find((z) => z.serial === serial && z.part === part)
    if (amount != null) read++
    if (!e) continue
    const lo = Math.round(left * 30),
      hi = Math.round(right * 30),
      tick = Math.round(e.t * 30)
    const match = lo < tick && tick <= hi
    if (match) timed++
    if (lo - 1 < tick && tick <= hi + 1) one++
    const h = BADamage.hit(panel, boss, {
      a: e.a,
      d: e.d,
      support: out.support,
      scale: e.scale,
      weight: e.weight,
      hpScale: BADamage.hpScale(fx.TargetHpRateModifier, hp, boss.hp),
      terrain,
      crit: 'always',
      source: 'ex',
    })
    const inside = amount == null ? null : amount >= h.min && amount <= h.max
    if (inside) compatible++
    checks.push({
      serial,
      part,
      tick,
      match,
      hp,
      amount,
      atk: h.atk,
      def: h.def,
      min: h.min,
      max: h.max,
      expected: h.damage,
      inside,
    })
  }
  if (process.argv.includes('--verbose')) console.table(checks)
  summary.push({
    name,
    total: observed.length,
    timed,
    one,
    read,
    compatible,
    goal: plan.goal,
    goalHP: out.goalHP,
    kill: out.kill?.toFixed(3),
    support: out.support.attack,
  })
  if (name === 'yeming') {
    assert.equal(out.support.attack, 758)
    if (!shift) {
      assert.equal(checks.length, 33)
      assert.ok(checks[23].inside)
      assert.ok(compatible >= 26)
    }
    const teamTotals = Array(6).fill(0)
    const bySource = {}
    for (const e of out.events)
      if (e.kind === 'damage' && e.t <= plan.goal) {
        teamTotals[e.actor] += e.damage
        if (e.actor === 1) bySource[e.source] = (bySource[e.source] || 0) + e.damage
      }
    console.log('夜明第 3 轮第 2 段', checks[23])
    console.log({ recorded: totals, teamTotals, delta: teamTotals.map((v, i) => totals[i] - v), bySource })
    const readable = checks.filter((c) => c.amount != null)
    console.table(
      [1, 2, 3, 0].map((seq) => {
        const lines = readable.filter((r) => !seq || r.serial === seq)
        const amount = lines.reduce((s, r) => s + r.amount, 0)
        const expected = lines.reduce((s, r) => s + r.expected, 0)
        const rawPosition = lines.reduce((s, r) => s + (r.amount - r.min) / (r.max - r.min), 0) / lines.length
        return {
          serial: seq || '合计',
          read: lines.length,
          amount,
          expected,
          difference: amount - expected,
          rawPosition,
        }
      }),
    )
    if (process.argv.includes('--sample')) {
      const n = 2000,
        f = BACombat.compile(plan, data, { mode: 'sample', detail: false })
      let wins = 0,
        mean = 0
      const times = []
      for (let seed = 0; seed < n; seed++) {
        const res = f({ rows }, { seed })
        if (res.valid && res.kill != null && res.goalHP === 0) wins++
        mean += res.goalHP
        times.push(res.kill ?? Infinity)
      }
      times.sort((a, b) => a - b)
      console.log({ n, wins, meanHP: mean / n, times: [0.05, 0.5, 0.95].map((q) => times[Math.floor(q * n)]) })
    }
  }
}
console.table(summary)
const totals = Object.fromEntries(
  ['total', 'timed', 'one', 'read', 'compatible'].map((k) => [k, summary.reduce((s, z) => s + z[k], 0)]),
)
console.log(totals)
assert.equal(totals.total, 242)
assert.equal(totals.read, 209)
if (!shift) {
  assert.ok(totals.timed >= 238)
  assert.equal(totals.one, 242)
  assert.ok(totals.compatible >= 200)
}
