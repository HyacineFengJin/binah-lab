'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const Boss = require('./boss.js')
function peer(name, file) {
  const dev = path.resolve(__dirname, '../' + name, file)
  return fs.existsSync(dev) ? dev : path.resolve(__dirname, '..', name, file)
}
const raidsFile = process.env.BA_RAIDS || peer('raids', 'raids.json')
const damageFile = process.env.BA_DAMAGE || peer('damage', 'damage.js')
const raids = fs.existsSync(raidsFile) ? require(raidsFile) : []
const Damage = fs.existsSync(damageFile) ? require(damageFile) : null
const preset = (mechanic, difficulty = 'INSANE', legacy = false) => {
  const r = raids.find(
    (p) =>
      p.boss.mechanic === mechanic && p.difficulty === difficulty && p.boss.id.endsWith('-legacy') === legacy,
  )
  if (!r) throw Error('找不到关卡 ' + mechanic + ' ' + difficulty)
  return JSON.parse(JSON.stringify(r))
}
const create = (boss = {}, options = {}, difficulty = 'INSANE') =>
  Boss.create({ boss: { hp: 10000, def: 66, ...boss }, difficulty }, null, options)
const mark = (time, kind, value, duration = 0, target) => ({ time, kind, value, duration, target })

test('事件按时间结算，不改写输入。到期时恢复被覆盖效果', () => {
  const conf = {
    events: [
      mark(6, 'vulnerable', 2, 2),
      mark(1, 'vulnerable', 1.5, 7),
      mark(2, 'defense', 0, 2),
      mark(1, 'defense', 23, 5),
      mark(2, 'invulnerable', 0, 1),
    ],
  }
  const prior = JSON.stringify(conf),
    b = create(conf)
  assert.equal(b.advance(1).def, 23)
  assert.equal(b.advance(2).def, 0)
  assert.equal(b.hit(2.999, 100).blocked, true)
  assert.equal(b.hit(3, 100).damage, 150)
  assert.equal(b.advance(4).def, 23)
  assert.equal(b.advance(6).def, 66)
  assert.equal(b.hit(6, 100).damage, 300)
  assert.equal(b.hit(8, 100).damage, 100)
  assert.equal(JSON.stringify(conf), prior)
  assert.throws(() => b.advance(2), RangeError)
})
test('护盾分层吸收，在原有盾到期时不清除后加的盾', () => {
  const b = create({
    events: [mark(1, 'shield', 1000, 2), mark(2, 'shield', 200), mark(2, 'invulnerable', 0, 0.5)],
  })
  assert.equal(b.hit(2, 1000).blocked, true)
  assert.equal(b.advance(2.3).shield, 1200)
  assert.deepEqual(b.hit(2.5, 400), { damage: 0, absorbed: 400, hp: 10000, blocked: false })
  assert.equal(b.advance(3).shield, 200)
  assert.deepEqual(b.hit(3, 14000), { damage: 10000, absorbed: 200, hp: 0, blocked: false })
  assert.equal(b.hit(4, 1).damage, 0)
})
test('阶段延时、转场无敌和临时防御独立结算，零值保留', () => {
  const incoming = []
  const b = create(
    {
      phases: [
        { hp: 3000, warn: 1, move: 1, def: 0, groggy: 0 },
        { hp: 6000, warn: 2, move: 3, def: 33 },
      ],
      groggy: 100000,
      events: [mark(1, 'defense', 21, 7), mark(4, 'attack', 10), mark(8, 'attack', 20, 0, 2)],
    },
    { onAttack: (e) => incoming.push(e) },
  )
  assert.equal(b.hit(1, 7000).damage, 7000)
  assert.equal(b.advance(2.99).invulnerable, false)
  assert.equal(b.hit(3, 600).blocked, true)
  assert.equal(b.advance(6).phase, 2)
  assert.equal(b.state.def, 21)
  assert.equal(b.advance(7).invulnerable, true)
  assert.equal(b.advance(8).phase, 3)
  assert.equal(b.state.def, 0)
  assert.equal(b.state.groggyMax, 0)
  assert.deepEqual(
    incoming.map((e) => [e.t, e.target, e.damage]),
    [[8, 2, 20]],
  )
})
test('虚弱打断攻击与眩晕，到期同刻恢复。全前排只打四次', () => {
  const events = [
    mark(1, 'stun', 0, 4, 0),
    mark(1, 'stun', 2, 0, 4),
    mark(2, 'attack', 200),
    mark(2, 'stun', 25),
    mark(4, 'attack', 500),
    mark(5, 'attack', 100, 0, 1),
  ]
  const attacks = [],
    logs = []
  const b = create(
    { events, groggy: 100, groggyTime: 3 },
    { onAttack: (e) => attacks.push(e), emit: (e) => logs.push(e) },
  )
  b.hit(1, 100)
  b.hit(3, 999)
  assert.equal(b.state.groggy, 0)
  b.advance(6)
  assert.deepEqual(b.state.stuns, [5, 0, 0, 0, 3, 0])
  assert.deepEqual(
    attacks.map((e) => [e.t, e.target]),
    [
      [4, 0],
      [4, 1],
      [4, 2],
      [4, 3],
      [5, 1],
    ],
  )
  assert.equal(logs.filter((e) => e.kind === 'interrupt').length, 2)
})
test('同刻自定义事件按导入顺序生效，角色在事件之后命中', () => {
  const a = []
  const b = create(
    {
      events: [mark(0, 'attack', 15, 0, 0), mark(0, 'groggy', 10), mark(0, 'attack', 20, 0, 1)],
      groggy: 10,
      groggyTime: 1,
    },
    { onAttack: (e) => a.push(e.damage) },
  )
  b.hit(0, 12)
  assert.deepEqual(a, [15])
  assert.equal(b.state.groggyUntil, 1)
})
test('切赛德核心只能靠四波清场打开，20 秒到期', () => {
  const b = create({
    mechanic: 'chesed',
    groggy: 1000000000,
    groggyTime: 20,
    events: [mark(2, 'wave', 3), mark(4, 'wave', 1), mark(28, 'wave', 4)],
  })
  assert.equal(b.hit(2, 500).damage, 50)
  assert.equal(b.state.groggy, 750000000)
  assert.equal(b.hit(4, 500).damage, 500)
  assert.equal(b.hit(24, 500).damage, 50)
  assert.equal(b.hit(28, 500).damage, 500)
  assert.equal(b.state.immuneVulnerability, true)
  assert.equal(b.hit(49, 500, { kind: 'release' }).damage, 500)
})
test('霍德按难度累计控制，控制 4 圈触发虚弱。易伤刷新但不重复相乘', () => {
  const config = { mechanic: 'hod', groggy: 100000000, groggyTime: 20, critRes: 500 }
  const b = create(config)
  assert.equal(b.hit(0, 1000).damage, 100)
  assert.equal(b.cc(1, 6.111, 149.6).cc, 9.16)
  assert.equal(b.cc(2, 4, 125, 75).cc, 0)
  assert.equal(b.state.groggy, 25000000)
  assert.equal(b.hit(2, 1000).damage, 400)
  b.cc(3, 15)
  b.cc(4, 15)
  b.cc(5, 15)
  assert.equal(b.state.groggyUntil, 25)
  assert.equal(b.hit(34.999, 1000).damage, 400)
  assert.equal(b.hit(35, 1000).damage, 100)
  const e = create(config, {}, 'EXTREME')
  assert.equal(e.cc(1, 5, 200).cc, 5)
  assert.equal(e.cc(2, 5, 200).ccCount, 1)
  const l = create(config, {}, 'LUNATIC')
  assert.equal(l.cc(1, 20).critRes, 100)
  assert.equal(l.advance(31).critRes, 500)
})
test('主教绿灯按持续治疗累计，保持 10 秒后减疗 20 秒，转场保留层数', () => {
  const b = create({
    mechanic: 'hieronymus',
    phases: [{ hp: 5000, warn: 0, move: 0 }],
    events: [
      mark(1, 'relic', 37618),
      mark(2, 'relic', 1),
      mark(5, 'relic', 45000),
      mark(12, 'relic', 38000),
      mark(14, 'relic', 38000),
      mark(44, 'relic', 38000),
      mark(74, 'relic', 38000),
      mark(104, 'relic', 38000),
      mark(134, 'relic', 38000),
    ],
  })
  assert.equal(b.advance(1).relicStacks, 0)
  assert.equal(b.advance(2).relicStacks, 1)
  assert.equal(b.advance(5).relicStacks, 1)
  assert.equal(b.advance(12).relicHP, 19001)
  assert.equal(b.hit(13, 9000).damage, 5580)
  assert.equal(b.state.phase, 2)
  assert.equal(b.state.relicHP, 1)
  assert.equal(b.state.relicPenaltyUntil, 0)
  assert.equal(b.advance(14).relicStacks, 2)
  assert.equal(b.advance(150).relicStacks, 5)
  assert.equal(b.state.multiplier, 1.5)
  assert.equal(b.state.relicHP, 0)
})
test('白黑为两个独立血条，过量伤害、反弹易伤与虚弱槽不带到下一只', () => {
  const b = create({
    mechanic: 'shirokuro',
    groggy: 18000000,
    groggyTime: 10,
    armor: 'Unarmed',
    phases: [{ hp: 4000, groggy: 17000000, critRes: 0, critDmgRes: 0, evade: 0, attack: 0 }],
    events: [mark(1, 'reflect'), mark(20, 'reflect')],
  })
  assert.equal(b.state.unitMaxHP, 6000)
  assert.equal(b.state.healMultiplier, 0.2)
  assert.equal(b.hit(1, 100, { bullet: 'Mystic' }).damage, 150)
  assert.equal(b.state.groggy, 4000150)
  assert.equal(b.hit(2, 11000).damage, 5850)
  assert.equal(b.state.hp, 4000)
  assert.equal(b.state.unitMaxHP, 4000)
  assert.equal(b.state.unit, 2)
  assert.equal(b.state.groggyMax, 17000000)
  assert.equal(b.state.groggy, 0)
  assert.equal(b.state.critRes, 0)
  assert.equal(b.state.multiplier, 1)
  assert.equal(b.hit(20, 100).damage, 150)
  assert.equal(b.hit(60, 100).damage, 100)
})
test('若藻按三个控制门槛触发。气垫船第 15 段后开始易伤，各层独立到期', () => {
  const b = create({
    mechanic: 'hovercraft',
    groggy: 999999999,
    groggyTime: 4,
    attack: 2000,
    phases: [{ hp: 6000, attack: 5000, groggyTime: 32 }],
  })
  b.cc(1, 10)
  assert.equal(b.state.ccMax, 14)
  assert.equal(b.state.multiplier, 0.5)
  assert.equal(b.state.attack, 2500)
  b.cc(2, 20)
  assert.equal(b.state.ccCount, 1)
  b.cc(5, 14)
  b.cc(9, 18)
  assert.equal(b.state.ccMax, 0)
  assert.equal(b.state.multiplier, 1)
  assert.equal(b.hit(11, 7000).damage, 4000)
  assert.equal(b.state.multiplier, 0.25)
  assert.equal(b.state.attack, 5000)
  for (let i = 0; i < 15; i++) assert.equal(b.hit(12, 40).damage, 10)
  assert.equal(b.state.multiplier, 0.275)
  for (let i = 0; i < 15; i++) assert.equal(b.hit(15, 40).damage, 11)
  assert.equal(b.advance(21).hitStacks, 2)
  assert.equal(b.advance(22).hitStacks, 1)
  assert.equal(b.advance(25).hitStacks, 0)
})
test('自动机制关闭时仍执行配置的关卡事件', () => {
  const b = Boss.create({
    autoBoss: false,
    boss: { hp: 5000, mechanic: 'hod', damagedRatio: 19000, events: [mark(1, 'shield', 555)] },
  })
  assert.equal(b.cc(1, 22).ccCount, 0)
  assert.equal(b.state.shield, 555)
  assert.equal(b.state.multiplier, 0.1)
})
for (const old of [true, false]) {
  test(
    (old ? '历史' : '当前') + '版比纳 INS 血线、虚弱、压血跳阶段和 ATG 计时',
    { skip: !raids.length },
    () => {
      const p = preset('binah', 'INSANE', old)
      const logs = []
      const b = Boss.create(p, null, { emit: (e) => logs.push(e) })
      const hp = old ? 7000000 : 7700000,
        p2 = old ? 4000000 : 4620000,
        p3 = old ? 1500000 : 1925000
      const crit = old ? 2100000 : 2310000
      assert.equal(b.state.hp, hp)
      assert.equal(b.state.groggyMax, crit)
      assert.equal(b.state.atgReadyAt, old ? null : 75)
      assert.deepEqual(
        p.boss.phases.map((p) => p.hp),
        [p2, p3],
      )
      b.hit(2, 100000, { bullet: 'Mystic' })
      assert.equal(b.state.groggy, 0)
      b.hit(3, crit - 1, { bullet: 'Pierce' })
      assert.equal(b.state.groggy, crit - 1)
      b.hit(4, 1, { bullet: 'Pierce' })
      assert.equal(b.state.groggyUntil, 14)
      b.hit(5, b.state.hp - p2, { bullet: 'Pierce' })
      assert.equal(b.state.phase, 1)
      b.hit(6, b.state.hp - p3, { bullet: 'Pierce' })
      assert.equal(b.advance(13.999).phase, 1)
      assert.equal(b.advance(14).phase, 3)
      assert.equal(b.state.groggy, 0)
      assert.equal(b.state.atgReadyAt, old ? 44 : 89)
      b.advance(100)
      assert.equal(logs.filter((e) => e.label.includes('ATG')).length, 1)
      assert.deepEqual(
        logs.filter((e) => e.phase).map((e) => e.phase),
        [3],
      )
      const c = Boss.create(p)
      c.hit(20, hp - p2, { bullet: 'Normal' })
      assert.equal(c.state.phase, 2)
      assert.equal(c.state.atgReadyAt, old ? 110 : 95)
    },
  )
}
test('与单段演算结合时只应用一次首领倍率，详细和精简相同', { skip: !Damage }, () => {
  const b = create({ mechanic: 'hod', def: 0 })
  for (const detail of [true, false]) {
    const hit = Damage.hit({ attack: 1000 }, b.state, {
      crit: 'never',
      sureHit: true,
      applyStability: false,
      detail,
    })
    assert.equal(hit.damage, 100)
    assert.equal(hit.bossScaled, true)
    assert.equal(b.hit(0, hit.damage, hit).damage, 100)
  }
})
test('所有关卡连续命中、跳秒、无日志和详细日志的状态一致', { skip: !raids.length }, () => {
  let seed = 7262
  const rng = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  for (const plan of raids) {
    const detail = [],
      fast = []
    const one = Boss.create(plan, null, { detail: true, emit: (e) => detail.push(e) })
    const two = Boss.create(plan, null, { detail: false, emit: (e) => fast.push(e) })
    let t = 0,
      sum = 0
    for (let i = 0; i < 200 && one.state.hp; i++) {
      t += rng() * 3
      const amount = Math.round((rng() * plan.boss.hp) / 12)
      if (i % 7 === 2) {
        one.cc(t, 3, 150)
        two.cc(t, 3, 150)
      }
      const a = one.hit(t, amount)
      const b = two.hit(t, amount)
      assert.deepEqual(a, b, plan.boss.id)
      sum += a.damage
      assert.equal(one.state.hp + sum, plan.boss.hp)
      assert.ok(one.state.hp >= 0 && one.state.unitHP >= 0)
    }
    one.advance(t + 500)
    two.advance(t + 500)
    assert.deepEqual(one.state, two.state, plan.boss.id)
    assert.deepEqual(one.warnings, two.warnings, plan.boss.id)
    assert.equal(fast.length, 0)
    assert.ok(detail.every((e, i) => !i || e.t >= detail[i - 1].t))
  }
})
test('黑影只在领域内累计自然虚弱，转场保留未到期的暴击窗口', () => {
  const attacks = []
  const b = create(
    {
      mechanic: 'kurokage',
      groggy: 2000,
      groggyTime: 20,
      armor: 'ElasticArmor',
      phases: [{ hp: 7500 }, { hp: 1000 }],
      events: [mark(4, 'attack', 33, 0, 1)],
    },
    { onAttack: (e) => attacks.push(e) },
  )
  b.hit(1, 2500, { bullet: 'Sonic' })
  assert.equal(b.state.phase, 2)
  assert.equal(b.state.groggy, 0)
  b.hit(2, 2000, { bullet: 'Mystic' })
  assert.equal(b.state.groggy, 0)
  b.hit(3, 1999, { bullet: 'Sonic' })
  assert.equal(b.state.forceCrit, false)
  b.hit(4, 1, { bullet: 'Sonic' })
  assert.equal(attacks[0].ignoreShield, true)
  assert.equal(b.state.forceCrit, true)
  b.hit(5, 2500, { bullet: 'Sonic' })
  assert.equal(b.state.phase, 3)
  assert.equal(b.state.forceCrit, true)
  assert.equal(b.advance(24).forceCrit, false)
})
test('格里高利绿区两端含边界，自减攻按 30 秒退出，过量减益也退回红区', () => {
  for (const [level, low, rate] of [
    ['EXTREME', 4, 3],
    ['INSANE', 5, 3],
    ['TORMENT', 6, 3.5],
    ['LUNATIC', 6, 3.5],
  ]) {
    const b = create({ mechanic: 'gregorius', attack: 1000 }, {}, level)
    assert.equal(b.state.debuffCount, 1)
    assert.equal(b.state.debuffColor, '红')
    assert.equal(b.debuffs(2, low - 1).multiplier, rate)
    assert.equal(b.state.attack, 700)
    assert.equal(b.debuffs(3, low).multiplier, rate)
    assert.equal(b.debuffs(4, low + 1).multiplier, 2)
    assert.equal(b.advance(30).multiplier, rate)
    assert.equal(b.state.attack, 1000)
    assert.equal(b.debuffs(31, low + 3).debuffColor, '黄')
    assert.equal(b.debuffs(32, low + 4).debuffColor, '红')
    assert.equal(b.hit(33, 123).damage, 123)
  }
})
test('相同战斗分步逐帧推进与跳秒的结果一致', () => {
  const input = {
    hp: 200000,
    groggy: 200,
    groggyTime: 4.2,
    mechanic: 'binah',
    armor: 'HeavyArmor',
    phases: [
      { hp: 160000, warn: 4.5, move: 7.3 },
      { hp: 110000, warn: 0, move: 2 },
    ],
    events: [
      mark(2.3, 'vulnerable', 1.5, 5.2),
      mark(3.8, 'defense', 15, 2.1),
      mark(6.8, 'stun', 10),
      mark(12, 'attack', 515),
      mark(24.03, 'attack', 5, 0, 3),
      mark(33, 'shield', 40, 0.3),
    ],
  }
  function run(tick) {
    const attacks = [],
      b = create(input, { onAttack: (e) => attacks.push(e) })
    let t = 0
    for (const [when, raw] of [
      [1, 300],
      [2.5, 30000],
      [6.2, 6000],
      [20, 50000],
      [121, 11],
    ]) {
      while (tick && t + tick < when) {
        t += tick
        b.advance(t)
      }
      b.hit(when, raw, { bullet: 'Pierce' })
      t = when
    }
    return { state: b.state, attacks }
  }
  const fast = run(0),
    slow = run(1 / 60)
  assert.deepEqual(slow, fast)
})
test('历史比纳 P2 追击只保留有依据的已起手 EX，不能继续积累虚弱或穿透额外无敌', () => {
  const b = create({
    mechanic: 'binah',
    id: 'binah-insane-urban-legacy',
    armor: 'HeavyArmor',
    groggy: 9000,
    groggyTime: 10,
    phases: [
      { hp: 7000, warn: 1, move: 4 },
      { hp: 1500, move: 2 },
    ],
    events: [mark(4, 'invulnerable', 0, 1)],
  })
  const mika = { kind: 'ex', start: 1.9, studentId: 10059, bullet: 'Pierce' }
  b.hit(1, 3000, { bullet: 'Normal' })
  assert.equal(b.hit(2, 200, mika).damage, 200)
  assert.equal(b.hit(2, 200, { ...mika, studentId: 20001 }).damage, 200)
  assert.equal(b.hit(2, 200, { ...mika, studentId: 10122 }).damage, 0)
  assert.equal(b.hit(3, 200, { ...mika, start: 2 }).damage, 0)
  assert.equal(b.hit(4, 200, mika).damage, 0)
  assert.equal(b.state.groggy, 0)
  assert.equal(b.hit(6, 200, mika).damage, 200)
  b.hit(7, 5000, { bullet: 'Normal' })
  assert.equal(b.hit(8, 200, { ...mika, start: 6 }).damage, 0)
  assert.equal(b.hit(9.5, 200, { ...mika, start: 6 }).damage, 0)
  assert.equal(b.hit(10, 200, { ...mika, start: 9 }).damage, 200)
})
test('比纳跳过 P2 使用 P3 独立延时，当前版追击禁用前排 EX', () => {
  const conf = {
    mechanic: 'binah',
    id: 'binah-insane-outdoor',
    phases: [
      { hp: 6000, warn: 12, move: 11.5 },
      { hp: 2000, warn: 0.5, move: 2 },
    ],
  }
  const b = create(conf)
  b.hit(1, 4500)
  b.hit(2, 4000)
  assert.equal(b.advance(2.5).moving, true)
  assert.equal(b.advance(4.5).phase, 3)
  const c = create(conf)
  c.hit(1, 4500)
  assert.equal(c.advance(13).blockStrikerEX, true)
  assert.equal(c.advance(24.5).blockStrikerEX, false)
})
test('换目标时旧 EX 的后续段不能打到新首领', () => {
  const b = create({ mechanic: 'shirokuro', phases: [{ hp: 7000 }] })
  assert.equal(b.hit(4, 9999, { kind: 'ex', start: 3 }).damage, 3000)
  assert.equal(b.hit(4.5, 9999, { kind: 'ex', start: 3 }).blocked, true)
  assert.equal(b.hit(4.5, 2000, { kind: 'ex', start: 4.1 }).damage, 2000)
})
test('敌方动作可插入日历，眩晕和转场信号按时传给动作模块', () => {
  const changes = [],
    incoming = [],
    previous = globalThis.BAEnemy
  try {
    globalThis.BAEnemy = {
      create(plan, data, options) {
        let next = 2
        assert.equal(options.detail, false)
        assert.equal(options.mode, 'expected')
        return {
          nextTime: () => next,
          change(t, kind, s) {
            changes.push([t, kind, s.phase])
            if (kind === 'groggy' || kind === 'depart') next = Infinity
            if (kind === 'recover' || kind === 'arrive') next = t + 2
          },
          step(t, s) {
            options.onAttack({ t, amount: s.attack })
            next = t + 2
          },
          warnings: ['动作测试'],
        }
      },
    }
    const plan = {
      boss: {
        hp: 10000,
        attack: 200,
        groggy: 1000,
        groggyTime: 3,
        phases: [{ hp: 8000, move: 3, attack: 300 }],
        events: [mark(2, 'groggy', 1000)],
      },
    }
    const b = Boss.create(plan, null, { detail: false, onAttack: (e) => incoming.push(e), mode: 'expected' })
    assert.equal(b.nextTime(), 2)
    b.advance(2)
    assert.equal(b.nextTime(), 5)
    b.hit(8, 2000, { groggy: 0 })
    b.advance(14)
    assert.deepEqual(incoming, [
      { t: 7, amount: 200 },
      { t: 13, amount: 300 },
    ])
    assert.deepEqual(changes, [
      [2, 'groggy', 1],
      [5, 'recover', 1],
      [8, 'depart', 1],
      [11, 'arrive', 2],
    ])
    assert.deepEqual(b.warnings, ['动作测试'])
    assert.equal(Boss.create({ ...plan, autoBoss: false }).nextTime(), Infinity)
  } finally {
    if (previous) globalThis.BAEnemy = previous
    else delete globalThis.BAEnemy
  }
})

