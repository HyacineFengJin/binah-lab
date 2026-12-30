// Deterministic, local squad suggestions for the BA timeline editor.
;(function (root) {
  'use strict'

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
  const num = (v, fallback = 0) => Number.isFinite(v) ? v : fallback
  const at = (v, level) => Array.isArray(v) ? v[clamp(level - 1, 0, v.length - 1)] : v
  const clone = x => JSON.parse(JSON.stringify(x))
  const unique = values => [...new Set(values)]
  const descending = (a, b) => b.value - a.value || a.id - b.id
  const top = (list, fn) => list.reduce((best, v) => !best || fn(v) > fn(best) ? v : best, null)
  const types = ['LightArmor', 'HeavyArmor', 'Unarmed', 'ElasticArmor', 'CompositeArmor']
  const rates = {Explosion:[2,1,.5,.5,1], Pierce:[.5,2,1,1,1], Mystic:[1,.5,2,1,.5],
    Sonic:[1,.5,1.5,2,.5], Corrosive:[.5,1.5,1,1,2]}
  const damageType = (bullet, armor) =>
    root.BADamage?.typeRate?.(bullet, armor) ?? rates[bullet]?.[types.indexOf(armor)] ?? 1
  const element = {Pierce:'贯穿', Explosion:'爆发', Mystic:'神秘', Sonic:'振动', Corrosive:'侵蚀'}
  const terrains = {urban:'市街', indoor:'室内', outdoor:'室外'}
  const fronts = p => p.front
  const specials = p => !p.front
  const defaultMember = id => ({id, level:85, stars:5, weapon:50, bond:20, gear:[7,7,7],
    ex:5, ns:10, ps:10, ss:10, item:0})
  const active = m => m != null
  const isAlly = e => e.Target?.includes('AllyMain')
  const isSelf = e => e.Target?.includes('Self')
  const isFoe = e => e.Target?.includes('Enemy')
  const isMulti = (s, e) => (e.TargetCount || s.TargetCount) === 'MultiTarget'
  const group = p => p.student.exclusive || p.id
  const allowed = (party, p) => !party.some(x => group(x) === group(p) || x.borrow && p.borrow)
  const partyKey = party => party.map(p => p.id).sort((a,b) => a-b).join(',')
  const short = name => String(name || '').slice(0, 40)

  // Identity, slot and borrowing checks happen before applying any scoring heuristic.
  function roster(plan, members, data, options, warn) {
    const students = new Map((data.students || []).map(s => [s.id, s]))
    const records = Array.isArray(members) ? members : members?.members
    if (members != null && !Array.isArray(records)) {
      warn('角色库格式不正确，请先检查导入结果。')
      return null
    }
    const free = !records?.length && options.unrestricted === true
    if (!records?.length && !free) {
      warn('先导入角色库，或明确选择使用全图鉴。')
      return null
    }
    let unknown = 0, repeated = 0
    const entries = new Map()
    for (const item of free ? [...students.keys()] : records) {
      const m = Number.isInteger(item) ? (free ? defaultMember(item) : {id:item}) : item
      const id = m?.id
      const student = students.get(id) || (id < 0 && m?.name && ['striker','special'].includes(m.slot)
        ? {id, cn:m.name, slot:m.slot, role:'Custom'} : null)
      if (!Number.isInteger(id) || !student || !['striker','special'].includes(student.slot)) {
        ++unknown
        continue
      }
      if (entries.has(id)) {
        ++repeated
        if (!entries.get(id).borrow || m.borrowed === true) continue
      }
      entries.set(id, {id, student, m, name:short(m.name || student.cn || student.en || id),
        front:student.slot === 'striker', borrow:m.borrowed === true})
    }
    if (free) warn('全图鉴按 85 级、专三 50、羁绊 20、5MMM、T777 估算，未限制区服。')
    if (unknown) warn('跳过 '+unknown+' 条缺少有效 ID 或站位的记录。')
    if (repeated) warn('已合并重复学生，优先采用自有记录。')
    if (!entries.size) {
      warn('角色库中没有可用学生。')
      return null
    }
    const fixed = [], slots = Array(6).fill(null)
    const locked = options.locked == null ? [] : options.locked
    if (!Array.isArray(locked)) {
      warn('请用 0 到 5 的槽位编号指定锁定成员。')
      return null
    }
    for (const i of new Set(locked)) {
      if (!Number.isInteger(i) || i < 0 || i > 5) {
        warn('锁定槽位超出 0 到 5 的范围。')
        return null
      }
      const m = plan.team?.[i]
      if (!m) {
        warn('第 '+(i+1)+' 位为空，已忽略该锁定标记。')
        continue
      }
      const p = entries.get(m.id)
      if (!p) {
        warn('第 '+(i+1)+' 位的锁定学生不在可用名单内。请补充名单或解除锁定。')
        return null
      }
      if ((i < 4) !== p.front) {
        warn(p.name+' 的锁定位置与部队类型不符。')
        return null
      }
      // Imported training, including the loan flag, is authoritative for an imported roster.
      if (free) {
        p.m = {...defaultMember(p.id), ...m}
        p.borrow = m.borrowed === true
      } else if (['borrowed','level','weapon','stars','ex','attack','heal','hp','def'].some(
        k => m[k] != null && (k === 'borrowed' ? !!m[k] !== !!p.m[k] : m[k] !== p.m[k]))) {
        warn(p.name+' 已锁定槽位，练度和借用标记沿用导入记录。')
      }
      if (!allowed(fixed, p)) {
        warn('锁定成员含重复学生、互斥形态或多名借用学生。请调整锁定位。')
        return null
      }
      fixed.push(p)
      slots[i] = p
    }
    const pool = [...entries.values()].filter(p => fixed.includes(p) || allowed(fixed,p))
    pool.sort((a,b) => a.id - b.id)
    return {pool, fixed, slots, free}
  }

  function encounter(plan, data) {
    let preset = plan.boss?.id && data.raids?.find(r => r.boss.id === plan.boss.id)
    let shared
    if (!plan.boss && plan.stage && data.raids) {
      const label=String(plan.stage).trim().toLowerCase()
      const choices=data.raids.filter(r=>
        (!plan.difficulty || r.difficulty===plan.difficulty) && (!plan.terrain || r.terrain===plan.terrain) &&
        [r.stage,...(r.aliases||[])].some(s=>String(s).toLowerCase()===label))
      if (choices.length===1) preset=choices[0]
      else if (choices.length>1) {
        // Keep only facts common to every matching snapshot. Never guess a version or HP.
        shared={}
        for (const k of ['mechanic','armor','bullet','def'])
          if (choices.every(r=>r.boss[k]===choices[0].boss[k])) shared[k]=choices[0].boss[k]
      }
    }
    const boss = {...(preset?.boss || shared || {}), ...plan.boss}
    const key = String(boss.mechanic || (boss.id || '').split('-')[0]).toLowerCase()
    const level = String(plan.difficulty || preset?.difficulty || '').replace(/[ _-]/g,'').toUpperCase()
    const terrain = key==='nightmare' && plan.autoBoss!==false ? 'urban' : plan.terrain || preset?.terrain || 'outdoor'
    const duration = Math.max(1, num(plan.duration, preset?.duration || 180))
    const mode = plan.autoEffects !== false
    const manual = plan.rate > 0
    const hard = ['INS','INSANE','TM','TORMENT','LUNATIC'].includes(level)
    const goal = plan.goal > 0 ? Math.min(duration, plan.goal) : duration
    const shortFight = clamp(55 / Math.max(15, goal), .45, 1.7)
    const pressure = (boss.events || []).filter(e=>e.kind==='attack').reduce((a,b)=>a+num(b.value),0)
    const area = ['chesed','kaiten','perorodzilla','gregorius','kurokage','drumbarka'].includes(key)
    const cc = ['hod','hovercraft','yesod'].includes(key)
    const healing = ['hieronymus','geburah'].includes(key)
    let ccNeed = 0, lamp = 0
    if (root.BABoss?.create && (cc || healing) && level) {
      const state = root.BABoss.create({...plan, boss, autoBoss:true}, data, {detail:false}).state
      ccNeed = state?.ccMax || 0
      lamp = state?.relicMaxHP || 0
    }
    return {boss, key, level, terrain, duration, goal, mode, manual, hard, shortFight, pressure,
      cc, ccNeed, lamp, area, healing, def:num(boss.def), weak:types.includes(boss.armor)}
  }

  function fallbackPanel(p, data) {
    const s = data.stats?.[p.id] || {}, m = p.m
    const terrain = {}
    for (const [i,k] of ['urban','outdoor','indoor'].entries()) {
      terrain[k] = s.terrain?.[k] ?? (Number.isFinite(s.grade?.[i]) ? .8 + .1*s.grade[i] : 1)
    }
    return {attack:m.attack ?? s.attack ?? 45*(m.level || 85), hp:m.hp ?? s.hp ?? 30000,
      heal:m.heal ?? s.heal ?? 4500, level:m.level || 85, terrain, bullet:p.student.attack,
      armor:p.student.armor, evade:s.evade || 0, ccPower:s.ccPower || 100}
  }

  // Support reading a numerical snapshot without loading the battle modules.
  function fallbackSkills(p, data) {
    const s = data.skills?.[p.id], m = p.m
    if (!s?.Ex) return null
    const get = (raw, lv) => raw && ({...raw,
      cost:at(raw.Cost, lv),
      Effects:(raw.Effects || []).map(e => ({...e, value:at(e.Value?.[0],lv) || 0,
        scale:num(at(e.Scale,lv))/10000, duration:num(e.Duration,
          e.Type === 'CrowdControl' ? at(e.Scale,lv) : 0)/1000, chance:(e.Chance ?? 10000)/10000}))})
    const ex = get(s.Ex, m.ex || 5)
    return {ex, aa:get(s.Normal,1), ns:get(m.item>=2 && s.GearPublic || s.Public,m.ns || 10),
      ps:(m.stars ?? 5)>=2 && get(s.Passive,m.ps || 10),
      ss:(m.stars ?? 5)>=3 && get(s.ExtraPassive,m.ss || 10),
      forms:[ex,...(s.Ex.ExtraSkills || []).filter(x=>x.Type==='Ex').map(x=>get(x,m.ex || 5))],
      rule:s.Ex.FormRule}
  }

  function selectedEffects(skill, ctx) {
    if (!skill?.Effects) return []
    if (root.BASkills?.effects) return root.BASkills.effects(skill, ctx)
    return skill.Effects.filter(e => (e.Group == null || e.Group === 0) &&
      !(e.Condition?.Parameter === 'ArmorType' && e.Condition.Value !== ctx.target.ArmorType))
  }

  // Estimated spatial coverage is a ranking signal, not an assumed number of targets.
  function footprint(s) {
    let reach=.24
    for (const area of s.Radius || []) {
      let radius=num(area.Radius)
      if (area.Type==='Obb') radius=Math.sqrt(num(area.Height)*num(area.Width)/Math.PI)
      if (area.Type==='Donut') radius=Math.sqrt(Math.max(0,radius**2-num(area.ExcludeRadius)**2))
      if (area.Degree) radius*=Math.sqrt(area.Degree/360)
      reach=Math.max(reach,clamp(radius/410,0,1))
    }
    return reach
  }

  // Project a single damage rotation. Per-hit weights already partition the skill multiplier.
  function rotation(set, p, foe, self, a, env) {
    const rule = set?.rule || {}, forms = set?.forms || []
    const cast = forms[rule.enemy || 0] || set?.ex
    let sequence = [cast], effectiveCost = p.cost
    if (rule.sequence?.length && rule.sequence.every(i=>forms[i]?.cost === 0))
      sequence = rule.sequence.map(i=>forms[i])
    else if (rule.held && forms[rule.held] && !cast.Effects.some(e=>e.Type==='Damage')) {
      sequence = [forms[rule.held]]
      effectiveCost += num(forms[rule.held].cost)
    } else if (rule.sequence && forms[rule.sequence[0]] && !cast.Effects.some(e=>e.Type==='Damage')) {
      sequence = [forms[rule.sequence[0]]]
      effectiveCost = num(sequence[0].cost) + p.cost / rule.sequence.length
    }
    const panel = p.panel
    let hits = 0, area = false, spread = 0, critWeight = 0, direct = 0, pierce = 0
    function output(s, source, casterStats = a) {
      let total = 0
      for (const e of selectedEffects(s,foe)) {
        if (e.Type !== 'Damage' && e.Type !== 'Accumulation') continue
        const weights = e.Hits?.length ? e.Hits.reduce((sum,x)=>sum+num(x),0)/10000 : 1
        const scale = e.scale * weights
        if (!(scale>0)) continue
        const hpScale = root.BADamage?.hpScale?.(e.TargetHpRateModifier,.6,1) || 1
        const opt = {a:casterStats, source, scale, hpScale, terrain:env.terrain, mode:'expected', detail:false,
          crit:e.Critical === 2 ? 'Always' : e.CriticalCheck, sourceStat:e.SourceStat,
          ignoreDef:1-(e.defFactor ?? 1), sureHit:e.SureHit, applyStability:e.ApplyStability}
        const result = root.BADamage?.hit?.(panel,env.boss,opt)
        const value = num(result?.damage,panel.attack*p.type*p.mood*scale*hpScale)
          * (e.Type === 'Accumulation' ? .65 : 1)
        total += value
        if (source === 'ex') {
          hits += e.Hits?.length || 1
          area ||= isMulti(s,e)
          if (isMulti(s,e)) spread=Math.max(spread,footprint(s))
          critWeight += value * (result?.crit ?? .35)
          direct += value
          pierce += value * opt.ignoreDef
        }
      }
      return total
    }
    const ex = sequence.reduce((n,s)=>n + output(s,'ex'),0)
    const stance = {...a}
    for (const e of selectedEffects(cast,self)) {
      if (isSelf(e) && e.Type==='Buff' && e.Stat && e.duration>0)
        stance[e.Stat] = (stance[e.Stat] || 0) + e.value
    }
    const aa = output(set?.aaForms?.[rule.aa] || set?.aa,'aa',stance)
    const ns = output(set?.ns,'ns')
    const frames = set?.aa?.Frames
    const seconds = frames ? Math.max(1,(num(frames.AttackIngDuration)+num(frames.AttackBurstRoundOverDelay)
      +num(frames.AttackReloadDuration)*num(panel.ammoCost,1)/Math.max(1,num(panel.ammo,5)))/30) : 2
    const basic = aa*Math.max(.5,1+num(stance.AttackSpeed_Coefficient)/10000)/seconds
    const directRate = ex / (Math.max(1,effectiveCost) + 3)
    const sustained = basic * 1.75 + ns/12
    p.hits = hits
    p.area = area && ex>0
    p.sweep = p.area ? spread * (p.type/2)**.8 * clamp(1.27-.07*p.cost,.56,1.1) : 0
    p.crit = direct ? critWeight/direct : .35
    p.ignore = direct ? pierce/direct : 0
    p.exPart = directRate / (directRate + sustained || 1)
    p.freeFollow = sequence.length>1 && rule.sequence ? sequence.length : 0
    const fallback = panel.attack*p.mood*p.type*(.2+.14*(p.m.ex || 5))
    p.output = set ? (directRate + sustained) : fallback
    if (p.dealer && !ex && !aa && !ns && set) p.output = .35*fallback
    if (!p.dealer) p.output *= .48
    p.output *= p.risk>1 ? .91 : 1
    if (p.area && env.area) p.output *= env.key==='chesed' ? 1.32 : 1.5
    if (env.key==='kaiten'||env.key==='hovercraft') p.output *= 1+Math.min(hits,14)*.015
    if (env.key==='gregorius' && !p.front) p.output *= 1.25
    if (!Number.isFinite(p.output)) p.output=0
  }

  const channel = (e,k) => root.BASkills?.channel?.(e,k) || [k,e.Channel ?? '',e.Stat || e.Type].join('.')
  const baseStats = (p,set,self) => {
    const stats = {}
    for (const s of [set?.ps,set?.ss,set?.ns]) {
      if (!s || !['always','start'].includes(s.Trigger?.kind)) continue
      for (const e of selectedEffects(s,self)) {
        if (e.Type==='Buff' && isSelf(e) && e.Stat && !isAlly(e))
          stats[e.Stat]=(stats[e.Stat] || 0)+e.value
      }
    }
    return stats
  }

  function profile(p, env, data) {
    const {student:s,m,id} = p
    const raw = data.skills?.[id], rules = data.rules?.[id] || {}
    const panel = p.panel = data.stats?.[id]?.base && root.BAStats?.calc
      ? root.BAStats.calc(m,data) : fallbackPanel(p,data)
    const set = raw?.Ex?.Effects && raw.Ex.Trigger && root.BASkills?.resolve
      ? root.BASkills.resolve(m,data) : fallbackSkills(p,data)
    const exLv = m.ex || 5, nsLv=m.ns || 10, ssLv=m.ss || 10
    const ability = (m.stars ?? 5) >= 3
    const fee = env.mode && rules.fee || {}
    const field = (k,lv=ssLv) => num(at(fee[k+'ByLevel'],lv),num(fee[k]))
    p.cost = num(m.cost,num(at(s.cost,exLv),num(set?.ex?.cost,3)))
    p.dealer = s.role==='DamageDealer'
    p.tank = s.role==='Tanker'
    p.type = damageType(s.attack,env.boss.armor)
    p.risk = p.front ? damageType(env.boss.bullet,s.armor) : 1
    p.mood = panel.terrain?.[env.terrain] || 1
    p.resist = Math.max(.1,num(panel.hp)/55000 / p.risk)
    p.regen = env.manual || !ability ? 0 : field('teamRegen')
    p.passive = env.manual || !ability ? 0 : field('passive')
    p.initial = field('initial',nsLv)
    p.perMember = field('initialPerMember',nsLv)
    p.discount = field('firstOthers',nsLv)
    p.half = field('half',exLv)
    p.bonus = env.manual || fee.bonusSkill==='ss' && !ability ? 0 :
      field('bonus',fee.bonusSkill==='ex' ? exLv : fee.bonusSkill==='ns' ? nsLv : ssLv)
         * Math.min(50,field('duration',exLv))/10000
    p.costs = fee
    p.ctx = {id,school:s.school,bullet:s.attack,armor:s.armor,slot:s.slot,role:s.role,size:panel.size}
    const context = {levels:set?.levels, boss:true, targetHp:.6, enemies:1, exCasts:1, nsCasts:1}
    const foe = {...context, target:{ArmorType:env.boss.armor, BulletType:env.boss.bullet, Size:env.boss.size || 'Large'}}
    const self = {...context,boss:false,ally:true,target:p.ctx}
    const a = baseStats(p,set,self)
    rotation(set,p,foe,self,a,env)
    p.set = set
    p.debuffs = []
    p.buffs = []
    p.cc = p.certainCC = p.ccNs = p.ccBoost = 0
    p.direct = p.heal = p.shield = p.reposition = p.cleanse = p.groupHeal = p.groupShield = 0
    p.focus = p.cover = p.break = p.groupAtk = false
    p.exTarget = rules.target
    const power = (num(panel.ccPower,100)+num(a.OppressionPower_Base)) * (1+num(a.OppressionPower_Coefficient)/10000)
    const ccRate = env.key==='hovercraft' || env.key==='hod' && env.hard ? power/100 : 1
    const ex = set?.forms?.[set?.rule?.enemy || 0] || set?.ex
    p.overload = !!ex?.Effects?.some(e=>e.Type==='CostOverload')
    for (const [k,skill] of [['ex',ex], ['ns',set?.ns], ['ss',set?.ss]]) {
      if (!skill) continue
      const triggered = !['manual','always','start'].includes(skill.Trigger?.kind)
      const reliability = k==='ex' ? 1 : triggered ? (k==='ns' ? .64 : .45) : .94
      for (const e of selectedEffects(skill,foe)) {
        if (e.Type==='CrowdControl') {
          const secs = num(e.duration)*num(e.chance,1)*ccRate
          if (k==='ex') {
            p.cc+=secs
            if (num(e.chance,1)>=1) p.certainCC+=secs
          } else p.ccNs+=secs*reliability
        }
        if (e.Type==='ConcentratedTarget') p.focus=true
        if (e.Type==='Summon' && e.SummonId===99999) p.cover=true
        if (e.Type==='DamageDebuff' && e.duration>0) p.debuffs.push(channel(e,k))
        if (e.Type!=='Buff' || !isFoe(e) || !e.Stat || !(e.value<0)) continue
        const ch = channel(e,k)
        p.debuffs.push(ch)
        if (e.Stat==='DefensePower_Coefficient') p.break=true
        p.buffs.push({ch,e,k,reliability,enemy:true})
      }
      const allies=selectedEffects(skill,self).slice()
      // Restrictions on an ally buff describe the recipient, not the caster. Defer
      // these checks until a carry is chosen (e.g. support targeting DamageDealer).
      for (const e of skill.Effects) {
        if (e.Type==='Buff' && e.Restrictions && e.Group==null && !allies.some(a=>a===e || a.index!=null && a.index===e.index))
          allies.push(e)
      }
      for (const e of allies) {
        if (e.Type==='Dispel' && (isSelf(e)||isAlly(e))) p.cleanse = isAlly(e) ? 2 : 1
        if (!isAlly(e) && !e.Target?.includes('AllySupport')) continue
        if (e.Reposition?.includes('AllyMain') && k==='ex') p.reposition = isMulti(skill,e) ? 2 : 1
        if (e.Type==='Shield' && isAlly(e)) {
          p.shield = Math.max(p.shield, k==='ex' ? 1 : .5)
          if (k==='ex' && isMulti(skill,e)) p.groupShield=1
        }
        if (['Heal','Regen'].includes(e.Type) && isAlly(e)) {
          const amount = root.BADamage?.heal?.(panel,null,{a,scale:e.scale}) ?? panel.heal*e.scale
          if (k==='ex' && e.Type==='Heal' && !e.ZoneDuration && amount>0)
            p.direct=Math.max(p.direct,amount)
          if (amount>0) {
            p.heal = Math.max(p.heal, k==='ex' ? 1 : .38)
            if (isMulti(skill,e)) p.groupHeal=Math.max(p.groupHeal,k==='ex' ? 1 : .5)
          }
        }
        if (e.Type!=='Buff' || !e.Stat || !(e.value>0)) continue
        if (e.Stat==='OppressionPower_Coefficient') p.ccBoost=Math.max(p.ccBoost,e.value/10000)
        if (k==='ex' && isMulti(skill,e) && ['AttackPower_Coefficient','AttackSpeed_Coefficient'].includes(e.Stat))
          p.groupAtk = true
        p.buffs.push({ch:channel(e,k),e,k,reliability,enemy:false})
      }
    }
    // Rule-only snapshots still distinguish passive support from direct attacks.
    if (!set) {
      if (s.role==='Healer') p.heal=.45
      for (const e of rules.effects || []) {
        const stat = {atk:'AttackPower_Coefficient',def:'DefensePower_Coefficient',crit:'CriticalDamageRate_Coefficient',
          damage:'EnhanceExDamageRate_Base'}[e.kind]
        if (!stat) continue
        const enemy=e.kind==='def', pct=at(e.pctByLevel,exLv)
        if (enemy) p.break=true
        p.buffs.push({ch:e.group || 'ex.'+stat, k:'ex', reliability:.65, enemy,
          e:{Stat:stat,Target:[enemy?'Enemy':'AllyMain'],duration:e.duration,value:100*(pct ?? (enemy?-20:20))}})
      }
    }
    p.debuffs=unique(p.debuffs)
    p.utility=p.heal>0 || p.half>0 || p.regen>0 || p.passive>0 || p.break || p.shield>0 ||
      p.buffs.some(b=>!b.enemy && b.k==='ex') || p.tank
  }

  // Rank buffs only when the chosen carry is an eligible beneficiary. Occurrences
  // with equal skill channel and stat compete for the same part of the score.
  function support(p, main, env) {
    const effects = []
    let priority=0, best=0, label=''
    const rawDef = env.def * Math.max(.1,1-main.ignore)
    const def = rawDef/(rawDef+1666.67)
    for (const b of p.buffs) {
      const {e,enemy,k,ch} = b
      if (!enemy) {
        if (!e.Target?.includes(main.front?'AllyMain':'AllySupport')) continue
        if (main===p && !isSelf(e)) continue
        if (root.BASkills?.matches && !root.BASkills.matches(e,{target:main.ctx,ally:true,
          levels:p.set?.levels,team:[main.m,p.m],exCasts:1,nsCasts:1})) continue
      }
      let value=0, name=''
      const v = Math.abs(e.value)/10000
      const critical = Math.max(.12,main.crit)
      switch (e.Stat) {
        case 'AttackPower_Coefficient': if(!enemy) {value=v*21;name='加攻'} break
        case 'CriticalDamageRate_Coefficient': value=v*23*critical;name='暴伤';break
        case 'CriticalPoint_Coefficient': value=v*11*Math.max(0,1-main.crit);name='暴击';break
        case 'EnhanceExDamageRate_Base': value=v*29*main.exPart;name='EX 增伤';break
        case 'EnhanceBasicsDamageRate_Base': value=v*29*(1-main.exPart);name='普攻增伤';break
        case 'AttackSpeed_Coefficient': value=v*18*(1-main.exPart);name='攻速';break
        case 'DefensePower_Coefficient': if(enemy) {value=v*53*def;name='减防'} break
        case 'CriticalDamageResistRate_Coefficient': if(enemy){value=v*12*critical;name='降暴伤抵抗'}break
        case 'DodgePoint_Coefficient': if(enemy && env.boss.evade>main.panel.accuracy){value=v*10;name='降回避'}break
        case 'DamagedRatio2_Coefficient': if(enemy && env.key!=='chesed'){value=v*24;name='易伤'}break
        case 'ReduceWeakDamagedRate_Base': if(enemy && main.type===2){value=v*23;name='弱点增伤'}break
        default:
          if (!enemy && main.type===2 && e.Stat==='Enhance'+main.student.attack+'Rate_Base') {
            value=v*17;name='特效'
          }
      }
      if (!(value>0)) continue
      const duration = k==='ex' ? clamp(.8 + num(e.duration)/90,.85,1.23) : 1
      value *= duration*b.reliability*(k==='ex' ? clamp(1.15-.05*p.cost,.6,1.1) : 1)
      if (k==='ex') priority+=value
      if (value>best) {best=value;label=name}
      effects.push({ch,value})
    }
    const half=main.front && main!==p && p.half ? Math.max(0,Math.floor(main.cost/2)*Math.min(p.half,2)-p.cost*.6) : 0
    const onDemand=half*3.4
    if (onDemand>best) {label='减费';best=onDemand}
    const boost=effects.reduce((a,b)=>a+b.value,0)+onDemand
    return {effects, half:onDemand, boost, priority:priority+onDemand, label}
  }

  // Score weights here are search preferences, never claimed to be in-game modifiers.
  function mechanicValue(p, env) {
    let v=0
    if (env.cc) v += Math.min(24,p.cc*2.2)+Math.min(4,p.ccNs)+p.ccBoost*7
    if (env.healing) v += p.direct ? 21+Math.min(10,p.direct/4500)-p.cost : 0
    if (env.area && p.area) v += Math.min(10,p.power*10)
    if (env.key==='chesed') v+=p.sweep*24
    switch (env.key) {
      case 'binah': if (p.break) v+=10; break
      case 'kurokage': v+=p.groupHeal*24 + (p.break?7:0); break
      case 'gregorius': v+=p.debuffs.length*8; break
      case 'shirokuro': v+=(p.cover ? 15 : 0)+p.reposition*8; break
      case 'goz': v+=p.reposition*9+p.groupShield*14+(p.focus ? 12 : 0); break
      case 'perorodzilla': v+=p.cleanse ? (p.tank?23:10):0; break
      case 'kaiten': v+=Math.min(12,p.hits);break
      case 'hovercraft': v+=Math.min(8,p.hits/2);break
      case 'yesod': v+=p.groupAtk?11:0;break
      case 'nightmare': v+=p.tank?20+Math.min(7,p.panel.evade/300):0;break
    }
    return v
  }

  // A tiny exact feasibility pass over identity groups prevents beam pruning from
  // losing a full legal team when the last available slot requires a borrowed member.
  function completions(seed, pool, weights) {
    const groups = new Map()
    for (const p of pool) {
      if (!allowed(seed,p)) continue
      const id = group(p)
      if (!groups.has(id)) groups.set(id,[])
      groups.get(id).push(p)
    }
    const start = {f:seed.filter(fronts).length,b:seed.filter(specials).length,
      loan:seed.some(p=>p.borrow),value:0,party:seed}
    const stateKey = s=>s.f*6+s.b*2+Number(s.loan)
    const states = new Map([[stateKey(start),start]])
    for (const variants of groups.values()) {
      const previous = [...states.values()]
      for (const p of variants) for (const old of previous) {
        if (p.borrow && old.loan || (p.front ? old.f>=4 : old.b>=2)) continue
        const f=old.f+Number(p.front), b=old.b+Number(!p.front), loan=old.loan||p.borrow
        const key=f*6+b*2+Number(loan), value=old.value+(weights?.get(p)?.value || 0)
        if (states.has(key) && states.get(key).value>=value) continue
        states.set(key,{f,b,loan,value,party:[...old.party,p]})
      }
    }
    const all=[...states.values()]
    const size=Math.max(...all.map(r=>r.f+r.b))
    return all.filter(r=>r.f+r.b===size)
  }

  function metrics(party, main, weights, env) {
    const effects = Object.create(null)
    const seen = env.key==='gregorius' ? new Set() : null
    let score=main.power*71, sub=0, dealers=0, utility=0, cheap=0, expensive=0, support=0
    let cc=0,certainCC=0,ccPower=0,ccNs=0,direct=0,heal=0,groupHeal=0,shield=0,move=0,focus=0,cover=0
    let tanks=0,bulk=0,cleanse=0,defense=0,area=0,aoe=0,hits=0,teamAtk=0,sweep=0
    let regen=0, first=0, initial=0, perMember=0, half=0, bonus=0, passive=0, partyRegen=0
    for (const p of party) {
      const w=weights.get(p)
      if (p!==main) {
        sub=Math.max(sub,p.power)
        score+=p.power*3
      }
      if (p.dealer) dealers++
      if (p.utility) utility++
      if (p.cost<=3) cheap++
      if (p.cost>=5) expensive++
      if (p.tank) tanks++
      if (p.front) {
        if (p.tank || p.student.position==='Front') bulk=Math.max(bulk,p.resist)
        if (p.risk>=2) score -= 3*clamp(1.15-p.resist,.3,1)
      }
      if (p.break) defense++
      if (p.cost>8) score -= 3
      if (p.area) {
        area=Math.max(area,p.power)
        aoe+=p.power
        sweep=Math.max(sweep,p.sweep*clamp(.4+p.power*1.8,.42,1))
      }
      if (p.groupAtk) teamAtk++
      if (p.focus) focus=1
      if (p.cover) cover=1
      cc+=p.cc
      certainCC+=p.certainCC
      ccNs+=p.ccNs
      ccPower=Math.max(ccPower,p.ccBoost)
      direct=Math.max(direct,p.direct)
      heal=Math.max(heal,p.heal)
      groupHeal=Math.max(groupHeal,p.groupHeal)
      shield=Math.max(shield,p.shield*.4+p.groupShield*.6)
      move=Math.max(move,p.reposition)
      cleanse=Math.max(cleanse,p.cleanse ? (p.tank?2:1) : 0)
      hits=Math.max(hits,p.hits)
      if (seen) for (const ch of p.debuffs) seen.add(ch)
      for (const e of w.effects) {
        const old = effects[e.ch] || 0
        if (e.value>old) {
          effects[e.ch]=e.value
          support+=e.value-old
        }
      }
      if (!env.manual) {
        partyRegen+=num(p.m.regen,num(p.student.regen,700))
        let self=p.passive
        if (p.costs.passiveByCount && (p.m.stars??5)>=3) {
          let n=0
          for (const o of party) {
            if (p===o) continue
            if (p.costs.redWinter && o.student.school==='RedWinter' ||
                p.costs.heavyStriker && o.front && o.student.armor==='HeavyArmor') n++
          }
          self=num(at(p.costs.passiveByCount[Math.min(n,3)],p.m.ss || 10),self)
        }
        passive+=self
      }
      half=Math.max(half,w.half)
      initial=Math.max(initial,p.initial)
      perMember=Math.max(perMember,p.perMember)
      first=Math.max(first,p.discount)
      regen=Math.max(regen,p.regen)
      bonus+=p.bonus
    }
    if (env.key==='hovercraft' || env.key==='hod' && env.hard) {
      cc*=1+ccPower
      certainCC*=1+ccPower
    }
    const opening = (initial || perMember*party.length)+first*Math.max(0,party.length-1)
    // Only one team-wide regeneration channel applies. A manual rate overrides it.
    score += 1.05*support + half + 70*regen + Math.min(13,passive/62)
      + Math.min(8,bonus*1.9) + opening*1.75*env.shortFight
      + clamp((partyRegen-party.length*700)/120,-12,10)*(env.manual?0:1)
    score += sub*(env.area||env.key==='nightmare'?17:10)
      + Math.min(3,cheap)*1.5 - Math.max(0,expensive-2)*3.3
      + Math.min(1,bulk)*4.5 + Math.min(1,tanks)*1.3
    score += (heal*4+shield*3)*clamp(1+env.pressure/15000,1,3)
    if (dealers>2 && !env.area) score-=(dealers-2)*3.5
    if (dealers>3 && env.area) score-=(dealers-3)*2.5
    if (party.length>=4 && !utility) score-=38
    if (party.length>=4 && dealers===party.length) score-=38
    if (!main.dealer && dealers>0) score-=19
    if (main.type===2) score+=10
    else if (main.type<1) score-=15
    if (env.def>=2500 && defense) score+=6*(1-main.ignore)
    if (env.area) score+=Math.min(area,1)*17+Math.min(1.5,aoe)*8
    // A feasible mechanic takes precedence over swapping in another support.
    let missing=0
    if (env.cc) {
      if (!(cc>0)) missing++
      else if (env.key==='hod' && env.ccNeed && certainCC+1e-6<env.ccNeed) missing++
      if (certainCC>0) score+=5
      score+=cc>0?30:0
      const desired = env.ccNeed || (env.key==='yesod'?4:10)
      score+=Math.min(1,(cc+Math.min(4,ccNs*.65))/desired)*25+Math.min(4,ccNs*.8)
    }
    if (env.healing) {
      if (!(direct>0)) missing++
      score+=direct>0 ? 34+Math.min(1,direct/(env.lamp||35000))*14 : heal*10
    }
    switch(env.key) {
      case 'binah': if (env.def>=2500 && defense) score+=9;break
      case 'chesed': if (!area) missing++;score+=Math.min(1.8,aoe)*8+32*sweep;break
      case 'goz':
        if (shield<1) missing++
        if (move<2) missing++
        score+=move*14+shield*21+focus*17
        break
      case 'shirokuro':
        if (!move && !cover) missing++
        score+=move*11+cover*15;break
      case 'gregorius':
        if (!seen.size) missing++
        score+=Math.min(5,seen.size)*13;break
      case 'kurokage':
        if (groupHeal<1) missing++
        if (!area) missing++
        score+=groupHeal*31+heal*5;break
      case 'perorodzilla':
        if (!area) missing++
        if (!cleanse) missing++
        score+=cleanse*16;break
      case 'kaiten': score+=Math.min(15,hits)*1.45;break
      case 'hovercraft': score+=Math.min(18,hits)*.69;break
      case 'yesod': score+=Math.min(1,teamAtk)*15;break
      case 'nightmare':
        if (tanks<2) missing+=2-tanks
        score+=Math.min(2,tanks)*23
        for (const p of party) if (p.tank) score+=Math.min(10,num(p.panel.evade)/230)
        break
    }
    if (!Number.isFinite(score)) score=-1e5
    return {score,missing}
  }

  function anchors(roster, env) {
    const {pool,fixed}=roster
    const allowedPool=pool.filter(p=>fixed.includes(p) || fixed.filter(x=>x.front===p.front).length<(p.front?4:2))
    let leaders=allowedPool.filter(p=>p.dealer)
    if (!leaders.length) leaders=allowedPool
    const ordered = (a,b)=> b.power-a.power || a.id-b.id
    leaders.sort(ordered)
    const selected = leaders.slice(0,6)
    const include = p=>{if(p && !selected.includes(p)) selected.push(p)}
    include(leaders.find(p=>!p.borrow))
    include(leaders.find(p=>p.front))
    if (env.area) include(leaders.find(p=>p.area))
    if (env.key==='gregorius') include(leaders.find(p=>!p.front && p.area))
    for (const p of fixed) if (p.dealer) include(p)
    return selected
  }

  function rankForMain(pool, main, env) {
    const weights = new Map()
    for (const p of pool) {
      const b=support(p,main,env)
      const mechanic=mechanicValue(p,env)
      const value=b.boost + p.power*10 + p.regen*64 + (p.initial+6*p.perMember+p.discount*5)*1.65*env.shortFight
        + p.passive/64 + Math.min(6,p.bonus*1.8) + mechanic + 2*p.heal + p.shield + (p.tank?1:0)
        - Math.max(0,p.cost-3)*.8 - (p.risk>=2?1.75:0)
      weights.set(p,{...b,value,mechanic,id:p.id,p})
    }
    return weights
  }

  const byQuality=(a,b)=>a.missing-b.missing || b.score-a.score || (a.key<b.key?-1:a.key>b.key?1:0)

  function candidates(roster, env) {
    const {pool,fixed} = roster
    const all = new Map()
    const possible = completions(fixed,pool)
    const maxSize = possible[0].party.length
    const leaders=anchors(roster,env)
    for (const witness of possible) {
      const alt=top(witness.party,p=>p.power)
      if (alt && !leaders.includes(alt) && !leaders.some(p=>witness.party.includes(p))) leaders.push(alt)
    }
    for (const main of leaders) {
      const seed=fixed.includes(main) ? fixed : [...fixed,main]
      const weights=rankForMain(pool,main,env)
      const endings=completions(seed,pool,weights).filter(r=>r.party.length===maxSize)
      if (!endings.length) continue
      const add = node => {
        if (node.party.length!==maxSize) return
        const prev=all.get(node.key)
        if (!prev || byQuality(node,prev)<0)
          all.set(node.key,{...node,main,weights})
      }
      const evaluate=(party,key=partyKey(party))=>({...metrics(party,main,weights,env),party,key})
      const sorted=[...weights.values()].sort(descending).map(x=>x.p)
      const lists=[true,false].map(front=>{
        const list=sorted.filter(p=>p.front===front && allowed(seed,p))
        // Keep alternative coverage even when the top support cards share a channel.
        return unique([...list.slice(0,18),...list.filter(p=>!p.borrow).slice(0,6),
          ...list.filter(p=>weights.get(p).mechanic>=9).slice(0,9),
          ...list.filter(p=>p.regen>0 || p.half>0).slice(0,4),
          ...endings.flatMap(r=>r.party.filter(p=>p.front===front && !seed.includes(p)))])
      })
      for (const witness of endings) add(evaluate(witness.party))
      const layouts = unique(endings.map(r=>r.f))
      for (const count of layouts) {
        let nf=count-seed.filter(fronts).length, nb=maxSize-count-seed.filter(specials).length
        let beam=[evaluate(seed)]
        while ((nf>0 || nb>0) && beam.length) {
          const front=nb===0 || nf>nb
          if (front) nf--
          else nb--
          const expanded=new Map()
          for (const row of beam) for (const p of lists[front?0:1]) {
            if (!allowed(row.party,p)) continue
            const party=[...row.party,p], key=partyKey(party)
            if (!expanded.has(key)) expanded.set(key,evaluate(party,key))
          }
          beam=[...expanded.values()].sort(byQuality).slice(0,20)
        }
        for (const row of beam) add(row)
      }
    }
    return [...all.values()].sort(byQuality)
  }

  function arrange(row, roster, env) {
    const {main,party,weights}=row
    const slots=roster.slots.slice()
    const free=party.filter(p=>!slots.includes(p))
    const order={Front:0,Middle:1,Back:2}
    free.sort((a,b)=>(order[a.student.position]??3)-(order[b.student.position]??3) ||
      Number(b.tank)-Number(a.tank) || b.power-a.power || a.id-b.id)
    for (const p of free) {
      let empty=slots.findIndex((v,i)=>!v && (i<4)===p.front)
      if (env.key==='nightmare' && p.front && p.tank && slots.slice(0,2).some(x=>x?.tank)) {
        const other=slots.findIndex((v,i)=>!v && i>=2 && i<4)
        if (other>=0) empty=other
      }
      slots[empty]=p
    }
    const lead=slots.indexOf(main)
    const priorities=slots.map((p,i)=>{
      if (!p) return null
      const w=weights.get(p)
      let value=w.priority+(p.bonus>0?4:0) + (p.cost<=2?2:0) - p.cost*.65
      if (env.healing && p.direct) value+=28
      if (env.cc && p.cc>0) value+=21+Math.min(12,p.cc)
      if (env.key==='gregorius') value+=p.debuffs.length*9
      if (env.key==='chesed' && p.area) value+=8+17*p.sweep
      if (env.key==='goz' && p.groupShield) value+=20
      if (env.key==='kurokage' && p.groupHeal) value+=12
      if (env.key==='shirokuro' && p.reposition>1) value+=8
      if (env.key==='yesod' && p.groupAtk) value+=8
      if (env.key==='binah' && p.break && p.buffs.some(b=>b.k==='ex' && b.enemy)) value+=5
      if (p.half && main.front && main.cost>=4 && p!==main) value+=20
      if (i===lead) value+=10
      return {id:i,value}
    }).filter(active).sort(descending)
    const other=priorities.map(t=>t.id).filter(i=>i!==lead)
    const deck=[...other.slice(0,2),lead,...other.slice(2)]
    const team=slots.map(p=>p ? clone(p.m) : null)
    return {...row,slots,team,deck,lead}
  }

  // Probe a legal opening using the same hand transitions and fees as the editor.
  // These steps stay internal and are never offered as the user's actual schedule.
  function probe(row, plan, data, env, setup=false) {
    const engine=root.BAEngine, combat=root.BACombat
    if (!engine?.run || !engine?.targetFor) return
    const {slots,deck,team,lead}=row
    const limit=Math.min(env.duration,Math.max(30,Math.min(56,env.goal)))
    const trial={...plan,boss:env.boss,team,deck,steps:[],duration:limit,goal:limit,
      terrain:env.terrain,mode:'expected'}
    const casts=Array(6).fill(0)
    const front=slots.map((p,i)=>p?.front?i:null).filter(active).sort((a,b)=>slots[b].power-slots[a].power)
    let result=engine.run(trial,data,{lean:true})
    let last=-1, open=0
    for (let n=0; n<10; n++) {
      const options=[]
      for (const c of result.choices || []) {
        const i=c.actor, p=slots[i]
        if (!p) continue
        const position=deck.indexOf(i)
        let value=20-position*2.1-6*casts[i]-.7*c.cost
        if (i===lead && n>1) value+=9
        if (setup) {
          if (!casts[i] && i!==lead) value+=Math.min(21,row.weights.get(p).priority)
          if (i===lead && n<3) value-=6
          if (i===lead && n>=3 && !casts[i]) value+=13
          if (i!==lead && p.half && !casts[i]) value+=11
        }
        if (i===lead && c.form>0 && c.cost===0) value+=50
        if (c.source!==i) value+=14
        if (i===last && c.cost>0 && c.source===i) value-=9
        if (i!==lead && p.half && !casts[i] && row.main.cost>=4) value+=10
        if (env.healing && p.direct && !casts[i]) value+=15
        if (env.cc && p.cc && !casts[i]) value+=15
        options.push({choice:c,value,id:i})
      }
      let moved=false
      for (const o of options.sort(descending)) {
        const c=o.choice, p=slots[o.id], actor=o.id
        const step={actor}
        if (c.source!=null && c.source!==actor) step.source=c.source
        let aim=engine.targetFor(trial,actor,data)
        if (['ally','other'].includes(p.exTarget)) {
          const canHit=i=>i!==actor || p.exTarget==='ally'
          aim=lead<4 && canHit(lead) ? lead : front.find(canHit)
          if (aim==null) continue
        }
        if (aim!=null) step.target=aim
        if (p.id===20060) {
          const second=front.find(i=>i!==aim)
          if (second==null || aim==null) continue
          step.target2=second
        }
        if (!casts[actor] && n<2 && row.weights.get(p).priority>10 && !p.half &&
           !p.direct && !p.cc && p!==row.main && row.main.cost>=4) {
          step.minCost=Math.min(9,Math.max(5,c.cost+row.main.cost-1))
        }
        if (setup && n>0 && actor===lead) {
          const previous=slots[last]
          if (previous?.half || row.weights.get(previous)?.priority>10) step.wait=2.7
        }
        trial.steps.push(step)
        let candidate=engine.run(trial,data,{lean:true})
        if (!candidate.valid && step.minCost) {
          delete step.minCost
          candidate=engine.run(trial,data,{lean:true})
        }
        if (!candidate.valid) {
          trial.steps.pop()
          continue
        }
        result=candidate
        casts[actor]++
        last=actor
        moved=true
        open++
        break
      }
      if (!moved) break
    }
    const check={cards:open,main:casts[lead]>0,blocked:0,casualties:0}
    if (!row.probe) row.probe=check
    if (!open || !combat?.simulate || !root.BASkills || !root.BAAction || !root.BABoss ||
        !root.BADamage || !root.BAStats || !env.boss.hp || !front.length ||
        row.party.some(p=>!p.set || !data.stats?.[p.id]?.base)) return
    const params={mode:'expected',detail:false}
    const sim=root.BALab?.recast&&engine===root.BAEngine&&combat===root.BACombat?
      root.BALab.recast(trial,result,data,params).battle:combat.simulate(trial,result,data,params)
    check.blocked=sim.blockedCasts?.length || 0
    check.casualties=sim.students?.filter(x=>x?.deadAt!=null).length || 0
    const impact=num(sim.damage)/Math.max(8,sim.kill ?? limit)
    if (row.impact==null || impact>row.impact) {
      row.probe=check
      row.impact=impact
    }
  }

  // Penalize near-identical parties, while preserving a small range of the strongest fits.
  function diverse(rows, count) {
    const chosen=[]
    const left=rows.slice()
    while (chosen.length<count && left.length) {
      let best=-Infinity, at=0
      for (let i=0;i<left.length;i++) {
        const row=left[i]
        let overlap=0, sameMain=0
        for (const prev of chosen) {
          const common=row.party.filter(p=>prev.party.includes(p)).length
          overlap=Math.max(overlap,common)
          sameMain+=Number(row.main.id===prev.main.id)
        }
        const penalty = sameMain*8
        const score=row.score-penalty-Math.max(0,overlap-3)*5.5
        if (score>best) {at=i;best=score}
      }
      chosen.push(left.splice(at,1)[0])
    }
    return chosen
  }

  function explain(row, env) {
    const {party,main,team,deck,weights,probe}=row
    const warnings=[], parts=[]
    const names = pred => party.filter(pred).map(p=>p.name).slice(0,2).join('、')
    const find = (pred,fn)=>top(party.filter(pred),fn)
    const lead = element[main.student.attack]
    const fit = main.type===2 ? '克制' : main.type>1 ? '有利' : main.type<1 ? '受抵抗' : ''
    const affinity = main.mood!==1 ? '，'+(terrains[env.terrain] || '')+'×'+Number(main.mood.toFixed(2)) : ''
    parts.push(main.name+(main.dealer?'主攻':'暂作输出')+(lead ? '（'+lead+fit+affinity+'）':''))
    if (!main.dealer) warnings.push('当前组合没有输出定位的学生，请检查火力。')
    if (main.type<1) warnings.push('主攻属性受抵抗，建议更换攻击类型或补充合适的借用学生。')
    if (env.cc) {
      const cc=names(p=>p.cc>0)
      if (cc) parts.push(cc+'负责控制')
      else warnings.push('缺少对当前装甲生效的主动控制，普通技能和手动控制事件需另核。')
      if (party.some(p=>p.cc>p.certainCC)) warnings.push('含概率控制，实战可能需要补控。')
      if (env.key==='hod') {
        const dose=party.reduce((sum,p)=>sum+p.certainCC,0) *
          (env.hard ? 1+Math.max(...party.map(p=>p.ccBoost)):1)
        if (env.ccNeed && dose>0 && dose+.01<env.ccNeed)
          warnings.push('按可核实的 EX 控制估算，一轮可能填不满控制槽，请预留补控。')
        warnings.push('先累计控制再爆发，前置塔与目标切换需手动核对。')
      }
      if (env.key==='hovercraft') warnings.push('若藻阶段看控制，船体阶段看命中段数。导弹和引导装置需另排。')
      if (env.key==='yesod') warnings.push('灯柱控制与支援机范围增益需现场确认。')
    }
    if (env.healing) {
      const h=find(p=>p.direct>0,p=>p.direct)
      if (h) {
        parts.push(h.name+(env.key==='hieronymus'?'可安排绿灯治疗':'可安排加热器治疗'))
        if (env.lamp && h.direct<env.lamp*.99) warnings.push('单次基础治疗可能不足以点亮绿灯，请检查追加治疗和练度。')
      }
      else warnings.push('缺少可核实的主动 EX 治疗，不能依靠自疗或被动奶完成装置机制。')
      warnings.push(env.key==='hieronymus' ? '请按实际绿灯受疗添加圣遗物事件，检查站位和减疗期。'
        : '请手排加热器的治疗，核对温度和冰块时机。')
    }
    if (env.area) {
      const area=find(p=>p.area,p=>env.key==='chesed'?p.sweep:p.power)
      if (area) parts.push(area.name+'打范围')
      else warnings.push('未找到带范围伤害的 EX，清场或多目标输出可能不足。')
    }
    if (env.def>=1800) {
      const defense=names(p=>p.break)
      if (defense) parts.push(defense+'减防')
      else warnings.push('敌方防御较高，未找到可靠减防，请核对穿防或其他增伤手段。')
    }
    if (env.key==='gregorius') {
      const debuff=names(p=>p.debuffs.length>=2) || names(p=>p.debuffs.length>0)
      if (debuff) parts.push(debuff+'施加减益')
      else warnings.push('缺少能对首领生效的减益。')
      warnings.push('检查减益同组覆盖、唱诗班传伤与管风琴转向。')
    }
    if (env.key==='goz' || env.key==='shirokuro') {
      const move=names(p=>p.reposition>1)
      if (move) parts.push(move+'带队换位')
      if (env.key==='goz') {
        if (!move || !party.some(p=>p.groupShield)) warnings.push('群体位移或群盾不全，列车与分身阶段请检查生存。')
        warnings.push('真身、站位和护盾覆盖请按实战调整。')
      } else warnings.push('滚球反弹和躲避路线需按实战安排。')
    }
    if (env.key==='chesed') warnings.push('前置波次须手动标记，开核前请留费。')
    if (env.key==='kurokage') {
      const heal=names(p=>p.groupHeal>=1)
      if (heal) parts.push(heal+'群疗')
      else warnings.push('缺少主动群疗，请核对威压与混乱。')
    }
    if (env.key==='perorodzilla') {
      const clear=names(p=>p.cleanse)
      if (clear) parts.push(clear+'可净化')
      else warnings.push('缺少解除弱化手段，请另外安排光线承受位。')
      warnings.push('小佩洛洛命中数和传伤需额外核对。')
    }
    if (env.key==='kaiten') warnings.push('机甲阶段请检查多段破盾次数。')
    if (env.key==='drumbarka') warnings.push('暂按本体装甲选人，请核对不同部位的装甲与破坏时点。')
    if (env.key==='nightmare') warnings.push('检查左右分队的生存和制动杆集火时间。')
    const buffer=find(p=>p!==main && weights.get(p).label && weights.get(p).label!=='减防',p=>weights.get(p).boost)
    if (buffer) parts.push(buffer.name+weights.get(buffer).label)
    const generator=find(p=>p.regen>0,p=>p.regen)
    if (generator) parts.push(generator.name+'加快回费')
    if (party.filter(p=>p.regen>0).length>1) warnings.push('后排同类回费增益只取最高一项。')
    if (party.some(p=>p.overload)) warnings.push('透支效果未计入选队收益，请按实际余额核对。')
    if (party.length<6) warnings.push('仅能安排 '+party.filter(fronts).length+' 名前排、'+party.filter(specials).length+' 名后排，其余留空。')
    if (!party.some(fronts)) warnings.push('没有前排学生，无法正常开始战斗。')
    if (party.length>=4 && party.every(p=>p.dealer)) warnings.push('本套均为输出定位，缺少专职支援。')
    if (party.some(p=>!p.set)) warnings.push('部分学生缺少技能详情，仅按已有面板与规则估算。')
    if (probe) {
      if (!probe.cards) warnings.push('短轴检查未能出牌，请检查起手目标、费用和时限。')
      else if (!probe.main && main.exPart>.5) warnings.push('短轴检查未能打出主攻 EX，请调整起手和回费。')
      if (probe.blocked || probe.casualties) warnings.push('短轴检查出现技能受阻或退场，请调整走位和起手。')
    }
    return {team,deck,reason:parts.join('，')+'。',warnings:unique(warnings),
      carry:row.lead, borrowedSlot:team.findIndex(m=>m?.borrowed===true)}
  }

  function suggest(plan={},members=[],data=root.BAData,options={}) {
    const warnings=[]
    const warn=msg=>{if (!warnings.includes(msg)) warnings.push(msg)}
    const empty={teams:[],warnings}
    if (!Array.isArray(data?.students)) {
      warn('缺少学生索引，无法自动编队。')
      return empty
    }
    const keep=clamp(Math.trunc(num(options.keep,4)),1,4)
    const available=roster(plan,members,data,options,warn)
    if (!available) return empty
    const env=encounter(plan,data)
    if (!env.weak) warn('未指定可识别的首领装甲，按中性属性筛选。')
    if (!env.mode) warn('已关闭自动效果，编队不计算技能减费或回费增益。')
    if (plan.autoBoss===false && env.key && env.key!=='custom') warn('队伍仍参考关卡需求，短轴检查沿用手动首领机制。')
    if (env.manual) warn('沿用手填回费率，不按队员常驻回费加成排序。')
    for (const p of available.pool) profile(p,env,data)
    const max=Math.max(1,...available.pool.map(p=>p.output))
    for (const p of available.pool) p.power=Math.pow(p.output/max,.68)
    const scored=candidates(available,env)
    if (!scored.length) {
      warn('在当前名单和锁定位置下没有可用组合。')
      return empty
    }
    const best=scored[0]
    const subset=scored.filter(r=>r.missing===best.missing && r.score>=best.score-40)
    const shortlist=diverse(subset,16).map(row=>arrange(row,available,env))
    if (best.party.length<6) warn('名单、借用或互斥形态限制下无法凑满 4+2，已尽量填满可用槽位。')
    if (best.missing) warn('部分关卡机制缺少合适人选，建议核对队伍提示。')
    if (options.probe!==false && (!root.BAEngine?.run || !root.BACombat?.simulate))
      warn('短轴复核模块不完整，按已知面板和技能筛选。')
    if (options.probe!==false) {
      for (const row of shortlist) {
        try {
          probe(row,plan,data,env)
          if (row.impact!=null) probe(row,plan,data,env,true)
        }
        catch (_) { warn('有候选未能完成引擎短轴检查，仅按面板和技能筛选。') }
      }
      const maximum=Math.max(0,...shortlist.map(r=>num(r.impact)))
      for (const row of shortlist) {
        if (!row.probe) continue
        if (!row.probe.cards) row.score-=18
        row.score-=Math.min(10,row.probe.blocked*4+row.probe.casualties*4)
        if (maximum && Number.isFinite(row.impact)) row.score+=21*Math.sqrt(row.impact/maximum)
      }
      shortlist.sort(byQuality)
    }
    return {teams:diverse(shortlist,keep).map(r=>explain(r,env)),warnings}
  }

  const api={suggest}
  root.BADraft=api
  if (typeof module==='object' && module.exports) module.exports=api
})(globalThis)
