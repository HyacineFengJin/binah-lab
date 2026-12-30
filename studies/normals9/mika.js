// Standalone Mika scheduling experiment. Integer ticks at 30 Hz. No HP inputs.
// Source durations are SchaleDB's 10059. Phase order, re-entry, hit times,
// partial bursts and projectile survival are explicit assumptions.
function mikaCalendar({
  start,
  limit,
  ex = [],
  moves = [],
  period = 72,
  reload = 66,
  exLock = 177,
  allowNs = true,
  opening = 20,
  reentry = 20,
  nsLock = 90,
  finish = 48,
  afterReload = 20,
  pending = 0,
  nsOffsets = [36, 42, 48],
  meteorOffset = 68,
  meteorCommit = nsOffsets[2],
  partial = 'estimate',
  aaDelay = 0,
  restartReload = false,
}) {
  const blocks = ex
    .map((t) => [t, t + exLock, 'ex'])
    .concat(moves.map(([a, z]) => [a, z, 'move']))
    .sort((a, b) => a[0] - b[0])
  const attacks = [],
    skills = [],
    reloads = [],
    hits = [],
    interrupts = []
  let t = start + opening,
    count = 0,
    phase = 'aa',
    i = 0
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(limit) ||
    !(period > 0 && nsLock > 0 && reload > 0 && finish > 0) ||
    !Array.isArray(nsOffsets) ||
    nsOffsets.length !== 3
  )
    throw Error('未花动作起止、间隔或三发 NS 配置有误')
  const interruptedAt = (end) => (blocks[i] && blocks[i][0] < end ? blocks[i][0] : null)
  while (t <= limit) {
    // The active EX or movement wins a tie. An already counted fifth burst
    // leaves NS pending. An EX cutting a started NS still leaves a reload due.
    if (i < blocks.length && blocks[i][0] <= t) {
      const [from, to, kind] = blocks[i++]
      if (to <= start) continue
      if (phase === 'aa' && restartReload && reloads.at(-1)?.finish > from) phase = 'reload'
      interrupts.push({ from, to, kind, phase, count })
      t = to + (phase === 'aa' ? reentry : phase === 'ns' ? pending : 0)
      while (i < blocks.length && blocks[i][1] <= to) i++
      continue
    }
    if (phase === 'aa') {
      const cutAt = interruptedAt(t + 32)
      const min = cutAt == null ? 5 : 1,
        max = 5
      const n =
        partial === 'min'
          ? min
          : partial === 'max' || cutAt == null
            ? max
            : Math.max(1, Math.min(5, Math.ceil((5 * (cutAt - t)) / 32)))
      count++
      attacks.push({ t, count, cutAt, min, max, n })
      if (t + aaDelay <= limit) hits.push({ t: t + aaDelay, kind: 'aa', scale: n / 5, segments: n, count })
      if (count % 5 === 0) {
        phase = allowNs ? 'ns' : 'reload'
        t += finish
      } else t += period
    } else if (phase === 'ns') {
      const serial = skills.length + 1,
        cutAt = interruptedAt(t + nsLock)
      const pieces = nsOffsets.map((delay) => (cutAt == null || t + delay < cutAt ? t + delay : null))
      const meteor = serial % 3 === 0 && (cutAt == null || t + meteorCommit < cutAt) ? t + meteorOffset : null
      skills.push({ t, serial, cutAt, pieces, meteor })
      for (let part = 0; part < 3; part++) {
        if (pieces[part] != null && pieces[part] <= limit)
          hits.push({
            t: pieces[part],
            kind: 'ns',
            scale: 1.6995 * [0.3333, 0.3333, 0.3334][part],
            segments: 1,
            serial,
            part: part + 1,
          })
      }
      if (meteor != null && meteor <= limit)
        hits.push({ t: meteor, kind: 'ns', meteor: true, scale: 3.3984, segments: 1, serial })
      t += nsLock
      phase = 'reload'
    } else {
      reloads.push({ t, finish: t + reload, cutAt: interruptedAt(t + reload) })
      t += reload + afterReload
      phase = 'aa'
    }
  }
  return { attacks, skills, reloads, hits, interrupts }
}
// Adapter for the model's build() loop. Do not also execute its old x===1 AA branch.
function emitMika(p, s, shot, options = {}) {
  const log = mikaCalendar({
    start: Math.round(p.start * 30) + 5,
    limit: p.limit,
    ex: s.casts.filter((a) => a.x === 1).map((a) => a.t),
    moves: p.moves,
    exLock: p.lock[1],
    allowNs: p.sub,
    period: Math.round(p.period[1] * 30),
    ...options,
  })
  for (const h of log.hits)
    shot(
      h.t,
      1,
      h.kind,
      h.kind === 'aa' ? '未花 · 普攻' : h.meteor ? '未花 · 陨石' : '未花 · NS ' + h.part,
      h.scale,
      h.segments,
    )
  return log
}
if (typeof module !== 'undefined' && module.exports) module.exports = { mikaCalendar, emitMika }
