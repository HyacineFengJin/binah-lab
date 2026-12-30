'use strict'
// Forward replay. No observed HP or raw amount enters the simulated attack path.
// Only the duration is passed to the same scheduler as the main audit.
const fs = require('node:fs'),
  p = require('node:path'),
  A = require('node:assert/strict')
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads')
const base = p.resolve(__dirname, fs.existsSync(p.resolve(__dirname, '../../model.js')) ? '../..' : '../v09')
const from = (f) => require(p.join(base, f))
const L = from('model.js'),
  V = from('variants.js'),
  H = from('holdout.json')
const allObs = { ...from('observations.json'), ...H.observations }
const allClips = [...from('records.json').bursts, ...H.records.bursts]
const rows = [
  ['field', '保留原输入', 'S39 原参数'],
  ['field', null, 'S39 T777'],
  ['field', '试专三 T877', 'S39 T877'],
  ['hestia', null, '上神'],
  ['otogi', null, '恋结御伽'],
  ['snow', null, '踏雪'],
  ['yumi', null, '佑米子'],
  ['city', null, 'S55 市街'],
  ['yeming', null, '夜明绘师'],
]
const PRINT = 6
const percent = (x, n) => (n ? +((100 * x) / n).toFixed(PRINT) : null)
const rounded = (x) => (x == null ? null : +x.toFixed(PRINT))
const avg = (x, n) => (n ? rounded(x / n) : null)
const q = (a, n, u) => (n ? a[Math.floor((n - 1) * u)] : null)
const qs = (a, n) => [0.05, 0.5, 0.95].map((u) => q(a, n, u))
const rowSum = (a) => {
  let x = 0
  for (let i = 0; i < a.length; i++) x += a[i]
  return x
}
const stats = (a) => {
  a.sort()
  const [p05, median, p95] = qs(a, a.length)
  return { n: a.length, p05, median, p95, mean: rowSum(a) / a.length }
}
const ci = (x, n) => {
  if (!n) return [null, null]
  const z = 1.959963984540054,
    r = x / n,
    c = r + (z * z) / (2 * n),
    d = z * Math.sqrt((r * (1 - r) + (z * z) / (4 * n)) / n),
    a = 1 + (z * z) / n
  return [percent(Math.max(0, c - d), a), percent(Math.min(a, c + d), a)]
}
const setup = ([id, name, label]) => {
  const v = V.scenarios(L, id).find((v) => (name ? v.name === name : v.recommended))
  const o = allObs[id]
  const r = allClips.find((r) => r.run === id && r.serial === 2).hits[10]
  const c = { ...v.c, goal: o.duration }
  A.equal(c.phaseMode, 'fixed')
  A.equal(c.seed, 39)
  const b = L.compile(c),
    H = c.hp,
    T = L.f(o.duration)
  A.equal(H, 7000000)
  A.equal(b.s.casts.length, b.ops.length)
  const events = b.events.filter((e) => e.scale > 0),
    j = events.findIndex((e) => e.kind === 'mika' && e.part === 11 && e.group === b.groups[1].cast)
  const x = events[j]
  A(x.t < T)
  A.equal(x.segments, 1)
  A.equal(x.pc, 1)
  A.equal(x.bonus, 0)
  A(x.hit > 0)
  A(r[6] > 0)
  A(r[5] > 0)
  A(r[2] - r[5] >= r[6])
  const raw = r[6],
    h0 = r[2],
    hmin = r[5] + raw,
    u = x.base * x.scale * x.cm
  const rank = (h, z) => (z / (u * (1 + h / H)) - x.low) / (1 - x.low)
  const minRank = rank(h0, raw),
    maxRank = rank(hmin, raw + 1)
  const video =
    'https://www.bilibili.com/video/' +
    o.video +
    '/?' +
    (id === 'snow' ? 'p=1&' : '') +
    't=' +
    Math.floor(r[0])
  return { id, c, v, b, T, H, x, events, j, r, raw, h0, hmin, u, minRank, maxRank, label, video }
}
// Match event sampling and exact PRNG consumption in model.js. When the
// second tail lands, also record its pre-HP and roll BEFORE flooring.
function simulate(S, N) {
  const { c, H, T, events, j, b } = S,
    baseRand = L.generator(c.seed),
    checkRand = L.generator(c.seed)
  let nRand = 0
  const rand = () => {
    nRand++
    return baseRand()
  }
  const nf = Math.min(100000, N),
    nb = Math.min(nf, 128)
  const hitHP = Array.from({ length: b.groups.length }, () => new Uint32Array(nf))
  const floorHP = new Uint32Array(nf),
    floorKills = new Uint32Array(nf),
    endDamage = new Uint32Array(nf)
  let wins = 0
  const raw2 = new Uint32Array(N),
    before = new Uint32Array(N),
    kill = new Uint16Array(N),
    roll = new Float64Array(N)
  const fills = new Uint32Array(hitHP.length)
  for (let k = 0; k < N; k++) {
    let hp = H,
      at = H,
      stop = 65535,
      tail = 0
    roll[k] = -1
    for (let s = 0; s < events.length; s++) {
      const e = events[s]
      const mika = e.kind === 'mika'
      let total = 0
      const scale = e.scale / e.segments
      for (let m = 0; m < e.segments; m++) {
        if (rand() >= e.hit) continue
        const crit = rand() < e.pc ? e.cm : 1
        const u = rand()
        if (s === j) roll[k] = u
        total += scale * crit * (e.low + (1 - e.low) * u)
        if (e.bonus && rand() < e.hit)
          total += e.bonus * (rand() < e.pc ? e.cm : 1) * (e.low + (1 - e.low) * rand())
      }
      const r = Math.floor(total * e.base * (mika ? 1 + hp / H : 1))
      if (s === j) {
        raw2[k] = r
        before[k] = hp
      }
      hp = Math.max(0, hp - r)
      if (e.t <= T) at = hp
      if (k < nf && mika && e.part === 11) {
        hitHP[tail][fills[tail]++] = hp
        tail++
      }
      if (hp === 0) {
        stop = e.t
        break
      }
    }
    A(before[k] > raw2[k] && before[k] > 0)
    A((raw2[k] === 0) === roll[k] < 0)
    kill[k] = stop
    if (k < nf) {
      if (stop <= T) wins++
      floorKills[k] = stop
      floorHP[k] = at
      endDamage[k] = H - hp
      if (k < nb) {
        const trace = L.battle(b.p, b.events, true, checkRand)
        const tail = trace.line.find((e) => e.kind === 'mika' && e.part === 11 && e.group === S.x.group)
        A.equal(stop, trace.kill ?? 65535)
        A.equal(at, trace.goalHP)
        A.equal(hp, trace.hp)
        A.equal(raw2[k], tail.raw)
        A.equal(before[k], tail.h + tail.d)
      }
    }
  }
  A(nRand < 2 ** 32, 'PRNG period exceeded')
  const a = L.trials(c, nf)
  A.equal(a.wins, wins)
  A.deepEqual(a.goal, stats(floorHP))
  A.deepEqual(a.damage, stats(endDamage))
  A.deepEqual(a.kills, stats(floorKills.filter((x) => x < 65535)))
  A.equal(a.byHit.length, hitHP.length)
  for (const [i, x] of a.byHit.entries())
    A.deepEqual(x, { id: i + 1, ...stats(hitHP[i].subarray(0, fills[i])) })
  if (nf === 100000) {
    const stored = from(S.id === 'yeming' ? 'results/test7/audit.json' : 'results/audit/audit.json')[
      S.id
    ].cases.find((x) => x.name === S.v.name).trial
    A.equal(a.wins, stored.wins)
    A.deepEqual(a.goal, stored.atEnd)
    A.deepEqual(a.kills, stored.killTicks)
  }
  return { N, raw2, before, kill, roll, nRand, nf, nb, wins }
}
// Same simulated roll and same already-established membership. Only the
// amount used for the comparison is evaluated at fixed pre-hit HP. The
// trajectory and the kill flag are NEVER recomputed from this substitution.
const hpControl = (S, out) => {
  const { N, before, raw2, roll, kill } = out
  const { T, raw, x, u, label, hmin, h0, H } = S
  const fixed = (r, h) =>
    r < 0 ? 0 : Math.floor(x.scale * x.cm * (x.low + (1 - x.low) * r) * x.base * (1 + h / H))
  let need = Math.ceil(H * (raw / u - 1))
  while (fixed(1, need) < raw) need++
  while (fixed(1, need - 1) >= raw) need--
  const groups = []
  for (const stop of [65535, T]) {
    let n = 0,
      passed = 0,
      possible = 0,
      ge = 0,
      geH = 0,
      geL = 0,
      sumH = 0,
      sumR = 0,
      sumP = 0,
      onlyH = 0,
      onlyR = 0
    for (let k = 0; k < N; k++) {
      if (kill[k] > stop) continue
      n++
      const r = roll[k],
        d = raw2[k],
        dH = fixed(r, h0),
        dL = fixed(r, hmin)
      A.equal(fixed(r, before[k]), d)
      if (d >= raw) A(before[k] >= need)
      passed += r >= 0
      possible += before[k] >= need
      ge += d >= raw
      geH += dH >= raw
      geL += dL >= raw
      sumH += dH
      sumR += d
      sumP += before[k]
      onlyH += dH >= raw && d < raw
      onlyR += dH < raw && d >= raw
    }
    A.equal(geH - ge, onlyH - onlyR)
    groups.push([
      label,
      stop === 65535 ? '全部' : '不晚于录像',
      n,
      passed,
      raw,
      need,
      possible,
      percent(possible, n),
      avg(sumP, n),
      ge,
      percent(ge, n),
      percent(ge, possible),
      hmin,
      geL,
      percent(geL, n),
      h0,
      geH,
      percent(geH, n),
      avg(sumR, n),
      avg(sumH, n),
      avg(sumR - sumH, n),
      onlyR,
      onlyH,
    ])
  }
  return groups
}
const allFields = [
  '分组',
  '样例',
  '方案',
  '筛选',
  '放宽秒',
  '局数',
  '占全部百分比',
  '第二尾命中数',
  '命中率百分比',
  '第二尾前平均HP',
  '第二尾原伤均值含未命中',
  '原伤P05',
  '原伤P50',
  '原伤P95',
  '命中时原伤均值',
  '实读原伤',
  '实读减本组均值',
  '达到实读局数',
  '至少同高百分比',
  '至少同高Wilson下界百分比',
  '至少同高Wilson上界百分比',
  '命中后至少同高百分比',
  '命中后平均浮动分位',
  '浮动分位P05',
  '浮动分位P50',
  '浮动分位P95',
  '实测最低分位及以上命中数',
  '命中后达到实测最低分位百分比',
  '命中后达到实测最高分位百分比',
  '原片',
]
const summarize = (S, out) => {
  const { N, before, raw2, roll, kill } = out
  const { T, raw, minRank, maxRank, label, id, v, video } = S
  const groups = []
  const feasible = minRank <= 1 && maxRank >= 0
  const sortRaw = new Uint32Array(N),
    sortU = new Float64Array(N)
  for (const delta of [null, 0, 1, 5, 10, 20]) {
    const stop = delta == null ? 65535 : T + 30 * delta
    let n = 0,
      m = 0,
      p = 0,
      r = 0,
      u = 0,
      ge = 0,
      gu = 0,
      gh = 0
    for (let k = 0; k < N; k++) {
      if (kill[k] > stop) continue
      sortRaw[n++] = raw2[k]
      p += before[k]
      r += raw2[k]
      ge += raw2[k] >= raw
      if (roll[k] < 0) continue
      sortU[m++] = roll[k]
      u += roll[k]
      gu += roll[k] >= minRank
      gh += roll[k] >= maxRank
    }
    if (delta === null) {
      A.equal(n, N)
      A(Math.abs(m / n - S.x.hit) < 0.01)
      A(Math.abs(u / m - 0.5) < 0.02)
    }
    const rawQ = qs(sortRaw.subarray(0, n).sort(), n)
    const rollQ = qs(sortU.subarray(0, m).sort(), m).map((x) => (x == null ? null : rounded(100 * x)))
    const action = delta === null ? '全部' : delta === 0 ? '不晚于录像' : '放宽'
    groups.push([
      label,
      id,
      v.name,
      action,
      delta,
      n,
      percent(n, N),
      m,
      percent(m, n),
      avg(p, n),
      avg(r, n),
      ...rawQ,
      avg(r, m),
      raw,
      avg(raw * n - r, n),
      ge,
      percent(ge, n),
      ...ci(ge, n),
      percent(ge, m),
      percent(u, m),
      ...rollQ,
      feasible ? gu : null,
      feasible ? percent(gu, m) : null,
      feasible ? percent(gh, m) : null,
      video,
    ])
  }
  return groups
}
const sampleCase = ({ index, N }) => {
  const S = setup(rows[index]),
    out = simulate(S, N),
    groups = summarize(S, out)
  const feasible = S.minRank <= 1 && S.maxRank >= 0
  const test = [
    S.label,
    S.id,
    S.v.name,
    S.c.seed,
    out.nb,
    out.nf,
    out.wins,
    N,
    out.nRand,
    2 ** 32 - out.nRand,
    S.T,
    S.x.t,
    S.h0,
    S.hmin,
    S.raw,
    S.r[7],
    S.x.hit,
    feasible ? S.minRank * 100 : null,
    feasible ? S.maxRank * 100 : null,
    S.x.tags,
    S.video,
  ]
  return { index, groups, test, hp: hpControl(S, out) }
}
const csv = (name, head, rows) => {
  A(
    rows.every((x) => x.length === head.length),
    [name, head.length, rows[0]?.length].join('/'),
  )
  const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"'
  fs.writeFileSync(
    p.join(__dirname, name + '.csv'),
    '\ufeff' + [head, ...rows].map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n',
  )
}
async function main() {
  const N = Number(process.argv[2] ?? 1500000),
    jobs = Number(process.argv[3] ?? 2)
  A(Number.isInteger(N) && N >= 10000 && N <= 1800000)
  A(Number.isInteger(jobs) && jobs > 0 && jobs <= rows.length)
  const results = []
  let i = 0
  async function worker() {
    while (i < rows.length) {
      const index = i++
      const r = await new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: { index, N } })
        let response
        worker.on('message', (x) => (response = x))
        worker.on('error', reject)
        worker.on('exit', (code) =>
          code || !response ? reject(new Error('worker stopped at ' + index)) : resolve(response),
        )
      })
      results[index] = r
      console.log(r.test[0], r.groups[0][5], r.groups[1][5], r.groups[1][10], r.groups[1][18], r.test[8])
    }
  }
  await Promise.all(Array.from({ length: jobs }, worker))
  csv(
    'selection',
    allFields,
    results.flatMap((x) => x.groups),
  )
  csv(
    'hpcontrol',
    [
      '分组',
      '筛选',
      '局数',
      '命中局数',
      '实读',
      '达到实读所需最低HP',
      '前血足够局数',
      '前血足够比例百分比',
      '平均前血',
      '动态达到实读局数',
      '动态达到实读百分比',
      '前血足够时达到实读百分比',
      '固定低端前血',
      '固定低端达到实读局数',
      '固定低端达到实读百分比',
      '固定窗前HP',
      '固定窗前达到实读局数',
      '固定窗前达到实读百分比',
      '动态原伤均值',
      '固定窗前原伤均值',
      '动态减固定均值',
      '仅动态达到实读',
      '仅固定窗前达到实读',
    ],
    results.flatMap((x) => x.hp),
  )
  csv(
    'crosscheck',
    [
      '分组',
      '样例',
      '方案',
      '随机种子',
      '与逐事件对账局数',
      '与汇总对账局数',
      '对账中不晚于录像',
      '试算总数',
      '伪随机数调用数',
      '剩余周期',
      '录像结算刻',
      '模型第二尾刻',
      '窗前HP',
      '可能的最低段前HP',
      '实读原伤',
      '原伤依据',
      '命中率',
      '实读浮动分位下界',
      '实读浮动分位上界',
      '增益',
      '原片',
    ],
    results.map((x) => x.test),
  )
}
if (!isMainThread) parentPort.postMessage(sampleCase(workerData))
else if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
module.exports = { setup, rows, csv, L, base }
