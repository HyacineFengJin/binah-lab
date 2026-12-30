/*
 * Identifiability check. Fixed EX casts and 30 Hz start anchors from check.cjs.
 * Enumerate deliberately broad timing assumptions. Counts are not probabilities.
 * 'Base' uses only the two visible NS banners as latest starts, the isolated
 * S39 meteor interval and the fact that the model needs the meteor to survive.
 * A stricter test conditionally reads a total HP drop as a completed meteor in
 * wild, then Hestia. These last two are weaker observations, not direct popups.
 */
const { mikaCalendar } = require('./mika')
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path')
const tick = (t) => Math.round(30 * t)
const groups = {}
const spec = {
  field: [871, 1591, 1900],
  wild: [917, 1638, 1900],
  snow: [923, 1643, 1900],
  hestia: [942, 1605, 1900],
}
function collect(key, params) {
  const z = (groups[key] ??= { key, n: 0, range: {}, counts: new Map() })
  z.n++
  for (const [k, v] of Object.entries(params)) {
    if (k === 'branch') {
      z.counts.set(v, (z.counts.get(v) || 0) + 1)
      continue
    }
    z.range[k] ??= new Set()
    z.range[k].add(v)
  }
}
for (let opening = 0; opening <= 40; opening++) {
  for (let reentry = 0; reentry <= 40; reentry++) {
    for (let pending = 0; pending <= 6; pending++) {
      const run = (id) => mikaCalendar({ start: 125, limit: 2070, ex: spec[id], opening, reentry, pending })
      const a = run('field'),
        b = run('wild'),
        fa = a.skills[2],
        wb = b.skills[2]
      if (fa?.meteor == null || wb?.meteor == null || fa.t > tick(61.334) || wb.t > tick(60.6)) continue
      const h = run('hestia'),
        hs = h.skills[2]
      for (let lag = 45; lag <= 90; lag++) {
        if (fa.t + lag <= tick(63.334) || fa.t + lag > tick(63.8)) continue
        const p = {
          opening,
          reentry,
          pending,
          lag,
          fieldNS: fa.t,
          wildNS: wb.t,
          branch: [a, b]
            .map((o) =>
              o.interrupts
                .slice(0, 2)
                .map((x) => x.count)
                .join('/'),
            )
            .join(' vs '),
        }
        collect('base', p)
        if (wb.t + lag <= tick(60.6) || wb.t + lag > tick(62.867)) continue
        collect('plusWild', p)
        if (hs?.meteor == null || hs.t + lag <= tick(63) || hs.t + lag > tick(64.434)) continue
        collect('plusHestia', p)
      }
    }
  }
}
const out = Object.values(groups).map(({ key, n, range, counts }) => ({
  key,
  n,
  values: Object.fromEntries(Object.entries(range).map(([k, s]) => [k, [...s].sort((a, b) => a - b)])),
  branches: Object.fromEntries(counts),
}))
assert.equal(out.length, 3)
for (const { key, n, values, branches } of out)
  console.log(
    key,
    n,
    branches,
    Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [v[0], v.at(-1), v.length]])),
  )
fs.writeFileSync(path.join(__dirname, 'ranges.json'), JSON.stringify(out, null, 2) + '\n')
