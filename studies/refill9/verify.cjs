'use strict'
// Regenerate from just the frozen files, then verify the central conclusions
// using a reverse-time constraint pass and a forward integer cost grid.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')
const assert = require('node:assert/strict')
const file = (name) => path.join(__dirname, name)
const source = require('./data.json').source
const digest = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
assert.equal(source['model.js'], digest(file('engine.cjs')))
const scratch = fs.mkdtempSync(file('.recheck-'))
try {
  const input = [
    'engine.cjs',
    'data.json',
    'windows.cjs',
    'study.cjs',
    'clock.cjs',
    'timeline.cjs',
    'intervals.cjs',
  ]
  for (const item of input) fs.copyFileSync(file(item), path.join(scratch, item))
  execFileSync(process.execPath, ['study.cjs'], { cwd: scratch, stdio: ['ignore', 'ignore', 'inherit'] })
  const files = fs.readdirSync(scratch).filter((n) => n.endsWith('.csv'))
  assert.equal(files.length, 19)
  // The published archive contains the chart generator and its source tables.
  if (fs.existsSync(file('timing.svg'))) files.push('timing.svg')
  for (const name of files) assert.equal(digest(file(name)), digest(path.join(scratch, name)), name)
  console.log(files.length + ' 个文件已独立重算，字节一致。')
} finally {
  fs.rmSync(scratch, { recursive: true, force: true })
}
// Output tables here quote every field, contain no embedded newlines,
// and use CRLF/BOM. Do not use the parser on arbitrary CSV files.
function load(fileName) {
  const lines = fs
    .readFileSync(file(fileName + '.csv'), 'utf8')
    .slice(1)
    .trimEnd()
    .split('\r\n')
  const parse = (line) =>
    Array.from(line.matchAll(/"((?:""|[^"])*)"(?:,|$)/g), (m) => m[1].replaceAll('""', '"'))
  const keys = parse(lines.shift())
  return lines.map((line) => {
    const cells = parse(line)
    assert.equal(cells.length, keys.length)
    return Object.fromEntries(keys.map((k, j) => [k, cells[j]]))
  })
}
const windows = load('windows'),
  activity = load('logic'),
  charges = load('charge')
assert.equal(windows.length, 50)
assert.equal(charges.length, 331)
assert.equal(charges.filter((r) => +r.用于反推).length, 318)
const tick = (t) => Math.round(t * 30)
const ids = [...new Set(windows.map((r) => r.样例))]
for (const row of activity) {
  const g = +row.全局最小间隔刻,
    pad = +row.各端点放宽刻
  for (const id of ids) {
    const seq = windows
      .filter((r) => r.样例 === id && !['遮费', '约读', '遮时'].includes(r.扣费依据))
      .reverse()
    let limit = -1
    for (let d = 45; d >= 0; d--) {
      const t = [Infinity, Infinity, Infinity, Infinity]
      let prev = Infinity
      const ok = seq.every((r) => {
        const k = Math.min(tick(r.首次已扣战斗秒) + pad, prev - g, t[r.槽] - d)
        t[r.槽] = prev = k
        return k > tick(r.最后扣前战斗秒) - pad
      })
      if (ok) {
        limit = d
        break
      }
    }
    assert.equal(limit, +row[id], id)
  }
  assert.equal(Math.min(...ids.map((id) => +row[id])), +row.共同最大同槽锁刻)
}
assert.equal(+activity.find((r) => +r.各端点放宽刻 === 0 && +r.全局最小间隔刻 === 1).共同最大同槽锁刻, 6)
for (const c of load('clock')) {
  const subset = charges.filter((r) => r.样例 === c.样例 && +r.用于反推)
  const q = Math.round(c.回费率 * 1e6),
    pad = +c.端点放宽刻
  const valid = []
  for (let start = 0; start <= 90; start++) {
    if (
      subset.every((r) => {
        for (let j = -pad; j <= pad; j++) {
          const n = Math.floor(((+r.战斗刻 + j - start) * q) / 30000000)
          if (n === +r.按观测累计所得整数) return true
        }
        return false
      })
    )
      valid.push(start)
  }
  assert.equal(valid.join('/'), c.可容整数偏移刻, c.样例)
}
const base = load('summary')
assert.equal(base.length, 12)
for (const r of base) {
  assert.equal(+r.全扫描末发最早变化刻, 0)
  assert.equal(+r.全扫描末发最晚变化刻, 0)
}
const ranges = load('intervals')
for (const r of ranges) {
  assert.ok(+r.加同槽约束后相容数 > 0)
  assert.ok(+r.最早击杀秒 <= +r.最晚击杀秒)
  assert.equal(+r.录像终点内击杀数, 0)
}
const scenario = (key, pad = 0, d = 0) =>
  ranges.find((r) => r.方案 === key && +r.各端点放宽刻 === pad && +r.同槽锁刻 === d)
assert.equal(+scenario('fieldAlt').最少余血, 107914)
assert.equal(+scenario('fieldReview').最少余血, 242528)
assert.equal(+scenario('fieldReview', 1).加同槽约束后相容数, 720)
assert.equal(+scenario('fieldReview', 0, 6).加同槽约束后相容数, 2)
for (const [id, expected] of Object.entries({ snow: 3, hestia: 144, yumi: 3456 })) {
  const match = ranges.find((r) => r.样例 === id && +r.各端点放宽刻 === 0 && +r.同槽锁刻 === 0)
  assert.equal(+match.加同槽约束后相容数, expected, id)
}
const city = load('visual').filter((r) => r.样本 === 'city7+11' && r.度量 === 'show')
assert.equal(+city.find((r) => +r.区间相交).各端点放宽刻, 6)
console.log('逆序支付约束、整数费条、视觉时长、击杀范围和末发测试通过。')
