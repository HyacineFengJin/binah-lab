// Optional adapter. Supply a path to an unmodified v08 or v09 model.
// It never mutates the model source, observations or the generated HTML.
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const { emitMika } = require('./mika')
const root = path.resolve(process.argv[2] || path.join(__dirname,'../..'))
const L = require(path.join(root, 'model.js')),
  V = require(path.join(root, 'observations.json'))
function apply(b, options) {
  const p = b.p,
    s = b.s
  const e0 = L.build(p, s),
    events = e0.filter((e) => !(e.x === 1 && (e.kind === 'aa' || e.kind === 'ns')))
  const log = emitMika(
    p,
    s,
    (t, x, kind, name, scale, segments) => {
      if (p.moves.some(([a, z]) => a <= t && t < z)) return
      events.push({ t, x, kind, name, scale, segments, priority: 2, group: -1, part: 0 })
    },
    options,
  )
  events.sort((a, b) => a.t - b.t || a.priority - b.priority)
  L.prepare(p, events)
  return { ...L.battle(p, events, true), events, log }
}
const sum = (a) => a.reduce((s, n) => s + n, 0)
const sec = (x) => (x == null ? null : +L.sec(x).toFixed(3))
const clips = {
  field: [
    [57.367, 2120778],
    [61.334, 1914134],
    [62.267, 1885207],
    [63.334, 1732105],
    [63.8, 1446792],
    [66.367, 687050],
  ],
  wild: [
    [58.867, 1980000],
    [60.6, 1942000],
    [62.867, 1517000],
    [66.4, 680000],
  ],
  snow: [
    [59.167, 2063641],
    [60.867, 2014489],
    [64, 1542877],
    [67.334, 728342],
  ],
  hestia: [
    [58, 2377096],
    [60.334, 2296308],
    [61.834, 2168885],
    [63, 2145373],
    [64.434, 1763739],
    [66.167, 1002871],
  ],
}
const local = []
const rows = [],
  logs = []
const control = (q, t) => q.line.filter((e) => e.t <= L.f(t)).at(-1)?.h ?? 7000000
for (const id of ['field', 'wild', 'snow', 'hestia', 'city', 'jp', 'auto']) {
  const v = V[id]
  if (!v) continue
  const c = L.defaults(id),
    b = L.compile(c),
    end = L.f(v.duration)
  for (const [key, o] of Object.entries({
    old: null,
    model: {},
    min: { partial: 'min' },
    max: { partial: 'max' },
    cancelNoFlight: { meteorCommit: 68 },
    lastCommit54: { meteorCommit: 54 },
    slowerImpact: { nsOffsets: [41, 45, 49], aaDelay: 10 },
    immediate: { reentry: 0 },
    noOpening: { opening: 0 },
    reloadAfterCut: { restartReload: true },
  })) {
    const q = o ? apply(b, o) : b
    if (clips[id]) {
      for (let j = 1; j < clips[id].length; j++) {
        const [t0, h0] = clips[id][j - 1],
          [t1, h1] = clips[id][j]
        const obs = h0 - h1,
          sim = control(q, t0) - control(q, t1)
        const upper = (useMeteor = true, pad = 0) => {
          let h = h0
          for (const e of q.events) {
            if (
              !e.scale ||
              e.t <= L.f(t0) - pad ||
              e.t > L.f(t1) + pad ||
              (!useMeteor && e.name.includes('陨石'))
            )
              continue
            const cap = e.base * (e.scale + e.bonus * e.segments) * e.cm
            assert.ok(cap < c.hp)
            h = Math.max(0, h - Math.floor(cap * (e.kind === 'mika' ? 1 + h / c.hp : 1) + 1e-7))
          }
          return h0 - h
        }
        local.push({
          id,
          key,
          t0,
          t1,
          obs,
          sim,
          err: obs - sim,
          maximum: upper(),
          withoutMeteor: upper(false),
          withoutMeteorPad3: upper(false, 3),
        })
      }
    }
    const pre = q.line.filter((e) => e.t <= end && e.x === 1 && e.d)
    const aa = sum(pre.filter((e) => e.kind === 'aa').map((e) => e.d)),
      ns = sum(pre.filter((e) => e.kind === 'ns').map((e) => e.d))
    const meteor = pre.find((e) => e.name.includes('陨石'))
    const errors = v.checkpoints.map(([, t, h]) => control(q, t) - h)
    rows.push({
      id,
      key,
      AA: aa,
      NS: ns,
      meteor: sec(meteor?.t),
      meteorDmg: meteor?.d,
      hp: control(q, v.duration),
      kill: sec(q.kill),
      mae: Math.round(sum(errors.map(Math.abs)) / errors.length),
      ...Object.fromEntries(
        (id === 'field' ? [61.334, 62.267, 63.334, 63.8, 66.367] : []).map((t) => [String(t), control(q, t)]),
      ),
    })
    if (key === 'model') {
      for (const e of pre)
        logs.push({ id, t: sec(e.t), kind: e.kind, name: e.name, damage: e.d, after: e.h, states: e.tags })
      assert.equal(sum(q.totals) + q.hp, c.hp)
    }
  }
}
function write(name, rows) {
  const header = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  const s = rows.map((r) => header.map((k) => r[k] ?? '').join(','))
  const destination = path.join(__dirname, 'new-model')
  fs.mkdirSync(destination, {recursive: true})
  fs.writeFileSync(path.join(destination, name + '.csv'), [header.join(','), ...s].join('\n') + '\n')
}
if (process.argv.includes('--write')) {
  write('compare', rows)
  write('damage', logs)
  write('intervals', local)
}
console.table(rows.filter((r) => r.key === 'old' || r.key === 'model'))
