'use strict'
const { data, binah, peer } = require('./fixture.cjs')
const assert = require('node:assert/strict')
const seen = new Set()
let warnings = new Set(),
  n = 0
for (const m of data.students) {
  const { plan } = binah()
  plan.duration = 120
  plan.boss.hp = 500000000
  const i = m.slot === 'striker' ? 0 : 4
  plan.team[i] = { id: m.id, item: 2, weapon: 60, bond: 40, stars: 5 }
  plan.steps = Array.from({ length: 4 }, (_, x) => ({ actor: i, time: 8 + x * 27, target: 1 }))
  const replay = {
    rows: plan.steps.map((s, n) => ({ ...s, i: n, t: s.time, id: m.id, form: 0, ex: 5, valid: true })),
  }
  try {
    const test = BACombat.compile(plan, data)
    for (const mode of ['expected', 'sample']) {
      const opts = { mode, seed: 17 },
        r = test(replay, opts),
        u = test(replay, { ...opts, detail: false })
      for (const key of [
        'damage',
        'kill',
        'totals',
        'goalDamage',
        'students',
        'deadAt',
        'stuns',
        'counts',
        'blockedCasts',
        'valid',
        'hp',
        'phase',
      ])
        assert.deepEqual(u[key], r[key], key)
      assert.equal(
        r.totals.reduce((a, b) => a + b, 0),
        r.damage,
      )
      assert.equal(plan.boss.hp - r.hp, r.damage)
      for (const e of r.events) {
        seen.add(e.kind)
        for (const [k, x] of Object.entries(e))
          if (typeof x === 'number') assert.ok(Number.isFinite(x), e.kind + ':' + k)
      }
      for (const s of r.students) if (s) assert.ok(s.hp <= s.maxHP && s.hp >= 0)
      for (const w of r.warnings) warnings.add(w.replace(/^.+?：/, ''))
      n++
    }
  } catch (err) {
    console.error('失败', m.id, m.cn, err.message)
    process.exitCode = 1
  }
}
console.log('学生试算组数', n, '事件种类', seen.size, '提示类型', warnings.size)
if (process.argv.includes('--verbose')) console.log(seen, warnings)
const raids = require(peer('raids', 'raids.json'))
const ds = ['expected', 'sample']
const stats = new Map()
for (const [n, raid] of raids.entries()) {
  const example = binah(),
    { plan, replay } = example
  Object.assign(plan, {
    stage: raid.stage,
    duration: raid.duration,
    terrain: raid.terrain,
    difficulty: raid.difficulty,
    boss: raid.boss,
  })
  const mode = ds[n % ds.length],
    simulate = BACombat.compile(plan, data, { mode, seed: n })
  const a = simulate(replay),
    b = simulate(replay, { detail: false })
  const id = raid.boss.id
  try {
    for (const key of [
      'damage',
      'hp',
      'goalHP',
      'kill',
      'totals',
      'students',
      'deadAt',
      'stuns',
      'valid',
      'wipe',
      'blockedCasts',
      'interruptedCasts',
    ])
      assert.deepEqual(a[key], b[key], key)
    assert.equal(a.damage + a.hp, raid.boss.hp)
    assert.equal(
      a.totals.reduce((v, x) => v + x, 0),
      a.damage,
    )
    assert.equal(
      a.events.filter((e) => e.kind === 'damage').reduce((v, e) => v + e.damage, 0),
      a.damage,
    )
    assert.ok(a.goalHP >= a.hp && a.goalHP <= raid.boss.hp)
    assert.equal(
      a.events.filter((e) => e.kind === 'damage' && e.t <= plan.goal + 1e-7).reduce((v, e) => v + e.damage, 0),
      a.goalDamage,
    )
    assert.ok(a.kill == null || a.kill <= plan.duration)
  } catch (err) {
    console.error(id, err)
    process.exitCode = 1
  }
  stats.set(raid.stage, (stats.get(raid.stage) || 0) + 1)
}
console.log('关卡条目', raids.length, '不同关卡', stats.size)

