// BA timeline sharing. No DOM, storage or network access.
;(function (root) {
  'use strict'

  const maxSteps = 240
  // Two eligible Special students may raise the team's cap to 11. The engine
  // validates whether each requested spend is reachable with the actual team.
  const maxTeamCost = 11
  const maxBytes = 256 * 1024
  const maxHash = 64 * 1024
  const limit = 2e9
  const fail = (message) => {
    throw new Error(message)
  }
  const invalid = () => fail('分享链接不完整或已损坏，请复制包含 #p= 的整个链接。')
  const tooBig = () => fail('这份方案超过分享链接上限，请改用 JSON 文件。')
  const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  const isIndex = (v, n) => Number.isInteger(v) && v >= 0 && v < n
  const defaults = {
    title: '未命名轴',
    stage: '自定义',
    duration: 180,
    terrain: 'outdoor',
    difficulty: 'INSANE',
    startCost: 0,
    rate: null,
    opening: 2,
    gap: 0.2,
    refill: 0.3,
    autoEffects: true,
  }
  const baseMember = {
    ex: 5,
    level: 85,
    stars: 5,
    weapon: 50,
    bond: 20,
    gear: [7, 7, 7],
    ns: 10,
    ps: 10,
    ss: 10,
    item: 0,
  }

  function number(v, lo, hi, label, integer = false) {
    if (!Number.isFinite(v) || v < lo || v > hi || (integer && !Number.isInteger(v))) {
      fail(label + '需要填写 ' + lo + ' 到 ' + hi + ' 之间的' + (integer ? '整数。' : '数字。'))
    }
    return v === 0 ? 0 : v
  }
  function text(v, max, label, multi = false) {
    if (typeof v !== 'string') fail(label + '应为文字。')
    if (v.length > max * 2 || Array.from(v).length > max) fail(label + '最多 ' + max + ' 字。')
    // Renderers still need to use textContent for all imported text.
    v = v
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    return multi ? v : v.replace(/[\n\t\u2028\u2029]/g, ' ').trim()
  }
  function identifier(v, label) {
    if (
      typeof v !== 'string' ||
      !/^[a-zA-Z0-9_.:-]{1,80}$/.test(v) ||
      Object.prototype.hasOwnProperty.call(Object.prototype, v) ||
      v === 'prototype'
    )
      fail(label + '无效。')
    return v
  }
  function list(v, max, label, parse) {
    if (!Array.isArray(v)) fail(label + '应为列表。')
    if (v.length > max) fail(label + '最多 ' + max + ' 项。')
    return Array.from({ length: v.length }, (_, i) => parse(own(v, i), i))
  }
  function choice(v, choices, label) {
    if (!choices.includes(v)) fail(label + '无效。')
    return v
  }
  function numbers(v, out, prefix, spec) {
    for (const [key, name, lo, hi, integer] of spec) {
      const x = own(v, key)
      if (x != null) out[key] = number(x, lo, hi, prefix + name, integer)
    }
  }

  const memberNumbers = [
    ['ex', 'EX 等级', 1, 5, true],
    ['cost', '费用', 0, 10],
    ['regen', '回费力', 0, 100000, true],
    ['level', '等级', 1, 100, true],
    ['stars', '星级', 1, 5, true],
    ['weapon', '专武等级', 0, 60, true],
    ['weaponStars', '专武星级', 0, 4, true],
    ['bond', '羁绊', 1, 100, true],
    ['altBond', '其他版本羁绊', 0, 100, true],
    ['ns', '普通技能等级', 1, 10, true],
    ['ps', '强化技能等级', 1, 10, true],
    ['ss', '子技能等级', 1, 10, true],
    ['item', '爱用品等级', 0, 2, true],
    ['attack', '攻击力', 1, limit, true],
    ['hp', '生命值', 1, limit, true],
    ['def', '防御力', 0, limit, true],
    ['heal', '治愈力', 0, limit, true],
  ]
  function member(v, i) {
    if (v == null) return null
    const label = '第 ' + (i + 1) + ' 个队员的'
    if (Number.isSafeInteger(v)) v = { id: v }
    if (!isObject(v)) fail(label + '格式无效。')
    const id = own(v, 'id')
    if (!Number.isSafeInteger(id) || id === 0) fail(label + '角色编号无效。')
    const m = { id, ...baseMember, gear: [...baseMember.gear] }
    numbers(v, m, label, memberNumbers)
    if (own(v, 'borrowed') != null) {
      if (typeof v.borrowed !== 'boolean') fail(label + '借用状态应为开关值。')
      m.borrowed = v.borrowed
    }
    if (own(v, 'cover') != null) {
      if (typeof v.cover !== 'boolean') fail(label + '掩体状态应为开关值。')
      m.cover = v.cover
    }
    if (own(v, 'altBonds') != null) {
      const bonds = v.altBonds
      if (!isObject(bonds)) fail(label + '其他版本羁绊需按角色编号填写。')
      const keys = Object.keys(bonds)
      if (keys.length > 64) fail(label + '其他版本羁绊最多 64 项。')
      m.altBonds = {}
      for (const [n, key] of keys.entries()) {
        const loc = label + '第 ' + (n + 1) + ' 项其他版本羁绊'
        if (!/^-?[1-9][0-9]{0,15}$/.test(key) || !Number.isSafeInteger(+key)) fail(loc + '角色编号无效。')
        m.altBonds[key] = number(bonds[key], 0, 100, loc, true)
      }
    }
    if (own(v, 'potential') != null) {
      if (!Array.isArray(v.potential) || v.potential.length !== 3)
        fail(label + '潜能需要填写体力、攻击、治愈三项。')
      m.potential = list(v.potential, 3, label + '潜能', (tier, j) =>
        number(tier, 0, 25, label + ['体力', '攻击', '治愈'][j] + '潜能', true),
      )
    }
    if (own(v, 'gear') != null) {
      if (!Array.isArray(v.gear) || v.gear.length !== 3) fail(label + '装备需要填写三件。')
      m.gear = list(v.gear, 3, label + '装备', (tier, j) =>
        number(tier, 0, 12, label + '第 ' + (j + 1) + ' 件装备阶数', true),
      )
    }
    if (own(v, 'name') != null) {
      const name = text(v.name, 40, label + '名字')
      if (name) m.name = name
    }
    if (own(v, 'slot') != null) m.slot = choice(v.slot, ['striker', 'special'], label + '位置')
    if (own(v, 'role') != null)
      m.role = choice(v.role, ['DamageDealer', 'Tanker', 'Supporter', 'Healer', 'Vehicle'], label + '职责')
    if (id < 0) {
      m.name ??= '自定义学生 ' + (i + 1)
      m.slot ??= i < 4 ? 'striker' : 'special'
      m.cost ??= 3
      m.regen ??= 700
    }
    return m
  }

  const stepNumbers = [
    ['form', '技能形态', 0, 3, true],
    ['time', '经过时间', 0, 1800],
    ['minCost', '等费', 0, maxTeamCost],
    ['wait', '等待时间', 0, 1800],
    ['cost', '实际费用', 0, maxTeamCost],
    ['duration', '持续时间', 0, 1800],
    ['delay', '生效延迟', 0, 1800],
  ]
  function step(v, i, team) {
    const label = '第 ' + (i + 1) + ' 步的'
    if (!isObject(v)) fail(label + '格式无效。')
    function position(k, title) {
      const n = own(v, k)
      if (!isIndex(n, team.length) || !team[n]) fail(label + title + '不在队伍中。')
      return n === 0 ? 0 : n
    }
    const s = { actor: position('actor', '出牌人') }
    if (own(v, 'target') != null) s.target = position('target', '目标')
    if (own(v, 'target2') != null) s.target2 = position('target2', '第二目标')
    if (own(v, 'source') != null) s.source = position('source', '副本卡来源')
    if (own(v, 'lock') != null) {
      if (typeof v.lock !== 'boolean') fail(label + '锁定状态应为开关值。')
      s.lock = v.lock
    }
    numbers(v, s, label, stepNumbers)
    if (own(v, 'note') != null) s.note = text(v.note, 160, label + '备注', true)
    if (own(v, 'key') != null && v.key !== '')
      s.key = identifier(Number.isSafeInteger(v.key) ? String(v.key) : v.key, label + '标识')
    return s
  }

  const bossNumbers = [
    ['damagedRatio', '受到伤害倍率（万分数）', 0, limit, true],
    ['level', '等级', 1, 120, true],
    ['hp', '生命值', 1, limit, true],
    ['def', '防御力', 0, limit, true],
    ['attack', '攻击力', 0, limit, true],
    ['evade', '闪避', 0, limit, true],
    ['critRes', '暴击抵抗', 0, limit, true],
    ['critDmgRes', '暴击伤害抵抗', 0, 30000, true],
    ['groggy', '虚弱阈值', 0, limit, true],
    ['groggyTime', '虚弱时间', 0, 1800],
  ]
  const phaseNumbers = [
    ['warn', '预警时间', 0, 1800],
    ['move', '无敌时间', 0, 1800],
    ...bossNumbers.filter(([key]) => key !== 'level' && key !== 'hp'),
  ]
  function attributes(v, out, label) {
    if (own(v, 'armor') != null)
      out.armor = choice(
        v.armor,
        ['LightArmor', 'HeavyArmor', 'Unarmed', 'ElasticArmor', 'CompositeArmor', 'Normal', 'Structure'],
        label + '装甲类型',
      )
    if (own(v, 'bullet') != null)
      out.bullet = choice(
        v.bullet,
        ['Explosion', 'Pierce', 'Mystic', 'Sonic', 'Corrosive', 'Normal'],
        label + '攻击类型',
      )
  }
  function phase(v, i) {
    const label = '首领第 ' + (i + 1) + ' 次转场的'
    if (!isObject(v)) fail(label + '格式无效。')
    const out = { hp: number(own(v, 'hp'), 0, limit, label + '触发血量', true), warn: 0, move: 0 }
    numbers(v, out, label, phaseNumbers)
    attributes(v, out, label)
    return out
  }
  function event(v, i) {
    const label = '首领第 ' + (i + 1) + ' 个事件的'
    if (!isObject(v)) fail(label + '格式无效。')
    const kind = choice(
      own(v, 'kind'),
      [
        'invulnerable',
        'defense',
        'vulnerable',
        'attack',
        'stun',
        'shield',
        'cc',
        'wave',
        'relic',
        'reflect',
        'groggy',
      ],
      label + '类型',
    )
    const out = {
      kind,
      time: number(own(v, 'time'), 0, 1800, label + '时间'),
      duration: 0,
      value: kind === 'vulnerable' || kind === 'wave' ? 1 : 0,
      label: '',
    }
    numbers(v, out, label, [
      ['duration', '持续时间', 0, 1800],
      [
        'value',
        '数值',
        0,
        kind === 'cc' || kind === 'stun' ? 1800 : limit,
        ['wave', 'attack', 'defense', 'shield'].includes(kind),
      ],
      ['target', '目标下标', 0, kind === 'attack' ? 3 : 5, true],
      ['power', '控制强度', 0, limit],
      ['resist', '控制抵抗力', 0, limit],
    ])
    if (kind === 'cc') out.power ??= 100
    if (own(v, 'label') != null) out.label = text(v.label, 100, label + '说明')
    return out
  }
  // Full builds own these rules in BAEnemy. Keep the same JSON contract when
  // this file is used by itself (for example by a standalone import script).
  const actionKinds = {
    binah: ['normal', 'laser', 'fire', 'salvo', 'missile', 'storm'],
    hieronymus: ['pulse', 'basic', 'lion', 'invitation'],
    shirokuro: ['ball', 'bomb', 'ice', 'sticky', 'slow', 'ride'],
    hod: ['circle', 'line', 'overload', 'glory'],
  }
  const ranks = ['NORMAL', 'HARD', 'VERYHARD', 'HARDCORE', 'EXTREME', 'INSANE', 'TORMENT', 'LUNATIC']
  function enemyActions(plan, input) {
    if (typeof root.BAEnemy?.cleanActions === 'function') return root.BAEnemy.cleanActions(plan, input)
    const { id, mechanic } = plan.boss
    const difficulty = plan.difficulty.replace(/[ _-]/g, '').toUpperCase()
    const rank = difficulty === 'INS' ? 5 : ['TM', 'TMT'].includes(difficulty) ? 6 : ranks.indexOf(difficulty)
    const legacy = !!id?.endsWith('-legacy')
    return list(input, 80, '敌方动作', (row, i) => {
      const loc = '敌方动作第 ' + (i + 1) + ' 条的'
      if (!isObject(row)) fail(loc + '格式无效。')
      const kind = choice(own(row, 'kind'), own(actionKinds, mechanic) ?? [], loc + '技能或首领')
      if (
        rank < 0 ||
        (mechanic === 'shirokuro' && rank > 6) ||
        (kind === 'salvo' && legacy) ||
        (kind === 'sticky' && rank !== 6) ||
        (kind === 'fire' && rank < 6) ||
        (['ice', 'slow'].includes(kind) && rank < 5)
      )
        fail(loc + '技能与难度或版本不符。')
      const time = number(own(row, 'time'), 0, plan.duration, loc + '命中时刻')
      const out = { kind, time }
      numbers(row, out, loc, [
        ['start', '起手时刻', 0, time],
        ['phase', '阶段', 1, 11, true],
      ])
      if (own(row, 'targets') != null) {
        const max = kind === 'basic' ? 1 : kind === 'slow' ? (rank === 6 ? 2 : 1) : 4
        const targets = list(row.targets, max, loc + '受击目标', (n, j) =>
          number(n, 0, 3, loc + '第 ' + (j + 1) + ' 个目标下标', true),
        )
        if (!targets.length || new Set(targets).size !== targets.length) fail(loc + '受击目标为空或重复。')
        out.targets = targets
      } else if (
        !['normal', 'salvo', 'storm', 'pulse', 'overload', 'glory'].includes(kind) &&
        !(kind === 'missile' && legacy)
      )
        fail(loc + '受击目标或距离顺序缺失。')
      if (own(row, 'stay') != null) {
        if (kind !== 'laser' || rank < 6) fail(loc + '技能不允许指定火场停留时间。')
        out.stay = number(row.stay, 0, rank === 7 ? 120 : 15, loc + '火场停留秒数')
      }
      const ranges = {
        bomb: rank === 6 ? [18, 30] : rank === 5 ? [9, 11] : [4, 7],
        ice: rank === 6 ? [10, 18] : [9, 11],
        ride: rank === 6 ? [5, 5] : rank === 5 ? [5, 8.5] : [4, 7],
      }
      const range = own(ranges, kind)
      if (range) out.scale = number(own(row, 'scale'), range[0], range[1], loc + '伤害倍率')
      else if (own(row, 'scale') != null) fail(loc + '技能不允许指定伤害倍率。')
      if (kind === 'glory') {
        const ticks = own(row, 'ticks')
        if (!Array.isArray(ticks) || ticks.length !== 11) fail(loc + '光束需要 11 个实际命中时刻。')
        let prev = time
        out.ticks = list(ticks, 11, loc + '光束时刻', (value, j) => {
          prev = number(value, prev, plan.duration, loc + '光束第 ' + (j + 1) + ' 次命中时刻')
          return prev
        })
      } else if (own(row, 'ticks') != null) fail(loc + '技能不允许指定光束时刻。')
      return out
    })
  }
  function boss(v, plan) {
    if (!isObject(v)) fail('首领格式无效。')
    const out = {}
    if (own(v, 'id') != null) out.id = identifier(v.id, '首领编号')
    if (own(v, 'size') != null) out.size = choice(v.size, ['Small', 'Medium', 'Large', 'XLarge'], '首领体型')
    if (own(v, 'cover') != null) {
      if (typeof v.cover !== 'boolean') fail('首领掩体状态应为开关值。')
      out.cover = v.cover
    }
    if (own(v, 'ccRes') != null) out.ccRes = number(v.ccRes, 0, limit, '首领控制抵抗力')
    numbers(v, out, '首领', bossNumbers)
    if (!out.hp && !out.id) fail('首领须填写编号或生命值。')
    for (const [k, n, label] of [
      ['name', 80, '名称'],
      ['mechanic', 160, '机制'],
      ['note', 1000, '备注'],
    ]) {
      if (own(v, k) != null) out[k] = text(v[k], n, '首领' + label, k === 'note')
    }
    attributes(v, out, '首领')
    if (own(v, 'studentDebuffs') != null) {
      if (!isObject(v.studentDebuffs)) fail('首领施加给前排的减益应为对象。')
      out.studentDebuffs = {}
      numbers(v.studentDebuffs, out.studentDebuffs, '首领施加给前排的', [
        ['StabilityRate_Coefficient', '稳定率修正（万分数）', -10000, 10000, true],
        ['AccuracyPoint_Coefficient', '命中值修正（万分数）', -10000, 10000, true],
      ])
    }
    if (own(v, 'phases') != null) out.phases = list(v.phases, 10, '首领转场', phase)
    if (own(v, 'events') != null) out.events = list(v.events, 80, '首领事件', event)
    if (own(v, 'enemyActions') != null)
      out.enemyActions = enemyActions({ ...plan, boss: out }, v.enemyActions)
    return out
  }

  // Binah Lab 0.9 used named six-slot presets and a small text grammar.
  // Convert only shared concepts. The old calibration remains in the original JSON.
  const legacyTeams = {
    field: ['忧', '亚子'],
    city: ['水忧', '春风华'],
    auto: ['水星野', '春风华'],
    uiFuuka: ['忧', '春风华'],
    swimAko: ['水忧', '亚子'],
    hoshiAko: ['水星野', '亚子'],
  }
  const legacyIds = {
    忧: 10035,
    水忧: 10073,
    水星野: 10045,
    未花: 10059,
    茜: 13000,
    真纪: 10007,
    亚子: 20008,
    春风华: 20022,
    日鞠: 20020,
  }
  function legacySteps(c, names) {
    if (typeof c.plan !== 'string' || c.plan.length > 4000) fail('旧版文字轴需为 4000 字以内的文字。')
    const expanded = c.plan
      .replace(/#[^\n]*/g, '')
      .replace(/[（(]([^()（）]+)[)）]\s*[*xX×]\s*(\d+)/g, (_, part, n) => {
        if (!part.trim() || +n < 1 || +n > 60) fail('旧版文字轴循环次数应为 1 到 60。')
        return ' ' + (part + ' ').repeat(+n)
      })
    const tokens = expanded.split(/[\s,，、→]+/).filter(Boolean)
    const delays = [null, null, c.akaneLag, null, c.akoLag, c.himariLag]
    return list(tokens, maxSteps, '旧版展开后的步骤', (value, i) => {
      const loc = '旧版第 ' + (i + 1) + ' 步的'
      const m = /^([^@：:]+)(?:([@：:])(\d+(?:\.\d+)?))?$/.exec(value)
      if (!m) fail(loc + '写法无效。')
      const parts = m[1].split(/[>＞]/)
      const actor = names.indexOf(parts[0])
      if (actor < 0) fail(loc + '出牌人不在队伍中。')
      const step = { actor }
      const ally = actor >= 4 || parts[0] === '忧'
      if (parts.length > 2 || (parts.length > 1 && !ally)) fail(loc + '目标无效。')
      if (ally) {
        step.target = parts.length === 2 ? names.indexOf(parts[1]) : 1
        if (!isIndex(step.target, 4) || step.target === actor) fail(loc + '目标无效。')
      }
      if (m[2] === '@') step.minCost = +m[3]
      else if (m[2]) step.time = +m[3]
      if (delays[actor] != null) step.delay = delays[actor]
      return step
    })
  }

  function legacyTeam(c, names) {
    if (!Array.isArray(c.atk) || c.atk.length !== 6) fail('旧版方案需要六名队员的攻击面板。')
    const tier = number(c.tier ?? 7, 0, 12, '旧版装备阶数', true)
    const team = names.map((name, i) => {
      const m = { id: legacyIds[name], gear: [tier, tier, tier] }
      const atk = number(own(c.atk, i), 0, limit, '旧版第 ' + (i + 1) + ' 个队员的攻击力')
      if (atk > 0) m.attack = Math.max(1, Math.round(atk))
      return m
    })
    team[2].ns = c.akaneNs
    team[3].ex = c.makiEx
    team[3].ns = c.markLv
    const panel = c.panelStats
    if (panel != null && panel !== false) {
      if (!isObject(panel)) fail('旧版逐人练度格式无效。')
      if (names[0] === '忧') {
        team[0].gear[0] = own(panel, 'uiGlove') ?? tier
        team[0].gear[2] = own(panel, 'uiCharm') ?? tier
        team[0].ps = own(panel, 'uiPS')
        team[0].ns = own(panel, 'uiNS')
      }
      if (names[0] === '水忧') {
        team[0].gear[2] = own(panel, 'swimCharm') ?? tier
        team[0].ps = own(panel, 'swimPS')
      }
      team[3].gear[0] = own(panel, 'makiGlove') ?? tier
      team[3].gear[2] = own(panel, 'makiWatch') ?? tier
      team[3].ss = own(panel, 'makiSS')
      team[5].gear[2] = own(panel, 'himariWatch') ?? tier
      team[5].ns = own(panel, 'himariNS')
    }
    return team
  }

  function legacyBoss(c, terrain) {
    const old = choice(c.version, ['old', 'new'], '旧版首领规则') === 'old'
    const out = {
      id: 'binah-insane-' + terrain + (old ? '-legacy' : ''),
      name: '比纳',
      level: 80,
      hp: number(c.hp, 1, limit, '旧版首领生命值', true),
      def: c.def,
      attack: 20000,
      armor: 'HeavyArmor',
      bullet: 'Pierce',
      evade: 100,
      critRes: 20,
      critDmgRes: 8000,
      damagedRatio: 10000,
      groggy: c.groggy,
      groggyTime: 10,
      mechanic: 'binah',
    }
    // Match the old solver's explicit sandstorm switch. Season alone cannot
    // decide this for a user-edited config.
    if (c.storm != null && typeof c.storm !== 'boolean') fail('旧版沙暴设置应为开关值。')
    if (c.storm) {
      out.studentDebuffs = { StabilityRate_Coefficient: -5000, AccuracyPoint_Coefficient: -2000 }
    } else if (c.storm === false) out.studentDebuffs = {}
    const estimated = choice(c.phaseMode ?? 'fixed', ['fixed', 'estimated'], '旧版转场方式') === 'estimated'
    out.phases = [2, 3].map((n) => ({
      hp: c['phase' + n],
      warn: estimated ? c['p' + n + 'Wait'] : 0,
      move: estimated ? c['p' + n + 'Move'] : 0,
    }))
    if (!estimated && c.move) {
      if (typeof c.move !== 'string' || c.move.length > 300) fail('旧版转场时间过长。')
      out.events = c.move
        .split(/[,，\s]+/)
        .filter(Boolean)
        .map((v, i) => {
          const m = /^(?:[pP]([23])[:：])?(\d+\.?\d*)-(\d+\.?\d*)$/.exec(v)
          if (!m || +m[2] >= +m[3] || +m[3] > 300) fail('旧版第 ' + (i + 1) + ' 段转场时长无效。')
          return {
            kind: 'invulnerable',
            time: +m[2],
            duration: +m[3] - m[2],
            label: m[1] ? 'P' + m[1] + ' 转场' : '停火',
          }
        })
    }
    return out
  }
  function legacy(c) {
    if (!isObject(c) || typeof c.team !== 'string' || !own(legacyTeams, c.team)) fail('无法识别旧版队伍。')
    if (!Array.isArray(c.deck) || c.deck.length !== 6) fail('旧版牌序须包含六名队员。')
    const [front, support] = legacyTeams[c.team]
    const names = [front, '未花', '茜', '真纪', support, '日鞠']
    const terrain = choice(c.terrain, ['field', 'city'], '旧版地形') === 'field' ? 'outdoor' : 'urban'
    return {
      version: 1,
      title: '比纳 · 旧版导入',
      stage: '比纳',
      terrain,
      duration: c.time,
      team: legacyTeam(c, names),
      deck: c.deck,
      steps: legacySteps(c, names),
      boss: legacyBoss(c, terrain),
      opening: c.open,
      gap: c.gap,
      refill: c.draw,
      rate: c.rate,
      seed: c.seed,
      goal: c.goal,
      notes:
        '从 Binah Lab 导入。已保留队伍、牌序、出牌条件、面板攻击与关卡设置。装备按旧档位近似，未知练度使用工作台默认值。旧版支援加攻、专武开关、普攻设定、命中分段及攻击循环未迁移，请对照原文件和录像复核。',
    }
  }

  const planNumbers = [
    ['duration', '战斗时长', 30, 1800],
    ['startCost', '初始费用', 0, maxTeamCost],
    ['opening', '开场时间', 0, 1800],
    ['gap', '出牌间隔', 0, 1800],
    ['refill', '同槽等待', 0, 1800],
    ['goal', '目标时间', 0, 1800],
    ['seed', '随机种子', 0, 2147483647, true],
  ]
  function clean(v) {
    if (!isObject(v)) fail('请导入排轴器导出的方案对象。')
    if (own(v, 'format') !== undefined) {
      if (v.format !== 'binah-lab-4') fail('无法识别方案格式，请导入排轴器导出的文件。')
      v = legacy(own(v, 'config'))
    }
    const version = own(v, 'version')
    if (version !== undefined && version !== 1) fail('暂不支持此方案版本，请更新排轴器。')
    const slots = own(v, 'team')
    const rows = own(v, 'steps')
    if (!Array.isArray(slots) || !Array.isArray(rows))
      fail('无法识别方案格式，需要队伍 team 和出牌步骤 steps。')
    if (slots.length > 6) fail('队伍最多 6 个位置。')
    const team = Array.from({ length: 6 }, (_, i) => member(own(slots, i), i))
    const active = team.flatMap((m, i) => (m ? [i] : []))
    const deck = list(own(v, 'deck') ?? active, 6, '牌序', (index, j) => {
      const label = '牌序第 ' + (j + 1) + ' 张牌'
      if (!isIndex(index, 6) || !team[index]) fail(label + '对应队员不在队伍中。')
      return index === 0 ? 0 : index
    })
    for (const [j, index] of deck.entries()) {
      if (deck.indexOf(index) !== j) fail('牌序第 ' + (j + 1) + ' 张牌与前面的队员重复。')
    }
    if (deck.length === 3 && active.length > 3) deck.push(...active.filter((i) => !deck.includes(i)))
    if (deck.length !== active.length) fail('牌序需要包含每一位上场队员。')
    const p = {
      version: 1,
      ...defaults,
      team,
      deck,
      steps: list(rows, maxSteps, '出牌步骤', (r, i) => step(r, i, team)),
    }
    numbers(v, p, '', planNumbers)
    for (const [k, n, label] of [
      ['title', 60, '标题'],
      ['stage', 40, '关卡'],
      ['difficulty', 20, '难度'],
      ['notes', 1000, '总备注'],
    ]) {
      if (own(v, k) != null) p[k] = text(v[k], n, label, k === 'notes')
    }
    if (own(v, 'terrain') != null) p.terrain = choice(v.terrain, ['indoor', 'outdoor', 'urban'], '地形')
    if (own(v, 'mode') != null) p.mode = choice(v.mode, ['expected', 'sample'], '模拟模式')
    for (const [k, label] of [
      ['autoEffects', '自动技能效果'],
      ['autoBoss', '自动首领机制'],
    ]) {
      if (own(v, k) == null) continue
      if (typeof v[k] !== 'boolean') fail(label + '应为开关值。')
      p[k] = v[k]
    }
    if (own(v, 'rate') != null) {
      if (!Number.isFinite(v.rate) || v.rate <= 0 || v.rate > 10) fail('手动回费率应大于 0 且不超过 10。')
      p.rate = v.rate
    }
    if (own(v, 'boss') != null) p.boss = boss(v.boss, p)
    return p
  }

  // V1 tuples: the field positions and defaults are part of the link format.
  // Add new optional keys at the end only. Use a new version before bit 31.
  const planKeys = [
    'title',
    'stage',
    'duration',
    'terrain',
    'difficulty',
    'startCost',
    'rate',
    'opening',
    'gap',
    'refill',
    'autoEffects',
    'notes',
    'mode',
    'seed',
    'goal',
    'autoBoss',
    'boss',
  ]
  const memberKeys = [
    'ex',
    'cost',
    'regen',
    'name',
    'slot',
    'level',
    'stars',
    'weapon',
    'bond',
    'gear',
    'ns',
    'ps',
    'ss',
    'item',
    'attack',
    'hp',
    'def',
    'heal',
    'altBond',
    'weaponStars',
    'altBonds',
    'potential',
    'borrowed',
    'cover',
    'role',
  ]
  const stepKeys = [
    'target',
    'time',
    'minCost',
    'wait',
    'cost',
    'note',
    'duration',
    'delay',
    'key',
    'source',
    'target2',
    'lock',
    'form',
  ]

  function packFields(row, keys, base = {}) {
    const values = []
    let mask = 0
    keys.forEach((k, i) => {
      if (row[k] == null || row[k] === base[k]) return
      if (k === 'gear' && row[k].every((value, j) => value === base.gear[j])) return
      mask |= 1 << i
      values.push(row[k])
    })
    return mask ? [mask, ...values] : []
  }
  function unpackFields(data, keys) {
    if (!data.length) return {}
    const mask = data[0]
    if (!Number.isInteger(mask) || mask < 1 || mask >= 2 ** keys.length) invalid()
    const fields = {}
    let j = 1
    keys.forEach((k, i) => {
      if (!(mask & (1 << i))) return
      if (data[j] == null) invalid()
      fields[k] = data[j++]
    })
    if (data.length !== j) invalid()
    return fields
  }
  const record = (key, fields) => (fields.length ? [key, ...fields] : key)
  function unpackRecord(row, key, keys) {
    if (Number.isSafeInteger(row)) return { [key]: row }
    if (
      !Array.isArray(row) ||
      row.length < 3 ||
      row.length > keys.length + 2 ||
      !Number.isSafeInteger(row[0])
    )
      invalid()
    return { [key]: row[0], ...unpackFields(row.slice(1), keys) }
  }
  function pack(p) {
    return [
      p.team.map((m) => m && record(m.id, packFields(m, memberKeys, baseMember))),
      p.deck.join(''),
      p.steps.map((s) => record(s.actor, packFields(s, stepKeys))),
      ...packFields(p, planKeys, defaults),
    ]
  }
  function unpack(data) {
    if (!Array.isArray(data) || data.length < 3 || data.length > planKeys.length + 4) invalid()
    const [t, d, s] = data
    if (!Array.isArray(t) || t.length !== 6 || typeof d !== 'string' || !/^[0-5]{0,6}$/.test(d)) invalid()
    if (!Array.isArray(s) || s.length > maxSteps) invalid()
    return clean({
      version: 1,
      team: t.map((m) => (m === null ? null : unpackRecord(m, 'id', memberKeys))),
      deck: Array.from(d, Number),
      steps: s.map((row) => unpackRecord(row, 'actor', stepKeys)),
      ...unpackFields(data.slice(3), planKeys),
    })
  }

  function base64url(bytes) {
    let raw = ''
    for (let i = 0; i < bytes.length; i += 4096) raw += String.fromCharCode(...bytes.subarray(i, i + 4096))
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }
  function fromBase64url(value) {
    if (value.length % 4 === 1 || !/^[A-Za-z0-9_-]+$/.test(value)) invalid()
    let raw
    try {
      raw = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
    } catch {
      invalid()
    }
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
    if (base64url(bytes) !== value) invalid()
    return bytes
  }

  // Feed bounded input chunks and stop at the output cap before parsing JSON.
  async function transform(input, codec) {
    let offset = 0
    const reader = new ReadableStream({
      pull(controller) {
        if (offset >= input.length) return controller.close()
        controller.enqueue(input.subarray(offset, offset + 512))
        offset += 512
      },
    })
      .pipeThrough(codec)
      .getReader()
    const chunks = []
    let size = 0
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > maxBytes) {
          await reader.cancel().catch(() => {})
          return null
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    const out = new Uint8Array(size)
    let start = 0
    for (const chunk of chunks) {
      out.set(chunk, start)
      start += chunk.byteLength
    }
    return out
  }
  async function encode(plan) {
    let bytes = new TextEncoder().encode(JSON.stringify(pack(clean(plan))))
    if (bytes.byteLength > maxBytes) tooBig()
    let tag = '1u'
    if (
      bytes.byteLength >= 256 &&
      typeof CompressionStream === 'function' &&
      typeof DecompressionStream === 'function' &&
      typeof ReadableStream === 'function'
    ) {
      try {
        const compressed = await transform(bytes, new CompressionStream('deflate'))
        if (compressed && compressed.byteLength < bytes.byteLength) {
          bytes = compressed
          tag = '1z'
        }
      } catch {
        /* A mobile WebView may expose the API without deflate support. */
      }
    }
    if (Math.ceil((bytes.byteLength * 4) / 3) + 5 > maxHash) tooBig()
    return '#p=' + tag + base64url(bytes)
  }
  async function decode(value) {
    if (typeof value !== 'string') invalid()
    if (value.length > maxHash + 4096) tooBig()
    let hash = value.trim()
    if (/^https?:\/\//i.test(hash)) hash = hash.slice(hash.indexOf('#'))
    if (hash.length > maxHash) tooBig()
    if (!hash.startsWith('#p=') || hash.length < 6) invalid()
    if (hash[3] !== '1') fail('暂不支持此分享版本，请更新排轴器。')
    if (hash[4] !== 'u' && hash[4] !== 'z') invalid()
    let bytes = fromBase64url(hash.slice(5))
    if (hash[4] === 'z') {
      if (typeof DecompressionStream !== 'function' || typeof ReadableStream !== 'function') {
        fail('当前浏览器无法解压分享链接，请更新浏览器或导入 JSON 文件。')
      }
      try {
        bytes = await transform(bytes, new DecompressionStream('deflate'))
      } catch {
        invalid()
      }
      if (!bytes) tooBig()
    }
    let data
    try {
      data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
      invalid()
    }
    return unpack(data)
  }

  const api = { clean, encode, decode }
  root.BAShare = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
