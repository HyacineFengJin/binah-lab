// Local diagnostics. None of these functions is sent to the planning worker.
// A video frame supplies the last unchanged HP and the first changed HP.
// A compatible integer time for that change lies in (left, right].
function hitWindows(L, d) {
  if (!d.cast) return null
  const from = L.f(d.cast[1]) + 1,
    to = L.f(d.cast[3])
  if (from > to || to - from > 180) return null
  return {
    from,
    to,
    windows: d.hits.map((r) => (r && r[1] != null && r[4] != null ? [L.f(r[1]) + 1, L.f(r[4])] : null)),
  }
}
function fitVolley(L, d, ticks) {
  const a = hitWindows(L, d)
  if (!a) return null
  let options = []
  for (let cast = a.from; cast <= a.to; cast++) {
    const misses = a.windows.map((r, i) =>
      r ? Math.max(r[0] - cast - ticks[i], 0, cast + ticks[i] - r[1]) : null,
    )
    const valid = misses.filter((x) => x !== null)
    options.push({
      cast,
      misses,
      inside: valid.filter((x) => x === 0).length,
      total: valid.length,
      loss: valid.reduce((a, b) => a + b, 0),
      worst: Math.max(0, ...valid),
    })
  }
  return options.sort(
    (x, y) => y.inside - x.inside || x.loss - y.loss || x.worst - y.worst || x.cast - y.cast,
  )[0]
}
const quality9 = {
  both: '飘字与扣血一致',
  text: '飘字可读，混伤',
  hp: '独立血差',
  split: '多字拆分',
  mix: '仅合计上界',
  kill: '尾击溢出',
  bound: '击杀下界',
  missing: '未分离',
  overlap: '相邻段合计',
  miss: '未见跳血',
  partial: '部分可读',
}
function compareVolley(L, b, d) {
  const g = b.groups[d.serial - 1]
  const shots = g ? b.line.filter((e) => e.kind === 'mika' && e.group === g.cast) : []
  const actual = L.hitSchedule(b.p)
  const fit = fitVolley(L, d, actual),
    oldFit = fitVolley(L, d, L.hitSchedule(L.defaults('field')))
  const rows = d.hits.map((h, i) => {
    const e = shots.find((e) => e.part === i + 1)
    const [v0, t0, h0, v1, t1, h1, raw, k, note] = h || [
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      'missing',
      '',
    ]
    const drop = h0 != null && h1 != null ? h0 - h1 : null
    const known = raw != null && !['mix', 'overlap', 'bound', 'missing', 'miss'].includes(k)
    // The maximum HP seen immediately before this hit is h0. In mixed intervals
    // other damage may have arrived first. Account for both possible orders.
    let low = null,
      high = null,
      inside = null
    if (e && h0 != null && h0 <= b.p.hp && h1 != null) {
      const before = h1 === 0 ? 1 : known ? Math.min(h0, h1 + raw) : h1
      const unit = e.base * e.scale * e.cm
      low = Math.floor(unit * e.low * (1 + before / b.p.hp))
      high = Math.floor(unit * (1 + h0 / b.p.hp) + 1e-7)
      if (known) inside = raw >= low && raw <= high
    }
    const timing = e && t0 != null && t1 != null ? L.f(t0) < e.t && e.t <= L.f(t1) : null
    return {
      part: i + 1,
      v0,
      t0,
      h0,
      v1,
      t1,
      h1,
      raw,
      k,
      note,
      known,
      drop,
      possibleOther: d.possibleOther?.[i + 1] ?? null,
      low,
      high,
      inside,
      timing,
      pred: e?.raw ?? null,
      sec: e ? e.t / 30 : null,
      tick: e?.t ?? null,
      offset: actual[i],
      tags: e?.tags ?? null,
      local: fit?.misses[i] ?? null,
      old: oldFit?.misses[i] ?? null,
    }
  })
  const counted = rows.filter((r) => r.inside !== null)
  return {
    run: d.run,
    serial: d.serial,
    g,
    fit,
    oldFit,
    rows,
    known: rows.filter((r) => r.known).length,
    compared: counted.length,
    inside: counted.filter((r) => r.inside).length,
    matched: rows.filter((r) => r.timing === true).length,
    timed: rows.filter((r) => r.timing !== null).length,
  }
}
function diagnosticHP(b, t) {
  return b.line.findLast((e) => e.t <= t)?.h ?? b.p.hp
}
// Absolute upper bound on damage given this event calendar, never a probability.
// The replay never consumes the observed HP. It is only used to start this test.
function windowCap(L, b, a, z, pad = 0, tol = 0) {
  if (L.f(z[1]) > b.p.limit || a[2] > b.p.hp) return null
  const start = Math.max(0, a[2] - tol)
  let hp = start,
    n = 0
  for (const e of b.events)
    if (e.scale && e.t > L.f(a[1]) - pad && e.t <= L.f(z[1]) + pad) {
      const value = e.base * (e.scale + e.bonus * e.segments) * e.cm
      const d = Math.floor(value * (e.kind === 'mika' ? 1 + hp / b.p.hp : 1) + 1e-7)
      hp = Math.max(0, hp - d)
      n++
    }
  return { cap: start - hp, short: Math.max(0, hp - z[2] - tol), n }
}
function auditWindows(L, b, o) {
  return o.checkpoints.slice(1).map((r, i) => {
    const a = o.checkpoints[i],
      d = a[2] - r[2],
      t0 = L.f(a[1]),
      t1 = L.f(r[1])
    const loose = windowCap(L, b, a, r, 15, 10000),
      strict = windowCap(L, b, a, r)
    const expected = t1 <= b.p.limit ? diagnosticHP(b, t0) - diagnosticHP(b, t1) : null
    return {
      v0: a[0],
      v1: r[0],
      t0,
      t1,
      drop: d,
      expected,
      lost: expected === null ? null : d - expected,
      strict,
      loose,
    }
  })
}
// The three quantities are evaluated as of the last Mika EX that actually
// occurred. "ready" includes any previous action lock and logical draw delay.
function lastFunding(L, b) {
  const g = b.groups.at(-1)
  if (!g) return null
  const i = g.cast,
    prev = L.schedule(b.p, b.ops.slice(0, i)),
    a = b.s.casts[i],
    op = b.ops[i]
  const paid = Math.max(prev.t, L.afford(b.p, prev, Math.max(op.w || 0, a.cost)))
  const sale = Math.max(0, ...prev.pending.filter((v) => v.target === 1 && v.at <= a.t).map((v) => v.at))
  const other = Math.max(0, prev.t + b.p.minGap, op.t, sale, prev.ready[1])
  const reason =
    a.t > Math.max(other, paid)
      ? '转场或其他限制'
      : paid > other
        ? op.w > a.cost
          ? '存费条件'
          : '等费用'
        : paid === other
          ? '多项同时满足'
          : sale === other
            ? '等减费'
            : op.t === other
              ? '手填时间'
              : prev.ready[1] === other
                ? '牌或动作锁'
                : '操作间隔'
  return { idx: i, price: a.cost, t: a.t, paid, ready: prev.ready[1], sale, other, reason }
}
function endAudit(L, b, o) {
  const t = L.f(o.duration)
  if (t > b.p.limit) return null
  const before = Array(6).fill(0),
    cleanup = {},
    h = diagnosticHP(b, t)
  let ex = 0
  for (const e of b.line) {
    if (e.t <= t) before[e.x] += e.d
    else if (e.d) cleanup[e.kind] = (cleanup[e.kind] || 0) + e.d
    else if (e.kind === 'cast') ex++
  }
  const last = b.line.findLast((e) => e.t <= t && e.kind === 'mika' && e.part === 11)
  let best = null
  if (last) {
    let hp = last.h + last.d
    const max = Math.floor(last.base * last.scale * last.cm * (1 + hp / b.p.hp) + 1e-7)
    hp = Math.max(0, hp - max)
    // Re-evaluate all following expected events through the requested time.
    for (let j = b.line.indexOf(last) + 1; j < b.line.length && b.line[j].t <= t && hp > 0; j++) {
      const e = b.line[j]
      if (e.scale) hp = Math.max(0, hp - Math.floor(e.mean * (e.kind === 'mika' ? 1 + hp / b.p.hp : 1)))
    }
    best = { t: last.t, base: last.raw, max, left: hp, before: last.h + last.d }
  }
  return {
    t,
    h,
    delta: b.kill === null ? null : (b.kill - t) / 30,
    before,
    ex,
    cleanup,
    best,
    fee: lastFunding(L, b),
  }
}
if (typeof module !== 'undefined' && module.exports)
  module.exports = {
    hitWindows,
    fitVolley,
    quality9,
    compareVolley,
    diagnosticHP,
    windowCap,
    auditWindows,
    lastFunding,
    endAudit,
  }

