;(function(root){
  'use strict'

  // BEGIN GENERATED EQUIPMENT
  const EQUIPMENT = {
    Badge: [null,{"hp":800},{"hp":1300},{"hp":1800},{"hp":2500,"healReceived":1000},{"hp":4500,"healReceived":2000,"hpRate":1000},{"hp":6500,"healReceived":3000,"hpRate":1800},{"hp":9500,"healReceived":3200,"hpRate":2200,"evade":400},{"hp":12000,"healReceived":3400,"hpRate":2400,"evade":450},{"hp":14000,"healReceived":3500,"hpRate":2500,"evade":450},{"hp":16000,"healReceived":3500,"hpRate":2500,"evade":450}],
    Bag: [null,{"hp":600},{"hp":975},{"hp":1350},{"hp":1875,"def":1000},{"hp":3500,"def":1100},{"hp":5500,"def":1200},{"hp":7500,"def":1300},{"hp":9500,"def":1400},{"hp":12000,"def":1600,"hpRate":500},{"hp":14000,"def":1700,"hpRate":500}],
    Charm: [null,{"critRes":80},{"critRes":130},{"critRes":180},{"critRes":250,"critDmgRes":1000},{"critRes":280,"critDmgRes":1500,"crit":120},{"critRes":320,"critDmgRes":1800,"crit":150},{"critRes":360,"critDmgRes":2100,"crit":180},{"critRes":380,"critDmgRes":2400,"crit":200},{"critRes":400,"critDmgRes":2700,"crit":250},{"critRes":420,"critDmgRes":3000,"crit":300}],
    Gloves: [null,{"attackRate":640},{"attackRate":1040},{"attackRate":1440},{"attackRate":2000,"crit":70},{"attackRate":2500,"crit":200},{"attackRate":3000,"crit":300,"accuracy":30},{"attackRate":3500,"crit":350,"accuracy":200},{"attackRate":4000,"crit":370,"accuracy":220},{"attackRate":4600,"crit":450,"accuracy":220},{"attackRate":5000,"crit":500,"accuracy":220}],
    Hairpin: [null,{"hp":400},{"hp":650},{"hp":900},{"hp":1250,"ccResRate":1000},{"hp":3000,"ccResRate":2000},{"hp":4500,"ccResRate":2400},{"hp":6500,"ccResRate":2800},{"hp":8500,"ccResRate":3200},{"hp":11000,"ccResRate":3400,"crit":150},{"hp":13000,"ccResRate":3600,"crit":150}],
    Hat: [null,{"attackRate":800},{"attackRate":1300},{"attackRate":1800},{"attackRate":2500,"critDmg":800},{"attackRate":3000,"critDmg":1200},{"attackRate":3500,"critDmg":1600},{"attackRate":4000,"critDmg":1800},{"attackRate":4500,"critDmg":2000},{"attackRate":4800,"critDmg":2000},{"attackRate":5000,"critDmg":2000}],
    Necklace: [null,{"healPowerRate":800,"ccPowerRate":800},{"healPowerRate":1300,"ccPowerRate":1300},{"healPowerRate":1800,"ccPowerRate":1800},{"healPowerRate":2500,"ccPowerRate":2500},{"healPowerRate":2800,"ccPowerRate":2800,"attackRate":400},{"healPowerRate":3200,"ccPowerRate":3200,"attackRate":600},{"healPowerRate":3500,"ccPowerRate":3500,"attackRate":800},{"healPowerRate":3800,"ccPowerRate":3800,"attackRate":1000},{"healPowerRate":4000,"ccPowerRate":3800,"attackRate":1400},{"healPowerRate":4200,"ccPowerRate":3800,"attackRate":1800}],
    Shoes: [null,{"attackRate":400},{"attackRate":650},{"attackRate":900},{"attackRate":1250,"hpRate":600},{"attackRate":2000,"hpRate":900},{"attackRate":2500,"hpRate":1200},{"attackRate":3000,"hpRate":1350},{"attackRate":3500,"hpRate":1500},{"attackRate":4200,"hpRate":1750},{"attackRate":4600,"hpRate":2000}],
    Watch: [null,{"crit":80},{"crit":130},{"crit":180},{"crit":250,"critDmg":1000},{"crit":280,"critDmg":1500,"hpRate":500},{"crit":320,"critDmg":1800,"hpRate":700},{"crit":360,"critDmg":2100,"hpRate":900},{"crit":400,"critDmg":2400,"hpRate":1100},{"crit":440,"critDmg":2500,"hpRate":1300},{"crit":480,"critDmg":2600,"hpRate":1500}]
  }
  // END GENERATED EQUIPMENT

  // In the lookup tables, amounts are integers and percentages are basis points.
  const BP = 10000
  const FIELDS = ['hp', 'attack', 'def', 'heal']
  const LABEL = ['体力', '攻击', '防御', '治疗']
  const BASE = ['baseHp', 'baseAttack', 'baseDef', 'baseHeal']
  const RATES = ['hpRate', 'attackRate', 'defRate', 'healPowerRate']
  const GEAR = ['gearHp', 'gearAttack', 'gearDef', 'gearHeal']
  const STAR_BONUS = [
    [0, 0, 500, 1200, 2100, 3500],
    [0, 0, 1000, 2200, 3600, 5300],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 750, 1750, 2950, 4450]
  ]
  const WEAPON_SLOT = [0, 1, -1, 2]
  const CAP = [0, 30, 40, 50, 60]
  const BOND_CAP = [0, 10, 10, 20, 30, 100]
  const BOND_BREAKS = [1, 5, 10, 15, 20, 30, 40, 50]
  const SLOT_UNLOCK = [1, 15, 35]
  const ZONES = ['urban', 'outdoor', 'indoor']
  const EMPTY = {
    stars: 1, weapon: [], base: [], gear: [], alts: [], favor: {}, grade: [2, 2, 2],
    accuracy: 0, evade: 0, crit: 0, critDmg: 20000, stability: 0,
    range: 0, sight: 0, ammo: 1, ammoCost: 1, weaponType: '', cover: false, position: '', size: '',
    regen: 700, armor: 'Normal', bullet: 'Normal'
  }

  function integer(value, fallback, low, high) {
    if (value == null || value === '') return fallback
    const n = typeof value === 'string' ? Number(value) : value
    return Number.isFinite(n) ? Math.min(high, Math.max(low, Math.trunc(n))) : fallback
  }

  function levelValue(pair, level, fullPrecision) {
    if (!pair || !level) return 0
    const delta = pair[1] - pair[0]
    if (fullPrecision) return pair[0] + Math.round(delta * (level - 1) / 99)
    const scale = Math.round(BP * (level - 1) / 99)
    return pair[0] + Math.round(delta * scale / BP)
  }

  function withRate(value, rate) {
    return Math.round(value * (BP + (rate || 0)) / BP)
  }

  function bondValue(values, rank) {
    if (!values || rank < 2) return 0
    let value = 0
    for (let n = 0; n < 7 && rank > BOND_BREAKS[n]; n++) {
      value += values[n] * (Math.min(rank, BOND_BREAKS[n + 1]) - BOND_BREAKS[n])
    }
    return value
  }

  function addGear(sums, attrs) {
    if (!attrs) return
    for (const key of Object.keys(attrs)) sums[key] = (sums[key] || 0) + attrs[key]
  }

  function weaponConfig(member, stars, warnings) {
    const chosen = integer(member.weaponStars, null, 0, 4)
    const level = integer(member.weapon, chosen == null ? 50 : CAP[chosen], 0, 60)
    if (stars < 5) {
      if ((member.weapon > 0 || chosen > 0) && level) warnings.push('未到五星，专武未计入。')
      return [0, 0]
    }
    if (!level) return [0, 0]
    const rank = chosen == null ? (level <= 30 ? 1 : level <= 40 ? 2 : level <= 50 ? 3 : 4) : chosen
    if (level > CAP[rank]) warnings.push('专武已按星级上限调整为 ' + CAP[rank] + ' 级。')
    return [Math.min(level, CAP[rank]), rank]
  }

  function getAlternates(member, row, table, warnings) {
    const altMap = member.altBonds && typeof member.altBonds === 'object' ? member.altBonds : null
    const single = integer(member.altBond, 0, 0, 100)
    const alts = {}
    if (!single && !altMap) return alts
    if (member.borrowed === true) {
      if (single > 1 || (altMap && Object.values(altMap).some(n => n > 1))) {
        warnings.push('借入学生不计其他换装的羁绊。')
      }
      return alts
    }
    const accepted = []
    for (let i = 0; i < row.alts.length; i++) {
      const id = row.alts[i]
      const alt = table[id]
      if (!alt) continue
      accepted.push(id)
      let rank = altMap && altMap[id]
      // A switchable style shares its bond with the corresponding other stance.
      if (alt.linked) {
        accepted.push(alt.linked)
        if (rank == null && altMap) rank = altMap[alt.linked]
      }
      rank = integer(rank, i === 0 ? single : 0, 0, 100)
      if (rank) alts[id] = rank
    }
    if ((single > 1 && !row.alts.length) || (altMap && Object.keys(altMap).some(k => !accepted.includes(Number(k))))) {
      warnings.push('已忽略不属于该学生的换装羁绊。')
    }
    return alts
  }

  function compute(member, data, explain) {
    member = member || {}
    const id = integer(member.id, 0, -2147483647, 2147483647)
    const table = (data && data.stats) || data || {}
    const candidate = table[id]
    const row = candidate && candidate.favor && Array.isArray(candidate.base) ? candidate : EMPTY
    const known = row !== EMPTY
    const warnings = []
    if (!known) warnings.push('没有该学生的属性表，四项面板采用手填值，其他属性仅占位。')
    const level = integer(member.level, 85, 1, 100)
    if (level > 90) warnings.push('资料中学生上限为 90 级，当前使用表内端点推演。')
    const stars = integer(member.stars, 5, row.stars, 5)
    if (member.stars != null && member.stars < row.stars) {
      warnings.push('星级已调整为该学生的初始 ' + row.stars + ' 星。')
    }
    const [weapon, weaponStars] = known ? weaponConfig(member, stars, warnings) : [0, 0]
    if (row.growth && weapon > 0 && weapon !== 1 && !CAP.includes(weapon)) {
      warnings.push('专武采用特殊成长表，当前等级按公开算法插值，未逐级实测。')
    }
    const bond = integer(member.bond, Math.min(20, BOND_CAP[stars]), 1, BOND_CAP[stars])
    if (member.bond > BOND_CAP[stars]) warnings.push('羁绊按当前星级上限 ' + bond + ' 计算。')
    const altBonds = getAlternates(member, row, table, warnings)
    const otherIds = Object.keys(altBonds)
    const gear = []
    const sums = {}
    for (let slot = 0; slot < 3; slot++) {
      const tiers = EQUIPMENT[row.gear[slot]]
      const requested = member.gear && member.gear[slot]
      const available = tiers && level >= SLOT_UNLOCK[slot] ? tiers.length - 1 : 0
      const tier = integer(requested, Math.min(7, available), 0, available)
      gear.push(tier)
      if (tier) addGear(sums, tiers[tier])
      if (requested > available && known) {
        warnings.push('第 ' + (slot + 1) + ' 格装备' + (available ? '最高有 T' + available + ' 的资料，已按此计算。'
          : '需 ' + SLOT_UNLOCK[slot] + ' 级解锁，未计入。'))
      }
    }
    const maxItem = !row.item || bond < 15 ? 0 : bond < 20 ? 1 : 2
    const item = integer(member.item, 0, 0, maxItem)
    if (member.item > maxItem) warnings.push(row.item ? '爱用品需羁绊 15 / 20，当前按 T' + item + ' 计算。'
      : '资料中没有该学生的爱用品，未计入。')
    if (item) addGear(sums, row.item)
    const canUnlock = known && stars === 5 && level >= 90
    const potential = [0, 0, 0]
    if (Array.isArray(member.potential)) {
      for (let i = 0; i < 3; i++) potential[i] = integer(member.potential[i], 0, 0, 25)
      if (!canUnlock && potential.some(Boolean)) {
        warnings.push('能力解放需 90 级且五星，未计入。')
        potential.fill(0)
      }
    }
    const grade = {}, terrain = {}
    for (let i = 0; i < ZONES.length; i++) {
      const zone = ZONES[i]
      const upgrade = weaponStars >= 3 && row.upgrade[0] === zone ? row.upgrade[1] : 0
      grade[zone] = Math.min(5, row.grade[i] + upgrade)
      terrain[zone] = (8 + grade[zone]) / 10
    }
    const slot = row.slot || (member.slot === 'special' ? 'special' : 'striker')
    const panel = {
      id, known, level, stars, weapon, weaponStars, bond, altBonds, gear, item, potential, slot,
      borrowed: member.borrowed === true, grade, terrain, warnings,
      bullet: row.bullet, armor: row.armor, weaponType: row.weaponType,
      position: row.position, size: row.size,
      range: row.range, sight: row.sight, cover: row.cover, ammo: row.ammo, ammoCost: row.ammoCost,
      regen: integer(member.regen, row.regen, 0, 100000),
      accuracy: row.accuracy + (sums.accuracy || 0), evade: row.evade + (sums.evade || 0),
      crit: row.crit + (sums.crit || 0), critDmg: row.critDmg + (sums.critDmg || 0),
      critRes: 100 + (sums.critRes || 0), critDmgRes: 5000 + (sums.critDmgRes || 0),
      stability: row.stability, stabilityRate: 2000,
      pen: levelValue(row.penetration, level) + (sums.pen || 0),
      attackSpeed: BP + (sums.attackSpeed || 0),
      healRate: BP + (sums.healRate || 0), healReceived: BP + (sums.healReceived || 0),
      ccPower: withRate(100 + (sums.ccPower || 0), sums.ccPowerRate),
      ccRes: withRate(100 + (sums.ccRes || 0), sums.ccResRate),
      enhance: (sums.enhance || 0) + (slot === 'striker' && weaponStars === 4 ? 1000 : 0),
      maxCostBonus: slot === 'special' && weaponStars === 4 ? 0.5 : 0
    }
    if (explain) panel.breakdown = {}
    for (let i = 0; i < FIELDS.length; i++) {
      const key = FIELDS[i]
      const initial = levelValue(row.base[i], level)
      const star = Math.ceil(initial * (BP + STAR_BONUS[i][stars]) / BP)
      const p = WEAPON_SLOT[i]
      const talent = p === -1 ? 0 : Math.round(initial * potential[p] / 500)
      const weaponFlat = p === -1 ? 0 : weapon === 60 && row.weapon60
        ? row.weapon60[p] : levelValue(row.weapon[p], weapon, !!row.growth)
      const own = bondValue(row.favor[key], bond)
      let other = 0
      for (const altId of otherIds) other += bondValue(table[altId].favor[key], altBonds[altId])
      const fixed = sums[key] || 0
      const rate = sums[RATES[i]] || 0
      const flat = star + talent + weaponFlat + own + other + fixed
      const total = withRate(flat, rate)
      let override = integer(member[key], null, 0, 2000000000)
      if ((i === 0 || i === 1) && override === 0) override = null
      const actual = override == null ? total : override
      // A hand-entered panel already includes percentage bonuses. Reconstruct the
      // nearest pre-percentage integer once, before support and in-battle buffs.
      const before = actual === total ? flat : Math.round(actual * BP / (BP + rate))
      if (withRate(before, rate) !== actual) {
        warnings.push('手填' + LABEL[i] + '无法按当前装备精确反推，战斗基础值取最接近的整数。')
      }
      panel[key] = actual
      panel[BASE[i]] = before
      panel[GEAR[i]] = rate / BP
      if (explain) panel.breakdown[key] = {
        initial, star, talent, weapon: weaponFlat, bond: own, alts: other,
        fixed, rate, flat, total, override, before, actual,
        // Diagnostic hypothesis for half-integer boundaries. Never used by calc.
        float32Total: Math.round(Math.fround(flat * Math.fround((BP + rate) / BP)))
      }
    }
    panel.baseHP = panel.baseHp
    panel.gearHP = panel.gearHp
    return panel
  }

  const api = {
    calc(member, data = root.BAData) { return compute(member, data, false) },
    explain(member, data = root.BAData) { return compute(member, data, true) }
  }
  root.BAStats = api
  if(typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
