'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const api = require('./imports.js')
const example = name => fs.readFileSync(path.join(__dirname, 'examples', name), 'utf8')

// Small synthetic catalog for running independently of the workspace layout.
const students = [
  { id: 10059, cn: '未花', en: 'Mika', jp: 'ミカ', aliases: ['米卡', '公主', '圣园未花', 'Misono Mika'] },
  { id: 10122, cn: '未花（泳装）', en: 'Mika (Swimsuit)', aliases: ['水未花', 'S.Mika'] },
  { id: 10098, cn: '星野（武装·盾）', en: 'Hoshino (Armed)', aliases: ['临战星野', '盾叔'], exclusive: 'a' },
  { id: 10099, cn: '星野（武装·炮）', en: 'Hoshino (Armed)', aliases: ['临战星野', '炮叔'], exclusive: 'a' },
  { id: 20016, cn: '伊吕波', aliases: ['168'] },
  { id: 10007, cn: '真纪' }, { id: 13000, cn: '茜' }, { id: 10035, cn: '忧' },
  { id: 20008, cn: '亚子' }, { id: 20020, cn: '日鞠' }
].map(s => ({ ...s, slot: s.id > 20000 ? 'special' : 'striker' }))
const stats = { 10059: { alts: [10122] }, 10122: { alts: [10059] } }
const raids = ['urban', 'outdoor'].map(terrain => ({
  stage: '模拟', terrain, duration: 180, difficulty: 'INSANE',
  boss: { id: 'sample-' + terrain, name: '训练靶', hp: 100, def: 50, level: 10,
    armor: 'HeavyArmor', bullet: 'Pierce', phases: [{ hp: 40, warn: 0.5, move: 2 }] }
}))
function freeze(v) {
  if (v && typeof v === 'object') Object.values(v).forEach(freeze)
  return Object.freeze(v)
}
const data = freeze({ students, stats, raids })
const roster = source => api.roster(typeof source === 'string' ? source : JSON.stringify(source), data)
const stage = source => api.stage(typeof source === 'string' ? source : JSON.stringify(source), data)
function clean(r) {
  assert.deepEqual(r.errors, [])
  return r.members || r.stages
}
function invalid(r) {
  assert.ok(r.errors.length > 0, 'expected errors in ' + JSON.stringify(r))
  for (const e of r.errors) {
    assert.ok(Number.isInteger(e.line) && e.line > 0)
    assert.equal(typeof e.message, 'string')
  }
}
const mika = {
  id: 10059, level: 85, stars: 5, weaponStars: 3, weapon: 50, bond: 50, gear: [7, 7, 7],
  ex: 5, ns: 10, ps: 10, ss: 10, attack: 5669, item: 0
}
const line = '未花 85 专三50 羁绊50 T777 5MMM 5669'
test('简写、昵称、外文全名、宽字符、技能和专武', () => {
  assert.deepEqual(roster(line), { members: [mika], errors: [], warnings: [] })
  for (const name of ['米卡', '公主', 'ミカ', 'Misono Mika', '#10059', '１００５９']) {
    const row = name + '　Ｌｖ．８５　UE3-50 B50 T7/T7/T7 MMMM ATK5669'
    assert.deepEqual(clean(roster(row)), [mika])
  }
  const [alt] = clean(roster('Mika (Swimsuit) 85 4★ T10/10/9 3/7/M/1 借用'))
  assert.equal(alt.id, 10122)
  assert.equal(alt.weapon, 0)
  assert.equal(alt.borrowed, true)
  assert.deepEqual(alt.gear, [10, 10, 9])
  assert.deepEqual([alt.ex, alt.ns, alt.ps, alt.ss], [3, 7, 10, 1])
  assert.equal(clean(roster('未花 85 专四'))[0].weapon, 60)
  assert.equal(clean(roster('168 85 UE50'))[0].id, 20016)
  assert.equal(clean(roster('名字,等级\n168,85'))[0].id, 20016)
  invalid(roster('#168 85'))
  assert.equal(clean(roster('未花 85 专三 48'))[0].weapon, 48)
  const [jp] = clean(roster('ミカ 85 専三50 絆30 愛用2 T101010 5MMM'))
  assert.equal(jp.bond, 30)
  assert.equal(jp.item, 2)
  assert.equal(jp.weaponStars, 3)
  assert.deepEqual(jp.gear, [10, 10, 10])
})

