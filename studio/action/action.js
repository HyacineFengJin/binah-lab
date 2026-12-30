;(function(root) {
  'use strict'

  // Animation times are in 30 Hz ticks. Preserve sub-tick EX input times.
  const HZ = 30, EPS = 1e-7, NEVER = Infinity
  const tick = sec => {
    const t = sec * HZ
    return Math.abs(t - Math.round(t)) < EPS ? Math.round(t) : t
  }
  const effects = sk => sk?.Effects || []
  const value = e => +(e.value ?? e.Value?.[0]) || 0
  const duration = sk => Math.max(1, sk?.Duration ?? (sk?.duration ? tick(sk.duration) : 60))
  const life = e => tick(e.duration ?? (e.Duration || 0)/1000)
  const frames = aa => aa?.Frames || {}
  const isSpeed = e => e.Stat === 'AttackSpeed_Base' || e.Stat === 'AttackSpeed_Coefficient'
  const MIKA = 10059, MAKI = 10007, DRESS_HINA = 10086
  const MIKA_AA = [13, 16, 19, 22, 25]
  const MIKA_NS = [50, 54, 59]
  const MIKA_EX = [34, 38, 42, 46, 57, 61, 66, 70, 75, 79, 126]
  const levelKeys = {Ex:'ex', Public:'ns', GearPublic:'ns', Passive:'ps', WeaponPassive:'ps', ExtraPassive:'ss'}
  const interpolate = (a,b,j,n) => n === 1 ? Math.round((a+b)/2) : Math.round(a+j*(b-a)/(n-1))
  const rateFrames = (n,r) => n > 0 ? Math.max(1,Math.round(n/r)) : 0

  // The offsets are from the start of each action. ApplyFrame is published.
  // "recording" is an empirical candidate, "estimate" a fallback.
  function timing(actor, kind, sk, fx, ei, j, n, rate, form) {
    const id = actor.id
    if (kind === 'aa') {
      const lead = actor.flight
      if (id === MIKA && n === 5) return [rateFrames(MIKA_AA[j]-5,rate)+5,5,'recording']
      const ing = frames(sk).AttackIngDuration || 30
      const shot = interpolate(ing*.23,ing*.72,j,n)
      return [rateFrames(shot,rate)+lead,lead,'estimate']
    }
    const span = duration(sk)
    if (id === 20060 && kind === 'ex' && form === 1) return [actor.flower ? 54 : 60,0,'recording']
    if (fx.ApplyFrame != null) return [+fx.ApplyFrame,0,'frame']
    if (fx.Type !== 'Damage') {
      if (fx.Type === 'Accumulation' || fx.Type === 'DamageDebuff') {
        const idx = effects(sk).findIndex(e=>e.Type === 'Damage')
        if (idx >= 0) {
          const damage = sk.Effects[idx], count = damage.Hits?.length || 1
          const hit = timing(actor,kind,sk,damage,idx,fx.Type === 'Accumulation' ? count-1 : 0,count,rate,form)
          return [hit[0],hit[1],'estimate']
        }
      }
      return [fx.lag > 0 ? tick(fx.lag) : 0,0,'estimate']
    }
    if (id === MIKA) {
      if (kind === 'ex' && n === 11) return [MIKA_EX[j],0,'recording']
      if (kind === 'ns') return ei === 1 ? [65,15,'recording'] : [MIKA_NS[j],8,'recording']
    }
    if (id === MAKI && kind === 'ex') return [41+j*6,0,j < 8 ? 'recording' : 'estimate']
    if (id === 13000) return [kind === 'ex' ? 37 : 30,0,'estimate']
    if (id === 10043 && kind === 'ex') return [interpolate(74,115,j,n),0,'estimate']
    if (id === 10000 || id === 26009 || (id === 20037 && kind === 'ns'))
      return [Math.round(span * (ei === 0 ? .38 : .73)),0,'estimate']
    if (id === 10062 && kind === 'ex' && form === 1)
      return [Math.round(span * (ei === 0 ? .34+.2*j : .8)),0,'estimate']
    if (id === 10033 && kind === 'ex') return [interpolate(56,121,j,n),0,'estimate']
    if (id === 10044 && kind === 'ex') return [interpolate(40,121,j,n),0,'estimate']
    if (id === 10045 && kind === 'ns') return [20,0,'estimate']
    if (id === 10102 && kind === 'ex' && ei === 1) return [Math.round(span*.83),0,'estimate']
    if (id === 20009 && kind === 'ns' && ei === 1) {
      const at = Math.round(span*.56)
      return [at+(j+1)*30,(j+1)*30,'estimate']
    }
    if (id === 26017 && kind === 'ex' && form===1) return [interpolate(span*.14,span*.88,ei?j+1:0,8),0,'estimate']
    if (id === DRESS_HINA && kind === 'ex') return [interpolate(span*.38,span*.64,j,n),0,'estimate']
    const mark = effects(sk).find(e => e.ApplyFrame != null && (e.Target?.includes('Enemy') || e.Type === 'CrowdControl'))
    if (mark && n === 1) return [+mark.ApplyFrame,0,'estimate']
    return [interpolate(span*.34,span*.78,j,n),0,'estimate']
  }

  function levelAllowed(member,c) {
    if (c?.Type !== 'SkillLevel') return true
    const key = levelKeys[c.Parameter]
    const lv = member[key] || (key === 'ex' ? 5 : 10)
    return !Array.isArray(c.Value) || (lv >= c.Value[0] && lv <= c.Value[1])
  }

  // Resolve alternate records describing the same shot. Conditions involving
  // target state (enemy size, debuffs, live HP) are handled by BACombat.
  function enabled(a,act,fx,index) {
    const {id,member} = a, {kind,serial,t,form} = act
    const c = fx.Condition
    if (!levelAllowed(member,c)) return false
    if (id === 10111 && kind === 'ex' && form === 1 && fx.Group !== act.duel-1) return false
    if (c?.Type === 'Special') {
      let flag
      switch (c.Parameter) {
        case 'Dummy_Neru_Rage': flag = t >= a.nsBuffAt && t < a.nsBuffAt + 600; break
        case 'Dummy_Wakamo_Swimsuit_GearPublic_Lv3': flag = member.item >= 2 && a.nsCount >= 3; break
        case 'Dummy_CH0067_ExAdditionalDamageCheck': return t < a.altUntil && c.Value === a.altLevel
        case 'Dummy_CH0061_GearPublic':
        case 'Dummy_Shimiko_GearPublic_Self':
        case 'Dummy_CH0224_Effect_GearPublicZeal':
          flag = member.item >= 2 && t >= a.nsBuffAt && t < a.nsBuffAt + 660
          break
        case 'Dummy_CH0239_Sneak': flag = t >= a.sneakReady; break
        default: flag = t < a.altUntil
      }
      return c.Operand === 'NotEqual' ? +flag !== +c.Value : +flag === +c.Value
    }
    if (kind === 'ns') {
      if ((id === 10016 || id === 13011) && index > 0 && !a.paired) return false
      if (id === MIKA && index === 1) return serial%3 === 0
      if (fx.Trigger?.kind === 'ns' && fx.Trigger.every > 1 && serial%fx.Trigger.every) return false
      if (id === 10092) return index === act.melody
      if (id === 16016 && fx.Group != null) return fx.Group === act.prayer
      if ((id === 10036 || id === 20005) && index === 1) return false
      if (id === 10055 && fx.Trigger?.first > t/HZ) return false
      if (id === 20001 && fx.Trigger?.kind === 'start') return false
    }
    if (kind === 'ex') {
      if (id === 10015) return index === a.charge
      if (id === 10134 && form === 1) return index === a.charge*2
      if (id === 10062 && form === 1 && index === 2) return false
      if (id === 10081 && index) return index === act.prayer
      if (id === 10063 && act.variant != null) return index === act.variant
      if (id === 10144) return fx.Group === Math.min(serial-1,3)
      if (id === 10153) return fx.Group === act.stacks
      if ((id === 10016 || id === 13011) && fx.Type === 'DamageDebuff') return a.paired
      if (id === 10146 && index === 2) return false
      if (id === 13014 && index === 1) return a.bullets > 0
      if (id === 20021 && fx.Group != null) return fx.Group === Math.min(serial-1,14)
      if (id === 20045) return fx.Group === +(t >= a.nsBuffAt && t < a.nsBuffAt+1200)
      if (id === 16019) {
        if (fx.Group != null && fx.Group !== a.charge) return false
        return (fx.Type === 'Heal' || fx.Type === 'Dispel') === (act.target != null && act.target >= 0)
      }
      if ((id === 10047 || id === 20033 || id === 10125 || id === 20046) && fx.Group > 0) return false
      if ((id === 10118 || id === 10097 || id === 10101) && index === 1) return false
    }
    return true
  }

  function speedAt(a,t,aa) {
    if (aa?.FixedFrameRate) return aa.FixedFrameRate/10000
    let flat = a.speed, pct = a.pct
    for (const b of a.buffs) if (t >= b.t && t < b.end) {
      if (b.flat) flat += b.value
      else pct += b.value
    }
    return Math.min(3,Math.max(.1,flat*(10000+pct)/1e8))
  }

  function storeSpeed(a,t,end,fx,kind) {
    const key = kind + '/' + fx.Channel + '/' + fx.Stat
    let older = null, overlap = 0
    for (const b of a.buffs) if (b.key === key && t < b.end) {
      if (t < b.t) end = Math.min(end,b.t)
      else {
        overlap++
        if (!older || b.t < older.t) older = b
      }
    }
    if (older && overlap >= (fx.StackSame || 1)) older.end = t
    a.buffs.push({key,t,end,value:value(fx),flat:fx.Stat === 'AttackSpeed_Base'})
  }

  function recipients(actors,a,fx,target) {
    const flags = fx.Target || ['Self']
    const candidates = actors.filter(b => b && (b === a ? flags.includes('Self') :
      flags.includes(b.front ? 'AllyMain' : 'AllySupport')))
    if (fx.TargetCount !== 'SingleTarget' || candidates.length < 2) return candidates
    return [candidates.find(b => b.actor === target) || candidates.reduce((x,y) => x.stats.attack >= y.stats.attack ? x : y)]
  }

  function makeActor(member,actor,skills,stats,opening,options) {
    const id = +member.id
    const aa = skills.aa, ns = skills.ns
    const trigger = ns?.Trigger || {kind:'manual'}
    const f = frames(aa)
    const first = trigger.anchor === 'ex' ? NEVER : trigger.kind === 'start' ? 0 : trigger.kind === 'interval' ?
      tick(trigger.first ?? trigger.every ?? NEVER) : NEVER
    const flight = stats.weaponType === 'SG' ? 3 : ['RL','GL'].includes(stats.weaponType) ? 12 : 5
    const begin = opening + (id === MIKA ? 120 : 55 + (f.AttackEnterDuration || 0))
    const entry = options.firstAA?.[actor] != null ? tick(options.firstAA[actor]) : null
    return {
      id,member,actor,skills,stats,front:!!aa,aa,ns,trigger,flight,begin,entry,
      speed:stats.attackSpeed ?? 10000,pct:0,buffs:[],
      max:Math.max(1,stats.ammo || 1),use:Math.max(1,stats.ammoCost || 1),
      casts:[],exIndex:0,aaCount:0,nsCount:0,reloadCount:0,attacks:0,
      triggers:[],triggerIndex:0,due:first,nsBuffAt:NEVER,altUntil:-1,altLevel:0,
      magazines:0,ignore:0,charge:0,prayer:0,prayerAt:0,melodyUntil:-1,
      sneakReady:0,bullets:0,bonusAA:false,ammoNS:false,nextProc:0,chance:0,stacks:0,
      melodyAt:NEVER,melody:0,
      lock:-1,next:NEVER,nextKind:'aa'
    }
  }

  function applyPassive(actors,a) {
    for (const sk of [a.skills.ps,a.skills.ss]) {
      if (!sk) continue
      if (sk === a.skills.ss && sk.Trigger && !['always','team','stationary'].includes(sk.Trigger.kind)) continue
      for (const fx of effects(sk)) {
        if ((!isSpeed(fx) && fx.Stat !== 'AmmoCount_Base') || life(fx) || !levelAllowed(a.member,fx.Condition)) continue
        for (const b of recipients(actors,a,fx)) {
          if (sk.Trigger?.kind === 'stationary') storeSpeed(b,tick(sk.Trigger.after || 0),NEVER,fx,'ss')
          else if (fx.Stat === 'AmmoCount_Base') b.max += value(fx)
          else if (b === a) {
            if (fx.Stat === 'AttackSpeed_Base') b.speed += value(fx)
            else if (sk.Trigger?.member && actors.some(x => x?.id === sk.Trigger.member))
              b.pct += fx.Value?.[1] ?? value(fx)
            else b.pct += value(fx)
          } else storeSpeed(b,0,NEVER,fx,'ss')
        }
      }
    }
  }

  function schedule(plan,replay,data=root.BAData,options={}) {
    const limit = tick(Math.min(1800,Math.max(0,plan.duration ?? 180)))
    const opening = tick(plan.opening ?? 2)
    const warnings = new Set(), events = [], rows = replay?.rows || []
    const sample = (options.mode || plan.mode) === 'sample'
    let seed = options.seed ?? plan.seed ?? 0
    const rand = options.rng || (() => {
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0
      return seed / 4294967296
    })
    const actors = (plan.team || []).map((m,i) => {
      if (!m) return null
      const skills = options.skills?.[i] || root.BASkills?.resolve(m,data)
      const stats = options.stats?.[i] || root.BAStats?.calc(m,data)
      if (!skills || !stats) return null
      return makeActor(m,i,skills,stats,opening,options)
    })
    const active = actors.filter(Boolean)
    const ibuki = active.find(a=>a.id === 20060)
    const role = slot => data?.students?.find(s=>s.id===actors[slot]?.id)?.role
    const warn = msg => { if (options.detail !== false) warnings.add(msg) }
    const casts = []
    for (let i=0; i<rows.length; i++) {
      const row = rows[i], a = actors[row?.actor]
      if (!a || row.valid === false || !Number.isFinite(row.t) || row.t < 0 || tick(row.t) > limit + EPS) continue
      const step = plan.steps?.[i] || {}
      let skills = a.skills
      if (row.ex > 0 && row.ex !== (a.member.ex || 5) && root.BASkills)
        skills = root.BASkills.resolve({...a.member,ex:row.ex},data)
      let form = row.form ?? step.form ?? 0
      if (row.form == null && step.form == null && a.id === DRESS_HINA) {
        const last = a.casts[a.casts.length-1]
        if (last && last.form < 3 && tick(row.t) < last.t + 300) form = last.form + 1
      }
      const sk = skills.forms?.[form] || skills.ex
      if (form && !skills.forms?.[form]) warn('部分追加技能缺少对应形态，按基础技能排时。')
      const cast = {i,actor:a.actor,kind:'ex',form,sk,row,rule:skills.rule,t:tick(row.t),serial:a.casts.length+1,
        target:row.target ?? step.target ?? null,step,level:row.ex || a.member.ex || 5,cost:row.cost || 0}
      a.casts.push(cast)
      casts.push(cast)
    }
    for (const a of active) applyPassive(actors,a)
    for (const a of active) {
      a.ammo = a.max
      if (a.id === 10016 || a.id === 13011) a.paired = active.find(b=>b.id === (a.id===10016?13011:10016))
      const tr = a.trigger
      const stackOnAlly = tr.kind === 'stack' && a.skills.ss?.Trigger?.kind === 'ex' && a.skills.ss.Trigger.scope === 'ally'
      if (tr.kind === 'ex' || stackOnAlly) {
        let n = 0, ready = 0
        const scope = stackOnAlly ? 'ally' : tr.scope
        const interval = stackOnAlly ? a.skills.ss.Trigger.every || 1 : 1
        for (const x of casts) {
          const self = x.actor === a.actor
          if (scope === 'ally' ? self : scope !== 'team' && !self) continue
          if (a.id === 10109 && x.form) continue
          n++
          if (stackOnAlly && n%interval === 0)
            for (const e of effects(a.skills.ss)) speedBuff(a,e,x.t+(e.ApplyFrame || 0),'ss')
          if (n % (interval*(tr.every || 1)) === 0 && x.t >= ready) {
            a.triggers.push(x.t)
            ready = x.t + tick(tr.cooldown || 0)
          }
        }
        a.due = a.triggers[0] ?? NEVER
      } else if (!['start','interval','ammo','attacks','chance','critical','hp'].includes(tr.kind) && a.ns && a.id!==10140) {
        warn('部分普通技能取决于击杀、召唤物或特殊层数，尚未自动触发。')
      }
      if (a.id === MAKI) warn('真纪标记按 25 秒冷却、收枪及第 32 刻生效估算，实战会受站位和打断影响。')
      if (a.id === 10088) warn('礼服佳代子按未受击估算潜行状态。')
      if (a.id === 10063) warn('小雪的三种炸弹按等概率估算，实际概率未核实。')
      if (tr.kind === 'chance' && !sample) warn('概率触发的普通技能按累计概率估算触发次数。')
      if (a.id === 10047) warn('泳装千世按目标未受控制估算手榴弹。')
      if (a.id === 10140) warn('久留美按战术盾完整持续估算姿态，未计提前破盾。')
      if ([10046,10010,10116].includes(a.id)) warn('依赖暴击、击杀或概率的攻速变化暂未计入动作间隔。')
    }

    function speedBuff(a,fx,t,kind,target,step) {
      if (!isSpeed(fx) || fx.Condition) return
      let len = step?.duration != null ? tick(step.duration) : life(fx)
      if (a.id === 10094 && !len) len = NEVER
      if (!len) return
      const list = recipients(actors,a,fx,target)
      for (const b of list) storeSpeed(b,t,t+len,fx,kind)
      if (fx.Target?.includes('AllyMain') && (fx.TargetCount !== 'SingleTarget' || target == null))
        warn('攻速范围效果按前排覆盖，未指定的单体目标优先采用面板攻击最高者。')
    }
    function giveBuddies(a,event) {
      const fx = event.fx
      const same = a.buddies?.length === 2 && role(a.buddies[0]) === role(a.buddies[1])
      for (const target of a.buddies || []) {
        let duration = fx.duration, index = +a.flower
        if (event.kind === 'ns') {
          if (fx.Gate && (role(target) !== fx.Gate.role || same !== fx.Gate.buddySameRole)) continue
          if (fx.Restrictions && !fx.Restrictions.some(r=>r.Property==='TacticRole' && role(target) === r.Value)) continue
          index = +same
          if (a.flower) duration = 25
        }
        const value = fx.Value?.[index]
        const adjusted = {...fx,TargetCount:'SingleTarget',duration,Duration:duration*1000,value:value??fx.value}
        events.push({...event,target,fx:adjusted,value})
      }
    }
    function emit(a,act,cut,rate=1) {
      const {t,sk,kind,form,serial,i,target,step} = act
      const start = t/HZ
      events.push({kind:'start',source:kind,actor:a.actor,serial,i,form,target,t:start,start,ammo:a.ammo,maxAmmo:a.max})
      const fxList = act.enhanced ? [act.enhanced] : effects(sk)
      let shift
      for (let ei=0; ei<fxList.length; ei++) {
        const fx = fxList[ei]
        if (!enabled(a,act,fx,ei)) continue
        const hits = fx.Type === 'Damage' ? fx.Hits : null
        const n = a.id === 20009 && kind === 'ns' && ei === 1 ? 5 :
          a.id === 26017 && kind === 'ex' && form === 1 && ei === 1 ? 7 : hits?.length || 1
        let multiplier = 1
        if (fx.Type === 'Damage' && fx.chance < 1) {
          const boost = fx.ChanceBoost
          const chance = Math.min(1,fx.chance+(boost ? Math.min(a.stacks,boost.max)*boost.perStack/10000 : 0))
          if (sample && rand() >= chance) continue
          if (!sample) multiplier = chance
        }
        if (a.id === 10063 && kind === 'ex' && !sample) multiplier /= 3
        for (let j=0; j<n; j++) {
          let [offset,flight,basis] = timing(a,kind,sk,fx,ei,j,n,rate,form)
          if (step?.delay != null) {
            if (shift == null) shift = tick(step.delay) - offset
            offset = Math.max(0,offset+shift)
            basis = 'manual'
          }
          const at = t+offset, fired = Math.max(t,at-flight)
          if (at > limit + EPS || fired >= cut - EPS) continue
          const weight = hits?.length ? (hits[j] ?? hits[0])/10000 : 1
          const recipient = a.paired && kind === 'ns' && ei > 0 ? a.paired.actor : target
          const event = {kind,actor:a.actor,t:at/HZ,start,commit:fired/HZ,serial,i,form,target:recipient,
            effect:fx.index ?? ei,fx,block:fx.Block,part:j+1,weight,timing:basis,
            enhanced:!!act.enhanced,multiplier,value:fx.StackLabel && act.prayer!=null ? fx.Value?.[act.prayer] : undefined}
          if (a === ibuki) giveBuddies(a,event)
          else events.push(event)
          if (basis === 'estimate' && fx.Type === 'Damage')
            warn('未逐帧核实的命中时刻按动作和枪种估算，实际落点会随距离变化。')
          if (isSpeed(fx)) speedBuff(a,fx,at,kind,target,step)
          if (kind === 'ns' && at < a.nsBuffAt) a.nsBuffAt = at
          if (fx.Status === 'Special_CH0220_Public') {
            a.melodyAt = at
            a.melodyUntil = at+life(fx)
            a.melody = a.id === 10092 ? 5 : a.id === 10120 ? 2 : a.id === 10091 ? (act.level === 5 ? 2 : 1) : 1
          }
        }
      }
    }

    const alt = (a,t) => t < a.altUntil
    const gun = (a,t) => alt(a,t) && a.skills.aaForms?.[1] ? a.skills.aaForms[1] : a.aa
    const basic = (a,t) => alt(a,t) && a.skills.nsForms?.[1] ? a.skills.nsForms[1] : a.ns
    const threshold = (a,t) => {
      if (a.id === 10051 && alt(a,t)) return a.attacks >= 6
      if (a.id === 10100 && alt(a,t)) return a.crossfire
      if ((a.id === 10136 || a.id === 16020) && !alt(a,t)) return false
      if (a.trigger.kind === 'attacks') return a.attacks >= (a.trigger.every || 1)
      if (a.trigger.kind === 'ammo') return !a.ammoNS && a.ammo <= (a.trigger.threshold || 0)
      return false
    }
    function nextAction(a,free,after,roundEnd=0) {
      const aa = gun(a,free), f = frames(aa), rate = speedAt(a,free,aa)
      const rise = rateFrames((f.AttackStartDuration || 0) + (f.AttackReadyStartDuration || 0),rate)
      const drop = after === 'aa' ? rateFrames((f.AttackEndDuration || 0) + (f.AttackReadyEndDuration || 0),rate) : 0
      const empty = a.front && a.ammo <= 0
      let nextShot = !a.front ? NEVER : after === 'aa' ? roundEnd : free+rise
      if (after === 'init' && a.front) nextShot = a.entry ?? (a.id === MIKA ? a.begin : a.begin+rise)
      let due = (a.id === 10051 || a.id === 10100) && alt(a,free) ? NEVER : a.due
      if (threshold(a,free)) due = free
      if (a.ns && due < NEVER && due <= (empty ? free+drop : nextShot)+EPS) {
        a.nextKind = 'ns'
        a.next = Math.max(free,due)+drop
      } else if (empty) {
        a.nextKind = 'reload'
        a.next = free+drop
      } else {
        a.nextKind = 'aa'
        a.next = nextShot
      }
    }

    function refill(a,t,start) {
      a.ammoNS = false
      if (a.id === 10099) a.bonusAA = true
      if (a.skills.ss?.Trigger?.kind === 'reload')
        for (const e of effects(a.skills.ss)) speedBuff(a,e,t+(e.ApplyFrame || 0),'ss')
      if (a.magazines > 0 && --a.magazines === 0) {
        a.altUntil = t
        if (a.id === 10094) for (const b of a.buffs) if (b.end === NEVER && b.key.startsWith('ex/')) b.end=t
      }
      a.ammo = a.max
      if (t <= limit + EPS) events.push({kind:'reload',actor:a.actor,serial:++a.reloadCount,t:t/HZ,start:start/HZ,ammo:a.ammo,maxAmmo:a.max})
    }
    function castEx(a,x) {
      const {id} = a, {t,form,level,rule={}} = x
      const span = duration(x.sk), end = t+span
      if (t < a.lock-EPS) warn('同一学生的 EX 动作有重叠，仍按给定扣费时刻计算，请先核实操作间隔。')
      a.lock = end
      let ready = end
      if (rule.noAttack && (id !== DRESS_HINA || form < 3)) ready = Math.max(end,t+tick(rule.seconds))
      if (id === 10134 && x.row.charge != null) a.charge = Math.min(2,Math.max(0,x.row.charge))
      if (id === 10111) {
        if (!form) a.duel = 0
        else x.duel = a.duel = x.row.duelStacks ?? Math.min(5,(a.duel || 0)+1)
      }
      if (id === 10063 && sample) x.variant = Math.floor(rand()*3)
      if (id === 10081) {
        for (const other of casts) if (other.actor !== a.actor && other.t >= a.prayerAt && other.t < t) a.prayer += other.cost
        x.prayer = Math.min(5,Math.floor(a.prayer/10))
        a.prayer = Math.min(50,a.prayer)%10
        a.prayerAt = t
      }
      if (id === 10153) {
        for (const other of casts) {
          if (other.actor === a.actor || other.t < a.prayerAt || other.t >= t) continue
          const source = actors[other.actor]
          if (source.front && role(other.actor) === 'DamageDealer') a.stacks++
        }
        x.stacks = Math.min(a.stacks,4)
        a.stacks = 0
        a.prayerAt = t
      }
      if (ibuki?.buddies?.includes(a.actor) && x.cost > 0 && ++ibuki.shells >= 4) ibuki.flower = true
      if (a === ibuki) {
        if (!form) {
          a.due = t+906
          a.shells = 0
          const selected = x.row.buddies || [x.target,x.row.target2 ?? x.step.target2]
          a.buddies = [...new Set(selected)].filter(i=>actors[i]?.front).slice(0,2)
        }
        a.flower = x.row.flower ?? !!a.flower
      }
      emit(a,x,NEVER)
      if (id === 20003) a.stacks = 0
      if (id === 10015) a.charge = 0
      if (id === 13014 && a.bullets > 0) a.bullets--
      if (id === 10088) a.sneakReady = t+300
      if (id === 10134) a.charge = form === 2 ? Math.min(2,a.charge+1) : 0
      if (id === 10140) a.due = ready
      if (x.sk?.Reload || id === 10099) refill(a,end,t)
      if ((rule.seconds || id === 10061) && !form) {
        a.altUntil = t + tick(rule.seconds || 30)
        a.altLevel = level
        if (id === 10051 || id === 10136) a.attacks = 0
        if (id === 10100) a.crossfire = true
      }
      if (rule.reloads || rule.ammo) {
        a.magazines = rule.reloads || Math.ceil(rule.ammo/a.max)
        a.altUntil = NEVER
      }
      if (id === 10062) {
        if (!form) { a.altUntil = NEVER; a.remaining = 3 }
        else if (--a.remaining <= 0) a.altUntil = end
        if (!form || !a.remaining) a.due = a.member.item >= 2 ? end : end+1050
      }
      if (id === 10149) a.altUntil = form ? end : NEVER
      if (id === 10044 || id === 10094) a.ignore = value(effects(x.sk).find(e=>e.Stat === 'IgnoreDelayCount_Base') || {})
      if (a.skills.ss?.Trigger?.kind === 'ex' && !['team','ally'].includes(a.skills.ss.Trigger.scope)) {
        for (const e of effects(a.skills.ss)) speedBuff(a,e,t+(e.ApplyFrame || 0),'ss')
      }
      nextAction(a,ready,'ex')
    }

    function castBasic(a,t,cut) {
      const sk = basic(a,t), end = t+duration(sk)
      const tr = a.trigger
      a.nsBuffAt = NEVER
      const act = {kind:'ns',serial:++a.nsCount,sk,t,form:sk === a.ns ? 0 : 1}
      if (a.id === 16016) {
        for (const other of casts) if (other.actor !== a.actor && other.t >= a.prayerAt && other.t < t) a.prayer += other.cost
        act.prayer = Math.min(3,Math.floor(a.prayer/10))
        a.prayer = Math.min(30,a.prayer)%10
        a.prayerAt = t
      }
      if (a.id === 10092) {
        let n = 0
        for (const b of active) if (t >= b.melodyAt && t < b.melodyUntil)
          n += b.id === 10092 ? Math.ceil((b.melodyUntil-t)/300) : b.melody
        act.melody = Math.min(n,8)
      }
      if (tr.kind === 'ammo') a.ammoNS = true
      if (a.skills.ss?.Trigger?.kind === 'ns' && act.serial%(a.skills.ss.Trigger.every || 1) === 0)
        for (const e of effects(a.skills.ss)) speedBuff(a,e,t+(e.ApplyFrame || 0),'ss')
      emit(a,act,cut)
      a.attacks = 0
      if (a.id === 10100 && a.crossfire) {
        a.crossfire = false
        a.due = t+1200
      } else if (tr.kind === 'interval') a.due = t+(a === ibuki ? 904 : tick(tr.every || NEVER))
      else if (tr.kind === 'ex' || tr.kind === 'stack') a.due = a.triggers[++a.triggerIndex] ?? NEVER
      else a.due = NEVER
      if ((a.id === 10015 || a.id === 16019) && a.nsBuffAt < NEVER) a.charge = Math.min(2,a.charge+1)
      if (a.id === 20003 && a.skills.gear && a.nsBuffAt < NEVER) a.stacks = Math.min(2,a.stacks+1)
      if (a.id === 10081 && a.nsBuffAt < NEVER) a.prayer += sk.Params[0][sk.level] ?? sk.Params[0][1]
      if (a.id === 13014 && a.nsBuffAt < NEVER) a.bullets = Math.min(3,a.bullets+2)
      if (a.id === 16008 || a.id === 10136) a.ammo = 0
      if (a.id === 10136) a.altUntil = end
      if ((sk?.Reload || a.id === 10099) && cut >= end) refill(a,end,t)
      nextAction(a,end,'ns')
    }

    function attack(a,t,cut) {
      const aa = gun(a,t), f = frames(aa), rate = speedAt(a,t,aa)
      const shoot = rateFrames(f.AttackIngDuration || 30,rate)
      const pause = a.ignore > 0 ? 0 : rateFrames(f.AttackBurstRoundOverDelay || 0,rate)
      if (a.ignore > 0) a.ignore--
      a.ammo = Math.max(0,a.ammo - a.use)
      a.attacks++
      const act = {kind:'aa',serial:++a.aaCount,sk:aa,t,form:aa === a.aa ? 0 : 1}
      if (a.id === 10075 && act.serial%3 === 0) act.enhanced = a.skills.ss?.Effects[0]
      if (a.id === 10099 && a.bonusAA) {
        act.enhanced = a.skills.ss?.Effects[1]
        a.bonusAA = false
      }
      emit(a,act,cut,rate)
      const tr = a.trigger
      if (tr.kind === 'chance' && tr.event === 'attack' && t >= a.nextProc) {
        if (!sample) a.chance += tr.chance
        if (sample ? rand() < tr.chance : a.chance >= 1-EPS) {
          if (!sample) a.chance--
          a.nextProc = t + tick(tr.cooldown || 0)
          a.due = t
        }
      }
      nextAction(a,t+shoot,'aa',t+shoot+pause)
    }

    for (const a of active) nextAction(a,0,'init')
    // Each actor has one pending automatic action and one overriding EX.
    for (let count=0; ; count++) {
      let who = null,t = NEVER,isEx = false
      for (const a of active) {
        const x = a.casts[a.exIndex]
        const exFirst = x && x.t <= a.next + EPS
        const candidate = exFirst ? x.t : a.next
        if (candidate < t || (candidate === t && exFirst && !isEx)) {
          who = a
          t = candidate
          isEx = exFirst
        }
      }
      if (!who || t > limit+EPS) break
      if (count > 100000) { warn('超出本场可排动作数量，后续动作尚未计算。'); break }
      if (isEx) { castEx(who,who.casts[who.exIndex++]); continue }
      const cut = who.casts[who.exIndex]?.t ?? NEVER
      if (who.nextKind === 'ns') castBasic(who,t,cut)
      else if (who.nextKind === 'aa') attack(who,t,cut)
      else {
        const aa = gun(who,t)
        const end = t + rateFrames(frames(aa).AttackReloadDuration || 60,speedAt(who,t,aa))
        if (cut < end-EPS) { who.next = end; continue }
        refill(who,end,t)
        nextAction(who,end,'reload')
      }
    }
    const priority = e => e.kind === 'start' ? 0 : e.fx?.Type === 'Damage' ? 2 :
      e.fx?.Target?.includes('Enemy') || e.fx?.Type === 'DamageDebuff' || e.fx?.Type === 'Accumulation' ? 3 : 1
    events.sort((a,b) => a.t-b.t || priority(a)-priority(b))
    return {events,warnings:[...warnings]}
  }

  const api = {schedule}
  root.BAAction = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
