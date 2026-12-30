'use strict'
// Keep the last Mika EX, add an optional follow-up, or search from the beginning.
// Evaluate each proposal using an independent stream, with no observed HP.
const fs = require('node:fs'),
  path = require('node:path'),
  A = require('node:assert/strict')
const L = require('./model'),
  V = require('./variants'),
  R = require('./records'),
  O = require('./observations')
const out = path.resolve(process.argv[2] || 'results/checked'),
  tries = Number(process.argv[3] || 30000)
A(Number.isInteger(tries) && tries >= 100 && tries <= 1000000)
fs.mkdirSync(out, { recursive: true })
const rows = [
  [
    '样例',
    '方案',
    '固定步数',
    '候选数',
    '假设最短跨槽刻',
    '假设最短同槽刻',
    '保留期望操作',
    '备用操作',
    '期望击杀秒',
    '录像秒',
    '录像末期望剩血',
    '抽样种子',
    '试算数',
    '不晚于录像局数',
    'P05击杀秒',
    '中位击杀秒',
    'P95击杀秒',
    '目标时剩血中位',
    '改用较宽间隔后期望击杀秒',
    '改为估算转场后期望击杀秒',
    '导入文件',
    '技能轴',
  ],
]
const steps = [
  [
    '样例',
    '方案',
    '步',
    '战斗秒',
    '学生',
    '目标',
    '槽',
    '成本',
    '费用前',
    '费用后',
    '之前一张间隔刻',
    '同槽上次使用间隔刻',
    '备用',
  ],
]
const quote = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
const csv = (name, data) => {
  A(data.every((a) => a.length === data[0].length))
  fs.writeFileSync(
    path.join(out, name + '.csv'),
    '\ufeff' + data.map((a) => a.map(quote).join(',')).join('\r\n') + '\r\n',
  )
}
const s = (t) => (t == null ? null : +(t / 30).toFixed(3)),
  round = (v) => +v.toFixed(4)
const wide = { gap: 0.2, draw: 0.4 }
// Restart each run, including after overkill. Identical prefixes then give
// identical outcomes through the prefix, even for different cleanup plans.
// Beyond the divergence, compare distributions, not individual draws.
function paired(b, seed, n) {
  const kills = [],
    hp = []
  let wins = 0
  for (let i = 0; i < n; i++) {
    const r = L.battle(b.p, b.events, false, L.generator((seed + Math.imul(i, 0x9e3779b9)) >>> 0))
    if (r.kill != null) kills.push(r.kill)
    hp.push(r.goalHP)
    if (!r.goalHP) wins++
  }
  const describe = (a) => {
    if (!a.length) return null
    a.sort((x, y) => x - y)
    const q = (p) => a[Math.floor(p * (a.length - 1))]
    return { p05: q(0.05), median: q(0.5), p95: q(0.95) }
  }
  return { wins, kills: describe(kills), goal: describe(hp) }
}
const holdout=process.argv[4]==='yeming'
if(holdout)O.yeming={duration:L.defaults('yeming').goal}
for (const id of holdout?['yeming']:Object.keys(R.swaps)) {
  const base = V.scenarios(L, id).find((q) => q.recommended).c
  const c = { ...base, goal: O[id].duration, trials: 500 }
  const ref = L.compile(c),
    keep = ref.groups.at(-1).cast + 1,
    prefix = ref.ops.slice(0, keep)
  function run(key, label, cfg, n = 0, z) {
    const b = L.compile(cfg)
    if (z) {
      A.equal(b.kill, z.kill)
      A.equal(b.damage, z.damage)
    }
    if (n)
      A.deepEqual(
        b.s.casts.slice(0, n).map((a) => [a.x, a.target, a.t]),
        ref.s.casts.slice(0, n).map((a) => [a.x, a.target, a.t]),
      )
    const seed = 20261229,
      trial = paired(b, seed, tries)
    const name = id + '-' + key + '.json'
    fs.writeFileSync(
      path.join(out, name),
      JSON.stringify({ format: 'binah-lab-4', config: cfg }, null, 2) + '\n',
    )
    const delay = L.compile({ ...cfg, ...wide }),
      auto = L.compile({ ...cfg, phaseMode: 'estimated' })
    rows.push([
      id,
      label,
      n,
      z?.count,
      L.f(cfg.gap),
      L.f(cfg.draw),
      b.ncasts,
      b.s.casts.length - b.ncasts,
      s(b.kill),
      cfg.goal,
      b.goalHP,
      seed,
      tries,
      trial.wins,
      s(trial.kills?.p05),
      s(trial.kills?.median),
      s(trial.kills?.p95),
      trial.goal.median,
      s(delay.kill),
      s(auto.kill),
      name,
      cfg.plan.replace(/\s+/g, ' '),
    ])
    const each = new Map()
    for (const [i, a] of b.s.casts.entries()) {
      const prev = b.s.casts[i - 1]
      steps.push([
        id,
        label,
        i + 1,
        s(a.t),
        b.p.names[a.x],
        a.x >= 4 || (b.p.ui && a.x === 0) ? b.p.names[a.target] : '',
        a.idx + 1,
        a.cost,
        round(a.before),
        round(a.co),
        prev ? a.t - prev.t : null,
        each.has(a.idx) ? a.t - each.get(a.idx) : null,
        +(i >= b.ncasts),
      ])
      each.set(a.idx, a.t)
    }
    console.log(id, label, s(b.kill), trial.wins, tries, s(trial.kills?.median), s(trial.kills?.p95))
  }
  run('ref', '录像复核', c, ref.ops.length)
  const fixed = L.print(c, prefix)
  run('none', '末发后停手', { ...c, plan: fixed }, keep)
  run('maki', '末发后补真纪', { ...c, plan: fixed + ' 真纪' }, keep)
  // Avoid forcing an observed mark from a different rotation onto a search result.
  const research = { ...c, markAt: '' }
  for (const [key, label, src, mode] of [
    ['time', '重排全场', research, 'time'],
    ['steady', '重排全场看目标时限', research, 'steady'],
    ['wide', '留较宽操作间隔', { ...research, ...wide }, 'time'],
  ]) {
    const z = L.search(src, 54, () => {}, [], mode, true)
    run(key, label, { ...src, plan: z.plan }, 0, z)
  }
  csv('candidates', rows)
  csv('steps', steps)
}
