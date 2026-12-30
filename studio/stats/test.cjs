'use strict'
const assert = require('node:assert/strict')
const {calc, explain} = require('./stats.js')
const stats = require('./stats.json')
const data = {stats}
const inspect = m => explain(m, data)
const panel = m => calc(m, data)
const main = ['hp', 'attack', 'def', 'heal']
const tuple = p => main.map(k => p[k])
const bare = {weapon: 0, bond: 1, gear: [0, 0, 0]}
const Mika = 10059, Akane = 13000, Maki = 10007, Ui = 10035, Ako = 20008, Himari = 20020

// Recorded reads only. Position within each row is described below.
// student, level, stars, weapon level, bond, equipment, timestamp, hp, attack, defense, healing
const videos = {
  hestia: [
    [Ui,     85, 4,  0, 20, '577', 116.704, null, 3588],
    [Mika,   85, 5, 40, 25, '777', 115.406, null, 5418],
    [Akane,  85, 5, 40, 22, '771', 113.833, null, 1959],
    [Maki,   85, 5, 50, 23, '777', 118.007, null, 4883],
    [Ako,    85, 5, 30, 21, '777', 120.556, null, 3202],
    [Himari, 85, 5, 40, 20, '771', 122.192, null, 4453]
  ],
  otogi: [
    [Mika,   85, 5, 50, 28, '777',  1.145, 72640, 5565, 115, 5541],
    [Ui,     85, 4,  0, 16, '777',  2.731, 26449, 3837, 100, 5113],
    [Maki,   85, 5, 50, 18, '777',  4.187, 36247, 4863, 426, 5361],
    [Akane,  85, 5, 50, 19, '777',  6.368, 45953, 2122, 102, 7499],
    [Ako,    85, 4,  0, 19, '777',  8.463, 32437, 2547,  99, 8011],
    [Himari, 85, 5, 40, 14, '777', 10.215, 47328, 4407, 571, 6797]
  ],
  yeming: [
    [Akane,  85, 5, 30, 17, '771', 116,   44502, 1960, 102, 5999],
    [Ui,     85, 3,  0, 17, '774', 117.5, 25045, 3456, 100, 4639],
    [Maki,   85, 5, 50, 16, '777', 118,   36116, 4847, 426, 5361],
    [Ako,    85, 5, 30, 18, '777', 119,   36785, 3189,  99, 9918],
    [Himari, 85, 5, 40, 14, '777', 120,   47328, 4407, 571, 6797]
  ],
  yumi: [
    [Akane,  85, 5, 50, 21, '775',  2.060, 46265, 2148, 102, 7110],
    [Ui,     85, 3,  0, 14, '577',  5.708, 24914, 3175, 100, 4639],
    [Maki,   85, 5, 50, 24, '777',  7.375, 36421, 4884, 426, 5361],
    [Ako,    85, 5, 30, 21, '777', 10.111, 36912, 3202,  99, 9918],
    [Himari, 85, 5, 40, 18, '757', 13.152, 43355, 4437, 571, 6797]
  ],
  snow: [
    [Ui,     82, 4,  0, 20, '374', 81.855, null, 3181],
    [Akane,  85, 5, 40, 20, '771', 78.282, null, 1956],
    [Maki,   85, 5, 50, 22, '877', 84.026, null, 5062],
    [Ako,    85, 5, 30, 21, '877', 85.743, null, 3314],
    [Himari, 85, 5, 40, 17, '877', 87.842, null, 4599]
  ]
}
const model = ([id, level, stars, weapon, bond, tiers]) =>
  ({id, level, stars, weapon, bond, gear: Array.from(tiers, Number)})
const observations = rows => rows.map(row => panel(model(row)))
const supported = rows => observations(rows).filter(p => p.slot === 'special')
  .reduce((sum, p) => sum + Math.floor(p.attack / 10), 0)
assert.equal(supported(videos.hestia), 765)
assert.equal(supported(videos.otogi), 694)
assert.equal(supported(videos.yeming), 758)
assert.equal(supported(videos.snow), 790)

