/*
 * Binah Lab 08. Run node diagnose.cjs with a current Node.js, no dependencies.
 * All changes below are scenarios. No HP samples are simulator inputs.
 * The interval-reset calculation uses observed HP only as a diagnostic, outside the model.
 */
'use strict'
const fs = require('node:fs'),
  path = require('node:path')
const assert = require('node:assert/strict')
const L = require('./frozen/model'),
  E = require('./frozen/evidence')
const V = require('./frozen/observations')
const out = path.join(__dirname, 'frames')
fs.mkdirSync(out, { recursive: true })
const clips = ['field', 'wild', 'city', 'jp', 'auto']
const PATTERN = [35, 39, 43, 47, 57, 61, 66, 70, 75, 79, 126] // experimental lag at 30 Hz
const sec = (t) => (t == null ? null : +L.sec(t).toFixed(3))
const sum = (a) => a.reduce((s, x) => s + x, 0)
const amount = (a) => sum(a.map((e) => e.d))
const tp = (x) => (x == null ? '' : typeof x === 'number' ? x : '"' + String(x).replaceAll('"', '""') + '"')
const write = (name, rows) => {
  const headers = [...new Set(rows.flatMap((o) => Object.keys(o)))]
  fs.writeFileSync(
    path.join(out, name + '.csv'),
    '\ufeff' +
      [headers.join(','), ...rows.map((o) => headers.map((k) => tp(o[k])).join(','))].join('\n') +
      '\n',
  )
}
const clock = (b, t) => b.line.filter((e) => e.t <= t).at(-1)?.h ?? b.p.hp
const between = (b, t0, t1) => b.line.filter((e) => e.d && t0 < e.t && e.t <= t1)
const byKind = (a, k) => amount(a.filter((e) => e.kind === k))
const names = (e) => e.map((d) => d.name).join(' / ')
const eventKey = (b) => b.s.casts.map((z) => z.t).join('/')
const audit = (b, v) => ({
  hand: E.auditHand(L, b, v).passed,
  nHand: v.hand.length,
  empty: E.auditRefill(L, b, v).filter((e) => e.ok).length,
  nEmpty: v.refill?.length || 0,
})
const hz = L.f(1)
assert.equal(hz, 30)
function experiment(c, pattern = null, ops = L.parse(c)) {
  if (!pattern) return L.compile(c, ops)
  // Retiming is performed on a fresh event calendar, before computing statuses and damage.
  // All five fixed schedules have 11 hits per cast and no moved hit straddles a phase change.
  const p = L.prep(c),
    s = L.schedule(p, ops),
    events = L.build(p, s)
  const m = events.filter((e) => e.kind === 'mika')
  assert.equal(m.length, s.casts.filter((a) => a.x === 1).length * 11)
  for (let e of m) {
    e.t = s.casts[e.group].t + pattern[e.part - 1]
    assert.ok(p.moves.every(([a, z]) => e.t < a || s.casts[e.group].t >= z))
  }
  // Restore original insertion order for ties involving moved segments (EX by cast, then NS/AA).
  events.sort(
    (a, b) =>
      a.t - b.t ||
      a.priority - b.priority ||
      ((a.group ?? -1) < 0 ? Infinity : a.group) - ((b.group ?? -1) < 0 ? Infinity : b.group),
  )
  const spans = L.prepare(p, events)
  return { ...L.battle(p, events, true), p, s, events, spans, ops }
}
function resetInterval(b, t0, t1, h, kind = null) {
  // Keep buffs, actions and target HP denominator fixed. Only change the starting HP.
  const h0 = h
  let overkill = 0,
    mika = 0,
    other = 0,
    last = 0
  for (let e of b.events) {
    if (h <= 0) break
    if (e.t <= t0 || e.t > t1 || !e.scale) continue
    const value = kind ? kind(e) : e.mean
    const raw = Math.floor(value * (e.kind === 'mika' ? 1 + h / b.p.hp : 1))
    const d = Math.min(h, raw)
    h -= d
    overkill += raw - d
    if (e.kind === 'mika') mika += d
    else other += d
    last = e.t
  }
  return { h, overkill, mika, other, delta: h0 - h, last: sec(last) }
}
const upper = (e) => e.base * e.scale * e.cm
function testBounds(b, end) {
  const tail = b.line.filter((e) => e.part === 11).at(-1)
  assert.ok(tail.t <= end && tail.pc === 1 && tail.segments === 1 && !tail.bonus)
  const before = tail.h + tail.d
  const max = Math.floor(upper(tail) * (1 + before / b.p.hp))
  const rem = (fun) => resetInterval(b, -1, end, b.p.hp, fun).h
  const allTailsMax = rem((e) => (e.part === 11 ? upper(e) : e.mean))
  const lastOnly = rem((e) => (e.part === 11 && e.group === tail.group ? upper(e) : e.mean))
  const exUnmissable = rem((e) => (e.kind === 'mika' ? e.mean / e.hit : e.mean))
  const allEXMax = rem((e) => (e.kind === 'mika' ? upper(e) : e.mean))
  assert.equal(lastOnly, Math.max(0, clock(b, end) - max + tail.d))
  return {
    tail: sec(tail.t),
    before,
    mean: tail.d,
    max,
    remainingLastMax: lastOnly,
    remainingAllTailsMax: allTailsMax,
    remainingAllEXNoMiss: exUnmissable,
    remainingAllEXMax: allEXMax,
  }
}
function profile(b, v, key) {
  const end = L.f(v.duration),
    last = b.line.filter((e) => e.part === 11).at(-1)
  return {
    id: b.p.id,
    key,
    support: b.p.support,
    drawTicks: b.p.refill,
    gapTicks: b.p.minGap,
    end: sec(end),
    hp: clock(b, end),
    kill: sec(b.kill),
    lastTail: sec(last?.t),
    hpThroughTail: clock(b, Math.max(end, last?.t ?? 0)),
    full: b.groups.map((g) => g.full).join('/'),
    ...audit(b, v),
  }
}
const summary = [],
  actors = [],
  points = [],
  windows = [],
  shots = [],
  variants = [],
  grid = [],
  extras = [],
  mc = [],
  bounds = [],
  casts = [],
  funding = [],
  coverage = [],
  single = [],
  supportActors = [],
  rhythm = []