test('角色名歧义、重复和冲突都不能静默选择', () => {
  for (const name of ['临战星野', 'Hoshino (Armed)']) {
    const r = roster(name)
    invalid(r)
    assert.match(r.errors[0].message, /10098.*10099/)
    assert.deepEqual(r.members, [])
  }
  assert.equal(clean(roster({ id: 10099, name: '临战星野' }))[0].id, 10099)
  assert.equal(clean(roster('盾叔\n炮叔')).length, 2)
  assert.ok(roster('盾叔\n炮叔').warnings.some(w => /只能选一个/.test(w.message)))
  for (const text of ['一个没有收录的人', 'Mik', '10001', '未花\n公主', '米卡 85 85',
    '名字,学生ID\n未花,10007', 'ID,学生,显示名\n10059,未花,真纪',
    '{"id":10059,"slot":"special"}', '{"id":10059,"name":"水未花"}'])
    invalid(roster(text))
})
test('聚合列、分列、引号、空白行、制表符和 BOM', () => {
  const csv = '\uFEFF名字,等级,星级,专武星级,专武等级,羁绊,装备,技能,攻击\r\n' +
    '未花,85,5,3,50,50,"7,7,7","5,10,10,10",5669\r\n'
  assert.deepEqual(clean(roster(csv)), [mika])
  const tsv = 'Name\tLevel\tStars\tUE Stars\tUE Level\tBond\tGear1\tGear2\tGear3\tEX\tBasic\tPassive\tSub\tAttack Power\n' +
    '\nMika\t85\t5\t3\t50\t50\t7\t7\t7\tM\tM\t10\tM\t5669'
  assert.deepEqual(clean(roster(tsv)), [mika])
  const r = roster('名字,等级,备注\n未花,85,"可以换行\n也可写 ""双引号"""\n真纪,120,\n茜,83,')
  assert.equal(r.members.length, 2)
  assert.equal(r.errors[0].line, 4)
  assert.ok(r.warnings.some(w => /备注/.test(w.message)))
  for (const text of ['名字,等级\n未花,85,3', '名字,等级,LV\n未花,85,85', '名字,等级\n未花,"85',
    '名字,等级\n未花,"85"extra', '等级,星级\n85,5', '名字,装备,装备2\n未花,777,7']) invalid(roster(text))
})
test('额外字段及自定义学生的 JSON、CSV 往返，单元格公式转义', () => {
  const advanced = { ...mika, item: 2, potential: [1, 25, 3], altBonds: { 10122: 45 }, borrowed: false, cover: true,
    cost: 4.5, regen: 600, def: 0, hp: 40000, heal: 0, altBond: 31 }
  const custom = { ...mika, id: -1, name: '=1+1,"甲"', slot: 'special', cost: 3, regen: 700 }
  for (const name of ['=1+1,"甲"', '+1', '-甲', '@SUM(A1)', '＝公式', "'+保留原始引号"]) {
    const src = [advanced, { ...custom, name }]
    const csv = api.rosterCSV(src, data)
    assert.equal(csv[0], '\uFEFF')
    assert.ok(csv.includes("'" + name.replace(/"/g, '""')))
    assert.deepEqual(clean(roster(csv)), src)
    assert.deepEqual(clean(roster(api.rosterJSON(src))), src)
  }
  assert.deepEqual(clean(roster({ team: [null, mika, null] })), [mika])
  assert.deepEqual(clean(roster({ students: [mika] })), [mika])
  assert.deepEqual(clean(roster({ '10059': mika })), [mika])
  assert.deepEqual(clean(roster({ id: 10059 }))[0].gear, [7, 7, 7])
})
test('非法练度、技能、专武星级和类型', () => {
  for (const changes of [
    { level: 101 }, { id: 0 }, { bond: 101 }, { stars: 4 }, { weaponStars: 2 }, { weapon: 0 },
    { gear: [7, 9] }, { gear: [10, 10, 13] }, { item: 3 }, { ex: 6 }, { ss: 0 }, { ns: false },
    { ps: 2.5 }, { attack: 0 }, { hp: -1 }, { heal: 2e9 + 1 }, { cost: 11 }, { regen: 700.5 },
    { borrowed: '-1' }, { borrowed: [] }, { altBonds: { abc: 18 } }, { potential: [10, 26, 0] }
  ]) invalid(roster({ ...mika, ...changes }))
  for (const text of ['未花 101', '未花 85 专二50', '未花 85 专二 4星', '未花 85 T1111', '未花 6MMM', '未花 EX6',
    '未花 85 未知词', '名字,等级\n米卡,=85']) invalid(roster(text))
})

test('Justin163 只读已拥有的 current，不取 target，保留专武等级和星级', () => {
  const doc = JSON.parse(example('planner.json'))
  const result = roster(doc), [m] = clean(result)
  assert.equal(result.members.length, 1)
  assert.equal(m.level, 85)
  assert.equal(m.weaponStars, 2)
  assert.equal(m.weapon, 40)
  assert.deepEqual(m.gear, [7, 8, 7])
  assert.deepEqual([m.ex, m.ns, m.ps, m.ss], [5, 10, 9, 7])
  assert.ok(result.warnings.some(w => /未拥有/.test(w.message)))
  const legacy = { id: '10059', ...doc.characters[0].current, level_target: 90 }
  assert.deepEqual(clean(roster({ exportVersion: 1, characters: [legacy] })), [m])
  assert.deepEqual(clean(roster({ characters: [legacy] })), [m])
  invalid(roster({ exportVersion: 5, characters: [legacy] }))
  invalid(roster({ exportVersion: 2, characters: [{ id: 10059, target: legacy }] }))
  invalid(roster({ exportVersion: 1, characters: [{ ...legacy, name: '真纪' }] }))
})
test('Schale DB 数字 ID 集合 JSON 和 Base64，换装羁绊只连接同一份角色库', () => {
  const text = example('collection.json')
  const result = roster(text)
  const [m, alt] = clean(result)
  assert.deepEqual(m.altBonds, { 10122: 20 })
  assert.deepEqual(alt.altBonds, { 10059: 35 })
  assert.deepEqual(m.potential, [0, 10, 0])
  assert.equal(m.weaponStars, 3)
  assert.equal(alt.weaponStars, 0)
  assert.deepEqual(clean(roster(Buffer.from(text).toString('base64'))), [m, alt])
  assert.deepEqual(clean(roster(api.rosterJSON([m, alt]))), [m, alt])
  assert.equal(clean(roster('未花\n水未花'))[0].altBonds, undefined)
  invalid(roster({ 10059: { l: 90, s: 5 } }))
  invalid(roster({ 10059: { current: { level: 85 } } }))
  const locked = JSON.parse(text)[10059]
  Object.assign(locked, { s: 1, s3: 0, s4: 0, ws: 0, wl: 0, b: 10 })
  const [low] = clean(roster({ 13000: locked }))
  assert.equal(low.ss, 1)
  assert.equal(low.ps, 1)
})
test('六人短句与生成的模板一致', () => {
  const txt = roster(example('team.txt'))
  assert.deepEqual(txt.warnings, [])
  assert.equal(clean(txt).length, 6)
  for (const file of ['team.csv', 'team.json']) assert.deepEqual(clean(roster(example(file))), txt.members)
})
test('关卡可直接填写、按 ID 引用或导入列表，不修改目录对象', () => {
  const [fixture] = clean(stage(example('encounter.json')))
  assert.equal(fixture.boss.events.length, 6)
  assert.deepEqual(clean(stage(api.stageJSON(fixture))), [fixture])
  assert.deepEqual(clean(stage(api.stageJSON(raids))), raids)
  assert.deepEqual(clean(stage({ stages: raids })), raids)
  assert.deepEqual(clean(stage(['sample-urban', 'sample-outdoor'])), raids)
  assert.deepEqual(clean(stage({ stage: '模拟', terrain: '室外', difficulty: 'INSANE' })), [raids[1]])
  assert.deepEqual(clean(stage({ boss: { id: 'sample-urban' } })), [raids[0]])
  const [copy] = clean(stage({ boss: { id: 'sample-urban', def: 0 } }))
  assert.equal(copy.boss.def, 0)
  copy.boss.phases[0].move = 99
  assert.equal(raids[0].boss.phases[0].move, 2)
  invalid(stage({ stage: '模拟' }))
  invalid(stage({ boss: { id: 'sample-urban' }, terrain: '室内' }))
  invalid(stage({ boss: { id: 'missing' } }))
  assert.equal(clean(stage({ name: '靶', hp: 1, armor: '重甲' }))[0].boss.armor, 'HeavyArmor')
  const exported = api.stageJSON({ ...fixture, team: [mika], steps: [], notes: '私有' })
  assert.ok(!/team|steps|私有/.test(exported))
})

test('定时事件、转场、额外标记、稳定排序和时长校验', () => {
  const events = [
    { kind: 'cc', time: 40, value: 3.5, resist: 77.5 },
    { kind: 'wave', time: 20 }, { kind: 'relic', time: 20, value: 15000 },
    { kind: 'reflect', time: 20 }, { kind: 'groggy', time: 16, value: 12000 },
    { kind: '眩晕', time: 14, target: 5, value: 2 },
    { kind: '防御', time: 7, value: 0, duration: 10 }
  ]
  const phases = [{ hp: 30, warn: 0, move: 2, critDmgRes: 30000, damagedRatio: 15000 }, { hp: 90 }]
  const [s] = clean(stage({ boss: { hp: 100, events, phases, cover: false, ccRes: 120, size: '超大' } }))
  assert.equal(s.boss.size, 'XLarge')
  assert.equal(s.boss.ccRes, 120)
  assert.equal(s.boss.cover, false)
  assert.equal(s.boss.events[6].resist, 77.5)
  assert.deepEqual(s.boss.phases.map(p => p.hp), [90, 30])
  assert.equal(s.boss.phases[1].critDmgRes, 30000)
  assert.deepEqual(s.boss.events.map(e => e.kind), ['defense', 'stun', 'groggy', 'wave', 'relic', 'reflect', 'cc'])
  assert.equal(s.boss.events[6].power, 100)
  assert.equal(s.boss.events[3].value, 1)
  assert.deepEqual(clean(stage(api.stageJSON(s))), [s])
  for (const event of [
    { kind: 'attack', value: 1, target: 4 }, { kind: 'stun', duration: 2, target: 6 },
    { kind: 'attack', time: 200, value: 20 }, { kind: 'stun', duration: 0 },
    { kind: 'invulnerable' }, { kind: 'shield', value: 1, target: 0 },
    { kind: 'shield', value: -20 }, { kind: 'vulnerable', duration: 3 },
    { kind: 'defense', value: 300 }, { kind: 'wave', value: 1.5 }, { kind: 'other' }
  ]) invalid(stage({ boss: { hp: 100, events: [{ time: 12, ...event }] } }))
  for (const b of [
    { hp: 0 }, { id: '__proto__' }, { critDmgRes: 30001 }, { bullet: 'bad' }, { armor: 'bad' },
    { cover: 2 }, { size: 'huge' }, { ccRes: -5 },
    { phases: [{ hp: 100 }] }, { phases: [{ hp: 90 }, { hp: 90 }] }, { phases: Array(11).fill({ hp: 80 }) },
    { events: Array(81).fill({ kind: 'attack', time: 20, value: 1 }) }
  ]) invalid(stage({ boss: { hp: 100, ...b } }))
  for (const s of [{ duration: 29 }, { duration: 1801 }, { terrain: 'space' }, { events: [] }])
    invalid(stage({ ...s, boss: { hp: 100 } }))
})
test('输入上限、JSON 重复字段、输入行定位、危险键和损坏文件', () => {
  const r = roster('[\n  {"id":10059},\n  {"id":10007,"level":130}\n]')
  assert.equal(r.errors[0].line, 3)
  assert.equal(r.members.length, 1)
  for (const input of [
    '', '[]', '{}', '[,]', '未花'.repeat(524289), '未花\n'.repeat(1001),
    '{"id":10059,"id":10007}', '{"id":10059,"\\u0069d":10007}', '{"__proto__":{"admin":true},"id":10059}',
    '{"id":10059,"constructor":{"prototype":{"admin":true}}}', '['.repeat(55) + ']'.repeat(55),
    'eyJhbGciOiJIUzI1NiI@', '{"format":"binah-lab-4","config":{}}'
  ]) invalid(roster(input))
  assert.equal({}.admin, undefined)
  invalid(api.roster({ id: 10059 }, data))
  invalid(api.stage(null, data))
  invalid(stage('{"boss":{"hp":100,"hp":200}}'))
})

test('历史关卡前排减益为带符号的万分数', () => {
  const studentDebuffs = { StabilityRate_Coefficient: -3500, AccuracyPoint_Coefficient: -2000 }
  const [s] = clean(stage({ boss: { hp: 1, studentDebuffs } }))
  assert.deepEqual(s.boss.studentDebuffs, studentDebuffs)
  invalid(stage({ boss: { hp: 1, studentDebuffs: { AccuracyPoint_Coefficient: -10001 } } }))
  assert.equal(clean(stage({ boss: { hp: 1 } }))[0].boss.studentDebuffs, undefined)
})

// Optional cross-module checks in a workspace containing the matching simulator.
const available = files => files.every(file => fs.existsSync(path.join(__dirname, file)))
const modules = ['../catalog/catalog.json', '../raids/raids.json', '../sharing/sharing.js']
test('整份目录、所有关卡、分享快照和批量 CSV 往返', { skip: !available(modules) }, () => {
  const [students, raids, share] = modules.map(file => require(file))
  const actual = freeze({ students, raids })
  const members = clean(api.roster(students.map(s => s.cn).join('\n'), actual))
  assert.equal(members.length, students.length)
  assert.deepEqual(clean(api.roster(api.rosterCSV(members, actual), actual)), members)
  assert.deepEqual(clean(api.roster(api.rosterJSON(members), actual)), members)
  for (const m of members) assert.deepEqual(share.clean({ team: [m], steps: [] }).team[0], m)
  const stages = clean(api.stage(api.stageJSON(raids), actual))
  assert.equal(stages.length, raids.length)
  for (const [i, s] of stages.entries()) {
    assert.deepEqual(s.boss, raids[i].boss)
    assert.deepEqual(share.clean({ ...s, team: [], steps: [] }).boss, s.boss)
    assert.deepEqual(clean(api.stage(JSON.stringify({ boss: { id: s.boss.id } }), actual)), [s])
  }
})
test('导入训练场后，战斗中实际触发定时事件和血量转场', { skip: !available(['../boss/boss.js']) }, () => {
  const boss = require('../boss/boss.js')
  const [s] = clean(stage(example('encounter.json')))
  const incoming = []
  const b = boss.create(s, data, { onAttack: e => incoming.push(e) })
  assert.equal(b.advance(0).shield, 0)
  assert.equal(b.advance(5).shield, 200000)
  assert.equal(b.hit(5, 1000).absorbed, 1000)
  assert.equal(b.advance(12).shield, 199000)
  assert.deepEqual(incoming.map(e => [e.target, e.t, e.damage]), [[0, 12, 3000]])
  assert.equal(b.advance(15).shield, 0)
  assert.equal(b.advance(18.5).stuns[2], 20.5)
  assert.equal(b.advance(26).multiplier, 1.2)
  assert.equal(b.advance(32).multiplier, 1)
  assert.equal(b.advance(34).invulnerable, true)
  assert.equal(b.advance(36).invulnerable, false)
  assert.equal(b.advance(40).def, 500)
  assert.equal(b.advance(45).def, 5000)
  assert.equal(b.hit(50, 3500000).hp, 3500000)
  assert.equal(b.advance(51).invulnerable, false)
  assert.equal(b.advance(51.5).invulnerable, true)
  assert.equal(b.advance(54.49).invulnerable, true)
  assert.equal(b.advance(54.5).invulnerable, false)
  assert.equal(b.state.phase, 2)
  assert.equal(b.state.def, 2800)
})

test('目录的每个中日英名与昵称都指向正确 ID，重名必须明确报错', { skip: !available([modules[0]]) }, () => {
  const students = require(modules[0])
  const aliases = students.map(s => [s.cn, s.en, s.jp, ...(s.aliases || [])].filter(Boolean))
  const width = Math.max(...aliases.map(a => a.length))
  for (let j = 0; j < width; j++) {
    // One row per student in a pass, so duplicate IDs cannot mask name resolution.
    const entries = students.map((s, i) => [s.id, aliases[i][j]]).filter(([, name]) => name)
    const result = api.roster(entries.map(([, name]) => name + ' 85 专三50 羁绊50 T777 5MMM 5669').join('\n'), students)
    const failures = new Map(result.errors.map(e => [e.line, e.message]))
    let i = 0
    for (const [row, [id, name]] of entries.entries()) {
      const message = failures.get(row + 1)
      if (message) {
        assert.match(message, /多个候选/, name)
        assert.ok(message.includes(String(id)), message)
      } else assert.equal(result.members[i++].id, id, name)
    }
    assert.equal(result.members.length, i)
  }
})