// Conditional bounds, never used for damage prediction. Do not apportion mixed
// hits without individual readings. Use only disjoint intervals. Overkill never counts toward effective damage.
function amountBudget(L, b, o, clips) {
  if (
    !clips.length ||
    clips.length !== L.parse(L.defaults(b.p.id)).filter((t) => t.x === 1).length ||
    b.p.team !== L.defaults(b.p.id).team ||
    b.p.hp !== 7000000 ||
    b.p.limit < L.f(o.duration)
  )
    return null
  const all = clips.map((d) => compareVolley(L, b, d)),
    rows = all.flatMap((q) => q.rows)
  if (all.some((q, i) => q.serial !== i + 1 || q.run !== b.p.id || q.rows.length !== 11)) return null
  if (
    rows.some(
      (x, i) =>
        x.drop == null ||
        x.drop < 0 ||
        x.t1 <= x.t0 ||
        (x.known && x.raw > x.drop && x.h1 !== 0) ||
        (i > 0 && (x.t0 < rows[i - 1].t1 || x.h0 > rows[i - 1].h1)),
    )
  )
    return null
  const ceiling = o.totals?.[1] ?? b.p.hp
  const fixed = rows.filter((x) => x.known)
  const sum = (list, f) => list.reduce((v, x) => v + f(x), 0)
  const min = sum(fixed, (x) => (x.h1 === 0 ? 1 : x.raw))
  const max = Math.min(
    ceiling,
    sum(rows, (x) => (x.known ? Math.min(x.raw, x.drop) : x.drop)),
  )
  const capOnly = Math.min(
    ceiling,
    sum(rows, (x) => x.drop),
  )
  if (min > max) return null
  const allowed = rows.every((x) =>
    x.known ? x.inside === true : x.low != null && (x.h1 === 0 || x.low <= x.drop),
  )
  const calMin =
    min +
    sum(
      rows.filter((x) => !x.known),
      (x) => (x.h1 === 0 ? 1 : x.low),
    )
  const calMax = Math.min(
    ceiling,
    sum(rows, (x) => Math.min(x.drop, x.known ? x.raw : x.high)),
  )
  const conditional = allowed && calMin <= calMax ? [calMin, calMax] : null
  const t = L.f(o.duration)
  const paid = b.line.filter((e) => e.t <= t && e.x === 1)
  const ex = sum(
    paid.filter((e) => e.kind === 'mika'),
    (e) => e.d,
  )
  const other = sum(
    paid.filter((e) => e.kind !== 'mika'),
    (e) => e.d,
  )
  const inverse = (a) => (!o.totals || !a ? null : [ceiling - a[1], ceiling - a[0]])
  return {
    known: fixed.length,
    total: rows.length,
    min,
    max,
    conditional,
    capOnly,
    nonExFloor: o.totals ? ceiling - capOnly : null,
    lethal: rows.at(-1).h1 === 0,
    otherObserved: inverse([min, max]),
    otherConditional: inverse(conditional),
    ex,
    other,
    n: paid.filter((e) => e.kind === 'mika').length,
  }
}
// Keep one placement for the whole volley, for all tolerances.
function fitStats(q) {
  const n = (a, b) => a.filter((v) => v != null && v <= b).length
  const f = q.fit?.misses || [],
    prop = q.rows.map((r) =>
      r.tick != null && r.t0 != null && r.t1 != null
        ? Math.max(0, Math.round(r.t0 * 30) + 1 - r.tick, r.tick - Math.round(r.t1 * 30))
        : null,
    )
  return {
    n: q.timed,
    strict: q.matched,
    one: n(prop, 1),
    two: n(prop, 2),
    max: prop.some((x) => x != null) ? Math.max(...prop.filter((x) => x != null)) : null,
    fitTotal: q.fit?.total ?? 0,
    fit: q.fit?.inside ?? 0,
    fitOne: n(f, 1),
    fitTwo: n(f, 2),
    old: q.oldFit?.inside ?? 0,
    oldOne: n(q.oldFit?.misses || [], 1),
    oldTwo: n(q.oldFit?.misses || [], 2),
  }
}
if (typeof module !== 'undefined' && module.exports) Object.assign(module.exports, { amountBudget, fitStats })

