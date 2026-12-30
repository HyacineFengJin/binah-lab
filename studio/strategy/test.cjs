'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const vm = require('node:vm')
const fs = require('node:fs')
const { search, fixture, reference, replay, data, engine, combat } = require('./fixture.cjs')

function deepFreeze(x) {
  for (const v of Object.values(x)) if (v && typeof v === 'object') deepFreeze(v)
  return Object.freeze(x)
}
function runner(overrides = {}) {
  const calls = [],
    notices = []
  const service = {
    simulate(p, r, d, o) {
      assert.ok(r.valid && r.rows.every((row) => row.valid && row.t <= p.duration))
      assert.strictEqual(d, data)
      calls.push(o)
      return (overrides.simulate || combat.simulate)(p, r, d, o)
    },
  }
  return {
    calls,
    notices,
    options: {
      engine,
      combat: service,
      budget: 115,
      seed: 42,
      progress: (x) => notices.push(x),
      ...overrides,
    },
  }
}
function verify(p, res, keep = 0, allowDeck = false) {
  assert.ok(res.count <= res.budget)
  assert.equal(res.count, res.stats.expected + res.stats.pilot + res.stats.audit)
  assert.deepEqual(res.best, res.candidates[0].plan)
  for (const z of res.candidates) {
    const q = z.plan
    assert.deepEqual(q.team, p.team)
    assert.deepEqual(q.boss, p.boss)
    assert.deepEqual(q.steps.slice(0, keep), p.steps.slice(0, keep))
    assert.deepEqual(q.deck.slice(0, 3), p.deck.slice(0, 3))
    assert.deepEqual(q.deck.slice().sort(), p.deck.slice().sort())
    if (!allowDeck) assert.deepEqual(q.deck, p.deck)
    assert.ok(q.steps.length <= 240)
    if (!z.baseline)
      for (const s of q.steps.slice(keep)) {
        for (const k of ['cost', 'delay', 'duration', 'note', 'key']) assert.ok(!(k in s))
      }
    const actual = replay(q, 'expected', res.seed)
    assert.equal(actual.valid, true)
    for (const k of ['kill', 'damage', 'hp', 'goalDamage', 'goalHP']) assert.equal(z[k], actual[k])
    assert.ok(z.rate == null || (z.rate >= 0 && z.rate <= 1 && z.wins / z.trials === z.rate))
  }
}
test('Worker-style script loads without DOM or server APIs', () => {
  const context = { BAData: data, BAEngine: engine, BACombat: combat, BAChain: globalThis.BAChain }
  vm.runInNewContext(fs.readFileSync(require.resolve('./strategy.js'), 'utf8'), context)
  assert.equal(typeof context.BAStrategy.search, 'function')
  const p = fixture({ steps: [{ actor: 0, target: 1, lock: true, time: 10 }] })
  const result = context.BAStrategy.search(p, undefined, { budget: 28 })
  assert.equal(result.keep, 1)
  verify(p, structuredClone(result), 1)
})
test('Learns six-slot schedules, conserves budget and keeps a real prefix', () => {
  const p = deepFreeze(
    fixture({
      steps: [
        { actor: 0, target: 1, time: 9, cost: 3, key: 'a', note: '手写' },
        { actor: 4, target: 3, time: 19, delay: 4, duration: 9 },
        { actor: 1, time: 34 },
      ],
    }),
  )
  for (const goal of ['time', 'damage', 'stable']) {
    const { options, calls, notices } = runner({ goal, keep: 1, allowDeck: true, budget: 180 })
    const a = search(p, data, options)
    verify(p, a, 1, true)
    assert.equal(calls.length, a.count)
    assert.ok(a.stats.updates > 0 && a.stats.beamDepth > 0)
    assert.ok(a.candidates.length >= 3)
    assert.deepEqual(a.baseline.plan, p)
    assert.ok(a.candidates[0].kill != null)
    assert.ok(a.best.steps.length >= 5)
    assert.equal(notices.at(-1).fraction, 1)
    assert.ok(notices.every((v, i) => i === 0 || notices[i - 1].count <= v.count))
    const b = search(p, data, { goal, keep: 1, allowDeck: true, budget: 180, seed: 42 })
    assert.deepEqual(a, b)
    a.best.team[0].id = 23
    assert.notEqual(p.team[0].id, 23)
  }
})
test('Can stop with a valid result and no extra simulations', () => {
  const { options, calls } = runner({ budget: 1000, progress: (x) => x.count < 17 })
  const p = fixture(),
    z = search(p, data, options)
  assert.ok(z.cancelled)
  assert.ok(z.count >= 17 && z.count < 25)
  assert.equal(z.count, calls.length)
  verify(p, z)
})
test('Rejects an invalid fixed hand, replaces invalid unlocked suffix', () => {
  const p = fixture({ steps: [{ actor: 5, target: 1 }] })
  const z = search(p, data, runner().options)
  assert.equal(z.baseline, null)
  verify(p, z)
  assert.throws(() => search(p, data, runner({ keep: 1 }).options), /锁定|手牌|出牌|卡牌|技能/)
  assert.throws(() => search({ ...p, deck: [0, 0, 1, 2, 3, 4] }, data, runner().options), /备牌/)
})
test('Cancellation during paired trials skips incomplete rounds for all plans', () => {
  let stopAt
  const { options, calls } = runner({
    budget: 220,
    goal: 'stable',
    progress(x) {
      if (x.phase === 'audit') stopAt ??= x.count + 8
      return !stopAt || x.count < stopAt
    },
  })
  const p = fixture(),
    z = search(p, data, options)
  assert.ok(z.cancelled)
  assert.equal(calls.length, z.count)
  assert.equal(new Set([...z.candidates, z.baseline].map((c) => c.trials)).size, 1)
})
test('Trials use paired seeds and pilot/audit seed sets are disjoint', () => {
  const { options, calls } = runner({ goal: 'stable', budget: 420 })
  const p = fixture({ goal: 98 }),
    z = search(p, data, options)
  verify(p, z)
  const seeds = calls.filter((o) => o.mode === 'sample').map((o) => o.seed)
  const pilot = new Set(seeds.slice(0, z.stats.pilot))
  const audit = new Set(seeds.slice(z.stats.pilot))
  assert.ok(pilot.size >= 4 && audit.size >= 16)
  assert.ok([...pilot].every((seed) => !audit.has(seed)))
  for (const c of [...z.candidates, z.baseline]) {
    assert.equal(c.trials, audit.size)
    assert.equal(c.pilot.trials, pilot.size)
    const samples = Array.from(audit, (seed) => replay(c.plan, 'sample', seed))
    assert.equal(c.wins, samples.filter((s) => s.valid && s.kill != null && s.kill <= p.goal).length)
  }
})

