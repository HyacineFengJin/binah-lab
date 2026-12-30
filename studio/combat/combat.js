;(function (root) {
  'use strict'
  const EPS = 1e-7
  const labels = { aa: '普攻', ns: '普通技能', ex: 'EX', ps: '被动', ss: '子技能', dot: '持续伤害' }
  const statsCN = {
    AttackPower: '攻击',
    DefensePower: '防御',
    MaxHP: '生命上限',
    HealPower: '治疗力',
    CriticalPoint: '暴击值',
    CriticalDamageRate: '暴击伤害',
    CriticalChanceResistPoint: '暴击抵抗',
    CriticalDamageResistRate: '暴伤抵抗',
    AccuracyPoint: '命中',
    DodgePoint: '闪避',
    AttackSpeed: '攻速',
    MoveSpeed: '移速',
    Range: '射程',
    StabilityPoint: '稳定值',
    DamageRatio2: '造成伤害',
    DamagedRatio2: '受伤修正',
    ReduceWeakDamagedRate: '弱点伤害修正',
    EnhancePierceRate: '贯通特效',
    EnhanceExplosionRate: '爆发特效',
    EnhanceMysticRate: '神秘特效',
    EnhanceSonicRate: '振动特效',
    EnhanceExDamageRate: 'EX 伤害',
    EnhanceBasicsDamageRate: '普攻伤害',
    DefensePenetration: '防御穿透',
    HealEffectivenessRate: '受治疗量',
    ExtendBuffDuration: '增益时长',
    ExtendDebuffDuration: '减益时长',
    OppressionPower: '控制强化',
    OppressionResist: '控制抵抗',
    RegenCost: '回费',
    AmmoCount: '弹匣',
    IgnoreDelayCount: '射击间隔调整',
  }
  const clip = (v, min, max) => (v < min ? min : v > max ? max : v)
  const slots = (fn) => Array.from({ length: 6 }, (_, i) => fn(i))
  // 原表缺失社团元数据时，只在相应编队被动的成员条件中使用。
  const ninja = new Set([10014, 10040, 10046, 10132, 16009, 20053])
  const arius = new Set([10041, 10042, 10048, 10101, 10102, 10116, 20017, 20049, 26013])
  const azusa = new Set([10019, 10021, 20063])
  function randomStream(seed) {
    let x = seed | 0
    return function () {
      x = (x + 0x6d2b79f5) | 0
      let y = Math.imul(x ^ (x >>> 15), x | 1)
      y ^= y + Math.imul(y ^ (y >>> 7), y | 61)
      return ((y ^ (y >>> 14)) >>> 0) / 4294967296
    }
  }
  function check(v, op, w) {
    if (op === 'NotEqual') return v !== w
    if (op === 'Between' || op === 'NotBetween') return (v >= w[0] && v <= w[1]) === (op === 'Between')
    if (op === 'OneOf') return w.includes(v)
    if (op === 'Less') return v < w
    if (op === 'Greater') return v > w
    if (op === 'GreaterEqual') return v >= w
    if (op === 'LessEqual') return v <= w
    if (op === 'Exists') return !!v === !!w
    return v === w
  }

  // 同一时刻先处理到期，再起手、辅助、命中，最后处理附带的敌方减益。
  function rank(e) {
    if (e.kind === 'clock' || e.kind === 'charge') return 0
    if (e.kind === 'expire') return -1
    if (e.kind === 'start' || e.kind === 'reload') return 1
    switch (e.fx?.Type) {
      case 'Buff':
        return e.fx.Target?.includes('Enemy') ? 4 : 2
      case 'DamageDebuff':
        return 4
      case 'Shield':
      case 'TacticalShield':
      case 'Special':
        return 2
      case 'Accumulation':
        return 5
      default:
        return 3
    }
  }
  function calendar(a, b) {
    const d = a.t - b.t
    return Math.abs(d) <= EPS ? rank(a) - rank(b) : d
  }
  // 战斗中新产生的事件按降序排列，pop() 直接取最早事件。
  function enqueue(q, e) {
    let lo = 0,
      hi = q.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (calendar(q[mid], e) > 0) lo = mid + 1
      else hi = mid
    }
    q.splice(lo, 0, e)
  }
  function prepare(plan, data) {
    const warnings = new Set()
    const team = slots((i) => plan.team?.[i] || null)
    const catalog = slots((i) => data.students?.find((x) => x.id === team[i]?.id))
    const names = slots((i) => team[i]?.name || catalog[i]?.cn || '第 ' + (i + 1) + ' 位')
    const stats = team.map((m) => (m ? root.BAStats.calc(m, data) : null))
    const skills = team.map((m, i) => {
      if (!m) return null
      const p = stats[i]
      const normalized = { ...m }
      for (const k of ['stars', 'weapon', 'weaponStars', 'item']) if (p?.[k] != null) normalized[k] = p[k]
      return root.BASkills.resolve(normalized, data)
    })
    const support = root.BADamage.support(stats.slice(4).filter(Boolean))
    const props = slots((i) => {
      const s = stats[i],
        id = team[i]?.id,
        c = catalog[i]
      if (team[i] && (!s || !skills[i]?.ex)) warnings.add(names[i] + ' 的面板或技能数据不全，只结算已知部分。')
      for (const note of skills[i]?.warnings || []) warnings.add(String(note))
      for (const note of s?.warnings || []) warnings.add(String(note))
      return {
        Id: id,
        BulletType: s?.bullet || c?.attack,
        ArmorType: s?.armor || c?.armor,
        TacticRole: c?.role,
        SquadType: i < 4 ? 'Main' : 'Support',
        Size: 'Medium',
        School: c?.school,
      }
    })
    const groups = {
      redWinterOthers: props.filter((p) => p.School === 'RedWinter').length - 1,
      ninjutsuOthers: props.filter((p) => ninja.has(p.Id)).length - 1,
      ariusSquad: props.filter((p) => arius.has(p.Id) || azusa.has(p.Id)).length,
      arius: props.filter((p) => arius.has(p.Id)).length,
      heavyStrikerOthers: props.filter((p) => p.SquadType === 'Main' && p.ArmorType === 'HeavyArmor').length,
    }
    return { team, names, stats, skills, support, props, warnings, groups }
  }
  function run(plan, replay, data, opt, compiled) {
    const mode = (opt.mode ?? plan.mode) === 'sample' ? 'sample' : 'expected'
    const seed = (opt.seed ?? plan.seed ?? 0) >>> 0
    if (!(plan.boss?.hp > 0)) {
      const id = plan.boss?.id
      const match = (data.raids || []).filter((r) =>
        id
          ? r.boss?.id === id
          : r.stage === plan.stage &&
            r.terrain === plan.terrain &&
            String(r.difficulty).toUpperCase() === String(plan.difficulty).toUpperCase(),
      )
      if (match.length === 1 && match[0].boss?.hp > 0) plan = { ...plan, boss: match[0].boss }
      else
        return {
          kill: null,
          damage: 0,
          hp: 0,
          maxHP: 0,
          goalHP: 0,
          goalDamage: 0,
          events: [],
          spans: [],
          totals: slots(() => 0),
          counts: slots(() => ({ aa: 0, ns: 0, ex: 0, ss: 0 })),
          shieldDamage: slots(() => 0),
          support: { ...compiled.support },
          mode,
          seed,
          wipe: null,
          phase: 0,
          groggy: 0,
          blockedCasts: [],
          interruptedCasts: [],
          valid: false,
          students: slots(() => null),
          deadAt: slots(() => null),
          stuns: slots(() => []),
          missingBoss: true,
          warnings: ['没有可用的首领数据，请先选关卡或填写首领属性。'],
        }
    }
    const { team, names, stats, skills, support, props, groups } = compiled
    const damageApi = root.BADamage,
      detail = opt.detail !== false
    const rng = randomStream(seed),
      sample = mode === 'sample'
    const end = Math.max(0, Number(plan.duration) || 180)
    const goal = clip(plan.goal ?? end, 0, end)
    const warnings = new Set(compiled.warnings),
      events = [],
      spans = [],
      blockedCasts = []
    const totals = [0, 0, 0, 0, 0, 0],
      shieldDamage = [0, 0, 0, 0, 0, 0]
    const queue = [],
      interruptedCasts = [],
      byKind = slots(() => ({ aa: 0, ns: 0, ex: 0, ss: 0 }))
    const active = Array.from({ length: 7 }, () => new Map())
    const values = active.map(() => Object.create(null))
    const targets = props.concat([
      {
        Id: plan.boss?.id,
        ArmorType: plan.boss?.armor,
        BulletType: plan.boss?.bullet,
        Size: plan.boss?.size || 'XLarge',
        IsBoss: true,
      },
    ])
    const supportFor = (i) => (i >= 0 && i < 4 ? support : undefined)
    const actorName = (i) => (i < 0 ? plan.boss?.name || '首领' : names[i])
    const states = slots((i) => {
      if (!stats[i]) return null
      const hp = Math.max(1, damageApi.maxHP(stats[i], { a: values[i], support: supportFor(i) }))
      return { hp, maxHP: hp, deadAt: null, shield: 0 }
    })
    const stuns = slots(() => []),
      stunUntil = slots(() => 0)
    const boss = root.BABoss.create(plan, data, {
      detail,
      emit: (e) => {
        if (detail) events.push({ ...e })
      },
      onAttack: incoming,
      enemyActions: opt.enemyActions,
      stats,
      skills,
      support,
      states,
      values,
      mode,
      rng: randomStream(seed ^ 0x6576656e),
    })
    let foe = boss.state
    const startHP = foe.maxHp,
      alive = (i) => !!states[i] && states[i].deadAt == null
    let kill = null,
      wipe = null,
      goalHP = null,
      damage = 0,
      stopped = false
    let accumulator = null,
      suitcase = null,
      t = 0,
      weakPoints = 0
    function push(e) {
      if (e.t <= end + EPS && Number.isFinite(e.t)) enqueue(queue, e)
    }
    function tell(i, reason) {
      warnings.add(names[i] + '：' + reason)
    }
    function invalid(e, reason) {
      if (e.i != null && !blockedCasts.includes(e.i)) blockedCasts.push(e.i)
      tell(e.actor, reason)
      if (detail)
        events.push({
          t: e.t,
          actor: e.actor,
          target: e.target ?? null,
          kind: 'blocked',
          label: reason,
          i: e.i,
        })
    }
    function label(e) {
      return names[e.actor] + ' · ' + (labels[e.kind] || e.kind) + (e.form ? ' ' + e.form : '')
    }
    function supportMax(i) {
      const s = states[i]
      const cap = Math.max(1, damageApi.maxHP(stats[i], { a: values[i], support: supportFor(i) }))
      if (alive(i)) s.hp = clip(s.hp + cap - s.maxHP, 1, cap)
      s.maxHP = cap
    }
    function restricted(f, target) {
      const p = targets[target < 0 ? 6 : target]
      if (f.Restrictions) {
        for (const r of f.Restrictions) if (!check(p[r.Property], r.Operand, r.Value)) return true
      }
      if (f.Condition?.Type === 'TargetProp') {
        const c = f.Condition
        return !check(p[c.Parameter], c.Operand, c.Value)
      }
      return false
    }
    // SingleTarget 含未指定目标时，为治疗与盾选择损血比例最高者，
    // 进攻辅助给当前攻击力最高者。Self 和 AllyMain 在原数据中分别列出。
    function recipients(e) {
      const f = e.fx,
        i = e.actor,
        list = f.Target || ['Self']
      if (list.includes('Enemy')) return restricted(f, -1) ? [] : [-1]
      const friends = []
      for (let j = 0; j < 6; j++) {
        if (!alive(j) || !list.includes(i === j ? 'Self' : j < 4 ? 'AllyMain' : 'AllySupport')) continue
        if (!restricted(f, j)) friends.push(j)
      }
      if (team[i]?.id === 20060 && e.target != null && e.kind !== 'ss')
        return friends.includes(e.target) ? [e.target] : []
      const id = team[i]?.id
      if (id === 10064 && e.kind === 'ss' && f.index === 1) return friends.filter((j) => memory[j].charm)
      if (id === 10148 && e.kind === 'ns' && f.index === 1)
        return friends.filter((j) => j === memory[i].partner)
      const rule = skills[i]?.[e.kind]?.TargetRule
      if (rule?.stat === 'DEF') {
        const others = id === 10054 ? friends.filter((j) => j !== i) : friends
        const defense = (j) => {
          const p = stats[j],
            a = values[j]
          return Math.round(
            ((p.baseDef ?? p.def) + (supportFor(j)?.def || 0) + (a.DefensePower_Base || 0)) *
              Math.max(0.2, 1 + (p.gearDef || 0) + (a.DefensePower_Coefficient || 0) / 10000),
          )
        }
        others.sort((a, b) => defense(b) - defense(a))
        return id === 10054 ? [i, ...others.slice(0, 1)] : others.slice(0, 1)
      }
      if (rule?.stat === 'CritDMG') {
        const crit = (j) =>
          ((stats[j].critDmg ?? 20000) + (values[j].CriticalDamageRate_Base || 0)) *
          (1 + (values[j].CriticalDamageRate_Coefficient || 0) / 10000)
        const prefer = (j) => +(props[j].TacticRole === rule.prefer)
        friends.sort((a, b) => prefer(b) - prefer(a) || crit(b) - crit(a))
        return friends.slice(0, rule.count || 1)
      }
      if (rule?.stat === 'HP' && rule.priority === 'lowest' && rule.count > 1)
        return friends
          .sort((a, b) => states[a].hp / states[a].maxHP - states[b].hp / states[b].maxHP)
          .slice(0, rule.count)
      const singleSeia = id === 10123 && e.kind === 'ex'
      if ((!singleSeia && f.TargetCount === 'MultiTarget') || (list.length === 1 && list[0] === 'Self'))
        return friends
      if (e.target != null && e.target >= 0) {
        if (friends.includes(e.target)) return [e.target]
        if (e.kind === 'ex' && states[e.target]?.deadAt > e.start + EPS) {
          // 出牌时目标仍在场，落地前才退场。结算失败不应把已发生的操作改成非法出牌。
          tell(i, '指定目标在出牌后、效果落地前退场，该段不再生效。')
          return []
        }
        if (e.kind === 'ex') invalid(e, '指定目标已退场或不符合技能目标条件。')
        return []
      }
      if (friends.length < 2) return friends
      const heal =
        rule?.stat === 'HP'
          ? rule.priority === 'lowest'
          : ['Heal', 'Shield', 'Regen', 'Dispel', 'TacticalShield'].includes(f.Type)
      if (e.kind === 'ex')
        tell(i, heal ? '未指定目标，按最低生命比例选择。' : '未指定目标，按最高当前攻击力选择。')
      let choice = friends[0],
        score = -Infinity
      for (const j of friends) {
        const n = heal
          ? -states[j].hp / states[j].maxHP
          : damageApi.attack(stats[j], { a: values[j], support: supportFor(j) })
        if (n > score) {
          score = n
          choice = j
        }
      }
      return [choice]
    }
    function duration(e, j) {
      const f = e.fx
      if (e.forDuration != null) return e.forDuration
      if (e.kind === 'ex' && e.i != null && Number.isFinite(plan.steps?.[e.i]?.duration)) {
        return Math.max(0, plan.steps[e.i].duration)
      }
      let len = f.duration ?? (f.Duration || 0) / 1000
      if (!(len > 0)) return Infinity
      if (f.BuffType === 'Aura' || f.Type === 'CrowdControl') return len
      const a = values[e.actor],
        key = j < 0 ? 'ExtendDebuffDuration' : 'ExtendBuffDuration'
      return len * (1 + (a[key + '_Base'] || 0) / 10000) * (1 + (a[key + '_Coefficient'] || 0) / 10000)
    }
    function drop(rec, time, why) {
      const { j, key, stat, value } = rec,
        k = j < 0 ? 6 : j
      if (active[k].get(key) !== rec) return
      active[k].delete(key)
      if (rec.weak) weakPoints--
      if (stat) {
        values[k][stat] -= value
        if (k < 6 && stat.startsWith('MaxHP_')) supportMax(k)
      }
      if (rec.shield) states[j].shield = Math.max(0, states[j].shield - rec.shield)
      if (k < 6 && rec.key.startsWith('shield.') && !states[j].shield && team[j].id === 10132) {
        const regen = active[j].get('regen.NinjaWalking')
        if (regen) drop(regen, time, '护盾结束')
      }
      if (
        rec.key === 'regen.AidAttitude' &&
        why === '到期' &&
        basicFlags[j]?.kind === 'expire' &&
        !list.some(
          (x) => x.kind === 'start' && x.source === 'ns' && x.actor === j && Math.abs(x.t - time) < EPS,
        )
      )
        conditionalNS(j, time, 1)
      if (rec.tactical && j >= 0 && alive(j)) {
        const regen = active[j].get('ex.30.RegenCost_Base')
        if (regen) drop(regen, time, '战术护盾结束')
        if (time + EPS >= rec.start + 5 && (why === '到期' || why === '击破')) proc(j, time, { only: 2 })
      }
      if (detail) {
        rec.span.end = time
        if (why === '到期')
          events.push({
            t: time,
            kind: 'expire',
            actor: rec.actor,
            target: j,
            label: rec.label + ' 到期',
            stat,
          })
        else rec.span.reason = why
      }
    }
    function register(e, j, key, params) {
      const k = j < 0 ? 6 : j,
        map = active[k],
        old = map.get(key)
      if (old) drop(old, e.t, '覆盖')
      const until = e.t + duration(e, j)
      if (until <= e.t + EPS) return { end: e.t }
      const rec = { key, j, actor: e.actor, source: e.kind, start: e.t, end: until, ...params }
      map.set(key, rec)
      if (rec.stat) {
        const v = values[k]
        v[rec.stat] = (v[rec.stat] || 0) + rec.value
        if (k < 6 && rec.stat.startsWith('MaxHP_')) supportMax(k)
      }
      if (rec.shield) {
        const gained = !states[j].shield
        states[j].shield += rec.shield
        if (gained && flags[j].key === 'shielded') proc(j, e.t, { forDuration: Math.max(0, end - e.t) })
      }
      if (until <= end + EPS) push({ t: until, kind: 'expire', rec })
      if (detail) {
        const span = (rec.span = {
          actor: e.actor,
          target: j,
          i: e.i,
          source: e.kind,
          start: e.t,
          end: Math.min(end, until),
          nominalEnd: Number.isFinite(until) ? until : null,
          label: rec.label,
          stat: rec.stat,
          value: rec.value,
          shield: rec.shield,
          timing: e.timing,
        })
        if (old) span.replaces = old.label
        spans.push(span)
        events.push({ ...span, t: e.t, kind: rec.shield ? 'shield' : j < 0 ? 'debuff' : 'buff' })
      }
      return rec
    }
    function buff(e, j) {
      const f = e.fx,
        stat = f.Stat,
        i = e.actor
      if (!stat || !alive(i)) return
      if (j < 0 && (foe.invulnerable || (foe.immuneVulnerability && stat === 'DamagedRatio2_Coefficient')))
        return
      // 相同来源、通道和属性覆盖。Self / Ally / Aura 的通道由原始表给出。
      const key = root.BASkills.channel(f, e.kind)
      const old = active[j < 0 ? 6 : j].get(key)
      let value = f.value ?? f.Value?.[0] ?? 0
      const rule = skills[i]?.[e.kind]?.ValueRule
      if (e.value == null && rule && f.Value?.length > 1 && Object.hasOwn(groups, rule[0])) {
        let n = groups[rule[0]]
        if (rule[0] === 'heavyStrikerOthers' && props[i].ArmorType === 'HeavyArmor' && i < 4) n--
        if (n < rule[1]) return
        let ix = 0
        while (ix < rule.length - 2 && n >= rule[ix + 2]) ix++
        value = f.Value[ix] ?? value
      }
      if (team[i].id === 10043 && e.kind === 'ns' && f.Value?.length > 1) {
        value = f.Value[clip((e.serial || 1) - 1, 0, f.Value.length - 1)]
      }
      if (rule?.[0] === 'CH0291_ExtraPassive') {
        const n = active[i].get('ss.90143.CriticalDamageRate_Coefficient')?.count || 0
        value = f.Value?.[n] ?? value
      }
      if (rule?.[0] === 'Holiday') value = f.Value?.[Math.max(0, (memory[j].gifts || 1) - 1)] ?? value
      if (rule?.[0] === 'gift') {
        tell(i, '普通技能三种礼物暂按等概率估算。')
        value = sample
          ? f.Value[Math.floor(rng() * f.Value.length)]
          : Math.round(f.Value.reduce((x, y) => x + y, 0) / f.Value.length)
      }
      if (e.value != null) value = e.value
      if (!Number.isFinite(value)) return tell(i, '存在无法识别的增益数值。')
      const count = f.StackSame ? Math.min(f.StackSame, (old?.count || 0) + 1) : 1
      value *= count
      register(e, j, key, {
        stat,
        value,
        count,
        aura: f.BuffType === 'Aura',
        label: detail ? label(e) + ' · ' + (statsCN[stat.split('_')[0]] || stat) + ' → ' + actorName(j) : '',
      })
    }
    function restore(e, j, shield) {
      if (!alive(j)) return
      if (!shield && foe.noAllyHealing && e.actor !== j) {
        if (detail)
          events.push({
            t: e.t,
            kind: 'heal',
            source: e.kind,
            actor: e.actor,
            target: j,
            label: label(e) + ' · 禁止他人治疗 → ' + names[j],
            i: e.i,
            heal: 0,
            blocked: true,
            hp: states[j].hp,
          })
        return
      }
      const i = e.actor,
        f = e.fx
      const args = {
        a: values[i],
        d: values[j],
        support: supportFor(i),
        targetSupport: supportFor(j),
        scale: f.scale ?? f.Scale / 10000,
        weight: e.weight ?? 1,
        hpScale: damageApi.hpScale(f.TargetHpRateModifier, states[j].hp, states[j].maxHP),
      }
      if (shield) {
        const hp = damageApi.shield(stats[i], stats[j], args)
        if (hp > 0) {
          const tactical = f.Type === 'TacticalShield'
          register(e, j, 'shield.' + e.kind, {
            shield: hp,
            tactical,
            label: detail ? label(e) + ' · 护盾 → ' + names[j] : '',
          })
          if (tactical && team[j].id === 10140) proc(j, e.t, { only: 1, value: sub[j]?.Effects[1]?.Value?.[1] })
        }
        return
      }
      const s = states[j],
        base = damageApi.heal(stats[i], stats[j], args)
      let raw = base
      if (f.ExtraStatSource === 'TargetLostHP') raw += ((s.maxHP - s.hp) * (f.ExtraStatRate || 0)) / 10000
      const amount = Math.max(0, Math.floor(raw * (foe.healMultiplier ?? 1)))
      const heal = Math.min(s.maxHP - s.hp, amount)
      s.hp += heal
      if (detail)
        events.push({
          t: e.t,
          kind: 'heal',
          source: e.kind,
          actor: i,
          target: j,
          label: label(e) + ' · 回复 → ' + names[j],
          i: e.i,
          heal,
          overheal: amount - heal,
          hp: s.hp,
        })
      if (heal > 0) {
        reactive(j, 'healed', e.t)
        reactive(j, 'hp', e.t)
        healthPassive(j, e.t)
      }
    }
    function incoming(e) {
      const j = e.target,
        s = states[j]
      if (!alive(j) || stopped) return
      let raw = Math.max(0, Math.floor(e.damage))
      if (s.shield > 0 && !e.ignoreShield)
        for (const rec of active[j].values()) {
          if (!rec.shield || raw <= 0) continue
          const spend = Math.min(raw, rec.shield)
          raw -= spend
          s.shield -= spend
          rec.shield -= spend
          if (rec.shield <= 0) drop(rec, e.t, '击破')
        }
      const immortal = active[j].has('immortal')
      const loss = Math.min(raw, s.hp - (immortal ? 1 : 0))
      s.hp -= loss
      if (detail)
        events.push({
          ...e,
          kind: 'incoming',
          actor: -1,
          target: j,
          label: e.label + ' → ' + names[j],
          damage: loss,
          absorbed: e.damage - raw,
          hp: s.hp,
        })
      if (s.hp <= 0) {
        s.deadAt = e.t
        stopCasting(j, e.t, '退场中断 EX。')
        const last = stuns[j].at(-1)
        if (last && last.end > e.t) {
          if (last.start >= e.t - EPS) stuns[j].pop()
          else last.end = e.t
        }
        if (detail)
          events.push({ t: e.t, kind: 'death', actor: j, target: j, label: names[j] + ' 退场', hp: 0 })
        for (const map of active)
          for (const rec of map.values()) {
            if (rec.j === j || (rec.actor === j && rec.aura)) drop(rec, e.t, '退场')
          }
        if (replay.deadAt?.[j] == null || Math.abs(replay.deadAt[j] - e.t) > EPS)
          warnings.add('学生退场后将停止其行动，后续牌序和回费请按退场反馈复算。')
        if (!alive(0) && !alive(1) && !alive(2) && !alive(3)) {
          wipe = e.t
          stopped = true
        }
      } else if (loss > 0) {
        const rec = active[j].get('healByHit')
        if (rec && e.t + EPS < rec.end) {
          restore({ ...rec.event, t: e.t }, j, false)
          if (--rec.left <= 0) drop(rec, e.t, '次数耗尽')
        }
        reactive(j, 'damaged', e.t)
        reactive(j, 'hp', e.t)
        healthPassive(j, e.t)
        if (flags[j].until === 'hit') {
          for (const rec of active[j].values())
            if (rec.actor === j && rec.source === 'ss') drop(rec, e.t, '受到攻击')
          memory[j].sneak = e.t + (flags[j].restoreAfter || 10)
          push({ kind: 'sneak', actor: j, t: memory[j].sneak })
        }
        for (const i of basicHP) {
          const r = basicFlags[i]
          if ((r.scope === 'ally' ? j !== i : j === i) && s.hp / s.maxHP < r.threshold)
            conditionalNS(i, e.t, 1, j)
        }
      }
    }
    let unit = foe.unit ?? 1,
      cleanseSerial = foe.cleanseSerial ?? 0
    function checkUnit(time) {
      const changed = (foe.unit ?? 1) !== unit
      if (!changed && (foe.cleanseSerial ?? 0) === cleanseSerial) return
      cleanseSerial = foe.cleanseSerial ?? 0
      unit = foe.unit ?? 1
      targets[6].ArmorType = foe.armor
      if (changed || !foe.keepAccumulationOnCleanse) accumulator = null
      suitcase = null
      for (const rec of active[6].values()) drop(rec, time, changed ? '更换目标' : '首领清除减益')
    }
    function applyDamage(e, amount, hit, args) {
      const i = e.actor,
        hpBefore = foe.hp,
        unitBefore = unit,
        unitHP = foe.unitHP ?? foe.hp
      const effective = detail
        ? Math.floor(amount * (hit?.bossScaled || e.kind === 'release' ? 1 : foe.multiplier) + EPS)
        : 0
      const snapshot =
        detail && args
          ? { a: { ...args.a }, d: { ...args.d }, unitHP, unitMaxHP: foe.unitMaxHP ?? foe.maxHp }
          : null
      const insertAt = events.length
      const result = boss.hit(e.t, amount, {
        actor: i,
        kind: e.kind,
        weak: e.weak,
        start: e.start,
        studentId: team[i]?.id,
        bullet: props[i].BulletType,
        bossScaled: hit?.bossScaled,
      })
      checkUnit(e.t)
      const dealt = result.damage
      if (dealt > 0) {
        totals[i] += dealt
        damage += dealt
        if (accumulator && e.t < accumulator.end - EPS) accumulator.total += dealt
        if (suitcase && suitcase.partner === i && e.t < suitcase.end - EPS) suitcase.total += dealt
      }
      if (result.absorbed) shieldDamage[i] += result.absorbed
      if (detail) {
        const tag = e.linked
          ? '行李箱释放'
          : e.kind === 'release'
            ? '蓄积释放'
            : e.weak
              ? '弱点追击'
              : labels[e.kind]
        const line = {
          t: e.t,
          kind: 'damage',
          source: e.kind,
          actor: i,
          target: -1,
          i: e.i,
          serial: e.serial,
          part: e.part ?? 1,
          form: e.form,
          effect: e.effect ?? e.fx?.index,
          unit: unitBefore,
          timing: e.timing,
          start: e.start,
          commit: e.commit,
          enhanced: e.enhanced,
          weak: e.weak,
          linked: e.linked,
          label: names[i] + ' · ' + tag + (e.part ? ' 第 ' + e.part + ' 段' : ''),
          damage: dealt,
          rawDamage: amount,
          absorbed: result.absorbed || 0,
          blocked: !!result.blocked,
          hpBefore,
          hp: result.hp,
          overkill:
            !result.blocked && dealt >= unitHP ? Math.max(0, effective - dealt - (result.absorbed || 0)) : 0,
        }
        if (hit)
          Object.assign(line, {
            scale: args.scale,
            weight: args.weight,
            hpScale: args.hpScale,
            atk: hit.atk,
            def: hit.def,
            hit: hit.hit,
            crit: hit.crit,
            landed: hit.landed,
            critical: hit.critical,
            min: hit.min,
            max: hit.max,
            formula: hit,
            ...snapshot,
          })
        // 先列触发本次转场或虚弱的伤害，再列由该段触发的首领事件。
        if (insertAt === events.length) events.push(line)
        else events.splice(insertAt, 0, line)
      }
      if (result.hp <= 0) {
        stopped = true
        kill = e.t
        if (detail)
          events.push({ t: e.t, kind: 'kill', actor: i, target: -1, label: names[i] + ' 击破首领', hp: 0 })
      }
      return !result.blocked && unit === unitBefore
    }
    function control(e, f) {
      if (!f || foe.invulnerable || restricted(f, -1)) return
      const i = e.actor,
        a = values[i],
        d = values[6]
      const power = Math.round(
        ((stats[i].ccPower ?? 100) + (a.OppressionPower_Base || 0)) *
          (1 + (a.OppressionPower_Coefficient || 0) / 10000),
      )
      const resist = Math.round(
        ((plan.boss?.ccRes ?? 100) + (d.OppressionResist_Base || 0)) *
          (1 + (d.OppressionResist_Coefficient || 0) / 10000),
      )
      const chance = clip(((f.chance ?? 1) * (100 + power - resist)) / 100, 0, 1)
      if (!sample || rng() < chance) boss.cc(e.t, f.duration * (sample ? 1 : chance), power, resist)
      if (!sample && chance < 1 && foe.ccMax) tell(i, '概率控制按期望秒数累加，实际开窗看抽样。')
    }
    // 泳装伊吕波的行李箱只记录搭档造成的伤害，和全员共享的蓄积标记独立。
    function releaseLinked(time, rec) {
      if (!rec || rec !== suitcase) return
      suitcase = null
      const stored = Math.floor(Math.min(rec.limit, rec.total * rec.rate))
      applyDamage(
        { kind: 'release', linked: true, i: rec.i, actor: rec.actor, t: time, start: rec.start },
        damageApi.reduce(stored),
      )
    }
    function strike(e) {
      // 爱丽丝的爱用品可在入场时直接给能量。伤害与子技能应读同一档。
      if (team[e.actor].id === 10015 && e.kind === 'ex') {
        const idx = memory[e.actor].spentEnergy ?? 0
        const fx = skills[e.actor].ex.Effects[idx]
        if (fx && e.effect !== idx) e = { ...e, fx, effect: idx }
      }
      const i = e.actor,
        f = e.fx,
        s = states[i],
        id = team[i].id,
        a = values[i]
      if (restricted(f, -1)) return
      if (foe.countDebuffs) boss.debuffs(e.t, active[6].size)
      if (f.Group != null) {
        if (id === 10070 && e.kind === 'ns' && f.Group !== Math.min(2, active[6].size - 3)) return
        if (id === 20049 && e.kind === 'ex' && f.Group !== Math.min(2, Math.floor(active[6].size / 2))) return
      }
      let scale = f.scale ?? f.Scale / 10000,
        extra = e.multiplier ?? 1
      if (f.Gate?.sameTargetHits) {
        const seq = memory[i].sequence
        if (!seq || seq.unit !== unit || seq.serial !== e.serial || seq.count < f.Gate.sameTargetHits) return
        extra *= seq.chance
      }
      if (f.StatModifier || f.ChangeRateByCost || f.MultiplySource || f.TargetDistanceModifier) {
        const row = replay.rows?.[e.i]
        const extraCost = row?.extraCost ?? Math.max(0, (row?.cost || 0) - (skills[i].ex?.cost || 0))
        extra *= root.BASkills.multiplier(f, {
          skipTargetHp: true,
          selfHp: s.hp / s.maxHP,
          stats: a,
          distance: team[i].distance ?? stats[i].range,
          extraCost,
        })
        if (f.TargetDistanceModifier && team[i].distance == null) tell(i, '按面板射程近似攻击距离。')
        if (f.ChangeRateByCost && row?.extraCost == null) tell(i, '额外耗费按实付减基础费用估算。')
      }
      const hpScale = damageApi.hpScale(
        f.TargetHpRateModifier,
        foe.unitHP ?? foe.hp,
        foe.unitMaxHP ?? foe.maxHp,
      )
      const args = {
        a,
        d: values[6],
        support: supportFor(i),
        source: f.OverrideSkillDamageType === 'Ex' ? 'ex' : e.kind,
        terrain: foe.terrain ?? plan.terrain,
        weight: e.weight ?? 1,
        scale,
        hpScale,
        exTaken: foe.exTaken,
        extra,
        sourceStat: f.SourceStat,
        crit:
          e.kind === 'dot' || f.CriticalCheck === 'Never'
            ? 'never'
            : foe.forceCrit || (i < 4 && foe.forceStrikerCrit) || f.Critical === 2
              ? 'always'
              : id === 10088 && e.kind === 'ex'
                ? sub[i] && memory[i].sneak <= e.t
                  ? 'always'
                  : 'normal'
                : f.CriticalCheck,
        sureHit: e.kind === 'dot' || !!f.SureHit,
        applyStability: f.ApplyStability,
        ignoreDef: f.defFactor != null ? 1 - f.defFactor : 0,
        mode,
        rng,
        detail,
      }
      const hit = damageApi.hit(stats[i], foe, args)
      if (!Number.isFinite(hit.damage)) return tell(i, '单段伤害缺少必要参数，本段已跳过。')
      const before = foe.hp
      const accepted = applyDamage(e, hit.damage, hit, args)
      if (stopped) return
      if (id === 10148 && e.kind === 'ex' && accepted && memory[i].partner != null) {
        const m = memory[i],
          rule = skills[i].ex.LinkedDamage
        if (m.caseSerial !== e.serial || m.caseUnit !== unit) {
          m.caseSerial = e.serial
          m.caseUnit = unit
          m.caseAmount = 0
        }
        m.caseAmount += before - foe.hp
        if (rule && e.part === f.Hits.length && m.caseAmount > 0) {
          const end = e.t + rule.seconds
          suitcase = {
            i: e.i,
            actor: i,
            partner: m.partner,
            start: e.t,
            end,
            rate: rule.rate,
            total: 0,
            limit: Math.floor(m.caseAmount * rule.capByHit),
          }
          if (detail)
            events.push({
              kind: 'accumulate',
              t: e.t,
              target: -1,
              label: names[i] + ' · 行李箱记录 ' + names[m.partner],
              ...suitcase,
            })
          push({ kind: 'linked', t: end, suitcase })
        }
      }
      if (id === 10025 && e.kind === 'ex' && sub[i] && alive(i)) {
        // 幼瞬的两段子技能在当前 EX 伤害之后计时。再放一次会重置旧计时。
        const [debuff] = sub[i].Effects
        const rev = (memory[i].delayedSerial = e.serial)
        proc(i, e.t, { value: debuff.Value[0], forDuration: debuff.duration })
        push({ actor: i, t: e.t + debuff.duration, kind: 'shun', rev })
        tell(i, '子技能计时按 EX 伤害后开始估算。')
      }
      if (!accepted || e.kind === 'dot' || e.weak) return
      if (id === 10102 && e.kind === 'ex' && e.effect === 0) {
        const m = memory[i]
        if (m.sequence?.serial !== e.serial || m.sequence.unit !== unit)
          m.sequence = { unit, serial: e.serial, count: 0, chance: 1 }
        if (hit.landed !== false) {
          m.sequence.count++
          if (!sample) m.sequence.chance *= hit.hit
        }
      }
      if (e.kind === 'ex') {
        if (id === 10043) control(e, skills[i].ex.Effects[e.part < 6 ? 2 : 3])
        if (id === 10047) control(e, skills[i].ex.Effects[1])
      }
      if (hit.landed === false) return
      // 弱点把握可由普攻、技能和真纪这类附伤触发，不能由自身递归触发。
      if (weakPoints)
        for (const rec of active[6].values()) {
          if (!rec.weak || !alive(rec.actor)) continue
          const weight = sample ? 1 : hit.hit * (e.multiplier ?? 1)
          if (weight <= 0) continue
          strike({ ...rec.weak, t: e.t, part: ++rec.hits, weak: true, multiplier: Math.min(weight, rec.left) })
          rec.left -= weight
          if (rec.left <= EPS) drop(rec, e.t, '次数耗尽')
          if (stopped) return
        }
      procHit(e, hit)
    }
    const memory = slots(() => ({
      count: 0,
      prob: 0,
      next: 0,
      formUntil: 0,
      health: false,
      stage: 0,
      charges: 0,
      gauge: 0,
      charm: false,
      gifts: 0,
      marked: 0,
      sneak: 0,
      exSerial: 0,
    }))
    const sub = slots((i) => skills[i]?.ss),
      flags = sub.map((s) => s?.Trigger || {})
    const critListeners = flags.flatMap((f, i) => (f.kind === 'critical' ? [i] : []))
    const basicState = slots(() => ({ next: 0, n: 0, uses: 0 }))
    const basicFlags = skills.map((s) => s?.ns?.Trigger || {})
    const basicCrit = basicFlags.flatMap((f, i) => (f.kind === 'critical' ? [i] : []))
    const basicHP = basicFlags.flatMap((f, i) => (f.kind === 'hp' ? [i] : []))
    function conditionalNS(i, now, v, target) {
      const f = basicFlags[i],
        m = basicState[i],
        ns = skills[i].ns
      if (!alive(i) || now < m.next - EPS || foe.stuns?.[i] > now + EPS || m.uses >= (f.limit ?? Infinity))
        return
      m.n += v
      if (m.n + EPS < (f.every || 1)) return
      m.n -= f.every || 1
      m.next = now + (f.cooldown || 0)
      m.uses++
      const serial = m.uses
      const e = { t: now, actor: i, start: now, source: 'ns', serial, target, kind: 'start' }
      push(e)
      const debuff = ns.Effects.find((x) => x.Type === 'Buff' && x.Target.includes('Enemy'))
      for (const fx of ns.Effects) {
        const delay = fx.lag || (fx.Type === 'Damage' ? debuff?.lag || ns.duration * 0.5 : 0)
        push({
          ...e,
          t: now + delay,
          kind: 'ns',
          effect: fx.index,
          fx,
          weight: 1,
          part: 1,
          timing: fx.lag ? 'frame' : 'estimate',
        })
      }
      tell(i, '条件触发的普通技能按效果帧或动作时长估算，未重排之后的普攻。')
    }
    function meets(i, r, e) {
      switch (r) {
        case undefined:
        case 'boss':
        case 'hpSelf':
        case 'hpMissing':
          return true
        case 'marked':
          return active[6].get('ns.603.DefensePower_Coefficient')?.actor === i
        case 'debuff':
        case 'debuffCount':
          return active[6].size > 0
        case 'hpBelow30':
          return (foe.unitHP ?? foe.hp) < 0.3 * (foe.unitMaxHP ?? foe.maxHp)
        case 'shielded':
          return foe.shield > 0
        case 'form':
          return memory[i].formUntil > e.t || e.form > 0
        case 'Dado':
        case 'CH0224_Public':
          return active[i].get('ns.2.AttackPower_Coefficient')?.actor === i
        case 'CH0233_ExtraPassive':
          return memory[i].charges > 0
        case 'CH0220_Public':
          return memory[i].charges > 0 && e.t < memory[i].formUntil
        case 'CH0229_Ex':
          return e.t < memory[i].formUntil
        case 'cc':
          tell(i, '未追踪首领受到的持续控制，暂不计入需受控状态的追击。')
          return false
        case 'Poison':
          return active[6].has('dot.Poison')
        case 'largeOrXL':
          return ['Large', 'XLarge'].includes(targets[6].Size)
        case 'medium':
          return targets[6].Size === 'Medium'
        case 'large':
          return targets[6].Size === 'Large'
        case 'HeavyArmor':
        case 'Unarmed':
          return foe.armor === r
        case 'selfUncovered':
          return !team[i].cover
        case 'targetUncovered':
          return !plan.boss?.cover
        case 'distance':
          tell(i, '距离修正使用站位近似。')
          return true
        default:
          tell(i, '尚未结算特定状态下的附加效果。')
          return false
      }
    }
    function trigger(i, time, n = 1) {
      const f = flags[i],
        m = memory[i]
      if (!alive(i) || time + EPS < m.next) return false
      m.count += n
      if (m.count + EPS < (f.every || 1)) return false
      m.count -= f.every || 1
      if (f.chance != null && f.chance < 1) {
        if (sample) {
          if (rng() >= f.chance) return false
        } else {
          m.prob += f.chance
          if (m.prob + EPS < 1) return false
          m.prob -= 1
        }
      }
      m.next = time + (f.cooldown || 0)
      return true
    }
    // 水槽用百分比整数累计，跨过整格时才触发攻击或暴击增益。
    function charge(i, time) {
      const m = memory[i],
        f = flags[i],
        prior = m.gauge
      m.gauge = Math.min(100 * f.max, prior + Math.round(100 * f.charge))
      if (Math.floor(m.gauge / 100) > Math.floor(prior / 100)) proc(i, time)
    }
    function proc(i, time, opt = {}) {
      const ss = sub[i]
      if (!ss || !alive(i)) return
      const serial = ++byKind[i].ss
      for (const fx of ss.Effects) {
        if (stopped) return
        if (opt.only != null && fx.index !== opt.only) continue
        if (fx.Trigger && opt.only == null) continue
        const e = { kind: 'ss', actor: i, start: time, t: time + (fx.lag || 0), serial, fx, ...opt }
        if (fx.lag > EPS) push(e)
        else effect(e)
      }
    }
    function healthPassive(i, time) {
      if (team[i]?.id !== 10154 || !sub[i]) return
      const enabled = states[i].hp >= states[i].maxHP * 0.5
      if (memory[i].health === enabled) return
      memory[i].health = enabled
      if (enabled) proc(i, time, { only: 1 })
      else
        for (const rec of active[i].values()) {
          if (rec.actor === i && rec.source === 'ss' && rec.stat === 'AttackPower_Coefficient')
            drop(rec, time, '低于生命阈值')
        }
    }
    function reactive(i, kind, time) {
      const r = flags[i]
      if (r.kind !== kind) return
      if (kind === 'hp') {
        const below = states[i].hp / states[i].maxHP < r.threshold
        if (below === memory[i].health) return
        memory[i].health = below
        if (!below) {
          for (const rec of active[i].values())
            if (rec.source === 'ss' && rec.actor === i) drop(rec, time, '生命恢复')
          return
        }
      }
      if (trigger(i, time)) proc(i, time)
    }
    function procHit(e, hit) {
      const i = e.actor,
        r = flags[i]
      const p = sample ? 1 : hit.hit * (e.multiplier ?? 1)
      if (basicCrit.length)
        for (const j of basicCrit) {
          if (j !== i && basicFlags[j].scope !== 'team') continue
          const count = sample ? (hit.critical ? 1 : 0) : p * hit.crit
          if (count) conditionalNS(j, e.t, count)
        }
      if (critListeners.length)
        for (const j of critListeners) {
          if (j !== i && flags[j].scope !== 'team') continue
          const count = sample ? (hit.critical ? 1 : 0) : p * hit.crit
          if (count && trigger(j, e.t, count)) {
            proc(j, e.t)
            if (team[j].id === 10064) for (const m of memory) m.charm = false
          }
        }
      if (e.kind === 'ss' || (r.kind !== 'hit' && r.kind !== 'chance')) return
      if ((r.on && !r.on.includes(e.kind)) || (r.armor && r.armor !== foe.armor)) return
      if (r.kind === 'chance' && (r.event === 'attack' ? e.kind !== 'aa' : r.event !== 'hit')) return
      if (!meets(i, r.requires, e) || !trigger(i, e.t, r.every > 1 ? p : 1)) return
      let only = r.requires === 'debuffCount' ? Math.min(active[6].size, sub[i].Effects.length) - 1 : undefined
      if (team[i].id === 10043) only = skills[i].gear && byKind[i].ns >= 3 ? 1 : 0
      if (team[i].id === 10085) memory[i].charges--
      if (team[i].id === 10062) only = clip(memory[i].stage - 1, 0, 2)
      if (team[i].id === 10091) only = clip(memory[i].charges - 1, 0, 1)
      proc(i, e.t, { i: e.i, part: e.part, only, multiplier: p })
      if (team[i].id === 10131) {
        const t = sub[i].Effects[1].Trigger,
          m = memory[i]
        if (e.t + EPS >= (m.debuffReady || 0)) {
          m.debuffChance = (m.debuffChance || 0) + (sample ? 0 : p * t.chance)
          if (sample ? rng() < t.chance : m.debuffChance >= 1 - EPS) {
            if (!sample) m.debuffChance--
            m.debuffReady = e.t + t.cooldown
            proc(i, e.t, { only: 1 })
          }
        }
      }
    }
    function start(e) {
      const n = e.actor,
        kind = e.source
      if (kind === 'ex' && foe.blockStrikerEX && n < 4) return invalid(e, '转场期间前排无法施放 EX。')
      if (!alive(n) || foe.stuns?.[n] > e.t + EPS) {
        if (kind === 'ex') invalid(e, !alive(n) ? '施法者已退场。' : '眩晕期间无法施放 EX。')
        return
      }
      if (kind === 'ex' && e.i != null && replay.rows?.[e.i]?.valid === false) return
      if (kind === 'ex' && e.target != null && e.target >= 0 && states[e.target]?.deadAt != null) {
        const skill = skills[n]?.forms?.[e.form ?? 0] ?? skills[n]?.ex
        const rule = data.rules?.[team[n].id]
        const target = rule?.formTargets?.[e.form ?? 0] ?? rule?.target
        if (
          ['ally', 'other'].includes(target) ||
          (!target &&
            skill?.Effects.some((f) => f.TargetCount === 'SingleTarget' && f.Target?.includes('AllyMain')))
        )
          return invalid(e, '指定目标已在起手前退场。')
      }
      if (kind === 'ex' && skills[n]?.rule?.cancelOnCC) {
        if (e.form && memory[n].formCancelled) return invalid(e, '受控后架势已解除，追加射击需要重新开启 EX。')
        if (!e.form) memory[n].formCancelled = false
      }
      byKind[n][kind]++
      const id = team[n].id,
        m = memory[n]
      if (kind === 'ex') {
        m.exSerial = e.serial
        m.targetRatio = (foe.unitHP ?? foe.hp) / (foe.unitMaxHP ?? foe.maxHp)
        if (flags[n].charge) {
          const reported = replay.rows?.[e.i]?.gaugeAfter
          m.gauge = reported ?? (m.gauge >= 100 ? m.gauge - 100 : m.gauge)
        }
        if (id === 10015) {
          m.spentEnergy = m.charges
          m.charges = 0
        }
        if (id === 10062) m.stage = e.form ? m.stage + 1 : 0
        if (id === 10081) m.charges %= 10
        if (id === 10148 && suitcase?.actor === n) {
          releaseLinked(e.t, suitcase)
          if (stopped) return
        }
        if (id === 10149 && sub[n]) {
          const rec = active[n].get('ss.46.EnhanceExDamageRate_Base')
          if (e.form && rec) drop(rec, e.t, '结束潜水')
          else if (!e.form) proc(n, e.t, { only: 2, value: sub[n].Effects[2].Value[1] })
        }
        if (sub[n] && flags[n].kind === 'always') {
          for (const fx of sub[n].Effects) {
            const tr = fx.Trigger
            if (id === 10149) continue
            if (tr?.kind !== 'ex' || e.serial % (tr.every || 1) || (tr.armor && tr.armor !== foe.armor))
              continue
            if (tr.role && props[e.target]?.TacticRole !== tr.role) continue
            if (fx.Gate?.present === 'CH0344_ExtraPassive') {
              if (!m.charges) continue
              m.charges = 0
            }
            proc(n, e.t, { only: fx.index, value: tr.role ? fx.Value?.[1] : undefined })
          }
        }
        if (id === 10143 && e.form) {
          const stage = clip(replay.rows?.[e.i]?.budStage ?? 1, 1, 3)
          proc(n, e.t, { value: sub[n]?.Effects[0]?.Value?.[stage - 1], i: e.i })
        }
        if (id === 10007 && detail) tell(n, 'EX 按数据表 11 段各 10% 计算，完整总倍率还有待实测。')
      }
      if (kind === 'ns' && id === 10053) m.marked = states[n].shield > 0 ? 1 : 0
      if (kind === 'ns' && id === 16016) m.charges %= 10
      if (kind === 'aa' && id === 10150 && e.form === 1) proc(n, e.t, { only: 1 })
      if (detail && kind !== 'aa')
        events.push({
          t: e.t,
          kind: 'cast',
          source: kind,
          i: e.i,
          actor: n,
          target: e.target ?? null,
          form: e.form,
          label: names[n] + ' · ' + labels[kind] + (e.target != null ? ' → ' + actorName(e.target) : ''),
          serial: e.serial,
        })
      for (let i = 0; i < 6; i++) {
        const f = flags[i]
        if (!f.kind || (i !== n && f.scope !== 'ally' && f.scope !== 'team') || (f.scope === 'ally' && n === i))
          continue
        if (f.role && props[n].TacticRole !== f.role) continue
        if (f.slot === 'striker' && n >= 4) continue
        if (f.kind === 'cost' && kind === 'ex') {
          const prev = memory[i].charges
          const paid = replay.rows?.[e.i]?.cost || 0
          const cur = (memory[i].charges = Math.min(prev + paid, f.max ?? Infinity))
          if (Math.floor(cur / 10) > Math.floor(prev / 10)) proc(i, e.t)
          continue
        }
        if (f.kind === 'form' && kind === 'ex' && n === i) {
          const d =
            team[i].id === 10086 && e.form === 3
              ? skills[i].forms[3].duration
              : (skills[i].rule?.seconds ?? (skills[i].forms[e.form] ?? skills[i].ex).duration)
          memory[i].formUntil = e.t + d
          proc(i, e.t, { forDuration: d })
          continue
        }
        if ([10025, 10054, 10069, 10075, 10139].includes(team[i].id)) continue
        if (
          f.kind === kind ||
          (f.kind === 'skill' && f.on?.includes(kind)) ||
          (f.kind === 'attacks' && kind === 'aa')
        ) {
          if (f.charge) {
            charge(i, e.t)
            continue
          }
          if (!trigger(i, e.t)) continue
          let forDuration
          if (f.window === 'action') forDuration = skills[n].ex.duration
          if (f.window === 'field') forDuration = skills[n].ex.Effects.find((x) => x.duration)?.duration
          const only = team[i].id === 10058 ? (active[i].has('regen.AidAttitude') ? 1 : 0) : undefined
          const target = f.role ? n : undefined
          let value
          if (team[i].id === 10015) value = sub[i].Effects[0].Value[m.spentEnergy]
          if (team[i].id === 10063) {
            const choices = sub[i].Effects[0].Value
            value = sample
              ? choices[bombs?.get(e.serial) ?? 0]
              : Math.round(choices.reduce((v, x) => v + x, 0) / choices.length)
          }
          proc(i, e.t, { forDuration, i: e.i, only, target, value })
        }
      }
    }
    function periodic(e, j) {
      const f = e.fx,
        dot = f.Type === 'DamageDebuff',
        key = (dot ? 'dot.' : 'regen.') + (f.Status || e.kind)
      const rec = register(e, j, key, { label: detail ? label(e) + (dot ? ' · 持续伤害' : ' · 持续恢复') : '' })
      const period = f.period > 0 ? f.period : 4
      const stop = Math.min(end + 2 * EPS, rec.end)
      for (let n = 0; e.t + n * period < stop - EPS; n++) {
        push({
          ...e,
          t: e.t + n * period,
          rec,
          periodic: true,
          part: n + 1,
          target: j,
          kind: dot ? 'dot' : 'regen',
        })
      }
    }
    function accumulation(e) {
      const i = e.actor,
        k = team[i].id === 20023
      if (foe.invulnerable) return
      const limit = damageApi.accumulateBase(stats[i], {
        a: values[i],
        support: supportFor(i),
        scale: e.fx.scale,
      })
      const rate = e.fx.rate ?? (k ? [0, 0.3, 0.3, 0.4, 0.4, 0.5][skills[i].levels.ex] : 1)
      if (accumulator) warnings.add('多个蓄积标记覆盖，按最后一次生效的标记估算。')
      accumulator = { end: e.t + (e.fx.duration || (k ? 15 : 10)), total: 0, rate, limit }
      if (detail)
        events.push({
          t: e.t,
          kind: 'accumulate',
          actor: i,
          target: -1,
          label: label(e) + ' · 蓄积',
          ...accumulator,
        })
      push({ ...e, t: accumulator.end, kind: 'release', accumulator })
    }
    function allowed(e) {
      const i = e.actor,
        f = e.fx,
        id = team[i].id,
        m = memory[i]
      if (id === 10041 && e.kind === 'ex' && m.exSerial !== e.serial) return false
      if (id === 10053 && e.kind === 'ns') return e.effect === m.marked
      if (id === 16019 && e.kind === 'ex')
        return (f.Type === 'Dispel' || f.Type === 'Heal') === (e.target != null && e.target >= 0)
      if (f.Gate?.targetHpBelow != null && !(m.targetRatio < f.Gate.targetHpBelow)) return false
      if (f.Gate?.nonBoss || f.Gate?.minHelmetSummons) return false
      if (f.Gate?.form === 1 && !(e.form === 1 || e.t + EPS < m.formUntil)) return false
      if (f.Gate?.present === 'Poison' && !active[6].has('dot.Poison')) return false
      if (f.Condition?.Type === 'BuffCount') {
        let count = 0
        if (id === 10087) count = m.charges
        else if (id === 10032) count = active[i].get('ss.200002.CriticalDamageRate_Coefficient')?.count || 0
        return check(count, 'Between', f.Condition.Value)
      }
      return true
    }
    function buffs(e) {
      const i = e.actor,
        id = team[i].id,
        m = memory[i],
        recipientsNow = recipients(e)
      if (skills[i]?.[e.kind]?.ValueRule?.[0] === 'alliesHit' && recipientsNow.length)
        e = { ...e, value: e.fx.Value[Math.min(recipientsNow.length, e.fx.Value.length) - 1] }
      if (recipientsNow.length && e.kind === 'ns') {
        if (id === 10015 && e.effect === 0) m.charges = Math.min(2, m.charges + 1)
        if (id === 10146) m.charges = 1
      }
      if (id === 10149 && e.kind === 'ex' && recipientsNow.length) {
        const j = recipientsNow[0]
        const opposite = e.form ? 'ex.141.EnhanceExDamageRate_Base' : 'ex.143.EnhanceBasicsDamageRate_Base'
        const old = active[j].get(opposite)
        if (old?.actor === i) drop(old, e.t, '改换增益')
        if (sub[i] && props[j].TacticRole === 'DamageDealer' && m.badge !== j) {
          m.badge = j
          if (!Number.isFinite(plan.steps?.[e.i]?.duration)) e = { ...e, forDuration: duration(e, j) * 3 }
        }
      }
      for (const j of recipientsNow) buff(e, j)
      if (!recipientsNow.length || e.kind !== 'ex') return
      if (id === 10064) for (const j of recipientsNow) memory[j].charm = true
      if (id === 10085 && sub[i]) m.charges = Math.min(15, m.charges + 5)
      if (id === 10087 && e.effect === 0 && sub[i]) {
        // 礼服亚子的两项增益共记一次受益人数。
        const was = m.charges
        m.charges = Math.min(15, was + recipientsNow.length)
        for (let n = was; n < m.charges; n++) proc(i, e.t)
      }
      if (id === 10139 && sub[i]) {
        m.charges = Math.min(
          6,
          m.charges + recipientsNow.filter((j) => props[j].TacticRole === 'DamageDealer').length,
        )
        if (m.charges) proc(i, e.t, { value: sub[i].Effects[0].Value[m.charges - 1] })
      }
      if (id === 10131) m.formUntil = e.t + 30
    }
    function effect(e) {
      const i = e.actor,
        f = e.fx
      if (!f || !allowed(e)) return
      if (f.Reposition) tell(i, '按原站位结算，位移和范围需要实战复核。')
      switch (f.Type) {
        case 'Damage':
          strike(e)
          break
        case 'Buff':
          buffs(e)
          break
        case 'Heal':
          if (team[i].id === 10069 && e.kind === 'ex') {
            if (e.effect !== 0) return
            const order = recipients(e)
            order.sort((a, b) => (a === e.target ? -1 : b === e.target ? 1 : (a === i) - (b === i) || a - b))
            for (const [n, j] of order.entries()) {
              const fx = skills[i].ex.Effects[n === 0 || n === 3 ? 0 : 1]
              restore({ ...e, fx }, j, false)
              if (sub[i]) periodic({ t: e.t, kind: 'ss', actor: i, fx: sub[i].Effects[0] }, j)
            }
            tell(i, '弹跳治疗先选指定队员，后续按队伍槽位近似，未模拟距离与飞行时间。')
            break
          }
          for (const j of recipients(e)) {
            const extra =
              flags[i].hpBelow != null &&
              flags[i].on?.includes(e.kind) &&
              states[j].hp / states[j].maxHP <= flags[i].hpBelow
            restore(e, j, false)
            if (extra) proc(i, e.t, { target: j })
          }
          if (team[i].id === 10131 && e.kind === 'ex') memory[i].formUntil = e.t + 30
          if (team[i].id === 10050 && e.effect === 0 && sub[i] && ['ns', 'ex'].includes(e.kind)) {
            if (++memory[i].charges === 5) {
              memory[i].charges = 0
              proc(i, e.t)
            }
          }
          break
        case 'HealByHit':
          register({ ...e, forDuration: team[i].id === 10040 ? 30 : skills[i].ex.duration }, i, 'healByHit', {
            event: e,
            left: f.MaxHits ?? 1,
            label: detail ? label(e) + ' · 受击回复' : '',
          })
          break
        case 'Shield':
        case 'TacticalShield':
          for (const j of recipients(e)) restore(e, j, true)
          break
        case 'Regen':
          for (const j of recipients(e)) periodic(e, j)
          break
        case 'DamageDebuff':
          if (foe.invulnerable) break
          if (f.Status === 'DamageByHit_Damaged') {
            const rec = register(e, -1, 'weak.' + e.kind, {
              weak: e,
              left: f.MaxHits ?? Infinity,
              hits: 0,
              label: detail ? label(e) + ' · 弱点把握' : '',
            })
            if (rec.weak) weakPoints++
            if (weakPoints > 1) warnings.add('弱点把握按同类覆盖、不同技能栏分别触发近似。')
          } else periodic(e, -1)
          break
        case 'Accumulation':
          accumulation(e)
          break
        case 'CrowdControl':
          if (e.kind !== 'ex' || ![10043, 10047].includes(team[i].id)) control(e, f)
          break
        case 'CostChange':
        case 'ExtraCostChange':
        case 'CostOverload':
        case 'AddCost':
          break
        case 'Special':
          if (f.Key === 'Dummy_Neru_Rage') proc(i, e.t)
          else if (f.Key === 'Dummy_SantaGift_CountCheck') {
            for (let j = 0; j < 4; j++)
              if (alive(j) && j !== i) memory[j].gifts = Math.min(15, memory[j].gifts + 1)
          } else if (team[i].id === 10091 && f.Key === 'Dummy_Melody_Check01') {
            const m = memory[i]
            m.charges = Math.min(
              2,
              (m.formUntil > e.t ? m.charges : 0) + (skills[i].ex.Params?.[1]?.[skills[i].levels.ex] || 1),
            )
            m.formUntil = e.t + f.duration
          } else if (f.Key === 'Buff_StatusAdd_Immortal') {
            const sk = skills[i][e.kind]
            const len = f.duration || sk?.Params?.find((p) => p[0] === 's')?.[sk.level]
            if (len > 0)
              register({ ...e, forDuration: len }, i, 'immortal', { label: detail ? label(e) + ' · 不死' : '' })
            else tell(i, '不死状态持续时间未知。')
          } else if (
            !['Buff_FormConversion', 'Dummy_ChangeSkillCardToCopiedCard', 'Dummy_CH0239_Sneak'].includes(f.Key)
          )
            tell(i, '特殊状态尚未完整结算。')
          break
        case 'ConcentratedTarget':
          break
        case 'Dispel':
          tell(i, '驱散与免疫未完整模拟。')
          break
        case 'Knockback':
          tell(i, '不计算击退后的站位变化。')
          break
        case 'Summon':
          tell(i, '未计入召唤单位的独立攻击与受击。')
          break
        default:
          tell(i, '未模拟效果 ' + f.Type + '。')
      }
    }
    function open() {
      const weather =
        plan.boss.studentDebuffs ?? (plan.autoBoss === false ? null : root.BAEnemy?.passive?.(plan))
      for (let i = 0; i < 6; i++) {
        if (!alive(i)) continue
        if (skills[i]?.ns?.StartEnergy) memory[i].charges = skills[i].ns.StartEnergy
        // 旧服比纳的风沙等版本专属效果须显式提供，不默认套给新赛季。
        if (i < 4 && weather) {
          for (const stat of ['StabilityRate_Coefficient', 'AccuracyPoint_Coefficient']) {
            const v = weather[stat]
            if (Number.isFinite(v)) values[i][stat] = clip(Math.round(v), -10000, 10000)
          }
        }
        for (const fx of skills[i]?.ps?.Effects || []) effect({ actor: i, t: 0, kind: 'ps', fx })
      }
      for (let i = 0; i < 6; i++) {
        const r = flags[i],
          ss = sub[i]
        if (!ss || !alive(i)) continue
        if (team[i].id === 10148) {
          memory[i].partner = recipients({ actor: i, kind: 'ss', fx: { Target: ['AllyMain'] } })[0]
          tell(
            i,
            memory[i].partner == null
              ? '没有可用的前排搭档，不产生行李箱追伤。'
              : '行李箱按末段命中时挂标，固定伤害以搭档实扣和本次实扣上限估算。',
          )
        }
        switch (r.kind) {
          case 'always':
          case 'start':
            proc(i, 0)
            healthPassive(i, 0)
            break
          case 'team':
            if (r.member) {
              const upgraded = team.some((m) => m?.id === r.member)
              const fx = ss.Effects[0]
              if (fx) proc(i, 0, { value: fx.Value?.[upgraded ? 1 : 0] ?? fx.value })
            } else proc(i, 0)
            break
          case 'interval':
          case 'stationary': {
            let at = r.first ?? r.after ?? r.every ?? 0
            for (; at <= end; at += r.every > 0 ? r.every : Infinity)
              push({ t: at, kind: r.charge ? 'charge' : 'pulse', actor: i })
            break
          }
          case 'chance':
            if (!sample) warnings.add('概率型辅助技能按累计触发概率近似，抽样模式逐次判定。')
            break
          case 'hit':
          case 'critical':
          case 'skill':
          case 'ex':
          case 'ns':
          case 'attacks':
          case 'reload':
          case 'healed':
          case 'damaged':
          case 'hp':
            break
          case 'attack':
          case 'cost':
            break
          case 'form':
            if (!skills[i].rule?.seconds) tell(i, '形态持续时间按技能动作近似。')
            break
          case 'special':
            if (r.key === 'noCC') proc(i, 0)
            else if (![10008, 10040, 10087, 10114, 10132, 10143, 13009].includes(team[i].id))
              tell(i, '特殊辅助技能触发条件尚未实现。')
            break
          case 'stack':
            if (team[i].id === 10050) tell(i, '印章按 EX 和暴击触发回复累计，动态减费未回写牌序。')
            else tell(i, '尚未结算特殊层数触发的辅助技能。')
            break
          case 'kill':
            break
          default:
            tell(i, '特殊辅助技能触发条件尚未实现。')
        }
      }
    }
    // 记录中断发生的那一刻。只剩已发射的弹道时无需把整次 EX 标为中断。
    function stopCasting(i, time, why) {
      for (let k = cursor; k < list.length; k++) {
        const ev = list[k]
        if (
          ev.actor !== i ||
          ev.kind !== 'ex' ||
          ev.start >= time - EPS ||
          (ev.commit ?? ev.t) < time - EPS ||
          blockedCasts.includes(ev.i)
        )
          continue
        interrupt(ev, why, time)
      }
    }
    // 比较起手到发射之间的全部受控区间。第二次受控不能使第一次打断的技能复活。
    function cutByStun(e) {
      const ranges = stuns[e.actor],
        start = e.start ?? e.t,
        commit = e.commit ?? e.t
      if (foe.stuns?.[e.actor] > e.t + EPS && commit >= e.t - EPS) return true
      for (let k = ranges.length - 1; k >= 0; k--) {
        if (ranges[k].end <= start + EPS) break
        if (ranges[k].start <= commit + EPS) return true
      }
      return false
    }
    function actionSchedule(parameters, input, sets = skills, show = detail) {
      const result = root.BAAction.schedule(parameters, input, data, {
        skills: sets,
        stats,
        mode,
        rng: randomStream(seed ^ 0x6163746e),
        detail: show,
        seed,
      })
      if (flags.some((f) => f.key === 'reloading'))
        for (const e of result.events) {
          if (e.kind === 'reload' && flags[e.actor]?.key === 'reloading' && e.start < e.t)
            result.events.push({
              kind: 'loading',
              actor: e.actor,
              t: e.start,
              start: e.start,
              duration: e.t - e.start,
            })
        }
      return result
    }
    function sortFuture() {
      const pending = list.slice(cursor).sort(calendar)
      for (let k = 0; k < pending.length; k++) list[cursor + k] = pending[k]
    }
    // 普攻计数和弹匣触发要按实际起手重新统计。只扣掉动作就绪后仍无法行动的时长，
    // 用原动作模块重排该学生，避免一次 EX 后沿用失效的攻击次数。所有手动 EX 仍按原秒执行。
    function rebuildAutomatic(i, time) {
      const pauses = memory[i].pauses || []
      function elapsed(t) {
        let spent = t
        for (const p of pauses) spent -= clip(t - p.from, 0, p.delay)
        return spent
      }
      function wall(t) {
        for (const p of pauses) if (t >= p.from - EPS) t += p.delay
        return t
      }
      const rows = (replay.rows || []).map((row, index) => {
        if (!Number.isFinite(row?.t)) return row
        const unavailable =
          row.actor === i &&
          (blockedCasts.includes(index) || stuns[i].some((p) => p.start <= row.t + EPS && row.t < p.end - EPS))
        return { ...row, t: elapsed(row.t), valid: row.valid !== false && !unavailable }
      })
      let sets = skills
      const tr = basicFlags[i]
      if (tr.kind === 'interval') {
        // 第一轮定时技能以开场为基准。先扣除触发前的等待，不延迟尚未转好的计时器。
        sets = skills.slice()
        const first = elapsed(tr.first ?? tr.every)
        sets[i] = { ...skills[i], ns: { ...skills[i].ns, Trigger: { ...tr, first } } }
      }
      const next = actionSchedule({ ...plan, duration: elapsed(end) }, { rows }, sets, false).events
      function replace(ev) {
        if (ev.actor !== i) return false
        const source = ev.kind === 'start' ? ev.source : ev.kind
        if (source === 'reload') return ev.t >= time - EPS
        return (source === 'loading' || source === 'aa' || source === 'ns') && (ev.start ?? ev.t) >= time - EPS
      }
      let write = cursor
      for (let k = cursor; k < list.length; k++) if (!replace(list[k])) list[write++] = list[k]
      list.length = write
      for (const ev of next) {
        if (ev.actor !== i) continue
        const start = ev.start ?? ev.t
        const shift = wall(start) - start
        // 动作一旦开始，后续 CC 只能打断未发射段，不应推迟已出膛弹道。
        ev.t = ev.kind === 'reload' ? wall(ev.t) : ev.t + shift
        ev.start = start + shift
        if (ev.commit != null) ev.commit += shift
        if (ev.t <= end + EPS && ev.t >= time - EPS && replace(ev)) list.push(ev)
      }
      sortFuture()
    }
    // 控制落地后才知道是否被虚弱打断。只移动尚未开始的自动动作，
    // 保持各段间隔、飞行时长和技能次序，手动扣费秒仍由费用回放决定。
    function resumeAfterStun(i, time, until, previous) {
      if (until <= time + EPS) return
      if (opt.resumeAfterStun === false) {
        tell(i, '眩晕期间跳过动作，已关闭受控后的自动动作顺延。')
        return
      }
      const tr = basicFlags[i]
      const timed = tr.kind === 'interval' && tr.anchor !== 'ex'
      const recount = tr.kind === 'attacks' || tr.kind === 'ammo' || (timed && !byKind[i].ns && tr.every > 0)
      if (
        recount &&
        replay.rows?.some((r) => r?.actor === i && r.valid !== false && r.t >= time - EPS && r.t < until - EPS)
      ) {
        // 被禁用的 EX 不能继续占用待机动作。保留原 EX 事件，以便按行标记受阻。
        rebuildAutomatic(i, time)
        tell(i, '受控期间无法起手的 EX 不占用后续自动动作，动作恢复时点按估计。')
      }
      let ready = Infinity,
        anchor = Infinity
      for (let k = cursor; k < list.length; k++) {
        const ev = list[k]
        if (ev.actor !== i) continue
        if (ev.kind === 'start') {
          if (ev.source === 'ex' || (!recount && timed && ev.source === 'ns' && ev.t >= until - EPS)) {
            if (ev.t >= until - EPS) {
              anchor = ev.t
              break
            }
            continue
          }
          ready = Math.min(ready, ev.t)
        } else if (ev.kind === 'reload' && ev.t >= time - EPS) {
          ready = Math.min(ready, Math.max(ev.start, time, previous))
        }
      }
      if (ready >= until - EPS) return
      const delay = until - ready
      tell(i, '受控时待执行的普攻、普通技能和换弹顺延至恢复，起手间隔与剩余换弹时间采用估计。')
      if (detail)
        events.push({
          kind: 'resume',
          t: time,
          actor: i,
          target: i,
          label: names[i] + ' · 自动动作顺延 ' + delay.toFixed(2) + ' 秒',
          delay,
          until,
        })
      if (recount) {
        if (!memory[i].pauses) memory[i].pauses = []
        memory[i].pauses.push({ from: ready, delay })
        rebuildAutomatic(i, time)
        return
      }
      let write = cursor
      let overlap = false
      const next = list.slice(cursor)
      for (const ev of next) {
        const source = ev.kind === 'start' ? ev.source : ev.kind
        const reload = source === 'reload' || source === 'loading'
        const auto = source === 'aa' || source === 'ns'
        const begin = ev.start ?? ev.t
        if (ev.actor !== i || (!reload && !auto) || begin >= anchor - EPS || (begin < time - EPS && !reload)) {
          list[write++] = ev
          continue
        }
        // 已在进行的换弹保留剩余耗时，尚未开始的换弹整段顺延。
        const after = begin + delay
        const commit = (ev.commit ?? ev.t) + delay
        if (after >= anchor - EPS || commit >= anchor - EPS) {
          overlap = true
          continue
        }
        ev.t += delay
        ev.start = after
        if (ev.commit != null) ev.commit += delay
        if (ev.t <= end + EPS) list[write++] = ev
      }
      list.length = write
      // 只重排未来。已发生的事件不参与排序，否则与控制同时的起手可能被取两次。
      sortFuture()
      if (overlap)
        tell(i, '顺延与下一次 EX 或普通技能重叠，未发射的段按打断处理。后续弹药和普攻计数可能有偏差。')
    }
    function execute(e) {
      const i = e.actor
      if (e.kind === 'clock') {
        for (let j = 0; j < 6; j++) {
          if (alive(j) && foe.stuns?.[j] > Math.max(stunUntil[j], e.t) + EPS) {
            const last = stuns[j].at(-1)
            const until = Math.min(foe.stuns[j], end)
            if (last && e.t <= last.end + EPS) last.end = until
            else if (e.t + EPS < until) stuns[j].push({ start: e.t, end: until })
            stopCasting(j, e.t, '眩晕中断 EX。')
            if (skills[j]?.rule?.cancelOnCC && memory[j].formUntil > e.t + EPS) {
              memory[j].formCancelled = true
              memory[j].formUntil = e.t
              for (const rec of active[j].values())
                if (rec.actor === j && rec.source === 'ss' && flags[j].kind === 'form') drop(rec, e.t, '被控制')
              tell(j, '受控解除架势，解除后的普攻恢复时间尚未实测。')
            }
            resumeAfterStun(j, e.t, foe.stuns[j], stunUntil[j])
            stunUntil[j] = foe.stuns[j]
            if (flags[j].key === 'cc') proc(j, e.t)
            if (flags[j].key === 'noCC') {
              for (const rec of active[j].values())
                if (rec.actor === j && rec.source === 'ss') drop(rec, e.t, '被控制')
              push({ kind: 'recover', actor: j, t: stunUntil[j] })
            }
          }
        }
        return
      }
      if (e.kind === 'expire') return drop(e.rec, e.t, '到期')
      if (e.kind === 'linked') return releaseLinked(e.t, e.suitcase)
      if (e.kind === 'release') {
        if (e.accumulator === accumulator && accumulator) {
          const { total, limit, rate } = accumulator
          accumulator = null
          const stored = Math.floor(Math.min(total * rate, limit))
          const released = damageApi.release(stats[i], foe, stored, {
            a: values[i],
            d: values[6],
            terrain: foe.terrain ?? plan.terrain,
            bullet: e.fx.BulletType ?? props[i].BulletType,
            exTaken: foe.exTaken ?? 1,
          })
          applyDamage(e, released)
        }
        return
      }
      if (e.periodic) {
        if (active[e.target < 0 ? 6 : e.target].get(e.rec.key) !== e.rec) return
        if (e.kind === 'dot') strike(e)
        else restore(e, e.target, false)
        return
      }
      if (e.kind === 'start') return start(e)
      if (e.kind === 'ex' && (replay.rows?.[e.i]?.valid === false || blockedCasts.includes(e.i))) return
      if (
        (e.kind === 'ex' || e.kind === 'ns' || e.kind === 'aa') &&
        stunUntil[i] > (e.start ?? e.t) + EPS &&
        cutByStun(e)
      ) {
        if (e.kind === 'ex') interrupt(e, '眩晕中断 EX。')
        return
      }
      if (!alive(i)) {
        if (e.fx?.Type === 'Damage' && e.commit != null && e.commit + EPS < states[i]?.deadAt) strike(e)
        else if (e.kind === 'ex' && !blockedCasts.includes(e.i)) interrupt(e, '退场中断 EX。')
        return
      }
      if (e.kind === 'pulse') return proc(i, e.t)
      if (e.kind === 'charge') return charge(i, e.t)
      if (e.kind === 'shun') {
        if (e.rev === memory[i].delayedSerial) proc(i, e.t, { value: sub[i].Effects[0].Value[1] })
        return
      }
      if (e.kind === 'sneak') {
        if (memory[i].sneak <= e.t + EPS) proc(i, e.t)
        return
      }
      if (e.kind === 'recover' && e.t >= stunUntil[i] - EPS) return proc(i, e.t)
      if (e.kind === 'loading') {
        if (foe.stuns?.[i] > e.t + EPS) return
        return proc(i, e.t, { forDuration: e.duration })
      }
      if (e.kind === 'reload') {
        if (foe.stuns?.[i] > e.t + EPS) return
        if (detail)
          events.push({ t: e.t, kind: 'reload', actor: i, target: i, label: names[i] + ' · 换弹完成' })
        return reactive(i, 'reload', e.t)
      }
      effect(e)
    }
    function interrupt(e, reason, at = e.t) {
      if (interruptedCasts.includes(e.i)) return
      interruptedCasts.push(e.i)
      tell(e.actor, reason)
      if (detail)
        events.push({ t: at, kind: 'interrupt', actor: e.actor, target: e.target, i: e.i, label: reason })
    }
    // 拆分友方动作、伤害、敌方随机流。延长计划时，未来动作的抽签不影响已发生的命中。
    const schedule = actionSchedule(plan, replay)
    const list = schedule.events
    let cursor = 0
    if (detail) {
      // 表内某些持续区域未给出起始偏移，落点或复数覆盖须另核。
      for (const e of list) {
        if (e.fx?.ZoneDuration || e.fx?.HitFrames)
          tell(e.actor, '持续区域按动作表已有落点计算，跳数、停留和重叠尚需实测。')
      }
    }
    let bombs = null
    if (sample && team.some((m) => m?.id === 10063)) {
      bombs = new Map()
      for (const e of list) if (e.kind === 'ex' && team[e.actor]?.id === 10063) bombs.set(e.serial, e.effect)
    }
    for (const msg of schedule.warnings || []) warnings.add(msg)
    for (const ev of plan.boss?.events || []) push({ t: ev.time, kind: 'clock' })
    list.sort(calendar)
    open()
    foe = boss.advance(0)
    if (!stopped && foe.stunUntil > EPS) execute({ kind: 'clock', t: 0 })
    while (!stopped) {
      const next = boss.nextTime?.() ?? Infinity
      const fromList =
        !queue.length || (cursor < list.length && calendar(list[cursor], queue[queue.length - 1]) <= 0)
      let e = fromList ? list[cursor] : queue[queue.length - 1]
      if (next > t + EPS && next <= end + EPS && (!e || next < e.t - EPS || (next <= e.t && rank(e) > 0))) {
        e = { kind: 'clock', t: next }
      } else if (fromList) cursor++
      else queue.pop()
      if (!e || e.t > end + EPS) break
      if (e.kind === 'expire') {
        drop(e.rec, e.t, '到期')
        continue
      }
      if (e.t > t) {
        if (goalHP == null && e.t > goal + EPS) goalHP = foe.hp
        t = e.t
        foe = boss.advance(t)
        checkUnit(t)
        if (!stopped && e.kind !== 'clock' && foe.stunUntil > t + EPS) execute({ kind: 'clock', t })
      }
      if (!stopped) execute(e)
    }
    if (!stopped) {
      foe = boss.advance(end)
      checkUnit(end)
    }
    if (goalHP == null) goalHP = foe.hp
    if (wipe != null)
      for (const [i, row] of (replay.rows || []).entries()) {
        if (row?.t != null && row.t >= wipe - EPS && row.valid !== false && !blockedCasts.includes(i))
          blockedCasts.push(i)
      }
    for (const msg of boss.warnings || []) warnings.add(msg)
    if (detail) {
      events.sort((a, b) => a.t - b.t)
      const stop = kill ?? wipe ?? end
      for (const span of spans) span.end = Math.min(span.end, stop)
    }
    const valid =
      !blockedCasts.length && !replay.errors?.length && !replay.rows?.some((r) => !r || r.valid === false)
    return {
      kill,
      damage,
      hp: foe.hp,
      totals,
      goalHP,
      goalDamage: startHP - goalHP,
      events,
      spans,
      warnings: [...warnings],
      students: states,
      deadAt: states.map((s) => s?.deadAt ?? null),
      stuns,
      blockedCasts,
      interruptedCasts,
      valid,
      mode,
      seed,
      shieldDamage,
      support: { ...support },
      wipe,
      maxHP: startHP,
      counts: byKind,
      phase: foe.phase,
      groggy: foe.groggy,
    }
  }
  const firstUse = new WeakMap()
  function cached(plan, data) {
    const sig = JSON.stringify(plan.team)
    const old = firstUse.get(data)
    if (
      old &&
      old.sig === sig &&
      old.raw === data.skills &&
      old.panels === data.stats &&
      old.catalog === data.students
    )
      return old.info
    const info = prepare(plan, data)
    firstUse.set(data, { sig, info, raw: data.skills, panels: data.stats, catalog: data.students })
    return info
  }
  function simulate(plan, replay, data = root.BAData, options = {}) {
    return run(plan, replay, data, options, cached(plan, data))
  }
  function compile(plan, data = root.BAData, options = {}) {
    const info = cached(plan, data)
    return (replay, settings, candidate = plan) =>
      run(candidate, replay, data, settings ? { ...options, ...settings } : options, info)
  }
  const api = { simulate, compile }
  root.BACombat = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