// Distinguish one observed fee reading from repeats of the same battle tick.
function traceReview(L, b, traces) {
  const fee = new Map()
  for (const [v, t, cost] of traces || []) {
    if (cost == null) continue
    const tick = L.f(t)
    if (fee.has(tick) && fee.get(tick).cost !== cost) throw Error('同一刻有不一致的费用读数')
    const model = tick > b.p.limit ? null : Math.floor(L.cardsAt(b, tick).cost + 1e-8)
    fee.set(tick, { cost, model, tick, v, agrees: model === null ? null : model === cost })
  }
  const values = [...fee.values()]
  return {
    values,
    n: values.length,
    compared: values.filter((q) => q.agrees !== null).length,
    ok: values.filter((q) => q.agrees === true).length,
  }
}
function castReview(L, b, swaps) {
  return (swaps || []).map((row) => {
    const [
      step,
      slot,
      old,
      newCard,
      kind,
      v0,
      v1,
      t0,
      t1,
      c0,
      c1,
      oldLast,
      emptyStart,
      emptyLast,
      newAt,
      lo,
      hi,
      note,
    ] = row
    const cast = b.s.casts[step - 1]
    const same =
      cast && b.p.names[cast.x] === old && cast.idx === slot - 1 && b.p.names[cast.next] === newCard
    const sim = same ? cast.t : null
    const inside = sim == null ? null : L.f(t0) < sim && sim <= L.f(t1)
    const nextSame = (swaps || []).find((s) => s[1] === slot && s[0] > step)
    const reused =
      nextSame && nextSame[2] === newCard && nextSame[7] != null && t1 != null
        ? [Math.max(1, L.f(nextSame[7]) - L.f(t1) + 1), L.f(nextSame[8]) - L.f(t0) - 1]
        : null
    // The same unknown first payment is subtracted from both intervals.
    // Compare absolute ticks too. A same-slot payment can be certain before
    // the new card even when the two marginal delay ranges overlap.
    const obscuredThrough = Math.max(-1, ...[oldLast,emptyLast].filter(v=>v!=null).map(L.f))
    const paidWhileHidden = !!(reused && newAt!=null && obscuredThrough<L.f(newAt) && L.f(nextSame[8])<=obscuredThrough)
    return {
      step,
      slot,
      old,
      newCard,
      kind,
      v0,
      v1,
      t0,
      t1,
      c0,
      c1,
      oldLast,
      emptyStart,
      emptyLast,
      newAt,
      lo,
      hi,
      note,
      sim,
      inside,
      reused,
      early: paidWhileHidden || (reused != null && lo != null && reused[1] < lo),
    }
  })
}
function extraReview(L, b, list) {
  // Mark numbers can skip a cycle. Match to the indicated ordinal on the
  // calendar, never to whichever event is closest to the measurement.
  const marks = b.line.filter((e) => e.key === 'maki')
  const normals = b.line.filter((e) => e.kind === 'ns' && e.x === 1)
  const attacks = b.line.filter((e) => e.kind === 'aa' && e.x === 1)
  const planned = b.p.mikaMotion !== 'packet' && b.p.normal && b.p.sub ? L.emitMika(b.p, b.s, () => {}) : null
  return (list || []).map(([type, no, v0, t0, h0, v1, t1, h1, raw, note]) => {
    const part = type === 'meteor' ? 4 : Number(type.slice(2))
    const flat = type === 'flat' || type === 'flatNS'
    const inWindow = (t) => t > L.f(t0) && t <= L.f(t1)
    const selected = type === 'flat' || type.startsWith('aa') ? attacks : normals
    const conflict = flat ? selected.find((e) => e.nsNo === no && inWindow(e.t)) : null
    const summarized =
      type === 'flat' ? b.p.mikaMotion !== 'split' : type === 'flatNS' ? b.p.mikaMotion === 'packet' : false
    const e = flat
      ? conflict
      : type === 'banner'
        ? planned?.skills.find((s) => s.serial === no && s.t <= (b.kill ?? b.p.limit))
        : type === 'mark'
          ? marks.find((m) => m.markNo === no)
          : selected.find((m) => m.nsNo === no && m.nsPart === part)
    const icon =
      type === 'markEnd'
        ? marks.find((m) => m.markNo === no)?.end
        : type === 'akane'
          ? b.line.filter((m) => m.key === 'akane')[no - 1]?.t
          : type === 'critEnd'
            ? b.line.filter((m) => m.key === 'critical')[no - 1]?.end
            : null
    const when = icon ?? e?.t ?? null,
      inside = flat
        ? summarized || L.f(t1) > (b.kill ?? b.p.limit) || !selected.some((m) => m.nsNo === no)
          ? null
          : !conflict
        : when != null
          ? inWindow(when)
          : null
    const high = e?.scale ? Math.floor(e.base * e.scale * e.cm + 1e-7) : null
    const low = e?.scale ? Math.floor(e.base * e.scale * e.cm * e.low) : null
    return {
      type,
      no,
      v0,
      t0,
      h0,
      v1,
      t1,
      h1,
      raw,
      note,
      when,
      inside,
      high,
      low,
      amountOk: high != null && raw != null ? low <= raw && raw <= high : null,
      dealt: e?.scale ? e.d : null,
      drop: h0 - h1,
    }
  })
}
if (typeof module !== 'undefined' && module.exports)
  Object.assign(module.exports, { traceReview, castReview, extraReview })

