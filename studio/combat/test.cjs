'use strict'
const { data, binah } = require('./fixture.cjs')
const assert = require('node:assert/strict')
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' 与 ' + y + ' 不相等')
function scene(actors, steps = [], duration = 35, boss = {}, opt = {}) {
  const { plan } = binah()
  plan.team = Array.from({ length: 6 }, (_, j) =>
    actors[j] ? (typeof actors[j] === 'object' ? actors[j] : { id: actors[j] }) : null,
  )
  plan.boss = { ...plan.boss, hp: 50000000, ...boss }
  plan.difficulty = 'INSANE'
  plan.duration = duration
  plan.steps = steps.map(([actor, time, target, form = 0, extra = {}]) => ({
    actor,
    time,
    target,
    form,
    ...extra,
  }))
  const replay = {
    rows: plan.steps.map((s, i) => ({
      ...s,
      i,
      t: s.time,
      id: plan.team[s.actor].id,
      ex: plan.team[s.actor].ex ?? 5,
      valid: s.valid ?? true,
    })),
  }
  const sim = BACombat.compile(plan, data, opt)
  const r = sim(replay),
    slim = sim(replay, { detail: false })
  for (const key of [
    'damage',
    'kill',
    'hp',
    'totals',
    'goalHP',
    'valid',
    'blockedCasts',
    'interruptedCasts',
    'students',
    'counts',
    'stuns',
    'deadAt',
    'wipe',
  ])
    assert.deepEqual(slim[key], r[key], key)
  assert.deepEqual(slim.events, [])
  assert.equal(
    r.damage,
    r.totals.reduce((a, b) => a + b, 0),
  )
  assert.equal(r.damage + r.hp, plan.boss.hp)
  assert.equal(
    r.events.filter((e) => e.kind === 'damage').reduce((v, e) => v + e.damage, 0),
    r.damage,
  )
  assert.ok(r.events.every((e, i, a) => !i || e.t >= a[i - 1].t))
  return r
}
const strikes = (r, actor, source = 'ex') =>
  r.events.filter((e) => e.kind === 'damage' && e.actor === actor && e.source === source)
