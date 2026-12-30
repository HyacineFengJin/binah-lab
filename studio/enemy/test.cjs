'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const enemy = require('./enemy.js')
const prefix = fs.existsSync(path.resolve(__dirname, '../studio-boss/boss.js')) ? 'studio-' : ''
const peer = (name, file = name + '.js') => path.resolve(__dirname, '..', prefix + name, file)
const raids = require(process.env.BA_RAIDS || peer('raids', 'raids.json'))
const boss = require(process.env.BA_BOSS || peer('boss'))
const damage = require(process.env.BA_DAMAGE || peer('damage'))

// Mock observations below are arbitrary test clocks, not published game timings.
function scene(id, actions, setup = {}) {
  const plan = structuredClone(raids.find(x => x.boss.id === id))
  assert.ok(plan, 'missing preset ' + id)
  plan.team = Array.from({ length: 4 }, () => ({}))
  if (actions) plan.boss.enemyActions = actions
  if (setup.events) plan.boss.events = setup.events
  if (setup.arrive) plan.boss.phases[0].move = setup.arrive
  if (setup.auto === false) plan.autoBoss = false
  if (setup.cover) plan.team[0].cover = true
  const stats = Array.from({ length: 4 }, () =>
    ({ armor: 'HeavyArmor', level: 80, def: 600, critRes: 100, critDmgRes: 5000, evade: 0 }))
  const states = stats.map(() => ({ hp: 2000000, maxHP: 2000000, deadAt: null }))
  const values = Array.from({ length: 7 }, () => ({}))
  const attacks = [], log = []
  const saved = JSON.stringify(plan)
  const b = boss.create(plan, {}, {
    stats, states, values, emit: e => log.push(e), onAttack: e => attacks.push(e),
    detail: setup.detail ?? true,
  })
  assert.equal(attacks.length, 0)
  return { b, plan, states, values, stats, attacks, log, snapshot: () => assert.equal(JSON.stringify(plan), saved) }
}