let total = 0
const differences = []
for (const [name, rows] of Object.entries(videos)) {
  let read = 0, ok = 0
  for (const row of rows) {
    const p = panel(model(row))
    assert.deepEqual(p.warnings, [])
    row.slice(7).forEach((value, i) => {
      if (value == null) return
      read++
      if (p[main[i]] === value) ok++
      else differences.push([name, row[0], main[i], p[main[i]] - value])
    })
  }
  total += read
  console.log(name, ok + '/' + read, 'direct matches')
}
assert.equal(total, 75)
assert.deepEqual(differences, [
  ['yeming', Akane, 'hp', -84], ['yeming', Akane, 'attack', -57],
  ['yumi', Akane, 'hp', -210], ['yumi', Akane, 'attack', -83],
  ['snow', Akane, 'attack', 1]
])
// The videos did not show her alternate. Check the two joint hypotheses separately.
for (const [source, rank] of [['yeming', 12], ['yumi', 15]]) {
  const row = videos[source][0], member = model(row), solutions = []
  for (let altBond = 1; altBond <= 50; altBond++) {
    const trial = tuple(panel({...member, altBond}))
    if (trial.every((value, n) => value === row[n + 7])) solutions.push(altBond)
  }
  assert.deepEqual(solutions, [rank])
  assert.deepEqual(tuple(panel({...member, altBonds: {20019: rank}})), row.slice(7))
  assert.deepEqual(tuple(panel({...member, altBond: rank, borrowed: true})), tuple(panel(member)))
  assert.deepEqual(tuple(panel({...member, altBond: rank, altBonds: {20019: 0}})), tuple(panel(member)))
}
// Single precision predicts one different rounding tie. Keep this diagnostic
// separate from the default result and the two inferred alternate bond ranks.
const floatDifferences = []
for (const [name, rows] of Object.entries(videos)) for (const row of rows) {
  const member = model(row)
  if (member.id === Akane && name === 'yeming') member.altBond = 12
  if (member.id === Akane && name === 'yumi') member.altBond = 15
  const p = inspect(member)
  row.slice(7).forEach((value, i) => {
    if (value == null) return
    const b = p.breakdown[main[i]]
    if (b.total !== b.float32Total) floatDifferences.push([name, row[0], main[i], b.total, b.float32Total])
    assert.equal(b.float32Total, value)
  })
}
assert.deepEqual(floatDifferences, [['snow', Akane, 'attack', 1957, 1956]])

const mika = inspect({id: Mika, bond: 28})
assert.deepEqual(mika.breakdown.attack, {
  initial: 2139, star: 3273, talent: 0, weapon: 594, bond: 108, alts: 0, fixed: 0,
  rate: 4000, flat: 3975, total: 5565, override: null, before: 3975, actual: 5565, float32Total: 5565
})
assert.deepEqual([mika.crit, mika.critDmg, mika.accuracy, mika.evade, mika.stability,
  mika.ammo, mika.ammoCost, mika.healReceived], [385,23900,111,1817,1376,25,5,13200])
