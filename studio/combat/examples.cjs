'use strict'
const { data, peer, main } = require('./fixture.cjs')
data.rules = require(peer('rules', 'rules.json'))
data.raids = require(peer('raids', 'raids.json'))
data.dress = require(peer('chaincards', 'binah-dress-hina.json'))
globalThis.BAData = data
require(peer('chaincards', 'chain.js'))
require(main('engine'))
require(peer('sharing'))
const lab = require(main('lab'))
const assert = require('node:assert/strict')
for (const { key } of lab.exampleInfo) {
  const p = lab.example(key, data)
  const { replay: r, battle: b } = lab.run(p, data)
  const u = lab.run(p, data, { detail: false, lean: true }).battle
  console.log(key, p.boss.id, r.valid, r.rows.length, b.valid, b.kill, b.damage, b.goalHP, b.totals)
  assert.ok(r.valid)
  if (process.argv.includes('--verbose')) console.log(b.warnings)
  assert.equal(u.damage, b.damage)
  assert.equal(u.kill, b.kill)
}
// 用高血量测试靶确认所有复制牌连段。正常血线会提前停表。
const p = lab.example('dress', data)
p.boss = { ...p.boss, id: 'custom', mechanic: 'custom', hp: 500000000, phases: [], events: [], groggy: 0 }
const { battle } = lab.run(p, data)
const groups = new Map()
for (const e of battle.events) {
  if (e.kind !== 'damage' || e.source !== 'ex' || e.actor !== 0) continue
  groups.set(e.i, (groups.get(e.i) || 0) + 1)
  assert.equal(e.form === 3 ? 1.8473 : 2.0624, e.scale)
  assert.equal(e.weight, 1)
  assert.equal(e.formula.low, 1)
}
assert.deepEqual([...groups.values()], [3, 3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7])
