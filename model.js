// Pure offline simulator. All times are integer ticks on a 30 Hz model clock.
// The engine does not import any reference HP checkpoints.
function createLab() {
  'use strict'
  const hz = 30,
    f = (s) => Math.round(s * hz),
    sec = (t) => t / hz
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
    shotLead = 0,
    partial = 'estimate',
    aaDelay = 0,
    aaOffsets = null,
    aaLead = 5,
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
      nsOffsets.length !== 3 ||
      (aaOffsets &&
        (!Array.isArray(aaOffsets) ||
          aaOffsets.length !== 5 ||
          aaOffsets.some((v, j) => !Number.isInteger(v) || v < 0 || (j && v <= aaOffsets[j - 1]))))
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
        // Count a started round even when no projectile was committed before EX.
        // Observed hits constrain offsets separately from cancellation cutoffs.
        const n = aaOffsets
          ? aaOffsets.filter((d) => cutAt == null || t + d - aaLead < cutAt).length
          : partial === 'min'
            ? min
            : partial === 'max' || cutAt == null
              ? max
              : Math.max(1, Math.min(5, Math.ceil((5 * (cutAt - t)) / 32)))
        count++
        attacks.push({ t, count, cutAt, min: aaOffsets && cutAt != null ? 0 : min, max, n })
        if (aaOffsets) {
          for (let j = 0; j < n; j++) {
            const at = t + aaOffsets[j]
            if (at <= limit)
              hits.push({ t: at, kind: 'aa', scale: 0.2, segments: 1, count, part: j + 1, serial: count })
          }
        } else if (t + aaDelay <= limit)
          hits.push({ t: t + aaDelay, kind: 'aa', scale: n / 5, segments: n, count })
        if (count % 5 === 0) {
          phase = allowNs ? 'ns' : 'reload'
          t += finish
        } else t += period
      } else if (phase === 'ns') {
        const serial = skills.length + 1,
          cutAt = interruptedAt(t + nsLock)
        const pieces = nsOffsets.map((delay) =>
          cutAt == null || t + delay - shotLead < cutAt ? t + delay : null,
        )
        const meteor =
          serial % 3 === 0 && (cutAt == null || t + meteorCommit < cutAt) ? t + meteorOffset : null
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
  // Timing experiments: distinguish the instant a bullet can no longer be
  // cancelled from the later tick at which it changes the boss HP.
  function mikaOptions(p) {
    return {
      opening: p.entryTicks,
      reentry: p.restartTicks,
      meteorOffset: p.meteorTicks,
      ...(p.mikaMotion === 'flight' ? { nsOffsets: [50, 54, 58], shotLead: 8, meteorCommit: 50 } : {}),
      ...(p.mikaMotion === 'split'
        ? {
            nsOffsets: [50, 54, 59],
            shotLead: 8,
            meteorCommit: 50,
            aaOffsets: [13, 16, 19, 22, 25],
            aaLead: 5,
          }
        : {}),
    }
  }
  function emitMika(p, s, shot, options = {}) {
    const log = mikaCalendar({
      start: Math.round(p.start * 30) + 5,
      limit: p.limit,
      ex: s.casts.filter((a) => a.x === 1).map((a) => a.t),
      moves: p.moves,
      exLock: p.lock[1],
      allowNs: p.sub,
      period: Math.round(p.period[1] * 30),
      ...mikaOptions(p),
      ...options,
    })
    for (const h of log.hits)
      shot(
        h.t,
        1,
        h.kind,
        h.kind === 'aa'
          ? h.part
            ? '未花 · 普攻 ' + h.count + '-' + h.part
            : '未花 · 普攻'
          : h.meteor
            ? '未花 · 陨石'
            : '未花 · NS ' + h.part,
        h.scale,
        h.segments,
        -1,
        0,
        h.serial ?? 0,
        h.meteor ? 4 : (h.part ?? 0),
      )
    return log
  }

  // The first Striker and first Special may be changed independently.
  const patterns = {
    field: ['忧', '亚子'],
    city: ['水忧', '春风华'],
    auto: ['水星野', '春风华'],
    uiFuuka: ['忧', '春风华'],
    swimAko: ['水忧', '亚子'],
    hoshiAko: ['水星野', '亚子'],
  }
  const places = {},
    costs = {}
  for (const [k, [front, special]] of Object.entries(patterns)) {
    places[k] = [front, '未花', '茜', '真纪', special, '日鞠']
    costs[k] = [{ 忧: 3, 水忧: 4, 水星野: 5 }[front], 6, 2, 5, special === '亚子' ? 3 : 2, 3]
  }
  function changeTeam(c, front, special) {
    const team = Object.keys(patterns).find((k) => patterns[k][0] === front && patterns[k][1] === special)
    if (!team) throw Error('这组学生尚无技能数据。')
    const prev = places[c.team],
      o = { ...c, team, atk: c.atk.slice(), gear: c.gear.slice(), period: c.period.slice() }
    if (front !== prev[0]) {
      o.atk[0] = { 忧: 3900, 水忧: 4200, 水星野: 3550 }[front]
      o.gear[0] = (front === '忧' ? 35 : 30) + (c.tier === 8 ? 5 : 0)
      o.period[0] = front === '水星野' ? 2.65 : 3.05
      o.auraOff = ''
    }
    if (special !== prev[4]) {
      o.akoLag = special === '亚子' ? 1 : 2
      o.atk[4] = 0
      o.gear[4] = 0
    }
    const ops = parse(c)
    if (front !== '忧' && ops.some((a) => a.x === 0 && a.target !== 1))
      throw Error('请先去掉忧的指定目标，再更换前排。')
    o.plan = c.plan.replace(/水星野|水忧|忧/g, front).replace(/春风华|亚子/g, special)
    parse(o)
    return o
  }
  // 30 Hz offsets from the fee change. Joint interval fit on the two Snow
  // volleys, 4.2 s is the last allowed time in the joint tail window.
  const measured = [34, 38, 42, 46, 57, 61, 66, 70, 75, 79, 126]
  function hitSchedule(c) {
    let z = c.cadence ?? 'uniform',
      a
    if (z === 'uniform')
      a = Array.from({ length: 11 }, (_, i) => f(i < 10 ? c.first + i * c.interval : c.last))
    else if (z === 'measured') a = measured.slice()
    else if (z === 'custom' && typeof c.offsets === 'string' && c.offsets.length <= 120)
      a = c.offsets
        .trim()
        .split(/[,，\s]+/)
        .map((v) => (/^\d+$/.test(v) ? Number(v) : NaN))
    else throw Error('请选择未花 EX 分段模式。')
    if (
      a.length !== 11 ||
      a.some((v, i) => !Number.isInteger(v) || v < 0 || v > 360 || (i > 0 && a[i - 1] >= v))
    )
      throw Error('未花 EX 需 11 个严格递增的整数刻度，范围 0–360。')
    return a
  }
  const reference = {
    yeming: {
     deck: [1,0,3,4,2,5],
     plan: "忧:9 亚子:27.6 未花:29.233 日鞠:29.633 茜:29.767 忧:43.7\n未花:53 日鞠:53.3 亚子:53.467 茜:57.567 未花:63.4",
    },
    otogi: {
      deck: [1, 0, 4, 5, 3, 2],
      plan: '忧:13.633 亚子:26.567 未花:29.867 日鞠:29.900 茜:30.067\n忧:45.767 未花:53.600 亚子:53.700 日鞠:53.767 茜:57.467 未花:63.967 真纪:73.467',
    },
    yumi: {
      deck: [1, 0, 4, 2, 5, 3],
      plan: '忧:8.4 亚子:26.6 未花:29.300 日鞠:29.567 茜:29.967\n忧:43.733 未花:53.267 亚子:53.600 日鞠:53.900 茜:57.633 未花:63.633',
    },
    snow: {
      deck: [1, 0, 3, 5, 4, 2],
      plan: '忧@3 日鞠:24.95 未花:30.8 亚子:30.833 茜:31.133\n忧:40.6 未花:54.8 日鞠:54.967 亚子:55 茜 未花:63.367',
    },
    hestia: {
      deck: [1, 0, 3, 5, 4, 2],
      plan: '忧:8.3 日鞠:27.3 未花:31.433 亚子 茜\n忧:42.73 未花:53.533 日鞠:53.8 亚子:53.833 茜 未花:63.4 真纪:78.333 日鞠>真纪:80.1',
    },
    wild: {
      deck: [1, 0, 3, 5, 2, 4],
      plan: '忧@3 日鞠:24.5 未花:30.55 亚子 茜\n忧:40 未花:54.6 亚子 日鞠 茜 未花',
    },
    jp: {
      deck: [0, 2, 4, 1, 5, 3],
      plan: '春风华@2 茜@2 水忧@9.9\n未花@8.1 日鞠 春风华 茜:38.4\n未花@8.3 日鞠 春风华:56 茜:57.8 未花:63.57\n日鞠:74.8 春风华 茜 未花',
    },
    auto: {
      deck: [0, 3, 4, 5, 2, 1],
      plan: '水星野 真纪 春风华 日鞠 茜 未花\n水星野 真纪 春风华 日鞠 茜 水星野:81.6\n未花:83.5 春风华>真纪 真纪 日鞠>真纪 茜 水星野\n未花 春风华>水星野 真纪 日鞠>水星野 茜 水星野',
    },
    field: {
      deck: [1, 0, 3, 5, 2, 4],
      plan: '忧@3 日鞠:26.0 未花:29.03 亚子 茜:29.8\n忧:43.8 未花:53.03 亚子 日鞠 茜 未花',
    },
    city: {
      deck: [0, 2, 4, 3, 1, 5],
      plan: '春风华@2 茜@2 水忧@8\n未花@9.5 日鞠 春风华 茜\n未花@9.5 日鞠:58.2 春风华 茜:61 未花@3\n日鞠:75.5 春风华:78 茜 未花',
    },
    note: {
      deck: [0, 1, 4, 5, 2, 3],
      plan: '忧@3 亚子@9.9 未花@7.7 日鞠 茜\n忧:43.8 未花@8.9 亚子 日鞠 茜@2 未花',
    },
  }
  function defaults(id = 'field') {
    const jp = id === 'jp',
      city = id === 'city' || jp,
      a = reference[id],
      auto = id === 'auto'
    const snow = id === 'snow',
      hestia = id === 'hestia'
    return {
      id,
      team: auto ? 'auto' : city ? 'city' : 'field',
      deck: a.deck.slice(),
      plan: a.plan,
      terrain: city ? 'city' : 'field',
      time: 180,
      version: 'old',
      phaseMode: 'fixed',
      p2Wait: 12,
      p2Move: 11.5,
      p3Wait: 0.5,
      p3Move: 2,
      tier: city ? 8 : 7,
      gear: [auto ? 30 : 35, city ? 45 : 40, city ? 45 : 38, city ? 40 : 35, 0, city ? 35 : 30],
      hp: 7000000,
      def: 5000,
      groggy: 2100000,
      storm: true,
      phase2: 4000000,
      phase3: 1500000,
      rate: 0.505,
      open: id === 'city' ? 2.5 : 1.93,
      gap: 0.17,
      draw: 0.3,
      firstMark: city ? 29.3 : 28.5,
      markCycle: 25,
      markLv: 10,
      mark: true,
      cadence: 'uniform',
      offsets: measured.join(','),
      panelStats: false,
      first: 1.4,
      interval: 0.1,
      last: 4.25,
      akaneLag: 1.23,
      himariLag: 1,
      akoLag: city || auto ? 2 : 1,
      move: auto ? 'P2:70-81.5,P3:109-111' : jp ? 'P3:69-71' : city ? 'P3:74.8-76.3' : '',
      auraOff: auto ? '真纪@0-70,茜@0-70' : '',
      markAt: auto ? '3@86.7' : '',
      markDelay: true,
      normal: true,
      mikaMotion: 'packet',
      entryTicks: 20,
      restartTicks: 20,
      meteorTicks: 68,
      sub: true,
      ue2: true,
      himari2: true,
      extra: 1,
      critBase: city ? 244 : 239,
      atk: [
        auto ? 3550 : city ? 4200 : 3900,
        city ? 5971 : 5650,
        city ? 1450 : 1750,
        city ? 5050 : 4850,
        0,
        4150,
      ],
      support: 640,
      start: city ? 4.3 : 4.0,
      period: [auto ? 2.65 : 3.05, 2.4, 1.55, 1.3],
      makiEx: city || auto ? 5 : 4,
      makiWeights: 'auto',
      makiSteps: 'legacy',
      makiReload: 52,
      friendPace: 'manual',
      akaneNs: city ? 1 : 7,
      seed: 39,
      trials: 500,
      goal: auto ? 145 : jp ? 88 : city ? 93 : 68,
      // The seventh video's earliest legal schedule uses the frozen six-run calibration.
      ...(id === 'yeming' ? {
        cadence:'measured',gap:0.033,draw:0.133,open:2,rate:0.5052,
        akaneLag:1.3,himariLag:1.033,akoLag:1.067,
        akaneNs:4,makiEx:3,goal:67.633,
        mikaMotion:'split',entryTicks:55,restartTicks:20,meteorTicks:65,
        atk:[3456,5669,1960,4847,3189,4407],gear:[35,40,30,35,43,30],
        support:758,panelStats:{uiGlove:7,uiCharm:4,uiPS:4,uiNS:7,makiGlove:7,makiWatch:7,makiSS:10,himariWatch:7,himariNS:4}
      } : {}),
      ...(id === 'otogi'
        ? {
            cadence: 'measured',
            gap: 0.033,
            draw: 0.133,
            open: 2,
            rate: 0.5052,
            akaneLag: 1.3,
            himariLag: 1.033,
            akoLag: 1.067,
            makiEx: 5,
            akaneNs: 7,
            goal: 76,
            atk: [3837, 5565, 2122, 4863, 2547, 4407],
            gear: [35, 40, 38, 35, 43, 30],
            support: 694,
            panelStats: {
              uiGlove: 7,
              uiCharm: 7,
              uiPS: 7,
              uiNS: 10,
              makiGlove: 7,
              makiWatch: 7,
              himariWatch: 7,
              himariNS: 8,
              makiSS: 7,
            },
            move: 'P3:71.3-73.4',
            period: [2.733, 2.4, 1.333, 1.367],
            makiReload: 42,
            makiSteps: 'observed',
            friendPace: 'ui10',
            markAt: '1@27.233,2@53.500',
            mikaMotion: 'split',
            entryTicks: 55,
            restartTicks: 20,
            meteorTicks: 65,
          }
        : {}),
      ...(id === 'yumi'
        ? {
            cadence: 'measured',
            gap: 0.033,
            draw: 0.2,
            open: 2,
            rate: 0.5052,
            akaneLag: 1.33,
            himariLag: 1.033,
            akoLag: 1.033,
            makiEx: 5,
            akaneNs: 7,
            goal: 68,
            atk: [3175, 5669, 2148, 4884, 3202, 4437],
            gear: [25, 40, 34, 35, 43, 30],
            support: 763,
            panelStats: {
              uiGlove: 5,
              uiCharm: 7,
              uiPS: 4,
              uiNS: 7,
              makiGlove: 7,
              makiWatch: 7,
              himariWatch: 7,
              himariNS: 10,
            },
          }
        : {}),
      ...(snow || hestia
        ? {
            cadence: 'measured',
            gap: 0.033,
            draw: hestia ? 0.3 : 0.2,
            open: hestia ? 2 : 1.967,
            rate: 0.5052,
            akaneLag: 1.33,
            himariLag: hestia ? 1.067 : 1.033,
            akoLag: 1.033,
            makiEx: 5,
            akaneNs: hestia ? 1 : 7,
            goal: hestia ? 82 : 68,
            // Inference for Mika in the loan slot only. Other attacks read from panels.
            atk: hestia ? [3588, 5418, 1959, 4883, 3202, 4453] : [3181, 5657, 1956, 5062, 3314, 4599],
            gear: hestia ? [25, 40, 30, 35, 43, 30] : [14.4, 40, 30, 40, 48, 35],
            support: hestia ? 765 : 790,
            panelStats: hestia
              ? {
                  uiGlove: 5,
                  uiCharm: 7,
                  uiPS: 1,
                  uiNS: 10,
                  makiGlove: 7,
                  makiWatch: 7,
                  himariWatch: 1,
                  himariNS: 10,
                }
              : {
                  uiGlove: 3,
                  uiCharm: 4,
                  uiPS: 1,
                  uiNS: 10,
                  makiGlove: 8,
                  makiWatch: 7,
                  himariWatch: 7,
                  himariNS: 7,
                },
            move: hestia ? 'P3:73-75.7' : '',
          }
        : {}),
    }
  }
  function parse(c) {
    const names = places[c.team]
    let raw = c.plan
      .replace(/#[^\n]*/g, '')
      .replace(/[（(]([^()（）]+)[)）]\s*[*xX×]\s*(\d+)/g, (_, part, n) => {
        if (!part.trim() || +n < 1 || +n > 60) throw Error('循环次数应为 1 至 60，括号内放本轮的出牌顺序。')
        return ' ' + (part + ' ').repeat(+n)
      })
    if (/[()（）]/.test(raw)) throw Error('循环写法示例为（春风华 茜 未花 日鞠）×3，不支持嵌套。')
    let tokens = raw.split(/[\s,，、→]+/).filter(Boolean)
    if (tokens.length > 450) throw Error('展开后超过 450 步，请减少循环次数。')
    return tokens.map((v, i) => {
      let m = v.match(/^([^@：:]+)(?:([@：:])(\d+(?:\.\d+)?))?$/),
        [name, who, ...rest] = (m ? m[1] : '').split(/[>＞]/),
        x = names.indexOf(name),
        target = who === undefined ? 1 : names.indexOf(who)
      if (
        who !== undefined &&
        (rest.length ||
          target < 0 ||
          target > 3 ||
          !(x === 4 || x === 5 || (x === 0 && names[0] === '忧' && target !== 0)))
      )
        throw Error('第 ' + (i + 1) + ' 步的目标不合法。单体辅助可以指定前排，忧不能给自己减费。')
      if (x < 0) throw Error('第 ' + (i + 1) + ' 步无法识别，请用本队角色名，可加 @费用 或 :秒数。')
      let w = m[2] === '@' ? +m[3] : 0,
        t = m[2] && m[2] !== '@' ? +m[3] : 0
      if (w > 10 || t > 300) throw Error('第 ' + (i + 1) + ' 步超出费用或时间范围。')
      return { x, w, t: f(t), target }
    })
  }
  function print(c, ops) {
    return ops
      .map(
        ({ x, w, t, target = 1 }, i) =>
          (i && i % 6 === 0 ? '\n' : '') +
          places[c.team][x] +
          (target !== 1 ? '>' + places[c.team][target] : '') +
          (w ? '@' + w : t ? ':' + +sec(t).toFixed(3) : ''),
      )
      .join(' ')
      .replace(/ \n/g, '\n')
  }
  function prep(c) {
    if (!Object.hasOwn(places, c.team)) throw Error('未知阵容。')
    if (
      !Number.isFinite(c.time) ||
      c.time <= 0 ||
      c.time > 300 ||
      !(c.rate > 0 && c.rate <= 1) ||
      f(c.markCycle) < 1 ||
      !Number.isFinite(c.markCycle) ||
      c.period.length !== 4 ||
      c.period.some((v) => !Number.isFinite(v) || f(v) < 1)
    )
      throw Error('时限、回费和周期必须为有限正数。')
    if (
      c.atk.length !== 6 ||
      c.gear.length !== 6 ||
      [...c.atk, ...c.gear].some((x) => !Number.isFinite(x) || x < 0)
    )
      throw Error('请检查六名学生的攻击与装备。')
    const [front, special] = patterns[c.team]
    const city = front === '水忧',
      hoshi = front === '水星野',
      ui = front === '忧',
      fuuka = special === '春风华',
      urban = c.terrain === 'city'
    const moves =
      c.phaseMode !== 'estimated' && c.move.trim()
        ? c.move
            .trim()
            .split(/[,，\s]+/)
            .map((a) => {
              const m = a.match(/^(?:[pP]([23])[:：])?(\d+\.?\d*)-(\d+\.?\d*)$/)
              if (!m || f(+m[2]) >= f(+m[3]) || +m[3] > 300)
                throw Error('转场请填起止秒数，例如 P2:70-80,P3:110-112。')
              return [f(+m[2]), f(+m[3]), +(m[1] || 0)]
            })
            .sort((a, b) => a[0] - b[0])
        : []
    if (moves.some(([a], i) => i && a < moves[i - 1][1])) throw Error('转场区间不能重叠。')
    const off = [[], [], [], []]
    if (hoshi && c.auraOff?.trim())
      for (const a of c.auraOff.trim().split(/[,，\s]+/)) {
        const m = a.match(/^([^@]+)@(\d+\.?\d*)-(\d+\.?\d*)$/),
          ix = m ? places[c.team].indexOf(m[1]) : -1
        if (ix < 1 || ix > 3 || f(+m[2]) >= f(+m[3]) || +m[3] > 300)
          throw Error('圈外时段请写为 真纪@0-70,茜@40-45。')
        off[ix].push([f(+m[2]), f(+m[3])])
      }
    const marks = {}
    let prevMark = 0,
      prevTime = -1
    if (c.markAt?.trim())
      for (const part of c.markAt.trim().split(/[,，\s]+/)) {
        const m = part.match(/^(\d+)@(\d+(?:\.\d+)?)$/)
        if (!m || +m[1] <= prevMark || +m[1] > 40 || f(+m[2]) <= prevTime || +m[2] > 300)
          throw Error('标记请按递增顺序填写 轮次@秒，如 1@28.5,3@86.7。')
        marks[(prevMark = +m[1])] = prevTime = f(+m[2])
      }
    if (
      !Array.isArray(c.deck) ||
      c.deck.length !== 6 ||
      c.deck.some((x) => !Number.isInteger(x)) ||
      c.deck.slice().sort().join('') !== '012345'
    )
      throw Error('牌序需包含六张不同的牌。')
    const hitTicks = hitSchedule(c)
    if (!['legacy', 'observed'].includes(c.makiSteps ?? 'legacy')) throw Error('未识别真纪 EX 节奏')
    if (!['auto', 'equal', 'raw'].includes(c.makiWeights ?? 'auto')) throw Error('未识别真纪分段模式')
    if (!['manual', 'ui10'].includes(c.friendPace ?? 'manual')) throw Error('请选择普攻排法')
    if (!Number.isInteger(c.makiReload ?? 52) || (c.makiReload ?? 52) < 0 || c.makiReload > 180)
      throw Error('真纪换弹额外刻度应在 0 到 180 之间')
    if (!['sequence', 'flight', 'split', 'packet'].includes(c.mikaMotion ?? 'packet'))
      throw Error('未花普攻模式无效')
    if (['sequence', 'flight', 'split'].includes(c.mikaMotion))
      for (const [v, lo, hi] of [
        [c.entryTicks, 0, 90],
        [c.restartTicks, 0, 90],
        [c.meteorTicks, 49, 150],
      ])
        if (!Number.isInteger(v) || v < lo || v > hi) throw Error('未花起手或陨石刻度无效')
    if (c.mikaMotion === 'flight' && c.meteorTicks <= 58) throw Error('选用飞行模式时，陨石延迟至少 59 刻。')
    if (c.mikaMotion === 'split' && c.meteorTicks <= 59) throw Error('选用逐枪模式时，陨石延迟至少 60 刻。')
    // Secondary stats are determined by the equipment tier. Swapping a
    // teammate never changes Maki's gloves or the two watches.
    // Optional historical panel details. Attack from gear is already in c.gear,
    // Mika's hat/watch crit damage in c.critBase. Only add other equipment stats here.
    if (!Number.isInteger(c.makiEx)||c.makiEx<1||c.makiEx>5) throw Error('真纪 EX 等级应为 1 到 5。')
    const panel = c.panelStats || null
    if (panel && (typeof panel !== 'object' || Array.isArray(panel))) throw Error('请检查练度面板。')
    function rank(key, fallback, max = 8) {
      const value = panel?.[key] ?? fallback
      if (!Number.isInteger(value) || value < 1 || value > max) throw Error('请检查面板等级 ' + key)
      return value
    }
    const baseTier = c.tier === 8 ? 8 : 7,
      gloveAccuracy = [0, 0, 0, 0, 0, 0, 30, 200, 220],
      gloveCrit = [0, 0, 0, 0, 70, 200, 300, 350, 370],
      charmCrit = [0, 0, 0, 0, 0, 120, 150, 180, 200],
      watchCrit = [0, 80, 130, 180, 250, 280, 320, 360, 400],
      watchDamage = [2, 2, 2, 2, 2.1, 2.15, 2.18, 2.21, 2.24],
      uiGlove = rank('uiGlove', baseTier),
      uiCharm = panel?.uiCharm == null ? 0 : rank('uiCharm', baseTier),
      swimCharm = panel?.swimCharm == null ? 0 : rank('swimCharm', baseTier),
      makiGlove = rank('makiGlove', baseTier),
      makiWatch = rank('makiWatch', baseTier),
      himariWatch = rank('himariWatch', baseTier),
      himariNS = rank('himariNS', 10, 10),
      passiveRate = [0, 0.14, 0.147, 0.154, 0.182, 0.189, 0.196, 0.224, 0.231, 0.238, 0.266],
      uiPS = passiveRate[rank('uiPS', 10, 10)],
      swimPS = passiveRate[rank('swimPS', 10, 10)],
      uiNS = [0, 0.1367, 0.1435, 0.1503, 0.1776, 0.1845, 0.1913, 0.2187, 0.2254, 0.2323, 0.2596][
        rank('uiNS', 7, 10)
      ]
    const acc = [
        hoshi ? 717 : city ? 989 : 941 + gloveAccuracy[uiGlove],
        111,
        101,
        98 + gloveAccuracy[makiGlove],
        0,
        714,
      ],
      stable = [hoshi ? 1824 : city ? 1800 : 1908, 1376, 980, 1424, 0, 1201]
    const terrain = urban
      ? [hoshi ? 1.2 : 1, 0.8, 1.1, 0.9, 1, 1.2]
      : [hoshi ? 1.1 : city ? 0.8 : 1.2, 1.1, 1.1, 1.3, 1, 1]
    const teamAtk = fuuka ? 0.1732 : 0,
      teamCrit = fuuka ? 0 : 0.1732
    const critPoints = [
      hoshi ? 271 : city ? 219 + charmCrit[swimCharm] : 209 + gloveCrit[uiGlove] + charmCrit[uiCharm],
      0,
      203,
      245 + gloveCrit[makiGlove] + watchCrit[makiWatch],
      0,
      238 + watchCrit[himariWatch],
    ]
    // The displayed panel already includes gear. First recover the flat base,
    // add transferred support, then combine all percentage increases additively.
    const gear = c.gear.map((x) => x / 100)
    const stats = acc.map((a, i) => ({
      acc: a * (c.storm ? 0.8 : 1),
      low: stable[i] / (stable[i] + 1000) + (c.storm ? 0.1 : 0.2),
      ground: terrain[i],
      atk:
        (panel ? Math.round(c.atk[i] / (1 + gear[i])) : c.atk[i] / (1 + gear[i])) + (i < 4 ? c.support : 0),
      passive:
        1 +
        gear[i] +
        teamAtk +
        ([1, 5].includes(i) ? 0.266 : i === 0 && city ? swimPS : i === 0 && hoshi ? 0.1624 : 0),
      crit: [2, c.critBase / 100, 2, watchDamage[makiWatch], 2, watchDamage[himariWatch]][i],
      teamCrit,
      cp: critPoints[i],
      type: i === 0 && !city ? 1 : 2 + (i === 1 && c.ue2 ? 0.494 : 0),
      amp: i === 1 ? 1.2426 : 1,
    }))
    return {
      ...c,
      stats,
      hitTicks,
      uiPS,
      uiNS,
      makiBonus: [0, 0.149, 0.1572, 0.1644, 0.1942, 0.2014, 0.2086, 0.2384, 0.2466, 0.2538, 0.2836][
        rank('makiSS', 10, 10)
      ],
      himariDodge: [0, 0.1696, 0.1781, 0.1865, 0.2035, 0.212, 0.2205, 0.2374, 0.2459, 0.2544, 0.2713][
        himariNS
      ],
      himariDamage: [0, 1.8592, 1.8592, 1.8592, 2.0447, 2.0447, 2.0447, 2.2309, 2.2309, 2.2309, 2.4164][
        himariNS
      ],
      city,
      hoshi,
      ui,
      fuuka,
      moves,
      off,
      marks,
      lastMark: prevMark,
      limit: f(c.time),
      opening: f(c.open),
      minGap: Math.max(1, f(c.gap)),
      refill: f(c.draw),
      unit: c.rate / hz,
      names: places[c.team],
      costs: costs[c.team],
      markRate: [0, 0.1837, 0.1929, 0.2021, 0.2388, 0.248, 0.2572, 0.2938, 0.3031, 0.3122, 0.3489][c.markLv],
      lock: [hoshi ? 70 : city ? 128 : 123, 177, 130, 110, fuuka ? 250 : 60, 90],
    }
  }
  function init(p) {
    return {
      q: p.deck.slice(),
      ready: [0, 0, 0, 0, 0, 0],
      t: -p.minGap,
      co: 0,
      u: 0,
      deals: [0, 0, 0, 0],
      auras: [],
      pending: [],
      casts: [],
      waste: 0,
    }
  }

  function rawCost(p, s, t) {
    const from = Math.max(s.t, p.opening),
      base = s.co + Math.max(0, t - from) * p.unit
    if (!p.hoshi || !s.auras?.length) return base
    let bonus = 0
    for (let [a, b] of s.auras) bonus += Math.max(0, Math.min(b, t) - Math.max(a, from))
    return base + (bonus * p.unit * 684) / 4200
  }
  function afford(p, s, need) {
    const hi = Math.max(s.t, p.opening) + Math.ceil((need - s.co) / p.unit - 1e-8)
    if (!p.hoshi || !s.auras?.length || need <= s.co) return hi
    let low = Math.max(s.t, p.opening),
      end = hi
    while (low < end) {
      let mid = Math.floor((low + end) / 2)
      if (rawCost(p, s, mid) + 1e-9 >= need) end = mid
      else low = mid + 1
    }
    return end
  }

  function afterMove(p, t) {
    for (const [a, b] of p.moves) if (t >= a && t < b) t = b
    return t
  }
  function advance(p, s, o, strict = false) {
    let { x, w = 0, t = 0, target = 1 } = o,
      idx = s.q.indexOf(x)
    if (idx < 0 || idx > 2) {
      if (strict)
        throw Error(
          '第 ' +
            (s.casts.length + 1) +
            ' 步 ' +
            p.names[x] +
            ' 不在手中。当前牌槽为 ' +
            s.q
              .slice(0, 3)
              .map((y) => p.names[y])
              .join('、') +
            '。',
        )
      return null
    }
    let tick = Math.max(t, s.t + p.minGap, s.ready[x]),
      deals = s.deals.slice(),
      pending = s.pending,
      auras = s.auras
    const earliest = (need) => afford(p, s, need)
    let cost = p.costs[x]
    for (;;) {
      cost = deals[x] ? Math.ceil(p.costs[x] / 2) : p.costs[x]
      let due = Math.max(tick, earliest(Math.max(cost, w)))
      if (x >= 1 && x <= 3) due = afterMove(p, due)
      if (pending.length && pending[0].at <= due) {
        let a = pending[0]
        pending = pending.slice(1)
        tick = Math.max(tick, a.at)
        deals[a.target] = a.uses
        continue
      }
      tick = due
      break
    }
    if (tick > p.limit) return null
    const q = s.q.slice(),
      ready = s.ready.slice(),
      next = q[3],
      r = rawCost(p, s, tick),
      before = Math.min(10, r)
    if (before + 1e-7 < cost) throw Error('费用守恒检查失败')
    q[idx] = next
    q.splice(3, 1)
    q.push(x)
    ready[next] = Math.max(ready[next], tick + p.refill)
    ready[x] = tick + p.lock[x]
    if (deals[x]) deals[x]--
    if ((x === 4 && p.fuuka) || (x === 0 && p.ui)) {
      const change = { target, at: tick + (x === 4 ? f(p.akoLag) : 77), uses: x === 4 ? 1 : 2 }
      pending = [...pending, change].sort((a, b) => a.at - b.at)
    }
    if (x === 0 && p.hoshi) {
      auras = s.auras.slice()
      let a = tick + 20,
        b = a + 1500
      if (auras.length && auras.at(-1)[1] >= a) a = auras.pop()[0]
      auras.push([a, b])
    }
    let u = deals[1]
    const co = Math.max(0, before - cost),
      overflow = Math.max(0, r - 10),
      cast = {
        x,
        target,
        deals,
        pending,
        auras,
        t: tick,
        cost,
        before,
        co,
        idx,
        next,
        u,
        overflow,
        q: q.slice(0, 3),
        ready: ready.slice(0),
        op: o,
      }
    return {
      q,
      ready,
      t: tick,
      co,
      u,
      deals,
      auras,
      pending,
      casts: [...s.casts, cast],
      waste: s.waste + overflow,
    }
  }
  function schedule(p, ops) {
    let s = init(p)
    for (const o of ops) {
      let n = advance(p, s, o, true)
      if (!n) break
      s = n
    }
    return s
  }
  // Complete as many legal repetitions as fit. No casts are committed on errors.
  function repeatToEnd(c, n) {
    const p = prep(c),
      ops = parse(c)
    if (!Number.isInteger(n) || n < 1 || n > ops.length)
      throw Error('请指定要重复的末尾步数，最多 ' + ops.length + ' 步。')
    let s = schedule(p, ops)
    if (s.casts.length < ops.length || s.t >= p.limit) throw Error('当前输入已排到时限。')
    const loop = ops.slice(-n)
    let i = 0
    while (s.t < p.limit && s.casts.length < 450) {
      let op = loop[i % n]
      let next = advance(p, s, op, true)
      if (!next) break
      s = next
      i++
    }
    if (!i) throw Error('剩余时间或费用不足以再打出下一张牌。')
    if (c.phaseMode === 'estimated') {
      const r = compile(
          c,
          s.casts.map((a) => a.op),
        ),
        k = r.s.casts.length
      if (k <= ops.length) throw Error('预计转场后已无剩余时间。')
      return { plan: print(c, r.ops.slice(0, k)), added: k - ops.length }
    }
    return {
      plan: print(
        c,
        s.casts.map((a) => a.op),
      ),
      added: i,
    }
  }
  // Build one deterministic action calendar, then replay it with different damage rolls.
  function build(p, s, fast = false) {
    const events = [],
      busy = Array.from({ length: 6 }, () => []),
      limit = p.limit
    function add(t, priority, x, kind, name, data) {
      if (t >= 0 && t <= limit) events.push({ t, priority, x, kind, name, ...data })
    }
    function buff(t, x, key, value, len, name) {
      add(t, 1, x, 'buff', name, { key, value, end: t + len })
    }
    function shot(t, x, kind, name, scale, segments = 1, group = -1, part = 0, nsNo = 0, nsPart = 0) {
      if (t > limit) return
      // P2 permits an already targeted Mika EX to finish. P3 interrupts attacks.
      let fired = group >= 0 ? s.casts[group].t : t
      for (const [a, b, wave] of p.moves) {
        if (wave === 3 && fired < a && a <= t) return
        if (t >= a && t < b && !(wave === 2 && kind === 'mika' && fired < a)) return
      }
      add(t, 2, x, kind, name, { scale, segments, group, part, nsNo, nsPart })
    }
    function block(x, t, len) {
      busy[x].push([t, t + len])
    }
    // Return first tick outside any modelled actor occupation.
    function free(x, t) {
      let old
      do {
        old = t
        for (const [a, b] of busy[x]) if (t >= a && t < b) t = b
      } while (old !== t)
      return t
    }
    let clues = 0,
      serial = 0
    for (let i = 0; i < s.casts.length; i++) {
      let a = s.casts[i],
        { x, t, target } = a
      const suffix = target === 1 ? '' : String(target),
        to = ' → ' + p.names[target]
      add(t, 0, x, 'cast', p.names[x] + ' EX' + (x >= 4 || (x === 0 && p.ui) ? to : ''), { a, index: i })
      if (x < 4) block(x, t, p.lock[x])
      if (x === 0) {
        if (p.hoshi) buff(t + 20, 0, 'aura', 0.3852, 1500, '水星野 · 领域 / 加速回费')
        else if (p.city) buff(t + 49, 0, 'swim', 0.701, 1350, '水忧 · 贯通特效')
        else buff(t + 77, 0, 'attack' + suffix, 0.1613, 1380, '忧 · 减费两次 / 攻击' + to)
      } else if (x === 1) {
        serial++
        for (let j = 0; j < 11; j++) {
          shot(
            t + p.hitTicks[j],
            1,
            'mika',
            '未花 ' + serial + ' · ' + (j === 10 ? '尾击' : '第 ' + (j + 1) + ' 段'),
            15.4036 * (j === 10 ? 0.5 : 0.05),
            1,
            i,
            j + 1,
          )
        }
      } else if (x === 2) {
        // One attack on application, benefits from the previous DEF state.
        let land = t + f(p.akaneLag)
        shot(land, 2, 'ex', '茜 · EX', 8.7679, 1, i)
        if (afterMove(p, land) === land && !p.moves.some(([a, , w]) => w === 3 && t < a && a <= land))
          add(land, 3, 2, 'buff', '茜 · 降防', { key: 'akane', value: 0.3775, end: land + 900 })
      } else if (x === 3) {
        buff(t + 37, 3, 'red', [0,0.4194,0.4194,0.4823,0.4823,0.5452][p.makiEx], 900, '真纪 · 自攻')
        // Schale DB and JP Wiki list 11 hits. Retain the nominal total and
        // the old first/last impact estimates, with one mark proc per hit.
        const hits =
          p.panelStats || p.makiWeights === 'equal' || p.makiWeights === 'raw' || p.makiSteps === 'observed'
            ? 11
            : 10
        // Raw weights appear 11 times at 1000 each. Using all of them raises
        // total nominal scale by 10%. This is an explicit sensitivity test.
        const divisor = p.makiWeights === 'raw' ? 10 : hits
        for (let j = 0; j < hits; j++)
          shot(
            t + (p.makiSteps === 'observed' ? 41 + 6 * j : 39 + Math.round((45 * j) / (hits - 1))),
            3,
            'ex',
            '真纪 · EX ' + (j + 1),
            [0,6.7617,7.7767,8.7908,9.8048,10.8189][p.makiEx] / divisor,
            1,
            i,
          )
      } else if (x === 4) {
        buff(
          t + f(p.akoLag),
          4,
          'critical' + suffix,
          p.fuuka ? 0.3211 : 0.7336,
          p.fuuka ? 1050 : 480,
          (p.fuuka ? '春风华 · 减费一次 / 暴伤' : '亚子 · 暴伤') + to,
        )
      } else buff(t + f(p.himariLag), 5, 'attack' + suffix, 1.0503, p.himari2 ? 464 : 390, '日鞠 · 攻击' + to)
      if (p.city && x !== 0 && p.sub) {
        clues++
        if (clues % 2 === 0) buff(t, 0, 'clueAtk', 0.2949, 900, '水忧 · 线索增攻')
        if (clues % 6 === 0) buff(t + 72, 0, 'clue', 0.2891, 900, '水忧 · 贯通特效 NS')
      }
    }
    for (let x = 0; x < 4; x++) for (let ab of p.moves) busy[x].push(ab)
    if (p.mark) {
      for (let due = f(p.firstMark), i = 1; due <= limit || i <= p.lastMark; due += f(p.markCycle), i++) {
        const manual = p.marks[i] !== undefined
        let start = manual ? Math.max(0, p.marks[i] - 32) : free(3, Math.max(0, due - 32))
        let t = manual ? p.marks[i] : Math.max(due, start + 32)
        if (!manual && (afterMove(p, t) !== t || s.casts.some((a) => a.x === 3 && a.t > start && a.t <= t)))
          continue
        add(t, 1, 3, 'buff', '真纪 · 标记降防' + (manual ? '（指定）' : ''), {
          key: 'maki',
          value: p.markRate,
          end: t + 450,
          markNo: i,
        })
        block(3, start, 57)
        if (p.markDelay) due = t
      }
    }
    if (p.sub) {
      for (let t = f(31 + p.open); t <= limit; t += 900) {
        if (afterMove(p, t) === t) {
          buff(t, 5, 'dodge', p.himariDodge, 690, '日鞠 · 降回避')
          if (!fast) shot(t, 5, 'ns', '日鞠 · NS', p.himariDamage)
        }
      }
      if (!fast)
        for (let t = f(40 + p.open); t < limit; t += 1200) {
          let a = free(2, t)
          block(2, a, 60)
          shot(
            a + 30,
            2,
            'ns',
            '茜 · NS',
            [0, 3.968, 4.1667, 4.3644, 5.1582, 5.3569, 5.5546, 6.3484, 6.5471, 6.7448, 7.5386][p.akaneNs],
          )
          if (p.hoshi) {
            let z = free(0, t)
            block(0, z, 64)
            shot(z + 20, 0, 'ns', '水星野 · NS', 4.5408)
          } else if (!p.city) {
            let z = free(0, t)
            block(0, z, 83)
            buff(z + 31, 0, 'uiCrit', p.uiNS, 990, '忧 · 范围会心')
          }
        }
    }
    if (!fast && p.normal)
      for (let x = 0; x < 4; x++) {
        if (x === 1 && ['sequence', 'flight', 'split'].includes(p.mikaMotion)) {
          emitMika(p, s, shot)
          continue
        }
        let mag = [p.hoshi ? 8 : p.city ? 5 : 7, 5, 6, 15][x],
          reload = [p.city ? 78 : 74, 66, p.friendPace === 'ui10' ? 72 : 56, p.makiReload ?? 52][x]
        const uiPace = p.ui && x === 0 && p.friendPace === 'ui10'
        const uiBuffs = uiPace ? s.casts.filter((a) => a.x === 0).map((a) => a.t) : []
        let t = f(p.start) + [17, 5, 0, 13][x],
          counter = 0
        while (t <= limit) {
          t = free(x, t)
          if (t > limit) break
          shot(t, x, 'aa', p.names[x] + ' · 普攻', 1, x === 1 || x === 3 ? 5 : p.hoshi && x === 0 ? 3 : 1)
          counter++
          // This is a rate-at-burst-start experiment for the max Ui SS.
          // 82 to 57 ticks, 65 to 45 for the extra empty-magazine pause.
          const rapid = uiPace && uiBuffs.some((a) => a <= t && t < a + 600)
          t += rapid ? Math.round((f(p.period[x]) * 57) / 82) : f(p.period[x])
          if (counter % mag === 0) {
            if (x === 1 && p.sub) {
              t = free(1, t)
              shot(t + 22, 1, 'ns', '未花 · NS', 1.6995, 3, -1, 0, counter / 5, 0)
              if (counter % 15 === 0) shot(t + 50, 1, 'ns', '未花 · 陨石', 3.3984, 1, -1, 0, counter / 5, 4)
              t += 90
            }
            t += uiPace ? (rapid ? 45 : 65) : reload
          }
        }
      }
    events.sort((a, b) => a.t - b.t || a.priority - b.priority)
    return events
  }
  const labels = {
    aura: '水星野',
    akane: '茜',
    maki: '真纪',
    critical: '暴伤',
    attack: '攻击',
    swim: '水忧 EX',
    clue: '水忧 NS',
    dodge: '降回避',
    red: '真纪增攻',
    clueAtk: '线索',
    uiCrit: '会心',
  }
  function prepare(p, events, detail = true) {
    const active = {},
      spans = []
    // Schale DB rounds the working stat before damage. Percentages are in
    // basis points. Keep the legacy floating calculation when panels are off.
    const stat = p.panelStats ? (v) => Math.round(v + 1e-8) : (v) => v
    const on = (k, t) => (active[k]?.end > t ? active[k].value : 0)
    for (const e of events) {
      const { x, t } = e
      if (e.kind === 'buff') {
        let old = active[e.key]
        if (old && old.end > t) {
          old.end = t
          e.override = old.name
        }
        let span = { key: e.key, x, t, end: e.end, name: e.name, value: e.value }
        active[e.key] = span
        spans.push(span)
        continue
      }
      if (e.kind === 'cast') continue
      const st = p.stats[x],
        marked = on('maki', t),
        ak = on('akane', t)
      let suffix = x === 1 ? '' : String(x)
      let critUp = on('critical' + suffix, t),
        exAtk = on('attack' + suffix, t)
      let aura = x < 4 && p.hoshi && !p.off[x].some(([a, b]) => a <= t && t < b) ? on('aura', t) : 0
      let atkGain = exAtk + (x === 3 ? on('red', t) : x === 0 ? on('clueAtk', t) : 0) + aura
      const cp = stat(
        st.cp *
          (1 +
            (x === 0 && p.ui ? p.uiPS : 0) +
            (x < 4 ? on('uiCrit', t) : 0) +
            (critUp && !p.fuuka ? 0.3951 : 0)),
      )
      e.pc = x === 1 ? 1 : 1 - 1 / (1 + Math.max(0, cp - 20) * 0.0015)
      const cm = st.crit * (1 + st.teamCrit + critUp)
      e.cm = Math.max(1, (p.panelStats ? stat(cm * 10000) / 10000 : cm) - 0.8)
      e.hit = 1 / (1 + 0.0015 * Math.max(0, stat(100 * (1 - on('dodge', t))) - stat(st.acc)))
      e.low = st.low
      e.def = stat(p.def * Math.max(0.2, 1 - ak - marked))
      let type = st.type + (x < 4 && p.city ? on('swim', t) + on('clue', t) : 0)
      let atk = stat(st.atk * (st.passive + atkGain))
      e.base = (atk * st.ground * st.amp * type * p.extra) / (1 + e.def * 0.0006)
      e.bonus = x === 3 && marked ? p.makiBonus : 0
      e.mean =
        (e.base * (e.scale + e.bonus * e.segments * e.hit) * e.hit * (1 + (e.cm - 1) * e.pc) * (1 + e.low)) /
        2
      if (detail) {
        e.atk = atk
        e.type = type
        e.dual = !!(ak && marked)
        e.himari = x === 1 && exAtk > 1
        e.critical = !!critUp
        e.tags = [
          ak ? '茜' : '',
          marked ? '真纪' : '',
          exAtk ? (exAtk > 1 ? '日鞠' : '忧') : '',
          x === 3 && on('red', t) ? '真纪自攻' : '',
          aura ? '水星野' : '',
          critUp ? p.names[4] : '',
          p.city && x < 4 && on('swim', t) ? '水忧' : '',
          p.city && x < 4 && on('clue', t) ? '水忧NS' : '',
        ]
          .filter(Boolean)
          .join(' · ')
      }
    }
    return spans
  }
  function generator(seed) {
    let state = seed >>> 0
    return () => {
      state = (state + 0x6d2b79f5) | 0
      let v = Math.imul(state ^ (state >>> 15), 1 | state)
      v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296
    }
  }
  function sample(e, rand) {
    let scale = e.scale / e.segments,
      total = 0
    for (let i = 0; i < e.segments; i++) {
      if (rand() >= e.hit) continue
      total += scale * (rand() < e.pc ? e.cm : 1) * (e.low + (1 - e.low) * rand())
      if (e.bonus && rand() < e.hit)
        total += e.bonus * (rand() < e.pc ? e.cm : 1) * (e.low + (1 - e.low) * rand())
    }
    return total * e.base
  }
  function battle(p, events, log = false, rand = null) {
    let h = p.hp,
      goalHP = p.hp,
      deadline = f(p.goal),
      kill = null,
      margin = 0,
      gauge = 0,
      stun = 0,
      phase = 1,
      ncasts = 0,
      last = 0,
      core = 0
    let line = [],
      totals = [0, 0, 0, 0, 0, 0],
      groups = [],
      bursts = {},
      markers = [],
      dmgByKind = {}
    for (const e of events) {
      if (h <= 0) break
      let t = e.t,
        d = 0,
        raw = 0
      if (e.kind === 'cast') {
        ncasts++
        if (log && e.x === 1) {
          let g = {
            id: groups.length + 1,
            t,
            cast: e.index,
            damage: 0,
            count: 0,
            dual: 0,
            full: 0,
            tail: null,
            hp: h,
          }
          groups.push(g)
          bursts[e.index] = g
        }
      } else if (e.scale) {
        const hpMul = e.kind === 'mika' ? 1 + h / p.hp : 1
        raw = Math.max(0, Math.floor((rand ? sample(e, rand) : e.mean) * hpMul))
        d = Math.min(h, raw)
        h -= d
        if (t <= deadline) goalHP = h
        if (d) last = t
        if (h <= 0) {
          kill = t
          margin = raw - d
        }
        if (e.kind === 'mika') core += d
        if (log) {
          totals[e.x] += d
          dmgByKind[e.kind] = (dmgByKind[e.kind] || 0) + d
          if (e.kind === 'mika') {
            let g = bursts[e.group]
            g.count++
            g.damage += d
            g.hp = h
            if (e.dual) g.dual++
            if (e.dual && e.himari && e.critical) g.full++
            if (e.part === 11)
              g.tail = { t, d, tags: e.tags, dual: e.dual, full: e.dual && e.himari && e.critical }
          }
          if ((e.x !== 0 || p.city) && t >= stun && afterMove(p, t) === t) {
            gauge += d
            if (gauge >= p.groggy) {
              markers.push({ t, name: '虚弱阈值', kind: 'stun' })
              gauge = 0
              stun = t + 300
            }
          }
          if (phase === 1 && h <= p.phase2) {
            phase = 2
            markers.push({ t, name: 'P2 血线', kind: 'phase' })
          }
          if (phase === 2 && h <= p.phase3) {
            phase = 3
            markers.push({ t, name: 'P3 血线', kind: 'phase' })
          }
        }
      }
      if (log) line.push({ ...e, d, raw, h })
    }
    return {
      hp: h,
      goalHP,
      damage: p.hp - h,
      kill,
      margin,
      last,
      ncasts,
      core,
      groups,
      totals,
      line,
      markers,
      dmgByKind,
    }
  }
  // Optional scenario, distinct from the recorded movement intervals. Thresholds
  // and groggy are computed from the current expected damage. The four delays
  // are explicit assumptions, not an imitation of the boss's action sequence.
  function compileFixed(p, ops) {
    const s = schedule(p, ops),
      events = build(p, s),
      spans = prepare(p, events),
      b = battle(p, events, true)
    return { ...b, p, s, events, spans, ops, casts: s.casts.slice(0, b.ncasts) }
  }
  function compile(c, ops = parse(c)) {
    const p = prep(c)
    if (c.phaseMode !== 'estimated') return compileFixed(p, ops)
    let b = compileFixed({ ...p, moves: [] }, ops)
    const crossing = (phase) => b.markers.find((e) => e.kind === 'phase' && e.name.startsWith('P' + phase))?.t
    function beforeKill(t) {
      return t < p.limit && t < (b.kill ?? Infinity)
    }
    function onset(phase, wait, earliest = 0) {
      let x = crossing(phase)
      if (x === undefined) return Infinity
      let t = Math.max(earliest, x + Math.max(1, f(wait)))
      for (let e of b.markers) if (e.kind === 'stun' && e.t < t && e.t + 300 >= t) t = e.t + 300
      return t
    }
    let a = onset(2, c.p2Wait),
      end = 0
    // A direct P1 -> P3 jump is possible when both lines were crossed before P2.
    if (beforeKill(a) && (crossing(3) ?? Infinity) >= a && f(c.p2Move) > 0) {
      end = a + f(c.p2Move)
      b = compileFixed({ ...p, moves: [[a, end, 2]] }, ops)
    }
    const z = onset(3, c.p3Wait, end)
    if (beforeKill(z) && f(c.p3Move) > 0)
      b = compileFixed({ ...p, moves: [...b.p.moves, [z, z + f(c.p3Move), 3]] }, ops)
    return b
  }
  function recorded(p) {
    return p.moves
      .map(
        ([a, z, phase]) =>
          (phase ? 'P' + phase + ':' : '') + sec(a).toFixed(3) + '-' + sec(Math.min(f(300), z)).toFixed(3),
      )
      .join(',')
  }
  function trials(c, count = c.trials, withCleanup = false) {
    const result = compile(c),
      { p } = result,
      shots = result.events.filter((e) => e.scale),
      rand = generator(p.seed)
    const damage = [],
      kills = [],
      atGoal = [],
      byHit = []
    const groupIds = new Map(
      result.s.casts
        .map((a, i) => [a.x, i])
        .filter(([x]) => x === 1)
        .map(([, i], j) => [i, j + 1]),
    )
    const anchor = withCleanup ? result.groups.findLast((g) => g.tail) : null
    const cutoff = anchor?.tail.t ?? -1
    const residuals = anchor
      ? [0, 50000, 150000, 300000, 500000, Infinity].map((upper) => ({
          upper: upper === Infinity ? null : upper,
          n: 0,
          delays: [],
        }))
      : null
    const allDelays = []
    let direct = 0,
      wins = 0
    for (let k = 0; k < count; k++) {
      let after = p.hp,
        stop = null
      let hp = p.hp,
        targetHP = p.hp,
        z = 0
      for (const e of shots) {
        let raw = Math.floor(sample(e, rand) * (e.kind === 'mika' ? 1 + hp / p.hp : 1))
        hp = Math.max(0, hp - raw)
        if (e.t <= f(p.goal)) targetHP = hp
        if (e.t <= cutoff) after = hp
        if (e.kind === 'mika' && e.part === 11) {
          byHit[z] ??= { id: groupIds.get(e.group), items: [] }
          byHit[z].items.push(hp)
          z++
        }
        if (!hp) {
          kills.push(e.t)
          stop = e.t
          if (anchor && e.kind === 'mika' && e.part === 11 && e.group === anchor.cast) direct++
          if (e.t <= f(p.goal)) wins++
          break
        }
      }
      if (anchor) {
        const bucket = residuals.find((r) => r.upper == null || after <= r.upper)
        bucket.n++
        if (stop != null) {
          const d = Math.max(0, stop - cutoff)
          bucket.delays.push(d)
          if (after > 0) allDelays.push(d)
        }
      }
      damage.push(p.hp - hp)
      atGoal.push(targetHP)
    }
    function summary(a) {
      if (!a.length) return null
      a.sort((x, y) => x - y)
      return {
        n: a.length,
        p05: a[Math.floor(0.05 * (a.length - 1))],
        median: a[Math.floor(0.5 * (a.length - 1))],
        p95: a[Math.floor(0.95 * (a.length - 1))],
        mean: a.reduce((x, y) => x + y, 0) / a.length,
      }
    }
    return {
      count,
      wins,
      damage: summary(damage),
      kills: summary(kills),
      goal: summary(atGoal),
      byHit: byHit.map((a) => ({ id: a.id, ...summary(a.items) })),
      ...(withCleanup
        ? {
            cleanup: anchor
              ? {
                  at: cutoff,
                  serial: anchor.id,
                  direct,
                  delay: summary(allDelays),
                  bins: residuals.map((r) => ({ upper: r.upper, n: r.n, delay: summary(r.delays) })),
                }
              : null,
          }
        : {}),
    }
  }
  // Percentiles at the same in-game ticks as observations. Input is time only.
  function bands(c, ticks, count = c.trials) {
    const q = compile(c),
      shots = q.events.filter((e) => e.scale),
      rand = generator(q.p.seed)
    const ordered = ticks.map((t, i) => ({ t, i })).sort((a, b) => a.t - b.t)
    const arrays = ticks.map(() => new Float64Array(count))
    for (let k = 0; k < count; k++) {
      let hp = c.hp,
        j = 0
      for (const e of shots) {
        while (j < ordered.length && ordered[j].t < e.t) arrays[ordered[j++].i][k] = hp
        hp = Math.max(0, hp - Math.floor(sample(e, rand) * (e.kind === 'mika' ? 1 + hp / c.hp : 1)))
        if (hp === 0) break
      }
      while (j < ordered.length) arrays[ordered[j++].i][k] = hp
    }
    return arrays.map((a, i) => {
      if (ticks[i] > q.p.limit) return null
      a.sort()
      return {
        p05: a[Math.floor(0.05 * (count - 1))],
        median: a[Math.floor(0.5 * (count - 1))],
        p95: a[Math.floor(0.95 * (count - 1))],
      }
    })
  }
  function sensitivity(c) {
    const k = Math.min(c.time, c.goal)
    const rows = []
    function add(name, patch) {
      const d = { ...c, ...patch }
      try {
        const b = compile(d)
        rows.push({
          name,
          kill: b.kill,
          hp: b.line.filter((e) => e.t <= f(k)).at(-1)?.h ?? b.p.hp,
          dual: b.groups.filter((g) => g.tail?.dual).length,
        })
      } catch {}
    }
    add('当前模型', {})
    add(c.cadence === 'measured' ? '未花改用等间隔' : '未花改用录像段距', {
      cadence: c.cadence === 'measured' ? 'uniform' : 'measured',
    })
    add('操作间隔 +0.2 秒', { gap: c.gap + 0.2 })
    add('补牌等待 +0.3 秒', { draw: c.draw + 0.3 })
    if (c.mark) {
      add('首个标记提前 0.5 秒', { firstMark: Math.max(1.1, c.firstMark - 0.5) })
      add('首个标记推迟 0.5 秒', { firstMark: c.firstMark + 0.5 })
      if (c.markAt.trim()) add('取消录像标记时刻', { markAt: '' })
    }
    if (c.phaseMode === 'estimated') {
      add('P2 等待时间 −3 秒', { p2Wait: Math.max(0, c.p2Wait - 3) })
      add('P2 等待时间 +3 秒', { p2Wait: c.p2Wait + 3 })
      add('全程不转场', { phaseMode: 'fixed', move: '' })
    } else {
      if (c.move.trim()) add('取消预填转场', { move: '' })
      add('改用血线估算转场', { phaseMode: 'estimated' })
    }
    if (c.auraOff.trim() && patterns[c.team][0] === '水星野') add('领域内包含全队', { auraOff: '' })
    if (c.support >= 100) add('支援加攻 −100', { support: c.support - 100 })
    if (c.support <= 4900) add('支援加攻 +100', { support: c.support + 100 })
    add('未花攻击 −5%', { atk: c.atk.map((x, i) => (i === 1 ? Math.max(1, Math.round(x * 0.95)) : x)) })
    add('未花攻击 +5%', { atk: c.atk.map((x, i) => (i === 1 ? Math.min(40000, Math.round(x * 1.05)) : x)) })
    add('日鞠专二' + (c.himari2 ? '关' : '开'), { himari2: !c.himari2 })
    return rows
  }
  // Solve a fixed-axis question. This is not a fit to recorded HP.
  function atkNeeded(c) {
    if (c.phaseMode === 'estimated') c = { ...c, phaseMode: 'fixed', move: recorded(compile(c).p) }
    const deadline = f(Math.min(c.goal, c.time))
    function qualifies(attack) {
      let u = { ...c, atk: c.atk.map((x, i) => (i === 1 ? attack : x)) },
        t = compile(u).kill
      return t !== null && t <= deadline
    }
    if (!qualifies(40000)) return null
    let lo = 0,
      hi = 40000
    while (hi - lo > 1) {
      let mid = Math.floor((lo + hi) / 2)
      if (qualifies(mid)) hi = mid
      else lo = mid
    }
    return hi
  }

  // Return the projected hand independently of expected HP. Later casts can
  // remain relevant on an unlucky roll even if the expected path has ended.
  function cardsAt(b, t, projected = true) {
    const { p } = b
    let last = null
    for (const a of projected ? b.s.casts : b.casts) {
      if (a.t > t) break
      last = a
    }
    const state = last || init(p)
    const cost = Math.min(10, rawCost(p, state, t))
    const deals = state.deals.slice()
    for (const effect of state.pending) if (effect.at <= t) deals[effect.target] = effect.uses
    let ids = state.q.slice(0, 3),
      hand = ids.map((x) => (state.ready[x] > t ? '补牌中' : p.names[x]))
    const prices = p.costs.map((cost, x) => (deals[x] ? Math.ceil(cost / 2) : cost))
    return { cost, prices, deals, hand, ids }
  }
  // Compare expected trajectories by damage, finish, spare damage, then actions.
  function faster(a, b) {
    return (
      b.damage - a.damage ||
      (a.kill ?? Infinity) - (b.kill ?? Infinity) ||
      b.margin - a.margin ||
      a.ncasts - b.ncasts
    )
  }
  // When the expected path kills early, plan extra legal cards for surviving rolls.
  // The continuation uses short lookahead, without changing the winning prefix.
  function extend(p, chosen) {
    if (chosen.kill === null || chosen.kill >= p.limit) return chosen.ops
    let s = schedule(p, chosen.ops),
      from = chosen.kill + 1
    while (s.t < p.limit) {
      let next = null,
        best = -Infinity
      let lo = Math.max(from, s.t),
        end = Math.min(p.limit, lo + f(26))
      function branch(z, head, steps) {
        let open = false
        if (steps > 0 && z.t < end)
          for (let x of z.q.slice(0, 3)) {
            let n = advance(p, z, { x, w: 0, t: head ? 0 : from, target: 1 })
            if (!n) continue
            open = true
            branch(n, head || n, steps - 1)
          }
        if (open || !head) return
        let events = build(p, z, true)
        prepare(p, events, false)
        let val = 0
        for (let e of events) if (e.t >= lo && e.t <= end && e.scale) val += e.mean / (1 + (e.t - lo) / 450)
        val += z.co * 500 - (head.t - lo) * 2 + z.u * 2000
        if (val > best) {
          best = val
          next = head
        }
      }
      branch(s, null, 3)
      if (!next) break
      s = next
      from = 0
    }
    return s.casts.map((a) => a.op)
  }
  // First pass is a beam over cost, order, active buffs and a short roll-out.
  // Only the full event replay can select the winner. No video measurements are scored.
  function searchFixed(c, width = 54, notify = () => {}, prefix = [], mode = 'time', carry = false) {
    const p = prep(c),
      ready = schedule(p, prefix)
    if (ready.casts.length !== prefix.length) throw Error('固定的开局已经超时。')
    let pool = [ready],
      count = 0,
      fixed = prefix.length
    const extra = (focus) => {
      let e = build(p, focus, true)
      prepare(p, e, false)
      return battle(p, e)
    }
    const scale = Math.max(1000, p.stats[1].atk * 270 * p.extra)
    const end = (s) => {
      let events = build(p, s)
      prepare(p, events, false)
      return battle(p, events)
    }
    const finalists = new Map(),
      robust = mode === 'steady'
    let best = null,
      original = null
    const goalFirst = (a, b) => a.goalHP - b.goalHP || faster(a, b)
    function consider(s, baseline = false) {
      let z = end(s),
        steps = Math.max(fixed, z.ncasts)
      let ops = s.casts.slice(0, steps).map((a) => a.op)
      if (steps < s.casts.length) {
        let replay = end(schedule(p, ops))
        if (replay.kill !== z.kill || replay.damage !== z.damage || replay.margin !== z.margin)
          ops = s.casts.map((a) => a.op)
      }
      const item = {
        goalHP: z.goalHP,
        damage: z.damage,
        kill: z.kill,
        margin: z.margin,
        ncasts: z.ncasts,
        ops,
      }
      if (!best || faster(item, best) < 0) best = item
      if (baseline) original = { ...item, ops: s.casts.map((a) => a.op) }
      {
        const sig = s.casts
          .slice(0, steps)
          .map((a) => a.x + '-' + a.target + '-' + a.t)
          .join('/')
        if (!finalists.has(sig)) finalists.set(sig, item)
      }
      return item
    }
    consider(ready)
    // Guard the incumbent against pruning and verify the requested prefix.
    try {
      let ops = parse(c),
        s = schedule(p, ops)
      if (!fixed || print(c, ops.slice(0, fixed)) === print(c, prefix)) consider(s, true)
    } catch {}
    for (let depth = 0; pool.length && depth < 240; depth++) {
      let table = new Map()
      for (const s of pool)
        for (const x of s.q.slice(0, 3)) {
          let times = new Set()
          let options = x === 3 ? [0] : [0, 7, 9.5, 10]
          let next = f(p.firstMark)
          for (let i = 1; i <= 41; i++) {
            if (p.marks[i] !== undefined) next = p.marks[i]
            if (next >= s.t + p.hitTicks[0]) break
            next += f(p.markCycle)
          }
          let align = next - p.hitTicks[0]
          if (x === 1 && align > s.t && align < s.t + f(12)) options.push(-align)
          for (let v of options) {
            let o = { x, target: 1, t: v < 0 ? -v : 0, w: v < 0 ? 0 : v },
              n = advance(p, s, o)
            if (!n || times.has(n.t)) continue
            times.add(n.t)
            const key =
              n.q.join('') +
              ':' +
              n.deals.join('') +
              ':' +
              n.pending.map((v) => v.target + '_' + v.uses).join('.') +
              ':' +
              Math.floor(n.t / 12) +
              ':' +
              Math.round(n.co * 2) +
              ':' +
              n.casts
                .slice(-3)
                .map((a) => a.x + Math.round((n.t - a.t) / 50))
                .join('.')
            let z = extra(n)
            count++
            let discount = n.pending.filter((a) => a.target === 1).at(-1)?.uses ?? n.u
            let tail = 0,
              seen = 0
            for (let j = n.casts.length - 1; j >= 0; j--) {
              let a = n.casts[j],
                dt = (n.t - a.t) / 30
              if (dt > 30) break
              if (seen & (1 << a.x)) continue
              seen |= 1 << a.x
              if (a.x === 2) tail += 0.16 * Math.max(0, 1 - dt / 30)
              if (a.x === 0 && p.hoshi) tail += 0.12
              if (a.x === 4) tail += 0.11 * Math.max(0, 1 - dt / 16)
              if (a.x === 5) tail += 0.14 * Math.max(0, 1 - dt / 14)
              if (a.x === 1 && dt < sec(p.hitTicks[10])) tail += 0.21
              if (a.x === 0 && p.city) tail += 0.13
            }
            const score = z.kill
              ? 1e5 - z.kill / 30
              : z.damage / scale + 0.032 * n.co + 0.07 * discount + tail - 0.039 * sec(n.t) - 0.013 * n.waste
            n.rank = score
            if (!table.has(key) || table.get(key).rank < score) table.set(key, n)
          }
        }
      if (!table.size) break
      let list = [...table.values()].sort((a, b) => b.rank - a.rank)
      pool = list.slice(0, width)
      for (let n of list.slice(0, Math.min(width, robust ? 12 : 7))) consider(n)
      // Keep earliest paths with different hands, even if their damage is pending.
      let hands = new Set(pool.map((v) => v.q.slice(0, 3).sort().join('')))
      for (let n of list) {
        let k = n.q.slice(0, 3).sort().join('')
        if (!hands.has(k)) {
          pool.push(n)
          hands.add(k)
        }
        if (pool.length >= width + 7) break
      }
      notify({ count, depth: depth + 1, damage: best.damage, kill: best.kill })
      pool = pool.filter((n) => n.t < (best.kill ?? p.limit) && n.rank < 90000)
    }
    // Local improvement from different orders. Keep the input axis in the
    // neighbourhood, even when its unmodified expected finish was slow.
    const byHand = (x) => x.ops.map((a) => a.x).join('')
    const distinct = (a, max) => {
      const out = [],
        seen = new Set()
      for (let x of a) {
        if (seen.has(byHand(x))) continue
        out.push(x)
        seen.add(byHand(x))
        if (out.length >= max) break
      }
      return out
    }
    const finalists0 = [...finalists.values()]
    const seeds = [
      ...new Set([
        best,
        original,
        ...distinct(finalists0.slice().sort(faster), 3),
        ...(robust ? distinct(finalists0.slice().sort(goalFirst), 3) : []),
      ]),
    ].filter(Boolean)
    function tune(start, cmp) {
      let cur = start
      function test(ops) {
        let state = schedule(p, ops)
        const z = consider(state)
        count++
        if (cmp(z, cur) < 0) cur = z
      }
      function reorder(ops) {
        // A swap may violate the queue. Test legality separately and never change a fixed card.
        let q = ready.q.slice()
        for (let j = fixed; j < ops.length; j++) {
          let x = ops[j].x,
            i = q.indexOf(x)
          if (i < 0 || i > 2) return
          q[i] = q[3]
          q.splice(3, 1)
          q.push(x)
        }
        test(ops)
      }
      for (let it = 0; it < 2; it++) {
        let prev = cur
        for (let j = cur.ops.length - 1; j >= fixed; j--) {
          let ops = cur.ops.slice(),
            card = ops[j]
          if (!card) continue
          let state = schedule(p, ops),
            t = state.casts[j]?.t
          if (t === undefined) continue
          let options = [0, 5, 7, 8, 9, 9.5, 10].map((w) => ({ ...card, w, t: 0 }))
          for (let d of [-60, -30, -10, -3, -1, 1, 3, 10, 30, 60])
            if (t + d > 0 && t + d <= p.limit) options.push({ ...card, w: 0, t: t + d })
          if (card.x >= 4 || (card.x === 0 && p.ui))
            for (let target of [1, 3, 2, 0]) {
              if (target === card.target || (target === 0 && card.x === 0)) continue
              options.push({ ...card, target })
            }
          let before = schedule(p, ops.slice(0, j)),
            seen = new Set([t + '/' + card.target])
          for (let o of options) {
            let n = advance(p, before, o)
            if (!n) continue
            let key = n.t + '/' + o.target
            if (seen.has(key)) continue
            seen.add(key)
            ops[j] = o
            test(ops)
          }
        }
        for (let j = fixed; j < cur.ops.length - 1; j++) {
          for (let k = j + 1; k < Math.min(j + 4, cur.ops.length); k++) {
            let ops = cur.ops.slice(),
              a = ops[j],
              b = ops[k]
            if (a.x === b.x) continue
            ops[j] = { ...a, x: b.x, target: b.target }
            ops[k] = { ...b, x: a.x, target: a.target }
            reorder(ops)
            ops[j] = { ...ops[j], w: 0, t: 0 }
            ops[k] = { ...ops[k], w: 0, t: 0 }
            reorder(ops)
          }
        }
        if (prev === cur) break
      }
    }
    for (let i = 0; i < seeds.length; i++) {
      notify({ stage: 'tune', count, i: i + 1, total: seeds.length })
      tune(seeds[i], faster)
      if (robust && seeds[i].goalHP > 0) tune(seeds[i], goalFirst)
    }
    let pilot = null
    if (robust) {
      const candidates = [...finalists.values()].sort(faster)
      const byGoal = candidates.slice().sort(goalFirst)
      const set = new Set([best, ...candidates.slice(0, 11), ...byGoal.slice(0, 15), ...distinct(byGoal, 8)])
      // Preserve hand diversity when one sequence dominates the fast shortlist.
      let represented = new Set([...set].map((b) => b.ops.map((a) => a.x).join('')))
      for (let q of candidates) {
        let k = q.ops.map((a) => a.x).join('')
        if (!represented.has(k)) {
          set.add(q)
          represented.add(k)
        }
        if (set.size >= 42) break
      }
      if (original) set.add(original)
      const samples = 192,
        seed = (c.seed ^ 0x1ef7c42) >>> 0
      let winner = null,
        idx = 0
      for (let q of set) {
        if (idx++ % 6 === 0) notify({ count, stage: 'pilot', i: idx, total: set.size })
        const plan = print(c, q.ops)
        const t = trials({ ...c, plan, seed }, samples)
        const candidate = { q, wins: t.wins, residue: t.goal.mean, median: t.kills?.median ?? Infinity }
        if (
          !winner ||
          candidate.wins > winner.wins ||
          (candidate.wins === winner.wins &&
            (candidate.residue < winner.residue ||
              (candidate.residue === winner.residue && faster(q, winner.q) < 0)))
        )
          winner = candidate
      }
      best = winner.q
      pilot = { wins: winner.wins, samples, n: set.size }
    }
    let base = best.ops.length,
      ops = carry ? extend(p, best) : best.ops
    let check = end(schedule(p, ops))
    if (check.kill !== best.kill || check.damage !== best.damage) ops = best.ops
    let plan = print(p, ops)
    // Preserve formatting and comments when the optimal input is already present.
    if (original && print(p, parse(c)) === plan) plan = c.plan
    return {
      plan,
      count,
      damage: best.damage,
      kill: best.kill,
      margin: best.margin,
      pilot,
      continuation: ops.length - base,
    }
  }
  // Search a bounded number of schedules and replay each with transitions
  // regenerated. Only replayed, validated schedules can become incumbents.
  function search(c, width = 54, notify = () => {}, prefix = [], mode = 'time', carry = false) {
    if (c.phaseMode !== 'estimated') return searchFixed(c, width, notify, prefix, mode, carry)
    const ready = compile(c, prefix)
    if (ready.s.casts.length !== prefix.length) throw Error('保留的开局在预计转场后已超时。')
    let best = null,
      count = 0,
      pass = 0
    const robust = mode === 'steady',
      n = 192,
      shortlist = new Map(),
      queue = [],
      seen = new Set()
    function enqueue(v) {
      if (!seen.has(v)) {
        seen.add(v)
        queue.push(v)
      }
    }
    function consider(r) {
      if (r.s.casts.length < prefix.length) return
      const keep = carry ? r.s.casts.length : Math.max(prefix.length, r.ncasts)
      let ops = r.ops.slice(0, keep)
      const plan = print(c, ops)
      if (shortlist.has(plan)) return
      let v = compile(c, ops)
      if (v.kill !== r.kill || v.damage !== r.damage) return
      const cand = {
        plan,
        kill: r.kill,
        damage: r.damage,
        margin: r.margin,
        ncasts: r.ncasts,
        continuation: Math.max(0, ops.length - r.ncasts),
      }
      shortlist.set(plan, cand)
      if (robust) {
        const z = trials({ ...c, plan, seed: (c.seed ^ 0x1ef7c42) >>> 0 }, n)
        cand.wins = z.wins
        cand.residue = z.goal.mean
      }
      let better = !best
      if (best)
        better =
          (robust
            ? best.wins - cand.wins || cand.residue - best.residue || faster(cand, best)
            : faster(cand, best)) < 0
      if (better) best = cand
    }
    try {
      const original = compile(c)
      if (!prefix.length || print(c, original.ops.slice(0, prefix.length)) === print(c, prefix)) {
        consider(original)
        enqueue(recorded(original.p))
      }
    } catch {}
    enqueue('')
    while (queue.length && pass < 3) {
      let movement = queue.shift()
      const fixed = { ...c, phaseMode: 'fixed', move: movement }
      if (schedule(prep(fixed), prefix).casts.length < prefix.length) continue
      pass++
      const answer = searchFixed(
        fixed,
        width,
        (e) => notify({ ...e, pass, count: count + e.count }),
        prefix,
        mode,
        true,
      )
      count += answer.count
      const b = compile({ ...c, plan: answer.plan })
      consider(b)
      enqueue(recorded(b.p))
    }
    if (!best) {
      consider(ready)
    }
    if (!best) throw Error('没有可行的转场方案。')
    if (carry && best.kill !== null && best.continuation === 0) {
      const r = compile({ ...c, plan: best.plan })
      const ops = extend(r.p, { ops: r.ops, kill: r.kill })
      let q = compile(c, ops)
      if (q.kill === best.kill && q.damage === best.damage && q.s.casts.length > r.ops.length) {
        best.plan = print(c, ops.slice(0, q.s.casts.length))
        best.continuation = q.s.casts.length - r.ops.length
      }
    }
    return { ...best, count, pass, pilot: robust ? { wins: best.wins, samples: n, n: shortlist.size } : null }
  }
  // Enumerate hands modulo a permutation of the three visible slots. Manual
  // casts specify an actor, so the physical left/middle/right order is immaterial.
  function openings(c, b = null) {
    const ops = parse(c),
      first = c.deck.slice(0, 3)
    const key = (xs) => xs.slice().sort().join('')
    const currentKey = key(first),
      desired = c.deck.join('')
    const baseline = b?.s.casts
    let groups = []
    for (let i = 0; i < 4; i++)
      for (let j = i + 1; j < 5; j++)
        for (let k = j + 1; k < 6; k++) {
          const initial = [c.deck[i], c.deck[j], c.deck[k]]
          const rest = c.deck.filter((x) => !initial.includes(x))
          const options = []
          for (let a of rest)
            for (let z of rest)
              if (a !== z) {
                const deck = [...initial, a, z, rest.find((x) => x !== a && x !== z)]
                const q = deck.slice()
                let fail = 0
                for (let ix = 0; ix < ops.length; ix++) {
                  const card = ops[ix].x,
                    slot = q.indexOf(card)
                  if (slot < 0 || slot > 2) {
                    fail = ix + 1
                    break
                  }
                  q[slot] = q[3]
                  q.splice(3, 1)
                  q.push(card)
                }
                const r = { deck, fail, current: deck.join('') === desired }
                if (!fail) {
                  const other = r.current && b ? b : compile({ ...c, deck }, ops)
                  r.count = other.s.casts.length
                  r.kill = other.kill
                  r.damage = other.damage
                  r.same =
                    !!baseline &&
                    r.count === baseline.length &&
                    other.s.casts.every((x, n) => x.t === baseline[n].t && x.cost === baseline[n].cost)
                }
                options.push(r)
              }
          const ok = options.filter((o) => !o.fail),
            same = ok.filter((o) => o.same)
          const best = ok
            .slice()
            .sort(
              (a, b) =>
                Number(b.same) - Number(a.same) ||
                b.damage - a.damage ||
                (a.kill ?? Infinity) - (b.kill ?? Infinity) ||
                Number(b.current) - Number(a.current),
            )[0]
          groups.push({
            initial,
            options,
            legal: ok.length,
            same: same.length,
            best,
            current: key(initial) === currentKey,
          })
        }
    groups.sort((x, y) => y.legal - x.legal || y.same - x.same || Number(y.current) - Number(x.current))
    return {
      groups,
      current: groups.find((x) => x.current),
      best: groups[0],
      total: groups.reduce((n, x) => n + x.legal, 0),
    }
  }
  // Keep the encounter and the six deck indices fixed. For comparison of the
  // two supported variable slots, run each team from scratch without a prefix.
  function teamStudy(c, mode = 'time', notify = () => {}, width = 54, carry = true) {
    const rows = []
    for (const [team, [front, special]] of Object.entries(patterns)) {
      let direct = null
      try {
        const copy = changeTeam(c, front, special),
          q = compile(copy)
        direct = { kill: q.kill, damage: q.damage, count: q.ncasts, config: copy }
      } catch {}
      const source = changeTeam({ ...c, plan: '' }, front, special)
      const step = rows.length + 1
      notify({ step, team, front, special })
      const ans = search(source, width, () => {}, [], mode, carry),
        updated = { ...source, plan: ans.plan }
      const b = compile(updated),
        m = trials(updated)
      if (b.kill !== ans.kill || b.damage !== ans.damage) throw Error('换队后的回放不一致，请检查参数。')
      let row = {
        team,
        front,
        special,
        direct,
        config: updated,
        kill: b.kill,
        damage: b.damage,
        goalHP: b.goalHP,
        count: b.ncasts,
        backup: b.s.casts.length - b.ncasts,
        wins: m.wins,
        draws: m.count,
        examined: ans.count,
      }
      rows.push(row)
      notify({ step, team, row })
    }
    return rows.sort(
      (a, b) =>
        (mode === 'steady' ? b.wins - a.wins : 0) ||
        b.damage - a.damage ||
        (a.kill ?? Infinity) - (b.kill ?? Infinity) ||
        b.wins - a.wins ||
        a.count - b.count,
    )
  }
  // Lock the first few observed trigger ticks while trying a less sensitive
  // starting hand. Never alter timing unless a replay reproduces every cast.
  function anchorOpening(c, b, report = openings(c, b)) {
    const controls = b.ops.map((o, i) => (i < 4 && b.s.casts[i] ? { ...o, t: b.s.casts[i].t, w: 0 } : o))
    const plan = print(c, controls)
    if (plan.length > 4000 || !b.s.casts.length) return null
    const best = report.best
    if (!best.legal) return null
    let n = 0,
      selected = null
    for (let row of best.options) {
      if (row.fail) continue
      const u = { ...c, deck: row.deck, plan }
      const q = compile(u)
      if (
        q.kill === b.kill &&
        q.damage === b.damage &&
        q.s.casts.length === b.s.casts.length &&
        q.s.casts.every((a, i) => a.t === b.s.casts[i].t && a.cost === b.s.casts[i].cost)
      ) {
        n++
        if (!selected || row.current) selected = u
      }
    }
    return selected ? { config: selected, same: n } : null
  }
  // Move a single trigger relative to the actual baseline cast. Resource, hand,
  // transfer and animation constraints still apply to all the following actions.
  function delayScan(c, b = compile(c), seconds = 0.3) {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 5) throw Error('延后秒数应在 0 到 5 秒之间。')
    return b.casts.map((a, i) => {
      let ops = b.ops.slice()
      ops[i] = { ...ops[i], w: 0, t: a.t + f(seconds) }
      const q = compile(c, ops)
      let core = b.groups
        .map((g) => {
          const next = q.groups.find((other) => other.cast === g.cast)
          return { id: g.id, prev: g.full, after: next?.full ?? 0, delta: (next?.full ?? 0) - g.full }
        })
        .filter((z) => z.delta)
      let first = q.casts[i]
      return {
        index: i,
        x: a.x,
        t: a.t,
        delayed: first?.t ?? null,
        hp: q.goalHP,
        diff: q.goalHP - b.goalHP,
        damage: q.damage,
        kill: q.kill,
        core,
        steps: q.ncasts,
      }
    })
  }
  return {
    hitSchedule,
    mikaCalendar,
    mikaOptions,
    emitMika,
    delayScan,
    anchorOpening,
    openings,
    teamStudy,
    parse,
    print,
    defaults,
    prep,
    init,
    advance,
    schedule,
    build,
    prepare,
    battle,
    compile,
    trials,
    generator,
    search,
    sec,
    f,
    places,
    costs,
    labels,
    reference,
    rawCost,
    afford,
    afterMove,
    extend,
    cardsAt,
    bands,
    sensitivity,
    atkNeeded,
    changeTeam,
    repeatToEnd,
    patterns,
  }
}
if (typeof module !== 'undefined' && module.exports) module.exports = createLab()