// Objective-only tests use a tiny synthetic payoff and the actual fee/hand
// engine. They are not game mechanics or gameplay measurements.
function duel(overrides = {}) {
  return fixture({
    ids: [10059, 10007, null, null, null, null],
    deck: [0, 1],
    duration: 30,
    startCost: 10,
    rate: 0.08,
    goal: 15,
    ...overrides,
  })
}
function outcome(kill, damage = kill == null ? 0 : 1000) {
  return { damage, hp: 1000 - damage, goalDamage: damage, goalHP: 1000 - damage, kill, valid: true }
}
test('The time objective and deadline damage can prefer different casts', () => {
  const p = duel()
  const simulate = (_p, r) => {
    if (!r.rows.length) return outcome(null)
    return r.rows[0].actor === 0
      ? { ...outcome(16), goalDamage: 50, goalHP: 950 }
      : { ...outcome(22), goalDamage: 930, goalHP: 70 }
  }
  const time = search(p, data, runner({ goal: 'time', simulate }).options)
  const damage = search(p, data, runner({ goal: 'damage', simulate }).options)
  assert.equal(time.best.steps[0].actor, 0)
  assert.equal(damage.best.steps[0].actor, 1)
})
test('Risk objective can trade expected speed for a reliable finish', () => {
  const p = duel()
  const simulate = (_p, r, _d, o) => {
    const first = r.rows[0]
    if (!first) return outcome(null)
    if (!first.actor && o.mode === 'sample' && o.seed % 2) return outcome(null)
    return outcome(first.t + (first.actor ? 6 : 2))
  }
  const time = search(p, data, runner({ goal: 'time', simulate, budget: 260 }).options)
  const stable = search(p, data, runner({ goal: 'stable', simulate, budget: 260 }).options)
  assert.equal(time.best.steps[0].actor, 0)
  assert.equal(stable.best.steps[0].actor, 1)
  assert.equal(stable.candidates[0].rate, 1)
  assert.ok(time.candidates[0].rate < 1)
})
test('Holdout safety gate retains a legal original when pilot overfits', () => {
  const p = duel({ steps: [{ actor: 0, note: '保留' }] })
  let phase
  const simulate = (_p, r, _d, o) => {
    const first = r.rows[0]
    if (!first) return outcome(null)
    if (o.mode === 'sample' && (first.actor === 0) !== (phase === 'audit')) return outcome(null)
    return outcome(first.actor ? 1 : 2)
  }
  const { options } = runner({
    goal: 'stable',
    simulate,
    budget: 200,
    progress: (x) => {
      phase = x.phase
    },
  })
  const z = search(p, data, options)
  assert.ok(z.fallback)
  assert.deepEqual(z.best, p)
  assert.equal(z.candidates[0].rate, 1)
  assert.equal(z.candidates[0].baseline, true)
})
test('A legal incumbent cannot lose an exact tie', () => {
  const p = duel({ steps: [{ actor: 0, note: '原始合法轴' }] })
  const z = search(p, data, runner({ simulate: () => outcome(10) }).options)
  assert.deepEqual(z.best, p)
  assert.deepEqual(z.baseline.plan, p)
})
test('Single-card timeline can wait for a narrow vulnerable window', () => {
  const p = duel({
    deck: [0],
    ids: [10059, null, null, null, null, null],
    boss: {
      hp: 1000,
      events: [{ kind: 'invulnerable', time: 0, duration: 11 }],
    },
  })
  const simulate = (_p, r) => outcome(r.rows.some((x) => x.t >= 11 && x.t <= 11.1) ? 11.4 : null)
  const z = search(p, data, runner({ simulate }).options)
  assert.equal(z.candidates[0].kill, 11.4)
  assert.equal(engine.run(z.best, data).rows[0].t, 11)
})