const scratch = () => Array.from({ length: 7 }, () => Object.create(null))

test('清场事件按每种首领的计量单位转换，佩洛洛 7 分之 1 的累加不会漏触发', () => {
  const ratios = [
    ['perorodzilla', 'EXTREME', 7],
    ['perorodzilla', 'INSANE', 10],
    ['perorodzilla', 'TORMENT', 12],
    ['perorodzilla', 'LUNATIC', 12],
    ['gregorius', 'INSANE', 20],
    ['hod', 'INSANE', 4],
  ]
  for (const [mechanic, difficulty, parts] of ratios) {
    const events = Array.from({ length: parts }, (_, i) => mark(i + 1, 'wave', 1))
    const b = create({ mechanic, events, groggy: 100000000, groggyTime: 20 }, {}, difficulty)
    b.hit(0, 1)
    assert.equal(b.state.groggy, 0, mechanic)
    assert.equal(b.advance(parts - 0.01).groggyUntil, 0, mechanic)
    assert.equal(b.advance(parts).groggyUntil, parts + 20, mechanic)
    assert.equal(b.state.groggy, 0, mechanic)
  }
})

test('霍德控制抵抗按显式参数、关卡、默认值的顺序读取', () => {
  const b = create({
    mechanic: 'hod',
    ccRes: 120,
    events: [mark(1, 'cc', 4), { ...mark(2, 'cc', 4), resist: 110 }],
  })
  assert.equal(b.advance(1).cc, 3.2)
  assert.ok(Math.abs(b.advance(2).cc - 6.8) < 1e-8)
  assert.ok(Math.abs(b.cc(3, 4).cc - 10) < 1e-8)
  assert.equal(b.cc(4, 4, 125, 100).ccCount, 1)
})

