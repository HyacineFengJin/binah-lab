'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const zlib = require('node:zlib')
const BAShare = require('./sharing.js')
const { clean, encode, decode } = BAShare

const minimal = { team: [1001], steps: [{ actor: 0 }] }
const tiny = {
  team: [1001, null, null, null, null, null],
  deck: [0],
  steps: [{ actor: 0, time: 0, cost: 0 }],
}
const encodedJson = (data) => '#p=1u' + Buffer.from(JSON.stringify(data)).toString('base64url')
const deflated = (bytes) => '#p=1z' + zlib.deflateSync(bytes).toString('base64url')
const mobileFallback = () => {
  const sandbox = { TextEncoder, TextDecoder, btoa, atob }
  for (const field of ['localStorage', 'sessionStorage', 'location', 'document', 'fetch']) {
    Object.defineProperty(sandbox, field, {
      get() {
        throw new Error('unexpected browser access ' + field)
      },
    })
  }
  vm.runInNewContext(fs.readFileSync(require.resolve('./sharing.js'), 'utf8'), sandbox)
  return sandbox.BAShare
}

test('无版本的旧表可补齐短队伍、起手和练度，保留空位', async () => {
  assert.equal(globalThis.BAShare, BAShare)
  const old = {
    team: [1001, 1002, null, 1004, 1005],
    deck: [3, 4, 0],
    steps: [{ actor: 0, key: 0, target: null, time: null }],
  }
  const snapshot = structuredClone(old)
  const p = clean(old)
  assert.deepEqual(p.team[0], {
    id: 1001,
    level: 85,
    stars: 5,
    weapon: 50,
    bond: 20,
    gear: [7, 7, 7],
    ex: 5,
    ns: 10,
    ps: 10,
    ss: 10,
    item: 0,
  })
  assert.deepEqual(p.steps, [{ actor: 0, key: '0' }])
  assert.deepEqual(p.deck, [3, 4, 0, 1])
  assert.equal(p.version, 1)
  assert.equal(p.team[2], null)
  assert.equal(p.team[5], null)
  assert.equal(p.rate, null)
  assert.equal(p.autoEffects, true)
  assert.deepEqual(clean(p), p)
  assert.deepEqual(await decode(await encode(old)), p)
  p.team[0].gear[0] = 1
  assert.equal(p.team[1].gear[0], 7)
  assert.equal(clean(old).team[0].gear[0], 7)
  assert.deepEqual(old, snapshot)
  assert.deepEqual(clean({ team: [], steps: [] }).deck, [])
})

test('固定 V1 样例与复制的完整网址都能打开，零费和开场零秒不被吃掉', async () => {
  const hash = encodedJson([tiny.team, '0', [[0, 18, 0, 0]]])
  assert.equal(await encode(tiny), hash)
  assert.deepEqual(await decode(' https://example.test/?abc=xyz' + hash + ' '), clean(tiny))
  assert.deepEqual((await decode(hash)).steps, tiny.steps)
})

const custom = {
  id: -123,
  name: '试用学生 🐱',
  slot: 'striker',
  cost: 0,
  regen: 0,
  level: 100,
  stars: 1,
  weapon: 0,
  weaponStars: 0,
  bond: 1,
  altBond: 0,
  altBonds: { 1001: 0, '-2': 100 },
  potential: [0, 11, 25],
  gear: [1, 0, 12],
  ex: 1,
  ns: 2,
  ps: 3,
  ss: 4,
  item: 2,
  attack: 1,
  hp: 2e9,
  def: 0,
  heal: 0,
  borrowed: true,
  cover: false,
  role: 'DamageDealer',
}
const phase = {
  armor: 'LightArmor',
  bullet: 'Sonic',
  hp: 3e5,
  warn: 0,
  move: 2.3,
  def: 0,
  attack: 0,
  evade: 0,
  critRes: 0,
  critDmgRes: 0,
  groggy: 0,
  groggyTime: 0,
  damagedRatio: 0,
}
const boss = {
  id: 'binah-insane-outdoor-legacy',
  name: '自定义首领',
  level: 120,
  hp: 2e9,
  def: 5000,
  attack: 3000,
  armor: 'HeavyArmor',
  bullet: 'Pierce',
  evade: 10,
  critRes: 50,
  critDmgRes: 30000,
  damagedRatio: 10000,
  groggy: 100000,
  groggyTime: 4.5,
  mechanic: 'Binah',
  ccRes: 100,
  size: 'XLarge',
  cover: true,
  studentDebuffs: { StabilityRate_Coefficient: -5000, AccuracyPoint_Coefficient: -2000 },
  phases: [phase],
  note: '阶段一\n转场后等待',
  events: [
    'invulnerable',
    'defense',
    'vulnerable',
    'attack',
    'stun',
    'shield',
    'cc',
    'wave',
    'relic',
    'reflect',
    'groggy',
  ].map((kind, i) => ({
    kind,
    time: i * 0.25,
    duration: i,
    value: kind === 'vulnerable' ? 1.2 : i,
    label: '事件 ' + i,
    ...(kind === 'cc' ? { power: 155, resist: 105 } : kind === 'attack' ? { target: 0 } : {}),
  })),
}
const full = {
  version: 1,
  title: '全场试排 🐱',
  stage: '自选关卡',
  difficulty: 'TORMENT',
  terrain: 'urban',
  duration: 1800,
  startCost: 8.5,
  rate: 0.372838,
  opening: 0,
  gap: 0,
  refill: 0,
  seed: 0,
  goal: 0,
  mode: 'sample',
  autoEffects: false,
  autoBoss: false,
  notes: '实战仍需对照\n🩵',
  team: [custom, 2, 3, 4, 5, 6],
  deck: [1, 2, 5, 0, 4, 3],
  boss,
  steps: [
    {
      actor: 2,
      target: 1,
      target2: 0,
      source: 4,
      lock: false,
      form: 0,
      time: 0,
      minCost: 0,
      wait: 0,
      cost: 0,
      note: '① 等费 → 开火 🐈\n请注意\t补牌',
      duration: 0,
      delay: 0,
      key: 'ex:0',
    },
    { actor: 0, target: 0, time: 2.01, cost: 3.5, form: 3, lock: true },
  ],
}