test('Optional backup search preserves visible slots and fixed steps', () => {
  const p = fixture({ steps: [{ actor: 0, target: 1, time: 9, cost: 3, note: '先手不动' }] })
  const simulate = (_p, r) => outcome(r.rows[1]?.actor === 5 ? r.rows[1].t + 1 : null)
  const no = search(p, data, runner({ simulate, budget: 120, keep: 1 }).options)
  const yes = search(p, data, runner({ simulate, budget: 120, keep: 1, allowDeck: true }).options)
  assert.equal(no.candidates[0].kill, null)
  assert.notEqual(yes.candidates[0].kill, null)
  assert.equal(yes.best.deck[3], 5)
  assert.deepEqual(yes.best.deck.slice(0, 3), p.deck.slice(0, 3))
  assert.deepEqual(yes.best.steps[0], p.steps[0])
})
test('Original full schedule replays and neither deterministic objective regresses', () => {
  const p = fixture({ steps: reference() })
  const before = replay(p)
  for (const goal of ['time', 'damage']) {
    const z = search(p, data, { goal, budget: 150, seed: 42 })
    verify(p, z)
    if (goal === 'time') assert.ok(z.candidates[0].kill <= before.kill)
    else assert.ok(z.candidates[0].goalDamage >= before.goalDamage)
    assert.equal(z.baseline.kill, before.kill)
    assert.equal(z.baseline.goalDamage, before.goalDamage)
  }
})
test('Uncorrected casts are blocked, coupled replay defers the locked cast through a stun', () => {
  const p = fixture({ duration: 70, steps: [{ actor: 0, target: 1, time: 9 }] })
  p.boss.events = [{ kind: 'stun', target: 0, time: 5, duration: 18 }]
  const raw = combat.simulate(p, engine.run(p,data,{events:[]}), data)
  assert.ok(raw.blockedCasts.length)
  const corrected = BALab.run(p,data)
  assert.ok(corrected.iterations >= 2)
  assert.equal(corrected.replay.rows[0].t,23)
  assert.equal(corrected.battle.valid,true)
  const z = search(p, data, { budget: 110, seed: 43 })
  assert.equal(z.baseline.damage,corrected.battle.damage)
  assert.ok(z.stats.feedback>0)
  verify(p, z)
  for (const row of BALab.run(z.best, data).replay.rows) {
    if (row.actor === 0) assert.ok(row.t < 5 || row.t >= 23)
  }
})
test('Chain engine supplies copied cards, real form costs and repeated free shots', () => {
  assert.ok(globalThis.BAChain, 'Load chain.js before testing transformations')
  const p = fixture({
    ids: [10086, 10045, 10089, 10096, 20041, 20039],
    deck: [1, 2, 4, 3, 0, 5],
    steps: [{ actor: 1 }, { actor: 2, target: 0 }, { actor: 4, target: 0 }],
    duration: 95,
    goal: 90,
  })
  p.boss.armor = 'LightArmor'
  p.boss.hp = 24000000
  const z = search(p, data, { budget: 100, keep: 3, seed: 42, goal: 'damage' })
  verify(p, z, 3)
  const rows = engine.run(z.best, data).rows
  assert.ok(rows.some((r) => r.form > 0 && r.actor === 0 && r.cost === 0))
  assert.ok(rows.some((r) => r.source === 4 && r.actor === 0))
  assert.ok(z.best.steps.every((s) => s.cost == null))
})
test('Tiny budget holds, including strict step cap and no feasible additional action', () => {
  for (const budget of [1, 2, 3, 5, 12, 16, 24, 32]) {
    const p = duel({ startCost: 0, rate: 0.0001 })
    const { options, calls } = runner({ budget, goal: 'stable', simulate: () => outcome(null) })
    const z = search(p, data, options)
    assert.ok(z.count <= budget)
    assert.equal(calls.length, z.count)
    assert.deepEqual(z.best, p)
  }
  const p = duel({
    autoEffects: false,
    refill: 0,
    gap: 0,
    steps: Array.from({ length: 240 }, () => ({ actor: 0, cost: 0 })),
  })
  const z = search(p, data, runner({ budget: 12, keep: 240, simulate: () => outcome(null) }).options)
  assert.deepEqual(z.best, p)
  assert.equal(z.best.steps.length, 240)
})
test('Pre-aborted request consumes no battle calls and reports cancellation', () => {
  const { options, calls } = runner({ signal: AbortSignal.abort() })
  const z = search(fixture(), data, options)
  assert.equal(calls.length, 0)
  assert.equal(z.cancelled, true)
  assert.equal(z.best, null)
})