const { plan, replay } = binah()
const detailed = BACombat.simulate(plan, replay, data)
const shots = strikes(detailed, 1)
assert.equal(shots.length, 22)
assert.ok(shots.every((e) => e.crit === 1))
for (const [idx, e] of shots.entries()) {
  assert.equal(e.part, (idx % 11) + 1)
  near(e.weight, e.part === 11 ? 0.5 : 0.05)
  near(e.hpScale, 1 + Math.floor((10000 * e.hpBefore) / plan.boss.hp) / 10000)
}
assert.ok(shots[10].atk > shots[9].atk)
assert.ok(shots[18].atk > shots[19].atk)
assert.equal(shots[11].def, 1368)
assert.equal(shots[0].def, 3113)
assert.equal(strikes(detailed, 2)[0].def, 5000)
assert.equal(
  detailed.events.filter((e) => e.kind === 'damage' && e.t <= plan.goal).reduce((v, e) => v + e.damage, 0),
  detailed.goalDamage,
)
const atkBuffs = detailed.spans.filter(
  (s) => s.stat === 'AttackPower_Coefficient' && s.source === 'ex' && s.target === 1,
)
assert.equal(atkBuffs.length, 2)
near(atkBuffs[0].end, atkBuffs[1].start)
near(atkBuffs[1].end - atkBuffs[1].start, 13 * 1.19)
assert.ok(atkBuffs[1].replaces)
assert.ok(detailed.support.attack > 0)
assert.ok(strikes(detailed, 3, 'ss').length > 50)
assert.ok(strikes(detailed, 1, 'ns').some((e) => e.serial === 3 && e.effect === 1))
const sampled = (seed) => BACombat.simulate(plan, replay, data, { mode: 'sample', seed })
assert.deepEqual(sampled(301), sampled(301))
assert.notEqual(sampled(301).damage, sampled(302).damage)
const fast = BACombat.compile(plan, data, { detail: false })
assert.equal(fast(replay).damage, detailed.damage)
const alt = { ...plan, steps: plan.steps.map((x) => ({ ...x, delay: 0 })) }
assert.equal(fast(replay, {}, alt).damage, BACombat.simulate(alt, replay, data).damage)
const group = [10059, 13000]
const danger = [
  { kind: 'stun', target: 0, time: 2, duration: 5 },
  { kind: 'attack', target: 1, time: 7, value: 999999 },
]
const block = scene(
  group,
  [
    [0, 2],
    [1, 10],
  ],
  25,
  { events: danger },
)
assert.deepEqual(block.blockedCasts, [0, 1])
assert.equal(block.valid, false)
assert.equal(block.students[1].deadAt, 7)
assert.deepEqual(block.deadAt, [null, 7, null, null, null, null])
assert.deepEqual(block.stuns, [[{ start: 2, end: 7 }], [], [], [], [], []])
assert.equal(strikes(block, 0).length, 0)
const death = scene(group, [[0, 5]], 25, { events: [{ kind: 'attack', time: 3, value: 999999 }] })
assert.equal(death.wipe, 3)
assert.deepEqual(death.blockedCasts, [0])
const mid = scene(group, [[0, 2]], 25, { events: [{ kind: 'stun', target: 0, time: 4, duration: 5 }] })
assert.deepEqual(mid.interruptedCasts, [0])
assert.equal(strikes(mid, 0).length, 5)
near(mid.events.find((e) => e.kind === 'interrupt').t, 4)
const stun = (time, duration, target = 0) => ({ kind: 'stun', time, duration, target })
const ko = (time, target = 0) => ({ kind: 'attack', time, target, value: 99999999 })
const merged = scene(group, [], 20, {
  events: [stun(0, 1), stun(2, 2), stun(3, 3), stun(6, 6), ko(7), stun(9, 2), stun(12, 30, 1)],
})
assert.deepEqual(merged.stuns, [
  [
    { start: 0, end: 1 },
    { start: 2, end: 7 },
  ],
  [{ start: 12, end: 20 }],
  [],
  [],
  [],
  [],
])
assert.deepEqual(merged.deadAt, [7, null, null, null, null, null])
const openingDeath = scene(group, [[0, 0]], 20, { events: [ko(0)] })
assert.deepEqual(openingDeath.deadAt, [0, null, null, null, null, null])
assert.deepEqual(openingDeath.blockedCasts, [0])
const fatal = scene([10059], [[0, 2]], 15, { events: [ko(4)] })
assert.equal(fatal.wipe, 4)
assert.deepEqual(fatal.interruptedCasts, [0])
assert.equal(strikes(fatal, 0).length, 5)
near(fatal.events.find((e) => e.kind === 'interrupt').t, 4)
const twice = scene([10059], [[0, 2]], 15, { events: [stun(4, 0.2), stun(4.8, 0.6)] })
assert.equal(strikes(twice, 0).length, 5)
assert.deepEqual(twice.interruptedCasts, [0])
// 第一次受控之前发射、之后命中的段保留，同轮后续未发射的段不会因解除而恢复。
const flight = scene(group, [], 10, { events: [stun(6.3, 0.3), stun(6.6, 1.1)] })
const firstRound = strikes(flight, 0, 'aa').filter((e) => e.serial === 1)
assert.equal(firstRound.length, 1)
near(firstRound[0].commit, 6 + 8 / 30)
near(firstRound[0].t, 6 + 13 / 30)
const flightKO = scene(group, [], 10, { events: [ko(6.3)] })
assert.equal(strikes(flightKO, 0, 'aa').length, 1)
near(strikes(flightKO, 0, 'aa')[0].t, 6 + 13 / 30)
const aided = [10059, 13000, null, null, 20020]
const lostBefore = scene(aided, [[4, 2, 0]], 12, { events: [ko(2)] })
assert.deepEqual(lostBefore.blockedCasts, [0])
assert.equal(lostBefore.counts[4].ex, 0)
const lostAfter = scene(aided, [[4, 2, 0]], 12, { events: [ko(2.5)] })
assert.deepEqual(lostAfter.blockedCasts, [])
assert.equal(lostAfter.counts[4].ex, 1)
assert.ok(!lostAfter.spans.some((s) => s.actor === 4 && s.source === 'ex'))
const hold = scene([10059], [], 40, { events: [stun(5, 6)] })
near(strikes(hold, 0, 'aa')[0].t, 11 + 13 / 30)
near(hold.events.find((e) => e.kind === 'cast' && e.source === 'ns').t, 22.2)
near(hold.events.find((e) => e.kind === 'reload').t, 27.4)
const suspendedReload = scene([10059], [], 35, { events: [stun(21, 4)] })
near(suspendedReload.events.find((e) => e.kind === 'reload').t, 26.4)
const heldLong = scene([10059], [], 40, { events: [stun(3, 9), stun(6, 4), stun(11, 8)] })
assert.deepEqual(heldLong.stuns[0], [{ start: 3, end: 19 }])
near(strikes(heldLong, 0, 'aa')[0].t, 19 + 13 / 30)
// 前五轮普攻仍需实际起手，不能沿用受控前日历的五次计数。
const manual = scene(
  [10059],
  [
    [0, 6],
    [0, 12],
  ],
  55,
  { events: [stun(5, 6)] },
)
const virtual = scene([10059], [[0, 7]], 50)
assert.deepEqual(manual.blockedCasts, [0])
assert.equal(manual.counts[0].ex, 1)
near(manual.events.find((e) => e.kind === 'cast' && e.source === 'ex').t, 12)
const firstNS = manual.events.find((e) => e.kind === 'cast' && e.source === 'ns').t
assert.equal(
  new Set(
    strikes(manual, 0, 'aa')
      .filter((e) => e.t < firstNS)
      .map((e) => e.serial),
  ).size,
  5,
)
for (const source of ['aa', 'ns', 'ex']) {
  const a = strikes(manual, 0, source),
    b = strikes(virtual, 0, source)
  assert.equal(a.length, b.length)
  for (const [k, e] of a.entries()) near(e.t, b[k].t + 5)
}
const recovered = scene([10059], [[0, 11]], 35, { events: [stun(5, 6)] })
assert.deepEqual(recovered.blockedCasts, [])
assert.equal(strikes(recovered, 0).length, 11)
const maki = scene([10007], [], 55, { events: [stun(3, 9)] })
const marked = maki.events.find((e) => e.kind === 'cast' && e.source === 'ns')
assert.ok(marked.t >= 25 && marked.t < 27)
const stance = scene(
  [10086],
  [
    [0, 1],
    [0, 8, null, 1],
    [0, 15],
    [0, 19, null, 1],
  ],
  25,
  { events: [stun(3, 4)] },
)
const amped = stance.spans.find((s) => s.stat === 'EnhanceExplosionRate_Base')
near(amped.end, 3)
assert.deepEqual(stance.blockedCasts, [1])
assert.equal(strikes(stance, 0).length, 3)
assert.ok(strikes(stance, 0).every((e) => e.i === 3))
const bad = scene(group, [[0, 2, null, 0, { valid: false }]], 20)
assert.equal(strikes(bad, 0).length, 0)
assert.equal(bad.valid, false)
const protectedBoss = scene([10059], [[0, 2]], 20, {
  events: [
    { kind: 'invulnerable', time: 3, duration: 1 },
    { kind: 'shield', time: 4, value: 80000, duration: 5 },
  ],
})
assert.equal(strikes(protectedBoss, 0).filter((e) => e.blocked).length, 5)
assert.equal(protectedBoss.shieldDamage[0], 80000)
const tiny = scene([10059], [[0, 2]], 20, { hp: 1000 })
assert.equal(tiny.damage, 1000)
assert.equal(tiny.hp, 0)
assert.equal(strikes(tiny, 0).length, 1)
const last = strikes(tiny, 0)[0]
near(tiny.kill, 2 + 34 / 30)
assert.equal(last.overkill, last.rawDamage - 1000)
const noBoss = BACombat.simulate({ ...plan, boss: null }, replay, data)
assert.equal(noBoss.valid, false)
assert.equal(noBoss.kill, null)
assert.deepEqual(noBoss.stuns, [[], [], [], [], [], []])
assert.deepEqual(noBoss.deadAt, [null, null, null, null, null, null])
const buffed = scene(
  [10059, null, null, null, 20020],
  [
    [4, 0, 0, 0, { delay: 0, duration: 4.2 }],
    [0, 0],
  ],
  12,
)
const boundaries = strikes(buffed, 0)
assert.ok(boundaries[9].atk > boundaries[10].atk)
near(boundaries[10].t, 4.2)
const sealed = scene([10059], [[0, 2]], 12, {
  groggy: 1,
  groggyTime: 5,
  events: [{ kind: 'attack', time: 4, value: 50000 }, stun(4, 3)],
})
assert.ok(sealed.events.some((e) => e.kind === 'groggy'))
assert.equal(sealed.events.filter((e) => e.kind === 'incoming').length, 0)
assert.deepEqual(sealed.stuns[0], [])
const hod = scene([10043], [[0, 2]], 10, { mechanic: 'hod' })
assert.equal(hod.events.filter((e) => e.kind === 'cc').length, 6)
const chise = scene([10047], [[0, 2]], 10, { mechanic: 'hod' })
assert.equal(chise.events.filter((e) => e.kind === 'cc').length, 3)
const linked = scene(
  [10039, 10059],
  [
    [0, 1],
    [1, 2],
  ],
  15,
)
const weak = linked.events.filter((e) => e.weak)
assert.ok(weak.length >= 11 && weak.length <= 120)
assert.ok(weak.every((e) => e.crit === 0))
// 回转机甲盾只统计 EX 直接命中，弱点把握的追加伤害不增加破盾段数。
const plates = scene(
  [10039, 10059],
  [
    [0, 7],
    [1, 8],
  ],
  18,
  {
    mechanic: 'kaiten',
    phases: [{ hp: 49999999, move: 0 }],
    events: [{ time: 8, kind: 'wave' }],
  },
)
const tenth = strikes(plates, 1)[9]
assert.ok(plates.events.some((e) => e.weak && e.t < tenth.t))
near(plates.events.find((e) => e.label === '机甲护盾解除').t, tenth.t)
const study = scene(
  [13000, null, null, null, 20003],
  [
    [0, 2],
    [4, 2],
    [0, 12],
  ],
  18,
  {
    mechanic: 'yesod',
    events: [{ kind: 'wave', time: 2, value: 5, duration: 7 }],
  },
)
assert.equal(strikes(study, 0)[0].crit, 1)
assert.ok(strikes(study, 0)[1].crit < 1)
assert.ok(strikes(study, 4)[0].crit < 1)
assert.equal(strikes(study, 0)[0].a.AttackPower_Coefficient, 10000)
assert.equal(strikes(study, 0)[1].a.AttackPower_Coefficient, 0)
const train = scene([10053, 10059], [[0, 1]], 13, {
  mechanic: 'nightmare',
  attack: 500,
  events: [{ kind: 'wave', time: 7, value: 1 }],
})
assert.deepEqual(
  train.events.filter((e) => e.kind === 'incoming' && e.target === 1).map((e) => e.t),
  [5, 10],
)
assert.ok(train.events.some((e) => e.kind === 'heal' && e.target === 1 && e.t === 7))
assert.ok(
  train.events.some(
    (e) => e.kind === 'incoming' && e.ignoreShield && e.damage > 0 && !e.absorbed && e.t === 10,
  ),
)
assert.ok(train.students[1].shield > 0 && train.students[1].hp < train.students[1].maxHP)
const w = scene(
  [10033, 10059],
  [
    [0, 2],
    [1, 7],
  ],
  25,
  { armor: 'Unarmed' },
)
const lock = w.events.find((e) => e.kind === 'accumulate')
const released = strikes(w, 0, 'release')[0]
assert.ok(lock && released && released.damage > 0)
near(lock.t, strikes(w, 0).at(-1).t)
near(released.t - lock.t, 10)
const char = scene([13009], [], 15, { events: [{ kind: 'attack', time: 2, target: 0, value: 70000 }] })
assert.equal(char.counts[0].ns, 1)
assert.ok(char.events.some((e) => e.kind === 'heal' && e.heal > 0))
const shielded = scene([10053, 10059], [[0, 1]], 20, {
  events: [{ kind: 'attack', time: 8, value: 1000, target: 1 }],
})
assert.equal(shielded.students[1].hp, shielded.students[1].maxHP)
assert.equal(shielded.events.find((e) => e.kind === 'incoming').absorbed, 1000)
const counterHeal = scene([10040], [[0, 1]], 15, {
  events: [{ kind: 'attack', time: 6, target: 0, value: 10000 }],
})
assert.ok(counterHeal.events.some((e) => e.kind === 'heal' && e.actor === 0 && e.t === 6 && e.heal > 0))
const cleared = scene([10059], [[0, 1]], 10, {
  events: [{ time: 0, kind: 'vulnerable', duration: 9, value: 2 }],
})
const baseline = scene([10059], [[0, 1]], 10)
assert.ok(Math.abs(strikes(cleared, 0)[0].damage / strikes(baseline, 0)[0].damage - 2) < 0.001)
const multi = scene(
  [13000, 10059],
  [
    [0, 0.1],
    [1, 4],
  ],
  20,
  { mechanic: 'shirokuro', phases: [{ hp: 49975000, warn: 0, move: 1, def: 2500 }] },
)
assert.ok(multi.events.some((e) => e.kind === 'phase' && e.phase === 2))
assert.ok(
  multi.events.filter((e) => e.kind === 'damage' && e.unit === 2).every((e) => !e.d.DefensePower_Coefficient),
)
const temporary = scene(
  [10088],
  [
    [0, 2],
    [0, 8],
    [0, 20],
  ],
  30,
  { events: [{ kind: 'attack', time: 7, target: 0, value: 500 }] },
)
assert.ok(
  strikes(temporary, 0)
    .filter((e) => e.i === 1)
    .every((e) => e.crit < 1),
)
assert.ok(
  strikes(temporary, 0)
    .filter((e) => e.i === 2)
    .every((e) => e.crit === 1),
)
// 同一动作使用同一充能档位。入场爱用品不重复给普通技能增益。
const aris = scene(
  [{ id: 10015, bond: 25, item: 2 }],
  [
    [0, 8],
    [0, 16],
    [0, 61],
  ],
  70,
)
assert.deepEqual(
  strikes(aris, 0).map((e) => e.effect),
  [1, 0, 2],
)
assert.deepEqual(
  aris.spans.filter((s) => s.source === 'ss').map((s) => s.value),
  [3448, 2299, 4597],
)
const young = scene(
  [10025],
  [
    [0, 2],
    [0, 12],
    [0, 34],
  ],
  40,
)
const order = strikes(young, 0)
assert.ok(order[1].atk < order[0].atk && order[2].atk > order[0].atk)
assert.equal(young.spans.filter((s) => s.value === 6573).length, 1)
const hanako = scene(
  [10074, 13000],
  [
    [1, 1],
    [1, 6],
    [1, 11],
    [1, 16],
    [1, 21],
    [1, 26],
    [0, 32],
    [1, 38],
    [1, 43],
    [1, 48],
  ],
  55,
)
assert.deepEqual(
  hanako.spans.filter((s) => s.actor === 0 && s.source === 'ss').map((s) => s.start),
  [11, 21, 48],
)
const hiyori = scene([10102], [[0, 45]], 95)
assert.deepEqual(
  hiyori.spans.filter((s) => s.source === 'ss').map((s) => s.start),
  [45, 90],
)
assert.equal(strikes(hiyori, 0).length, 6)
const moved = scene([10102], [[0, 1]], 15, { events: [{ kind: 'invulnerable', time: 3, duration: 1 }] })
assert.equal(strikes(moved, 0).length, 5)
const kayoko = scene([10064, 10059, 10007], [[0, 3, 2]], 180)
const charms = kayoko.spans.filter((s) => s.source === 'ss' && s.stat === 'EnhanceMysticRate_Base')
assert.equal(charms.length, 1)
assert.equal(charms[0].target, 2)
const mine = scene(
  [10058],
  [
    [0, 1],
    [0, 6],
  ],
  25,
)
assert.equal(mine.counts[0].ns, 1)
assert.ok(mine.spans.some((s) => s.stat === 'CriticalChanceResistPoint_Coefficient'))
assert.ok(strikes(mine, 0, 'ns').length > 0)
const tactical = scene([10140, 10059], [[0, 1]], 25)
assert.ok(tactical.spans.some((s) => s.stat === 'AttackPower_Coefficient' && s.target === 1 && s.start === 11))
const hifumi = scene(
  [10153, 10059, 13000, 10007],
  [
    [3, 1],
    [2, 8],
    [1, 12],
  ],
  20,
)
assert.deepEqual(
  hifumi.spans.filter((s) => s.source === 'ss' && s.actor === 0).map((s) => s.target),
  [3, 1],
)
const mari = scene(
  [10054, { id: 10059, hp: 30000 }],
  [
    [0, 6, 1],
    [0, 17, 1],
  ],
  30,
  {
    events: [{ kind: 'attack', time: 4, target: 1, value: 28000 }],
  },
)
assert.equal(mari.events.filter((e) => e.kind === 'heal' && e.source === 'ss').length, 1)
const suitcase = scene(
  [10148, 10059, 13000],
  [
    [0, 1],
    [1, 7],
    [0, 14],
    [1, 20],
  ],
  40,
)
const stores = suitcase.events.filter((e) => e.kind === 'accumulate')
const releases = suitcase.events.filter((e) => e.kind === 'damage' && e.linked)
assert.deepEqual(
  stores.map((e) => e.partner),
  [1, 1],
)
assert.equal(releases.length, 2)
assert.equal(releases[0].t, 14)
near(releases[1].t, stores[1].t + 15)
for (const [i, stored] of stores.entries()) {
  const dmg = suitcase.events
    .filter((e) => e.kind === 'damage' && e.actor === 1 && e.t > stored.t && e.t < releases[i].t)
    .reduce((s, e) => s + e.damage, 0)
  assert.equal(releases[i].damage, Math.min(stored.limit, Math.floor(1.5 * dmg)))
}
const diving = scene(
  [{ id: 10149, weapon: 0 }, 10059, 10007],
  [
    [0, 2, 1],
    [0, 10, 1, 1],
    [0, 19, 2],
  ],
  75,
)
const cards = diving.spans.filter((s) => s.actor === 0 && s.source === 'ex' && s.target > 0)
assert.deepEqual(
  cards.map((s) => s.nominalEnd - s.start),
  [45, 15, 45],
)
assert.equal(cards[0].reason, '改换增益')
const realBoss = globalThis.BABoss
globalThis.BABoss = {
  create(...args) {
    const b = realBoss.create(...args),
      oldAdvance = b.advance
    b.state.noAllyHealing = true
    b.state.keepAccumulationOnCleanse = args[0].boss.keepAccumulationOnCleanse
    b.advance = (t) => {
      const foe = oldAdvance(t)
      if (t >= 9) foe.cleanseSerial = 1
      return foe
    }
    return b
  },
}
try {
  const curbed = scene(
    [10054, 13000, 10059],
    [
      [0, 5],
      [1, 6],
      [2, 12],
    ],
    20,
    {
      events: [{ kind: 'attack', time: 4, target: 1, value: 1000 }],
    },
  )
  assert.ok(curbed.events.some((e) => e.kind === 'heal' && e.blocked && e.target === 1))
  assert.ok(curbed.spans.some((s) => s.target === -1 && s.reason === '首领清除减益'))
  assert.ok(strikes(curbed, 2).every((e) => e.def === 5000))
  for (const keepAccumulationOnCleanse of [true, false]) {
    const state = scene(
      [10033, 10059],
      [
        [0, 1],
        [1, 6],
      ],
      23,
      { keepAccumulationOnCleanse },
    )
    assert.equal(strikes(state, 0, 'release').length, +keepAccumulationOnCleanse)
  }
} finally {
  globalThis.BABoss = realBoss
}
// 故意在第一枪之前排两次攻击。检查受击触发的普通技能是否按时间插入。
const original = globalThis.BAEnemy
if (original) {
  const setup = binah()
  const probe = setup.plan,
    plays = setup.replay
  probe.difficulty = 'INSANE'
  probe.boss = {
    ...probe.boss,
    mechanic: 'binah',
    id: 'test-legacy',
    attack: 400,
    enemyActions: [
      { kind: 'laser', targets: [1], time: 1 },
      { kind: 'laser', targets: [2], time: 10 },
    ],
  }
  const full = BACombat.simulate(probe, plays, data)
  assert.deepEqual(
    full.events.filter((e) => e.kind === 'incoming').map((e) => [e.t, e.target]),
    [
      [1, 1],
      [10, 2],
    ],
  )
  assert.ok(full.students[1].hp <= full.students[1].maxHP)
  assert.equal(strikes(full, 1)[0].a.StabilityRate_Coefficient, -5000)
  const inert = BACombat.simulate({ ...probe, autoBoss: false }, plays, data)
  assert.ok(!strikes(inert, 1)[0].a.StabilityRate_Coefficient)
  assert.equal(inert.events.filter((e) => e.kind === 'incoming').length, 0)
  const explicit = BACombat.simulate({ ...probe, boss: { ...probe.boss, studentDebuffs: {} } }, plays, data)
  assert.ok(!strikes(explicit, 1)[0].a.StabilityRate_Coefficient)
  probe.difficulty = 'TORMENT'
  probe.boss = {
    ...probe.boss,
    id: 'custom',
    mechanic: 'shirokuro',
    attack: 100,
    enemyActions: [{ kind: 'sticky', targets: [1], time: 21.5 }],
  }
  const sticky = BACombat.simulate(probe, plays, data)
  assert.deepEqual(sticky.stuns[1], [{ start: 21.5, end: 25.5 }])
  assert.deepEqual(BACombat.simulate(probe, plays, data, { detail: false }).stuns, sticky.stuns)
  assert.deepEqual(BACombat.simulate(probe, plays, data, { enemyActions: [] }).stuns, [[], [], [], [], [], []])
  assert.deepEqual(sticky.interruptedCasts, [3])
  assert.deepEqual(BACombat.simulate(probe, plays, data, { detail: false }).students, sticky.students)
  assert.equal(strikes(sticky, 1).length, 14)
}
globalThis.BAEnemy = {
  create(plan, data, options) {
    const times = [0.5, 3, 5]
    assert.equal(options.stats.length, 6)
    assert.equal(options.values.length, 7)
    return {
      nextTime: () => times[0] ?? Infinity,
      change() {},
      step(t) {
        near(t, times.shift())
        options.onAttack({ t, actor: -1, target: 0, label: '计时测试', damage: t === 0.5 ? 70000 : 100 })
      },
    }
  },
}
try {
  const incoming = scene([13009], [], 10)
  const hits = incoming.events.filter((e) => e.kind === 'incoming')
  assert.deepEqual(
    hits.map((e) => e.t),
    [0.5, 3, 5],
  )
  assert.ok(incoming.events.some((e) => e.kind === 'heal' && e.t > 0.5 && e.t < 3))
} finally {
  globalThis.BAEnemy = original
}
console.log('战斗回归通过')
