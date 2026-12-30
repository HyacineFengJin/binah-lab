;(function (root) {
  'use strict'
  // 数值字典保持原表单位。只有 opt.* 与输出乘区使用日常倍数。
  const D = 10000
  const empty = Object.freeze(Object.create(null))
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
  const positive = v => Number.isFinite(v) ? Math.max(0, v) : 0
  function units(v) {
    const u = positive(v) * D, near = Math.round(u)
    // 0.29 * 10000 在浮点下可能略偏。允许传非万分位的自定义等分。
    return Math.abs(u - near) < 1e-8 ? near : u
  }
  const product = (v, rate) => rate === D ? v : Math.floor(v * rate / D)
  function stat(base, add = 0, ratio = 0, outer = 0) {
    const inside = Math.round((base + add) * Math.max(2000, D + ratio) / D)
    return Math.max(0, inside + outer)
  }
  function major(panel, base, gear, bonus, add, ratio, outer) {
    const pct = Math.round((gear || 0) * D)
    const flat = base ?? Math.round((panel || 0) * D / (D + pct))
    return stat(flat + (bonus || 0), add, pct + (ratio || 0), outer)
  }
  function support(specials = []) {
    const out = {attack: 0, hp: 0, def: 0, heal: 0}
    for (const p of specials) {
      if (!p) continue
      out.attack += Math.floor(positive(p.attack) / 10)
      out.hp += Math.floor(positive(p.hp) / 10)
      out.def += Math.floor(positive(p.def) / 20)
      out.heal += Math.floor(positive(p.heal) / 20)
    }
    return out
  }
  function attack(p, opt = empty) {
    const a = opt.a || empty
    return major(p.attack, p.baseAttack, p.gearAttack, opt.support?.attack,
      a.AttackPower_Base, a.AttackPower_Coefficient, a.AttackPower_BaseOuter)
  }
  function maxHP(p, opt = empty) {
    const a = opt.a || empty
    return major(p.hp, p.baseHP ?? p.baseHp, p.gearHP ?? p.gearHp, opt.support?.hp,
      a.MaxHP_Base, a.MaxHP_Coefficient, a.MaxHP_BaseOuter)
  }
  function defense(p, a, support) {
    return major(p.def, p.baseDef, p.gearDef, support?.def,
      a.DefensePower_Base, a.DefensePower_Coefficient, a.DefensePower_BaseOuter)
  }
  function healingPower(p, opt) {
    const a = opt.a || empty
    return major(p.heal, p.baseHeal, p.gearHeal, opt.support?.heal,
      a.HealPower_Base, a.HealPower_Coefficient, a.HealPower_BaseOuter)
  }
  function shield(caster, target, opt = empty) {
    const v = product(healingPower(caster, opt), units(opt.scale ?? 1))
    return product(product(v, units(opt.hpScale ?? 1)), units(opt.extra ?? 1))
  }
  function heal(caster, target, opt = empty) {
    const d = opt.d || empty
    const receive = stat(target?.healReceived ?? D, d.HealEffectivenessRate_Base, d.HealEffectivenessRate_Coefficient)
    const amount = product(shield(caster, target, opt), caster.healRate ?? D)
    return product(amount, receive)
  }

  // HP 根据每次命中前的值更新，截断到万分位。超量回复不超过满血倍率。
  function hpScale(mod, current, max) {
    if (!mod || !(max > 0) || !Number.isFinite(current)) return 1
    const x = clamp(Math.floor(current * D / max), 1, D)
    const min = mod.MinHpRate ?? 0, top = mod.MaxHpRate ?? D
    const l = mod.MultiplierMin ?? 1, h = mod.MultiplierMax ?? 1
    if (x <= min) return l
    if (x >= top) return h
    return l + (h - l) * (x - min) / (top - min)
  }

  // 行与列均取目录中的英文标识。中立与未录入的组合默认为 1。
  const columns = {LightArmor: 0, HeavyArmor: 1, Unarmed: 2, ElasticArmor: 3, CompositeArmor: 4}
  const chart = {
    Explosion: [2, 1, 0.5, 0.5, 1],
    Pierce: [0.5, 2, 1, 1, 1],
    Mystic: [1, 0.5, 2, 1, 0.5],
    Sonic: [1, 0.5, 1.5, 2, 0.5],
    Corrosive: [0.5, 1.5, 1, 1, 2]
  }
  function typeRate(bullet, armor) {
    if (armor === 'Structure') return 0.5
    const row = chart[bullet], col = columns[armor]
    return Array.isArray(row) && Number.isInteger(col) ? row[col] : 1
  }
  function affinity(p, terrain) {
    const v = typeof terrain === 'number' ? terrain : p.terrain?.[terrain]
    return Number.isFinite(v) ? Math.max(0, v) : 1
  }
  function levelFactor(p, target) {
    if (!(p.level > 0 && target.level > 0)) return D
    return D - 200 * clamp(target.level - p.level, 0, 30)
  }
  function typeUnits(p, a, bullet, rate) {
    if (rate !== 2) return rate * D
    const increase = a['Enhance' + bullet + 'Rate_Base'] || 0
    const ratio = a['Enhance' + bullet + 'Rate_Coefficient'] || 0
    return stat(2 * D + (p.enhance || 0), increase, ratio)
  }
  // 若藻等的标记落地时锁定攻击上限。累计原值封顶后，释放时另算当刻状态。
  function accumulateBase(p, opt = empty) {
    return product(attack(p, opt), units(opt.scale ?? 1))
  }
  function release(p, target, stored, opt = empty) {
    const bullet = opt.bullet || p.bullet
    const a = opt.a || empty, base = typeRate(bullet, target.armor)
    let v = product(Math.floor(positive(stored)), levelFactor(p, target))
    v = product(v, typeUnits(p, a, bullet, base))
    if (base === 2) v = product(v, Math.max(0, D - (opt.d?.ReduceWeakDamagedRate_Base || 0)))
    v = product(v, units(affinity(p, opt.terrain)))
    v = product(v, Math.max(0, D + (a.EnhanceExDamageRate_Base || 0)))
    return reduce(product(v, units(opt.exTaken ?? 1)))
  }
  function accumulateLimit(p, target, opt = empty) {
    return release(p, target, accumulateBase(p, opt), opt)
  }

  // 2025 年 1 月后单次高额伤害按超额分段折算。末两段边界为社区估计，见说明。
  const START = 4000000, WIDTH = 2248000, LIMIT = 10969999
  const slopes = [8000, 6500, 5000, 4000, 3000, 2250, 1500, 750]
  function capValue(n) {
    if (n <= START) return n
    let v = START * D
    for (let i = 0; i < slopes.length; i++) {
      const excess = n - START - i * WIDTH
      if (excess <= 0) break
      v += slopes[i] * (i === slopes.length - 1 ? excess : Math.min(excess, WIDTH))
    }
    return Math.min(LIMIT, v / D)
  }
  function reduce(n) {
    return Math.floor(capValue(positive(n)))
  }
  // 期望模式只在每个命中/会心分支内近似均匀。跨越衰减阈值要分段积分。
  function mean(lo, hi) {
    if (hi <= START) return (lo + hi) / 2
    if (hi === lo) return reduce(hi)
    let x = lo, v = capValue(lo), area = 0
    for (let i = 0; i <= slopes.length && x < hi && v < LIMIT; i++) {
      const edge = i === slopes.length ? START + 7 * WIDTH + 2264000 - D / 750 : START + i * WIDTH
      if (x >= edge) continue
      const y = Math.min(hi, edge), w = capValue(y)
      area += (y - x) * (v + w) / 2
      x = y
      v = w
    }
    return (area + (hi - x) * LIMIT) / (hi - lo)
  }

  function hit(p, target, opt = empty) {
    const a = opt.a || empty, d = opt.d || empty
    const atk = opt.sourceStat === 'DefensePower'
      ? defense(p, a, opt.support) : attack(p, opt)
    const baseDef = defense(target, d, opt.targetSupport)
    const pen = stat(p.pen || 0, a.DefensePenetration_Base, a.DefensePenetration_Coefficient)
    const def = Math.max(0, baseDef - pen) * units(1 - clamp(opt.ignoreDef || 0, 0, 1)) / D
    // 录像的尾击与额外普攻可检验万分位舍入。保留连续公式供复核。
    const guard = D + 6 * def
    const defRate = opt.exactDefense ? D * D / guard : Math.floor(D * D / guard)
    const acc = stat(p.accuracy || 0, a.AccuracyPoint_Base, a.AccuracyPoint_Coefficient)
    const evade = stat(target.evade || 0, d.DodgePoint_Base, d.DodgePoint_Coefficient)
    const hitRate = opt.sureHit ? 1 : 2000 / (2000 + 3 * Math.max(0, evade - acc))
    let crit
    if (opt.crit === 'always' || opt.crit === 'Always') crit = 1
    else if (opt.crit === 'never' || opt.crit === 'Never') crit = 0
    else {
      const points = stat(p.crit || 0, a.CriticalPoint_Base, a.CriticalPoint_Coefficient, a.CriticalPoint_BaseOuter)
      const resist = stat(target.critRes || 0, d.CriticalChanceResistPoint_Base, d.CriticalChanceResistPoint_Coefficient)
      const diff = 3 * Math.max(0, points - resist)
      crit = diff / (diff + 2000)
    }
    const critDmg = stat(p.critDmg ?? 20000, a.CriticalDamageRate_Base, a.CriticalDamageRate_Coefficient)
    const critRes = stat(target.critDmgRes || 0, d.CriticalDamageResistRate_Base, d.CriticalDamageResistRate_Coefficient)
    const cm = Math.max(D, critDmg - critRes)
    const stability = stat(p.stability || 0, a.StabilityPoint_Base, a.StabilityPoint_Coefficient)
    const rate = stat(p.stabilityRate ?? 2000, a.StabilityRate_Base, a.StabilityRate_Coefficient)
    const low = opt.applyStability === false || (p.stability == null && p.stabilityRate == null)
      ? 1 : clamp(stability / (stability + 1000) + rate / D, 0, 1)

    const bullet = opt.bullet || p.bullet
    const base = typeRate(bullet, target.armor)
    const type = typeUnits(p, a, bullet, base)
    const weak = base === 2 ? Math.max(0, D - (d.ReduceWeakDamagedRate_Base || 0)) : D
    const terrain = units(affinity(p, opt.terrain)), level = levelFactor(p, target)
    const scale = units(opt.scale ?? 1), hp = units(opt.hpScale ?? 1)
    const weight = units(opt.weight ?? 1), extra = units(opt.extra ?? 1)
    const scaled = product(atk, scale), initial = product(scaled, hp)
    // 每一组各算施伤与受伤，先定值后系数，同组相减。A、B 两组之间依次截断。
    // 关卡的减伤或易伤先纳入 A 组，再做单段衰减。受伤项可为负数。
    const bossScaled = Number.isFinite(target.bossRatio)
    const baseTaken = D + (d.DamagedRatio_Base || 0) + (bossScaled ? D - target.bossRatio : 0)
    const taken = Math.round(baseTaken * (D + (d.DamagedRatio_Coefficient || 0)) / D)
    const groupA = Math.max(0, D + stat(D, a.DamageRatio_Base, a.DamageRatio_Coefficient) - taken)
    const groupB = Math.max(1, D + stat(D, a.DamageRatio2_Base, a.DamageRatio2_Coefficient)
      - stat(D, d.DamagedRatio2_Base, d.DamagedRatio2_Coefficient))
    const skill = opt.source === 'ex'
      ? Math.max(0, D + (a.EnhanceExDamageRate_Base || 0))
      : Math.max(0, D + (a.EnhanceBasicsDamageRate_Base || 0))

    function beforeCrit(roll) {
      let v = Math.floor(initial * roll)
      v = product(v, level)
      v = product(v, type)
      v = product(v, weak)
      v = product(v, terrain)
      return opt.exactDefense ? Math.floor(v * D / guard) : product(v, defRate)
    }
    function afterCrit(v, isCrit) {
      if (isCrit) v = product(v, cm)
      v = product(v, weight)
      v = product(v, groupA)
      v = product(v, groupB)
      v = product(v, skill)
      if (opt.source === 'ex' && opt.exTaken != null) v = product(v, units(opt.exTaken))
      return product(v, extra)
    }

    const sample = opt.mode === 'sample'
    const detail = opt.detail !== false
    let landed, critical, roll, raw, preCap, min, max, reduced
    if (!sample || detail) {
      const left = beforeCrit(low), right = low === 1 ? left : beforeCrit(1)
      const lo = afterCrit(left, crit === 1), hi = afterCrit(right, crit !== 0)
      min = reduce(lo)
      max = reduce(hi)
      reduced = hi > START
      if (!sample) {
        if (crit === 1 || crit === 0 || cm === D) {
          raw = hitRate * mean(lo, hi)
        } else {
          const normal = mean(lo, afterCrit(right, false))
          const special = mean(afterCrit(left, true), hi)
          raw = hitRate * (normal + (special - normal) * crit)
        }
      }
    }
    if (sample) {
      // 固定消耗三次抽样。调试输出、必暴、未命中均不会改变下一段的随机序列。
      const random = opt.rng || Math.random
      landed = random() < hitRate
      const test = random()
      critical = landed && test < crit
      roll = low + (1 - low) * random()
      preCap = landed ? afterCrit(beforeCrit(roll), critical) : 0
      raw = reduce(preCap)
    }
    const damage = Math.floor(raw)
    if (!detail) return {damage, raw, hit: hitRate, crit, landed, critical, roll, bossScaled}
    return {
      damage, raw, hit: hitRate, crit, landed, critical, roll, min, max, preCap, reduced, bossScaled,
      atk, baseDef, def, pen, acc, evade, low, cm: cm / D,
      scaled, initial, type: type / D, level: level / D, terrain: terrain / D,
      amp: groupB / D, received: groupA / D, skill: skill / D, weak: weak / D,
      scale: scale / D, weight: weight / D, hpScale: hp / D, extra: extra / D,
      defense: defRate / D
    }
  }
  const api = {attack, maxHP, support, heal, shield, hpScale, typeRate, reduce, accumulateBase, release, accumulateLimit, hit}
  root.BADamage = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
