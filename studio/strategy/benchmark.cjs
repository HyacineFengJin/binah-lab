// Reproducible model comparison. No game observations enter the objective.
'use strict'
const assert = require('node:assert/strict')
const { search, fixture, reference, replay, data, engine, combat, lab } = require('./fixture.cjs')
function better(a, b, goal) {
  if (!a || !a.valid) return false
  if (!b) return true
  if (goal === 'damage' && a.goalDamage !== b.goalDamage) return a.goalDamage > b.goalDamage
  if (a.kill !== b.kill) return (a.kill ?? Infinity) < (b.kill ?? Infinity)
  return a.damage > b.damage
}
function score(plan, state) {
  return { plan, ...combat.simulate(plan, state, data, { mode: 'expected', detail: false }) }
}
function options(p, r) {
  const list = []
  for (const c of r.choices) {
    const x = c.actor,
      rule = data.rules[p.team[x].id]
    const targets = ['ally', 'other'].includes(rule?.target)
      ? p.deck.filter((i) => i < 4 && (rule.target === 'ally' || i !== x))
      : [engine.targetFor(p, x, data)]
    for (const target of targets) list.push({ actor: x, target })
  }
  return list
}
// One-step lookahead. Evaluate each possible next card to the end with
// subsequent EXs disabled. Continue even when a move only sets up the next.
function greedy(base, budget, goal) {
  let plan = base,
    state = engine.run(plan, data, { lean: true }),
    count = 1,
    best = score(plan, state)
  while (plan.steps.length < 240 && count < budget) {
    let chosen = null
    for (const step of options(plan, state)) {
      if (count >= budget) break
      const next = { ...plan, steps: [...plan.steps, step] }
      const r = engine.run(next, data, { lean: true })
      if (!r.valid) continue
      ++count
      const z = score(next, r)
      if (
        better(z, chosen, goal) ||
        (z.valid && chosen && !better(chosen, z, goal) && r.end < chosen.state.end)
      )
        chosen = { ...z, state: r }
    }
    if (!chosen) break
    if (better(chosen, best, goal)) best = chosen
    plan = chosen.plan
    state = chosen.state
    if (best.kill != null && state.end > best.kill) break
  }
  return { ...best, count }
}

// Same opening, same backup order, identical simulation budget ceiling.
// Sample hand uniformly, target allied buffs with either the default or a legal ally.
function randomRollouts(base, budget, goal, seed) {
  let state = (seed ^ 0x632be59b) >>> 0
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const pick = (xs) => xs[Math.floor(random() * xs.length)]
  let best = score(base, engine.run(base, data, { lean: true }))
  const rate = engine.economy(base, data).rate
  const limit = Math.min(240, Math.ceil(base.duration * rate) + 4)
  for (let i = 1; i < budget; ++i) {
    const hand = base.deck.slice(0, 3),
      tail = base.deck.slice(3)
    const p = { ...base, steps: [] }
    for (let j = 0; j < limit; ++j) {
      const actor = pick(hand)
      let target = engine.targetFor(p, actor, data)
      const rule = data.rules[p.team[actor].id]
      if (['ally', 'other'].includes(rule?.target) && random() < 0.4) {
        target = pick(p.deck.filter((x) => x < 4 && (rule.target === 'ally' || x !== actor)))
      }
      const step = { actor, target }
      if (random() < 0.24) step.minCost = pick([6, 8, 9.5, 10])
      p.steps.push(step)
      tail.push(actor)
      hand[hand.indexOf(actor)] = tail.shift()
    }
    let r = engine.run(p, data, { lean: true })
    if (!r.valid) {
      p.steps.length = r.rows.findIndex((v) => !v.valid)
      r = engine.run(p, data, { lean: true })
    }
    const z = score(p, r)
    if (better(z, best, goal)) best = z
  }
  return { ...best, count: budget }
}

function testCases() {
  const base = fixture()
  // The legacy benchmark blanks both the timed commands and observational notes.
  const legacy = { ...lab.example('mika', data), title: '基准', steps: [], notes: '', goal: 70 }
  const custom = fixture({
    ids: [10045, 10000, 10019, 13008, 20008, 20020],
    stage: '自定义轻装靶',
    terrain: 'urban',
    goal: 60,
    duration: 115,
    boss: {
      id: 'custom',
      name: '自定义轻装靶',
      level: 80,
      hp: 9000000,
      def: 950,
      armor: 'LightArmor',
      attack: 0,
      evade: 60,
      critRes: 10,
      critDmgRes: 5000,
      events: [
        { kind: 'invulnerable', time: 25, duration: 9 },
        { kind: 'vulnerable', time: 45, duration: 12, value: 1.6 },
      ],
    },
  })
  const blue = fixture({
    ids: [10064, 10066, 10052, 10021, 20008, 20039],
    stageId: 'shirokuro-insane-urban',
    goal: 90,
  })
  return {
    legacy: { plan: legacy, goal: 'time' },
    binah: { plan: base, goal: 'time' },
    light: { plan: custom, goal: 'damage' },
    mystic: { plan: blue, goal: 'damage' },
  }
}