test('白黑各难度的反弹虚弱量，只有 INSANE 起附加易伤', () => {
  const levels = ['NORMAL', 'HARD', 'VERY HARD', 'HARDCORE', 'EXTREME', 'INSANE', 'TORMENT']
  const points = [43000, 80000, 110000, 200000, 1500000, 4000000, 4000000]
  for (const [i, d] of levels.entries()) {
    const b = create({ mechanic: 'shirokuro', groggy: 5000000, events: [mark(1, 'reflect')] }, {}, d)
    assert.equal(b.advance(1).groggy, points[i], d)
    assert.equal(b.state.multiplier, i < 5 ? 1 : 1.5, d)
    assert.equal(b.advance(41).multiplier, 1, d)
  }
})

test('格兹减疗和受治疗量加成先加算，再应用 20% 下限。分身只清普通减益', { skip: !Damage }, () => {
  const values = scratch()
  const b = create({ mechanic: 'goz', phases: [{ hp: 5000 }], events: [mark(15, 'wave', 1)] }, { values })
  assert.equal(values[0].HealEffectivenessRate_Coefficient, -9000)
  assert.equal(values[4].HealEffectivenessRate_Coefficient, undefined)
  const heal = () =>
    Damage.heal({ heal: 70099 }, { healReceived: 10000 }, { d: values[0] }) * b.state.healMultiplier
  assert.equal(heal(), 14019)
  values[0].HealEffectivenessRate_Coefficient += 3608
  assert.equal(heal(), 32301)
  assert.equal(b.state.cleanseSerial, 0)
  b.hit(5, 5000)
  assert.equal(b.state.cleanseSerial, 1)
  assert.equal(b.state.keepAccumulationOnCleanse, true)
  assert.equal(b.advance(15).cleanseSerial, 2)
  assert.equal(create({ mechanic: 'goz' }, {}, 'EXTREME').state.healMultiplier, 0.5)
  assert.equal(create({ mechanic: 'goz' }, {}, 'LUNATIC').state.healMultiplier, 0.2)
})