// Post-hoc substitution keeps the same event times and buffs throughout.
// Only read the amounts at their respective EX ordinal and part. Preserve
// dynamic HP multipliers on unknown hits and clip overkill on this new path.
function evidenceSubstitution(L, b, o, clips, only = null) {
  const until = L.f(o.duration),
    orig = L.defaults(b.p.id),
    plan = L.parse(orig)
  if (
    !clips.length ||
    b.p.team !== orig.team ||
    b.p.terrain !== orig.terrain ||
    b.p.hp !== orig.hp ||
    b.p.limit < until ||
    b.p.phaseMode !== 'fixed'
  )
    return null
  const expected = plan.filter((op) => op.x === 1).length
  const n = plan.findLastIndex((op) => op.x === 1) + 1
  if (
    clips.length !== expected ||
    !plan.slice(0, n).every((op, i) => op.x === b.ops[i]?.x && op.target === b.ops[i]?.target)
  )
    return null
  const byAction = new Map()
  let serial = 0
  for (const [i, a] of b.s.casts.entries()) if (a.x === 1) byAction.set(i, ++serial)
  if (serial !== expected) return null
  const shots = b.events.filter((e) => e.kind === 'mika')
  if (shots.length !== expected * 11) return null
  const rows = clips.map((x, i) =>
    x.run === b.p.id && x.serial === i + 1 && x.hits.length === 11 ? x.hits : null,
  )
  if (rows.some((x) => !x)) return null
  const choices = [
    ['base', '原期望'],
    ['front', '仅代前十段'],
    ['tail', '仅代尾击'],
    ['read', '代入全部可读段'],
    ['capped', '再限制混伤上界'],
  ]
  if (clips.some((d) => d.possibleOther)) choices.push(['narrow', '再扣候选小字'])
  const table = (only ? [['single','仅代一段']] : choices).map(([id, label]) => {
    let hp = b.p.hp,
      remain = hp,
      kill = null,
      last = null,
      tailPre = null,
      tailPost = null,
      substituted = 0,
      capped = 0,
      over = 0
    let mika = 0,
      others = 0
    for (const e of b.events) {
      if (!e.scale) continue
      const ex = e.kind === 'mika'
      let raw = Math.floor(e.mean * (ex ? 1 + hp / b.p.hp : 1))
      if (ex) {
        const i = byAction.get(e.group) - 1
        const hit = rows[i][e.part - 1]
        const value = hit[6],
          known = value != null && !['mix', 'bound', 'miss', 'overlap', 'missing'].includes(hit[7])
        const limitMixed = id === 'capped' || id === 'narrow'
        const sub = only ? (i+1===only.serial && e.part===only.part) :
            id === 'read' || limitMixed || id === (e.part === 11 ? 'tail' : 'front')
        if (known && sub) {
          raw = value
          if (e.t <= until) substituted++
        }
        if (!known && limitMixed && hit[2] != null && hit[5] != null && hit[5] > 0) {
          const cap = hit[2] - hit[5] - (id === 'narrow' ? (clips[i].possibleOther?.[e.part] ?? 0) : 0)
          if (raw > cap && e.t <= until) capped++
          raw = Math.min(raw, cap)
        }
        if (e.part === 11 && i === expected - 1) {
          last = e.t
          tailPre = hp
          tailPost = Math.max(0, hp - raw)
        }
      }
      const d = Math.min(hp, raw)
      hp -= d
      if (e.t <= until) {
        remain = hp
        if (ex) mika += d
        else others += d
      }
      if (hp === 0) {
        kill = e.t
        over = raw - d
        break
      }
    }
    return { id, label, remain, last, tailPre, tailPost, kill, substituted, capped, over, mika, others }
  })
  return table
}
if (typeof module !== 'undefined' && module.exports) Object.assign(module.exports, { evidenceSubstitution })

