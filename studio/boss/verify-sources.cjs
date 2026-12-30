'use strict'

// Verify the local English public SchaleDB snapshot. No downloading or game files
// are needed at runtime. A renamed key should fail loudly after a data update.
const Boss = require('./boss.js')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const dir = process.argv[2] || path.resolve(__dirname, '../research')
function read(file) {
  const p = path.resolve(dir, file)
  if (!fs.existsSync(p)) throw new Error('请指定含英文 raids.json 和 enemies.json 的 SchaleDB 数据目录。')
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}
const skills = read('raids.json').RaidSkills
const enemies = read('enemies.json').Enemies
let n = 0
function check(actual, expected, key) {
  assert.deepEqual(actual, expected, key)
  n++
}
const levels = ['Normal', 'Hard', 'VeryHard', 'Hardcore', 'Extreme', 'Insane', 'Torment', 'Lunatic']
const skill = (name) => skills[name].Desc.replace(/<[^>]+>/g, '')
const number = (x) => Number(x.replaceAll(',', ''))
const params = (name) => skills[name].Parameters[0].map(number)
for (const [i, level] of levels.entries()) {
  function stage(mechanic, extra = {}) {
    return Boss.create({
      difficulty: level,
      boss: { mechanic, hp: 1e9, groggy: 1e9, groggyTime: 10, ...extra },
    })
  }
  const light = enemies[7303900 + i]
  check(stage('hieronymus').state.relicMaxHP, light.MaxHP1, '绿灯 HP ' + level)
  const hod = 'HODPassive01_' + level
  check(stage('hod').state.ccMax, Number(skill(hod).match(/equivalent to (\d+)s/)[1]), hod)
  const wakamo = stage('hovercraft')
  const ability = 'HoverCraftWakamo01Passive0' + (i === 7 ? 5 : i >= 5 ? 4 : 1)
  const times = skill(ability)
    .match(/(\d+)s\/(\d+)s\/(\d+)s/)
    .slice(1)
    .map(Number)
  for (const [j, time] of times.entries()) {
    check(wakamo.state.ccMax, time, ability + ' ' + (j + 1))
    wakamo.cc(j * 11, time)
  }
  const minion = 'Perorozilla01' + (i >= 5 ? level : '') + 'Ex09'
  const absorbed = Number(skill(minion).match(/1\/(\d+)/)[1])
  const peroro = stage('perorodzilla', {
    events: [
      { time: 0, kind: 'wave', value: absorbed - 1 },
      { time: 1, kind: 'wave', value: 1 },
    ],
  })
  check(peroro.advance(0).groggyUntil, 0, minion)
  check(peroro.advance(1).groggyUntil, 11, minion)
  const part =
    i === 7
      ? number(skill('KaitenFxMk0LunaticPassiveSkill01').match(/([\d,]+) damage is dealt/)[1])
      : params('KaitenFxMk0InsanePassiveSkill01')[i]
  check(stage('kaiten').state.partThreshold, part, '回转机甲部件 ' + level)
  if (i <= 6) {
    const shiro = stage('shirokuro', { events: [{ time: 0, kind: 'reflect' }] })
    for (const key of ['ShiroEx04', 'KuroEx01'])
      check(shiro.advance(0).groggy, params(key)[i], key + ' ' + level)
  }
  const front = enemies[614130103 + 100 * i],
    back = enemies[614130110 + 100 * i]
  const crab = stage('drumbarka', { phases: [{ hp: 999999999 }] })
  function body(unit) {
    for (const type of ['Weak', 'Effective', 'Normal', 'Resist']) {
      check(
        crab.state.bossRatio,
        ((20000 - (unit.DamagedRatio ?? 10000)) * unit[type + 'DamagedRatio']) / 10000,
        unit.DevName + ' ' + type,
      )
    }
    check(crab.state.exTaken, (20000 - (unit.ExDamagedRatio ?? 10000)) / 10000, unit.DevName + ' EX')
  }
  body(front)
  crab.hit(0, 1000)
  body(back)
  const core = enemies[615310101 + 100 * i]
  for (const [stat, expected] of Object.entries({
    AccuracyPoint: 1000,
    CriticalPoint: 0,
    StabilityPoint: 1000,
    StabilityRate: 8000,
    CriticalDamageRate: 15000,
    EnhanceExplosionRate: i >= 5 ? 40000 : 10000,
  }))
    check(
      core[stat] ?? (stat === 'EnhanceExplosionRate' ? 10000 : undefined),
      expected,
      core.DevName + ' ' + stat,
    )
  if (i >= 5) {
    const pq = 'EN0023' + level + 'CorePassive01'
    const threshold = number(skill(pq).match(/deals ([\d,]+) damage/)[1])
    check(stage('nightmare').state.purificationUnit, threshold, pq)
  }
}
console.log('SchaleDB 首领参数核对通过，共 ' + n + ' 项。')