const selections = {
  field: [
    [4, 5],
    [5, 7],
    [7, 8],
    [8, 9],
    [9, 10],
    [8, 10],
    [10, 11],
  ],
  wild: [
    [6, 8],
    [8, 9],
    [6, 9],
    [9, 10],
    [10, 12],
    [12, 14],
    [14, 16],
    [12, 16],
    [16, 17],
  ],
  city: [
    [3, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [8, 9],
    [9, 10],
    [10, 13],
  ],
  jp: [
    [7, 9],
    [9, 13],
    [13, 16],
    [16, 17],
    [17, 18],
    [18, 23],
    [23, 25],
    [25, 26],
    [26, 27],
    [23, 27],
  ],
  auto: [
    [4, 5],
    [5, 6],
    [4, 6],
    [12, 15],
    [23, 25],
    [25, 31],
  ],
}
function suffix(c, b, v, maxSteps = 4) {
  const end = L.f(v.duration)
  assert.ok(b.s.t <= end)
  const start = b.line.filter((e) => e.t <= end).map((e) => [e.t, e.x, e.d, e.h])
  const tested = []
  function walk(s, ops) {
    if (ops.length >= maxSteps) return
    for (let x of s.q.slice(0, 3)) {
      const op = { x, t: ops.length ? 0 : end + 1, w: 0, target: 1 }
      const t = L.advance(b.p, s, op)
      if (!t || t.t >= b.kill) continue
      const more = ops.concat(op)
      const q = L.compile(c, [...b.ops, ...more])
      assert.deepEqual(
        start,
        q.line.filter((e) => e.t <= end).map((e) => [e.t, e.x, e.d, e.h]),
      )
      assert.equal(q.s.t, t.t)
      // Exclude suffixes whose last cast never takes place on the expected path.
      if (q.ncasts === q.s.casts.length) {
        tested.push({
          id: c.id,
          n: more.length,
          cards: q.s.casts
            .slice(b.s.casts.length)
            .map((a) => q.p.names[a.x] + '@' + sec(a.t))
            .join(' / '),
          killTicks: q.kill,
          kill: sec(q.kill),
          gain: sec(b.kill - q.kill),
          residualOverClip: sec(q.kill - end),
        })
        if (q.kill > t.t) walk(t, more)
      }
    }
  }
  walk(b.s, [])
  extras.push(...tested)
  const best = (n) => tested.filter((q) => q.n <= n).sort((a, b) => a.killTicks - b.killTicks || a.n - b.n)[0]
  return { choices: tested.length, best1: best(1), best4: best(4) }
}
function fundingOf(b) {
  const i = b.groups.at(-1).cast
  const card = b.s.casts[i]
  const op = b.ops[i]
  const prev = L.schedule(b.p, b.ops.slice(0, i))
  const afford = L.afford(b.p, prev, Math.max(card.cost, op.w))
  const gap = prev.t + b.p.minGap
  const pending = Math.max(
    0,
    ...prev.pending.filter((e) => e.at <= card.t && e.target === 1).map((e) => e.at),
  )
  const other = Math.max(op.t, gap, prev.ready[1], pending)
  assert.equal(op.x, 1)
  assert.equal(op.w, 0)
  assert.equal(card.t, Math.max(other, afford))
  return {
    id: b.p.id,
    index: i + 1,
    price: card.cost,
    cast: sec(card.t),
    prev: sec(prev.t),
    ready: sec(prev.ready[1]),
    gapEnds: sec(gap),
    discount: pending ? sec(pending) : null,
    afford: sec(afford),
    soleFee: +(afford > other),
    spareTicks: afford - other,
  }
}
function checkCoverage(b, end) {
  const tail = new Map(b.events.filter((e) => e.part === 11).map((e) => [e.group, e]))
  let n = 0
  const events = b.events.map((e) => {
    if (e.kind !== 'mika' || (e.dual && e.himari && e.critical)) return e
    const r = tail.get(e.group)
    assert.ok(r.dual && r.himari && r.critical && r.base > e.base)
    assert.equal(e.type, r.type)
    assert.equal(e.cm, r.cm)
    n++
    return { ...e, mean: (e.mean * r.base) / e.base }
  })
  const q = L.battle(b.p, events, true)
  assert.ok(q.kill > end)
  const gains = q.groups.map((g, i) => g.damage - b.groups[i].damage)
  assert.equal(sum(gains), clock(b, end) - clock(q, end))
  return {
    id: b.p.id,
    missing: n,
    exGains: gains.join('/'),
    endGain: sum(gains),
    rem: clock(q, end),
    kill: sec(q.kill),
  }
}
function testTrigger(c, b, v) {
  const end = L.f(v.duration)
  for (let i = 0; i < b.s.casts.length; i++) {
    const variants = []
    const base = b.s.casts[i]
    // Replace a single trigger by an absolute time and allow following triggers to resolve normally.
    for (let d = -30; d <= 30; d++) {
      const t = base.t + d
      const ops = b.ops.slice()
      ops[i] = { ...ops[i], w: 0, t }
      const q = L.compile(c, ops)
      if (
        q.s.casts[i]?.t !== t ||
        q.s.casts.length !== b.s.casts.length ||
        audit(q, v).hand !== v.hand.length
      )
        continue
      const also = q.s.casts.filter((a, j) => j !== i && a.t !== b.s.casts[j].t).length
      if (!d) assert.equal(clock(q, end), clock(b, end))
      const sameTailWindows =
        q.groups.length === b.groups.length &&
        q.groups.every(
          (g, j) =>
            g.tail &&
            v.checkpoints.every(([, clock]) => g.tail.t <= L.f(clock) === b.groups[j].tail.t <= L.f(clock)),
        )
      variants.push({
        t: sec(t),
        d,
        also,
        sameTailWindows: +sameTailWindows,
        kill: sec(q.kill),
        hp: clock(q, end),
      })
    }
    for (const mode of ['reflow', 'fixed', 'windows', 'strict']) {
      const options = variants.filter(
        (z) =>
          (mode === 'reflow' || mode === 'windows' || !z.also) &&
          (mode === 'reflow' || mode === 'fixed' || z.sameTailWindows),
      )
      assert.ok(options.some((z) => z.d === 0))
      const fastest = [...options].sort(
        (a, b) => a.kill - b.kill || a.hp - b.hp || Math.abs(a.d) - Math.abs(b.d),
      )[0]
      single.push({
        id: c.id,
        mode,
        index: i + 1,
        actor: b.p.names[base.x],
        base: sec(base.t),
        feasible: options.length,
        minHP: Math.min(...options.map((z) => z.hp)),
        maxHP: Math.max(...options.map((z) => z.hp)),
        ...fastest,
      })
    }
  }
}
for (const id of clips) {
  const c = L.defaults(id),
    v = V[id],
    b = experiment(c),
    end = L.f(v.duration),
    pre = between(b, -1, end),
    post = between(b, end, Infinity)
  assert.equal(v.checkpoints.at(-1)[2], 0)
  assert.equal(L.f(v.checkpoints.at(-1)[1]), end)
  assert.equal(sum(b.totals), b.p.hp)
  assert.equal(b.s.casts.length, b.ncasts)
  assert.ok(b.s.t < end && b.kill > end)
  assert.equal(byKind(post, 'aa') + byKind(post, 'ns'), amount(post))
  assert.equal(clock(b, end), amount(post))
  assert.equal(resetInterval(b, -1, end, c.hp).h, clock(b, end))
  assert.equal(
    L.battle(
      b.p,
      b.events.filter((e) => e.t <= end),
      true,
    ).hp,
    clock(b, end),
  )
  if (v.totals) assert.equal(sum(v.totals), c.hp)
  const p = {
    ...profile(b, v, 'base'),
    video: v.video,
    label: v.label,
    late: sec(b.kill - end),
    postAA: byKind(post, 'aa'),
    postNS: byKind(post, 'ns'),
    eventsPost: post.length,
    postDps: Math.round(amount(post) / L.sec(b.kill - end)),
    tail: sec(b.groups.at(-1).tail.t),
    lastCast: sec(b.s.t),
    lastCard: b.p.names[b.s.casts.at(-1).x],
    ...testBounds(b, end),
  }
  bounds.push({ id, ...testBounds(b, end) })
  funding.push(fundingOf(b))
  if (id !== 'auto') {
    coverage.push(checkCoverage(b, end))
    testTrigger(c, b, v)
  }
  for (let tick = 54; tick <= 90; tick += 3) {
    const period = c.period.slice()
    period[1] = tick / hz
    const z = experiment({ ...c, period })
    const pre = between(z, -1, end).filter((e) => e.x === 1)
    rhythm.push({
      id,
      period: tick / hz,
      hp: clock(z, end),
      kill: sec(z.kill),
      mikaAA: pre.filter((e) => e.kind === 'aa').length,
      ns: pre
        .filter((e) => e.kind === 'ns')
        .map((e) => sec(e.t))
        .join('/'),
      aaDmg: byKind(pre, 'aa'),
      nsDmg: byKind(pre, 'ns'),
      exDmg: byKind(pre, 'mika'),
    })
  }
  for (let [i, z] of b.s.casts.entries()) {
    casts.push({
      id,
      index: i + 1,
      actor: b.p.names[z.x],
      tick: z.t,
      time: sec(z.t),
      price: z.cost,
      slot: z.idx + 1,
      next: b.p.names[z.next],
      costBefore: +z.before.toFixed(5),
      costAfter: +z.co.toFixed(5),
    })
  }
  for (let [x, name] of b.p.names.entries()) {
    const a = pre.filter((e) => e.x === x),
      after = post.filter((e) => e.x === x)
    assert.equal(amount(a) + amount(after), b.totals[x])
    actors.push({
      id,
      name,
      observed: v.totals?.[x] ?? null,
      byEnd: amount(a),
      observedMinusByEnd: v.totals ? v.totals[x] - amount(a) : null,
      aa: byKind(a, 'aa'),
      ns: byKind(a, 'ns'),
      ex: byKind(a, 'ex') + byKind(a, 'mika'),
      afterAA: byKind(after, 'aa'),
      afterNS: byKind(after, 'ns'),
      byModelKill: b.totals[x],
    })
  }
  if (v.totals)
    assert.equal(sum(actors.filter((o) => o.id === id).map((o) => o.observedMinusByEnd)), amount(post))
  const rows = v.checkpoints.map(([video, time, observed, note]) => {
    const t = L.f(time),
      sim = clock(b, t)
    return {
      id,
      video,
      time,
      tick: t,
      observed,
      sim,
      err: sim - observed,
      modelMikaEX: byKind(between(b, -1, t), 'mika'),
      note,
    }
  })
  points.push(...rows)
  for (let [i, j] of selections[id]) {
    const a = rows[i],
      z = rows[j],
      arc = between(b, a.tick, z.tick)
    assert.equal(amount(arc), a.sim - z.sim)
    const reset = resetInterval(b, a.tick, z.tick, a.observed)
    assert.equal(resetInterval(b, a.tick, z.tick, a.sim).h, z.sim)
    windows.push({
      id,
      t0: a.time,
      t1: z.time,
      v0: a.video,
      v1: z.video,
      obsStart: a.observed,
      obsEnd: z.observed,
      observedDrop: a.observed - z.observed,
      modelDrop: amount(arc),
      modelMikaEX: byKind(arc, 'mika'),
      modelMikaNS: byKind(
        arc.filter((e) => e.x === 1),
        'ns',
      ),
      startErr: a.err,
      endErr: z.err,
      growth: z.err - a.err,
      resetEnd: reset.h,
      resetErr: reset.h - z.observed,
      resetOverkill: reset.overkill,
      nonAAEvents: names(arc.filter((e) => e.kind !== 'aa')),
    })
  }
  for (const e of pre.filter((e) => e.kind === 'mika')) {
    const cast = b.s.casts[e.group],
      g = b.groups.find((g) => g.cast === e.group)
    assert.equal(e.d, Math.floor(e.mean * (1 + (e.d + e.h) / b.p.hp)))
    shots.push({
      id,
      round: g.id,
      part: e.part,
      cast: sec(cast.t),
      land: sec(e.t),
      lagTicks: e.t - cast.t,
      before: e.h + e.d,
      mean: e.d,
      after: e.h,
      maximum: Math.floor(upper(e) * (1 + (e.h + e.d) / b.p.hp)),
      full: +(e.dual && e.himari && e.critical),
      tags: e.tags,
    })
  }
  for (const [key, patch, pat] of [
    ['base', {}],
    ['noDraw', { draw: 0 }],
    ['draw20', { draw: 20 / 30 }],
    ['draw45', { draw: 1.5 }],
    ['gap2', { gap: 2 / 30 }],
    ['altTicks', {}, PATTERN],
    ['altTicksGap2', { gap: 2 / 30 }, PATTERN],
    ['tailLater', { last: 129 / 30 }],
    ['tailEarlier', { last: 127 / 30 }],
    ['support765', { support: 765 }],
    ['support790', { support: 790 }],
    ['support900', { support: 900 }],
    ...[765, 790, 900].map((s) => ['altGap2Support' + s, { support: s, gap: 2 / 30 }, PATTERN]),
  ]) {
    const z = experiment({ ...c, ...patch }, pat)
    variants.push(profile(z, v, key))
  }
  for (let d = 0; d <= 45; d++)
    for (let g = 1; g <= 15; g++) {
      let z = experiment({ ...c, draw: d / hz, gap: g / hz })
      const { soleFee, spareTicks } = fundingOf(z)
      grid.push({ ...profile(z, v, 'grid'), soleFee, spareTicks, sameTicks: +(eventKey(z) === eventKey(b)) })
    }
  if (id === 'city') {
    for (const lead of [9, 18, 27]) {
      let ops = b.ops.slice()
      ops[8] = { ...ops[8], w: 0, t: b.s.casts[8].t - lead }
      let z = experiment(c, null, ops)
      assert.equal(z.s.casts[8].t, ops[8].t)
      variants.push({
        ...profile(z, v, 'press9Earlier' + lead),
        press9: sec(z.s.casts[8].t),
        press10: sec(z.s.casts[9].t),
        gain2: z.groups[1].damage - b.groups[1].damage,
        hp61_9: clock(z, L.f(61.9)),
      })
    }
  }
  if (id !== 'auto') {
    const extra = suffix(c, b, v)
    Object.assign(p, {
      suffixes: extra.choices,
      oneBest: extra.best1?.kill,
      oneCards: extra.best1?.cards,
      fourBest: extra.best4?.kill,
      fourCards: extra.best4?.cards,
    })
  }
  summary.push(p)
  for (const support of [640, 765, 790, 900]) {
    const model = experiment({ ...c, support })
    const byEnd = between(model, -1, end)
    if (v.totals)
      for (const [x, name] of b.p.names.entries()) {
        const damage = amount(byEnd.filter((e) => e.x === x))
        supportActors.push({
          id,
          support,
          name,
          reported: v.totals[x],
          byEnd: damage,
          observedMinusModel: v.totals[x] - damage,
        })
      }
    const q = L.trials({ ...c, support, goal: v.duration }, 5000)
    const nominal = L.f(v.duration) === L.f(c.goal) ? q : L.trials({ ...c, support }, 5000)
    assert.deepEqual(q.kills, nominal.kills)
    assert.ok(q.wins <= nominal.wins)
    mc.push({
      id,
      support,
      count: q.count,
      seed: c.seed,
      time: sec(end),
      wins: q.wins,
      goal: c.goal,
      goalWins: nominal.wins,
      kills: q.kills.n,
      p05: sec(q.kills.p05),
      p50: sec(q.kills.median),
      p95: sec(q.kills.p95),
      hp05: q.goal.p05,
      hp50: q.goal.median,
      hp95: q.goal.p95,
    })
  }
}
const scans = []
for (let id of clips) {
  const all = grid.filter((q) => q.id === id),
    subset = (q) => q.hand === q.nHand
  for (let [test, a] of Object.entries({
    varyDraw: all.filter((q) => q.gapTicks === 5),
    varyGap: all.filter((q) => q.drawTicks === 9),
    crossed: all,
    handMatches: all.filter(subset),
    handAndEmpty: all.filter((q) => subset(q) && q.empty === q.nEmpty),
  })) {
    const best = [...a].sort((a, b) => a.kill - b.kill || a.hp - b.hp)[0]
    const min = (k) => (a.length ? Math.min(...a.map((q) => q[k])) : null),
      max = (k) => (a.length ? Math.max(...a.map((q) => q[k])) : null)
    scans.push({
      id,
      test,
      n: a.length,
      minKill: min('kill'),
      maxKill: max('kill'),
      minHP: min('hp'),
      maxHP: max('hp'),
      minTail: min('lastTail'),
      maxTail: max('lastTail'),
      sameTicks: a.filter((q) => q.sameTicks).length,
      soleFee: a.filter((q) => q.soleFee).length,
      minSpareTicks: min('spareTicks'),
      exampleDraw: best?.drawTicks,
      exampleGap: best?.gapTicks,
    })
  }
}
assert.equal(points.length, 104)
assert.equal(grid.length, 5 * 46 * 15)
assert.equal(shots.length, 17 * 11)
for (const [file, data] of Object.entries({
  summary,
  actors,
  points,
  windows,
  shots,
  variants,
  grid,
  scans,
  extras,
  mc,
  bounds,
  casts,
  funding,
  coverage,
  single,
  supportActors,
  rhythm,
}))
  write(file, data)
console.log('All checks passed. Tables in', out)
console.table(
  summary.map(({ id, end, kill, late, hp, postAA, postNS, tail, oneBest, fourBest }) => ({
    id,
    end,
    kill,
    late,
    hp,
    postAA,
    postNS,
    tail,
    oneBest,
    fourBest,
  })),
)
