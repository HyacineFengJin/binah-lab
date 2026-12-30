;(function(root) {
'use strict'
// Costs use 30 Hz frames. A queued buff can change what is affordable mid-wait.
const HZ=30, EPS=1e-8, toTick=t=>Math.ceil(t*HZ-0.00004), seconds=n=>n/HZ
const catalog=new WeakMap()
function index(data){
  const students=data.students??data
  if(!catalog.has(students))catalog.set(students,new Map(students.map(s=>[s.id,s])))
  return catalog.get(students)
}
function info(m,data=root.BAData){return m&&index(data).get(m.id)}
function label(m,data=root.BAData){return m?.name||info(m,data)?.cn||(m?'学生 '+m.id:'空位')}
function defaultMember(id){return {id,level:85,stars:5,weapon:50,bond:20,gear:[7,7,7],ex:5,ns:10,ps:10,ss:10,item:0}}
function name(plan,i,data){return label(plan.team[i],data)}
function skill(m,key){return Math.max(1,Math.min(key==='ex'?5:10,m[key]??(key==='ex'?5:10)))}
function amount(f,k,level){return f[k+'ByLevel']?.[level-1]??f[k]??0}
function base(m,data=root.BAData){return m?.cost??info(m,data)?.cost?.[skill(m,'ex')-1]??3}
function deckOf(plan){
  const active=plan.team.flatMap((m,i)=>m?[i]:[])
  return [...new Set([...(plan.deck||[]).filter(i=>active.includes(i)),...active])]
}
function targetFor(plan,i,data=root.BAData,retired){
  const {team}=plan, rule=data.rules?.[team[i]?.id]
  if(rule?.target==='self')return i
  if(team[i]?.id!==20060&&!['ally','other'].includes(rule?.target))return null
  const others=team.flatMap((m,a)=>a<4&&m&&a!==i&&!retired?.has(a)?[a]:[])
  return others.find(a=>info(team[a],data)?.role==='DamageDealer')??others[0]??(i<4&&rule.target==='ally'?i:null)
}
function extension(m,rule,kind){
  const w=rule?.weaponExtend
  if(!w||w.kind!==kind||m.stars<5||(m.weaponStars??(m.weapon>=40?2:0))<2)return 1
  return 1+(w.byLevel?.[skill(m,'ps')-1]??w.rate??0)
}
function economy(plan,data=root.BAData) {
  const team=plan.team, active=deckOf(plan), auto=plan.autoEffects!==false
  const fees=team.map(m=>auto&&m?data.rules?.[m.id]?.fee||{}:{})
  const contributions=Array(team.length).fill(0)
  let teamBonus=0, first=0, firstEach=0, cap=10, regenSources=0
  for(const i of active){
    const m=team[i], f=fees[i], ss=skill(m,'ss'), ns=skill(m,'ns')
    if(i>=4&&(m.stars??5)===5&&(m.weaponStars??(m.weapon>50?4:0))>=4)cap+=0.5
    if(f.teamRegen)regenSources++
    teamBonus=Math.max(teamBonus,amount(f,'teamRegen',ss))
    first=Math.max(first,amount(f,'initial',ns))
    firstEach=Math.max(firstEach,amount(f,'initialPerMember',ns))
    const k=f.redWinter?'redWinter':f.heavyStriker?'heavyStriker':null
    let n=0
    if(k)for(const a of active){
      if(i===a)continue
      const s=info(team[a],data)
      if(k==='redWinter'?s?.school==='RedWinter':(a<4&&s?.armor==='HeavyArmor'))n++
    }
    n=Math.min(n,3)
    contributions[i]=(m.regen??info(m,data)?.regen??700)+(f.passiveByCount?.[n]?.[ss-1]??(amount(f,'passive',ss)+(k?amount(f,k,ss)*n:0)))
  }
  const initial=first||firstEach*active.length
  const manual=Number.isFinite(plan.rate)&&plan.rate>0
  // SchaleDB EN0010{Insane,NotInsane}Passive02. Same stat coefficients
  // are added before per-student rounding. No presumed heater uptime.
  const frontRate=plan.autoBoss!==false&&plan.boss?.mechanic==='geburah'?0.25:0
  const multiplier=contributions.map((_,i)=>1+teamBonus+(i<4?frontRate:0))
  const per=contributions.map((n,i)=>Math.round(n*multiplier[i]))
  const rate=manual?plan.rate:per.reduce((a,b)=>a+b,0)/10000
  return {rate,cap,fees,initial,teamBonus,regenSources,per,contributions,multiplier,frontRate,manual,active}
}
function clips(effects){
  const groups=new Map()
  effects.sort((a,b)=>a.start-b.start||a.i-b.i)
  for(const e of effects){
    if(!e.group)continue
    const key=e.group+'@'+(e.target??e.recipient??'unknown'),old=groups.get(key)
    if(old&&old.end>e.start){old.fullEnd=old.end;old.end=e.start;old.replacedBy=e.i}
    groups.set(key,e)
  }
  return effects
}
function run(plan,data=root.BAData,options={}){
  const {lean=false}=options,team=plan.team,auto=plan.autoEffects!==false
  const {fees,active,cap,rate,initial,teamBonus,manual,per,contributions,multiplier,frontRate,regenSources}=economy(plan,data)
  const rows=[],effects=[],points=[],errors=[],warnings=[],changes=[]
  const warn=s=>{if(!lean&&s&&!warnings.includes(s))warnings.push(s)}
  const duration=plan.duration??180,limit=Math.floor(duration*HZ+EPS)
  const opening=toTick(plan.opening??2),gap=toTick(plan.gap??0.2),refill=toTick(plan.refill??0.3)
  const startCost=Math.min(cap,(plan.startCost??0)+initial)
  const hand=active.slice(0,3),queue=active.slice(3),ready=hand.map(()=>0)
  const deadAt=team.map((_,i)=>options.deadAt?.[i]??null)
  const stuns=team.map((_,i)=>options.stuns?.[i]||[])
  const retired=new Set(),history=[]
  const interrupts=(a,t,stop)=>deadAt[a]!=null&&deadAt[a]<=stop+EPS||
    stuns[a]?.some(e=>e.start>t+EPS&&e.start<=stop+EPS)
  const bonus=team.map(()=>0),discounts=team.map(()=>null),changed=team.map(()=>0)
  let previous=null,tick=0,cost=startCost,overflow=Math.max(0,(plan.startCost??0)+initial-cap),spent=0
  let pending=[],currentRate=rate,totalWaste=0,chain=null
  const view=()=>chain?[...chain.views()]:hand.slice()
  function cardLog(){
    if(lean)return
    const cards=view(),old=history.at(-1)
    if(old&&cards.length===old.hand.length&&cards.every((x,i)=>x===old.hand[i]&&ready[i]===old.ready[i]&&hand[i]===old.sources[i]))return
    history.push({t:seconds(tick),hand:cards,sources:hand.slice(),ready:ready.slice()})
  }
  function mark(t=tick,c=cost) {
    if(lean)return
    const last=points[points.length-1]
    if(!last||last.t!==seconds(t)||Math.abs(last.cost-c)>EPS)points.push({t:seconds(t),cost:c})
  }
  function later(t,fn){
    const at=Math.max(tick,toTick(t))
    if(!Number.isFinite(at)||at>limit)return
    let j=pending.length
    while(j&&pending[j-1].at>at)j--
    pending.splice(j,0,{at,fn})
  }
  function discount(target,count,kind,value,label){
    if(!team[target]||retired.has(target)||!(count>0))return
    const old=discounts[target]
    discounts[target]={count,kind,value,label}
    if(!lean)changes.push({t:seconds(tick),kind:'discount',target,count,label,value,previous:old?.count||0})
  }
  function rateBonus(i,n) {
    if(manual)return
    bonus[i]=n
    let sum=0
    for(const a of active)if(!retired.has(a))sum+=Math.round((contributions[a]+bonus[a])*multiplier[a])
    currentRate=sum/10000
    if(!lean)changes.push({t:seconds(tick),kind:'rate',target:i,rate:currentRate})
  }
  function accrue(to){
    const from=Math.max(tick,opening)
    if(to>from){
      if(tick<opening)mark(opening)
      const raw=cost+(to-from)*currentRate/HZ
      if(raw>cap+EPS){
        overflow+=raw-cap
        if(cost<cap-EPS)mark(from+(cap-cost)*HZ/currentRate,cap)
      }
      cost=Math.min(cap,raw)
    }
    tick=to
    mark()
  }
  function advance(to) {
    let count=0
    while(pending.length&&pending[0].at<=to){
      if(++count>5000)throw Error('同一时刻出现过多未完成的技能事件')
      const next=pending.shift()
      accrue(next.at)
      next.fn(seconds(tick))
      cardLog()
    }
    accrue(to)
  }
  const systemEvents=options.events?.slice()||[]
  for(const a of active){
    if(deadAt[a]!=null)systemEvents.push({kind:'death',time:deadAt[a],target:a})
    for(const s of stuns[a])systemEvents.push({kind:'stun',target:a,time:s.start,duration:s.end-s.start})
  }
  if(auto&&root.BAChain?.applies(plan))chain=root.BAChain.create({plan,data,hand,queue,ready,later,discount,warn,options:{...options,events:systemEvents}})
  for(const a of active)if(deadAt[a]!=null)later(deadAt[a],at=>{
    retired.add(a)
    const q=queue.indexOf(a)
    if(q>=0)queue.splice(q,1)
    const slot=hand.indexOf(a)
    if(slot>=0){
      const next=queue.shift()
      if(next==null){hand.splice(slot,1);ready.splice(slot,1)}
      else{hand[slot]=next;ready[slot]=seconds(tick+refill)}
    }
    ++changed[a]
    rateBonus(a,0)
    if(!lean)changes.push({kind:'retire',t:at,target:a,rate:currentRate})
    warn('退场后移出该学生的牌，按队首补位。补位时长沿用当前补牌设置，退场同刻的顺序仍需录像确认。')
  })
  const resolve=s=>chain?chain.resolve(s,seconds(tick)):{actor:s.actor,source:s.source??s.actor,slot:hand.indexOf(s.actor),form:0}
  const inUse=new Set(),exclusive=new Set()
  if(!active.length)errors.push('请先选择上场的学生')
  if(active.filter(i=>team[i].borrowed).length>1)errors.push('一次只能借入一名助战')
  if(frontRate&&!manual)warn('格武拉前排回费力增加 25%，供热器过载和低温症未计入。')
  if(plan.deck&&active.join(',')!==plan.deck.join(','))warn('已补齐或清理缺失的出牌顺序')
  if(regenSources>1)warn('多个同类全队回费副技能只计最高等级效果')
  if(manual)warn('手动回费率生效，临时回费提升已停用')
  if(!auto)warn('已关闭自动费用机制和特殊卡牌，按常规牌序计算')
  for(const i of active){
    const m=team[i],f=fees[i],st=info(m,data)
    if(inUse.has(m.id))errors.push(name(plan,i,data)+' 重复上场')
    inUse.add(m.id)
    if(st?.exclusive&&exclusive.has(st.exclusive))errors.push(name(plan,i,data)+' 与队内另一形态不能同时上场')
    if(st?.exclusive)exclusive.add(st.exclusive)
    if((st?.slot||m.slot)&&(st?.slot||m.slot)!==(i<4?'striker':'special'))errors.push(name(plan,i,data)+' 的站位不正确')
    if(!st)warn(name(plan,i,data)+' 为自定义成员，技能需要手动校正')
    if(f.firstOthers)later(f.firstLag||0,()=>{
      for(const a of active)if(i!==a)discount(a,1,'flat',f.firstOthers,name(plan,i,data))
    })
  }
  cardLog()
  mark()
  advance(0)
  function pricing(a,source,form,step){
    const m=team[a],raw=m?base(m,data):0,d=discounts[a]
    const full=chain?chain.price(a,source,form,raw):raw
    let actual=full
    if(d?.count>0)actual=d.kind==='half'?Math.ceil(full/2):Math.max(0,full-d.value)
    return {base:full,cost:step.cost??actual,discount:d?.count>0?d.label:null,override:step.cost!=null}
  }
  function apply(row,step){
    const {i,actor:a,id,ex,target,t}=row,m=team[a],rule=data.rules?.[id]
    let f=fees[a]
    if(row.form===1&&f.form1)f=f.form1
    if(row.secondBase&&f.onSecondBase){
      f={...f.onSecondBase,lag:(info(m,data)?.durationTicks??80)/HZ+f.onSecondBase.nsLag}
      warn('睡衣诺亚按第二次普通 EX 后立即接普通技能估算回费，未计普通技能中断')
    }
    if(f.nearestOthers){
      const others=active.filter(n=>n<4&&n!==a).sort((x,y)=>x-y).slice(0,f.nearestLimit)
      later(t+(step.delay??f.nearestLag),at=>{
        if(interrupts(a,t,at))return
        for(const j of others)discount(j,1,'flat',f.nearestOthers,name(plan,a,data))
      })
    }
    const lag=step.delay??f.lag??0
    if(f.half&&target!=null)later(t+lag,at=>{
      if(!interrupts(a,t,at))discount(target,amount(f,'half',ex),'half',0.5,name(plan,a,data))
    })
    if(f.bonus&&!manual){
      const duration=step.duration??(f.duration*(f.extendBonus?extension(m,rule,'buff'):1))
      later(t+lag,at=>{
        if(interrupts(a,t,at))return
        const k=++changed[a]
        rateBonus(a,amount(f,'bonus',skill(m,f.bonusSkill||'ss')))
        later(at+duration,()=>{if(k===changed[a])rateBonus(a,0)})
      })
    }
    if(lean)return
    const formWindows=rule?.formEffects?.[row.form]??rule?.effects
    const windows=auto&&formWindows?.length?formWindows:(step.duration?[{label:step.note||'自定义效果',kind:'other'}]:[])
    const stance=auto&&rule?.stance
    if(stance&&(stance.refreshForms.includes(row.form)||stance.endForms.includes(row.form))){
      const last=effects.findLast(e=>e.actor===a&&e.stance&&e.end>t)
      if(last){last.fullEnd=last.end;last.end=t;last.replacedBy=i}
    }
    for(const ef of windows){
      if(ef.minEx>ex)continue
      const recipient=ef.recipient??rule?.formTargets?.[row.form]??rule?.target
      const who=recipient==='self'?a:recipient==='enemy'?-1:['team','area','back'].includes(recipient)?null:target
      const span=step.duration??amount(ef,'duration',ex)*extension(m,rule,ef.extensionKind)
      const start=seconds(toTick(t+(step.delay??ef.lag??0)))
      if(!(span>0)||interrupts(a,t,start))continue
      const isStance=!!stance&&recipient==='self'&&ef.kind==='other'&&(row.form===stance.startForm||ef.refresh)
      const cc=isStance&&stance.cancelOnCC?stuns[a]?.find(x=>x.start>start)?.start:null
      const end=Math.min(start+span,cc??Infinity,who!=null&&who>=0?deadAt[who]??Infinity:Infinity)
      if(end>start)effects.push({i,actor:a,target:who,recipient,start,end,label:ef.label,kind:ef.kind,
        stance:!!isStance,estimated:ef.lag==null&&step.delay==null,group:ef.group,pct:ef.pctByLevel?.[ex-1]})
    }
  }
  const busy=team.map(()=>0)
  const steps=plan.steps||[]
  for(let i=0;i<steps.length;i++){
    const step=steps[i],a=step.actor,m=team[a],id=m?.id
    const rule=data.rules?.[id]
    let target=step.target??targetFor(plan,a,data,retired)
    const request=toTick(step.time??0)
    const trigger=Math.max(previous==null?0:previous+gap,request,(previous??0)+toTick(step.wait??0))
    const minCost=step.minCost??0
    let reason='',hold='',controlUntil=0,pick={source:step.source??a,slot:hand.indexOf(a),form:0}
    let quote={base:m?base(m,data):0,cost:step.cost??(m?base(m,data):0)}
    if(!m)reason='未选择学生'
    else if(auto&&['ally','other'].includes(rule?.target)&&(target==null||target>=4||!team[target]||(target===a&&rule.target==='other')))reason='需要选择可用的前排目标'
    else if(target!=null&&!team[target])reason='指定的目标不在队中'
    else if(minCost>cap)reason='等费超过当前费用上限'
    else if(trigger>limit)reason='指定时刻已超出战斗时限'
    let spins=0
    while(!reason){
      if(++spins>5000)throw Error('无法确定第 '+(i+1)+' 次出牌的时间')
      if(retired.has(a)){reason=name(plan,a,data)+' 已退场';break}
      if(retired.has(target)&&step.target==null){
        target=targetFor(plan,a,data,retired)
        if(target==null){reason='需要选择仍在场的前排目标';break}
      }
      if(retired.has(target)||retired.has(step.target2)){reason='指定的学生已退场';break}
      pick=resolve(step.target===target?step:{...step,target})
      const {source,slot,form}=pick
      if(slot<0||pick.reason||(!chain&&source!==a)){
        if(pending.length&&pending[0].at<=Math.max(trigger,controlUntil)){advance(pending[0].at);continue}
        reason=pick.reason||'当前手牌没有'+name(plan,a,data)
        break
      }
      quote=pricing(a,source,form,step)
      if(!Number.isFinite(quote.cost)||quote.cost<0){reason='技能费用无效';break}
      const need=Math.max(quote.cost,minCost)
      const afford=need<=cost+EPS?tick:(currentRate<=0||need>cap+EPS)?Infinity:
        Math.max(tick,opening)+Math.ceil((need-cost)*HZ/currentRate-EPS)
      const draw=toTick(ready[slot]??0),lock=Math.max(busy[a],toTick(pick.earliest??0))
      const due=Math.max(tick,trigger,draw,lock,afford,controlUntil)
      if(pending.length&&pending[0].at<=due){
        advance(pending[0].at)
        continue
      }
      if(due>limit||!Number.isFinite(due)){
        reason=need>cap?'技能费用高于上限':'战斗结束前无法出牌'
        break
      }
      const blocked=stuns[a]?.find(x=>x.start<=seconds(due)+EPS&&x.end>seconds(due)+EPS)
      if(blocked){
        controlUntil=Math.max(due+1,toTick(blocked.end))
        continue
      }
      if(due>trigger)hold=due===controlUntil?'等待控制结束':due===draw?'等待补牌':due===lock?'等待上次动作结束':due===afford?'等待回费':'等待效果'
      else if(previous!=null&&previous+gap>request&&step.time!=null)hold='前一步或最小间隔'
      advance(due)
      break
    }
    const {slot,source,form=0}=pick
    const before=cost,t=reason?null:seconds(tick)
    const row={i,id,ex:m?skill(m,'ex'):0,actor:a,source,form,target,target2:step.target2??null,
      t,slot,hand:view(),sources:hand.slice(),next:null,before,after:before,...quote,
      requested:step.time??null,ready:ready[slot]??0,late:t!=null&&step.time!=null?Math.max(0,t-step.time):0,
      overflow:reason?0:overflow,valid:!reason,reason,hold,rate:currentRate,controlUntil:controlUntil?seconds(controlUntil):null}
    rows.push(row)
    if(reason){
      errors.push('第 '+(i+1)+' 步 · '+reason)
      row.handAfter=row.hand.slice()
      continue
    }
    spent+=row.cost
    cost=Math.max(0,cost-row.cost)
    mark()
    row.after=cost
    totalWaste+=overflow
    overflow=0
    previous=tick
    if(discounts[a]?.count>0)discounts[a].count--
    const secs=form>0?data.skills?.[id]?.Ex?.ExtraSkills?.filter(s=>s.Type==='Ex')[form-1]?.Duration:info(m,data)?.durationTicks
    busy[a]=tick+(auto?secs||0:0)
    if(!chain?.cast(row,step)){
      queue.push(source)
      hand[slot]=queue.shift()
      ready[slot]=seconds(tick+refill)
    }
    apply(row,step)
    advance(tick)
    cardLog()
    row.handAfter=view()
    row.next=row.handAfter[slot]??null
    row.nextReady=ready[slot]
    if(quote.override)warn('含手填费用，实际技能可能无法按相同费用释放')
  }
  const cards=view(),sources=hand.slice(),handReady=ready.slice(),deck=queue.slice()
  const choices=cards.map((actor,slot)=>{
    const source=sources[slot],s={actor,source,target:targetFor(plan,actor,data)},r=resolve(s)
    const form=r.form??0,q=pricing(actor,source,form,s)
    return {actor,source,form,slot,...q,ready:Math.max(ready[slot],r.earliest||0,seconds(busy[actor]||0))}
  })
  const lastCost=cost,end=seconds(previous??0),nextRate=currentRate
  const status=chain?.status?.()
  if(!lean)advance(limit)
  return {rows,effects:clips(effects),errors,warnings,points,changes,history,deadAt,stuns,rate,per,initial,teamBonus,
    cap,startCost,end,hand:cards,sources,handReady,deck,choices,nextRate,spent,lastCost,status,
    overflow:totalWaste,finalCost:cost,valid:!errors.length}
}
function handAt(replay,t){
  const s=replay.history?.findLast(row=>row.t<=t+EPS)
  if(!s)return []
  return s.hand.map((actor,slot)=>({actor,slot,source:s.sources[slot],ready:s.ready[slot],waiting:s.ready[slot]>t+EPS}))
}
function costAt(replay,t){
  const p=replay.points
  if(!p?.length)return null
  if(t<0)return p[0].cost
  let lo=0,hi=p.length
  while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(p[mid].t<=t+EPS)lo=mid
    else hi=mid
  }
  const a=p[lo],b=p[hi]
  if(!b||a.t===b.t)return a.cost
  return a.cost+(b.cost-a.cost)*(t-a.t)/(b.t-a.t)
}
function permutations(xs){
  if(xs.length<2)return [xs]
  return xs.flatMap((x,i)=>permutations(xs.filter((_,j)=>i!==j)).map(rest=>[x,...rest]))
}
function fitDeck(plan,data=root.BAData,{keepFirst=false}={}){
  const order=deckOf(plan)
  let best=null
  // Permuting the visible three cards leaves legal orders unchanged. Keep
  // those slots in the player's original order when several solutions fit.
  for(const d of permutations(order)){
    const h=d.slice(0,3)
    if(!h.every((x,i)=>i===0||order.indexOf(x)>order.indexOf(h[i-1])))continue
    if(keepFirst&&h.some((x,i)=>x!==order[i]))continue
    const r=run({...plan,deck:d},data,{lean:true})
    const prefix=r.rows.findIndex(row=>!row.valid)
    const failed=r.rows.filter(row=>!row.valid).length
    const fit={deck:d,prefix:prefix<0?r.rows.length:prefix,failed,valid:r.valid,end:r.end}
    if(!best||fit.prefix>best.prefix||(fit.prefix===best.prefix&&failed<best.failed))best=fit
    if(fit.valid)break
  }
  return best
}
const api={run,fitDeck,costAt,handAt,info,label,defaultMember,base,economy,deckOf,targetFor,HZ,toTick}
root.BAEngine=api
if(typeof module==='object'&&module.exports)module.exports=api
})(globalThis)