// Match corresponding EX boundaries rather than the same video tick. The
// rows telescope to the HP difference at the clip end. Neither observed HP
// nor timing is written into the simulated path. Keep all HP drops in the
// window, including other students, and treat overkill as zero HP beyond death.
function alignedLedger9(L,b,o,clips) {
 if(!clips?.length || !o || b.p.hp!==7000000 || b.p.limit<L.f(o.duration))return null
 const ref=L.defaults(b.p.id), expected=L.parse(ref)
 const last=expected.findLastIndex(v=>v.x===1)
 if(last<0||ref.team!==b.p.team||clips.length!==expected.filter(v=>v.x===1).length||
  !expected.slice(0,last+1).every((v,i)=>v.x===b.ops[i]?.x&&v.target===b.ops[i].target))return null
 const rows=[]
 let obsHP=b.p.hp,simHP=b.p.hp
 const take=(label,serial,kind,at,h,t,model,v)=>{
   if(!(h>=0&&h<=obsHP&&model>=0&&model<=simHP))throw Error('分段账目中的血量未按顺序递减。')
   const actual=obsHP-h, predicted=simHP-model
   rows.push({label,serial,kind,at,h,t,model,v,actual,predicted,diff:actual-predicted,gap:model-h,wall:diagnosticHP(b,L.f(at))-h})
   obsHP=h;simHP=model
 }
 for(const d of clips) {
  if(d.run!==b.p.id||d.hits.length!==11)return null
  const group=b.groups[d.serial-1]
  const shots=b.line.filter(v=>v.kind==='mika'&&v.group===group?.cast)
  const first=shots[0],tail=shots[10],a=d.hits[0],z=d.hits[10]
  if(!first||!tail||first.part!==1||tail.part!==11||tail.t>L.f(o.duration)) return null
  take(d.serial===1?'首段之前':'第 '+d.serial+' 发之前',d.serial,'before',a[1],a[2],first.t,first.h+first.d,a[0])
  take('第 '+d.serial+' 发连射至尾击前',d.serial,'body',z[1],z[2],tail.t,tail.h+tail.d,z[0])
  take('第 '+d.serial+' 发尾击窗',d.serial,'tail',z[4],z[5],tail.t,tail.h,z[3])
 }
 const goal=L.f(o.duration)
 take('末发后至实战结束',0,'close',o.duration,0,goal,diagnosticHP(b,goal),null)
 return rows
}
if(typeof module!=='undefined' && module.exports)Object.assign(module.exports,{alignedLedger9})