test('passive applies to the historical INSANE preset only', () => {
  const { plan } = scene('binah-insane-outdoor-legacy')
  assert.deepEqual(enemy.passive(plan), { AccuracyPoint_Coefficient: -2000, StabilityRate_Coefficient: -5000 })
  assert.equal(enemy.passive({ ...plan, autoBoss: false }), null)
  assert.equal(enemy.passive(scene('binah-extreme-outdoor-legacy').plan), null)
  assert.equal(enemy.passive(scene('binah-insane-outdoor').plan), null)
  plan.boss.studentDebuffs = {}
  assert.deepEqual(enemy.passive(plan), {})
})
test('unconfirmed Binah timings never deal damage', () => {
  const { b, log, attacks } = scene('binah-lunatic-outdoor')
  b.advance(76)
  assert.equal(log.find(x => x.action === 'launch').t, 14)
  assert.equal(attacks.length, 0)
  assert.equal(b.nextTime(), Infinity)
  const interrupted = scene('binah-lunatic-outdoor', null, { events: [{ time: 2, kind: 'groggy', value: 10000000 }] })
  interrupted.b.advance(20)
  assert(!interrupted.log.some(x => x.action === 'launch'))
})
test('calibrated Binah missiles use geometry supplied by the observer, cover and two salvos', () => {
  const { b, attacks, snapshot } = scene('binah-insane-outdoor', [
    { time: 10, kind: 'salvo' }, { time: 12, kind: 'missile', targets: [1, 3, 2, 0] },
  ], { cover: true })
  b.advance(12)
  assert.deepEqual(attacks.map(x => x.target), [0, 1, 2, 3, 1, 3, 2, 0])
  assert.deepEqual(attacks.map(x => x.scale), [1.5, 1.5, 1.5, 1.5, 7.5, 3, 3, 1.5])
  assert(Math.abs(attacks[0].damage * 2 - attacks[1].damage) < 3)
  snapshot()
  const old = scene('binah-insane-urban-legacy', [{ time: 12, kind: 'missile', targets: [0, 1] }])
  old.b.advance(12)
  assert.deepEqual(old.attacks.map(x => x.scale), [4, 4])
})
test('groggy, phase changes, exact release and residual burn', () => {
  const events = [{ time: 8, kind: 'groggy', value: 2000000000 }]
  const observations = [
    { time: 4, kind: 'laser', targets: [0], stay: 15 },
    { time: 19, start: 7, kind: 'salvo' },
    { time: 18, kind: 'storm', targets: [2] },
  ]
  const tm = scene('binah-torment-urban', observations, { events })
  tm.b.advance(22)
  assert.deepEqual(tm.attacks.filter(x => x.action === 'fire').map(x => x.t), [7, 10, 13, 16, 19])
  assert.equal(tm.attacks.filter(x => x.action === 'salvo').length, 0)
  assert.equal(tm.attacks.filter(x => x.action === 'storm').length, 1)
  const luna = scene('binah-lunatic-urban', observations, { events })
  luna.b.advance(22)
  assert.deepEqual(luna.attacks.filter(x => x.action === 'fire').map(x => x.t), [7])
  const phase = scene('binah-torment-urban', observations)
  phase.b.hit(8, 10000000, { groggy: 0 })
  phase.b.advance(20)
  assert.deepEqual(phase.attacks.filter(x => x.action === 'fire').map(x => x.t), [7])
})
test('the storm defense debuff ends at exactly 30 s', () => {
  const { b, attacks } = scene('binah-insane-outdoor', [
    { time: 1, kind: 'storm' },
    { time: 30.99, kind: 'laser', targets: [0] },
    { time: 31, kind: 'laser', targets: [0] },
  ])
  b.advance(31)
  assert(attacks[4].damage > attacks[5].damage)
})
test('Hieronymus deals actual calculated damage to living strikers every 10 s', () => {
  const { b, stats, states, values, attacks, snapshot } = scene('hieronymus-insane-urban')
  states[3].hp = 0
  states[3].deadAt = 3
  b.advance(9.999)
  assert.equal(attacks.length, 0)
  b.advance(10)
  assert.equal(attacks.length, 3)
  const reference = damage.hit({
    level: 80, bullet: 'Explosion', attack: 10000, crit: 200, critDmg: 20000,
    stability: 300, stabilityRate: 7500, accuracy: 1400,
  }, stats[0], { scale: 0.3, source: 'ex' })
  assert.equal(attacks[0].damage, reference.damage)
  values[6].AttackPower_Coefficient = -2000
  values[1].DefensePower_Base = 1000
  states[2].hp = 1
  b.advance(20)
  assert(attacks[3].damage < attacks[0].damage)
  assert(attacks[4].damage < attacks[3].damage)
  assert.equal(attacks[5].damage, attacks[3].damage)
  snapshot()
})
test('Hieronymus resets the pulse clock on arrival and only marks the execution window', () => {
  const { b, attacks, log } = scene('hieronymus-insane-indoor', null, { arrive: 3 })
  b.hit(17, 32000000, { groggy: 0 })
  b.advance(160)
  const first = attacks.filter(e => e.target === 0)
  assert.deepEqual(first.map(e => e.t), [10, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120])
  assert.equal(log.find(e => e.action === 'execution').t, 130)
  assert.equal(b.nextTime(), Infinity)
})
test('explicit fixed damage and explicit pulse observations avoid double counting', () => {
  const { b, attacks } = scene('hieronymus-insane-urban', null,
    { events: [{ kind: 'attack', time: 10, target: 1, value: 2 }] })
  b.advance(10)
  assert.deepEqual(attacks.filter(x => x.target === 1).map(x => x.damage), [2])
  assert.equal(attacks.length, 4)
  const hand = scene('hieronymus-insane-urban', [{ time: 13, kind: 'pulse' }])
  hand.b.advance(21)
  assert.deepEqual(hand.attacks.map(x => x.t), [13, 13, 13, 13])
})
test('Hod ATG responds to CC, half-health, observed overload and complete beam', () => {
  const { b, log, attacks } = scene('hod-insane-indoor', [
    { time: 78, kind: 'overload' },
    { time: 109, kind: 'glory', ticks: Array.from({ length: 11 }, (_, n) => 110 + n / 10) },
    { time: 112, kind: 'overload' },
  ])
  b.cc(30, 15)
  b.advance(74)
  assert.equal(b.nextTime(), 75)
  b.advance(75)
  assert.equal(log.find(x => x.action === 'hodReady').t, 75)
  assert.equal(attacks.length, 0)
  b.hit(76, 15000000, { groggy: 0 })
  b.advance(112)
  assert.equal(log.find(x => x.action === 'hodHalf').t, 76)
  assert.deepEqual(log.filter(x => x.action === 'hodReady').map(x => x.t), [75, 108])
  const seq = attacks.filter(x => x.target === 0)
  assert.equal(seq.length, 14)
  assert.deepEqual(seq.map(x => x.scale), [3, 3, ...Array(11).fill(0.4), 3])
  assert(seq[13].damage > seq[0].damage)
  assert.equal(scene('hod-torment-urban').b.nextTime(), 40)
})
test('Shiro & Kuro restrict collisions to the current target and apply status expiry', () => {
  const { b, attacks } = scene('shirokuro-torment-urban', [
    { time: 1, kind: 'sticky', targets: [2] },
    { time: 3, kind: 'slow', targets: [0] },
    { time: 10, kind: 'slow', targets: [0, 1] },
    { time: 11, kind: 'ride', targets: [0], scale: 5 },
    { time: 50, kind: 'ride', targets: [1], scale: 5 },
  ])
  assert.equal(b.advance(1).stuns[2], 5)
  b.hit(6, 35000000)
  b.advance(51)
  assert.equal(attacks.filter(x => x.action === 'slow').length, 2)
  assert.deepEqual(attacks.filter(x => x.action === 'collision').map(x => [x.t, x.damage]), [[11, 1000000]])
})
test('invalid observations do not introduce fictitious attacks', () => {
  const plan = scene('binah-insane-outdoor').plan
  for (const record of [
    { time: -1, kind: 'salvo' }, { time: 3, kind: 'missile' },
    { time: 3, kind: 'laser', targets: [1, 1] }, { time: 3, kind: 'pulse' },
    { time: 3, kind: 'laser', targets: [4] }, { time: 3, kind: 'salvo', scale: 5 },
  ]) assert.throws(() => enemy.observations(plan, [record]))
  const { b, attacks } = scene('hieronymus-insane-urban', null, { auto: false })
  b.advance(70)
  assert.equal(attacks.length, 0)
})
test('the release boundary permits new casts but rejects a start during groggy', () => {
  const { b, attacks } = scene('binah-insane-outdoor-legacy', [
    { kind: 'laser', time: 13, start: 5, targets: [0] },
    { kind: 'laser', time: 13, start: 12, targets: [1] },
  ], { events: [{ kind: 'groggy', time: 2, value: 2100000 }] })
  b.advance(13)
  assert.deepEqual(attacks.map(x => x.target), [1])
})
test('every preset terminates with a finite, strictly advancing action calendar', () => {
  for (const row of raids) {
    const { b, snapshot } = scene(row.boss.id)
    let last = -1
    for (let n = 0; n < 200 && b.nextTime() <= row.duration; n++) {
      const t = b.nextTime()
      assert(t > last, row.boss.id)
      b.advance(t)
      last = t
    }
    assert(b.nextTime() > row.duration)
    snapshot()
  }
})
const fixture = peer('combat', 'fixture.cjs')
test('combat integration preserves fast replay and deterministic sample results', { skip: !fs.existsSync(fixture) }, () => {
  const { binah, data } = require(fixture)
  for (const row of raids.filter(x => ['binah','hieronymus','shirokuro','hod'].includes(x.boss.mechanic))) {
    const { plan, replay } = binah()
    Object.assign(plan, structuredClone(row), { version: 1, duration: 60 })
    if (row.boss.mechanic === 'binah') plan.boss.enemyActions = [{ kind: 'laser', time: 9, targets: [1, 3] }]
    for (const mode of ['expected', 'sample']) {
      const config = { mode, seed: 1729 }
      const detailed = BACombat.simulate(plan, replay, data, config)
      const fast = BACombat.simulate(plan, replay, data, { ...config, detail: false })
      for (const field of ['damage','hp','kill','students','wipe','valid','blockedCasts','interruptedCasts'])
        assert.deepEqual(detailed[field], fast[field], row.boss.id + ' ' + mode + ' ' + field)
      assert(detailed.events.every((e,i,a) => !i || e.t >= a[i-1].t - 1e-7), row.boss.id + ' event order')
      if (row.boss.mechanic === 'hieronymus' && (detailed.kill == null || detailed.kill > 10) && row.difficulty === 'INSANE')
        assert(detailed.events.some(e => e.kind === 'incoming' && e.t === 10))
    }
  }
})

