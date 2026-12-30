'use strict'
// Node-only production fixtures. Resolve both the source tree and packaged studio.
const path = require('node:path')
const fs = require('node:fs')
function load(filename, folder, optional = false) {
  for (const dir of [
    '.',
    '../' + folder,
    '../studio-' + folder,
    '..',
    '../v09/studio',
    '../v09/studio/' + folder,
  ]) {
    const file = path.resolve(__dirname, dir, filename)
    if (fs.existsSync(file)) return require(file)
  }
  if (!optional) throw Error('Missing production module ' + filename)
}
for (const key of ['stats', 'skills', 'damage', 'boss', 'action', 'combat']) load(key + '.js', key)
load('enemy.js', 'enemy', true)
load('chain.js', 'chaincards', true)
const engine = load('engine.js', 'engine')
const strategy = require('./strategy.js')
load('sharing.js', 'sharing')
const lab = load('lab.js', 'lab')
const data = {
  dress: load('binah-dress-hina.json', 'chaincards'),
  students: load('catalog.json', 'catalog'),
  rules: load('rules.json', 'rules'),
  stats: load('stats.json', 'stats'),
  skills: load('skills.json', 'skills'),
  raids: load('raids.json', 'raids'),
}
globalThis.BAData = data
function fixture(settings = {}) {
  const ids = settings.ids || [10035, 10059, 13000, 10007, 20008, 20020]
  const raid = data.raids.find((s) => s.boss.id === (settings.stageId || 'binah-insane-outdoor'))
  if (!raid) throw Error('No raid fixture')
  const { ids: _, stageId: __, ...overrides } = settings
  return {
    title: '策略验证',
    version: 1,
    stage: raid.stage,
    terrain: raid.terrain,
    duration: raid.duration,
    difficulty: raid.difficulty,
    boss: structuredClone(raid.boss),
    goal: 70,
    opening: 2,
    gap: 0.2,
    refill: 0.3,
    startCost: 0,
    autoEffects: true,
    autoBoss: true,
    team: ids.map((id) => (id == null ? null : engine.defaultMember(id))),
    deck: [1, 0, 3, 4, 2, 5],
    steps: [],
    ...overrides,
  }
}
// Action times are an input-only comparison, never part of optimization.
function reference() {
  return lab.example('mika', data).steps
}
function replay(plan, mode = 'expected', seed = 42) {
  const r = engine.run(plan, data)
  if (!r.valid) throw Error(JSON.stringify(r.errors))
  return lab.recast(plan, r, data, { mode, seed, detail: true }).battle
}
module.exports = { lab, search: strategy.search, fixture, reference, replay, data, engine, combat: BACombat }
