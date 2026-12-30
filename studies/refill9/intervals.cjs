'use strict'
// Conservative payment-time sensitivity, independent of observed HP.
// Exact: enumerate every combination inside the chosen debit windows.
// Relaxed: expand each observed timer and debit endpoint by one tick.
// Never interpolate missing fees, never change the observed order or prices.
module.exports = function intervals({ orders, clips, cases, L, bounds, tick, sec, csv }) {
  const assert = require('node:assert/strict')
  const groups = {
    field: ['fieldReview', 'fieldAlt'],
    snow: ['base'],
    hestia: ['base'],
    city: ['cityReview'],
    yumi: ['base'],
  }
  const tests = [],
    witnesses = [],
    hits = []
  for (const [id, keys] of Object.entries(groups)) {
    const seq = orders[id]
    const all = new Map()
    for (const [, t, x] of [...clips[id].traces, ...clips[id].hand]) {
      if (x == null || t == null) continue
      if (all.has(tick(t))) assert.equal(all.get(tick(t)), x)
      all.set(tick(t), x)
    }
    const readings = Array.from(all).sort((a, b) => a[0] - b[0])
    // For the relaxed bound, preserve the order of all fee observations.
    // A shared tick is allowed only if the indicated balance is the same.
    // Each debit window is an outer bound, so this may keep extra sequences.
    function compatible(p, s, pad) {
      let prev = -Infinity
      for (const [k, f] of readings) {
        let t = Math.max(prev, k - pad)
        while (t <= k + pad && Math.floor(L.cardsAt({ p, s }, t).cost + 1e-8) !== f) t++
        if (t > k + pad) return false
        prev = t
      }
      return true
    }
    const sets = id === 'city' ? [seq.filter((r) => r.usable), seq.filter((r) => !r.usable)] : [seq]
    for (const key of keys)
      for (const selected of sets)
        for (const pad of ['field', 'snow'].includes(id) ? [0, 1] : [0]) {
          const job = cases.find((z) => z.id === id && z.key === key)
          const b = L.compile(job.config)
          const mode =
            selected.length === seq.length ? '全部观测步' : selected[0].usable ? '清晰读数' : '低精度读数'
          const steps = selected.map((x) => x.step).join('/')
          assert.equal(job.config.phaseMode, 'fixed')
          assert.equal(b.s.waste, 0)
          const c = { ...job.config, draw: 0, gap: 1 / 30 }
          const p = L.prep(c)
          const ops = L.parse(c).map((o, j) => ({ ...o, t: b.s.casts[j].t, w: 0 }))
          const goal = tick(clips[id].duration)
          const win = selected.map((r) => ({ j: r.step - 1, ...bounds(r, pad) }))
          const size = win.reduce((acc, w) => acc * (w.payH - w.payL + 1), 1)
          assert.ok(size < 500000)
          // Keep only endpoint witnesses and per-hit extrema. Whole-window
          // enumeration can reach hundreds of thousands of combinations.
          let valid = 0
          const checks = [
            ['最早击杀', 'kill', 1],
            ['最晚击杀', 'kill', -1],
            ['最少余血', 'hp', 1],
            ['最多余血', 'hp', -1],
            ['尾击后最少余血', 'tailHP', 1],
            ['尾击后最多余血', 'tailHP', -1],
          ]
          const bins = (pad ? [0, 6, 8] : [0, 6]).map((D) => ({
            D,
            length: 0,
            early: 0,
            late: 0,
            full: new Set(),
            winners: {},
            lo: {},
            hi: {},
            hits: [],
          }))
          function accept(r) {
            valid++
            for (const bin of bins) {
              if (r.slotGap < bin.D) continue
              bin.length++
              if (r.kill <= goal) bin.early++
              if (r.tail > goal) bin.late++
              bin.full.add(r.full)
              for (const key of ['kill', 'last', 'tail', 'hp', 'tailHP']) {
                bin.lo[key] = Math.min(bin.lo[key] ?? Infinity, r[key])
                bin.hi[key] = Math.max(bin.hi[key] ?? -Infinity, r[key])
              }
              for (const [tag, k, d] of checks)
                if (!bin.winners[tag] || r[k] * d < bin.winners[tag][k] * d) bin.winners[tag] = r
              for (const [i, [t, d, tags, ok]] of r.strikes.entries()) {
                const slot = (bin.hits[i] ??= {
                  minTick: t,
                  maxTick: t,
                  minD: d,
                  maxD: d,
                  tags: new Set(),
                  n: 0,
                })
                slot.minTick = Math.min(slot.minTick, t)
                slot.maxTick = Math.max(slot.maxTick, t)
                slot.minD = Math.min(slot.minD, d)
                slot.maxD = Math.max(slot.maxD, d)
                slot.n += Number(ok)
                slot.tags.add(tags || '无')
              }
            }
          }
          let checked = 0,
            legal = 0
          function visit(i) {
            if (i < win.length) {
              const { j, payL, payH } = win[i]
              for (let t = payL; t <= payH; t++) {
                ops[j].t = t
                visit(i + 1)
              }
              return
            }
            checked++
            if (ops.some((o, j) => j > 0 && o.t <= ops[j - 1].t)) return
            const s = L.schedule(p, ops)
            if (
              s.casts.length !== ops.length ||
              s.casts.some((e, j) => e.t !== ops[j].t || e.cost !== b.s.casts[j].cost)
            )
              return
            if (s.waste > 1e-8) return
            legal++
            if (!compatible(p, s, pad)) return
            const slots = [-Infinity, -Infinity, -Infinity]
            let slotGap = Infinity
            for (const e of s.casts) {
              slotGap = Math.min(slotGap, e.t - slots[e.idx])
              slots[e.idx] = e.t
            }
            const events = L.build(p, s)
            L.prepare(p, events)
            const r = L.battle(p, events, true)
            assert.ok(r.kill != null)
            const strikes = r.line.filter((e) => e.kind === 'mika')
            assert.equal(strikes.length, 11 * r.groups.length)
            accept({
              slotGap,
              kill: r.kill,
              hp: r.line.findLast((e) => e.t <= goal).h,
              last: r.groups.at(-1).t,
              tail: r.groups.at(-1).tail.t,
              tailHP: r.groups.at(-1).hp,
              strikes: strikes.map((e) => [e.t, e.d, e.tags, e.dual && e.himari && e.critical]),
              full: r.groups.map((g) => g.full).join('/'),
              times: ops.map((o) => o.t),
            })
          }
          visit(0)
          assert.equal(checked, size)
          assert.ok(valid > 0, id + ' ' + steps)
          for (const kept of bins) {
            const D = kept.D
            const spec = {
              样例: id,
              方案: key,
              枚举: mode,
              可变步: steps,
              各端点放宽刻: pad,
              同槽锁刻: D,
              全局间隔刻: 1,
            }
            function range(k, scale = (n) => n) {
              if (!kept.length) return [null, null]
              return [scale(kept.lo[k]), scale(kept.hi[k])]
            }
            const [early, late] = range('kill', sec),
              [lowHP, highHP] = range('hp'),
              [first, last] = range('last', sec)
            const [tailA, tailZ] = range('tail', sec),
              [tailMin, tailMax] = range('tailHP')
            tests.push({
              ...spec,
              区间内组合数: size,
              顺序费用与角色约束相容数: legal,
              费条相符数: valid,
              加同槽约束后相容数: kept.length,
              末发最早秒: first,
              末发最晚秒: last,
              录像终点秒: sec(goal),
              最少余血: lowHP,
              最多余血: highHP,
              最早击杀秒: early,
              最晚击杀秒: late,
              录像终点内击杀数: kept.early,
              末发尾击最早秒: tailA,
              末发尾击最晚秒: tailZ,
              尾击晚于录像终点数: kept.late,
              末发尾击后最少余血: tailMin,
              末发尾击后最多余血: tailMax,
              四项增益覆盖: [...kept.full].sort().join(' | '),
            })
            if (!kept.length) continue
            // The extrema for different strikes may belong to different schedules.
            for (const [i, part] of kept.hits.entries()) {
              hits.push({
                ...spec,
                发: Math.floor(i / 11) + 1,
                段: (i % 11) + 1,
                相容组合数: kept.length,
                最早秒: sec(part.minTick),
                最晚秒: sec(part.maxTick),
                最小伤害: part.minD,
                最大伤害: part.maxD,
                四项齐备数: part.n,
                增益组合: [...part.tags].sort().join(' | '),
              })
            }
            for (const [tag] of checks) {
              const best = kept.winners[tag]
              // Cross-check all reported extrema through the regular compiler,
              // including the actual D, not the unconstrained D=0 used to filter.
              const r = L.compile(
                { ...c, draw: D / 30 },
                ops.map((o, j) => ({ ...o, t: best.times[j] })),
              )
              assert.deepEqual(
                r.s.casts.map((a) => a.t),
                best.times,
              )
              assert.equal(r.kill, best.kill)
              assert.equal(r.line.findLast((e) => e.t <= goal).h, best.hp)
              assert.equal(r.groups.at(-1).hp, best.tailHP)
              witnesses.push({
                ...spec,
                极值: tag,
                击杀秒: sec(best.kill),
                录像终点余血: best.hp,
                四效覆盖: best.full,
                末发尾击秒: sec(best.tail),
                尾击后余血: best.tailHP,
                最短同槽间隔刻: best.slotGap,
                全轴支付刻: best.times.join('/'),
                全轴支付秒: best.times.map(sec).join('/'),
              })
            }
          }
        }
  }
  csv('intervals', tests)
  csv('witnesses', witnesses)
  csv('parts', hits)
}
