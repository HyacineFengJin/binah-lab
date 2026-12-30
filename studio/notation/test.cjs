'use strict'

// Standalone fixtures. No browser, game data or network required.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { parse, format, guide } = require('./notation.js')
function frozen(v) {
  if (v && typeof v === 'object') {
    Object.values(v).forEach(frozen)
    Object.freeze(v)
  }
  return v
}
const data = frozen({
  students: [
    { id: 10, cn: '忧', en: 'Ui', jp: 'ウイ', aliases: ['古关忧', '小忧', '憂', '忧忧'] },
    { id: 11, cn: '未花', en: 'Mika', jp: 'ミカ', aliases: ['公主', '圣园米卡', 'Misono Mika'] },
    { id: 12, cn: '茜', en: 'Akane', jp: 'アカネ', aliases: ['朱音'] },
    { id: 13, cn: '真纪', en: 'Maki', jp: 'マキ', aliases: ['真紀', '画家'] },
    { id: 14, cn: '亚子', en: 'Ako', jp: 'アコ', aliases: ['亞子'] },
    { id: 15, cn: '日鞠', en: 'Himari', jp: 'ヒマリ', aliases: ['阳葵', '陽葵', '轮椅'] },
    { id: 16, cn: '忧（泳装）', en: 'Ui (Swimsuit)', aliases: ['水忧', 'S.Ui', 'Ui'] },
    { id: 17, cn: '星野（武装·盾）', en: 'Hoshino (Armed)', aliases: ['战星野', '盾叔'] },
    { id: 18, cn: '星野（武装·炮）', en: 'Hoshino (Armed)', aliases: ['战星野', '炮叔'] },
    { id: 19, cn: '白子＊恐怖', en: 'Shiroko*Terror', aliases: ['黑子'] },
  ],
})
const team = (...ids) => ids.map((id) => (id == null ? null : { id, ex: 5 }))
const plan = frozen({
  title: '六人练习',
  stage: '比纳',
  terrain: 'urban',
  difficulty: 'INSANE',
  duration: 180,
  team: team(10, 11, 12, 13, 14, 15),
  deck: [0, 2, 1, 4, 5, 3],
  steps: [{ actor: 0, minCost: 3, target: 1, note: '给未花' }, { actor: 1, cost: 3 }, { actor: 5 }],
})
const second = frozen({ ...plan, team: team(10, 16, 17, 18, 19, null), steps: [] })
function read(source, p = plan, d = data) {
  const parsed = parse(source, p, d)
  assert.deepEqual(parsed.errors, [], JSON.stringify({ source, errors: parsed.errors }))
  return parsed.steps
}
function fails(source, pattern, p = plan, line = 1) {
  const parsed = parse(source, p, data)
  assert.deepEqual(parsed.steps, [], source)
  assert.equal(parsed.errors[0]?.line, line, source)
  assert.match(parsed.errors[0].message, pattern)
}
const cast = (...actors) => actors.map((actor) => ({ actor }))

// Legacy syntax, adjacent names, arrows and full-width punctuation.
assert.deepEqual(read('忧@3 日鞠:26.0 未花>真纪/亚子>未花'), [
  { actor: 0, minCost: 3 },
  { actor: 5, time: 26 },
  { actor: 1, target: 3 },
  { actor: 4, target: 1 },
])
assert.deepEqual(read('１、憂＠３，陽葵：２６．０\r\n２）亞子＞ミカ ＃ 备注\r\n\t真紀'), [
  { actor: 0, minCost: 3 },
  { actor: 5, time: 26 },
  { actor: 4, target: 1 },
  { actor: 3 },
])
assert.deepEqual(read('Ui -> 公主 → 朱音 => 画家 ⇒ アコ ➜ HIMARI'), cast(0, 1, 2, 3, 4, 5))
assert.deepEqual(read('忧 ➡️ 未花。亚子'), cast(0, 1, 4))
assert.deepEqual(read('小忧Misono Mika茜真纪|亞子、轮椅'), cast(0, 1, 2, 3, 4, 5))
assert.deepEqual(read('忧 忧 忧忧'), cast(0, 0, 0))
assert.deepEqual(read('1号位给2号位 $5 > $1'), [
  { actor: 0, target: 1 },
  { actor: 4, target: 0 },
])