test('Reference labels cannot affect the search path and exported axes replay', () => {
  const p = fixture(),
    labelled = { ...p, title: '录像对照', notes: '任意文字，保持原样。' }
  const a = search(p, data, { seed: 18, budget: 76 }),
    b = search(labelled, data, { seed: 18, budget: 76 })
  assert.deepEqual(a.best.steps, b.best.steps)
  assert.deepEqual(a.best.deck, b.best.deck)
  assert.deepEqual(a.stats, b.stats)
  for (const c of b.candidates) {
    const clean = BAShare.clean(c.plan)
    assert.equal(replay(clean).damage, c.damage)
    assert.equal(replay(clean).kill, c.kill)
  }
})
test('Mixed squad sizes and EX forms survive normal export/import', () => {
  const rosters = [
    [10059, null, null, null, null, null],
    [10000, null, 10019, null, 20008, null],
    [10086, 10045, 10089, 10096, 20041, 20039],
    [10122, 10134, 10074, 10111, 20060, 20020],
    [10043, 10059, 16008, 13005, 20013, 20022],
    [10064, 10033, 10014, 10046, 20008, 20020],
    [10062, 10050, 10109, 10143, 20020, 20008],
  ]
  for (const [seed, ids] of rosters.entries()) {
    const deck = ids.flatMap((v, i) => (v != null ? [i] : []))
    const p = fixture({ ids, deck, duration: 60, goal: 46 })
    const z = search(p, data, { budget: 32, seed, allowDeck: true })
    verify(p, z, 0, true)
    const q = BAShare.clean(z.best)
    assert.equal(replay(q).damage, z.candidates[0].damage)
  }
})
test('Larger preset keeps the previous expected incumbent', () => {
  const p = fixture({ duration: 80 })
  const a = search(p, data, { budget: 240, goal: 'damage', seed: 13 })
  const b = search(p, data, { budget: 310, goal: 'damage', seed: 13 })
  assert.ok(b.candidates[0].goalDamage >= a.candidates[0].goalDamage)
})

test('A team-specific increased cost cap is available for legal burst banking', () => {
  const p = fixture()
  for (const i of [4, 5]) Object.assign(p.team[i], { weapon: 60, weaponStars: 4 })
  const cap = engine.run(p, data).cap
  assert.equal(cap, 11)
  let observed = 0
  const { options } = runner({
    budget: 90,
    seed: 23,
    simulate(plan, r, d, o) {
      for (const x of plan.steps) observed = Math.max(observed, x.minCost || 0)
      return combat.simulate(plan, r, d, o)
    },
  })
  const z = search(p, data, options)
  assert.ok(observed > 10 && observed <= cap)
  verify(p, z)
  assert.equal(replay(BAShare.clean(z.best)).kill, z.candidates[0].kill)
})