test('回转战队按 20 秒激活部件，破坏后跳过已损毁部件并立即虚弱', { skip: !raids.length }, () => {
  const b = Boss.create(preset('kaiten'))
  assert.equal(b.hit(1, 10000000).damage, 6000000)
  assert.equal(b.state.unit, 2)
  assert.equal(b.state.activePart, 0)
  assert.equal(b.state.attack, 13125)
  b.hit(4, 1500000, { bullet: 'Explosion' })
  assert.equal(b.state.groggy, 1500000)
  assert.equal(b.advance(21).activePart, 1)
  assert.equal(b.state.attack, 8750)
  assert.equal(b.advance(41).def, 1420)
  assert.equal(b.advance(61).def, 420)
  b.hit(62, 2000000, { bullet: 'Explosion' })
  assert.deepEqual(b.state.partDamage, [3500000, 0, 0])
  assert.equal(b.state.groggyUntil, 72)
  assert.equal(b.state.activePart, 1)
  assert.equal(b.advance(82).activePart, 2)
  assert.equal(b.advance(102).activePart, 1)
})

test('回转战队 TORMENT 起控制触发易伤，LUNATIC 三阶段仍为同一机甲', { skip: !raids.length }, () => {
  const tm = Boss.create(preset('kaiten', 'TORMENT'))
  assert.equal(tm.cc(1, 0.5).multiplier, 1.4)
  assert.equal(tm.cc(4, 1).multiplier, 1.4)
  assert.equal(tm.advance(19).multiplier, 1)
  const b = Boss.create(preset('kaiten', 'LUNATIC'))
  assert.equal(b.cc(1, 0.5).multiplier, 1.8)
  b.hit(1, 200000000)
  assert.equal(b.state.unit, 2)
  assert.equal(b.state.multiplier, 1)
  assert.equal(b.state.unitMaxHP, 120000000)
  b.hit(5, 65000000)
  assert.equal(b.state.phase, 3)
  assert.equal(b.state.unit, 2)
  assert.equal(b.state.unitHP, 55000000)
  assert.equal(b.state.unitMaxHP, 120000000)
  assert.equal(b.state.partDamage[0], 40000000)
})

