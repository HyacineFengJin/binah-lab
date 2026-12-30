'use strict'
// Usage: node cli.cjs city [time|steady] [fixed-prefix-count]
// Or:    node cli.cjs exported-plan.json [time|steady] [fixed-prefix-count]
const fs = require('node:fs')
const L = require('./model')
const { auditHand } = require('./evidence')
const records = {...require('./observations.json'),...require('./holdout.json').observations}
function run() {
  const [id = 'field', mode = 'replay', pin = '0'] = process.argv.slice(2)
  if (!['replay', 'time', 'steady'].includes(mode)) throw Error('可用 replay、time 或 steady。')
  let c
  if (Object.hasOwn(L.reference, id)) c = L.defaults(id)
  else {
    const z = JSON.parse(fs.readFileSync(id, 'utf8'))
    if (z.format !== 'binah-lab-4' || !z.config || !Object.hasOwn(L.reference, z.config.id))
      throw Error('请输入样例名或从页面导出的 JSON 文件。')
    c = { ...L.defaults(z.config.id), ...z.config }
  }
  if (!Number.isInteger(c.trials) || c.trials < 1 || c.trials > 5000)
    throw Error('试算次数需在 1–5000 之间。')
  let ops = L.parse(c),
    n = Number(pin)
  if (!Number.isInteger(n) || n < 0 || n > ops.length) throw Error('保留步数超出范围。')
  let info = null
  if (mode !== 'replay') {
    info = L.search(c, 54, () => {}, ops.slice(0, n), mode, true)
    c = { ...c, plan: info.plan }
  }
  const b = L.compile(c),
    q = L.trials(c),
    o = records[c.id],
    a = o ? auditHand(L, b, o) : null
  const result = {
    name: c.id,
    students: b.p.names,
    mode,
    examined: info?.count,
    plan: c.plan,
    expectedKillSeconds: b.kill === null ? null : b.kill / 30,
    damage: b.damage,
    remainingHP: b.hp,
    byStudent: b.totals,
    goal: Math.min(c.goal, c.time),
    wins: q.wins,
    trials: q.count,
    matchingHandSamples: a ? [a.passed, a.total] : null,
    actions: b.s.casts.map((e, i) => ({
      step: i + 1,
      sec: e.t / 30,
      student: b.p.names[e.x],
      target: e.x >= 4 || (e.x === 0 && b.p.ui) ? b.p.names[e.target] : null,
      before: e.before,
      cost: e.cost,
      after: e.co,
      backup: i >= b.ncasts,
    })),
  }
  console.log(JSON.stringify(result, null, 2))
}
try {
  run()
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