assert.deepEqual(mika.terrain, {urban: 0.8, outdoor: 1.1, indoor: 1.3})
assert.equal(panel({id: Mika, weapon: 40}).terrain.indoor, 1.2)
assert.equal(panel({id: Mika, weapon: 40, weaponStars: 3}).terrain.indoor, 1.3)
assert.equal(panel({id: Mika, weapon: 52, weaponStars: 2}).weapon, 40)
assert.equal(panel({id: Mika, stars: 4, weapon: 60}).weapon, 0)
assert.equal(panel({id: Mika, weaponStars: 4}).weapon, 60)
assert.equal(panel({id: Mika, weapon: 60}).enhance, 1000)
assert.equal(panel({id: Mika, weapon: 60}).maxCostBonus, 0)
assert.equal(panel({id: Ako, weapon: 60}).enhance, 0)
assert.equal(panel({id: Ako, weapon: 60}).maxCostBonus, 0.5)
assert.equal(panel({id: Mika, bond: 100}).attack, 5669)
assert.equal(panel({id: Mika, bond: 50, borrowed: true}).baseAttack, 4049)
assert.equal(panel({id: Mika, bond: 50, gear: [8,7,7]}).attack, 5871)
assert.equal(panel({id: Mika, level: 87, bond: 50, gear: [8,8,8]}).attack, 5971)
assert.equal(panel({id: Mika, level: 90, bond: 50, weapon: 60, gear: [10,10,10]}).critDmg, 24600)
assert.equal(panel({id: Mika, item: 2}).item, 0)
assert.equal(panel({id: 10086}).pen, 357)
assert.equal(panel({id: 20004, item: 1}).pen, 600)
assert.equal(panel({id: 10047, item: 2}).ccPower, 209)
assert.equal(panel({id: 23005, item: 2}).healRate, 12000)
assert.equal(panel({id: 10004, item: 2, weapon: 60}).enhance, 3000)
assert.equal(panel({id: 13008, item: 1}).attackSpeed, 10500)
assert.equal(panel({id: 13008, item: 1}).baseAttack - panel({id: 13008}).baseAttack, 500)
assert.equal(panel({id: 13008, item: 2, bond: 19}).item, 1)
assert.equal(panel({id: 13008, item: 2, bond: 14}).item, 0)
assert.equal(panel({id: 10000, item: 1}).accuracy - panel({id: 10000}).accuracy, 150)
assert.equal(panel({id: 10000, stars: 1}).stars, 3)
assert.equal(panel({id: 10005, ...bare, level: 1, stars: 3}).hp, 3275)
for (const [level, attack] of [[1,340],[70,2473],[87,2999]]) {
  assert.equal(panel({id: 10010, ...bare, stars: 3, level}).attack, attack)
}
assert.equal(panel({id: 16000, stars: 2, bond: 50}).bond, 10)
assert.equal(panel({id: 16000, stars: 3, bond: 50}).bond, 20)
assert.equal(panel({id: 16000, stars: 4, bond: 50}).bond, 30)
assert.deepEqual(panel({id: 16000, level: 14, gear: [7,7,7]}).gear, [7,0,0])
assert.deepEqual(panel({id: 16000, level: 15, gear: [7,7,7]}).gear, [7,7,0])
assert.deepEqual(panel({id: 16000, level: 35, gear: [7,7,7]}).gear, [7,7,7])
assert.deepEqual(panel({id: 16000, gear: [11,12,12]}).gear, [10,10,10])
assert.equal(panel({id: 16000, gear: [11,12,12]}).warnings.length, 3)
assert.deepEqual(panel({id: 16013, level: 89, potential: [10,10,10]}).potential, [0,0,0])
for (const [points, hp, attack] of [[0,22645,3991], [10,22980,4043], [25,23484,4121]]) {
  const p = panel({id: 16013, ...bare, level: 90, potential: [points,points,0]})
  assert.equal(p.hp, hp)
  assert.equal(p.attack, attack)
}
assert.equal(inspect({id: 10004, weapon: 7}).breakdown.hp.weapon, 1269)
assert.equal(inspect({id: 10006, weapon: 22}).breakdown.hp.weapon, 1065)
assert.equal(inspect({id: 10004, weapon: 60}).breakdown.attack.weapon, 1031)
assert.equal(inspect({id: 10006, weapon: 60}).breakdown.hp.weapon, 2329)
assert.equal(inspect({id: 16000, weapon: 50}).breakdown.hp.weapon, 9092)
assert.equal(inspect({id: 16000, weapon: 60}).breakdown.hp.weapon, 10607)
// Haruka's published worked example differs by 1 before gear and 2 after rounding.
const haruka = inspect({id: 16000, level: 90, bond: 30, altBond: 20, weapon: 50,
  gear: [10,10,10], potential: [25,0,0]})
assert.equal(haruka.breakdown.hp.star + haruka.breakdown.hp.talent - 64253, 1)
assert.equal(haruka.hp - 111781, 2)