// An arithmetic identity for raw damage, not a causal attribution. First
// change only the HP input. Then condition on a hit. The final difference
// includes both the realized roll and any errors in the assumed parameters.
// In mixed windows use the largest observed HP and report the other
// endpoint separately. These values never enter the forward simulator.
function singleGap9(b,q,row){
  if(!q.g || row.h0==null || row.h0>b.p.hp || row.h1==null) return null
  const e=b.line.find(e=>e.kind==='mika'&&e.group===q.g.cast&&e.part===row.part)
  if(!e||!e.hit||e.pc!==1||e.bonus||e.low>=1||!e.base) return null
  const meanAt=hp=>Math.floor(e.mean*(1+hp/b.p.hp))
  const onHit=hp=>Math.floor(e.mean*(1+hp/b.p.hp)/e.hit)
  const first=meanAt(row.h0), hit=onHit(row.h0)
  const left=row.known?row.raw-hit:null
  const hMin=row.h1===0?1:row.known?Math.min(row.h0,row.h1+row.raw):row.h1
  const rank=(v,h)=>Math.max(0,Math.min(100,100*(v/(e.base*e.scale*e.cm*(1+h/b.p.hp))-e.low)/(1-e.low)))
  const rankLow=row.inside?rank(row.raw,row.h0):null
  const rankHigh=row.inside?rank(row.raw+1,hMin):null
  const modelPre=e.h+e.d
  return {pre:modelPre,original:e.raw,hMin,first,hit,hitMin:onHit(hMin),hpDelta:first-e.raw,hitDelta:hit-first,left,
     total:row.known?row.raw-e.raw:null,rankLow,rankHigh}
}
if(typeof module!=='undefined'&&module.exports)Object.assign(module.exports,{singleGap9})

