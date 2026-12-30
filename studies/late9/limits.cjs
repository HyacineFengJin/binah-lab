/*
 * Upper bounds at adjacent observed times, for the frozen v08 event calendar.
 * For any hit, the event coefficient when every shot lands and crits with
 * stability at its upper endpoint is (scale + segments * bonus) * base * cm.
 * Because the Mika multiplier uses current HP, iterate the upper-bound path.
 * Losing one HP at the start can reduce a hit by at most one HP, since all
 * unscaled coefficients are < max HP. The remaining-HP map is nondecreasing.
 * Thus the best-case path also bounds the final HP in every other roll.
 */
'use strict'
const L = require('./frozen/model'),
  V = require('./frozen/observations')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const dir = path.join(__dirname, 'frames')
fs.mkdirSync(dir, { recursive: true })
function cap(e) {
  assert.ok(e.cm >= 1 && e.hit <= 1 && e.pc <= 1 && e.low <= 1)
  const x = e.base * (e.scale + e.segments * e.bonus) * e.cm
  assert.ok(x >= e.mean - 1e-8)
  return x
}
function bound(b, a, z, padTicks = 0, readError = 0) {
  const h0 = Math.max(0, a[2] - readError)
  const h1 = Math.min(b.p.hp, z[2] + readError)
  const hits = b.events.filter((e) => e.scale && e.t > L.f(a[1]) - padTicks && e.t <= L.f(z[1]) + padTicks)
  let h = h0
  for (const e of hits) {
    const amount = cap(e)
    assert.ok(amount < b.p.hp)
    // Round in favor of the model at the rare boundary of an integer.
    const d = Math.floor(amount * (e.kind === 'mika' ? 1 + h / b.p.hp : 1) + 1e-7)
    h = Math.max(0, h - d)
  }
  return { maximum: h0 - h, gap: Math.max(0, h - h1), n: hits.length }
}
const rows = []
for (const id of ['field', 'wild', 'city', 'jp', 'auto']) {
  const v = V[id],
    c = L.defaults(id),
    b = L.compile(c)
  const boosted = L.compile({ ...c, support: 900 })
  for (let j = 1; j < v.checkpoints.length; j++) {
    const a = v.checkpoints[j - 1],
      z = v.checkpoints[j]
    const regular = bound(b, a, z),
      wide = bound(b, a, z, 15),
      padded = bound(b, a, z, 15, 10000)
    const row = {
      id,
      v0: a[0],
      v1: z[0],
      t0: a[1],
      t1: z[1],
      start: a[2],
      end: z[2],
      observedDrop: a[2] - z[2],
      maxAll: regular.maximum,
      n: regular.n,
      shortfall: regular.gap,
      pad3: bound(b, a, z, 3).gap,
      pad6: bound(b, a, z, 6).gap,
      pad9: bound(b, a, z, 9).gap,
      pad15: wide.gap,
      pad15Read10k: padded.gap,
      pad15Read10kS900: bound(boosted, a, z, 15, 10000).gap,
    }
    assert.equal(row.shortfall, Math.max(0, row.observedDrop - row.maxAll))
    assert.ok(
      row.shortfall >= row.pad3 &&
        row.pad3 >= row.pad6 &&
        row.pad6 >= row.pad9 &&
        row.pad9 >= row.pad15 &&
        row.pad15 >= row.pad15Read10k &&
        row.pad15Read10k >= row.pad15Read10kS900,
    )
    rows.push(row)
  }
}
assert.equal(rows.length, 99)
const csv = [Object.keys(rows[0]).join(','), ...rows.map((row) => Object.values(row).join(','))]
fs.writeFileSync(path.join(dir, 'limits.csv'), csv.join('\n') + '\n')
console.log('No roll can bridge the gap in this fixed model, number of intervals')
for (let field of ['shortfall', 'pad3', 'pad6', 'pad9', 'pad15', 'pad15Read10k', 'pad15Read10kS900'])
  console.log(field, rows.filter((r) => r[field] > 0).length)
console.table(rows.filter((r) => r.pad15Read10k))