// 固定种子混编，覆盖跨队触发、早期死亡和攻击中的眩晕。
let state = 9024
function pickInt(n) {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return Math.floor((state / 4294967296) * n)
}
const front = data.students.filter((m) => m.slot === 'striker')
const back = data.students.filter((m) => m.slot === 'special')
const samples = 96
for (let seed = 0; seed < samples; seed++) {
  const { plan } = binah()
  plan.team = Array.from({ length: 6 }, (_, i) => {
    const pool = i < 4 ? front : back
    return {
      id: pool[pickInt(pool.length)].id,
      weapon: pickInt(61),
      level: 65 + pickInt(36),
      ex: 1 + pickInt(5),
      ss: 1 + pickInt(10),
      ns: 1 + pickInt(10),
      ps: 1 + pickInt(10),
      item: pickInt(3),
      stars: pickInt(5) + 1,
      bond: pickInt(100) + 1,
    }
  })
  const raid = raids[pickInt(raids.length)]
  plan.boss = {
    ...raid.boss,
    hp: 500000000,
    events: [
      { time: 0, kind: 'stun', target: 1, duration: 3 },
      { time: 10, kind: 'attack', value: pickInt(30000) },
      { time: 21, kind: 'attack', target: 0, value: 90000 },
      { time: 33, kind: 'stun', duration: 5 },
      { time: 44, kind: 'attack', target: 2, value: 40000 },
    ],
  }
  plan.difficulty = raid.difficulty
  plan.terrain = raid.terrain
  plan.duration = 120
  plan.goal = 10 + pickInt(90)
  plan.steps = Array.from({ length: 20 }, (_, i) => ({
    actor: pickInt(6),
    target: pickInt(3) ? pickInt(4) : null,
    time: i * 5.2,
    cost: pickInt(10),
    form: 0,
  }))
  const replay = {
    rows: plan.steps.map((s, i) => ({
      ...s,
      i,
      id: plan.team[s.actor].id,
      ex: plan.team[s.actor].ex,
      t: s.time,
      valid: true,
    })),
  }
  const test = BACombat.compile(plan, data, { mode: seed % 2 ? 'sample' : 'expected', seed })
  try {
    const a = test(replay),
      b = test(replay, { detail: false })
    for (const key of [
      'hp',
      'damage',
      'totals',
      'kill',
      'students',
      'deadAt',
      'stuns',
      'interruptedCasts',
      'blockedCasts',
      'valid',
      'goalHP',
      'counts',
      'shieldDamage',
      'phase',
    ])
      assert.deepEqual(a[key], b[key], key)
    for (const e of a.events)
      for (const [k, v] of Object.entries(e))
        if (typeof v === 'number') assert.ok(Number.isFinite(v), e.kind + '.' + k)
    for (const s of a.spans) assert.ok(s.end + 1e-7 >= s.start)
  } catch (err) {
    console.error(
      '混编失败',
      seed,
      plan.team.map((x) => x.id),
      err,
    )
    process.exitCode = 1
    break
  }
}
console.log('混编压力测试', samples)

// 把多段中途受控和候选 EX 挤在同一窗口，检查没有漏记或恢复被取消的段。
if (process.argv.includes('--control')) {
  let seed = 13401
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const choose = [10059, 10007, 10099, 10086, 13009, 10100]
  let count = 0
  for (let trial = 0; trial < 600; trial++) {
    const { plan } = binah()
    const id =
      trial < front.length
        ? front[trial].id
        : trial % 7
          ? choose[trial % choose.length]
          : front[Math.floor(random() * front.length)].id
    plan.team = [{ id }, { id: 10059 }, null, null, { id: 20020 }, null]
    plan.duration = 100
    plan.boss.hp = 50000000
    plan.boss.events = Array.from({ length: 8 }, () => ({
      kind: 'stun',
      target: 0,
      time: Math.round(random() * 85 * 30) / 30,
      duration: Math.round((1 + random() * 8) * 30) / 30,
    }))
    plan.steps = Array.from({ length: 7 }, (_, i) => ({
      actor: 0,
      id,
      valid: true,
      t: Math.round((i * 14 + random() * 5) * 30) / 30,
      i,
    }))
    const replay = { rows: plan.steps }
    const opt = { mode: trial % 2 ? 'expected' : 'sample', seed }
    try {
      const r = BACombat.simulate(plan, replay, data, opt),
        z = BACombat.simulate(plan, replay, data, { ...opt, detail: false })
      for (const key of ['damage', 'counts', 'students', 'deadAt', 'stuns', 'interruptedCasts', 'blockedCasts'])
        assert.deepEqual(r[key], z[key], key)
      const ranged = r.stuns[0]
      for (const [i, { start, end }] of ranged.entries())
        assert.ok(end > start && (!i || ranged[i - 1].end < start))
      for (const e of r.events) {
        if (e.actor !== 0) continue
        if (e.kind === 'cast' || e.kind === 'reload')
          assert.ok(
            !ranged.some((p) => p.start <= e.t + 1e-7 && p.end > e.t + 1e-7),
            JSON.stringify([e.kind, e.source, e.t, ranged]),
          )
        if (e.kind === 'damage' && ['aa', 'ns', 'ex'].includes(e.source) && !e.weak)
          assert.ok(
            !ranged.some((p) => p.start <= (e.commit ?? e.t) + 1e-7 && p.end > e.start + 1e-7),
            JSON.stringify([e.kind, e.source, e.t, e.start, e.commit, ranged]),
          )
      }
      count++
    } catch (err) {
      console.error('控制压力测试失败', trial, id, JSON.stringify(plan.steps), err.message)
      process.exitCode = 1
      break
    }
  }
  console.log('多次控制压力测试', count)
}