// Prefixes, elapsed seconds, countdown, relative and cost guards.
assert.deepEqual(read('9.5c 未花 9費茜 3.5 COST 日鞠 C=2 朱音 .5cMika'), [
  { actor: 1, minCost: 9.5 },
  { actor: 2, minCost: 9 },
  { actor: 5, minCost: 3.5 },
  { actor: 2, minCost: 2 },
  { actor: 1, minCost: 0.5 },
])
for (const text of [
  '02:03.4',
  '剩余时间 2分03.4秒',
  '倒计时=123.4s',
  '还剩 123.4 秒',
  '[２：０３．４]',
  '（2:03.4）',
]) {
  assert.deepEqual(read(text + ' 9.5c 亚子给公主'), [{ actor: 4, target: 1, time: 56.6, minCost: 9.5 }])
}
for (const text of ['t=1:00.25', '60.25秒', '经过60.25s', 'T=60.25']) {
  assert.deepEqual(read(text + ' Ui'), [{ actor: 0, time: 60.25 }])
}
assert.deepEqual(read('剩2分钟 未花 等待3秒后 亚子 再等0.25 日鞠'), [
  { actor: 1, time: 60 },
  { actor: 4, wait: 3 },
  { actor: 5, wait: 0.25 },
])
assert.deepEqual(read('t=29.1 9.5c 未花 +0.3 !3 ~2.5 ^10 [打断前 0.2 秒 #1]'), [
  {
    actor: 1,
    time: 29.1,
    minCost: 9.5,
    wait: 0.3,
    cost: 3,
    delay: 2.5,
    duration: 10,
    note: '打断前 0.2 秒 #1',
  },
])
assert.deepEqual(read('未花(9.5c)【备注中有 # 和 →】 # 这里忽略'), [
  { actor: 1, minCost: 9.5, note: '备注中有 # 和 →' },
])
assert.deepEqual(read('亚子:0@0+0!0~0^0>忧 []'), [
  { actor: 4, target: 0, time: 0, minCost: 0, wait: 0, cost: 0, delay: 0, duration: 0, note: '' },
])
assert.deepEqual(read('亚子<忧>未花&茜 锁定 日鞠复制自未花 解锁'), [
  { actor: 4, source: 0, target: 1, target2: 2, lock: true },
  { actor: 5, source: 1, lock: false },
])
fails('未花 锁定 解锁', /锁定状态.*两次/)
fails('亚子>未花&', /第二目标/)
fails('日鞠复制自', /副本来源/)
assert.deepEqual(read('未花 形态0 未花 形態=2 未花 form=3'), [
  { actor: 1, form: 0 },
  { actor: 1, form: 2 },
  { actor: 1, form: 3 },
])
fails('未花 形态4', /技能形态/)
fails('未花 形态0.5', /整数/)

// Longest costume matches, exact name over another member's alias, ambiguity.
assert.deepEqual(
  read('Ui Ui (Swimsuit) 忧（泳装） S.Ui 盾叔 炮叔 黑子 Shiroko*Terror', second),
  cast(0, 1, 1, 1, 2, 3, 4, 4),
)
assert.deepEqual(read('星野（武装·盾）>星野（武装·炮） $5*2', second), [{ actor: 2, target: 3 }, ...cast(4, 4)])
fails('战星野', /\$3.*\$4/, second)
fails('Ui>Hoshino (Armed)', /\$3.*\$4/, second)
fails('水忧', /本队未识别/)
fails('Ui > $6', /号位没有学生/, second)
fails('Ui >', /施放目标/)
fails('Ui>公主>真纪', /指定目标.*两次/)

