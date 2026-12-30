// Exercise the real scheduler against this table. No writes to the engine or catalog.
'use strict'
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const app = process.argv[2] ? path.resolve(process.argv[2]) :
  fs.existsSync(path.join(__dirname, '../engine.js')) ? path.resolve(__dirname, '..') :
    path.resolve(__dirname, '..')
const load = name => require(path.join(app, name))
load('chaincards/chain.js')
const engine = load('engine.js')
const rules = require('./rules.json')
const data = {rules, students: load('catalog/catalog.json'), skills: load('skills/skills.json')}
const byId = new Map(data.students.map(v => [v.id, v]))
const member = id => id ? engine.defaultMember(id) : null
const make = (ids, steps = [], startCost = 10) => {
  const team = Array.from({length:6}, (_, i) => member(ids[i]))
  return {team, steps, startCost, duration:180, autoEffects:true, opening:2, gap:0.2, refill:0.3,
    deck:team.flatMap((m, i) => m ? [i] : [])}
}
function replay(plan){
  const output = engine.run(plan, data)
  assert.ok(output.valid, JSON.stringify({ids: plan.team.map(m=>m?.id), errors: output.errors}))
  const lean = engine.run(plan, data, {lean:true})
  assert.deepEqual(output.rows.map(v=>[v.t,v.cost,v.form]), lean.rows.map(v=>[v.t,v.cost,v.form]))
  return output
}
const costs = out => out.rows.map(v => v.cost)
const sequence = (...ids) => ids.map(actor => ({actor}))
const frame = n => Math.round(n * 30)
assert.deepEqual(Object.keys(rules).map(Number).sort(), [...byId.keys()].sort())
let trials=0
for(const s of data.students) {
  const actor = s.slot === 'special' ? 4 : 0
  const ids = [s.id===10059 ? 10000 : 10059, 10010, null, null, null, null]
  if (s.id === 10010) ids[1] = 10006
  ids[actor] = s.id
  const plan = make(ids,[{actor}])
  const target = engine.targetFor(plan, actor, data)
  const rule = rules[s.id]
  if (rule.target === 'other') assert.notEqual(target, actor)
  if (['ally','other'].includes(rule.target)) {
    assert.ok(Number.isInteger(target) && target<4 && plan.team[target])
  }
  if (rule.target === 'self') assert.equal(target, actor)
  for(let level=1;level<=5;level++){
    plan.team[actor].ex = level
    const out = replay(plan)
    assert.equal(out.rows[0].actor, actor)
    assert.ok(Number.isFinite(out.rows[0].cost))
    trials++
  }
}
const ua = replay(make([10035,10059], [{actor:0,target:1}, {actor:1,time:3}, {actor:1,time:10}]))
assert.deepEqual(costs(ua), [3,3,3])
assert.equal(frame(ua.changes.find(c=>c.kind==='discount').t),77)
const afterCut = replay(make([10035,10059,null,null,20027],[
  {actor:0,target:1,time:1.1},{actor:1,time:5},{actor:1,time:11}
]))
assert.deepEqual(costs(afterCut), [2,3,3])
const double = replay(make([10000,10001,10002,10003,20027,20053],[{actor:0,time:2}]))
const flat = double.changes.filter(c => c.kind === 'discount')
assert.equal(new Set(flat.map(v=>v.target)).size, 6)
assert.equal(double.rows[0].cost, byId.get(10000).cost.at(-1)-1)
assert.equal(double.teamBonus,0.2029)
assert.equal(double.rate,0.5052)
const first = replay(make([10011,10144,10000,10001,20020,20039],[],0))
assert.equal(first.initial,3.8)
const single = replay(make([10144,10002,10000,10001,20020,20039],[],0))
assert.equal(single.initial,4.26)
const seia=make([10110,10059],[{actor:0,target:1},{actor:1,time:4},{actor:1,time:18}])
seia.team[0].ex=4
assert.deepEqual(costs(replay(seia)),[3,3,6])
seia.team[0].ex=5
assert.deepEqual(costs(replay(seia)),[3,3,3])
const hina=replay(make([10086],sequence(0,0,0,0)))
assert.deepEqual(hina.rows.map(v=>v.form),[0,1,2,3])
assert.deepEqual(costs(hina),[6,0,0,0])
const held=replay(make([10086], [0,8,16,24].map(time=>({actor:0,time}))))
assert.deepEqual(held.rows.map(v=>v.form),[0,1,2,3])
assert.deepEqual(held.rows.map(v=>v.stanceUntil),[10,18,26,0])
const expired=replay(make([10086],[{actor:0,time:0},{actor:0,time:12}]))
assert.deepEqual(expired.rows.map(v=>v.form),[0,0])
const kisaki=replay(make([10145,10059],sequence(0,0,0,0)))
assert.deepEqual(kisaki.rows.map(v=>v.form),[0,1,1,0])
assert.deepEqual(costs(kisaki),[2,0,0,2])
assert.equal(frame(kisaki.changes.find(v=>v.kind==='rate').t),37)
assert.equal(frame(kisaki.changes.find(v=>v.kind==='discount').t),57)
const noa=replay(make([10109],sequence(0,0,0)))
assert.deepEqual(noa.rows.map(v=>v.form),[0,0,1])
assert.deepEqual(costs(noa),[5,5,3])
assert.equal(noa.changes.filter(v=>v.kind==='rate').length,2)
const rio=replay(make([10059,null,null,null,20041],[{actor:4,target:0},{actor:0,source:4}]))
assert.deepEqual(costs(rio),[2,5])
assert.equal(frame(rio.rows[1].t),rules[20041].observedFrames.copyReady)
const doublePassive=make([10017,10011,10000,10001,20020,20025],[],0)
doublePassive.team[4].ss=3
doublePassive.team[5].ss=6
doublePassive.team[1].ns=4
const mixed=replay(doublePassive)
assert.equal(mixed.teamBonus,rules[20025].fee.teamRegenByLevel[5])
assert.equal(mixed.initial,rules[10011].fee.initialByLevel[3])
console.log('Passed',trials,'single-cast EX-level trials plus mixed fee, copy and alternate-form cases in detailed and lean modes.')