function benchmark({ budget = 240, seeds = [42], only } = {}) {
  const summary = []
  function log(key, method, seed, start, candidate) {
    const z = candidate,
      duration = Math.round(performance.now() - start)
    const full = replay(z.plan)
    assert.equal(full.valid, true)
    for (const k of ['kill', 'damage', 'goalDamage', 'goalHP', 'hp']) assert.equal(z[k], full[k])
    const steps = engine.run(z.plan, data).rows.filter((r) => r.t <= (z.kill ?? Infinity)).length
    summary.push({
      case: key,
      method,
      seed,
      simulations: z.count,
      steps,
      kill: z.kill == null ? null : +z.kill.toFixed(3),
      deadline: z.plan.goal,
      goalDamage: z.goalDamage,
      damage: z.damage,
      ms: duration,
    })
  }
  for (const [key, { plan, goal }] of Object.entries(testCases())) {
    if (only && key !== only) continue
    let t = performance.now()
    log(key, 'idle', null, t, { ...score(plan, engine.run(plan, data)), count: 1 })
    if (key === 'legacy') {
      const ref = { ...plan, steps: reference() }
      t = performance.now()
      log(key, 'reference', null, t, { ...score(ref, engine.run(ref, data)), count: 1 })
    }
    t = performance.now()
    log(key, 'greedy', null, t, greedy(plan, budget, goal))
    for (const seed of seeds) {
      t = performance.now()
      log(key, 'random', seed, t, randomRollouts(plan, budget, goal, seed))
      t = performance.now()
      const result = search(plan, data, { budget, seed, goal })
      assert.ok(result.count <= budget)
      log(key, 'strategy', seed, t, { ...result.candidates[0], count: result.count })
    }
  }
  return summary
}

// Keep the in-app deadline for this separate diagnostic. The third, sealed
// seed stream is generated only after all three plans have been frozen.
function auditReference(budget = 1200, seed = 39, n = 256) {
  const manual = lab.example('mika', data)
  const blank = { ...manual, title: '基准', steps: [], notes: '' }
  const used = new Set()
  const judge = {
    simulate(p, r, d, o) {
      if (o.mode === 'sample') used.add(o.seed)
      return combat.simulate(p, r, d, o)
    },
  }
  const settings = { budget, goal: 'stable', seed, combat: judge }
  const plans = {
    manual,
    fromBlank: search(blank, data, settings).best,
    fromManual: search(manual, data, settings).best,
  }
  const seeds = []
  for (let i = 1; seeds.length < n; ++i) {
    const value = (Math.imul(i, 1664525) + 1013904223) & 0x7fffffff
    if (!used.has(value)) seeds.push(value)
  }
  const summary = [],
    bursts = [],
    parts = []
  for (const [axis, p] of Object.entries(plans)) {
    const r = engine.run(p, data, { lean: true }),
      b = replay(p)
    assert.ok(r.valid && b.valid)
    let wins = 0
    for (const seed of seeds) {
      const z = combat.simulate(p, r, data, { mode: 'sample', seed, detail: false })
      if (z.valid && z.kill != null && z.kill <= p.goal + 1e-8) ++wins
    }
    summary.push({
      axis,
      deadline: p.goal,
      expectedKill: b.kill,
      remaining: b.goalHP,
      wins,
      trials: n,
      rate: +(wins / n).toFixed(4),
    })
    const hits = b.events.filter((e) => e.kind === 'damage' && e.source === 'ex')
    const total = p.team.map((_, actor) =>
      hits.filter((e) => e.actor === actor).reduce((v, e) => v + e.damage, 0),
    )
    const lead = total.indexOf(Math.max(...total))
    for (const row of r.rows.filter((x) => x.actor === lead)) {
      const group = hits.filter((e) => e.i === row.i)
      if (!group.length) continue
      for (const h of group)
        parts.push({
          axis,
          step: row.i + 1,
          part: h.part,
          t: +h.t.toFixed(3),
          attack: h.atk,
          defense: h.def,
          damage: h.damage,
          remaining: h.hp,
        })
      bursts.push({
        axis,
        actor: lead,
        step: row.i + 1,
        cast: +row.t.toFixed(3),
        cost: row.cost,
        slot: row.slot,
        next: row.next,
        ready: +row.nextReady.toFixed(3),
        lastHit: +group.at(-1).t.toFixed(3),
        hits: group.length,
        damage: group.reduce((v, e) => v + e.damage, 0),
      })
    }
  }
  return { summary, bursts, parts }
}
if (require.main === module && process.argv[2] === 'audit') {
  const { summary, bursts, parts } = auditReference(...process.argv.slice(3, 6).map(Number))
  console.table(summary)
  console.table(bursts)
  if (process.argv.includes('--parts')) console.table(parts)
} else if (require.main === module) {
  const args = process.argv.slice(2)
  const budget = Number(args[0] || 240)
  const seeds = (args[1] || '42').split(',').map(Number)
  const summary = benchmark({ budget, seeds, only: args[2] })
  console.table(summary)
}
module.exports = { benchmark, greedy, randomRollouts, testCases, auditReference }
