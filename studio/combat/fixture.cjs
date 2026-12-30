'use strict'
// 既可从源码目录运行，也可从拼装后的同级模块目录运行。
const fs = require('node:fs')
const path = require('node:path')
const local = fs.existsSync(path.join(__dirname, '../studio-stats/stats.js'))
const peer = (name, file = name + '.js') => path.join(__dirname, '..', (local ? 'studio-' : '') + name, file)
const data = {
  students: require(peer('catalog', 'catalog.json')),
  stats: require(peer('stats', 'stats.json')),
  skills: require(peer('skills', 'skills.json')),
}
for (const m of ['stats', 'skills', 'action', 'boss', 'damage']) require(peer(m))
if (process.env.BA_ENEMY !== '0' && fs.existsSync(peer('enemy'))) require(peer('enemy'))
require('./combat.js')
function binah() {
  const plan = {
    team: [10035, 10059, 13000, 10007, 20008, 20020].map((id) => ({ id })),
    terrain: 'outdoor',
    duration: 70,
    opening: 2,
    goal: 40,
    boss: {
      name: '比纳',
      id: 'custom',
      level: 80,
      hp: 7000000,
      def: 5000,
      evade: 100,
      armor: 'HeavyArmor',
      bullet: 'Pierce',
      critRes: 20,
      critDmgRes: 8000,
    },
    steps: [
      { actor: 0, time: 6, target: 1 },
      { actor: 2, time: 12 },
      { actor: 4, time: 18, target: 1 },
      { actor: 1, time: 20 },
      { actor: 5, time: 22, target: 1 },
      { actor: 3, time: 29 },
      { actor: 1, time: 36 },
    ],
  }
  const replay = {
    rows: plan.steps.map((s, i) => ({
      ...s,
      i,
      t: s.time,
      form: 0,
      id: plan.team[s.actor].id,
      ex: 5,
      valid: true,
    })),
  }
  return { plan, replay }
}
const main = (name) => path.join(__dirname, local ? '../v09/studio' : '..', name + '.js')
module.exports = { binah, data, main, peer }