test('observed sticky bomb blocks an EX through BACombat', { skip: !fs.existsSync(fixture) }, () => {
  const { binah, data } = require(fixture)
  const { plan, replay } = binah()
  Object.assign(plan, scene('shirokuro-torment-urban').plan, { version: 1, duration: 48, team: plan.team })
  plan.boss.enemyActions = [{ time: 5, kind: 'sticky', targets: [0] }]
  const a = BACombat.simulate(plan, replay, data)
  assert(a.events.some(e => e.action === 'sticky' && e.target === 0 && e.damage > 0))
  assert(a.events.some(e => e.kind === 'stun' && e.target === 0 && e.until === 9))
  assert(a.blockedCasts.includes(0))
  const b = BACombat.simulate({ ...plan, autoBoss: false }, replay, data)
  assert(!b.blockedCasts.includes(0))
})
test('calibration JSON stores only validated inputs, never derived state', () => {
  const plan = scene('binah-torment-urban').plan
  const raw = [{ kind: 'laser', time: 4, targets: [1, 2], stay: 12, parent: {}, unrelated: true }]
  const cleaned = enemy.cleanActions(plan, raw)
  assert.deepEqual(cleaned, [{ kind: 'laser', time: 4, targets: [1, 2], stay: 12 }])
  assert.notEqual(cleaned[0].targets, raw[0].targets)
  assert.equal(enemy.observations(plan, cleaned).length, 5)
})
test('the same-timestamp order keeps new fire after arrival and cancels interrupted beam ticks', () => {
  const { b, attacks } = scene('binah-torment-urban', [{ time: 10, start: 10, kind: 'laser', stay: 6, targets: [0] }], { arrive: 2 })
  b.hit(8, 10000000, { groggy: 0 })
  b.advance(17)
  assert.deepEqual(attacks.map(e => e.t), [10, 13, 16])
  const h = scene('hod-insane-indoor', [{ time: 51, kind: 'glory', ticks: Array.from({ length: 11 }, (_, j) => 52 + j) }],
    { events: [{ time: 54, kind: 'groggy', value: 2000000000 }] })
  h.b.advance(75)
  assert.deepEqual(h.attacks.filter(e => e.target === 0).map(e => e.t), [51, 52, 53])
  assert(!h.log.some(e => e.stacks))
})
