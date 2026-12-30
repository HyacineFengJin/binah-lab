;(function (root) {
  'use strict'

  const EPS = 1e-9
  const INF = Infinity
  const DIFFICULTIES = ['NORMAL', 'HARD', 'VERYHARD', 'HARDCORE', 'EXTREME', 'INSANE', 'TORMENT', 'LUNATIC']
  const FRONT = [0, 1, 2, 3]
  const IDLE = Object.freeze({ nextTime: () => INF, change() {}, step() {}, warnings: Object.freeze([]) })
  const SKILLS = {
    binah: ['normal', 'laser', 'fire', 'salvo', 'missile', 'storm'],
    hieronymus: ['pulse', 'basic', 'lion', 'invitation'],
    shirokuro: ['ball', 'bomb', 'ice', 'sticky', 'slow', 'ride'],
    hod: ['circle', 'line', 'overload', 'glory'],
  }
  // All numbers below are skill coefficients. No constants for HP loss.
  const SALVO = [3.75, 1.5, 1.5, 0.75]
  const SALVO_HARD = [7.5, 3, 3, 1.5]
  const HIER_ACCURACY = [1200, 1200, 1200, 1200, 1200, 1400, 1850, 3000]
  const WINDS = Object.freeze({ StabilityRate_Coefficient: -5000, AccuracyPoint_Coefficient: -2000 })

  function rankOf(plan) {
    const difficulty = String(plan.difficulty || '').replace(/[ _-]/g, '').toUpperCase()
    if (difficulty === 'INS') return 5
    if (difficulty === 'TM' || difficulty === 'TMT') return 6
    return DIFFICULTIES.indexOf(difficulty)
  }
  function historical(plan) {
    return plan.version === 'legacy' || String(plan.boss?.id || '').endsWith('-legacy')
  }
  function passive(plan = {}) {
    if (plan.autoBoss === false) return null
    if (plan.boss?.studentDebuffs != null) return plan.boss.studentDebuffs
    return plan.boss?.mechanic === 'binah' && historical(plan) && rankOf(plan) === 5 ? WINDS : null
  }

  // Validate optional observation data independently of the regular event list.
  // Observed times refer to contact, not the start of the enemy's animation.
  function observations(plan, input) {
    if (!Array.isArray(input) || input.length > 80) throw new TypeError('敌方动作应为至多 80 条的数组。')
    const name = plan.boss?.mechanic
    const rank = rankOf(plan)
    const supported = Object.hasOwn(SKILLS, name) ? SKILLS[name] : []
    const end = Number.isFinite(plan.duration) ? plan.duration : 1800
    const events = []
    const add = e => events.push(e)
    for (const [index, record] of input.entries()) {
      const require = (test, reason) => {
        if (!test) throw new TypeError('敌方动作第 ' + (index + 1) + ' 条' + reason)
      }
      require(record && typeof record === 'object' && !Array.isArray(record), '需要一个对象。')
      const { time, start, kind, phase, targets, ticks, stay, scale } = record
      require(rank >= 0 && supported.includes(kind), '与首领或难度不符。')
      require(Number.isFinite(time) && time >= 0 && time <= end, '的命中时刻超出战斗。')
      if (start != null) require(Number.isFinite(start) && start >= 0 && start <= time, '的起手时刻无效。')
      if (phase != null) require(Number.isInteger(phase) && phase >= 1 && phase <= 11, '的阶段无效。')
      const needTargets = ['laser', 'fire', 'basic', 'lion', 'invitation', 'ball', 'bomb', 'ice', 'sticky', 'ride', 'slow',
        'circle', 'line'].includes(kind) || (kind === 'missile' && !historical(plan))
      if (targets != null) {
        require(Array.isArray(targets) && targets.length > 0 && targets.length <= 4 &&
          new Set(targets).size === targets.length && targets.every(i => FRONT.includes(i)), '的目标应为不重复的前排下标。')
      } else require(!needTargets, '缺少实际受击目标或距离顺序。')
      if (kind === 'basic') require(targets.length === 1, '普攻只命中一人。')
      if (kind === 'salvo') require(!historical(plan), '旧版没有首轮全体弹。')
      if (kind === 'fire' || stay != null) require(rank >= 6 && (kind === 'fire' || kind === 'laser'), '没有对应的火场机制。')
      if (name === 'shirokuro') require(rank <= 6, '当前白黑没有该难度。')
      if (kind === 'sticky') require(rank === 6, '仅支持白黑 TORMENT 的这一攻击。')
      // ATG-dependent skills require an observed coefficient within the source range.
      const range = kind === 'bomb' ? (rank === 6 ? [18, 30] : rank === 5 ? [9, 11] : [4, 7])
        : kind === 'ice' ? (rank === 6 ? [10, 18] : [9, 11])
        : kind === 'ride' ? (rank === 6 ? [5, 5] : rank === 5 ? [5, 8.5] : [4, 7])
        : null
      if (kind === 'ice') require(rank >= 5, '冰弹需要 INSANE 或 TORMENT。')
      if (range) require(Number.isFinite(scale) && scale >= range[0] && scale <= range[1],
        '需给出该次攻击的倍率，范围 ' + range.join(' 至 ') + '。')
      else require(scale == null, '不接受手动倍率。')
      if (kind === 'slow') require(rank >= 5 && targets.length <= (rank === 6 ? 2 : 1), '减速弹的目标或难度不符。')
      const first = { t: time, kind, phase, start, scale, targets: targets?.slice() }
      add(first)
      if (stay != null) {
        require(kind === 'laser' && Number.isFinite(stay) && stay >= 0 && stay <= (rank === 7 ? 120 : 15),
          '的火场停留秒数无效。')
        for (let s = 3; s <= stay + EPS && time + s <= end + EPS; s += 3)
          add({ ...first, kind: 'fire', t: time + s, parent: first })
      }
      if (kind === 'glory') {
        // One sweep + eleven individual laser ticks. Never fabricate tick spacings.
        require(Array.isArray(ticks) && ticks.length === 11, '需要 11 个实际激光触发秒。')
        let prev = time
        for (const [j, t] of ticks.entries()) {
          require(Number.isFinite(t) && t >= prev && t <= end, '的激光时刻应递增且在战斗内。')
          add({ ...first, t, kind: 'gloryTick', parent: first, part: j + 1 })
          prev = t
        }
      } else require(ticks == null, '仅霍德光束可提供激光时刻。')
    }
    return events.sort((a, b) => a.t - b.t)
  }

  // JSON adapter for import/share callers. Keep only validated scalar fields
  // and copy arrays. No derived ticks or internal state go into a saved plan.
  function cleanActions(plan, input) {
    observations(plan, input)
    return input.map(record => {
      const out = { kind: record.kind, time: record.time }
      for (const key of ['start', 'phase', 'scale', 'stay'])
        if (record[key] != null) out[key] = record[key]
      for (const key of ['targets', 'ticks'])
        if (record[key] != null) out[key] = record[key].slice()
      return out
    })
  }

  function attacker(name, rank, state) {
    const hiero = name === 'hieronymus'
    const binah = name === 'binah'
    const hod = name === 'hod'
    return {
      attack: state.attack, level: state.level, bullet: state.bullet,
      accuracy: hiero ? HIER_ACCURACY[rank] : hod ? 1500 : 1300,
      crit: (binah || hiero) && rank !== 7 ? 200 : 0,
      critDmg: 20000,
      stability: hod || (hiero && rank === 7) ? 2000 : 300,
      stabilityRate: 7500,
      pen: hiero && rank >= 6 ? 750 : 0,
      enhance: rank === 7 ? (binah ? 5000 : hiero ? 20000 : 0) : 0,
    }
  }

  function create(plan = {}, data = root.BAData, options = {}) {
    const b = plan.boss || {}
    const name = b.mechanic
    const rank = rankOf(plan)
    if (plan.autoBoss === false || !Object.hasOwn(SKILLS, name) || rank < 0) return null
    const old = historical(plan)
    const binah = name === 'binah', hiero = name === 'hieronymus', hod = name === 'hod'
    const warnings = []
    const warn = message => { if (!warnings.includes(message)) warnings.push(message) }
    const emit = options.detail === false ? null : options.emit
    const input = options.enemyActions ?? b.enemyActions ?? data?.enemyActions?.[b.id]
    // In fast searches there is no state to maintain for uncalibrated Binah
    // below Lunatic. The passive is read once at combat opening.
    if (input == null && binah && (old || rank < 7)) return IDLE
    let tape = []
    if (input != null) {
      try { tape = observations(plan, input) }
      catch (e) { warn('敌方校准表已整组跳过。' + e.message) }
    }
    const fixed = (Array.isArray(b.events) ? b.events : []).filter(e => e?.kind === 'attack')
    const manualPulses = tape.some(e => e.kind === 'pulse')
    const timerMarkers = []
    // Non-damaging reference only. A launch time isn't an impact time.
    if (binah && !old && rank === 7 && !tape.some(e => e.kind === 'salvo'))
      timerMarkers.push({ t: 14, kind: 'launch', phase: 1 })
    let markerIndex = 0, cursor = 0, resumed = -INF, breaks = 0, clearedFields = 0
    let pulseAt = hiero && !manualPulses ? 10 : INF
    let executeAt = INF
    let hodPeriod = rank >= 6 ? 40 : 50
    let hodReady = hod ? hodPeriod : INF
    let hodChargeStarted = 0, hodEnraged = false, gloryStacks = 0
    let kuroEntered = false
    const slowedUntil = [0, 0, 0, 0]
    const stormUntil = [0, 0, 0, 0]
    if (hiero && !manualPulses)
      warn('主教的全体攻击按每阶段起每 10 秒结算。动作延迟、灯受击与满槽处决需按实战校准。')
    if (hod) warn('霍德按本体战计时。ATG 蓄满只标记待出手，半血后需确认过载落地才重开 30 秒计时。')
    if (binah && rank === 7) warn('比纳开场约 14 秒发射导弹。落地秒与距离顺序未校准时不扣血。')
    if (tape.length) warn('敌方校准表按记录的经过秒和目标回放。换阵容、走位或打断后应重新核对。')

    function log(t, state, label, extra = {}, kind = 'boss') {
      if (emit) emit({ t, kind, actor: -1, target: -1, hp: state.hp, label, ...extra })
    }
    function nextTime() {
      return Math.min(tape[cursor]?.t ?? INF, timerMarkers[markerIndex]?.t ?? INF, pulseAt, executeAt, hodReady)
    }
    function alive(i) {
      return options.states?.[i]?.hp > 0 && options.states[i].deadAt == null && options.stats?.[i]
    }
    function strike(e, state, label, scale, opt = {}) {
      const t = e.t
      if (typeof root.BADamage?.hit !== 'function' || typeof options.onAttack !== 'function' ||
          !options.states || !options.stats) {
        warn('缺少受击面板或伤害模块，敌方攻击只记录时点。')
        log(t, state, label + '（无受击面板）', { action: e.kind })
        return
      }
      const foe = attacker(name, rank, state)
      let a = options.values?.[6]
      if (hod && gloryStacks) {
        a = { ...a, AttackPower_Coefficient: (a?.AttackPower_Coefficient || 0) + gloryStacks * (rank === 7 ? 7500 : 5000) }
      }
      const targets = e.targets || FRONT
      for (let p = 0; p < targets.length; p++) {
        const i = targets[p]
        if (!alive(i)) continue
        // Explicit hand-entered damage wins at an identical time and target.
        if (fixed.some(x => Math.abs(x.time - t) <= EPS && (x.target == null || x.target === i))) {
          warn('同一时刻同一目标存在手填扣血，已优先采用手填值。')
          continue
        }
        const target = options.stats[i]
        const s = options.states[i]
        const coefficient = Array.isArray(scale) ? scale[p] : scale
        const hpScale = opt.missing ? 1 + Math.max(0, 1 - s.hp / s.maxHP) : 1
        let d = options.values?.[i]
        if (binah && stormUntil[i] > t + EPS)
          d = { ...d, DefensePower_Coefficient: (d?.DefensePower_Coefficient || 0) - 5000 }
        const covered = !!plan.team?.[i]?.cover
        const result = root.BADamage.hit(foe, target, {
          a, d, targetSupport: options.support, source: opt.source || 'ex',
          scale: coefficient, hpScale, terrain: binah ? 0.8 : 1,
          extra: binah && !old && covered ? 0.5 : 1,
          sureHit: binah || opt.sureHit === true, crit: opt.noCrit ? 'never' : 'normal',
          mode: options.mode === 'sample' && typeof options.rng === 'function' ? 'sample' : 'expected',
          rng: options.rng, detail: false,
        })
        if (result.landed === false) {
          log(t, state, label + '（未命中）', { action: e.kind, target: i })
          continue
        }
        options.onAttack({ t, kind: 'attack', actor: -1, target: i, damage: result.damage,
          label, action: e.kind, scale: coefficient, phase: state.phase, ...(e.part ? { part: e.part } : {}) })
        if (e.kind === 'storm') stormUntil[i] = t + 30
        if (!alive(i)) continue
        if (e.kind === 'sticky') {
          const until = t + 4
          state.stuns[i] = Math.max(state.stuns[i], until)
          state.stunUntil = Math.max(state.stunUntil, until)
          log(t, state, '黏着炸弹眩晕', { target: i, until: state.stuns[i] }, 'stun')
        }
        if (e.kind === 'ice' || e.kind === 'slow') {
          slowedUntil[i] = t + 40
          log(t, state, '移动速度降低 80%，持续 40 秒', { target: i, until: slowedUntil[i] })
        }
        if (rank >= 5 && (e.kind === 'ball' || e.kind === 'ride') && slowedUntil[i] > t + EPS) {
          // Fixed collision bonus from ShiroInsaneEx04 / KuroInasneEx01 (and Torment).
          options.onAttack({ t, kind: 'attack', actor: -1, target: i,
            damage: rank === 6 ? 1000000 : 600000, action: 'collision', phase: state.phase, label: '减速碰撞追加伤害' })
        }
      }
    }

    function pulse(e, state) {
      // The missing-HP modifier no longer applies to the 10 s pulse on INSANE+.
      strike(e, state, '沙漠之苦', rank < 5 ? 0.4 : 0.3, { missing: rank < 5 })
    }
    function startCharge(t) {
      hodChargeStarted = t
      hodReady = t + hodPeriod
    }
    function observed(e, state) {
      const t = e.t
      const prev = e.parent
      const fire = e.kind === 'fire'
      if (prev && !prev.applied) return
      if (e.phase != null && state.phase !== e.phase) {
        if (!prev) log(t, state, '阶段与校准记录不符，略过敌方动作', { action: e.kind }, 'interrupt')
        return
      }
      // Floor hazards outlast stagger on TORMENT. Lunatic's groggy removes fire.
      if (fire && prev && prev.clearedFields !== clearedFields) return
      if (!fire && (state.moving || state.groggyUntil > t + EPS ||
          (e.start != null && resumed > e.start + EPS) || (prev && prev.breaks !== breaks))) {
        if (!prev) log(t, state, '敌方校准动作因虚弱或转场中断', { action: e.kind }, 'interrupt')
        return
      }
      if (name === 'shirokuro') {
        const need = e.kind === 'slow' || e.kind === 'ride' ? 2 : 1
        if (state.phase !== need) {
          log(t, state, '白黑当前目标不符，略过校准动作', { action: e.kind }, 'interrupt')
          return
        }
      }
      // e is private to the instance. Dependent hits check this before firing.
      e.applied = true
      e.breaks = breaks
      e.clearedFields = clearedFields
      switch (e.kind) {
        case 'normal':
          log(t, state, '比纳 · 观察到普攻，未核定倍率', { action: 'normal' })
          break
        case 'laser':
          strike(e, state, '比纳 · 激光', rank === 7 ? 2 : rank === 6 ? 1.6 : 1.2)
          break
        case 'fire':
          strike(e, state, '比纳 · 火场', rank === 7 ? 1.3 : 0.5, { source: 'dot', noCrit: true })
          break
        case 'salvo':
          strike(e, state, '比纳 · 导弹首轮', rank >= 5 ? 1.5 : 0.75)
          break
        case 'missile':
          if (old && !e.targets) warn('旧版导弹按全部在场前排受击估算，未计算诱饵和掩体格挡。')
          strike(e, state, '比纳 · 导弹', old ? (rank >= 5 ? 4 : 2) : (rank >= 5 ? SALVO_HARD : SALVO))
          break
        case 'storm':
          strike(e, state, '比纳 · 沙暴', 3)
          log(t, state, '沙暴命中后防御降低 50%，持续 30 秒', { until: t + 30 })
          break
        case 'pulse':
          pulse(e, state)
          break
        case 'basic':
          strike(e, state, '主教 · 普攻', 0.7, { source: 'aa', missing: true })
          break
        case 'lion':
          strike(e, state, '主教 · 狮子的救赎', 0.9, { missing: true })
          break
        case 'invitation':
          strike(e, state, '主教 · 召请', 3.5, { missing: true })
          break
        case 'ball':
          strike(e, state, '白 · 滚球碰撞', rank === 6 ? 50 : rank === 5 ? 15 : 6)
          break
        case 'bomb':
          strike(e, state, '白 · 普通炸弹', e.scale)
          break
        case 'ice':
          strike(e, state, '白 · 冰弹', e.scale)
          warn('冰弹按受击后的减速标记处理。未推演位移、解除和 TORMENT 的额外减攻。')
          break
        case 'sticky':
          strike(e, state, '白 · 黏着炸弹', 7)
          break
        case 'slow':
          strike(e, state, '黑 · 减速攻击', 1)
          warn('减速仅用于校准碰撞的追加伤害。未推演走位、减速解除或其他来源的减速。')
          break
        case 'ride':
          strike(e, state, '黑 · 游乐设施碰撞', e.scale)
          break
        case 'circle':
          strike(e, state, '霍德 · 圆形冲击', 1.5)
          break
        case 'line':
          strike(e, state, '霍德 · 直线攻击', 2)
          break
        case 'overload':
          strike(e, state, '霍德 · 过载', state.hp <= state.maxHp / 2 ? 3 : 1.5)
          if (state.hp <= state.maxHp / 2) {
            hodEnraged = true
            hodPeriod = 30
            startCharge(t)
            log(t, state, '过载完成，ATG 重新蓄能', { until: hodReady })
          }
          break
        case 'glory':
          startCharge(e.start ?? t)
          if (hodReady <= t + EPS) hodReady = INF
          strike(e, state, '霍德 · 荣光横扫', 3)
          break
        case 'gloryTick':
          strike(e, state, '霍德 · 荣光激光', 0.4)
          if (e.part === 11) {
            gloryStacks = Math.min(99, gloryStacks + 1)
            log(t, state, '荣光激光结束，霍德攻击提高至 ' + gloryStacks + ' 层', { stacks: gloryStacks })
          }
          break
      }
    }
    function step(t, state) {
      if (pulseAt <= t + EPS) {
        // Avoid guessing the lethal animation or granting unmodelled immortality.
        if (executeAt > t + EPS) {
          if (state.moving || state.groggyUntil > t + EPS)
            log(t, state, '沙漠之苦因虚弱或转场取消', { action: 'pulse' }, 'interrupt')
          else pulse({ t, kind: 'pulse' }, state)
          pulseAt = t + 10
        } else pulseAt = INF
      }
      if (executeAt <= t + EPS) {
        executeAt = INF
        log(t, state, '主教二阶段约 110 秒，进入满槽处决窗口', { action: 'execution' })
        warn('已到主教满槽窗口。之后的全体攻击、处决及免死效果未自动结算，后续存活需核对。')
      }
      if (hodReady <= t + EPS) {
        hodReady = INF
        log(t, state, '霍德 ATG 预计蓄满，等待出手', { action: 'hodReady' })
      }
      while (timerMarkers[markerIndex]?.t <= t + EPS) {
        const marker = timerMarkers[markerIndex++]
        if (!state.moving && state.phase === marker.phase && breaks === 0) {
          log(t, state, '比纳首轮导弹预计发射，尚未结算命中', { action: marker.kind, estimate: true })
        }
      }
      while (tape[cursor]?.t <= t + EPS) observed(tape[cursor++], state)
    }
    function change(t, kind, state) {
      if (kind === 'depart' || kind === 'groggy') breaks++
      if (kind === 'arrive' || kind === 'recover') resumed = t
      if (kind === 'depart') {
        clearedFields++
        pulseAt = executeAt = INF
      }
      if (kind === 'arrive' && hiero) {
        if (!manualPulses) pulseAt = t + 10
        if (state.phase === 2) executeAt = t + 110
      }
      if (kind === 'arrive' && name === 'shirokuro' && state.phase === 2 && !kuroEntered) {
        kuroEntered = true
        if (rank >= 5) log(t, state, '黑登场，减速目标与碰撞按实战标记')
      }
      if (kind === 'groggy') {
        if (binah && rank === 7) {
          clearedFields++
          log(t, state, '比纳虚弱清除火场，前排回费力提高 600 持续 10 秒', { until: t + 10 })
          warn('比纳虚弱的额外回费仅作提示，费用轴需另校准。')
        }
        if (hod) {
          if (rank === 7) gloryStacks = 0
          if (!hodEnraged || hodPeriod === 30) startCharge(t)
          log(t, state, '霍德虚弱，ATG 重置')
        }
      }
      if (hod && kind === 'hodCC' && Number.isFinite(hodReady)) {
        // A completed CC circle or a destroyed tower drains half the full gauge.
        const charge = Math.max(0, Math.min(1, (t - hodChargeStarted) / hodPeriod) - 0.5)
        hodChargeStarted = t - charge * hodPeriod
        hodReady = hodChargeStarted + hodPeriod
        log(t, state, '霍德 ATG 减少半槽', { until: hodReady })
      }
      if (hod && kind === 'hodHalf') {
        hodEnraged = true
        hodReady = INF
        log(t, state, '霍德达到半血，等待确认过载落地', { action: 'hodHalf' })
      }
    }
    return { nextTime, step, change, warnings }
  }

  const api = { create, passive, observations, cleanActions }
  root.BAEnemy = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