test('格武拉前排减伤和后排增伤均在单段内结算，不重复修正', { skip: !Damage }, () => {
  const values = scratch()
  const b = create(
    { mechanic: 'geburah', def: 0, armor: 'LightArmor', groggy: 3500, groggyTime: 11.3 },
    { values },
  )
  const front = Damage.hit({ attack: 1000, bullet: 'Explosion' }, b.state, { a: values[0] })
  const back = Damage.hit({ attack: 1000, bullet: 'Explosion' }, b.state, { a: values[4] })
  assert.equal(front.damage, 500)
  assert.equal(back.damage, 3600)
  assert.equal(
    b.hit(1, front.damage, { actor: 0, bullet: 'Explosion', bossScaled: front.bossScaled }).damage,
    500,
  )
  assert.equal(
    b.hit(2, back.damage, { actor: 4, bullet: 'Explosion', bossScaled: back.bossScaled }).damage,
    3600,
  )
  assert.equal(b.state.groggyUntil, 13.3)
  assert.equal(b.hit(3, 1000, { actor: 0 }).damage, 250)
  assert.equal(b.hit(3, 1000, { actor: 4 }).damage, 1800)
})

test('Yesod 本体与两轮右手独立扣血，基础之柱的易伤逐轮重置', { skip: !raids.length || !Damage }, () => {
  const p = preset('yesod'),
    values = scratch()
  p.boss.events = [mark(2, 'wave', 1), mark(3, 'wave', 1), mark(4, 'wave', 1), mark(6, 'wave', 2)]
  const b = Boss.create(p, null, { values })
  assert.equal(b.state.unitHP, 7500000)
  assert.equal(b.state.multiplier, 0.01)
  const attack = { attack: 10000, bullet: 'Sonic' }
  const front = Damage.hit(attack, b.state, { a: values[0] })
  const back = Damage.hit(attack, b.state, { a: values[4] })
  assert.equal(front.type, 4)
  assert.equal(back.type, 2)
  b.hit(1, 1000000000)
  assert.equal(b.state.unitHP, 3600000)
  assert.equal(b.state.def, 5000)
  assert.equal(b.advance(2).multiplier, 0.11)
  assert.equal(b.advance(3).multiplier, 0.21)
  assert.equal(b.advance(4).multiplier, 0.21)
  b.hit(5, 100000000)
  assert.equal(b.state.unit, 3)
  assert.equal(b.state.hp, 3600000)
  assert.equal(b.state.multiplier, 0.01)
  assert.equal(b.advance(6).multiplier, 0.21)
})

