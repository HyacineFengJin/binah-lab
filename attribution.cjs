'use strict'
// Average marginal contribution over all orders of configuration changes.
// Combinations describe model sensitivity, not causal effects in the game.
const fs = require('node:fs'),
  path = require('node:path'),
  A = require('node:assert/strict')
const L = require('./model'),
  V = require('./variants'),
  M = require('./microscope'),
  O = require('./observations')
const out = path.resolve(process.argv[2] || 'results/factors')
fs.mkdirSync(out, { recursive: true })
const summary = [
  [
    '样例',
    '比较终点',
    '因素包',
    '字段',
    '边际次数',
    '结算余血平均减少',
    '按末段时刻余血平均减少',
    '尾击之前余血平均减少',
    '击杀秒平均提前',
    '击杀秒最少提前',
    '击杀秒最多提前',
    '单改该项秒提前',
    '只移除此项秒损失',
    '结算余血最小减少',
    '结算余血最大减少',
    '末段出现在结算之后的组合数',
  ],
]
const cases = [
  [
    '样例',
    '比较终点',
    '组合序号',
    '采用的因素',
    '录像秒',
    '末次未花扣费秒',
    '末发尾击秒',
    '未花尾击前HP',
    '该刻后HP',
    '结算HP',
    '击杀秒',
    '末发尾击是否晚于结算',
    '未花命中数',
    '状态齐全段数',
  ],
]
const browser = {}
const cols = [
  [
    '样例',
    '比较终点',
    '切换字段组数',
    '组合数',
    '排列数',
    '结算余血减少',
    '尾击时刻余血减少',
    '尾击前余血减少',
    '击杀提前秒',
    '末发落点在结算之后组合数',
  ],
]
const fact = (n) => (n > 0 ? n * fact(n - 1) : 1)
const s = (t) => +(t / 30).toFixed(3),
  fix = (v) => +v.toFixed(4)
const quote = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
const csv = (k, data) => {
  A(data.every((r) => r.length === data[0].length))
  fs.writeFileSync(
    path.join(out, k + '.csv'),
    '\ufeff' + data.map((a) => a.map(quote).join(',')).join('\r\n') + '\r\n',
  )
}
for (const id of ['field', 'city']) {
  const old = L.defaults(id),
    opts = V.scenarios(L, id),
    o = O[id],
    clock = L.f(o.duration)
  for (const { name, c } of opts.filter(
    (q) => q.recommended || ['试专三 T877', '逐枪和两次实读标记'].includes(q.name),
  )) {
    const changes = Object.keys(c).filter((k) => JSON.stringify(c[k]) !== JSON.stringify(old[k]))
    const fields = [
      ['操作时刻', ['plan']],
      ['开费和回费', ['rate', 'open']],
      ['操作间隔', ['gap']],
      ['补牌等待', ['draw']],
      ['标记时刻', ['firstMark', 'markAt']],
      ['辅助延迟', ['himariLag', 'akoLag', 'akaneLag']],
      ['未花段距', ['cadence']],
      ['普攻与普通技能', ['mikaMotion', 'meteorTicks', 'entryTicks', 'restartTicks']],
      ['攻击与装备等面板', ['gear', 'atk', 'panelStats', 'critBase']],
      ['后援转移攻击', ['support']],
    ]
      .map(([label, list]) => [label, list.filter((k) => changes.includes(k))])
      .filter(([, ks]) => ks.length)
    A.deepEqual(fields.flatMap((a) => a[1]).sort(), changes.sort())
    const n = fields.length,
      max = 1 << n
    const log = []
    for (let mask = 0; mask < max; mask++) {
      const selected = fields.filter((g, i) => mask & (1 << i)),
        test = { ...old }
      for (const [, keys] of selected) for (const k of keys) test[k] = c[k]
      if (mask === max - 1) A.deepEqual(test, c)
      const r = L.compile(test),
        g = r.groups.at(-1),
        t = g.tail?.t
      A(t != null && r.kill != null)
      const last = r.line.findLast((e) => e.kind === 'mika' && e.part === 11)
      const before = last.h + last.d,
        after = M.diagnosticHP(r, t),
        rem = M.diagnosticHP(r, clock)
      const full = r.groups.reduce((s, g) => s + g.full, 0),
        shots = r.groups.reduce((s, g) => s + g.count, 0)
      A.equal(shots, id === 'field' ? 33 : 44)
      log.push({ mask, size: selected.length, vals: [rem, after, before, r.kill / 30], late: t > clock })
      cases.push([
        id,
        name,
        mask,
        selected.map((v) => v[0]).join(' / '),
        o.duration,
        s(g.t),
        s(t),
        before,
        after,
        rem,
        s(r.kill),
        +(t > clock),
        shots,
        full,
      ])
    }
    const diff = (a, b) => a.vals.map((x, k) => x - b.vals[k])
    const total = diff(log[0], log.at(-1)),
      acc = total.map(() => 0),
      late = log.filter((r) => r.late).length
    cols.push([id, name, n, max, fact(n), ...total.map(fix), late])
    const file = { name, size: max, late, delta: fix(total[3]), fields: [] }
    ;(browser[id] ??= []).push(file)
    for (const [i, [label, keys]] of fields.entries()) {
      const mask = 1 << i
      const add = log
        .filter((a) => !(a.mask & mask))
        .map((a) => ({
          weight: (fact(a.size) * fact(n - 1 - a.size)) / fact(n),
          v: diff(a, log[a.mask | mask]),
        }))
      const marginal = total.map((_, j) => add.reduce((x, a) => x + a.v[j] * a.weight, 0))
      marginal.forEach((m, j) => {
        acc[j] += m
      })
      const span = (j) => [Math.min(...add.map((a) => a.v[j])), Math.max(...add.map((a) => a.v[j]))]
      file.fields.push({
        label,
        keys,
        reduced: Math.round(marginal[1]),
        mean: fix(marginal[3]),
        bounds: span(3).map(fix),
      })
      summary.push([
        id,
        name,
        label,
        keys.join('/'),
        add.length,
        ...marginal.map(fix),
        ...span(3).map(fix),
        fix(diff(log[0], log[mask])[3]),
        fix(diff(log[max - 1 - mask], log.at(-1))[3]),
        ...span(0),
        late,
      ])
    }
    A(total.every((x, j) => Math.abs(x - acc[j]) < 1e-5))
    console.log(id, name, max, late, total.map(fix))
  }
}
csv('summary', summary)
csv('cases', cases)
csv('check', cols)

fs.writeFileSync(path.join(__dirname, 'factors.json'), JSON.stringify(browser) + '\n')