const forced = panel({id: Mika, attack: 5600, hp: 65500, def: 0, heal: 0})
assert.deepEqual(tuple(forced), [65500,5600,0,0])
assert.deepEqual([forced.baseAttack, forced.baseHP, forced.baseDef, forced.baseHeal], [4000,50000,0,0])
assert.deepEqual([forced.gearAttack, forced.gearHP], [0.4,0.31])
assert.equal(panel({id: Mika, attack: 5602}).warnings.length, 1)
const custom = panel({id: -8, name: '手填', hp: 12000, attack: 3000, def: 0, heal: 0})
assert.deepEqual(tuple(custom), [12000,3000,0,0])
assert.equal(custom.known, false)
assert.ok(custom.warnings.length)
assert.equal(panel(null).known, false)
assert.equal(calc({id: Mika}, {}).known, false)
assert.equal(calc({id: Mika}, stats).attack, panel({id: Mika}).attack)
assert.equal(calc({id: Mika, level: NaN, stars: null, gear: [null,undefined,Infinity]}, data).attack, panel({id: Mika}).attack)
const altMember = {id: 10005, altBonds: {10045: 20, 10098: 20}}
const aliasMember = {id: 10005, altBonds: {10045: 20, 10099: 20}}
assert.deepEqual(panel(altMember), panel(aliasMember))
assert.deepEqual(panel(altMember), panel({id: 10005, altBonds: {10045: 20, 10098: 20, 10099: 20}}))
assert.deepEqual(tuple(panel({id: 10005, altBonds: {10005: 100, 10059: 100}})), tuple(panel({id: 10005})))
assert.deepEqual(panel({id: 10005, altBond: 20, altBonds: {10098: 20}}), panel(altMember))

// Validate the whole compact data set. These are invariants, not observed panels.
const snapshot = JSON.stringify(data)
const entries = Object.entries(stats)
assert.equal(entries.length, 286)
assert.equal(entries.filter(([,s]) => s.item).length, 72)
assert.equal(entries.filter(([,s]) => s.growth).length, 11)
let checks = 0
function increasing(prev, current, context) {
  for (const k of main) {
    if (!Number.isSafeInteger(current[k]) || current[k] <= 0 || (prev && current[k] < prev[k])) {
      assert.fail(context + ' ' + k + ' ' + prev?.[k] + ' -> ' + current[k])
    }
  }
  return current
}
for (const [key, row] of entries) {
  const id = Number(key), p = panel({id})
  assert.equal(p.known, true)
  assert.deepEqual(p.warnings, [])
  assert.ok(p.ammo > 0 && p.ammoCost > 0 && p.ammo % p.ammoCost === 0)
  assert.ok(p.critDmg >= 20000 && p.stability > 0 && p.accuracy > 0 && p.range > 0)
  assert.ok(Object.values(p.terrain).every(v => v >= 0.8 && v <= 1.3))
  assert.equal(p.baseHP, p.baseHp)
  assert.equal(p.gearHP, p.gearHp)
  let prev
  for (let level = 1; level <= 100; level++) {
    const current = panel({id, ...bare, stars: row.stars, level})
    prev = increasing(prev, current, id + ' level ' + level)
    assert.equal(current.warnings.length > 0, level > 90)
    checks++
  }
  for (const [name, lo, hi] of [['stars',row.stars,5], ['weapon',0,60], ['bond',1,100], ['item',0,row.item ? 2 : 0], ['gear',0,10]]) {
    prev = null
    for (let value = lo; value <= hi; value++) {
      const member = {id, [name]: name === 'gear' ? [value,value,value] : value}
      prev = increasing(prev, panel(member), id + ' ' + name + ' ' + value)
      checks++
    }
  }
  const maxed = {id, level: 90, weapon: 60, gear: [10,10,10], item: row.item ? 2 : 0,
    potential: [25,25,25], bond: 100, altBonds: Object.fromEntries(row.alts.map(alt => [alt,100]))}
  const before = JSON.stringify(maxed)
  const report = inspect(maxed)
  assert.deepEqual(report.warnings, [])
  assert.deepEqual(report, {...panel(maxed), breakdown: report.breakdown})
  increasing(p, report, id + ' max')
  assert.equal(JSON.stringify(maxed), before)
  assert.equal(report.enhance, (row.item?.enhance || 0) + (row.slot === 'striker' ? 1000 : 0))
  assert.equal(report.maxCostBonus, row.slot === 'special' ? 0.5 : 0)
  for (const k of main) {
    const b = report.breakdown[k]
    assert.equal(b.flat, b.star + b.talent + b.weapon + b.bond + b.alts + b.fixed)
    assert.equal(b.actual, Math.floor((b.flat * (10000 + b.rate) + 5000) / 10000))
  }
}
assert.equal(JSON.stringify(data), snapshot)
console.log('BAStats OK —', entries.length, 'students,', checks, 'growth checks, 72 unique items')