test('油桶蟹破坏三部位解锁易伤，转场清除减益并换用 EX 减伤', { skip: !raids.length }, () => {
  for (const [d, base, broken, ex] of [
    ['EXTREME', 0.5, 0.75, 1],
    ['INSANE', 0.5, 2, 0.6],
    ['TORMENT', 0.25, 1.75, 0.2],
    ['LUNATIC', 0.25, 1.75, 0.2],
  ]) {
    const p = preset('drumbarka', d)
    p.boss.events = [mark(1, 'wave', 2), mark(2, 'wave', 1)]
    const b = Boss.create(p)
    assert.equal(b.state.attack, p.boss.attack * 2)
    assert.equal(b.advance(1).multiplier, base)
    assert.equal(b.advance(2).multiplier, broken)
    const hp = p.boss.hp - p.boss.phases[0].hp
    b.hit(3, Math.ceil(hp / broken))
    assert.equal(b.state.phase, 2)
    assert.equal(b.state.cleanseSerial, 1)
    assert.equal(b.state.multiplier, 0.5)
    assert.equal(b.hit(4, 1000, { kind: 'ex' }).damage, 500 * ex)
    assert.equal(b.hit(4, 1000, { kind: 'aa' }).damage, 500)
  }
})

test(
  '噩梦核心每五秒用命中率确定伤害，INSANE 穿盾，LUNATIC 再计市街地等级',
  { skip: !raids.length || !Damage },
  () => {
    for (const d of ['INSANE', 'LUNATIC']) {
      const p = preset('nightmare', d)
      p.duration = 10
      p.boss.events = [mark(5, 'attack', 111, 0, 0)]
      const stats = [0, 0, 2000].map((evade, i) => ({
        evade,
        armor: 'LightArmor',
        grade: { urban: i === 1 ? 5 : 0 },
      }))
      const states = stats.map(() => ({ hp: 1000, maxHP: 1000 }))
      const hits = []
      const b = Boss.create(p, null, { states, stats, values: scratch(), onAttack: (e) => hits.push(e) })
      assert.equal(b.state.terrain, 'urban')
      assert.equal(b.state.noAllyHealing, true)
      assert.equal(b.nextTime(), 5)
      b.advance(5)
      assert.equal(hits.length, 3)
      assert.equal(hits[0].damage, 111)
      assert.equal(b.nextTime(), 10)
      b.advance(999)
      assert.equal(hits.length, 6)
      assert.equal(b.nextTime(), Infinity)
      const raw = p.boss.attack * 0.5 * 5
      assert.equal(hits[3].damage, raw)
      assert.equal(hits[4].damage, raw * (d === 'LUNATIC' ? 0.5 : 1))
      assert.equal(hits[5].damage, raw * 0.4)
      assert.ok(hits.every((e) => e.ignoreShield))
    }
  },
)

