'use strict'
const { mikaCalendar } = require('./mika')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
const sec = (t) => (t == null ? null : +(t / 30).toFixed(3))
const tick = (s) => Math.round(s * 30)
const data = {
  field: { ex: [871, 1591, 1900] },
  wild: { ex: [917, 1638, 1900] },
  snow: { ex: [923, 1643, 1900] },
  hestia: { ex: [942, 1605, 1900], moves: [[2190, 2271, 3]] },
  city: { ex: [1115, 1709, 1917, 2511], start: 134, moves: [[2244, 2289, 3]] },
  jp: { ex: [1015, 1621, 1907, 2494], start: 134, moves: [[2070, 2130, 3]] },
  auto: {
    ex: [1125, 2505, 3475],
    moves: [
      [2100, 2445, 2],
      [3270, 3330, 3],
    ],
  },
}
const run = (id, options = {}) => mikaCalendar({ start: 125, limit: 5400, ...data[id], ...options })
const steady = mikaCalendar({ start: 125, limit: 5400 })
assert.equal(steady.attacks[5].t - steady.attacks[0].t, 512)
assert.equal(steady.skills[1].t - steady.skills[0].t, 512)
assert.equal(steady.skills[0].t, 481)
assert.equal(steady.attacks[8].t, 873)
assert.equal(steady.attacks[9].t, 945)
assert.equal(mikaCalendar({ start: 125, limit: 1000, allowNs: false }).attacks[5].t - 145, 422)
assert.equal(mikaCalendar({ start: 125, limit: 1000, ex: [145] }).interrupts[0].count, 0)
assert.equal(mikaCalendar({ start: 125, limit: 1000, ex: [146] }).interrupts[0].count, 1)
assert.equal(mikaCalendar({ start: 125, limit: 1000, ex: [438] }).skills[0].t, 438 + 177)
assert.equal(mikaCalendar({ start: 125, limit: 1000, ex: [580] }).attacks[5].t, 580 + 177 + 20)
assert.equal(
  mikaCalendar({ start: 125, limit: 1000, ex: [580], restartReload: true }).attacks[5].t,
  580 + 177 + 66 + 20,
)
assert.equal(run('field').skills[2].meteor, 1904)
assert.equal(run('field', { meteorCommit: 68 }).skills[2].meteor, null)
assert.equal(run('wild').skills[2].meteor, 1883)
assert.equal(run('hestia').skills[2].meteor, 1918)
assert.equal(1732105 - 1446792, 282989 + 2324)
function write(name, rows) {
  const s = [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).join(','))].join('\n') + '\n'
  fs.writeFileSync(path.join(__dirname, name + '.csv'), s)
}
const records = [],
  scan = [],
  all = []
for (const [id, c] of Object.entries(data)) {
  const q = run(id)
  const x = q.interrupts.filter((e) => e.kind === 'ex')
  const ns = q.skills[2]
  records.push({
    id,
    ex1: sec(x[0].from),
    ex2: sec(x[1].from),
    ex3: sec(x[2].from),
    count1: x[0].count,
    count2: x[1].count,
    AA9: sec(q.attacks[8].t),
    AA15: sec(q.attacks[14].t),
    NS1: sec(q.skills[0].t),
    NS2: sec(q.skills[1].t),
    NS3: sec(ns.t),
    lead: sec(ns.t - x[1].to),
    a: sec(ns.pieces[0]),
    b: sec(ns.pieces[1]),
    c: sec(ns.pieces[2]),
    meteor: sec(ns.meteor),
  })
  for (const a of q.attacks)
    all.push({ id, kind: 'AA', serial: a.count, time: sec(a.t), cut: sec(a.cutAt), projectileCount: a.n })
  for (const a of q.skills) {
    all.push({
      id,
      kind: 'NS',
      serial: a.serial,
      time: sec(a.t),
      cut: sec(a.cutAt),
      projectileCount: a.pieces.filter((t) => t != null).length,
    })
    if (a.meteor != null)
      all.push({ id, kind: 'meteor', serial: a.serial, time: sec(a.meteor), cut: null, projectileCount: 1 })
  }
  for (const a of q.reloads)
    all.push({ id, kind: 'reload', serial: null, time: sec(a.t), cut: sec(a.cutAt), projectileCount: 0 })
  for (let i = 0; i < 2; i++)
    for (let d = -15; d <= 15; d++) {
      const ex = c.ex.slice()
      ex[i] += d
      const v = run(id, { ex })
      const xx = v.interrupts.filter((e) => e.kind === 'ex')
      scan.push({
        id,
        step: i + 1,
        delta: d,
        t: sec(ex[i]),
        count1: xx[0].count,
        count2: xx[1].count,
        ns2: sec(v.skills[1].t),
        ns3: sec(v.skills[2].t),
        meteor: sec(v.skills[2].meteor),
      })
    }
}
all.sort((a, b) => a.id.localeCompare(b.id) || a.time - b.time)
write('predicted', records)
write('events', all)
write('timing', scan)
console.table(records)
// Assumes AA and NS starts above. The wild upper bound comes from a
// coarsely read post-impact HP sample, not a separated meteor popup.
const field = run('field').skills[2].t,
  wild = run('wild').skills[2].t
const candidate = []
for (let lag = 1; lag < 90; lag++) {
  if (field + lag > tick(63.334) && field + lag <= tick(63.8) && wild + lag <= tick(62.867))
    candidate.push(lag)
}
assert.deepEqual(candidate, [65, 66, 67, 68, 69, 70, 71])
console.log('Compatible meteor lags, conditional on the estimated two NS starts', candidate)
