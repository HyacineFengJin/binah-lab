'use strict'
// Replays do not take HP labels as inputs. Duration is used only for
// the secondary Monte Carlo and accounting reports.
const fs = require('node:fs'),
  path = require('node:path'),
  A = require('node:assert/strict')
const L = require('./model'),
  M = require('./microscope'),
  V = require('./variants'),
  E = require('./evidence')
const independent=process.argv[4]==='yeming'?require('./holdout.json'):null
const obs = independent?independent.observations:require('./observations.json'),
  data = independent?independent.records:require('./records.json')
const out = path.resolve(process.argv[2] || 'results/audit')
const count = Number(process.argv[3] || 20000)
A(Number.isInteger(count) && count >= 0 && count <= 1000000)
fs.mkdirSync(path.join(out, 'plans'), { recursive: true })
function csv(name, rows) {
  A(
    rows.every((a) => a.length === rows[0].length),
    name,
  )
  const quote = (u) => '"' + String(u ?? '').replaceAll('"', '""') + '"'
  fs.writeFileSync(
    path.join(out, name + '.csv'),
    '\ufeff' + rows.map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n',
  )
}
const s = (t) => (t == null ? null : +(t / 30).toFixed(3))
const digit = (v) => (v == null ? '' : v ? 1 : 0)
const add = (rows, key) => rows.reduce((v, row) => v + (row[key] || 0), 0)
const link = (v, sec) =>
  'https://www.bilibili.com/video/' +
  v +
  '/?' +
  (v === obs.snow?.video ? 'p=1&' : '') +
  't=' +
  Math.floor(sec || 0)
