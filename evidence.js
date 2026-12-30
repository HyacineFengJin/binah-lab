// Diagnostic code only. The optimizer and simulator receive no hand or HP labels.
function auditHand(L, b, o) {
  const sourceNames = L.places[L.defaults(b.p.id).team]
  const result = o.hand.map(([v, tm, expected, order, actor, price, note]) => {
    let t = L.f(tm),
      state = L.cardsAt(b, t),
      inTime = t <= b.p.limit
    const actual = Math.floor(state.cost + 1e-8)
    const slotNames = state.ids.map((x) => b.p.names[x])
    const expectedNames = order ? [...order].map((x) => sourceNames[+x]) : null
    const actorName = actor === null ? '' : sourceNames[actor],
      i = b.p.names.indexOf(actorName)
    let has = actor !== null && i >= 0 && state.ids.includes(i)
    let paid = has ? state.prices[i] : null
    const checks = [
      expected === null ? null : actual === expected,
      order === null ? null : slotNames.join('/') === expectedNames.join('/'),
      actor === null ? null : paid === price,
    ]
    const ok = inTime ? !checks.includes(false) : null
    return {
      v,
      tm,
      t,
      expected,
      expectedNames,
      price,
      actorName,
      inTime,
      actual,
      paid,
      cost: state.cost,
      slotNames,
      checks,
      ok,
      note,
    }
  })
  const score = [0, 1, 2].map((i) => {
    const rows = result.filter((r) => r.inTime && r.checks[i] !== null)
    return { n: rows.length, yes: rows.filter((r) => r.checks[i]).length }
  })
  return {
    rows: result,
    score,
    total: result.filter((r) => r.inTime).length,
    passed: result.filter((r) => r.ok).length,
  }
}
// Change a single trigger. Accept a time only if it is actually reached as
// requested, with all other timing instructions and all observed constraints.
function timingWindow(L, b, o, index, radius = 3) {
  const { p, ops, s } = b,
    base = s.casts[index]
  if (!base) return null
  let accepted = [],
    peak = -1,
    earliest = null
  const lower = Math.max(0, base.t - L.f(radius)),
    upper = Math.min(p.limit, base.t + L.f(radius))
  const windowOps = ops.slice()
  for (let t = lower; t <= upper; t++) {
    windowOps[index] = { ...ops[index], w: 0, t }
    const v = L.schedule(p, windowOps)
    if (v.casts[index]?.t !== t || v.casts.length <= index) continue
    if (earliest === null) earliest = t
    const w = auditHand(L, { p, s: v }, o)
    const score = w.passed
    if (score > peak) {
      peak = score
      accepted = []
    }
    if (score === peak) accepted.push(t)
  }
  let ranges = []
  for (let t of accepted) {
    if (!ranges.length || t > ranges.at(-1)[1] + 1) ranges.push([t, t])
    else ranges.at(-1)[1] = t
  }
  return { peak, ranges, accepted, earliest, lower, upper }
}
// A separate visual probe. Blank in the UI and unavailable to the user
// are not assumed to be identical. The probe tests that simple hypothesis.
function auditRefill(L, b, o) {
  return (o.refill || []).map(([video, time, noteCount, note]) => {
    const t = L.f(time),
      relevant = b.s.casts.filter((a) => a.t <= t && a.t + b.p.refill > t)
    const predicted = new Set(relevant.map((a) => a.idx)).size
    const inTime = t <= b.p.limit
    return {
      video,
      time,
      t,
      observed: noteCount,
      note,
      predicted,
      inTime,
      ok: inTime ? predicted === noteCount : null,
    }
  })
}
if (typeof module !== 'undefined' && module.exports) module.exports = { auditHand, timingWindow, auditRefill }