test('六人练度、分支技能和首领快照的全部字段往返一致', async () => {
  const old = structuredClone(full)
  const hash = await encode(full)
  assert.match(hash, /^#p=1z[A-Za-z0-9_-]+$/)
  const result = await decode(hash)
  assert.deepEqual(result, clean(full))
  assert.deepEqual(result.team[0], custom)
  assert.deepEqual({ ...result, team: full.team }, full)
  assert.deepEqual(full, old)
  const copy = clean(full)
  copy.team[0].altBonds[1001] = 33
  copy.boss.studentDebuffs.AccuracyPoint_Coefficient = 0
  copy.team[0].potential[0] = 1
  copy.boss.events[0].time = 10
  copy.boss.phases[0].move = 4
  copy.steps[0].lock = true
  assert.deepEqual(full, old)
})

test('旧浏览器降级为原文，不访问 DOM、存储或网络', async () => {
  const fallback = mobileFallback()
  const hash = await fallback.encode(full)
  assert.match(hash, /^#p=1u[A-Za-z0-9_-]+$/)
  assert.deepEqual(await decode(hash), clean(full))
  assert.deepEqual(structuredClone(await fallback.decode(hash)), clean(full))
  await assert.rejects(fallback.decode(await encode(full)), /当前浏览器/)
})

test('移除非白名单、继承字段和不可见控制字符，普通文字保持原意', async () => {
  const v = JSON.parse(
    '{"team":[{"id":3,"debug":true}],"steps":[{"actor":0,"__proto__":{"polluted":1}}],"__proto__":{"polluted":1},"constructor":1,"x":1}',
  )
  v.title = '\u202e<title> 🐈 ← 目标\t一\u0000'
  v.notes = '1\r\n2\r3'
  v.boss = {
    id: 'custom',
    debug: [1],
    events: [
      { kind: 'wave', time: 0, disabled: true },
      { kind: 'cc', time: 0 },
    ],
  }
  const p = await decode(await encode(v))
  assert.equal(p.title, '<title> 🐈 ← 目标 一')
  assert.equal(p.notes, '1\n2\n3')
  assert.equal(p.boss.events[0].value, 1)
  assert.equal(p.boss.events[1].power, 100)
  assert.equal(p.boss.events[0].disabled, undefined)
  assert.equal(p.boss.debug, undefined)
  assert.equal(p.team[0].debug, undefined)
  assert.equal(p.x, undefined)
  assert.equal(p.polluted, undefined)
  assert.equal({}.polluted, undefined)
  assert.equal(Object.hasOwn(p, 'constructor'), false)
  assert.equal(Object.hasOwn(p.steps[0], '__proto__'), false)
  assert.throws(() => clean(Object.create(v)), /格式/)
})

test('拒绝错版本、类型、下标、时间和超大数据，错误信息带具体字段', () => {
  for (const p of [null, undefined, [], 15, 'abc', {}, { team: [] }, { steps: [] }])
    assert.throws(() => clean(p))
  const bad = (change, re) => assert.throws(() => clean({ ...minimal, ...change }), re)
  for (const version of [0, '1', 2, null, {}, false]) bad({ version }, /版本/)
  for (const rate of [0, -1, 11, NaN, Infinity, '0.45']) bad({ rate }, /回费率/)
  bad({ title: '🐱'.repeat(61) }, /标题/)
  bad({ stage: '甲'.repeat(41) }, /关卡/)
  bad({ difficulty: '甲'.repeat(21) }, /难度/)
  bad({ notes: '🐱'.repeat(1001) }, /总备注/)
  bad({ mode: 'invalid' }, /模拟模式/)
  bad({ terrain: 'indoorx' }, /地形/)
  bad({ seed: 2 ** 31 }, /随机种子/)
  bad({ goal: Infinity }, /目标时间/)
  bad({ autoBoss: 0 }, /自动首领/)
  bad({ autoEffects: 'false' }, /自动技能/)
  bad({ duration: 29.99 }, /战斗时长/)
  bad({ startCost: 11.01 }, /初始费用/)
  bad({ opening: -0.01 }, /开场/)
  bad({ gap: -1 }, /间隔/)
  bad({ refill: -1 }, /同槽/)
  bad({ team: Array(7).fill(1) }, /队伍/)
  bad({ deck: [0, 0] }, /第 2 张牌.*重复/)
  bad({ deck: [2] }, /第 1 张牌/)
  bad({ deck: [] }, /牌序/)
  bad({ deck: ['0'] }, /牌序/)
  bad({ steps: Array(241).fill({ actor: 0 }) }, /240/)
  bad({ steps: Array(2) }, /第 1 步/)
})

test('队员与步骤的验证准确指出位置', () => {
  for (const bad of [
    { id: 0 },
    { id: 2.4 },
    { id: 1e19 },
    { id: '1' },
    { ex: 6 },
    { cost: -1 },
    { cost: 10.01 },
    { cover: 1 },
    { role: 'Monster' },
    { regen: -1 },
    { slot: 'mid' },
    { level: 101 },
    { stars: 0 },
    { bond: 0 },
    { item: 3 },
    { weapon: 61 },
    { weaponStars: 5 },
    { ns: 11 },
    { ps: 0 },
    { ss: 1.5 },
    { attack: 0 },
    { def: -1 },
    { heal: 1.2 },
    { hp: 2e9 + 1 },
    { gear: [7, 8] },
    { gear: [1, -2, 3] },
    { altBond: 101 },
    { altBonds: { foo: 90 } },
    { altBonds: { '01': 20 } },
    { altBonds: { 11: 101 } },
    { altBonds: JSON.parse('{"__proto__":30}') },
    { borrowed: 1 },
    { potential: [1, 2, -1] },
    { potential: [26, 0, 0] },
  ]) {
    assert.throws(() => clean({ ...minimal, team: [1, { id: 2, ...bad }] }), /第 2 个队员/)
  }
  for (const bad of [
    { actor: 1 },
    { actor: -1 },
    { actor: '0' },
    { target: 5 },
    { target2: -1 },
    { source: 3 },
    { form: 4 },
    { lock: 1 },
    { time: -1 },
    { minCost: 11.01 },
    { cost: 11.01 },
    { wait: 1e5 },
    { cost: '1' },
    { duration: Infinity },
    { delay: NaN },
    { note: '🐱'.repeat(161) },
    { key: '<button>' },
    { key: '__proto__' },
  ]) {
    assert.throws(() => clean({ ...minimal, steps: [{ actor: 0 }, { actor: 0, ...bad }] }), /第 2 步/)
  }
})

test('首领转场、事件和倍率遵循边界值', () => {
  const bad = (change, re) => assert.throws(() => clean({ ...minimal, boss: { id: 'b', ...change } }), re)
  bad({ hp: 0 }, /首领生命值/)
  bad({ id: 'constructor' }, /首领编号/)
  bad({ critDmgRes: 30001 }, /首领暴击伤害/)
  bad({ ccRes: -1 }, /控制抵抗力/)
  bad({ size: 'giant' }, /体型/)
  bad({ cover: 0 }, /掩体/)
  bad({ phases: Array(11) }, /10/)
  bad({ events: Array(81) }, /80/)
  for (const v of [{ hp: -1 }, { def: -1 }, { groggyTime: -1 }, { damagedRatio: -1 }, { move: 1e10 }]) {
    bad({ phases: [phase, { ...phase, ...v }] }, /第 2 次转场/)
  }
  for (const v of [
    { time: -1 },
    { kind: 'mystery' },
    { target: 6 },
    { value: -1 },
    { power: -1 },
    { resist: -1 },
    { kind: 'wave', value: 1.5 },
  ]) {
    bad({ events: [{ time: 0, kind: 'attack', ...v }] }, /第 1 个事件/)
  }
})

test('拒绝无效字节、版本、掩码、元组和解码后伪造的字段', async () => {
  const hash = await encode(tiny)
  await assert.rejects(decode(hash.replace('1u', '2u')), /版本/)
  for (const bad of [
    null,
    {},
    '',
    hash.slice(0, -1),
    hash + '=',
    hash + '%',
    hash.replace('1u', '1a'),
    '#p=1uA',
    '#p=1u_w',
    '#p=1u_x',
    '#p=1zAAAA',
    'https://example.test/',
    deflated(Buffer.from([0xff])),
    deflated(Buffer.from('{"broken"')),
  ]) {
    await assert.rejects(decode(bad), /损坏/)
  }
  const team = tiny.team
  for (const data of [
    null,
    {},
    [],
    [team, '0', [], 0],
    [team, '0', [], 2 ** 29, 7],
    [team, '0', [], 1, null],
    [team, '0', [], 1, '标题', 1],
    [team.slice(1), '0', []],
    [team, '00X', []],
    [team, '0', [[0, 0, 0]]],
    [team, '0', [[0, 1]]],
    [team, '0', [[0, 1, 0, 0]]],
    [team, '0', [[0, 1, {}]]],
    [team, '0', [[0, 16, -2]]],
    [team, '0', [2]],
    [team, '0', Array(241).fill(0)],
  ]) {
    await assert.rejects(decode(encodedJson(data)))
  }
  const fake = [team, '0', [[0, 2, -1]]]
  await assert.rejects(decode(encodedJson(fake)), /第 1 步的经过时间/)
  await assert.rejects(decode(deflated(JSON.stringify(fake))), /第 1 步的经过时间/)
})

test('限制链接长度与解压总量，超限返回导入 JSON 提示', async () => {
  await assert.rejects(decode('#p=1u' + 'A'.repeat(65536)), /上限/)
  await assert.rejects(decode(deflated(Buffer.alloc(256 * 1024 + 1, 32))), /上限/)
  await assert.rejects(decode(deflated(Buffer.alloc(1024 * 1024, 32))), /上限/)
  const long = { ...minimal, steps: Array(240).fill({ actor: 0, note: '🐈'.repeat(160) }) }
  await assert.rejects(mobileFallback().encode(long), /上限/)
  assert.deepEqual(await decode(await encode(long)), clean(long))
})

test('Binah Lab 旧版导入保留循环、面板、开场零费和转场', async () => {
  const config = {
    id: 'field',
    team: 'field',
    terrain: 'field',
    version: 'old',
    time: 180,
    tier: 7,
    deck: [0, 3, 1, 2, 4, 5],
    plan: '忧@0 # 开场\n（真纪 未花:0）×2 日鞠>真纪:25.5 茜',
    atk: [3900, 5650, 1750, 4850, 0, 4150],
    gear: [35, 40, 38, 35, 0, 30],
    panelStats: { uiGlove: 6, makiWatch: 4, himariNS: 7 },
    markLv: 8,
    makiEx: 4,
    akaneNs: 7,
    akaneLag: 1.23,
    himariLag: 1,
    akoLag: 0,
    hp: 7000000,
    def: 5000,
    groggy: 2100000,
    phase2: 4000000,
    phase3: 1500000,
    phaseMode: 'fixed',
    storm: true,
    move: 'P2:70-81.5, P3:109-111',
    rate: 0.505,
    open: 1.93,
    gap: 0.17,
    draw: 0.3,
    seed: 39,
    goal: 68,
  }
  const fixture = { format: 'binah-lab-4', config }
  const p = clean(fixture)
  assert.deepEqual(
    p.team.map((m) => m.id),
    [10035, 10059, 13000, 10007, 20008, 20020],
  )
  assert.equal(p.team[1].attack, 5650)
  assert.equal(p.team[3].gear[2], 4)
  assert.equal(p.team[3].ex, 4)
  assert.equal(p.team[5].ns, 7)
  assert.equal(p.team[4].attack, undefined)
  assert.deepEqual(
    p.steps.map((s) => s.actor),
    [0, 3, 1, 3, 1, 5, 2],
  )
  assert.deepEqual(p.steps[0], { actor: 0, target: 1, minCost: 0 })
  assert.deepEqual(p.steps[5], { actor: 5, target: 3, time: 25.5, delay: 1 })
  assert.equal(p.boss.id, 'binah-insane-outdoor-legacy')
  assert.deepEqual(p.boss.studentDebuffs, boss.studentDebuffs)
  assert.equal(p.boss.events[0].time, 70)
  assert.equal(p.boss.events[0].duration, 11.5)
  assert.match(p.notes, /未迁移/)
  assert.deepEqual(await decode(await encode(fixture)), p)
  assert.throws(() => clean({ ...minimal, format: 'not-supported' }), /方案格式/)
  const migrate = (overrides) => clean({ ...fixture, config: { ...config, ...overrides } })
  assert.deepEqual(migrate({ storm: false }).boss.studentDebuffs, {})
  const est = migrate({ phaseMode: 'estimated', p2Wait: 2.1, p2Move: 4.3 })
  assert.deepEqual(est.boss.phases[0], { hp: 4e6, warn: 2.1, move: 4.3 })
  assert.equal(est.boss.events, undefined)
  for (const change of [
    { team: '__proto__' },
    { deck: [] },
    { plan: '(忧)*99' },
    { plan: '(忧 真纪 茜 日鞠 未花)×50' },
    { plan: '未花>忧' },
    { plan: '忧>忧' },
    { plan: '日鞠>亚子' },
    { plan: '茜:-5' },
    { plan: '亚子@11.1' },
    { storm: 1 },
    { move: 'P2:30-20' },
    { panelStats: { makiWatch: -1 } },
    { version: 'bogus' },
  ])
    assert.throws(() => migrate(change))
})

test('伪随机字段组合往返一致，保留输入顺序与小数精度', async () => {
  let seed = 23107
  function int(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * n)
  }
  for (let run = 0; run < 80; run++) {
    const team = Array.from({ length: 1 + int(6) }, (_, i) => ({
      id: (run * 6 + i + 1) * (int(2) ? 1 : -1),
      ex: 1 + int(5),
      weaponStars: int(5),
      borrowed: !!int(2),
      gear: [int(13), int(13), int(13)],
      altBonds: { 101: int(101) },
    }))
    const steps = Array.from({ length: int(40) }, (_, i) => {
      const s = { actor: int(team.length) }
      const options = {
        target: int(team.length),
        time: int(54000) / 30,
        minCost: int(111) / 10,
        wait: int(300) / 30,
        cost: int(12),
        note: '备注🔎 ' + i,
        duration: int(601) / 60,
        delay: int(60) / 30,
        key: 'n' + i,
        target2: int(team.length),
        source: int(team.length),
        lock: !!int(2),
        form: int(4),
      }
      for (const [k, v] of Object.entries(options)) if (int(2)) s[k] = v
      return s
    })
    const plan = { team, steps, title: '样例' + run, rate: (int(100000) + 1) / 10000, goal: int(1800) }
    assert.deepEqual(await decode(await encode(plan)), clean(plan))
  }
})

// Optional integration smoke test with the generated catalog and raid snapshots.
if (process.argv.length >= 4) {
  test('逐名验证学生目录和每个关卡快照', async () => {
    const students = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
    const raids = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
    assert.ok(students.length && raids.length)
    for (const { id, cn: name, cost, slot, regen } of students) {
      for (const [index, value] of cost.entries()) {
        const team = [{ id, name, cost: value, ex: index + 1, slot, regen }]
        const p = clean({ ...minimal, team })
        for (const [k, v] of Object.entries(team[0])) assert.equal(p.team[0][k], v)
      }
    }
    for (const { stage, duration, difficulty, terrain, boss } of raids) {
      const p = { ...minimal, stage, duration, difficulty, terrain, boss }
      const decoded = await decode(await encode(p))
      assert.deepEqual(decoded, clean(p))
      assert.deepEqual(decoded.boss, boss)
    }
  })
}

test('一名或两名专四后援的起始费、等费、支付和零费都可往返', async () => {
  for (let count = 0; count <= 2; count++) {
    const cap = 10 + count * 0.5
    const team = [10035, 10059, 13000, 10007, 20008, 20020].map((id, i) => ({
      id,
      stars: 5,
      weaponStars: i >= 4 && i < 4 + count ? 4 : 3,
      weapon: i >= 4 && i < 4 + count ? 60 : 50,
    }))
    const steps = [
      { actor: 0, minCost: cap, cost: cap, time: 0 },
      { actor: 1, cost: 0, minCost: 0 },
    ]
    const plan = { team, steps, startCost: cap }
    const decoded = await decode(await encode(plan))
    assert.equal(decoded.startCost, cap)
    assert.deepEqual(decoded.steps, steps)
    assert.deepEqual(
      decoded.team.slice(4).map((m) => m.weaponStars),
      team.slice(4).map((m) => m.weaponStars),
    )
  }
})

test('前排减益仅保留两项，允许正负万分数与显式零', async () => {
  const fixture = (studentDebuffs) => ({ ...minimal, boss: { id: 'custom', hp: 123456, studentDebuffs } })
  const values = [
    { StabilityRate_Coefficient: -10000 },
    { AccuracyPoint_Coefficient: 10000 },
    { StabilityRate_Coefficient: 0, AccuracyPoint_Coefficient: 0 },
    { StabilityRate_Coefficient: 10000, AccuracyPoint_Coefficient: -10000 },
    boss.studentDebuffs,
  ]
  for (const pair of values) {
    const p = fixture({ ...pair, AttackPower_Coefficient: 5500, debug: true })
    assert.deepEqual((await decode(await encode(p))).boss.studentDebuffs, pair)
  }
  for (const v of [false, [], 0, 'x']) assert.throws(() => clean(fixture(v)), /前排的减益/)
  for (const v of [10001, -10001, 1.1, '0', Infinity, NaN]) {
    assert.throws(() => clean(fixture({ StabilityRate_Coefficient: v })), /稳定率/)
    assert.throws(() => clean(fixture({ AccuracyPoint_Coefficient: v })), /命中值/)
  }
})

// A full 30-minute import fixture. The timings are synthetic, at 30 fps.
function wholeBattle() {
  const deck = [0, 4, 1, 5, 2, 3]
  const names = ['忧', '未花', '茜', '真纪', '亚子', '日鞠']
  const panels = [3456, 5669, 1960, 4847, 3189, 4407]
  const team = [10035, 10059, 13000, 10007, 20008, 20020].map((id, i) => ({
    id,
    name: names[i],
    slot: i < 4 ? 'striker' : 'special',
    attack: panels[i],
    level: 90,
    stars: 5,
    weaponStars: i < 4 ? 3 : 4,
    weapon: i < 4 ? 50 : 60,
    bond: 20 + 2 * i,
    gear: [9, 9, 9],
    item: 0,
    ex: 5,
    ns: 10,
    ps: 10,
    ss: 10,
    borrowed: i === 1,
    potential: [5, 25, 0],
    ...(i === 1 ? { altBonds: { 10122: 24 } } : {}),
  }))
  const notes = ['给未花减费', '确认暴伤生效', '等破甲再开火', '注意生效延迟', '确认降防图标', '看虚弱条']
  const steps = Array.from({ length: 240 }, (_, i) => {
    const n = i % 6,
      wave = Math.floor(i / 6) + 1,
      actor = deck[n]
    const step = {
      key: 'step-' + (i + 1),
      actor,
      time: (i * 222 + ((i * 17) % 13)) / 30,
      wait: i ? 0.3 : 0,
      lock: i < 6,
      note: '第 ' + wave + ' 轮 · ' + notes[n],
      minCost: [11, 3, 6, 3, 2, 5][n],
    }
    if (actor === 0 || actor >= 4) step.target = 1
    if (actor >= 4 || actor === 2) step.delay = actor === 2 ? 1.3 : 1.033
    return step
  })
  return {
    version: 1,
    title: '比纳 · 四十轮手动轴',
    stage: '比纳',
    difficulty: 'INSANE',
    terrain: 'outdoor',
    duration: 1800,
    goal: 1780,
    mode: 'sample',
    seed: 8172,
    startCost: 11,
    rate: 0.5052,
    opening: 2,
    gap: 0.2,
    refill: 0.3,
    autoEffects: true,
    autoBoss: true,
    team,
    deck,
    steps,
    boss: {
      ...boss,
      name: '比纳',
      level: 80,
      hp: 7000000,
      groggy: 2100000,
      groggyTime: 10,
      mechanic: 'binah',
      critDmgRes: 8000,
      cover: false,
      phases: [
        { hp: 4000000, warn: 12, move: 11.5 },
        { hp: 1500000, warn: 0.5, move: 2 },
      ],
      enemyActions: Array.from({ length: 80 }, (_, i) => ({
        time: 16 + i * 22,
        start: 13 + i * 22,
        kind: 'missile',
        phase: 1 + (i % 3),
        targets: [2, 3, 0, 1],
      })),
      events: Array.from({ length: 80 }, (_, i) => ({
        time: 15 + i * 22,
        kind: 'attack',
        target: i % 4,
        value: 1500 + i * 13,
        duration: 0,
        label: '定时攻击 ' + (i + 1),
      })),
    },
    notes: '长轴练习，回费取自旧档。\n记录此轮动作，按录像调整补牌和转场。',
  }
}

test('240 步 JSON 导入保留六人练度、80 个事件、每步时间和中文备注', async (t) => {
  const original = wholeBattle()
  const json = JSON.stringify(original)
  const imported = clean(JSON.parse(json))
  assert.deepEqual(imported, original)
  const fallback = mobileFallback()
  const compressed = await encode(imported)
  const raw = await fallback.encode(imported)
  assert.match(compressed, /^#p=1z/)
  assert.match(raw, /^#p=1u/)
  assert.ok(compressed.length < raw.length)
  for (const hash of [compressed, raw]) {
    const url = new URL(hash, 'https://example.test/')
    assert.equal(url.hash, hash)
    assert.deepEqual(await decode(url.href), original)
    assert.deepEqual(await decode(url.hash), original)
    await assert.rejects(decode(hash.slice(0, 2048)), /损坏/)
  }
  assert.deepEqual(structuredClone(await fallback.decode(raw)), original)
  await assert.rejects(fallback.decode(compressed), /导入 JSON/)
  t.diagnostic(
    '源文件 ' +
      Buffer.byteLength(json) +
      ' 字节，压缩片段 ' +
      compressed.length +
      ' 字符，原文片段 ' +
      raw.length +
      ' 字符。',
  )
})

test('前一个 V1 压缩链接仍按原始字段位置还原', async () => {
  // Generated by the prior V1 encoder, before enemyActions and per-phase armor.
  const v1 =
    '#p=1zeJxNj8FqwzAMht9FZ6XYTpxkeRXjg5t6jWnqlMTpGKWwy2C9D3bcYIydtsPYZbDXafMaU1IKs0BI5v8_SUopzpi8Qi4zkacJxrgDzrgQUPB8r9H3df0vCcZYPmbBNELCJKBSCX2kGbIpQttbjYphnCNnM4kpwvBxGF6-h8cv0BpTKeMM4fT0Phwejve_x8-f0-vd6fkNaLRbQAFz500VOd8Zb6OmD4umaaPaLk15CwjVBoqMTQ9hYa-hkFO5tmVlvCsvAJJuKtPZDgq1m1zJxXVjWk_3CTI1W0sVn0m6FezW-nDWr5wfVzEhmHJFqODWJIzHkX1rgmsIQM3W1P0ImLC1mduaTKPctEsbSLLXe_0HKL5wPA'
  const original = {
    title: '旧版兼容检查',
    team: [{ id: 10059, weaponStars: 3, altBonds: { 10122: 18 } }, null, null, null, 20008, 20020],
    deck: [4, 0, 5],
    steps: [
      { actor: 4, target: 0, time: 0, cost: 0, lock: true },
      { actor: 0, time: 10.5, minCost: 6, note: '等破甲' },
    ],
    boss: {
      id: 'binah-insane-outdoor-legacy',
      hp: 7000000,
      mechanic: 'binah',
      def: 5000,
      phases: [{ hp: 4000000, warn: 12, move: 11.5 }],
      events: [{ kind: 'attack', time: 30, target: 0, value: 1000 }],
    },
  }
  assert.deepEqual(await decode(v1), clean(original))
})

function encounter(mechanic, enemyActions, difficulty = 'TORMENT', legacy = false) {
  return {
    ...minimal,
    difficulty,
    duration: 180,
    boss: { hp: 7000000, id: mechanic + (legacy ? '-legacy' : ''), mechanic, enemyActions },
  }
}
const gloryHits = Array.from({ length: 11 }, (_, i) => 20 + (i + 1) * 0.5)
const validActions = [
  encounter('binah', [
    { kind: 'normal', time: 0, start: 0, phase: 1 },
    { kind: 'laser', time: 10, start: 8.1, stay: 15, targets: [0, 3] },
    { kind: 'fire', time: 12, targets: [0] },
    { kind: 'salvo', time: 25, targets: [1, 0] },
    { kind: 'missile', time: 30, targets: [2, 1, 3, 0] },
    { kind: 'storm', time: 70 },
  ]),
  encounter('binah', [{ kind: 'missile', time: 15 }], 'INS', true),
  encounter('binah', [{ kind: 'laser', time: 0, targets: [0], stay: 120 }], 'LUNATIC'),
  encounter('hieronymus', [
    { kind: 'basic', time: 3, targets: [1] },
    { kind: 'pulse', time: 10, targets: [0, 1, 2, 3] },
    { kind: 'lion', time: 40, targets: [0] },
    { kind: 'invitation', time: 120, targets: [0, 3] },
  ]),
  encounter(
    'shirokuro',
    [
      { kind: 'ball', time: 30, targets: [3] },
      { kind: 'bomb', time: 5, targets: [1, 0], scale: 18 },
      { kind: 'ice', time: 12.01, targets: [1, 2], scale: 16.333 },
      { kind: 'sticky', time: 20, start: 18.05, targets: [2], phase: 1 },
      { kind: 'slow', time: 75, targets: [3, 2], phase: 2 },
      { kind: 'ride', time: 88, targets: [2, 3], phase: 2, scale: 5 },
    ],
    'TM',
  ),
  encounter(
    'hod',
    [
      { kind: 'line', time: 2, targets: [0] },
      { kind: 'circle', time: 3, targets: [0, 2] },
      { kind: 'glory', time: 20, ticks: gloryHits, start: 18, phase: 1 },
      { kind: 'overload', time: 105 },
    ],
    'TMT',
  ),
  encounter('custom', []),
]
const invalidActions = [
  encounter('binah', Array(81).fill({ kind: 'normal', time: 2 })),
  encounter('hod', [null]),
  encounter('binah', [{ kind: 'pulse', time: 1 }]),
  encounter('binah', [{ kind: 'normal', time: 1, phase: 12 }]),
  encounter('binah', [{ kind: 'normal', time: 180.5 }]),
  encounter('binah', [{ kind: 'normal', time: 1, start: 2 }]),
  encounter('binah', [{ kind: 'laser', time: 1, targets: [] }]),
  encounter('binah', [{ kind: 'laser', time: 1, targets: [1, 1] }]),
  encounter('binah', [{ kind: 'laser', time: 1, targets: [0], stay: 15.1 }]),
  encounter('binah', [{ kind: 'laser', time: 1, targets: [4] }]),
  encounter('binah', [{ kind: 'salvo', time: 1 }], 'INSANE', true),
  encounter('binah', [{ kind: 'missile', time: 1 }]),
  encounter('binah', [{ kind: 'fire', time: 1, targets: [1] }], 'INSANE'),
  encounter('hieronymus', [{ kind: 'basic', time: 0, targets: [0, 1] }]),
  encounter('hieronymus', [{ kind: 'pulse', time: 0, ticks: gloryHits }]),
  encounter('shirokuro', [{ kind: 'sticky', time: 0, targets: [0] }], 'INSANE'),
  encounter('shirokuro', [{ kind: 'bomb', time: 0, targets: [1], scale: 31 }]),
  encounter('shirokuro', [{ kind: 'ride', time: 0, targets: [1] }]),
  encounter('shirokuro', [{ kind: 'ice', time: 0, targets: [0], scale: 10 }], 'HARD'),
  encounter('hod', [{ kind: 'glory', time: 20, ticks: gloryHits.slice(1) }]),
  encounter('hod', [{ kind: 'glory', time: 20, ticks: gloryHits.slice().reverse() }]),
  encounter('hod', [{ kind: 'glory', time: 20, ticks: [...gloryHits.slice(0, 10), 190] }]),
  encounter('hod', [{ kind: 'overload', time: 20, scale: 1 }]),
]

test('四类首领校准表可完整导入和分享，保持原始次序和目标顺序', async () => {
  for (const fixture of validActions) {
    const original = structuredClone(fixture.boss)
    const p = clean(fixture)
    const copied = JSON.parse(JSON.stringify(p))
    assert.deepEqual(copied.boss, original)
    assert.deepEqual((await decode(await encode(copied))).boss, original)
    for (const row of p.boss.enemyActions) {
      row.targets?.reverse()
      row.ticks?.pop()
      row.time++
    }
    assert.deepEqual(fixture.boss, original)
  }
  const extra = encounter('binah', [{ time: 0, kind: 'normal', internal: true, extra: { x: 1 } }])
  assert.deepEqual(clean(extra).boss.enemyActions, [{ time: 0, kind: 'normal' }])
  const phaseSwap = { hp: 100, warn: 0, move: 1, armor: 'ElasticArmor', bullet: 'Sonic', attack: 0 }
  const p = { ...minimal, boss: { id: 'test', hp: 500, phases: [phaseSwap] } }
  assert.deepEqual((await decode(await encode(p))).boss.phases, [phaseSwap])
  for (const key of ['armor', 'bullet']) {
    assert.throws(
      () => clean({ ...p, boss: { id: 'test', phases: [{ ...phaseSwap, [key]: 'bad' }] } }),
      /第 1 次转场/,
    )
  }
})

test('拒绝敌方动作的无效组合、越界目标和伪造的分享元组', async () => {
  for (const fixture of invalidActions) assert.throws(() => clean(fixture), /敌方动作/)
  const first = { kind: 'normal', time: 0 }
  const invalid = encounter('binah', [first, { kind: 'normal', time: 999 }])
  await assert.rejects(encode(invalid), /第 2 条/)
  const forged = [tiny.team, '0', [0], 2 ** 16, invalid.boss]
  await assert.rejects(decode(encodedJson(forged)), /第 2 条/)
  await assert.rejects(decode(deflated(JSON.stringify(forged))), /第 2 条/)
})

test('复杂备注即使压缩仍超长时转交 JSON，无截断或丢弃', async () => {
  const p = wholeBattle()
  let state = 40001
  const randomGlyph = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return String.fromCharCode(0x4e00 + ((state >>> 17) % 20000))
  }
  for (const step of p.steps) step.note = Array.from({ length: 160 }, randomGlyph).join('')
  const json = JSON.stringify(p)
  await assert.rejects(encode(p), /上限.*JSON/)
  await assert.rejects(mobileFallback().encode(p), /上限.*JSON/)
  assert.deepEqual(clean(JSON.parse(json)), p)
})

if (process.env.BA_ENGINE && process.argv[2] && process.env.BA_RULES) {
  test('BAEngine 对照单专四、双专四和 240 步往返的费用与补牌', async (t) => {
    const engine = require(require('node:path').resolve(process.env.BA_ENGINE))
    const data = {
      students: JSON.parse(fs.readFileSync(process.argv[2], 'utf8')),
      rules: JSON.parse(fs.readFileSync(process.env.BA_RULES, 'utf8')),
    }
    for (let count = 0; count <= 2; count++) {
      const p = wholeBattle()
      for (let i = 4 + count; i < 6; i++) Object.assign(p.team[i], { weaponStars: 3, weapon: 50 })
      const cap = 10 + count * 0.5
      p.startCost = cap
      for (const s of p.steps) if (s.minCost > cap) s.minCost = cap
      const expected = engine.run(p, data)
      const observed = engine.run(await decode(await encode(p)), data)
      assert.equal(observed.cap, cap)
      assert.equal(observed.startCost, cap)
      assert.equal(observed.rows.length, 240)
      assert.deepEqual(observed.rows, expected.rows)
      assert.equal(observed.rows.filter((r) => r.valid).length, 240)
      t.diagnostic(cap + ' 费上限，最后一步实际出牌 ' + observed.end + ' 秒。')
    }
  })
}

if (process.env.BA_ENEMY) {
  test('独立校验与 BAEnemy.cleanActions 的合法性和结果一致', async (t) => {
    const standalone = mobileFallback()
    const enemy = require(require('node:path').resolve(process.env.BA_ENEMY))
    for (const p of validActions) {
      const rows = enemy.cleanActions(p, p.boss.enemyActions)
      assert.deepEqual(rows, structuredClone(standalone.clean(p).boss.enemyActions))
      assert.deepEqual((await decode(await encode(p))).boss.enemyActions, rows)
    }
    for (const p of invalidActions) {
      assert.throws(() => enemy.cleanActions(p, p.boss.enemyActions))
      assert.throws(() => clean(p))
      assert.throws(() => standalone.clean(p))
    }
    const difficulties = ['NORMAL', 'HARD', 'VERYHARD', 'HARDCORE', 'EXTREME', 'INSANE', 'TORMENT', 'LUNATIC']
    function resultOf(fn) {
      try {
        return structuredClone(fn())
      } catch {
        return null
      }
    }
    let count = 0
    for (const p of validActions)
      for (const row of p.boss.enemyActions) {
        for (const difficulty of difficulties)
          for (const legacy of [false, true]) {
            const q = encounter(p.boss.mechanic, [row], difficulty, legacy)
            const ref = resultOf(() => enemy.cleanActions(q, q.boss.enemyActions))
            const checked = resultOf(() => standalone.clean(q).boss.enemyActions)
            assert.deepEqual(checked, ref, JSON.stringify(q))
            count++
          }
      }
    t.diagnostic('独立校验对照 ' + count + ' 种版本、敌方动作与难度组合。')
    const old = wholeBattle()
    old.boss.studentDebuffs = {}
    assert.deepEqual(enemy.passive(await decode(await encode(old))), {})
  })
}

if (process.env.BA_IMPORT) {
  test('关卡单独导入导出也能保存敌方动作和转场后的装甲、攻击类型', async () => {
    const api = require(require('node:path').resolve(process.env.BA_IMPORT))
    for (const p of [...validActions, wholeBattle()]) {
      const input = { ...p, boss: { ...p.boss, phases: [phase] } }
      const imported = api.stage(api.stageJSON(input))
      assert.deepEqual(imported.errors, [])
      assert.deepEqual(imported.stages[0].boss.enemyActions, p.boss.enemyActions)
      assert.deepEqual(imported.stages[0].boss.phases, [phase])
      const roundtrip = await decode(await encode({ ...p, ...imported.stages[0] }))
      assert.deepEqual(roundtrip.boss, imported.stages[0].boss)
    }
    for (const p of invalidActions) {
      const result = api.stage(api.stageJSON(p))
      assert.ok(result.errors.length)
      assert.equal(result.stages.length, 0)
    }
    if (process.argv[3]) {
      const raids = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
      const boss = { id: 'binah-insane-outdoor', enemyActions: [{ time: 5, kind: 'laser', targets: [2, 0] }] }
      const imported = api.stage(JSON.stringify({ boss }), { raids })
      assert.deepEqual(imported.errors, [])
      assert.deepEqual(imported.stages[0].boss.enemyActions, boss.enemyActions)
      assert.equal(imported.stages[0].boss.mechanic, 'binah')
    }
  })
}

if (process.env.BA_COMBAT_FIXTURE && process.argv[3]) {
  test('分享前后四类首领受击、施法中断和伤害回放均一致', async () => {
    const { binah, data } = require(require('node:path').resolve(process.env.BA_COMBAT_FIXTURE))
    const raids = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
    const cases = [
      [
        'binah-insane-outdoor',
        [
          { kind: 'salvo', time: 4 },
          { kind: 'missile', time: 7, targets: [3, 1, 2, 0] },
        ],
      ],
      [
        'hieronymus-insane-urban',
        [
          { kind: 'pulse', time: 8 },
          { kind: 'basic', time: 22, targets: [2] },
        ],
      ],
      ['shirokuro-torment-urban', [{ kind: 'sticky', time: 5, targets: [0] }]],
      ['hod-torment-indoor', [{ kind: 'glory', time: 20, ticks: gloryHits }]],
    ]
    for (const [id, enemyActions] of cases) {
      const { plan, replay } = binah()
      const raid = raids.find((r) => r.boss.id === id)
      assert.ok(raid, id)
      const p = clean({
        ...plan,
        difficulty: raid.difficulty,
        terrain: raid.terrain,
        stage: raid.stage,
        boss: { ...raid.boss, enemyActions },
        seed: 1729,
      })
      const copied = await decode(await encode(p))
      for (const mode of ['sample', 'expected']) {
        const ref = BACombat.simulate(p, replay, data, { mode })
        const actual = BACombat.simulate(copied, replay, data, { mode })
        assert.ok(
          actual.events.some((e) => e.kind === 'incoming'),
          id + ' ' + mode,
        )
        for (const field of [
          'damage',
          'hp',
          'kill',
          'events',
          'students',
          'blockedCasts',
          'interruptedCasts',
        ])
          assert.deepEqual(actual[field], ref[field], id + ' ' + mode + ' ' + field)
        if (id.startsWith('shirokuro') && mode === 'expected') assert.ok(actual.blockedCasts.includes(0))
      }
    }
  })
}