// Nested groups, bounds and input errors should never partially replace the plan.
assert.deepEqual(read('（忧@3 # 第一轮\n  (茜 未花)×2\n） 重复×2'), [
  { actor: 0, minCost: 3 },
  ...cast(2, 1, 2, 1),
  { actor: 0, minCost: 3 },
  ...cast(2, 1, 2, 1),
])
assert.deepEqual(read('茜x2 未花重复2次 真纪*2'), cast(2, 2, 1, 1, 3, 3))
const copies = read('(忧 茜 未花)×80')
assert.equal(copies.length, 240)
assert.notEqual(copies[0], copies[3])
fails('未花 (忧 茜 未花)×80', /240/)
fails('(茜×240)×240', /240/)
fails('茜×3000000000', /240/)
fails('茜×0', /整数/)
fails('茜×2.5', /整数/)
fails('茜×', /整数/)
fails('(\n 未花 ', /左括号/)
fails('未花)', /右括号/)
fails('()×2', /至少一步/)
const capSteps = [{ actor: 1, minCost: 10.5, cost: 11 }, { actor: 0, minCost: 11, cost: 10.5 }]
assert.deepEqual(read('10.5C 未花!11 忧@11!10.5'), capSteps)
assert.deepEqual(read(format({ ...plan, steps: capSteps }, data)), capSteps)
fails('未花\n # 注释\n 未花@11.01', /最低费用.*11/, plan, 3)
fails('11.1费 未花', /最低费用.*11/)
fails('未花!11.01', /实付费用.*11/)
fails('9C 未花@5', /两次/)
fails('99:10 未花', /倒计时/)
fails('01:62 未花', /小于 60/)
fails('未花!99', /实付费用/)
fails('未花+1801', /等待时间/)
fails('未花:1801', /经过时间/)
fails('未花^1801', /效果时长/)
fails('未花~-1', /有效数字/)
fails('未花[未结束', /右括号/)
fails('茜[' + '记'.repeat(161) + ']', /备注/)
assert.equal(read('茜[' + '🌟'.repeat(160) + ']')[0].note, '🌟'.repeat(160))
fails('未花\n不在队伍\n日鞠', /未识别/, plan, 2)
fails('未花', /选择队伍/, { ...plan, team: [] })
fails('未花'.repeat(140000), /过长/)
assert.equal(parse('不认识\n'.repeat(40), plan, data).errors.length, 24)
assert.equal(parse(' # 没有步骤', plan, data).warnings.length, 1)
assert.equal(parse('日鞠:25\n亚子:23', plan, data).warnings[0].line, 2)
assert.equal(parse('日鞠:185', plan, data).warnings.length, 1)
assert.equal(parse('(日鞠:15 未花)×2', plan, data).warnings.length, 1)

// Exact semantic round trips. key is view state. null is the absence of a guard.
for (const p of [plan, { ...second, steps: cast(0, 1, 2, 3, 4) }]) {
  assert.deepEqual(read(format(p, data), p), p.steps)
}
const unusual = {
  ...plan,
  team: [{ id: -1, name: 'A>星' }, { id: -2, name: '甲' }, { id: -3, name: '甲' }, null, null, null],
  steps: [{ actor: 0, target: 2, cost: 0, note: '前[后] #\t\t\\]\0\n\r\\0\\n\\' }, ...cast(1, 2)],
}
assert.deepEqual(read(format(unusual, data), unusual), unusual.steps)
const custom = {
  ...plan,
  team: ['A', 'A 形态1', 'A 锁定', 'A 解锁', 'S', '秒'].map((name, i) => ({ name, id: -1 - i })),
  steps: [{ actor: 0, form: 1 }, { actor: 0, lock: true }, { actor: 0, lock: false }, ...cast(1, 2, 3, 4, 5)],
}
assert.deepEqual(read(format(custom, data), custom), custom.steps)
const customGuide = guide(custom, { rows: custom.steps.map((_, t) => ({ t, valid: true })) }, data)
assert.deepEqual(
  read(customGuide, custom),
  custom.steps.map((step, time) => ({ ...step, time })),
)
assert.equal(format({ ...plan, steps: [{ actor: 0, key: 'abc', target: null, time: null }] }, data), '忧')
let seed = 100
const next = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed % n
}
for (let k = 0; k < 120; k++) {
  const steps = Array.from({ length: 1 + next(20) }, () => {
    const step = {
      actor: next(6),
      target: next(6),
      time: next(180000) / 1000,
      minCost: next(111) / 10,
      cost: next(12),
    }
    if (next(3)) step.wait = next(1800)
    if (next(3)) step.duration = 1e-7
    if (next(3)) step.delay = Number.MIN_VALUE
    if (next(3)) step.lock = !!next(2)
    if (next(3)) step.target2 = next(6)
    if (next(3)) step.source = next(6)
    if (next(3)) step.form = next(4)
    if (next(3)) step.note = ['[9.5C]', '', '开大\\等\n第二次', 'ヒマリ #1', '（AB）×5', '\t→🌟  '][next(6)]
    return step
  })
  const p = { ...plan, steps }
  assert.deepEqual(read(format(p, data), p), steps)
}

