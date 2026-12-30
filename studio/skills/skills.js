;(function (root) {
  'use strict'

  const FPS = 30
  const LEVEL_FIELDS = ['Scale', 'IgnoreDef', 'ExtraStatRate', 'MultiplierConstant', 'SubstituteScale']
  const TIME_SCALE = new Set(['CrowdControl', 'ConcentratedTarget', 'CostOverload'])
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
  const integer = (x, lo, hi, fallback = hi) =>
    x == null || !Number.isFinite(+x) ? fallback : clamp(Math.trunc(+x), lo, hi)
  const formIndex = (x, length) => (Number.isInteger(+x) && +x >= 0 && +x < length ? +x : 0)
  const at = (v, level) => (Array.isArray(v) ? v[clamp(level - 1, 0, v.length - 1)] : v)

  function triggerAt(raw, level) {
    const t = { ...raw }
    if (t.everyByLevel) t.every = at(t.everyByLevel, level)
    if (t.chanceByLevel) t.chance = at(t.chanceByLevel, level)
    if (t.kind === 'interval') t.first ??= t.every
    return t
  }

  function resolveEffect(raw, index, level, gear) {
    const e = { ...raw, index }
    if (raw.MinLevel != null) e.enabled = level >= raw.MinLevel
    for (const key of LEVEL_FIELDS) if (raw[key] !== undefined) e[key] = at(raw[key], level)
    if (gear && e.SubstituteCondition === 'GearPublic' && e.SubstituteScale != null) {
      e.baseScale = e.Scale
      e.Scale = e.SubstituteScale
    }
    if (raw.Trigger) e.Trigger = triggerAt(raw.Trigger, level)
    if (raw.Value) e.Value = raw.Value.map((v) => at(v, level))
    if (raw.DurationByLevel) e.Duration = at(raw.DurationByLevel, level)
    else if (raw.WindowMs != null) e.Duration ??= raw.WindowMs
    if (raw.ChanceByLevel) e.Chance = at(raw.ChanceByLevel, level)
    if (raw.RateByLevel) e.rate = at(raw.RateByLevel, level) / 10000
    e.value = e.Value?.[0] ?? 0
    e.defFactor = (e.IgnoreDef ?? 10000) / 10000
    e.lag = (e.ApplyFrame ?? 0) / FPS
    e.duration = (e.Duration ?? (TIME_SCALE.has(e.Type) ? e.Scale : 0) ?? 0) / 1000
    e.period = (e.Period ?? 0) / 1000
    e.chance = (e.Chance ?? 10000) / 10000
    e.scale = (e.Scale ?? 0) / 10000
    return e
  }

  function resolveSkill(raw, level, gear, key) {
    if (!raw) return null
    const skill = {
      ...raw,
      level,
      key,
      duration: (raw.Duration ?? 0) / FPS,
      Trigger: triggerAt(raw.Trigger, level),
    }
    if (raw.Cost) skill.cost = at(raw.Cost, level)
    if (raw.FormRule) {
      const rule = (skill.rule = { ...raw.FormRule })
      if (rule.secondsByLevel) rule.seconds = at(rule.secondsByLevel, level)
      if (rule.reloadsByLevel) rule.reloads = at(rule.reloadsByLevel, level)
    }
    if (raw.Stacks) {
      const stack = (skill.stacks = { ...raw.Stacks })
      if (stack.byLevel) stack.gain = at(stack.byLevel, level)
      if (stack.capByLevel) stack.max = at(stack.capByLevel, level)
    }
    if (raw.AmmoRefundSeconds) skill.ammoRefund = at(raw.AmmoRefundSeconds, level)
    skill.Effects = raw.Effects.map((e, index) => resolveEffect(e, index, level, gear))
    if (raw.FormChange) skill.FormChange = resolveSkill(raw.FormChange, level, gear, key)
    if (raw.ExtraSkills) skill.ExtraSkills = raw.ExtraSkills.map((s) => resolveSkill(s, level, gear, s.Type))
    return skill
  }

  function resolve(member, data = root.BAData, options = {}) {
    const id = Number(member?.id ?? member),
      raw = (data?.skills ?? data)?.[id]
    if (!raw?.Ex) return null
    const levels = {
      ex: integer(member.ex, 1, 5),
      ns: integer(member.ns, 1, 10),
      ps: integer(member.ps, 1, 10),
      ss: integer(member.ss, 1, 10),
    }
    const stars = integer(member.stars, data?.stats?.[id]?.stars ?? 1, 5),
      weapon = integer(member.weapon, 0, 60, 50)
    const gear = Boolean(raw.GearPublic && Number(member.item) >= 2)
    const weaponPassive =
      stars >= 5 && weapon > 0 && (member.weaponStars != null ? +member.weaponStars >= 2 : weapon > 30)
    const get = (key, level) => resolveSkill(raw[key], level, gear, key)
    const baseEx = get('Ex', levels.ex)
    const forms = [baseEx, ...(baseEx.ExtraSkills ?? []).filter((s) => s.Type === 'Ex')]
    const baseAA = get('Normal', levels.ex)
    const baseNS = get(gear ? 'GearPublic' : 'Public', levels.ns)
    const aaForms = baseAA ? [baseAA, ...(baseAA.FormChange ? [baseAA.FormChange] : [])] : []
    const nsForms = [
      baseNS,
      ...(baseNS?.ExtraSkills ?? []).filter((s) => ['Public', 'GearPublic'].includes(s.Type)),
    ]
    const form = formIndex(options.form, Math.max(forms.length, aaForms.length, nsForms.length))
    const ex = forms[form] ?? forms[0],
      aa = aaForms[form] ?? baseAA,
      ns = nsForms[form] ?? baseNS
    const ps = stars >= 2 ? get('Passive', levels.ps) : null
    const wp = weaponPassive ? get('WeaponPassive', levels.ps) : null
    if (ps && wp) {
      for (const e of wp.Effects) ps.Effects.push({ ...e, weapon: true, index: ps.Effects.length })
    }
    const ss = stars >= 3 ? get('ExtraPassive', levels.ss) : null
    for (const skill of [...forms, ...aaForms, ...nsForms]) if (skill) skill.levels = levels
    return {
      id,
      levels,
      gear,
      weaponPassive,
      aa,
      ex,
      ns,
      ps,
      ss,
      wp,
      form,
      forms,
      aaForms,
      nsForms,
      rule: baseEx.rule,
    }
  }

  function interpolate(x, x0, x1, y0, y1) {
    if (x0 === x1) return x >= x1 ? y1 : y0
    return y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1)
  }

  // stats 既可传原始万分数总值，也可传已聚合的战斗内属性增减值。
  function statTotal(stats, key) {
    if (!stats) return 10000
    if (Number.isFinite(stats[key])) return stats[key]
    const lower = key[0].toLowerCase() + key.slice(1)
    const base = (stats[lower] ?? 10000) + (stats[key + '_Base'] ?? 0)
    return base * (1 + (stats[key + '_Coefficient'] ?? 0) / 10000)
  }

  // 返回乘在 e.scale 之外的动态修正。缺省各项均为 1，血量输入为 0..1。
  function multiplier(e, state = {}) {
    if (!e) return 1
    let result = 1
    if (
      e.Falloff &&
      !e.Falloff.includedInHits &&
      Number.isInteger(state.targetIndex) &&
      state.targetIndex > 0
    ) {
      result *= Math.max(e.Falloff.min ?? 0, 1 - state.targetIndex * e.Falloff.perTarget)
    }
    const hp = e.TargetHpRateModifier
    if (hp && Number.isFinite(state.targetHp) && !state.skipTargetHp) {
      result *= interpolate(
        state.targetHp * 10000,
        hp.MinHpRate,
        hp.MaxHpRate,
        hp.MultiplierMin,
        hp.MultiplierMax,
      )
    }
    const d = e.TargetDistanceModifier
    if (d && Number.isFinite(state.distance)) {
      result *= interpolate(state.distance, d.MinDistance, d.MaxDistance, d.MultiplierMin, d.MultiplierMax)
    }
    const s = e.StatModifier
    if (s && state.stats) {
      const n = statTotal(state.stats, s.Stat)
      result *= interpolate(n, s.MinStatValue, s.MaxStatValue, s.MultiplierMin, s.MultiplierMax) / 10000
    }
    if (e.ChangeRateByCost?.length && state.extraCost >= 1) {
      const index = integer(state.extraCost, 1, e.ChangeRateByCost.length) - 1
      result *= 1 + e.ChangeRateByCost[index] / 10000
    }
    if (
      e.MultiplySource &&
      e.Scale > 0 &&
      Number.isFinite(e.MultiplierConstant) &&
      Number.isFinite(state.selfHp)
    ) {
      const ratio = e.MultiplySource === 'InvokerLostHP' ? 1 - state.selfHp : state.selfHp
      result *= interpolate(ratio, 0, 1, e.MultiplierConstant, e.Scale) / e.Scale
    }
    return result
  }

  // Resolve the current card without consuming a cast. The action engine owns
  // time, cooldowns, redraw, and expiration. Counts exclude the upcoming cast.
  function selectForm(set, state = {}) {
    if (!set) return null
    const rule = set.rule ?? {}
    const cast = integer(state.casts, 0, 1e9, 0)
    const used = integer(state.used, 0, 1e9, 0)
    const active =
      Boolean(state.active) &&
      !(rule.sequence && used >= rule.sequence.length) &&
      !(rule.seconds != null && state.elapsed >= rule.seconds) &&
      !(rule.reloads != null && state.reloads >= rule.reloads) &&
      !(rule.ammo != null && state.spentAmmo >= rule.ammo) &&
      !(rule.cancelOnCC && state.cc) &&
      !(rule.cancelOnNS && state.ns) &&
      !(rule.requires && state[rule.requires] === false)
    const isSelf = state.target === 'self'
    let index = 0
    if (state.form != null) index = formIndex(state.form, set.forms.length)
    else if (rule.enemy) index = isSelf ? (active && rule.cancel ? rule.cancel : rule.self) : rule.enemy
    else if (rule.cycle) index = rule.cycle[cast % rule.cycle.length]
    else if (rule.sequence && active) index = rule.sequence[used] ?? 0
    else if (rule.held && active) index = rule.held
    else if (rule.mounted && state.mounted) index = rule.mounted
    else if (rule.summon && state.summon) index = rule.summon
    const changed = active || Boolean(rule.cycle && index)
    const ex = set.forms[index]
    const aa = changed && rule.noAttack ? null : (set.aaForms[(changed && rule.aa) || 0] ?? null)
    const ns = set.nsForms[(changed && rule.ns) || 0] ?? null
    const cost = active && index === rule.enemy && rule.costs ? at(rule.costs, used + 1) : ex?.cost
    return { form: index, ex, aa, ns, cost, active: changed }
  }

  function compare(actual, op, expected) {
    if (op === 'Exists') return Boolean(actual) === expected
    if (actual == null) return false
    switch (op) {
      case 'Equal':
        return actual === expected
      case 'NotEqual':
        return actual !== expected
      case 'OneOf':
        return expected.includes(actual)
      case 'Between':
        return actual >= expected[0] && actual <= expected[1]
      case 'NotBetween':
        return actual < expected[0] || actual > expected[1]
      default:
        return false
    }
  }

  const PROP_KEYS = {
    Id: 'id',
    Size: 'size',
    School: 'school',
    ArmorType: 'armor',
    BulletType: 'bullet',
    TacticRole: 'role',
  }
  const LEVEL_KEYS = {
    Ex: 'ex',
    Public: 'ns',
    GearPublic: 'ns',
    Passive: 'ps',
    WeaponPassive: 'ps',
    ExtraPassive: 'ss',
  }
  function targetProp(target, key) {
    if (!target) return undefined
    if (target[key] != null) return target[key]
    if (key === 'SquadType')
      return target.slot === 'striker' ? 'Main' : target.slot === 'special' ? 'Support' : undefined
    if (key === 'BulletType' && typeof target.attack === 'string') return target.bullet ?? target.attack
    return target[PROP_KEYS[key]]
  }

  function count(state, key) {
    const n = state[key] ?? state.status?.[key] ?? state.stacks?.[key]
    if (n != null) return Number(n)
    if (key === 'Buff_FormConversion') return Number(Boolean(state.form))
    if (key.startsWith('member'))
      return Number(Boolean(state.team?.some((m) => +(m?.id ?? m) === +key.slice(6))))
    return [
      'enemies',
      'alliesHit',
      'exCasts',
      'nsCasts',
      'formCasts',
      'Holiday',
      'growth',
      'CH0280_Ex_02',
    ].includes(key)
      ? 1
      : 0
  }

  function ruleIndex(rule, state) {
    if (!rule) return 0
    const key = rule[0],
      n = count(state, key)
    if (key === 'CH0304_ExtraPassive' && n >= 2 && count(state, 'CH0304_GearPublic')) return 2
    for (let j = rule.length - 1; j > 0; j--) if (n >= rule[j]) return j - 1
    return -1
  }

  function matches(e, state = {}) {
    if (!e || e.enabled === false) return false
    const c = e.Condition,
      target = state.target
    if (
      e.Restrictions &&
      !e.Restrictions.every((r) => compare(targetProp(target, r.Property), r.Operand, r.Value))
    )
      return false
    if (c) {
      const p = c.Parameter
      switch (c.Type) {
        case 'SkillLevel':
          if (!compare(state.levels?.[LEVEL_KEYS[p]], 'Between', c.Value)) return false
          break
        case 'TargetProp':
          if (!compare(targetProp(target, p), c.Operand, c.Value)) return false
          break
        case 'Special':
          if (!compare(count(state, p), c.Operand, c.Value)) return false
          break
        case 'BuffCount':
          if (!compare(count(state, p), 'Between', c.Value)) return false
          break
        default:
          return false
      }
    }
    if (e.Trigger?.kind === 'ns') {
      const casts = count(state, 'nsCasts')
      if (casts < 1 || casts % (e.Trigger.every ?? 1) || casts > (e.Trigger.limit ?? Infinity)) return false
    }
    const gate = e.Gate
    if (!gate) return true
    if (gate.present && !count(state, gate.present)) return false
    if (gate.absent && count(state, gate.absent)) return false
    if (gate.form != null && gate.form !== (state.form ?? 0)) return false
    if (gate.targetIndices && !gate.targetIndices.includes(state.targetIndex ?? 0)) return false
    if ((gate.secondary && !state.secondary) || (gate.overlap && !state.overlap)) return false
    if (gate.ally != null && gate.ally !== Boolean(state.ally)) return false
    if (gate.nonBoss && state.boss) return false
    if (gate.role != null && gate.role !== targetProp(target, 'TacticRole')) return false
    if (gate.buddySameRole != null && gate.buddySameRole !== Boolean(count(state, 'buddySameRole')))
      return false
    if (gate.minHelmetSummons != null && count(state, 'helmetSummons') < gate.minHelmetSummons) return false
    if (gate.bomb != null && gate.bomb !== (state.bomb ?? 0)) return false
    if (gate.sameTargetHits != null && (state.sameTargetHits ?? 0) < gate.sameTargetHits) return false
    if (
      gate.targetHpBelow != null &&
      (!Number.isFinite(state.targetHp) || state.targetHp >= gate.targetHpBelow)
    )
      return false
    if (gate.enemiesMin != null && count(state, 'enemies') < gate.enemiesMin) return false
    if (gate.enemiesMax != null && count(state, 'enemies') > gate.enemiesMax) return false
    return true
  }

  // Preserve the original effect index, including after filtering alternatives.
  function effects(skill, state = {}) {
    if (!skill) return []
    if (skill.levels && state.levels == null) state = { ...state, levels: skill.levels }
    if (state.targetIndex != null) {
      const max =
        skill.Bounce?.targets ??
        (skill.Bounce?.additional != null ? skill.Bounce.additional + 1 : null) ??
        at(skill.TargetsByCast, integer(state.nsCasts, 1, 1e9, 1))
      if (max != null && state.targetIndex >= max) return []
      if (skill.Bounce && state.secondary == null) state = { ...state, secondary: state.targetIndex > 0 }
    }
    if (skill.TeamIds && state.team && state[skill.ValueRule[0]] == null) {
      const n = state.team.reduce((sum, m) => sum + Number(skill.TeamIds.includes(+(m?.id ?? m))), 0)
      state = { ...state, [skill.ValueRule[0]]: n }
    }
    const group = state.group ?? ruleIndex(skill.GroupRule, state)
    const choice = state.choice ?? ruleIndex(skill.ValueRule, state)
    const output = []
    for (const e of skill.Effects) {
      if ((e.Group != null && e.Group !== group) || !matches(e, state)) continue
      let chosen = e
      if (e.Value?.length > 1) {
        if (choice < 0 || choice >= e.Value.length) continue
        chosen = { ...e, value: e.Value[choice], choice }
      }
      const boost = e.ChanceBoost
      if (boost) {
        const chance = e.chance + (clamp(count(state, boost.key), 0, boost.max) * boost.perStack) / 10000
        chosen = { ...chosen, chance: clamp(chance, 0, 1) }
      }
      if (skill.Extended && count(state, skill.Extended.status)) {
        chosen = { ...chosen, duration: skill.Extended.seconds, Duration: skill.Extended.seconds * 1000 }
      }
      output.push(chosen)
    }
    return output
  }

  function required(key, s) {
    if (key === 'distance' && Number.isFinite(s.distance)) return s.distance >= 0
    if (s[key] != null || s.status?.[key] != null || s.stacks?.[key] != null) return count(s, key) > 0
    switch (key) {
      case 'hpSelf':
      case 'hpMissing':
        return Number.isFinite(s.selfHp)
      case 'hpBelow30':
        return Number.isFinite(s.targetHp) && s.targetHp < 0.3
      case 'medium':
        return targetProp(s.target, 'Size') === 'Medium'
      case 'large':
        return targetProp(s.target, 'Size') === 'Large'
      case 'largeOrXL':
        return ['Large', 'XLarge'].includes(targetProp(s.target, 'Size'))
      case 'Unarmed':
      case 'HeavyArmor':
        return targetProp(s.target, 'ArmorType') === key
      case 'selfUncovered':
        return s.selfCover === false
      case 'targetUncovered':
        return s.target?.cover === false
      case 'debuff':
      case 'debuffCount':
        return s.debuffs > 0
      case 'shielded':
        return s.target?.shield > 0
      default:
        return false
    }
  }

  // Stateless predicate. Caller owns attack counters, charge and RNG. A single
  // attack may have several rounds, so count attack actions separately from hits.
  function triggerChance(t, s = {}) {
    if (!t || (t.kind === 'special' && !(s.ready ?? required(t.key, s)))) return 0
    if (s.event != null && s.event !== (t.event ?? t.kind)) return 0
    if (t.limit != null && (s.uses ?? 0) >= t.limit) return 0
    if (t.cooldown && s.elapsed != null && s.elapsed + 1e-9 < t.cooldown) return 0
    if (t.form != null && t.form !== (s.form ?? 0)) return 0
    if ((t.scope === 'self' && s.self === false) || (t.scope === 'ally' && s.self === true)) return 0
    if (t.requires && !required(t.requires, s)) return 0
    if (t.stack && count(s, t.stack) < (t.min ?? 1)) return 0
    if (t.after != null && (s.elapsed ?? 0) < t.after) return 0
    if (t.armor != null && targetProp(s.target, 'ArmorType') !== t.armor) return 0
    if (t.on && !t.on.includes(s.source)) return 0
    if ((t.role && s.role !== t.role) || (t.slot && s.slot !== t.slot)) return 0
    if (t.charge && !(s.charge >= t.threshold)) return 0
    if (t.hpBelow != null && (!Number.isFinite(s.hp) || s.hp >= t.hpBelow)) return 0
    switch (t.kind) {
      case 'start':
        if ((s.uses ?? 0) > 0) return 0
        break
      case 'interval':
        if ((s.time ?? 0) + 1e-9 < (t.first ?? t.every) + (s.uses ?? 0) * t.every) return 0
        break
      case 'hp':
        if (!Number.isFinite(s.hp)) return 0
        if (!(t.op === '>=' ? s.hp >= t.threshold : t.op === '<=' ? s.hp <= t.threshold : s.hp < t.threshold))
          return 0
        break
      case 'ammo':
        if (!Number.isFinite(s.ammo) || s.ammo > t.threshold) return 0
        break
      case 'stack':
        if (count(s, t.key) < t.every) return 0
        break
      case 'chance':
        if (t.event && s.event !== t.event) return 0
        break
      default:
        if (t.every > 1 && (!(s.count > 0) || s.count % t.every !== 0)) return 0
    }
    return t.chance ?? 1
  }

  // Channel is local to a recipient. Names of EX and NS stay distinct even
  // when both records have the same numeric channel and Stat.
  function channel(e, source) {
    const raw = e.OverrideSlot ?? source
    const origin = LEVEL_KEYS[raw] ?? (raw === 'Normal' ? 'aa' : raw)
    return [origin, e.Channel ?? 'default', e.Stat ?? e.Key ?? e.Status ?? e.Type].join('.')
  }

  function activeBuffs(records, atTime, target) {
    const byKey = new Map()
    const rows = records.filter(
      (r) => r.target === target && r.start <= atTime && r.fx?.Type === 'Buff' && r.fx.enabled !== false,
    )
    rows.sort((a, b) => a.start - b.start)
    for (const r of rows) {
      const f = r.fx,
        key = channel(f, r.source)
      const old = byKey.get(key)
      const stacks = old && old.end > r.start ? Math.min(f.StackSame ?? 1, old.stacks + 1) : 1
      const end = r.end ?? (f.duration > 0 ? r.start + f.duration : Infinity)
      byKey.set(key, { ...r, key, stacks, end, value: (r.value ?? f.value) * stacks })
    }
    return [...byKey.values()].filter((b) => b.end > atTime)
  }

  const api = { FPS, resolve, multiplier, selectForm, matches, effects, triggerChance, channel, activeBuffs }
  root.BASkills = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
