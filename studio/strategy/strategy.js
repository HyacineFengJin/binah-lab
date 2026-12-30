// Simulation-guided schedule search. Plain script for a Worker or Node, no shared state.
;(function (root) {
  'use strict'
  const MAX_STEPS = 240
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
  const boundedInt = (x, fallback, lo, hi) => (Number.isFinite(x) ? clamp(Math.trunc(x), lo, hi) : fallback)
  const copy = (obj) => JSON.parse(JSON.stringify(obj))
  const seconds = (t) => Math.floor(1000 * Math.max(0, t) + 1e-7) / 1000
  const sum = (values) => values.reduce((total, x) => total + x, 0)
  const quantile = (sorted, q) => (sorted.length ? sorted[Math.ceil(sorted.length * q) - 1] : null)

  function randomSource(seed) {
    let state = seed >>> 0
    const random = () => {
      let z = (state = (state + 0x6d2b79f5) >>> 0)
      z = Math.imul(z ^ (z >>> 15), z | 1)
      z ^= z + Math.imul(z ^ (z >>> 7), z | 61)
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296
    }
    const index = (n) => Math.floor(random() * n)
    const pick = (values) => values[index(values.length)]
    const weighted = (values, score) => {
      if (values.length < 2) return values[0]
      const weights = values.map(score)
      let u = random() * sum(weights)
      for (let i = 0; i < weights.length; ++i) {
        if ((u -= weights[i]) < 0) return values[i]
      }
      return values.at(-1)
    }
    return { random, index, pick, weighted }
  }
  function decks(deck, allowDeck, allowOpening = false) {
    if (allowOpening && deck.length > 3) {
      // Hand slots are interchangeable until a card is played. Choose each
      // unordered starting hand once and permute only its draw pile.
      const groups = []
      for (let i=0; i<deck.length-2; i++)
        for (let j=i+1; j<deck.length-1; j++)
          for (let k=j+1; k<deck.length; k++){
            const head=[deck[i],deck[j],deck[k]]
            groups.push(decks(head.concat(deck.filter(a=>!head.includes(a))),true))
          }
      return groups[0].flatMap((_,i)=>groups.map(g=>g[i]))
    }
    if (!allowDeck || deck.length < 5) return [deck]
    const out = []
    function visit(order, tail) {
      if (!tail.length) out.push(order)
      for (const actor of tail)
        visit(
          [...order, actor],
          tail.filter((x) => x !== actor),
        )
    }
    visit(deck.slice(0, 3), deck.slice(3))
    return out
  }

  // Predict only the cards to propose. BAEngine checks the actual queue,
  // including transformed cards, plus every fee and timing constraint.
  function play(queue, actor) {
    const slot = queue.indexOf(actor)
    if (queue.length > 3 && slot >= 0 && slot < 3) {
      queue[slot] = queue.splice(3, 1)[0]
      queue.push(actor)
    }
  }
  function stateAt(deck, steps, length) {
    const queue = deck.slice()
    for (let i = 0; i < length; ++i) play(queue, steps[i].actor)
    return queue
  }
  function profiles(plan, data) {
    const front = plan.deck.filter((i) => i < 4)
    return plan.team.map((member, actor) => {
      if (!member) return null
      const student = data.students?.find((s) => s.id === member.id)
      const rule = data.rules?.[member.id] || {}
      const ex = clamp(member.ex ?? 5, 1, 5)
      const cost = member.cost ?? student?.cost?.[ex - 1] ?? 3
      const targets =
        rule.target === 'ally'
          ? front
          : rule.target === 'other'
            ? front.filter((i) => i !== actor)
            : rule.target === 'self'
              ? [actor]
              : [null]
      const optionalForm =
        rule.target === 'enemy' &&
        plan.autoEffects !== false &&
        (rule.formTargets?.includes('self') ||
          (!rule.formTargets &&
            data.skills?.[member.id]?.Ex?.ExtraSkills?.some(
              (s) => s.Type === 'Ex' && !s.TargetCount && !s.Effects?.length,
            )))
      if (optionalForm) targets.push(actor)
      if (rule.target === 'enemy' && rule.targetOptions?.includes('other'))
        targets.push(...front.filter((x) => x !== actor))
      const hit = student?.role === 'DamageDealer'
      const boosts = (rule.effects || []).filter((e) =>
        ['atk', 'crit', 'damage', 'special', 'def'].includes(e.kind),
      )
      const support = boosts.length > 0 && (!hit || boosts.some((e) => e.kind === 'def'))
      const duration = Math.max(0, ...boosts.map((e) => e.duration || 0))
      const discount = !!(plan.autoEffects !== false && rule.fee?.half)
      // Weak proposal priors only. No student IDs or reference sequences.
      const weight = (hit ? 2.1 : support || discount ? 1.7 : 1) * (4 / (cost + 1)) ** 0.65
      const healer = rule.priority === 'heal' || student?.role === 'Healer'
      return { actor, targets, cost, hit, support, discount, weight, duration, optionalForm, rule, healer }
    })
  }

  // Cross-entropy update over the elite distribution. Each trajectory has
  // bounded total weight irrespective of how long it survived. Keep nonzero
  // probability for all legal actions, including students with unknown roles.
  function policy(cards, keep) {
    const m = cards.length
    const vector = () => Array(m).fill(0)
    const matrix = (n) => Array.from({ length: n }, vector)
    const visits = vector(),
      holds = vector()
    const first = matrix(12),
      after = matrix(m),
      targets = matrix(m)
    const order = new Map()
    const mix = (x, y) => 0.4 * x + 0.6 * y
    const blend = (x, y) => x.forEach((v, i) => (x[i] = mix(v, y[i])))
    function fit(elites) {
      if (!elites.length) return
      const v = vector(),
        h = vector()
      const p = matrix(first.length),
        a = matrix(m),
        t = matrix(m)
      const o = new Map()
      for (const [rank, candidate] of elites.entries()) {
        const w = Math.exp((-2 * rank) / elites.length)
        const deck = candidate.plan.deck.join('')
        o.set(deck, (o.get(deck) || 0) + w)
        const n = candidate.relevant - keep
        for (let d = 0; d < n; ++d) {
          const i = keep + d,
            row = candidate.rows[i]
          const x = row.actor,
            f = (w * 8) / Math.max(n, 5)
          v[x] += f
          if (row.before >= 7 && row.before > row.cost + 0.75) h[x] += f
          if (d < p.length) p[d][x] += w
          if (i > 0) a[candidate.rows[i - 1].actor][x] += f
          if (row.target != null) t[x][row.target] += f
        }
      }
      blend(visits, v)
      blend(holds, h)
      after.forEach((x, i) => blend(x, a[i]))
      first.forEach((x, i) => blend(x, p[i]))
      targets.forEach((x, i) => blend(x, t[i]))
      for (const k of new Set([...order.keys(), ...o.keys()])) {
        order.set(k, mix(order.get(k) || 0, o.get(k) || 0))
      }
    }
    function probability(row, x, alpha) {
      return row ? (alpha + row[x]) / (m * alpha + sum(row)) : 1 / m
    }
    return {
      fit,
      deckWeight: (deck) => 1 + (order.get(deck.join('')) || 0),
      action: (x, depth, prev) =>
        cards[x].weight ** 0.5 *
        probability(first[depth], x, 0.32) ** 0.8 *
        probability(after[prev], x, 0.28) ** 0.85 *
        probability(visits, x, 1) ** 0.6,
      aim: (x, y) => probability(targets[x], y, 0.2),
      hold: (x) => (holds[x] + 0.8) / (visits[x] + 3.8),
    }
  }

  function expectedOrder(goal) {
    return (a, b) => {
      const byGoal = goal === 'time' ? 0 : b.goalDamage - a.goalDamage
      return (
        byGoal ||
        (a.kill ?? Infinity) - (b.kill ?? Infinity) ||
        b.damage - a.damage ||
        b.goalDamage - a.goalDamage ||
        Number(b.baseline) - Number(a.baseline) ||
        a.active - b.active ||
        a.plan.steps.length - b.plan.steps.length ||
        a.mark - b.mark
      )
    }
  }
  function different(list, n, key = (c) => c.family) {
    const out = [],
      seen = new Set()
    for (const candidate of list) {
      const k = key(candidate)
      if (!seen.has(k)) {
        out.push(candidate)
        seen.add(k)
        if (out.length >= n) break
      }
    }
    return out
  }
  function archive(limit, compare) {
    const pool = []
    function add(candidate) {
      const i = pool.findIndex((c) => c.family === candidate.family)
      if (i >= 0) {
        if (compare(candidate, pool[i]) >= 0) return
        pool.splice(i, 1)
      }
      if (pool.length === limit && compare(candidate, pool.at(-1)) >= 0) return
      pool.push(candidate)
      pool.sort(compare)
      if (pool.length > limit) pool.length = limit
    }
    // Keep a spread of different openings in addition to the global leaders.
    function diverse(size) {
      const leaders = pool.slice(0, Math.ceil(size / 2))
      const extra = different(pool, size, (c) => c.opening)
      return [...new Set([...leaders, ...extra, ...pool])].slice(0, size)
    }
    return { pool, add, diverse }
  }

  function report(samples) {
    const n = samples.length
    const kills = samples
      .filter((s) => s.win)
      .map((s) => s.kill)
      .sort((a, b) => a - b)
    const damage = samples.map((s) => s.damage).sort((a, b) => a - b)
    const wins = kills.length,
      rate = n ? wins / n : null
    let interval = null
    if (n) {
      const z = 1.959964
      const center = rate + (z * z) / (2 * n)
      const error = z * Math.sqrt((rate * (1 - rate) + (z * z) / (4 * n)) / n)
      const scale = 1 + (z * z) / n
      interval = [Math.max(0, (center - error) / scale), Math.min(1, (center + error) / scale)]
    }
    return {
      trials: n,
      wins,
      rate,
      interval,
      median: quantile(kills, 0.5),
      p90: quantile(kills, 0.9),
      meanGoalDamage: n ? sum(damage) / n : null,
      p10Damage: quantile(damage, 0.1),
      invalidTrials: samples.filter((s) => s.invalid).length,
    }
  }
  function riskOrder(a, b) {
    return (
      b.wins - a.wins ||
      b.p10Damage - a.p10Damage ||
      b.meanGoalDamage - a.meanGoalDamage ||
      (a.p90 ?? Infinity) - (b.p90 ?? Infinity) ||
      (a.median ?? Infinity) - (b.median ?? Infinity) ||
      0
    )
  }

  function search(plan, data = root.BAData, options = {}) {
    const engine = options.engine || root.BAEngine
    const combat = options.combat || root.BACombat
    if (!engine?.run || !combat?.simulate) throw Error('找轴需要先载入费用与战斗模拟模块。')
    if (
      !Array.isArray(plan?.team) ||
      plan.team.length > 6 ||
      !Array.isArray(plan.steps) ||
      !Number.isFinite(plan.duration) ||
      plan.duration <= 0 ||
      !data
    )
      throw Error('请先选择队伍与关卡。')
    const enabled = plan.team.flatMap((v, i) => (v ? [i] : []))
    if (
      !enabled.length ||
      !Array.isArray(plan.deck) ||
      plan.deck.length !== enabled.length ||
      enabled.some((i) => !plan.deck.includes(i))
    )
      throw Error('请检查编队、起手与备牌。')
    if (plan.steps.length > MAX_STEPS) throw Error('单轴最多 240 步。')
    const budget = boundedInt(options.budget, 1200, 1, 100000)
    const seed = boundedInt(options.seed ?? plan.seed, 0, 0, 2147483647)
    const goal = ['time', 'damage', 'stable'].includes(options.goal) ? options.goal : 'time'
    const stable = goal === 'stable'
    const deadline = clamp(plan.goal ?? plan.duration, 0, plan.duration)
    const locked = plan.steps.findLastIndex((s) => s.lock === true) + 1
    const keep = boundedInt(options.keep, locked, 0, plan.steps.length)
    const fixed = plan.steps.slice(0, keep)
    const size = boundedInt(options.size, 4, 1, 8)
    const { random, index, pick, weighted } = randomSource(seed)
    const cards = profiles(plan, data)
    const policyNet = policy(cards, keep)
    const compare = expectedOrder(goal)
    const elite = archive(56, compare)
    const openingBest = new Map()
    const warningSet = new Set()
    const stats = {
      expected: 0,
      pilot: 0,
      audit: 0,
      invalid: 0,
      duplicate: 0,
      schedules: 0,
      traces: 0,
      feedback: 0,
      updates: 0,
      beamDepth: 0,
      phases: {},
    }
    const seen = new Set()
    const cast = typeof combat.compile === 'function' ? combat.compile(plan, data) : null
    const events = plan.boss?.events || []
    const stuns = events.filter((e) => e.kind === 'stun')
    const edges = events
      .flatMap((e) => [e.time, e.time + e.duration])
      .filter((t) => t > 0 && t < plan.duration)
    const windows = events
      .flatMap((e) =>
        e.kind === 'invulnerable' || e.kind === 'stun'
          ? [e.time + e.duration]
          : e.kind === 'vulnerable'
            ? [e.time]
            : [],
      )
      .filter((t) => t > 0 && t < plan.duration && (goal === 'time' || t < deadline))
    function allocation(n) {
      const auditBudget = n >= 16 ? Math.floor(n * (stable ? 0.24 : 0.12)) : 0
      const pilotBudget = stable && n >= 16 ? Math.floor(n * 0.2) : 0
      const optimization = n - auditBudget - pilotBudget
      const rolloutBudget = Math.max(1, optimization - Math.min(12, Math.floor(optimization * 0.06)))
      return { auditBudget, pilotBudget, optimization, rolloutBudget }
    }
    const { auditBudget, pilotBudget, optimization, rolloutBudget } = allocation(budget)
    const progressStep = Math.max(1, Math.ceil(budget / 160))
    let count = 0,
      cancelled = false,
      last = -1,
      phase = 'baseline'
    let baseline = null,
      issue = '',
      fallback = false
    function interrupted() {
      if (
        options.signal?.aborted ||
        options.cancelled === true ||
        (typeof options.cancelled === 'function' && options.cancelled())
      )
        cancelled = true
      return cancelled
    }
    function progress(next, force = false, best = elite.pool[0]) {
      if (!options.progress || cancelled) return
      if (!force && phase === next && count - last < progressStep) return
      last = count
      if (
        options.progress({
          phase: next,
          count,
          budget,
          fraction: next === 'done' ? 1 : count / budget,
          kill: best?.kill ?? null,
          damage: best?.damage ?? 0,
          goalDamage: best?.goalDamage ?? 0,
        }) === false &&
        next !== 'done'
      )
        cancelled = true
    }
    function stage(name) {
      progress(name, true)
      phase = name
    }
    function available(ceiling) {
      return count < ceiling && !interrupted()
    }
    function run(p) {
      ++stats.schedules
      return engine.run(p, data, { lean: true })
    }
    function simulate(p, replay, rngSeed = null, detail = false) {
      const mode = rngSeed == null ? 'expected' : 'sample'
      const params = { detail, mode, seed: rngSeed ?? seed }
      if (detail) ++stats.traces
      ++count
      ++stats[rngSeed == null ? 'expected' : phase]
      stats.phases[phase] = (stats.phases[phase] || 0) + 1
      let result
      if(root.BALab?.recast && engine===root.BAEngine && combat===root.BACombat) {
        const joint=root.BALab.recast(p,replay,data,params,cast)
        result=joint.battle
        if(joint.iterations>1){
          stats.feedback+=joint.iterations-1
          result.scheduledRows=joint.replay.rows
          const issue=joint.replay.rows.findIndex(row=>!row.valid)
          if(issue>=0&&!result.blockedCasts.includes(issue))
            result.blockedCasts=[...result.blockedCasts,issue].sort((a,b)=>a-b)
        }
      }else result = cast ? cast(replay, params, p) : combat.simulate(p, replay, data, params)
      if (result.missingBoss) throw Error('请先选择或导入关卡，并填写首领血量。')
      if (
        !Number.isFinite(result.damage) ||
        !Number.isFinite(result.hp) ||
        (result.kill != null && !Number.isFinite(result.kill))
      )
        throw Error('模拟结果缺少有效的伤害、剩余血量或击杀时间。')
      return result
    }

    const starts = [],
      startStates = new Map()
    let rate = null,
      feeError
    for (const deck of decks(plan.deck, options.allowDeck === true, options.allowOpening === true)) {
      const replay = run({ ...plan, deck, steps: fixed })
      if (replay.errors?.length) {
        feeError ??= replay.errors[0]
        continue
      }
      if (replay.rows.length !== fixed.length || replay.rows.some((r) => !r.valid)) continue
      starts.push(deck)
      startStates.set(deck.join(''), replay)
      rate ??= replay.rate
    }
    if (!starts.length)
      throw Error(feeError || '锁定部分无法按给定起手与备牌执行，请检查手牌、目标或战斗时限。')
    if (starts.length > 1) warningSet.add(options.allowOpening ?
      '起手和备牌都参与搜索。实战请确认起手、补牌和技能目标。' :
      '起手三张固定，候选可能更换备牌顺序，实战需核对补牌。')
    if (plan.mode === 'sample') warningSet.add('候选的伤害和秒数以期望模式计算，单次抽样可能不同。')
    if (plan.steps.slice(keep).some((s) => s.cost != null || s.duration != null || s.delay != null))
      warningSet.add('原轴保留手填费用与效果。新轴仅继承锁定步骤的手填覆盖。')

    const average = sum(enabled.map((x) => cards[x].cost)) / enabled.length
    const rateEstimate = rate || plan.rate || enabled.length * 0.07
    const cap = clamp(startStates.get(starts[0].join('')).cap ?? 10, 0, 11)
    const thresholds = cap > 10 ? [7.5, 9, 9.7, 10, cap] : [7.5, 9, 9.7, 10]
    const initialLength = Math.min(
      MAX_STEPS,
      Math.max(
        keep + 1,
        Math.ceil(((rateEstimate * plan.duration + (plan.startCost || 0)) * 1.6) / Math.max(1, average)) + 5,
      ),
    )
    const carriers = enabled
      .slice()
      .sort((x, y) => Number(cards[y].hit) - Number(cards[x].hit) || cards[y].cost - cards[x].cost)
    const focus = carriers[0]
    const chooser = () => weighted(starts, policyNet.deckWeight)
    function supportTarget(actor, carry, learned) {
      const c = cards[actor]
      if (c.targets.length < 2) return c.targets[0]
      if (c.optionalForm) return learned && random() < 0.25 ? actor : null
      if (c.targets[0] === null) return learned && random() < 0.2 ? pick(c.targets) : null
      if (c.healer) {
        const targeted = events.find((e) => e.kind === 'attack' && c.targets.includes(e.target))?.target
        if (targeted != null && (!learned || random() < 0.6)) return targeted
        return weighted(c.targets, (y) => policyNet.aim(actor, y))
      }
      const best = c.targets.includes(carry) ? carry : carriers.find((x) => c.targets.includes(x))
      if (!learned) return best
      return weighted(c.targets, (y) => (y === best ? 3 : cards[y].hit ? 1.4 : 1) * policyNet.aim(actor, y))
    }

    // Transformations, redraws and physical copy ownership need a fresh engine
    // decision after each action. Cache only the small, immutable hand snapshot.
    const chained = !!(root.BAChain?.applies?.(plan) && startStates.get(starts[0].join('')).choices)
    const snapshots = new Map()
    const cardKey = (s) => [s.actor, s.source, s.target, s.target2, s.time, s.minCost, s.wait].join(',')
    function nextHand(deck, steps, prefix) {
      const key = prefix + '/' + cardKey(steps.at(-1))
      if (snapshots.has(key)) return snapshots.get(key)
      const state = run({ ...plan, deck, steps })
      if (!state.rows.at(-1)?.valid || state.errors?.length) return null
      const { hand, deck: tail, choices, status } = state
      const next = { hand, deck: tail, choices, status, key }
      if (snapshots.size >= 1800) snapshots.clear()
      snapshots.set(key, next)
      return next
    }
    function generate(deck, requested = fixed, style = {}) {
      const begin = style.begin ?? keep
      const steps = begin === keep ? fixed.slice() : requested.slice(0, begin)
      let state = style.state || startStates.get(deck.join(''))
      let queue = state?.hand && state?.deck ? [...state.hand, ...state.deck] : stateAt(deck, steps, begin)
      let prefix = chained ? [deck.join(''), ...steps.slice(keep).map(cardKey)].join('/') : ''
      const carry = style.carry ?? focus
      const length = Math.min(MAX_STEPS, style.length ?? Math.max(initialLength, requested.length))
      let packed = -100
      for (let i = begin; i < length; ++i) {
        if (chained && i % 16 === 0 && interrupted()) break
        const hand = queue.slice(0, 3).filter((x) => cards[x]?.targets.length && !style.exclude?.has(x))
        if (!hand.length) break
        const ref = requested[i]
        const prev = steps[i - 1]?.actor
        let x = ref?.actor
        const free =
          chained && state.choices.filter((a) => hand.includes(a.actor) && a.cost === 0 && a.form > 0)
        const same = hand.includes(x)
        if (!same) {
          if (free?.length && random() < 0.87) x = pick(free).actor
          else if (style.dynamic) {
            const value = (a) => {
              const c = cards[a]
              if (a === carry) return 9
              if (!c.support && !c.discount) return style.rank[a] / 4
              // Rotate useful cards. Long effects can outlive an entire
              // burst, and a cheap filler need not replace a short buff.
              const age = Math.min(7, i - steps.findLastIndex((s) => s.actor === a))
              return 3 + 0.4 * age + (c.discount ? 0 : c.duration > 20 ? -0.2 : 0.15) + style.noise[a]
            }
            x = hand.reduce((a, b) => (value(a) >= value(b) ? a : b))
          } else if (style.rank) x = hand.reduce((a, b) => (style.rank[a] > style.rank[b] ? a : b))
          else if (random() < 0.11) x = pick(hand)
          else x = weighted(hand, (a) => policyNet.action(a, i - keep, prev))
        }
        const c = cards[x]
        const target =
          same && c.targets.includes(ref.target) ? ref.target : supportTarget(x, carry, !style.rank)
        const step = { actor: x, target }
        if (same) {
          for (const k of ['time', 'minCost', 'wait']) if (ref[k] != null) step[k] = ref[k]
        } else if (style.rank) {
          if (
            i - packed >= Math.max(1, deck.length - 3) &&
            ((style.pack === 'support' && c.support && !c.discount) ||
              (style.pack === 'carry' && x === carry))
          )
            step.minCost = 9.8
        } else if (random() < policyNet.hold(x)) step.minCost = pick(thresholds)
        if (!chained) {
          steps.push(step)
          play(queue, x)
        } else {
          const choices = state.choices.filter((a) => a.actor === x)
          const chosen =
            choices.find((a) => a.source === ref?.source) ||
            (random() < 0.8 && choices.find((a) => a.source === x)) ||
            pick(choices)
          if (chosen?.source !== x && chosen?.source != null) step.source = chosen.source
          if (chosen?.cost === 0 && chosen.form > 0 && !same) delete step.minCost
          if ((c.rule.targetCount === 2 || state.status?.[x]?.buddies) && chosen?.form === 0) {
            const front = carriers.filter((a) => a < 4)
            step.target = front.includes(ref?.target) ? ref.target : front.includes(carry) ? carry : front[0]
            step.target2 =
              front.includes(ref?.target2) && ref.target2 !== step.target
                ? ref.target2
                : front.find((a) => a !== step.target)
          } else if (
            chosen?.form > 0 &&
            !c.optionalForm &&
            ['area', 'enemy', 'team', 'none'].includes(c.rule.formTargets?.[chosen.form])
          ) {
            step.target = null
          }
          steps.push(step)
          let next = nextHand(deck, steps, prefix)
          if (!next && (step.minCost || step.time || step.wait)) {
            delete step.minCost
            delete step.time
            delete step.wait
            next = nextHand(deck, steps, prefix)
          }
          if (!next) {
            steps.pop()
            break
          }
          state = next
          prefix = next.key
          queue = [...state.hand, ...state.deck]
        }
        if (step.minCost >= 7) packed = i
      }
      return steps
    }

    function replayCandidate(deck, steps, original, extend) {
      let proposed = original ? plan : { ...plan, deck, steps }
      let replay = run(proposed)
      if (!original && extend) {
        // Extend when discounts made the rough length estimate too short.
        while (
          steps.length &&
          steps.length < MAX_STEPS &&
          steps.length >= initialLength &&
          replay.rows.at(-1)?.valid &&
          replay.rows.at(-1).t + 0.5 < plan.duration
        ) {
          const longer = generate(deck, steps, { length: Math.min(MAX_STEPS, steps.length * 2) })
          if (longer.length <= steps.length) break
          proposed = { ...plan, deck, steps: longer }
          steps = longer
          replay = run(proposed)
        }
      }
      for (let fix = 0; ; ++fix) {
        const invalid = replay.rows.findIndex((r) => !r.valid || r.t == null)
        if (invalid >= 0 || replay.rows.length !== steps.length) {
          if (original) issue = replay.rows[invalid]?.reason || '费用、时限、手牌或目标不符'
          if (original || invalid < keep) return null
          const remaining = steps
          steps = steps.slice(0, invalid)
          proposed = { ...plan, deck, steps }
          replay = run(proposed)
          if (replay.rows.length !== steps.length || replay.rows.some((r) => !r.valid || r.t == null))
            return null
          // A transformation may invalidate the ordinary FIFO proposal.
          // Restart only the remaining suffix from the authoritative hand.
          if (
            extend &&
            fix < 12 &&
            replay.hand?.length &&
            replay.deck &&
            !replay.hand.includes(remaining[invalid].actor)
          ) {
            steps = generate(deck, remaining, { begin: invalid, state: replay })
            proposed = { ...plan, deck, steps }
            replay = run(proposed)
            continue
          }
        }
        // Explicit stun windows can be avoided in advance. The combat simulation
        // remains authoritative for dynamically triggered events and deaths.
        if (original || !stuns.length || fix >= 16) break
        const row = replay.rows.find(
          (r, i) =>
            i >= keep &&
            stuns.some(
              (e) =>
                (e.target == null ? r.actor < 4 : e.target === r.actor) &&
                e.time <= r.t &&
                r.t < e.time + e.duration,
            ),
        )
        if (!row) break
        const end = Math.max(
          ...stuns
            .filter(
              (e) =>
                (e.target == null ? row.actor < 4 : e.target === row.actor) &&
                e.time <= row.t &&
                row.t < e.time + e.duration,
            )
            .map((e) => e.time + e.duration),
        )
        steps = steps.slice()
        steps[row.i] = { ...steps[row.i], time: Math.ceil(end * 1000) / 1000 }
        proposed = { ...plan, deck, steps }
        replay = run(proposed)
      }
      if (replay.errors?.length) {
        if (original) issue = String(replay.errors[0])
        return null
      }
      return [proposed, replay]
    }

    function score(deck, steps, limit, original = false, extend = true, repairs = 2) {
      if (!available(limit)) return null
      const checked = replayCandidate(deck, steps, original, extend)
      if (!checked) return null
      const [p, replay] = checked
      let rows = replay.rows
      const signature = [
        deck.join(''),
        ...rows.map((r, i) =>
          [
            r.actor,
            r.source,
            r.target,
            r.target2,
            r.form,
            r.t,
            r.cost,
            p.steps[i].duration,
            p.steps[i].delay,
          ].join(','),
        ),
      ].join('/')
      if (seen.has(signature)) {
        ++stats.duplicate
        return null
      }
      if (seen.size >= 4800) seen.clear()
      seen.add(signature)
      const z = simulate(p, replay)
      if(z.scheduledRows)rows=z.scheduledRows
      if (z.valid === false || z.blockedCasts?.length) {
        ++stats.invalid
        if (original) issue = '原轴中有角色在受控或退场后无法施放。'
        progress(phase)
        const i = z.blockedCasts?.[0]
        if (original || !repairs || !(i >= keep && i < rows.length) || !available(limit)) return null
        const prefix = p.steps.slice(0, i)
        if (repairs > 1) {
          const who = rows[i].actor,
            death = z.students?.[who]?.deadAt
          if (death != null) {
            const k = prefix.findLastIndex(
              (s, j) =>
                j >= keep &&
                cards[s.actor].healer &&
                cards[s.actor].targets.includes(who) &&
                s.target !== who &&
                rows[j].t < death,
            )
            if (k >= 0) {
              const draft = p.steps.slice()
              draft[k] = { ...draft[k], target: who }
              const saved = score(deck, draft, limit, false, false, repairs - 1)
              if (saved) return saved
            }
          }
          const state = run({ ...p, steps: prefix })
          const excluded = new Set([rows[i].actor])
          const fresh = generate(deck, p.steps, { begin: i, state, exclude: excluded })
          if (fresh.length > i) {
            const fixedResult = score(deck, fresh, limit, false, false, repairs - 1)
            if (fixedResult) return fixedResult
          }
        }
        return score(deck, prefix, limit, false, false, 0)
      }
      const kill = z.kill ?? null
      const after = kill == null ? -1 : rows.findIndex((r) => r.t > kill)
      const active = Math.max(keep, after < 0 ? rows.length : after)
      const pastGoal = goal === 'time' ? -1 : rows.findIndex((r) => r.t > deadline)
      const relevant = Math.max(keep, Math.min(active, pastGoal < 0 ? active : pastGoal))
      const key = rows
        .slice(keep, relevant)
        .map((r) => '' + r.actor + (r.target ?? '-'))
        .join('')
      const c = {
        plan: p,
        rows,
        baseline: original,
        mark: count,
        kill,
        damage: z.damage,
        hp: z.hp,
        goalDamage: z.goalDamage ?? z.damage,
        goalHP: z.goalHP ?? z.hp,
        active,
        relevant,
        family: deck.join('') + '/' + key,
        opening: deck.join('') + '/' + key.slice(0, 8),
        interrupted: z.interruptedCasts || [],
        warnings: z.warnings || [],
      }
      elite.add(c)
      // A less explosive opening can win substantially more often in sample
      // mode. Keep a representative even if all top expected rows converge.
      const opener = c.rows[keep]?.actor
      if (stable && opener != null && (!openingBest.has(opener) || compare(c, openingBest.get(opener)) < 0))
        openingBest.set(opener, c)
      progress(phase)
      return c
    }

    function train() {
      policyNet.fit(elite.diverse(12))
      ++stats.updates
    }
    function vary(deck, steps, limit, style) {
      if (!available(limit)) return null
      return score(deck, generate(deck, steps, style), limit)
    }
    function priority(mode, n) {
      const carry = n < 5 ? focus : pick(carriers.slice(0, Math.min(3, carriers.length)))
      const rank = cards.map((c) => {
        if (!c) return -Infinity
        if (mode === 'cheap') return -c.cost
        if (mode === 'heavy') return Number(c.hit) * 12 + c.cost
        if (mode === 'random') return random()
        return (
          (c.discount ? 4.4 : c.actor === carry ? 4 : c.support ? 3 : c.hit ? 1.5 : 1) +
          (n < 4 ? 0 : 3 * random()) -
          c.cost * 0.12
        )
      })
      const pack = ['none', 'support', 'carry'][n % 3]
      return { rank, carry, pack }
    }
    // Propose a synchronized opening without assuming a specific roster. Try
    // distinct legal subsets of one hand rotation. A support before a key hit,
    // a cost reduction before payment, and a short group of casts are useful
    // priors. The real simulator, including possible overwrites, ranks them.
    const rotations = new Map()
    function openings(deck, carry) {
      const id = deck.join('') + '/' + carry
      if (rotations.has(id)) return rotations.get(id)
      const state = startStates.get(deck.join(''))
      const queue = state.hand && state.deck ? [...state.hand, ...state.deck] : stateAt(deck, fixed, keep)
      const depth = Math.min(MAX_STEPS - keep, Math.min(5, Math.max(1, deck.length - 1)))
      const out = []
      function expand(q, path) {
        const pos = path.indexOf(carry)
        if (pos >= 0 && path.length >= Math.max(1, depth - 1)) {
          let rank = -Math.abs(path.length - 1 - pos - 1.5) * 0.2
          for (const [i, x] of path.entries()) {
            const c = cards[x]
            rank += c.discount ? (i < pos ? 2.5 : -0.5) : c.support ? 1.6 : x === carry ? 2 : -0.4
            rank -= c.cost * 0.07
            if (c.support && !c.discount && i > pos) rank -= c.duration * 0.002
          }
          out.push({ path, rank })
        }
        if (path.length >= depth) return
        for (const x of q.slice(0, 3)) {
          if (path.includes(x) || !cards[x]?.targets.length) continue
          const next = q.slice()
          play(next, x)
          expand(next, [...path, x])
        }
      }
      expand(queue, [])
      const list = out.sort((a, b) => b.rank - a.rank)
      rotations.set(id, list)
      return list
    }
    function synchronize(deck, steps, carry, variant) {
      const replay = run({ ...plan, deck, steps })
      const rows = replay.rows
      const draft = steps.slice()
      const prior = new Map()
      let left = keep
      for (let i = keep; i < rows.length && rows[i].valid; ++i) {
        const row = rows[i]
        if (row.actor !== carry) {
          if (cards[row.actor].discount || !cards[row.actor].support) left = i + 1
          continue
        }
        let right = i
        while (right + 1 < rows.length && right - i < 3) {
          const next = rows[right + 1],
            c = cards[next.actor]
          if (!next.valid || c.discount || !c.support) break
          const old = prior.get(next.actor)
          if (old != null && old + c.duration > row.t + 5 && variant % 3 !== 2) break
          ++right
        }
        // The first burst action banks enough cost to release the others.
        // Deliberately vary the reserve: some buffs can land after EX starts.
        const reserve = [0.2, 0.5, 1.1, 0][variant % 4]
        let remaining = 0
        for (let j = right; j >= left; --j) {
          remaining += rows[j].cost
          if (j === i || (j === left && cards[rows[j].actor].duration < 20)) {
            const amount = Math.min(cap, remaining - reserve)
            if (amount > rows[j].cost + 0.01)
              draft[j] = { ...draft[j], minCost: Math.round(amount * 100) / 100 }
          }
          if (j !== i) prior.set(rows[j].actor, rows[j].t)
        }
        left = right + 1
      }
      return draft
    }
    function guided(deck, n, limit) {
      const hitters = carriers.filter((x) => cards[x].hit)
      if (!hitters.length) hitters.push(focus)
      const carry =
        n < 4
          ? focus
          : n < 12
            ? (hitters[Math.floor(n / 4) % hitters.length] ?? focus)
            : (pick(hitters) ?? focus)
      const options = openings(deck, carry)
      if (!options.length) return vary(deck, fixed, limit)
      const path = options[n % options.length].path
      const start = fixed.concat(path.map((actor) => ({ actor, target: supportTarget(actor, carry, false) })))
      const rank = cards.map((c) =>
        !c
          ? -Infinity
          : (c.actor === carry ? 6 : c.discount ? 5 : c.support ? 4 : 1) +
            (n < 3 ? 0 : random() * 2.5) -
            c.cost * 0.15,
      )
      const noise = cards.map(() => (n < 3 ? 0 : random() * 1.2))
      const candidate = generate(deck, start, { rank, carry, dynamic: n < 3 || n % 3 !== 0, noise })
      return score(deck, synchronize(deck, candidate, carry, n), limit)
    }
    function seedSearch(limit, round) {
      stage('start')
      // Include the unchanged plan, no additional casts, the player's order
      // without waits, cheapest-first, carry-first and sampled priority cycles.
      if (!round && available(limit)) score(starts[0], fixed, limit, false, false)
      if (!round && plan.steps.length > keep && available(limit)) {
        const asap = plan.steps.map(({ actor, target }) => ({ actor, target }))
        vary(starts[0], asap, limit)
        vary(starts[0], plan.steps, limit)
      }
      if (!round) {
        const first = startStates.get(starts[0].join('')).hand || starts[0].slice(0, 3)
        for (const time of windows.filter((t) => t <= Math.max(12, cap / rateEstimate)).slice(0, 3)) {
          for (const x of first)
            if (cards[x]?.targets.length && available(limit)) {
              const move = { actor: x, target: supportTarget(x, focus, false), time: seconds(time) }
              vary(starts[0], fixed.concat(move), limit)
            }
        }
      }
      const cycle = ['setup', 'heavy', 'setup', 'cheap', 'heavy', 'random']
      const attempts = Math.max(16, (limit - count) * 3)
      let seenAt = count,
        stale = 0
      for (let i = 0; i < attempts && stale < 48 && available(limit); ++i) {
        const n = Math.floor(i / starts.length) + round * 6
        const deck = starts[i % starts.length]
        if (n === 0 || n === 1 || n === 4 || (n > 6 && n % 4 === 0)) guided(deck, n, limit)
        else {
          const style = n >= 6 && random() < 0.56 ? {} : priority(cycle[n % cycle.length], n)
          vary(deck, fixed, limit, style)
        }
        if (i % 14 === 13) train()
        stale = seenAt === count ? stale + 1 : 0
        seenAt = count
      }
      train()
    }

    // Beam members carry full, simulated continuations. At depth d, compare
    // every legal next card under both inherited and sampled continuations.
    // Integer hand/target signatures leave room for alternative openings.
    function beamSearch(limit, allowance) {
      stage('beam')
      const width = clamp(Math.round(Math.sqrt(allowance) / 6), 2, 14)
      let beam = elite.diverse(width)
      for (let depth = 0; beam.length && depth < 48 && available(limit); ++depth) {
        const i = keep + depth
        const level = []
        for (const parent of beam) {
          if (parent.relevant < i || i >= MAX_STEPS) continue
          const { deck, steps } = parent.plan
          const hand =
            parent.rows[i]?.hand || parent.rows.at(-1)?.handAfter || stateAt(deck, steps, i).slice(0, 3)
          if (parent.active > i) level.push(parent)
          const before = steps.slice(0, i)
          for (const x of new Set(hand)) {
            if (!available(limit)) break
            if (!cards[x]?.targets.length) continue
            const target = supportTarget(x, focus, depth % 3 === 2)
            const move = { actor: x, target }
            const a = vary(deck, [...before, move, ...steps.slice(i + 1)], limit)
            if (a && a.active > i) level.push(a)
            const hold = depth % 2 ? 9 : cap
            const branch = [...before, { ...move, minCost: hold }]
            const b = vary(deck, depth % 3 ? branch : branch.concat(steps.slice(i + 1)), limit)
            if (b && b.active > i) level.push(b)
          }
        }
        if (!level.length) break
        level.sort(compare)
        const fresh = different(level, width, (c) =>
          c.rows
            .slice(keep, i + 1)
            .map((r) => r.actor)
            .join(''),
        )
        beam = [...new Set([...fresh, ...level])].slice(0, width)
        ++stats.beamDepth
        if (depth % 3 === 1) train()
      }
      train()
    }
    function chooseParent(pool) {
      return pool[Math.floor(random() ** 2 * pool.length)]
    }
    function moved(row, wait) {
      return { actor: row.actor, target: row.target ?? null, ...wait }
    }
    // Shift a whole burst into a configured window, keeping buffs close to
    // its main hit instead of spending half the fight waiting on the opener.
    function intoWindow(parent, limit) {
      const t = pick(windows),
        rows = parent.rows
      const near = rows
        .slice(keep, parent.relevant)
        .filter((r) => r.t < t && cards[r.actor]?.hit && t - r.t < Math.max(18, cap / rateEstimate))
      if (!near.length) return null
      const row = near.at(-1),
        draft = parent.plan.steps.slice()
      draft[row.i] = moved(row, { time: seconds(t) })
      const delta = t - row.t
      for (let i = row.i - 1; i >= keep && i >= row.i - 3; --i) {
        const s = rows[i],
          c = cards[s.actor]
        if (!c.support || c.discount || row.t - s.t > c.duration) break
        if (s.t + c.duration < t || random() < 0.65) draft[i] = moved(s, { time: seconds(s.t + delta) })
      }
      for (let i = row.i + 1; i < Math.min(draft.length, row.i + 4); ++i) {
        if (!cards[rows[i].actor].support) break
        draft[i] = moved(rows[i], {})
      }
      return vary(parent.plan.deck, draft, limit)
    }
    function mutate(parent, donor, limit) {
      if (windows.length && random() < 0.19) {
        const shifted = intoWindow(parent, limit)
        if (shifted || !available(limit)) return shifted
      }
      let { deck, steps } = parent.plan
      const n = parent.relevant,
        op = index(14)
      if (n <= keep || op === 0) return vary(chooser(), fixed, limit)
      const i = keep + index(n - keep)
      const row = parent.rows[i],
        c = cards[row.actor]
      const hand = (row.hand || stateAt(deck, steps, i).slice(0, 3)).filter((x) => cards[x]?.targets.length)
      const other = hand.filter((x) => x !== row.actor)
      const draft = steps.slice()
      if (op === 13) {
        const draft = steps.map((s, j) => (j < keep ? s : moved(s, {})))
        const candidate = generate(deck, draft)
        return score(deck, synchronize(deck, candidate, focus, index(4)), limit)
      } else if (op === 1) {
        // Insert a card or change the present choice; all following hands
        // are reconstructed before the new schedule reaches the simulator.
        const x = pick(other) ?? row.actor
        draft.splice(i, index(2), { actor: x, target: supportTarget(x, focus, true) })
      } else if (op === 2) {
        draft.splice(i, 1 + index(3))
      } else if (op === 3 && n - keep > 1) {
        const j = i + 1 >= n ? i - 1 : Math.min(n - 1, i + 1 + index(3))
        ;[draft[i], draft[j]] = [draft[j], draft[i]]
      } else if (op === 4 && c.targets.length > 1) {
        draft[i] = { ...draft[i], target: pick(c.targets.filter((x) => x !== row.target)) }
      } else if (op === 5) {
        const point = Math.min(i, donor.plan.steps.length)
        draft.splice(point, draft.length, ...donor.plan.steps.slice(point))
      } else if (op === 6) {
        draft.length = i
      } else if (op === 7 && starts.length > 1) {
        deck = pick(starts)
      } else if (op === 8 && i > keep) {
        const size = Math.min(i - keep, Math.max(1, deck.length - 2) + index(3))
        const segment = parent.rows
          .slice(i - size, i)
          .map((r) => moved(r, r.before >= 7 ? { minCost: 9 } : {}))
        draft.length = i
        while (draft.length < steps.length) draft.push(...segment)
      } else if (op === 9 || op === 10) {
        const count = 1 + index(4)
        for (let j = i; j < Math.min(n, i + count); ++j) draft[j] = moved(parent.rows[j], {})
        if (op === 10) draft[i].minCost = pick([7, 8.5, 9.8, cap])
      } else {
        const shift = pick([-4, -1, -0.33, 0.1, 0.25, 0.5, 1, 1.5, 3, 5])
        const t = edges.length && random() < 0.25 ? pick(edges) : row.t + shift
        draft[i] = moved(row, { time: seconds(t) })
      }
      return vary(deck, draft, limit)
    }
    function evolve(limit) {
      stage('learn')
      let attempts = 0,
        stale = 0,
        batch = 0,
        parents = []
      const maxAttempts = Math.max(150, 5 * (limit - count))
      while (available(limit) && elite.pool.length && ++attempts < maxAttempts && stale < 64) {
        if (batch <= 0) {
          train()
          parents = elite.diverse(14)
          if (baseline && !parents.includes(baseline)) parents.push(baseline)
          batch = 18
        }
        const prior = count
        mutate(chooseParent(parents), chooseParent(parents), limit)
        if (count > prior) {
          --batch
          stale = 0
        } else ++stale
      }
    }

    // Trace a few elite runs. A late boost, a buff expiring mid-burst, or hits
    // during a transition suggest specific frame-level changes. Only numeric
    // simulation events are consumed. A new run must confirm every change.
    function traceMoves(c) {
      const trace = simulate(c.plan, run(c.plan), null, true)
      progress(phase)
      if (trace.damage !== c.damage || trace.kill !== c.kill || !trace.events?.length) return []
      const groups = new Map(),
        transitions = []
      for (const e of trace.events) {
        if (e.kind === 'damage' && e.source === 'ex' && Number.isInteger(e.i) && e.i < c.relevant) {
          if (!groups.has(e.i)) groups.set(e.i, [])
          groups.get(e.i).push(e)
        } else if ((e.kind === 'phase' || e.kind === 'boss') && e.until > e.t) transitions.push(e)
      }
      const moves = new Map()
      function propose(i, shift, priority) {
        if (!Number.isInteger(i) || i < keep || i >= c.relevant || !(Math.abs(shift) > 0.001)) return
        const at = seconds(c.rows[i].t + shift)
        if (at > plan.duration) return
        const key = i + '/' + at
        if (!moves.has(key) || moves.get(key).priority < priority) moves.set(key, { i, at, priority })
      }
      for (const [i, hits] of groups) {
        const first = hits[0],
          last = hits.at(-1)
        for (const h of hits)
          if (h.blocked) {
            const stop = transitions.find((e) => e.t <= h.t && h.t < e.until)
            if (stop) propose(i, stop.until - first.t + 1 / 30, Infinity)
          }
        for (const s of trace.spans || []) {
          const boost =
            s.target === first.actor && s.value > 0 && /AttackPower|Critical|Enhance|DamageRatio/.test(s.stat)
          const reduction =
            s.target === -1 &&
            ((s.value < 0 && /DefensePower|Critical/.test(s.stat)) ||
              (s.value > 0 && /DamagedRatio/.test(s.stat)))
          if (!(boost || reduction) || s.i === i || s.end < first.t - 1 || s.start > last.t + 4) continue
          const margin = reduction ? 1 / 30 : 0
          const late = s.start + margin - first.t
          const early = last.t - s.end + 1 / 30
          if (late > 0.001) {
            const weight = sum(hits.map((h) => (h.t < s.start + margin ? h.damage : 0)))
            propose(s.i, -late, weight)
            propose(i, late, weight)
          }
          if (early > 0.001) {
            const weight = sum(hits.map((h) => (h.t >= s.end ? h.damage : 0)))
            propose(s.i, early, weight)
            propose(i, -early, weight)
          }
        }
      }
      return [...moves.values()].sort((a, b) => b.priority - a.priority)
    }
    function align(limit) {
      if (limit - count < 4) return
      stage('tune')
      const batch = elite.diverse(clamp(Math.ceil((limit - count) / 15), 1, 5))
      for (let j = 0; j < batch.length && available(limit); ++j) {
        const end = count + Math.ceil((limit - count) / (batch.length - j))
        const c = batch[j]
        for (const { i, at } of traceMoves(c)) {
          if (!available(end)) break
          const draft = c.plan.steps.slice()
          draft[i] = moved(c.rows[i], { time: at })
          vary(c.plan.deck, draft, end)
        }
      }
    }
    // Multi-start coordinate descent over casting time, thresholds, target
    // and neighbouring swaps. The optimizer accepts only re-simulated moves.
    function polish(limit) {
      stage('tune')
      const entries = elite.diverse(clamp(Math.floor(Math.sqrt(limit - count) / 5), 2, 7))
      if (baseline && baseline.active > keep && !entries.includes(baseline)) entries.push(baseline)
      const rounds = [null, 2, 0.5, 0.1, 1 / 30]
      for (let pass = 0; pass < rounds.length && available(limit); ++pass) {
        const stepSize = rounds[pass]
        const ceiling = count + Math.ceil((limit - count) / (rounds.length - pass))
        const width = Math.min(entries.length, 1 + Math.floor((ceiling - count) / 18))
        for (let j = 0; j < width && available(ceiling); ++j) {
          let cur = j === 0 ? elite.pool[0] : entries[j]
          const end = count + Math.ceil((ceiling - count) / (width - j))
          const positions = Array.from({ length: cur.relevant - keep }, (_, k) => cur.relevant - k - 1)
          positions.sort(
            (a, b) => Number(cards[cur.rows[b].actor].hit) - Number(cards[cur.rows[a].actor].hit),
          )
          for (const i of positions) {
            if (!available(end) || i >= cur.active) continue
            const row = cur.rows[i]
            const edits = []
            if (stepSize === null) {
              edits.push(moved(row, {}), moved(row, { minCost: cap }), moved(row, { minCost: 8.5 }))
              for (const y of cards[row.actor].targets) {
                if (y !== row.target) edits.push({ ...cur.plan.steps[i], target: y })
              }
              for (const t of edges)
                if (Math.abs(t - row.t) <= 8) edits.push(moved(row, { time: seconds(t) }))
            } else {
              for (const d of [-stepSize, stepSize]) edits.push(moved(row, { time: seconds(row.t + d) }))
            }
            function accept(draft) {
              if (!available(end)) return
              const z = vary(cur.plan.deck, draft, end)
              if (z && compare(z, cur) < 0) cur = z
            }
            for (const edit of edits) {
              if (!available(end) || i >= cur.active) break
              const seq = cur.plan.steps.slice()
              seq[i] = edit
              accept(seq)
            }
            if (stepSize === null && i > keep && i < cur.active) {
              const draft = cur.plan.steps.slice()
              ;[draft[i - 1], draft[i]] = [draft[i], draft[i - 1]]
              accept(draft)
            }
          }
          entries[j] = cur
        }
      }
    }

    function trim(limit) {
      stage('trim')
      for (const c of elite.pool.slice(0, 12)) {
        if (!available(limit)) break
        let n = c.active
        if (stable) while (n < c.rows.length && c.rows[n].t <= deadline) ++n
        if (c.baseline || c.plan.steps.length === n) continue
        // Later actions can affect the action scheduler. Recheck every cut
        // and keep it only when the expected outcome did not deteriorate.
        score(c.plan.deck, c.plan.steps.slice(0, n), limit, false, false, 0)
      }
    }
    function includeBaseline(list) {
      return baseline && !list.includes(baseline) ? [...list, baseline] : list
    }
    function trials(name, list, funds) {
      stage(name)
      const rows = new Map(list.map((c) => [c, []]))
      const rounds = Math.floor(Math.min(funds, budget - count) / Math.max(1, list.length))
      if (!list.length || rounds <= 0 || !available(budget)) return new Map()
      const replays = list.map((c) => run(c.plan))
      // Paired seeds for equal comparisons. The two ranges cannot intersect:
      // multiplication by an odd integer permutes the 31-bit seed space.
      const offset = name === 'pilot' ? 1 : 100001
      for (let r = 0; r < rounds && available(budget); ++r) {
        const rngSeed = (seed + Math.imul(0x9e3779b1, offset + r)) & 0x7fffffff
        const group = []
        for (const [i, c] of list.entries()) {
          if (!available(budget)) break
          const z = simulate(c.plan, replays[i], rngSeed)
          const invalid = z.valid === false || !!z.blockedCasts?.length
          const win = !invalid && z.kill != null && z.kill <= deadline + 1e-8
          group.push({ invalid, win, kill: z.kill, damage: invalid ? 0 : (z.goalDamage ?? z.damage) })
          progress(name)
        }
        // On cancellation suppress a partial round for all candidates equally.
        if (group.length === list.length) list.forEach((c, i) => rows.get(c).push(group[i]))
      }
      return new Map(list.map((c) => [c, report(rows.get(c))]))
    }
    function output(c, audit, pilot) {
      if (!c) return null
      return {
        plan: c.plan,
        kill: c.kill,
        damage: c.damage,
        hp: c.hp,
        goalDamage: c.goalDamage,
        goalHP: c.goalHP,
        baseline: c.baseline,
        active: c.active,
        continuation: c.plan.steps.length - c.active,
        interrupted: c.interrupted,
        ...(audit.get(c) || report([])),
        pilot: pilot.get(c) ?? null,
      }
    }

    baseline = score(plan.deck, plan.steps, optimization, true, false)
    if (issue) warningSet.add('未将原轴纳入比较。' + issue)
    const canAdd =
      keep < MAX_STEPS &&
      starts.some((d) => {
        const ready = startStates.get(d.join(''))
        return (
          (!keep || ready.rows.at(-1).t < plan.duration) &&
          (ready.hand || d.slice(0, 3)).some((x) => cards[x]?.targets.length)
        )
      })
    if (canAdd && available(rolloutBudget)) {
      // Deep presets extend the same exploratory path as the smaller presets.
      // A longer run retains earlier incumbents even when the beam later widens.
      const checkpoints = [240, 1200, 6000, 30000].filter((n) => n < budget).concat(budget)
      for (const [round, checkpoint] of checkpoints.entries()) {
        const start = count,
          end = allocation(checkpoint).rolloutBudget
        const allowance = end - start
        if (!available(end)) break
        seedSearch(Math.min(end, start + Math.max(7, Math.ceil(allowance * 0.12))), round)
        if (!elite.pool.length || !available(end)) continue
        beamSearch(start + Math.ceil(allowance * 0.34), allowance)
        evolve(start + Math.ceil(allowance * 0.7))
        align(start + Math.ceil(allowance * 0.79))
        polish(end)
        if (available(end)) evolve(end)
        if (count === start) break
      }
      if (available(optimization)) trim(optimization)
    } else if (!elite.pool.length && available(optimization)) {
      score(starts[0], fixed, optimization, false, false)
    }
    if (!elite.pool.length && !cancelled)
      throw Error('未找到可执行的候选。请检查锁定步骤、角色退场时间与关卡控制。')

    let ranked = elite.pool.slice()
    let pilot = new Map()
    if (pilotBudget && ranked.length && available(budget)) {
      const pool = includeBaseline(elite.diverse(clamp(Math.floor(Math.sqrt(pilotBudget) / 2), 2, 12)))
      for (const c of openingBest.values()) {
        if (pool.length + 1 <= pilotBudget / 5 && !pool.includes(c)) pool.push(c)
      }
      pilot = trials('pilot', pool, pilotBudget)
      if (pilot.size) {
        ranked = pool.slice().sort((a, b) => riskOrder(pilot.get(a), pilot.get(b)) || compare(a, b))
      }
    }
    const finalists = includeBaseline(ranked.slice(0, size))
    const audit = trials(
      'audit',
      finalists,
      Math.min(budget - count, auditBudget + Math.min(16, Math.max(0, optimization - stats.expected))),
    )
    let best = ranked[0]
    if (
      stable &&
      best &&
      baseline &&
      best !== baseline &&
      audit.get(best)?.trials &&
      riskOrder(audit.get(best), audit.get(baseline)) > 0
    ) {
      // A single, disclosed safety gate. Never cherry-pick another challenger
      // using audit data. The holdout numbers describe these specific plans.
      best = baseline
      fallback = true
      warningSet.add('独立样本复核时，原轴的限时表现更好，已保留原轴。')
    }
    if (stable && (!best || !pilot.get(best)?.trials))
      warningSet.add('预算不足以按随机样本筛选，当前按期望伤害及时间比较。')
    if (stable && best && finalists.some((c) => audit.get(c)?.wins > audit.get(best)?.wins))
      warningSet.add('预筛首选与复核结果有分歧，可增加预算，比较候选的限时通关次数。')
    if (best && !cancelled && (audit.get(best)?.trials || 0) < 24)
      warningSet.add('复核样本较少，限时通关率仅供参考。')
    if (best) {
      for (const w of best.warnings) warningSet.add(w)
      if (best.interrupted.length)
        warningSet.add('候选中有 ' + best.interrupted.length + ' 次 EX 起手后被打断，按实际命中段结算。')
      if (best.kill == null && best.plan.steps.length === MAX_STEPS)
        warningSet.add('已达到 240 步上限，后续只结算自动动作。')
    }
    const ordered = best ? [best, ...ranked.filter((c) => c !== best)].slice(0, size) : []
    progress('done', true, best)
    return copy({
      best: best?.plan ?? null,
      candidates: ordered.map((c) => output(c, audit, pilot)),
      baseline: output(baseline, audit, pilot),
      count,
      budget,
      evaluations: stats.expected,
      seed,
      goal,
      deadline,
      keep,
      cancelled,
      fallback,
      stats,
      warnings: [...warningSet],
    })
  }

  const api = { search, report, expectedOrder, riskOrder, decks }
  root.BAStrategy = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
