;(function (root) {
  'use strict'

  // Elapsed seconds, first phase = 1. Treat events that differ only by floating point
  // noise as simultaneous. This is not a fixed simulation tick.
  const EPS = 1e-9
  const INF = Infinity
  const finite = (x, f = 0) => (Number.isFinite(x) ? x : f)
  const nonnegative = (x, f = 0) => Math.max(0, finite(x, f))
  const integer = (x, f = 0) => Math.floor(nonnegative(x, f))
  const WEAK = { LightArmor: 'Explosion', HeavyArmor: 'Pierce', Unarmed: 'Mystic', ElasticArmor: 'Sonic' }
  const DIFFICULTY = ['NORMAL', 'HARD', 'VERYHARD', 'HARDCORE', 'EXTREME', 'INSANE', 'TORMENT', 'LUNATIC']
  const HOD = [6, 7, 8, 9, 10, 15, 20, 20]
  const GREEN = [6002, 6502, 7502, 15002, 35002, 38000, 44000, 52000]
  // SchaleDB RaidSkills metadata, ordered NORMAL through highest available level.
  const REFLECT = [43000, 80000, 110000, 200000, 1500000, 4000000, 4000000]
  const PART_HP = [70000, 157500, 350000, 595000, 2500000, 3500000, 11000000, 40000000]
  const PARTS = ['右臂', '胸部', '左臂']
  const MINIONS = [7, 7, 7, 7, 7, 10, 12, 12]
  const WAKAMO = [
    [6, 7, 8],
    [10, 14, 18],
    [16, 18, 20],
  ]
  const NEW_UNIT = ['shirokuro', 'hovercraft', 'kaiten', 'yesod']
  // The JSON format uses a single count marker. Editors can give it an
  // encounter-specific label without keeping a second copy of this mapping.
  const WAVE = {
    chesed: ['清理小怪', '完成波数'],
    hod: ['摧毁侵蚀塔', '摧毁数量'],
    perorodzilla: ['吸收倒地小兵', '吸收数量'],
    gregorius: ['圣歌队倒地', '倒地人数'],
    goz: ['格兹再次分身', null],
    kaiten: ['机甲开启盘子盾', null],
    yesod: ['五层分析或击破基础之柱', '本体填 5，右手填柱数'],
    drumbarka: ['破坏蟹钳或船体', '破坏数量'],
    nightmare: ['击破便当无人机', null],
  }
  const SPECIAL = {
    binah: '比纳按克制伤害积累虚弱，虚弱结束前可压血跳阶段。具体出手、掩体与追击路线仍需校准。',
    hod: '霍德从本体战开始，控制按秒累计。清场事件可标记摧毁本体战侵蚀塔的数量。未推演前置塔、侵蚀范围和炮台。',
    chesed: '球按本体战计算。请标记每波清场，满四波开核。未推演道中、小怪和自爆。',
    hieronymus: '主教绿灯按关卡事件中的治疗量结算，未自动分配治疗。未推演诅咒、红灯和紫灯。',
    shirokuro: '白黑分开扣血，反弹需标记。未推演炸弹轨迹、掩体和碰撞伤害。',
    hovercraft: '若藻按控制累计，气垫船按命中段数累计。未推演花瓣、导弹与防御装置。',
    kurokage:
      '黑影仅计本体，领域内克制伤害累计虚弱，虚弱期间可暴击的攻击必暴。未推演多部位命中、威压与混乱。',
    gregorius:
      '格里高利按本体有效减益条目估算易伤，含开场 30 秒自减攻。清场事件可标记圣歌队倒地人数。未推演传伤、管风琴与主动驱散。',
    goz: '格兹默认命中真身，转场清除减益。二阶段清场事件可标记再次分身。未推演换位与护盾减伤。',
    kaiten:
      '回转战队前半按单个目标，后半计算部位轮转、破坏和破盾。请用清场事件标记机甲开盾。未推演导弹、脚部强化和站位。',
    perorodzilla: '佩洛洛斯拉可按清场事件标记每次吸收的倒地小兵数。仅计算本体，未自动分配小兵传伤。',
    geburah:
      '格武拉计入前后排伤害修正与克制虚弱。未推演冰山期间停止蓄积、供热器、冰柱或低温症。自动回费按前排增加 25% 估算。',
    yesod:
      'Yesod 分本体与两轮右臂。清场事件可标记五层分析窗口或击破基础之柱数量。未推演灯柱判定、部分分析、支援无人机和灯柱回费。',
    drumbarka:
      '油桶蟹按蟹腹、阶段减伤与清除减益估算。清场事件可标记先后破坏的部件数。未推演独立命中与防御姿态。',
    nightmare:
      '噩梦快车仅计市街地核心，每 5 秒按命中率折算伤害，禁用他人治疗。清场事件可标记便当无人机击破。净化只提示满槽，未推演车厢、制动杆、净化范围与回费变化。',
  }

  function describe(mechanic) {
    const key = String(mechanic || 'custom').toLowerCase()
    const known = Object.hasOwn(SPECIAL, key)
    const wave = Object.hasOwn(WAVE, key) ? WAVE[key] : null
    return {
      coverage: known ? 'partial' : key === 'custom' ? 'custom' : 'attributes',
      summary: known
        ? SPECIAL[key]
        : key === 'custom'
          ? '按自定义属性、血量转场和定时事件结算。'
          : '此关卡仅计算属性、已配置阶段和事件，未还原专属机制。',
      wave: wave ? { label: wave[0], value: wave[1], timed: key === 'yesod' } : null,
    }
  }

  function create(plan = {}, data = root.BAData, options = {}) {
    const b = plan.boss || {}
    const auto = plan.autoBoss !== false
    const mechanic = auto ? String(b.mechanic || '').toLowerCase() : ''
    const diff = String(plan.difficulty || '')
      .replace(/[ _-]/g, '')
      .toUpperCase()
    const difficulty = DIFFICULTY.indexOf(diff === 'INS' ? 'INSANE' : diff === 'TM' ? 'TORMENT' : diff)
    const rank = Math.max(0, difficulty)
    const horizon = Math.min(1800, nonnegative(plan.duration, 1800))
    const binah = mechanic === 'binah',
      hod = mechanic === 'hod',
      chesed = mechanic === 'chesed'
    const legacy = binah && (String(b.id || '').endsWith('-legacy') || plan.version === 'legacy')
    const hiero = mechanic === 'hieronymus',
      shiro = mechanic === 'shirokuro',
      hover = mechanic === 'hovercraft'
    const cat = mechanic === 'kurokage',
      greg = mechanic === 'gregorius',
      goz = mechanic === 'goz'
    const train = mechanic === 'nightmare',
      crab = mechanic === 'drumbarka',
      kaiten = mechanic === 'kaiten'
    const peroro = mechanic === 'perorodzilla',
      yesod = mechanic === 'yesod',
      geburah = mechanic === 'geburah'
    const multi = NEW_UNIT.includes(mechanic)
    const wakamo = WAKAMO[rank === 7 ? 2 : rank >= 5 ? 1 : 0]
    const purificationUnit = train && rank >= 5 ? [150000, 300000, 500000][rank - 5] : 0
    const purificationDamage = purificationUnit
      ? Array.from({ length: 4 }, (_, i) => {
          const member = plan.team?.[i]
          const role = member?.role ?? (member && data?.students?.find?.((s) => s.id === member.id)?.role)
          return role === 'DamageDealer' ? 0 : null
        })
      : null
    const emit = options.detail === false ? null : options.emit
    const onAttack = options.onAttack
    const enemy = auto && root.BAEnemy?.create ? root.BAEnemy.create(plan, data, options) : null
    // These are received-healing coefficients, not final multipliers. The
    // underlying stat is clamped at 20% after adding student buffs.
    const healPenalty = shiro && rank >= 5 ? 8000 : goz ? (rank >= 5 ? 9000 : 5000) : 0
    const warnings = []
    const warn = (message) => {
      if (!warnings.includes(message)) warnings.push(message)
    }
    const hp = Math.max(1, integer(b.hp, 1))
    const phases = (Array.isArray(b.phases) ? b.phases : [])
      .slice(0, 10)
      .filter((p) => p && p.hp > 0 && p.hp < hp && Number.isFinite(p.hp))
      .sort((a, c) => c.hp - a.hp)
    const events = (Array.isArray(b.events) ? b.events : [])
      .slice(0, 80)
      .filter((e) => e && Number.isFinite(e.time) && e.time >= 0)
      .sort((a, c) => a.time - c.time)
    const state = {
      t: 0,
      hp,
      maxHp: hp,
      phase: 1,
      unit: 1,
      unitHP: hp,
      unitMaxHP: hp,
      level: integer(b.level, 1),
      attack: integer(b.attack),
      def: integer(b.def),
      terrain: train ? 'urban' : plan.terrain,
      armor: b.armor || 'Normal',
      bullet: b.bullet || 'Normal',
      evade: integer(b.evade),
      critRes: integer(b.critRes, 100),
      critDmgRes: integer(b.critDmgRes, 5000),
      shield: 0,
      invulnerable: false,
      moving: false,
      multiplier: 1,
      bossRatio: 10000,
      groggy: 0,
      groggyMax: integer(b.groggy),
      groggyTime: nonnegative(b.groggyTime),
      groggyUntil: 0,
      stunUntil: 0,
      stuns: [0, 0, 0, 0, 0, 0],
      cc: 0,
      ccMax: hod ? HOD[rank] : hover ? wakamo[0] : 0,
      ccCount: 0,
      forceCrit: false,
      forceStrikerCrit: false,
      analysisUntil: 0,
      countDebuffs: greg,
      debuffCount: 0,
      debuffColor: null,
      blockStrikerEX: false,
      noAllyHealing: train,
      cleanseSerial: 0,
      keepAccumulationOnCleanse: goz,
      exTaken: 1,
      partsCleared: 0,
      activePart: -1,
      plateHits: 0,
      partDamage: kaiten ? [0, 0, 0] : null,
      partThreshold: kaiten ? PART_HP[rank] : 0,
      healMultiplier: options.values ? 1 : Math.max(2000, 10000 - healPenalty) / 10000,
      immuneVulnerability: chesed,
      relicHP: hiero ? 1 : 0,
      relicMaxHP: hiero ? GREEN[rank] : 0,
      relicStacks: 0,
      relicPenaltyUntil: 0,
      relicLockedUntil: 0,
      hitCount: 0,
      hitStacks: 0,
      atgReadyAt: binah && !legacy ? 75 : null,
      droneReadyAt: 0,
      purificationUnit,
      purification: purificationDamage?.slice() ?? null,
    }
    let baseDef = state.def,
      baseCrit = state.critRes,
      baseAttack = state.attack
    let reduction = integer(b.damagedRatio, hod || chesed ? 19000 : hiero ? 16000 : hover ? 17500 : 10000)
    let index = 0,
      phaseIndex = 0,
      phaseAt = INF,
      landing = INF,
      phaseGoal = -1,
      playerDebuffs = 0
    let vulnerableUntil = 0,
      staggered = false,
      departure = 0,
      attackCutoff = 0
    // The last Lunatic KAITEN transition is another subphase of the same robot.
    const switchesUnit = (i) => multi && (i === 0 || yesod)
    let unitFloor = multi && phases.length ? phases[0].hp : 0
    state.unitMaxHP = state.unitHP = hp - unitFloor
    const temporary = [],
      stacks = []
    let expires = INF,
      rotateAt = INF,
      pulseAt = train && horizon >= 5 ? 5 : INF
    if (auto && mechanic && mechanic !== 'custom') {
      warn(Object.hasOwn(SPECIAL, mechanic) ? SPECIAL[mechanic] : describe(mechanic).summary)
      if (difficulty < 0) warn('没有识别到难度，专属机制暂按 NORMAL 处理。')
      if (phases.some((p) => !p.warn && !p.move)) warn('未标明转场时长的阶段按瞬时切换，实战时间可能更长。')
    }
    // The values array is per-combat scratch space owned by BACombat. No writes
    // to the plan, the static stat panels or the catalog are needed.
    function studentStat(i, key, delta) {
      const stats = options.values?.[i]
      if (stats) stats[key] = (stats[key] || 0) + delta
    }
    if (geburah) {
      for (let i = 0; i < 6; i++) studentStat(i, 'DamageRatio_Base', i < 4 ? -7500 : 8000)
    }
    if (yesod) {
      for (let i = 0; i < 4; i++) studentStat(i, 'EnhanceSonicRate_Base', 20000)
    }
    if (healPenalty) {
      for (let i = 0; i < 4; i++) studentStat(i, 'HealEffectivenessRate_Coefficient', -healPenalty)
    }
    function log(kind, label, extra) {
      if (emit) emit({ t: state.t, kind, actor: -1, target: -1, label, hp: state.hp, ...extra })
    }
    function enemyTime() {
      return enemy ? finite(enemy.nextTime(), INF) : INF
    }
    function nextTime() {
      if (!state.hp) return INF
      // A change of phase or a recovery can schedule new attacks before the
      // next player action. Let the battle calendar visit those boundaries.
      return enemy
        ? Math.min(pulseAt, enemyTime(), phaseAt, landing, staggered ? state.groggyUntil : INF)
        : pulseAt
    }
    function trainPulse() {
      const t = state.t
      pulseAt += 5
      if (pulseAt > horizon + EPS) pulseAt = INF
      if (!root.BADamage?.hit || !onAttack || !options.stats || !options.states) {
        warn('缺少学生受击面板，噩梦核心定时伤害仅记录时点。')
        log('boss', '噩梦核心全体攻击')
        return
      }
      const source = {
        attack: state.attack,
        bullet: state.bullet,
        level: state.level,
        accuracy: 1000,
        stability: 1000,
        stabilityRate: 8000,
        crit: 0,
        critDmg: 15000,
        enhance: rank >= 5 ? 30000 : 0,
      }
      for (let i = 0; i < 4; i++) {
        const target = options.stats[i],
          student = options.states[i]
        if (!target || !student || student.hp <= 0 || student.deadAt != null) continue
        if (
          events.some(
            (e) => e.kind === 'attack' && Math.abs(e.time - t) <= EPS && (e.target == null || e.target === i),
          )
        ) {
          warn('同秒同目标已有手填固定伤害，跳过该次噩梦核心攻击。')
          continue
        }
        const grade = Math.min(5, nonnegative(target.grade?.urban))
        // The passive always connects. Its damage is reduced proportionally to
        // ordinary hit chance. This attack has no crit and full stability.
        const roll = root.BADamage.hit(source, target, {
          a: options.values?.[6],
          d: options.values?.[i],
          targetSupport: options.support,
          scale: 0.5,
          source: 'ps',
          mode: 'expected',
          crit: 'never',
          terrain: 1,
          extra: rank === 7 ? 1 - 0.1 * grade : 1,
          detail: false,
        })
        onAttack({
          t,
          kind: 'attack',
          actor: -1,
          target: i,
          damage: roll.damage,
          ignoreShield: rank >= 5,
          label: '噩梦核心全体攻击',
          action: 'nightmarePulse',
          scale: 0.5,
          hitFactor: roll.hit,
        })
      }
    }
    function destroyDrone() {
      if (state.t + EPS < state.droneReadyAt) {
        warn('便当无人机重新出现前的清场标记已略过。')
        return
      }
      state.droneReadyAt = state.t + 30
      log('boss', '便当无人机被击破', { until: state.droneReadyAt })
      for (let i = 0; i < 4; i++) {
        const student = options.states?.[i]
        if (!student || student.deadAt != null || student.hp <= 0 || !(student.maxHP > student.hp)) continue
        const heal = student.maxHP - student.hp
        student.hp = student.maxHP
        if (emit) log('heal', '便当无人机恢复体力', { target: i, heal, hp: student.hp })
      }
    }
    function chargePurification(i, damage) {
      if (!Number.isInteger(i) || purificationDamage[i] == null || state.purification[i] >= 10) return
      purificationDamage[i] += damage
      state.purification[i] = Math.min(10, Math.floor(purificationDamage[i] / purificationUnit))
      if (state.purification[i] === 10 && emit) {
        log('boss', '净化满槽，需核对附近队员的爆发特效', { target: i, stacks: 10 })
      }
    }
    function analysisWindow(duration) {
      // Only the full five-level state guarantees a critical hit. A lower
      // level after a successful block needs a separate critical chance stat.
      const active = duration > 0
      if (active !== state.forceStrikerCrit) {
        const factor = (active ? 1 : -1) * (rank >= 6 ? 2 : 1)
        for (let i = 0; i < 4; i++) {
          studentStat(i, 'AttackPower_Coefficient', factor * 10000)
          studentStat(i, 'EnhanceExDamageRate_Base', factor * 12500)
          studentStat(i, 'CriticalDamageRate_Coefficient', factor * 12500)
        }
      }
      state.forceStrikerCrit = active
      state.analysisUntil = active ? state.t + duration : 0
      if (active) log('boss', '五层分析生效', { until: state.analysisUntil })
      else log('boss', '分析结束')
    }
    function refresh() {
      let def = baseDef,
        inv = state.moving,
        shield = 0,
        rate = Math.max(0, 20000 - reduction) / 10000
      let crit = baseCrit,
        attack = baseAttack
      const active = vulnerableUntil > state.t + EPS
      expires = active ? vulnerableUntil : INF
      if (state.analysisUntil) expires = Math.min(expires, state.analysisUntil)
      if (chesed && staggered) rate *= 10
      if (hod && active) {
        rate *= 4
        if (rank === 7) crit = Math.max(0, crit - 400)
      }
      if (shiro && active) rate *= 1.5
      if (hiero) rate *= 1 + 0.55 * state.relicStacks
      if (kaiten) {
        if (active && state.phase === 1) rate *= rank === 7 ? 1.8 : 1.4
        if (state.plateHits > 0) rate *= 0.5
        if (state.activePart === 0) attack = Math.round(attack * (rank === 7 ? 2 : 1.5))
        if (state.activePart === 2) def += 1000
      }
      if (yesod && state.phase > 1) rate *= 1 + state.partsCleared * 10
      if (crab) {
        attack *= 2
        // Drumbarka's shared HP and body have different stats. This simulation
        // targets the body. All its affinity matchups have a 50% damage cut.
        const front = state.phase === 1
        const body = front && rank >= 6 ? 0.5 : 1
        const broken = front && state.partsCleared >= 3 ? (rank >= 5 ? 3 : 0.5) : 0
        rate *= 0.5 * (body + broken)
        state.exTaken = front || rank < 5 ? 1 : rank === 5 ? 0.6 : 0.2
      }
      if (greg) {
        const opener = state.t + EPS < 30
        if (opener) expires = Math.min(expires, 30)
        const low = rank >= 6 ? 6 : rank === 5 ? 5 : 4
        const count = playerDebuffs + (opener ? 1 : 0)
        const zone = count === low || count === low + 1 ? 0 : count >= low - 2 && count <= low + 3 ? 1 : 2
        const color = ['绿', '黄', '红'][zone]
        rate *= zone === 0 ? (rank >= 6 ? 3.5 : 3) : zone === 1 ? 2 : 1
        attack = Math.floor((attack * (100 + zone * 20 - (opener ? 30 : 0))) / 100)
        if (emit && state.debuffColor && state.debuffColor !== color) {
          log('boss', '减益 ' + count + ' 项，进入' + color + '区', { count, color })
        }
        state.debuffCount = count
        state.debuffColor = color
      }
      if (hover && state.phase === 1) {
        rate *= 1 + state.ccCount
        attack = Math.floor(attack * (1 + 0.25 * state.ccCount))
      }
      if (stacks.length) {
        expires = Math.min(expires, stacks[0])
        rate *= 1 + 0.1 * stacks.length
      }
      for (const e of temporary) {
        if (e.kind === 'defense') def = e.value
        if (e.kind === 'shield') shield += e.value
        if (e.kind === 'invulnerable') inv = true
        if (e.kind === 'vulnerable') rate *= e.value
        expires = Math.min(expires, e.end)
      }
      state.hitStacks = stacks.length
      state.def = def
      state.attack = attack
      state.critRes = crit
      state.shield = shield
      state.invulnerable = inv
      state.forceCrit = cat && staggered
      state.bossRatio = Math.round(Math.min(rate, 2e9) * 10000)
      state.multiplier = state.bossRatio / 10000
    }
    function expire() {
      if (state.analysisUntil && state.analysisUntil <= state.t + EPS) analysisWindow(0)
      for (let i = temporary.length - 1; i >= 0; i--) {
        const e = temporary[i]
        if (e.end > state.t + EPS) continue
        temporary.splice(i, 1)
        if (emit) log('boss', e.label + '结束')
      }
      while (stacks.length && stacks[0] <= state.t + EPS) stacks.shift()
      if (vulnerableUntil > 0 && vulnerableUntil <= state.t + EPS) {
        vulnerableUntil = 0
        log('boss', '机制易伤结束')
      }
      refresh()
    }
    function rotatePart() {
      const previous = state.activePart
      state.activePart = -1
      rotateAt = INF
      for (let offset = 1; offset <= 3; offset++) {
        const candidate = (previous + offset) % 3
        if (state.partDamage[candidate] >= state.partThreshold) continue
        state.activePart = candidate
        rotateAt = state.t + 20 <= horizon + EPS ? state.t + 20 : INF
        if (emit) log('boss', '机甲' + PARTS[candidate] + '激活', { until: state.t + 20, part: candidate })
        break
      }
      refresh()
    }
    function damagePart(amount) {
      const i = state.activePart
      if (i < 0) return
      state.partDamage[i] = Math.min(state.partThreshold, state.partDamage[i] + amount)
      if (state.partDamage[i] === state.partThreshold) {
        if (emit) log('boss', '机甲' + PARTS[i] + '破坏', { part: i })
        rotatePart()
        addGroggy(state.groggyMax)
      }
    }
    function notifyPhase() {
      if (!state.hp || state.moving || phaseIndex >= phases.length) return
      if (state.hp > phases[phaseIndex].hp) return
      // Reaching P3 during P2's wind-up changes both the destination and the wait.
      let next = phaseIndex
      if (binah) while (next + 1 < phases.length && state.hp <= phases[next + 1].hp) next++
      if (phaseGoal === next) return
      phaseGoal = next
      phaseAt = state.t + nonnegative(phases[next].warn)
      if (binah && staggered) phaseAt = Math.max(phaseAt, state.groggyUntil)
      if (emit && phaseAt > state.t + EPS)
        log('phase', '达到第 ' + (next + 2) + ' 阶段血线，等待转场', { until: phaseAt })
    }
    function depart() {
      phaseAt = INF
      const p = phases[phaseGoal]
      state.moving = true
      if (state.analysisUntil) analysisWindow(0)
      departure = state.t
      landing = state.t + nonnegative(p.move)
      state.blockStrikerEX = binah && !legacy && phaseGoal === 0
      if (switchesUnit(phaseGoal) || (binah && phaseGoal === 1 && landing > departure + EPS))
        attackCutoff = landing
      if (binah) state.atgReadyAt = state.t + (legacy ? (phaseGoal === 0 ? 90 : 30) : 75)
      if (emit && landing > state.t + EPS) log('phase', '转场无敌开始', { until: landing })
      refresh()
      if (enemy) enemy.change(state.t, 'depart', state)
    }
    function arrive() {
      const p = phases[phaseGoal]
      const swap = switchesUnit(phaseGoal)
      phaseIndex = phaseGoal + 1
      phaseGoal = -1
      landing = INF
      state.phase = phaseIndex + 1
      state.moving = false
      state.blockStrikerEX = false
      if (swap) {
        unitFloor = switchesUnit(phaseIndex) ? phases[phaseIndex]?.hp || 0 : 0
        state.unit++
        state.unitHP = state.unitMaxHP = state.hp - unitFloor
        state.groggy = state.groggyUntil = 0
        staggered = false
        vulnerableUntil = 0
        state.cc = state.ccMax = state.ccCount = 0
        state.partsCleared = 0
      }
      if (crab) {
        state.cleanseSerial++
        state.partsCleared = 0
        log('boss', '蟹腹切换形态，清除减益')
      }
      if (goz && state.phase === 2) {
        state.cleanseSerial++
        log('boss', '格兹进入分身阶段，清除普通减益')
      }
      if (hiero && state.relicStacks < 5) {
        state.relicHP = 1
        state.relicLockedUntil = state.relicPenaltyUntil = 0
      }
      baseDef = integer(p.def, baseDef)
      baseAttack = integer(p.attack, baseAttack)
      baseCrit = integer(p.critRes, baseCrit)
      state.evade = integer(p.evade, state.evade)
      state.critDmgRes = integer(p.critDmgRes, state.critDmgRes)
      reduction = integer(p.damagedRatio, reduction)
      state.groggyMax = integer(p.groggy, state.groggyMax)
      state.groggyTime = nonnegative(p.groggyTime, state.groggyTime)
      state.armor = p.armor || state.armor
      state.bullet = p.bullet || state.bullet
      if (kaiten && swap) rotatePart()
      refresh()
      if (emit) log('phase', '进入第 ' + state.phase + ' 阶段', { phase: state.phase, def: state.def })
      if (enemy) enemy.change(state.t, 'arrive', state)
      notifyPhase()
    }
    function addGroggy(value) {
      if (!state.hp || state.invulnerable || staggered || state.groggyMax <= 0 || !(value > 0)) return
      state.groggy += value
      if (state.groggy + Math.max(EPS, state.groggyMax * 1e-14) < state.groggyMax) return
      state.groggy = 0
      state.groggyUntil = state.t + state.groggyTime
      staggered = state.groggyTime > 0
      if (binah && phaseAt !== INF) phaseAt = Math.max(phaseAt, state.groggyUntil)
      refresh()
      log('groggy', chesed ? '核心开启' : '进入虚弱', { until: state.groggyUntil })
      if (enemy && staggered) enemy.change(state.t, 'groggy', state)
    }
    function control(duration, power, resist) {
      if (kaiten && state.phase === 1 && rank >= 6 && state.hp && !state.invulnerable && duration > 0) {
        vulnerableUntil = state.t + 15
        refresh()
        log('cc', '回转战士受控，易伤 15 秒', { until: vulnerableUntil })
        return
      }
      if (!state.ccMax || !state.hp || state.invulnerable || !(duration > 0)) return
      if (hover && staggered) return
      const scaled = hover || rank >= 5
      const factor = scaled
        ? Math.max(
            0,
            100 +
              Math.round(nonnegative(power, 100)) -
              Math.round(nonnegative(resist, nonnegative(b.ccRes, 100))),
          )
        : 100
      const amount = Math.floor(nonnegative(duration) * factor + EPS) / 100
      state.cc += amount
      if (emit)
        log('cc', '控制累计 ' + Number(state.cc.toFixed(3)) + ' / ' + state.ccMax + ' 秒', { cc: state.cc })
      if (state.cc + EPS < state.ccMax) return
      state.cc = 0
      state.ccCount++
      if (hod) {
        vulnerableUntil = state.t + 30
        log('cc', '霍德控制槽已满，易伤 30 秒', { until: vulnerableUntil })
        if (enemy) enemy.change(state.t, 'hodCC', state)
        addGroggy(state.groggyMax / 4)
      } else if (hover) {
        state.ccMax = wakamo[state.ccCount] || 0
        addGroggy(state.groggyMax)
      }
      refresh()
    }
    function healRelic(raw) {
      if (!hiero || state.relicStacks >= 5 || !state.hp) return
      if (state.relicLockedUntil > state.t + EPS) {
        log('boss', '绿灯仍在发动，未累计治疗')
        return
      }
      const penalty = state.relicPenaltyUntil > state.t + EPS
      const amount = integer(nonnegative(raw) * (penalty ? (rank === 7 ? 0.2 : 0.5) : 1))
      state.relicHP = Math.min(state.relicMaxHP, state.relicHP + amount)
      if (emit)
        log('boss', '绿灯恢复至 ' + state.relicHP + ' / ' + state.relicMaxHP, { relicHP: state.relicHP })
      // Observed activation at 99% on JP raids. The description rounds this to 100%.
      if (state.relicHP * 100 < state.relicMaxHP * 99) return
      state.relicStacks++
      state.relicLockedUntil = state.relicStacks === 5 ? 0 : state.t + 10
      state.relicPenaltyUntil = state.relicStacks === 5 ? 0 : state.t + 30
      if (state.relicStacks === 5) state.relicHP = 0
      refresh()
      if (emit) log('boss', '绿灯点亮 ' + state.relicStacks + ' / 5 层', { stacks: state.relicStacks })
    }
    function event(e) {
      const kind = e.kind,
        value = nonnegative(e.value),
        duration = nonnegative(e.duration)
      const label = typeof e.label === 'string' ? e.label.slice(0, 100) : ''
      if (kind === 'attack' || kind === 'stun') {
        if (staggered || state.moving) {
          if (emit) log('interrupt', (label || '首领动作') + (staggered ? '被虚弱打断' : '因转场取消'))
          return
        }
        const single = e.target != null
        if (
          single &&
          (!Number.isInteger(e.target) || e.target < 0 || e.target > (kind === 'attack' ? 3 : 5))
        ) {
          warn('已忽略目标槽位无效的首领动作。')
          return
        }
        for (let i = single ? e.target : 0; i <= (single ? e.target : 3); i++) {
          if (kind === 'attack') {
            if (onAttack)
              onAttack({
                t: state.t,
                kind,
                actor: -1,
                target: i,
                damage: integer(value),
                label: label || '首领固定伤害',
                ignoreShield: cat || (train && rank >= 5),
              })
          } else {
            const until = state.t + (duration || value)
            state.stuns[i] = Math.max(until, state.stuns[i])
            state.stunUntil = Math.max(until, state.stunUntil)
            if (emit) log('stun', label || '眩晕', { target: i, until: state.stuns[i] })
          }
        }
        return
      }
      if (kind === 'groggy') {
        addGroggy(value)
        return
      }
      if (kind === 'cc' && (state.ccMax || (kaiten && rank >= 6 && state.phase === 1))) {
        control(value, e.power, e.resist)
        return
      }
      if (kind === 'wave' && train) {
        destroyDrone()
        return
      }
      if (kind === 'wave' && kaiten && state.phase >= 2) {
        if (staggered || state.moving || state.partDamage[2] >= state.partThreshold) {
          log('interrupt', '机甲虚弱、转场或左臂已毁，未能开盾')
          return
        }
        state.plateHits = rank >= 6 ? 15 : 10
        refresh()
        if (emit)
          log('boss', '机甲开盾，需要 ' + state.plateHits + ' 段 EX 攻击', { hitsLeft: state.plateHits })
        return
      }
      if (kind === 'wave' && yesod && state.phase === 1) {
        if (value !== 5 || !duration) {
          warn('本体阶段的分析只能标记已生效的五层窗口，请填入 5 与实测持续秒数。')
          return
        }
        analysisWindow(duration)
        refresh()
        return
      }
      if (kind === 'wave' && goz && state.phase > 1) {
        state.cleanseSerial++
        log('boss', '格兹再次分身，清除普通减益')
        return
      }
      if (kind === 'wave' && chesed) {
        const waves = integer(e.value, 1)
        if (emit) log('boss', '清场 ' + waves + ' 波')
        addGroggy((waves * state.groggyMax) / 4)
        return
      }
      if (kind === 'wave' && (peroro || greg || hod)) {
        const count = integer(e.value, 1)
        const goal = peroro ? MINIONS[rank] : greg ? 20 : 4
        if (emit)
          log('boss', (peroro ? '吸收倒地小兵' : greg ? '圣歌队倒地' : '摧毁本体战侵蚀塔') + ' × ' + count)
        if (hod && enemy) for (let i = 0; i < Math.min(2, count); i++) enemy.change(state.t, 'hodCC', state)
        addGroggy((count * state.groggyMax) / goal)
        return
      }
      if (kind === 'wave' && ((crab && state.phase === 1) || (yesod && state.phase > 1))) {
        const max = crab ? 3 : 2
        state.partsCleared = Math.min(max, state.partsCleared + integer(e.value, 1))
        refresh()
        if (emit)
          log('boss', (crab ? '蟹螯与船体破坏' : '基础之柱破坏') + ' ' + state.partsCleared + ' / ' + max)
        return
      }
      if (kind === 'relic' && hiero) {
        healRelic(value)
        return
      }
      if (kind === 'reflect' && shiro && !state.invulnerable) {
        addGroggy(REFLECT[rank])
        if (rank >= 5) {
          vulnerableUntil = state.t + 40
          refresh()
          log('boss', '反弹命中，易伤 40 秒', { until: vulnerableUntil })
        } else log('boss', '反弹命中，增加虚弱值', { groggy: REFLECT[rank] })
        return
      }
      if (kind === 'invulnerable' || kind === 'defense' || kind === 'vulnerable' || kind === 'shield') {
        if (!duration && kind !== 'shield') {
          warn('无敌、防御和易伤需要持续时间。已略过零时长事件。')
          return
        }
        const end = duration ? state.t + duration : INF
        const name =
          label || { invulnerable: '无敌', defense: '防御变更', vulnerable: '易伤', shield: '额外护盾' }[kind]
        temporary.push({ kind, value: kind === 'vulnerable' ? value : integer(value), end, label: name })
        refresh()
        if (emit) log(kind === 'shield' ? 'shield' : 'boss', name, { value, until: end < INF ? end : null })
        return
      }
      warn('已略过与当前关卡或阶段不匹配的机制标记。')
    }
    function advance(t) {
      if (!Number.isFinite(t) || t < state.t - EPS) throw new RangeError('首领事件需要按经过秒依次结算')
      t = Math.max(t, state.t)
      while (state.hp > 0) {
        const due = events[index]?.time ?? INF
        const recovery = staggered ? state.groggyUntil : INF
        const atg = state.atgReadyAt ?? INF
        const unlock = state.relicLockedUntil || INF
        const next = Math.min(
          due,
          expires,
          phaseAt,
          landing,
          recovery,
          atg,
          unlock,
          rotateAt,
          pulseAt,
          enemyTime(),
        )
        if (next > t + EPS) break
        state.t = Math.max(state.t, Math.min(next, t))
        if (expires <= next + EPS) expire()
        if (unlock <= next + EPS) {
          state.relicLockedUntil = 0
          state.relicHP = 1
          log('boss', '绿灯可再次治疗', { until: state.relicPenaltyUntil })
        }
        if (recovery <= next + EPS) {
          staggered = false
          refresh()
          log('groggy', chesed ? '核心关闭' : '虚弱结束')
          if (enemy) enemy.change(state.t, 'recover', state)
        }
        if (phaseAt <= next + EPS) depart()
        if (landing <= next + EPS) arrive()
        if (rotateAt <= next + EPS) rotatePart()
        if (state.atgReadyAt !== null && state.atgReadyAt <= next + EPS) {
          log('boss', '比纳 ATG 蓄满，尚未推演沙暴出手')
          state.atgReadyAt = null
        }
        if (due <= next + EPS) event(events[index++])
        else if (pulseAt <= next + EPS) trainPulse()
        else if (enemy && enemyTime() <= next + EPS) {
          enemy.step(state.t, state)
          if (enemyTime() <= state.t + EPS) throw new RangeError('敌方动作没有推进到下一时点')
        }
      }
      state.t = t
      return state
    }
    function hit(t, raw, meta = {}) {
      advance(t)
      const oldCast = Number.isFinite(meta.start) && meta.start + EPS < attackCutoff
      // Season 67 explicitly identifies Mika and Karin as continuing through P2.
      // Their already committed EX cannot build groggy or bypass manual immunity.
      const carry =
        legacy &&
        state.moving &&
        phaseGoal === 0 &&
        meta.kind === 'ex' &&
        meta.start + EPS < departure &&
        (meta.studentId === 10059 || meta.studentId === 20001) &&
        !temporary.some((e) => e.kind === 'invulnerable')
      if (!state.hp || (state.invulnerable && !carry) || state.unitHP <= 0 || oldCast) {
        return { damage: 0, absorbed: 0, hp: state.hp, blocked: true }
      }
      // BA damage computes A before B, EX bonuses and the cap. Re-applying it here
      // would count the raid bonus twice. Stored-damage releases bypass this factor.
      const scaled = meta.bossScaled || meta.kind === 'release'
      let remaining = scaled ? integer(raw) : Math.floor((nonnegative(raw) * state.bossRatio) / 10000)
      if (!scaled && geburah && Number.isInteger(meta.actor))
        remaining = Math.floor(remaining * (meta.actor < 4 ? 0.25 : 1.8))
      if (!scaled && meta.kind === 'ex' && state.exTaken !== 1)
        remaining = Math.floor(remaining * state.exTaken)
      let absorbed = 0
      if (state.shield && remaining) {
        // Independent shields are consumed in application order.
        for (let i = 0; i < temporary.length && remaining > 0; i++) {
          const e = temporary[i]
          if (e.kind !== 'shield') continue
          const amount = Math.min(remaining, e.value)
          e.value -= amount
          remaining -= amount
          absorbed += amount
          if (!e.value) {
            temporary.splice(i--, 1)
            if (emit) log('shield', e.label + '耗尽')
          }
        }
        state.shield -= absorbed
      }
      const damage = Math.min(remaining, state.unitHP)
      state.hp -= damage
      state.unitHP -= damage
      if (state.hp && damage) {
        if (purificationUnit) chargePurification(meta.actor, damage)
        if (hod && enemy && state.hp <= state.maxHp / 2 && state.hp + damage > state.maxHp / 2) {
          enemy.change(state.t, 'hodHalf', state)
        }
        if (kaiten && state.phase >= 2) {
          damagePart(damage)
          if (state.plateHits > 0 && meta.kind === 'ex' && !meta.weak && --state.plateHits === 0) {
            refresh()
            log('boss', '机甲护盾解除')
          }
        }
        const explicit = Number.isFinite(meta.groggy)
        const weak = !meta.bullet || WEAK[state.armor] === meta.bullet
        const natural =
          binah ||
          shiro ||
          goz ||
          geburah ||
          (kaiten && state.phase >= 2) ||
          (hiero && rank >= 5) ||
          (cat && state.phase === 2) ||
          !mechanic ||
          mechanic === 'custom'
        if (explicit) addGroggy(meta.groggy)
        else if (natural && (weak || !mechanic || mechanic === 'custom')) addGroggy(damage)
        if (hover && state.phase === 2) {
          ++state.hitCount
          if (state.hitCount % 15 === 0) {
            if (stacks.length === 30) stacks.shift()
            stacks.push(t + 10)
            refresh()
            if (emit) log('boss', '气垫船易伤 ' + stacks.length + ' 层', { stacks: stacks.length })
          }
        }
        notifyPhase()
        if (phaseAt <= state.t + EPS) advance(state.t)
      }
      return { damage, absorbed, hp: state.hp, blocked: false }
    }
    function cc(t, duration, power = 100, resist = b.ccRes ?? 100) {
      advance(t)
      control(duration, power, resist)
      return state
    }
    function debuffs(t, count) {
      advance(t)
      if (greg && playerDebuffs !== integer(count)) {
        playerDebuffs = integer(count)
        refresh()
      }
      return state
    }
    refresh()
    return {
      state,
      advance,
      hit,
      cc,
      debuffs,
      nextTime,
      get warnings() {
        if (enemy?.warnings) for (const message of enemy.warnings) warn(message)
        return warnings
      },
    }
  }

  const api = { create, describe }
  root.BABoss = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