test('便当无人机恢复存活前排，不复活，30 秒后才能再次触发', () => {
  const states = [{ hp: 43, maxHP: 100 }, { hp: 0, maxHP: 110, deadAt: 1 }, null, null, { hp: 3, maxHP: 60 }]
  const b = create(
    { mechanic: 'nightmare', events: [mark(3, 'wave', 1), mark(32, 'wave', 1), mark(33, 'wave', 1)] },
    { states },
  )
  b.advance(3)
  assert.equal(states[0].hp, 100)
  assert.equal(states[1].hp, 0)
  assert.equal(states[4].hp, 3)
  states[0].hp = 10
  b.advance(32)
  assert.equal(states[0].hp, 10)
  b.advance(33)
  assert.equal(states[0].hp, 100)
})

test('Yesod 五层分析按实际生效窗口标记，刷新不叠加，切换到右手时清除', { skip: !raids.length }, () => {
  for (const [d, factor] of [
    ['INSANE', 1],
    ['TORMENT', 2],
  ]) {
    const p = preset('yesod', d),
      values = scratch()
    values[1].AttackPower_Coefficient = 2000
    p.boss.events = [
      mark(1, 'wave', 4, 4),
      mark(2, 'wave', 5, 5),
      mark(3, 'wave', 5, 6),
      mark(10, 'wave', 5, 10),
    ]
    const b = Boss.create(p, null, { values })
    assert.equal(b.advance(1).forceStrikerCrit, false)
    assert.equal(b.advance(2).forceStrikerCrit, true)
    assert.equal(values[1].AttackPower_Coefficient, 2000 + factor * 10000)
    assert.equal(values[4].AttackPower_Coefficient, undefined)
    b.advance(7)
    assert.equal(values[1].EnhanceExDamageRate_Base, 12500 * factor)
    assert.equal(values[1].CriticalDamageRate_Coefficient, 12500 * factor)
    assert.equal(b.advance(9).forceStrikerCrit, false)
    assert.equal(values[1].AttackPower_Coefficient, 2000)
    b.hit(11, 2e9, { bossScaled: true })
    assert.equal(b.state.phase, 2)
    assert.equal(b.state.forceStrikerCrit, false)
    assert.equal(values[1].AttackPower_Coefficient, 2000)
  }
})