// Keep the rest of the team and the event order fixed. Later EX amounts
// still respond to the new HP. A hit after the cutoff cannot explain the
// observed difference at that cutoff.
function onlyThisHit9(L,b,o,clips,q,row){
 if(!row.known||row.tick==null||row.tick>L.f(o.duration))return null
 const single=evidenceSubstitution(L,b,o,clips,{serial:q.serial,part:row.part})?.[0]
 return single?.substituted===1?single:null
}
if(typeof module!=='undefined'&&module.exports)Object.assign(module.exports,{onlyThisHit9})

// Necessary conditions for the second tail amount and a clear by the
// observed deadline. The incoming HP is free, so no prefix fit is needed.
// At maximal damage, each residual HP function is monotone on integer HP.
// First find the HP required by the raw amount, then the largest HP the
// entire remaining schedule could clear. Intersecting is necessary only.
function secondTailBound9(L,b,o,clips) {
 if(!clips?.length||!o||b.p.hp!==7000000||b.p.phaseMode!=='fixed'||b.p.limit<L.f(o.duration))return null
 const c=L.defaults(b.p.id), ops=L.parse(c)
 const d=clips.find(d=>d.run===b.p.id&&d.serial===2)
 const tail=b.groups[1]
 if(!tail||c.team!==b.p.team||c.terrain!==b.p.terrain||!d)return null
 if(!ops.slice(0,ops.findLastIndex(e=>e.x===1)+1).every((e,i)=>b.ops[i]?.x===e.x&&b.ops[i].target===e.target))return null
 const target=d.hits[10][6],h0=d.hits[10][2],H=b.p.hp,T=L.f(o.duration)
 if(!Number.isInteger(target)||target<=0||h0>H)return null
 const at=b.events.findIndex(e=>e.kind==='mika'&&e.group===tail.cast&&e.part===11)
 if(at<0||b.events[at].t>T)return null
 const costs=b.events.slice(at).filter(e=>e.scale&&e.t<=T).map(e=>({base:e.base*(e.scale+e.bonus*e.segments)*e.cm,byHP:e.kind==='mika'}))
 if(!costs.length||costs.some(e=>!Number.isFinite(e.base)||e.base<0||(e.byHP&&e.base>=H)))return null
 const raw=(e,h)=>Math.floor(e.base*(e.byHP?1+h/H:1)+1e-7)
 const first=h=>raw(costs[0],h)
 const after=h=>costs.reduce((hp,e)=>Math.max(0,hp-raw(e,hp)),h)
 const lastTrue=f=>{
  let lo=0,hi=H+1
  while(hi>lo+1){let m=Math.floor((lo+hi)/2);if(f(m))lo=m;else hi=m}
  return lo
 }
 const need=first(H)<target?null:first(1)>=target?1:lastTrue(h=>first(h)<target)+1
 const limit=lastTrue(h=>after(h)===0)
 const bound=limit?first(limit):0
 return {target,h0,at:b.events[at].t,T,need,limit,bound,cap:first(h0),remaining:need===null?null:after(need),events:costs.length,compatible:need!==null&&need<=limit}
}
if(typeof module!=='undefined'&&module.exports)Object.assign(module.exports,{secondTailBound9})