// Guide includes card order and invalid rows and can be pasted as observed timings.
const replay = frozen({
  rows: [
    { t: 26.45, valid: true, source: 0, target: 1, before: 9.5, after: 6.5, next: 4, slot: 0 },
    { t: 29.001, valid: true, target: -1, before: 7.5123, after: 4.5123, next: 5, slot: 2 },
    { t: 32, valid: false, reason: '手里没有这张牌' },
  ],
})
const copy = guide(plan, replay, data)
assert.match(copy, /起手 忧 · 茜 · 未花/)
assert.match(copy, /待补 亚子 · 日鞠 · 真纪/)
assert.match(copy, /02:33\.55 +忧>未花.*9.5→6.5C.*左补亚子/)
assert.match(copy, /02:30\.999 +未花!3.*右补日鞠/)
assert.match(copy, /⚠ 手里没有这张牌/)
assert.match(copy, /> 给谁.*! 实付费用/)
assert.deepEqual(read(copy), [
  { actor: 0, target: 1, time: 26.45, note: '给未花' },
  { actor: 1, cost: 3, time: 29.001 },
  { actor: 5 },
])
assert.deepEqual(read(guide(plan, null, data)), plan.steps)
// Every possible frame in the longest stage must still fall on the same
// 30 Hz tick after exporting a wall-clock cue and pasting it back.
for (let start = 0; start <= 1800 * 30; start += 240) {
  const rows = Array.from({ length: Math.min(240, 1800 * 30 - start + 1) }, (_, i) => ({
    t: (start + i) / 30,
    valid: true,
    before: 5,
    after: 2,
  }))
  const p = { ...plan, duration: 1800, steps: rows.map(() => ({ actor: 1 })) }
  const restored = read(guide(p, { rows }, data), p)
  assert.equal(restored.length, rows.length)
  restored.forEach((step, i) => assert.equal(Math.ceil(step.time * 30 - 0.00004) + 0, start + i))
}
globalThis.BAData = data
assert.deepEqual(globalThis.BAText.parse(globalThis.BAText.format(plan), plan).steps, plan.steps)
delete globalThis.BAData
console.log('文字轴、回放指南和 120 份随机往返测试通过。')

// Optionally check every alias against a generated catalog file.
if (process.argv[2]) {
  const students = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  let checked = 0
  for (const student of students) {
    const p = { ...plan, team: team(student.id, null, null, null, null, null), steps: cast(0) }
    for (const name of [student.cn, student.en, student.jp, ...student.aliases]) {
      if (!name) continue
      const examples = [name, '02:30 ' + name, '9.5C ' + name, '$1@3 ' + name, '$1:25 ' + name, '$1>' + name]
      assert.deepEqual(
        read(examples.join('\n'), p, { students }),
        [
          { actor: 0 },
          { actor: 0, time: 30 },
          { actor: 0, minCost: 9.5 },
          { actor: 0, minCost: 3 },
          { actor: 0 },
          { actor: 0, time: 25 },
          { actor: 0 },
          { actor: 0, target: 0 },
        ],
        name,
      )
      checked++
    }
    assert.deepEqual(read(format(p, { students }), p, { students }), p.steps, student.cn)
  }
  console.log(students.length + ' 名学生共 ' + checked + ' 个名称与别名通过。')

  // Optional integration with the legacy Binah examples and the current engine.
  if (process.argv[5]) {
    const { resolve } = require('node:path')
    const db = { students, rules: JSON.parse(readFileSync(process.argv[3], 'utf8')) }
    const engine = require(resolve(process.argv[4]))
    const old = require(resolve(process.argv[5]))
    let count = 0
    const ids = Object.keys(old.reference)
    for (const id of ids) {
      const config = old.defaults(id)
      const ops = old.parse(config)
      const team = old.places[config.team].map((name) => {
        const student = students.find((s) => s.cn === name || s.aliases.includes(name))
        assert.ok(student, name)
        return engine.defaultMember(student.id)
      })
      const deck = [...new Set([...ops.map((op) => op.x), 0, 1, 2, 3, 4, 5])]
      const p = { ...plan, title: id, duration: config.time, team, deck }
      p.steps = read(config.plan, p, db)
      assert.equal(p.steps.length, ops.length, id)
      p.steps.forEach((step, i) => {
        const op = ops[i]
        assert.deepEqual(
          [step.actor, step.target ?? 1, step.minCost ?? 0, old.f(step.time ?? 0)],
          [op.x, op.target, op.w, op.t],
          id + ' #' + i,
        )
      })
      const replay = engine.run(p, db)
      assert.deepEqual(replay.errors, [], id)
      const steps = read(guide(p, replay, db), p, db)
      const second = engine.run({ ...p, steps }, db)
      assert.equal(second.rows.length, replay.rows.length, id)
      replay.rows.forEach((row, i) => {
        for (const key of [
          'actor',
          'target',
          'source',
          'slot',
          'next',
          'before',
          'after',
          'cost',
          't',
          'valid',
        ]) {
          assert.equal(second.rows[i][key], row[key], id + ' #' + i + ' ' + key)
        }
      })
      count += ops.length
    }
    console.log(ids.length + ' 条参考轴共 ' + count + ' 步，在新引擎导出指南、重新导入后逐步一致。')
  }
}