test('噩梦核心只为前排输出累计净化，十格只提示一次，不推测范围内目标', { skip: !raids.length }, () => {
  const p = preset('nightmare'),
    values = scratch(),
    logs = []
  p.team = [{ id: 1 }, { id: 2 }, null, null, { id: 1 }]
  const data = {
    students: [
      { id: 1, role: 'DamageDealer' },
      { id: 2, role: 'Supporter' },
    ],
  }
  const b = Boss.create(p, data, { values, emit: (e) => logs.push(e) })
  b.hit(1, 300000, { actor: 0 })
  b.hit(1, 1000000, { actor: 1 })
  b.hit(1, 1000000, { actor: 4 })
  assert.deepEqual(b.state.purification, [1, null, null, null])
  b.hit(2, 3000000, { actor: 0 })
  b.hit(2, 3000000, { actor: 0 })
  assert.equal(b.state.purification[0], 10)
  assert.equal(logs.filter((e) => e.stacks === 10).length, 1)
  assert.equal(values[1].EnhanceExplosionRate_Base, undefined)
})

test('机甲盾必须由直接 EX 累计足够段数，最后一击仍有减伤，后续段恢复', { skip: !raids.length }, () => {
  for (const [d, hits] of [
    ['INSANE', 10],
    ['TORMENT', 15],
    ['LUNATIC', 15],
  ]) {
    const p = preset('kaiten', d)
    p.boss.events = [mark(3, 'wave', 1)]
    const b = Boss.create(p)
    b.hit(1, p.boss.hp)
    assert.equal(b.advance(3).plateHits, hits)
    assert.equal(b.hit(4, 100, { kind: 'aa' }).damage, 50)
    assert.equal(b.hit(4, 100, { kind: 'ss' }).damage, 50)
    assert.equal(b.hit(4, 100, { kind: 'ex', weak: true }).damage, 50)
    for (let i = 0; i < hits; i++) assert.equal(b.hit(5, 100, { kind: 'ex' }).damage, 50)
    assert.equal(b.state.plateHits, 0)
    assert.equal(b.hit(5, 100, { kind: 'ex' }).damage, 100)
  }
})

const fixtureFile = peer('combat', 'fixture.cjs')
const importsFile = peer('imports', 'imports.js')
test(
  '关卡 JSON 经导入后，五层分析能在六人模拟中准时生效及退出，精简搜索与完整回放一致',
  {
    skip: !raids.length || !fs.existsSync(fixtureFile) || !fs.existsSync(importsFile),
  },
  () => {
    const { binah, data } = require(fixtureFile)
    const imports = require(importsFile)
    const p = preset('yesod', 'TORMENT')
    p.boss.events = [mark(5, 'wave', 5, 10)]
    const { errors, stages } = imports.stage(imports.stageJSON(p), { ...data, raids })
    assert.deepEqual(errors, [])
    const { plan, replay } = binah()
    Object.assign(plan, stages[0], { duration: 40 })
    const original = JSON.stringify(plan)
    const replayPlan = BACombat.compile(plan, data)
    for (const mode of ['expected', 'sample']) {
      const full = replayPlan(replay, { mode, seed: 8871 })
      const fast = replayPlan(replay, { mode, seed: 8871, detail: false })
      for (const key of ['damage', 'hp', 'goalDamage', 'valid', 'students', 'totals', 'phase']) {
        assert.deepEqual(fast[key], full[key], key)
      }
      const shots = full.events.filter((e) => e.kind === 'damage' && e.source === 'aa' && e.actor === 2)
      const early = shots.filter((e) => e.t >= 5 && e.t < 15)
      const late = shots.filter((e) => e.t >= 15)
      assert.ok(early.length && late.length)
      assert.ok(early.every((e) => e.crit === 1))
      assert.ok(late.some((e) => e.crit < 1 && e.atk < early[0].atk))
    }
    assert.equal(JSON.stringify(plan), original)
  },
)

test('预置关卡都提供机制边界与对应的事件名称，未知机制降级有提示', { skip: !raids.length }, () => {
  for (const { boss } of raids) {
    const info = Boss.describe(boss.mechanic)
    assert.equal(info.coverage, 'partial', boss.id)
    assert.ok(info.summary.length > 0)
  }
  assert.equal(Boss.describe('custom').coverage, 'custom')
  assert.equal(Boss.describe('constructor').coverage, 'attributes')
  assert.equal(Boss.describe('binah').wave, null)
  assert.equal(Boss.describe('yesod').wave.timed, true)
  const old = Boss.describe('nightmare')
  old.wave.label = ''
  assert.equal(Boss.describe('nightmare').wave.label, '击破便当无人机')
})