const table = (a) => [a.split(' ')]
const profile = table(
  '样例 视频 学生 等级 星级 专武等级或情景上限 羁绊 装备 面板攻击 技能 视频秒 来源说明 复核版输入 原片',
)
const detail = table(
  '样例 方案 轮 段 耗费前视频秒 耗费前战斗秒 耗费后视频秒 耗费后战斗秒 跳血前视频秒 跳血前战斗秒 原HP 跳血后视频秒 跳血后战斗秒 现HP 区间全队掉血 可拆金额 证据 回放秒 时刻在窗内 距窗口刻数 模型段距刻数 回放原伤 同血下界 同血上界 金额可解释 本段增益 读帧说明 原片 读数减模型原伤 同血余量下 同血余量上 样例名 复核版对时点敏感 疑似同窗其他伤害 若同窗则主击至多',
)
const draw = table('样例 视频秒 战斗秒 槽位 涉及卡 状态 画面费用 模型费用 费用相同 模型逻辑牌 备注 原片')
const budgets = table(
  '样例 方案 已知段 总段 读数确定的有效伤害下限 混伤全给未花上限 全部只按血差上限 仅按血差非EX下限 命中假设下限 命中假设上限 实战其余伤害下限 实战其余伤害上限 条件其余伤害下限 条件其余伤害上限 模型EX同期 模型其他同期',
)
const compare = table(
  '样例 方案 后援支援 各轮四效齐段数 可解释 可比金额 时间严格命中 宽一刻 宽两刻 有时间窗 录像秒 模型击杀秒 晚几秒 同期剩血 未花同期 未花结算 未花少打 牌锁解除秒 末发费用达成秒 末发实际秒 末发主要限制 补牌改零后末发秒 补牌改零后击杀秒 结算后普攻 结算后自动技能 结算后EX伤害 随机样本 不晚于录像局数 击杀秒中位数 解释 可导入文件',
)
const windows = table(
  '样例 方案 起点 终点 实掉 模型掉 模型少打 同窗理论上限 同窗仍差 两端各放宽0.5秒及1万后仍差 视频链接',
)
const timing = table(
  '样例 方案 轮 当前出手秒 可移动出手秒 当前命中 当前放宽一刻 当前放宽两刻 窗口数 局部平移后 再宽一刻 再宽两刻 旧段距平移后 旧放宽一刻 旧放宽两刻 估段距用样本',
)
const swaps = table(
  '样例 复核方案 步 槽 原牌 补入 读数类型 支付前视频秒 支付后视频秒 支付前战斗秒 支付后战斗秒 支付前费 支付后费 末见旧牌秒 初见空槽秒 末见空槽秒 初见新牌秒 补牌最短刻 补牌最长刻 模型支付秒 槽牌和支付窗一致 同槽次付最短刻 同槽次付最长刻 次付早于补牌下界 说明 原片',
)
const extra = table(
  '样例 方案 类型 轮 视频秒前 战斗秒前 起始HP 视频秒后 战斗秒后 结束HP 总血差 可拆金额 模型事件秒 时刻相符 命中最低 命中最高 范围相容 模型有效额 说明 原片',
)
const substitution = table(
  '样例 方案 对照 换入成功段 触发上限段 录像末余血 末发尾击秒 末击前HP 末击后HP 预计击杀秒 击杀溢出 同期未花EX 同期其他伤害 是否主复核',
)
const ledger = table(
  '样例 方案 轮 攻击 支援 四效段数 估计出手秒 首段秒 尾击秒 前十段实读数 模型前十段原伤 可拆前段原伤 模型同组原伤 可读尾击原伤 模型尾击原伤 末段前实HP 末段前模型HP 尾击后实HP 尾击后模型HP 读数−回放尾击 是否复核 原片',
)
const waits = table(
  '样例 方案 主复核 录像秒 尾击序号 尾击秒 尾击亲自击杀局数 截至该刻击杀 该刻后击杀 后续中位秒 后续均值秒 后续P05秒 后续P95秒 未击杀 试算数',
)
const bins = table(
  '样例 方案 主复核 尾击序号 同刻结束后余血下界 余血上界 局数 后续成功局数 占总局数百分比 补刀P05秒 补刀中位秒 补刀P95秒 补刀均值秒',
)
const report = {}
for (const [id, o] of Object.entries(obs)) {
  const variants = V.scenarios(L, id),
    review = variants.find((x) => x.recommended) ?? variants[0]
  const clips = data.bursts.filter((x) => x.run === id)
  const b = L.compile(review.c)
  const trace = data.traces[id] ?? []
  const expectedNames = L.places[L.defaults(id).team]
  for (const [i, [, lv, stars, w, bond, gear, atk, skill, v]] of (data.panels[id] ?? []).entries()) {
    profile.push([
      id,
      o.video,
      expectedNames[i],
      lv,
      stars,
      w,
      bond,
      gear,
      atk,
      skill,
      v,
      data.info[id][1],
      review.c.atk[i],
      link(o.video, v),
    ])
  }
  for (const [v, t, fee, slot, card, stage, note] of trace) {
    const state = L.cardsAt(b, L.f(t))
    draw.push([
      id,
      v,
      t,
      slot,
      card,
      stage,
      fee,
      +state.cost.toFixed(5),
      fee == null ? null : digit(fee === Math.floor(state.cost + 1e-8)),
      expectedNames[state.ids[slot - 1]],
      note,
      link(o.video, v),
    ])
  }
  const counts = M.traceReview(L, b, trace)
  const replays = M.castReview(L, b, data.swaps[id])
  for (const a of replays)
    swaps.push([
      id,
      review.name,
      a.step,
      a.slot,
      a.old,
      a.newCard,
      a.kind,
      a.v0,
      a.v1,
      a.t0,
      a.t1,
      a.c0,
      a.c1,
      a.oldLast,
      a.emptyStart,
      a.emptyLast,
      a.newAt,
      a.lo,
      a.hi,
      s(a.sim),
      digit(a.inside),
      ...(a.reused || [null, null]),
      digit(a.reused ? a.early : null),
      a.note,
      link(o.video, a.v0),
    ])
  const group = (report[id] = {
    duration: o.duration,
    video: o.video,
    review: review.name,
    fee: { ok: counts.ok, total: counts.n },
    swaps: {
      ok: replays.filter((v) => v.inside).length,
      total: replays.length,
      early: replays.filter((v) => v.early).length,
    },
    cases: [],
  })
  for (const [j, { name, c, why }] of variants.entries()) {
    const m = L.compile(c),
      end = M.endAudit(L, m, o),
      free = L.compile({ ...c, draw: 0 }),
      hand = E.auditHand(L, m, o)
    const all = clips.map((d) => M.compareVolley(L, m, d)),
      metrics = all.map(M.fitStats)
    for (const [i, q] of all.entries()) {
      const tail = q.rows[10]
      const front = q.rows.slice(0, 10),
        known = front.filter((x) => x.known)
      const endEvent = m.line.find((e) => e.group === q.g?.cast && e.kind === 'mika' && e.part === 11)
      ledger.push([
        id,
        name,
        q.serial,
        c.atk[1],
        c.support,
        q.g?.full,
        s(q.g?.t),
        s(q.rows[0]?.tick),
        s(tail.tick),
        known.length,
        add(front, 'pred'),
        add(known, 'raw'),
        add(known, 'pred'),
        tail.raw,
        tail.pred,
        tail.h0,
        endEvent ? endEvent.h + endEvent.d : null,
        tail.h1,
        endEvent?.h,
        tail.known && tail.pred != null ? tail.raw - tail.pred : null,
        digit(variants[j] === review),
        link(o.video, tail.v0),
      ])
    }
    const bank = M.amountBudget(L, m, o, clips)
    const effects = M.evidenceSubstitution(L, m, o, clips)
    if (effects)
      for (const v of effects)
        substitution.push([
          id,
          name,
          v.label,
          v.substituted,
          v.capped,
          v.remain,
          s(v.last),
          v.tailPre,
          v.tailPost,
          s(v.kill),
          v.over,
          v.mika,
          v.others,
          digit(variants[j] === review),
        ])
    const outside = M.extraReview(L, m, data.extra[id])
    for (const a of outside)
      extra.push([
        id,
        name,
        a.type,
        a.no,
        a.v0,
        a.t0,
        a.h0,
        a.v1,
        a.t1,
        a.h1,
        a.drop,
        a.raw,
        s(a.when),
        digit(a.inside),
        a.low,
        a.high,
        digit(a.amountOk),
        a.dealt,
        a.note,
        link(o.video, a.v0),
      ])
    const job = 'plans/' + id + '-' + String(j).padStart(2, '0') + '.json'
    fs.writeFileSync(
      path.join(out, job),
      JSON.stringify({ format: 'binah-lab-4', config: c }, null, 2) + '\n',
    )
    const trial = count ? L.trials({ ...c, goal: o.duration }, count, true) : null
    A(!trial || trial.count === count)
    if (trial?.cleanup) {
      const anchor = trial.cleanup,
        delay = anchor.delay
      const head = [id, name, digit(variants[j] === review)]
      waits.push([
        ...head,
        o.duration,
        anchor.serial,
        s(anchor.at),
        anchor.direct,
        anchor.bins[0].n,
        delay?.n || 0,
        s(delay?.median),
        s(delay?.mean),
        s(delay?.p05),
        s(delay?.p95),
        count - (trial.kills?.n || 0),
        count,
      ])
      for (const [j, q] of anchor.bins.entries())
        bins.push([
          ...head,
          anchor.serial,
          j ? anchor.bins[j - 1].upper + 1 : 0,
          q.upper,
          q.n,
          q.delay?.n || 0,
          +((100 * q.n) / count).toFixed(5),
          s(q.delay?.p05),
          s(q.delay?.median),
          s(q.delay?.p95),
          s(q.delay?.mean),
        ])
      A.equal(
        anchor.bins.reduce((n, r) => n + r.n, 0),
        count,
      )
      A.equal((delay?.n || 0) + anchor.bins[0].n, trial.kills?.n || 0)
      A(anchor.bins[0].n >= anchor.direct)
    }
    const sec = s(m.kill)
    const hits = Object.fromEntries(
      ['n', 'strict', 'one', 'two', 'fitTotal', 'fit', 'fitOne', 'fitTwo', 'old', 'oldOne', 'oldTwo'].map(
        (k) => [k, add(metrics, k)],
      ),
    )
    group.cases.push({
      name,
      why,
      config: job,
      budget: bank,
      kill: sec,
      remaining: end.h,
      delta: s(m.kill === null ? null : m.kill - end.t),
      timing: hits,
      amount: [add(all, 'inside'), add(all, 'compared')],
      hand: [hand.passed, hand.total],
      fee: end.fee,
      simultaneous: end.before,
      cleanup: end.cleanup,
      effects,
      outside,
      trial: trial
        ? {
            count,
            seed: c.seed,
            wins: trial.wins,
            atEnd: trial.goal,
            killTicks: trial.kills,
            extraTicks: trial.cleanup,
          }
        : null,
    })
    if (bank)
      budgets.push([
        id,
        name,
        bank.known,
        bank.total,
        bank.min,
        bank.max,
        bank.capOnly,
        bank.nonExFloor,
        ...(bank.conditional || [null, null]),
        ...(bank.otherObserved || [null, null]),
        ...(bank.otherConditional || [null, null]),
        bank.ex,
        bank.other,
      ])
    compare.push([
      id,
      name,
      c.support,
      m.groups.map((g) => g.full).join('/'),
      add(all, 'inside'),
      add(all, 'compared'),
      hits.strict,
      hits.one,
      hits.two,
      hits.n,
      o.duration,
      sec,
      s(m.kill === null ? null : m.kill - end.t),
      end.h,
      end.before[1],
      o.totals?.[1],
      o.totals ? o.totals[1] - end.before[1] : null,
      s(end.fee?.ready),
      s(end.fee?.paid),
      s(end.fee?.t),
      end.fee?.reason,
      s(M.lastFunding(L, free)?.t),
      s(free.kill),
      end.cleanup.aa || 0,
      end.cleanup.ns || 0,
      (end.cleanup.mika || 0) + (end.cleanup.ex || 0),
      count,
      trial?.wins,
      s(trial?.kills?.median),
      why,
      job,
    ])
    if (j === 0 || variants[j] === review) {
      for (const w of M.auditWindows(L, m, o))
        windows.push([
          id,
          name,
          s(w.t0),
          s(w.t1),
          w.drop,
          w.expected,
          w.lost,
          w.strict?.cap,
          w.strict?.short,
          w.loose?.short,
          link(o.video, w.v0),
        ])
      for (const [i, q] of all.entries()) {
        const z = metrics[i],
          clip = clips[i]
        timing.push([
          id,
          name,
          q.serial,
          s(q.g?.t),
          s(q.fit?.cast),
          z.strict,
          z.one,
          z.two,
          z.n,
          z.fit,
          z.fitOne,
          z.fitTwo,
          z.old,
          z.oldOne,
          z.oldTwo,
          digit(id === 'snow' && q.serial <= 2),
        ])
        for (const x of q.rows) {
          const miss = x.tick == null ? null : Math.max(L.f(x.t0) + 1 - x.tick, 0, x.tick - L.f(x.t1))
          detail.push([
            id,
            name,
            q.serial,
            x.part,
            ...clip.cast,
            x.v0,
            x.t0,
            x.h0,
            x.v1,
            x.t1,
            x.h1,
            x.drop,
            x.raw,
            M.quality9[x.k],
            s(x.tick),
            digit(x.timing),
            miss,
            x.offset,
            x.pred,
            x.low,
            x.high,
            digit(x.inside),
            x.tags,
            x.note,
            link(o.video, x.v1),
            x.known && x.pred != null ? x.raw - x.pred : null,
            x.inside != null ? x.raw - x.low : null,
            x.inside != null ? x.high - x.raw : null,
            o.label,
            x.known && !independent
              ? digit(data.edges.some(([k, l, p]) => k === id && l === q.serial && p === x.part))
              : null,
            x.possibleOther,
            x.possibleOther == null ? null : x.drop - x.possibleOther,
          ])
        }
      }
    }
  }
  console.log(
    id,
    'fee',
    JSON.stringify(group.fee),
    'n',
    variants.length,
    'review',
    review.name,
    group.cases.find((u) => u.name === review.name).remaining,
  )
}
const verified = detail.filter((row, i) => !i || report[row[0]].review === row[1])
for (const [name, rows] of Object.entries({
  profile,
  draw,
  swaps,
  extra,
  detail,
  verified,
  compare,
  windows,
  timing,
  budgets,
  substitution,
  ledger,
  waits,
  bins,
}))
  csv(name, rows)
fs.writeFileSync(path.join(out, 'audit.json'), JSON.stringify(report, null, 2) + '\n')
