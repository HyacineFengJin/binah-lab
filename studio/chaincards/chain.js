;(function(root){
  'use strict'

  // Physical card owners are unique. A Rio copy only changes the visible caster.
  const KOKONA=10050, TOKI=10062, HANAKO=10074, HINA=10086, HIYORI=10102
  const NOA=10109, NERU=10111, MIKA=10122, ARIS=10134, SHUN=10143
  const KISAKI=10145, KOKORO=10149, RIDER=16014, RABU=16018
  const IROHA=20016, RIO=20041, IBUKI=20060, RANA=26017
  // Fallback data for installations without a full skills table.
  const ticks={
    [KOKONA]:[127], [TOKI]:[100,166], [HANAKO]:[115], [HINA]:[45,65,85,35],
    [HIYORI]:[190], [NOA]:[80,80], [NERU]:[133,229], [MIKA]:[0,112,5,120],
    [ARIS]:[0,238,120], [SHUN]:[96,96], [KISAKI]:[215,210], [KOKORO]:[100,100],
    [RIDER]:[145,131], [RABU]:[0,94,74], [RIO]:[201], [IBUKI]:[30,190], [RANA]:[330,330]
  }
  const extraCosts={
    [TOKI]:[5], [HINA]:[0,0,0], [NOA]:[3], [NERU]:[4], [MIKA]:[2,0,4],
    [ARIS]:[4,4], [SHUN]:[3], [KISAKI]:[0], [KOKORO]:[2], [IBUKI]:[3],
    [RIDER]:[5], [RABU]:[4,2], [RANA]:[5]
  }
  const fps=30
  const ceilFrame=t=>Math.ceil(t*fps-1e-7)/fps
  const applies=plan=>!!(plan && plan.autoEffects!==false && plan.team?.some(m=>ticks[+m?.id]))

  function create({plan,data=root.BAData,hand,queue,ready,later,discount,warn,options={},critTimes}){
    const team=plan.team, ids=team.map(m=>+m?.id || 0)
    const refill=Math.max(0,Number(plan.refill??.3))
    const state=ids.map(()=>({form:0,until:0,uses:0,lock:0,revision:0}))
    const hanako=ids.indexOf(HANAKO), kokona=ids.indexOf(KOKONA), ibuki=ids.indexOf(IBUKI)
    const rider=options.ibukiMount===false?-1:ids.indexOf(RIDER), rana=ids.indexOf(RANA)
    const isMounted=i=>i===rider&&rider>=0&&state[i].form===1
    const vehicles=(rider>=0||rana>=0)
      ?ids.map(id=>id===IROHA||data?.students?.find(s=>+s.id===id)?.role==='Vehicle'):[]
    const once=new Set()
    function note(msg){
      if(!once.has(msg)){once.add(msg);warn?.(msg)}
    }
    function striker(i){
      if(!Number.isInteger(i)||!team[i]||state[i].deadAt!=null||isMounted(i))return false
      const slot=team[i].slot??data?.students?.find(m=>+m.id===ids[i])?.slot
      return slot?slot==='striker':i<4
    }
    const forms=ids.map(id=>{
      const ex=data?.skills?.[id]?.Ex
      return [ex,...(ex?.ExtraSkills??[]).filter(s=>s.Type==='Ex')]
    })
    function duration(a,f){
      return (forms[a]?.[f]?.Duration??ticks[ids[a]]?.[f]??0)/fps
    }
    const sourceActor=s=>state[s]?.copy??s
    const views=()=>hand.map(sourceActor)
    function resolve(step,at){
      const actor=step.actor, s=state[actor], id=ids[actor]
      let source=step.source??actor
      if(step.source==null && (!hand.includes(actor)||sourceActor(actor)!==actor)){
        const candidate=hand.find(owner=>sourceActor(owner)===actor)
        if(candidate!=null)source=candidate
      }
      const slot=hand.indexOf(source)
      let form=s?.form??0
      const fail=reason=>({actor,source,slot:-1,form,reason})
      if(s?.deadAt!=null)return fail('施放者已退场。')
      if(state[source]?.deadAt!=null)return fail('这张牌的持有者已退场。')
      if(!team[actor] || slot<0 || sourceActor(source)!==actor){
        if(ids[source]===RIO && state[source]?.copy!=null && actor===source)
          return fail('莉音的牌位还被副本占用，先使用副本。')
        return fail(source===actor?'这位学生的牌不在手中。':'指定的副本不在手中或已用完。')
      }
      if(id===RIO&&!striker(step.target))return fail('莉音要选择一名上场的前排学生。')
      if(id===IBUKI && !form){
        if(!striker(step.target))return fail('泳装伊吹首次指定一至两名前排好友。')
        if(step.target2!=null&&(!striker(step.target2)||step.target2===step.target))
          return fail('泳装伊吹的第二名好友须是另一名前排学生。')
      }
      if(id===MIKA){
        const self=step.target===actor
        form=step.form || (self?(s.until?2:1):3)
        if(![1,2,3].includes(form))return fail('泳装未花可选进入连射、解除连射或射击。')
        if(form===1&&s.until)return fail('泳装未花已经处于连射姿态。')
        if(form===2&&!s.until)return fail('泳装未花还没有进入连射姿态。')
      }else if(id===ARIS||id===RABU){
        form=step.form || (step.target===actor?2:1)
        if(![1,2].includes(form))return fail(id===ARIS?'临战爱丽丝可选择射击或蓄能。':'兰舞可选择攻击或召唤。')
        if(id===ARIS&&form===2&&s.uses>=2)return fail('临战爱丽丝已蓄满两层。')
      }else if(step.form!=null&&step.form!==form){
        return fail('指定的 EX 形态与当前状态不符，当前为形态 '+form+'。')
      }
      // The main engine checks complete stun intervals itself. Standalone
      // callers may instead supply a chronological list of resolved events.
      const control=options.stuns==null?s.stunUntil??0:0
      const earliest=Math.max(s.lock,control,ready[slot]??0,source===actor?0:state[source].copyReady??0)
      return {actor,source,slot,form,earliest}
    }
    function price(actor,source,form,base){
      const id=ids[actor], s=state[actor]
      let amount=base
      if(form){
        const costs=forms[actor]?.[form]?.Cost
        amount=costs?.[(team[actor].ex??5)-1]??extraCosts[id]?.[form-1]??base
      }
      if(id===MIKA&&form===3&&s.until)amount=s.uses<2?4:s.uses<4?6:10
      return Math.max(0,amount-(source!==actor&&ids[source]===RIO?1:0))
    }
    // Expiry discards the real card. A retained copy follows the changed form.
    function discard(actor,t){
      if(state[actor].deadAt!=null)return
      const pos=hand.indexOf(actor)
      if(pos<0)return
      queue.push(actor)
      hand[pos]=queue.shift()
      ready[pos]=ceilFrame(t+refill)
    }
    function clearForm(s){
      s.form=0;s.until=0;s.uses=0;s.revision++
    }
    function expire(actor,t,redraw=true){
      clearForm(state[actor])
      if(redraw)discard(actor,t)
    }
    function arm(actor,t,seconds,redraw=true){
      const s=state[actor], revision=++s.revision
      s.until=ceilFrame(t+seconds)
      later(s.until,at=>{
        if(s.deadAt==null&&s.revision===revision)expire(actor,at,redraw)
      })
    }
    function forceDraw(row){
      const {actor,source,slot,t}=row
      if(actor!==source){
        const pos=queue.indexOf(actor)
        if(pos<0)return false  // The actual card was already in hand.
        queue.splice(pos,1)
        queue.push(source)
        hand[slot]=actor
      }
      ready[slot]=ceilFrame(t+refill)
      row.redraw=true
      return true
    }

    // A transformed Rio card remains owned by Rio. Reverting changes the
    // face in place and never consumes the normal draw pile.
    function revertCopy(owner,at){
      const s=state[owner]
      if(s.copy==null)return
      if(s.copyReady>at)note('莉音复制完成前受阻，按副本未生成、莉音原牌留手估算。')
      delete s.copy
      delete s.copyReady
      const pos=hand.indexOf(owner)
      if(pos>=0)ready[pos]=Math.max(at,s.lock)
    }
    // The engine alone removes physical cards on retirement. Invalidate
    // timed state here so a stale timeout cannot discard the replacement.
    function retire(a,at){
      const s=state[a]
      if(s.deadAt!=null)return
      clearForm(s)
      s.deadAt=at
      s.stunUntil=0
      if(a===kokona){s.nsRevision++;s.stampRevision++;s.stamps=0}
      if(ids[a]===IROHA&&isMounted(rider))clearForm(state[rider])
      if(s.copy!=null){delete s.copy;delete s.copyReady}
      state.forEach((other,i)=>{if(other.copy===a)revertCopy(i,at)})
      if(ibuki>=0&&state[ibuki].buddies.includes(a)){
        state[ibuki].buddies=state[ibuki].buddies.filter(b=>b!==a)
        note('泳装伊吹只保留在场好友，退场后同职业加成仍需核对。')
      }
    }
    function stun(a,at,until){
      const s=state[a]
      if(s.deadAt!=null)return
      s.stunUntil=Math.max(s.stunUntil??0,until)
      if(a===kokona){s.nsRevision++;s.stampRevision++}
      if(ids[a]===HINA&&s.form){
        expire(a,at)
        note('礼服日奈受控时解除姿态，按原牌回队尾、莉音副本保留估算。')
      }
      if(ids[a]===RIO&&s.copy!=null&&at<s.copyReady)revertCopy(a,at)
    }
    // Resolved controls take precedence over planned boss actions. A planned
    // stun may have been cancelled by a phase change or groggy in combat.
    // Even an explicit empty events array is authoritative. In particular
    // the first pass of the damage/rotation loop has no resolved control yet.
    const planned=options.events==null&&options.stuns==null?plan.boss?.events??[]:[]
    const events=new Map()
    for(const e of [...planned,...(options.events??[])]){
      if(e?.kind!=='death'&&e?.kind!=='stun')continue
      const raw=e.time??e.t
      if(!Number.isFinite(raw)||raw<0)continue
      const time=ceilFrame(raw), isDeath=e.kind==='death'
      const span=e.duration??e.value??(e.until!=null?e.until-raw:null)
      if(!isDeath&&span!=null&&(!Number.isFinite(span)||span<=0))continue
      const targets=!isDeath&&e.target==null?[0,1,2,3]:[e.target]
      for(const a of targets){
        if(!Number.isInteger(a)||!team[a])continue
        const key=e.kind+'-'+a+'-'+time
        const until=isDeath?time:ceilFrame(raw+(span??0))
        if(!events.has(key)||events.get(key).until<until)events.set(key,{time,until,a,isDeath})
      }
    }
    // A fatal hit and a stun on the same tick must not consume two cards.
    for(const e of [...events.values()].sort((x,y)=>x.time-y.time||Number(y.isDeath)-Number(x.isDeath))){
      later(e.time,at=>e.isDeath?retire(e.a,at):stun(e.a,at,e.until))
    }

    function addStamp(){
      const s=state[kokona]
      if(s.deadAt!=null)return
      if(++s.stamps<5)return
      s.stamps=0
      team.forEach((m,a)=>{if(m&&a!==kokona&&state[a].deadAt==null&&!isMounted(a))discount(a,1,'flat',1,'心奈 · 五枚印章')})
    }
    const manualStamps=Array.isArray(options.kokonaStampTimes)
    if(kokona>=0){
      const s=state[kokona]
      s.stamps=0;s.nsRevision=0;s.stampRevision=0
      if(manualStamps){
        for(const t of options.kokonaStampTimes)if(Number.isFinite(t)&&t>=0)later(t,addStamp)
      }else{
        const input=options.critTimes??critTimes
        if(!Array.isArray(input))note('心奈缺少实战暴击时间，只统计 EX 印章。')
        else{
          const times=input.filter(t=>Number.isFinite(t)&&t>=0).sort((a,b)=>a-b)
          for(let i=99;i<times.length;i+=100){
            later(times[i],at=>{
              if(s.deadAt!=null)return
              const rev=s.nsRevision
              const start=Math.max(at,s.lock,s.stunUntil??0)
              later(start+(data?.skills?.[KOKONA]?.Public?.Duration??89)/fps,()=>{
                if(s.nsRevision===rev)addStamp()
              })
            })
          }
        }
        note('心奈盖章帧尚未确认，暂在动作结束计入。普通技能盖章前插入 EX 会取消该枚。')
      }
    }
    if(hanako>=0)state[hanako].water=0
    if(ibuki>=0)Object.assign(state[ibuki],{buddies:[],shells:0,flower:false})
    const toki=ids.indexOf(TOKI)
    if(toki>=0)state[toki].redrawAfter=35

    // Vehicle changes replace the skill in place, never a redraw. Expiration
    // models the maximum lifetime; destruction is not inferred from enemy ATK.
    function vehicle(owner,t,lifetime){
      for(const a of [rider,rana]){
        if(a<0||state[a].deadAt!=null)continue
        const active=a===rider?ids[owner]===IROHA:owner===rana
        if(active){
          state[a].form=1
          arm(a,t,lifetime,false)
        }else if(state[a].form)clearForm(state[a])
      }
    }
    if(rana>=0){
      const ns=data?.skills?.[RANA]?.Public
      const lifetime=(ns?.Effects?.find(f=>f.Type==='Summon')?.Duration??50000)/1000
      for(let t=0;t<=Math.min(plan.duration??180,1800);t+=60){
        later(t,at=>{
          if(state[rana].deadAt==null&&!(state[rana].stunUntil>at))vehicle(rana,at,lifetime)
        })
      }
      note('拉娜的载具按开场及每 60 秒召唤、在场 50 秒估算，未计提前击破与召唤动作延迟。')
    }

    function cast(row,step){
      const {actor:a,source,slot,t,form:f}=row, id=ids[a], s=state[a]
      const copied=source!==a && ids[source]===RIO
      if(copied){
        delete state[source].copy
        delete state[source].copyReady
        row.copied=true
      }
      // Seeing another card for the same caster does not cancel their EX.
      if(ticks[id]||copied||state.some(st=>st.copy===a)){
        s.lock=ceilFrame(t+duration(a,f))
      }
      if(hanako>=0 && a!==hanako && state[hanako].deadAt==null){
        const h=state[hanako]
        const prior=h.water
        h.water=Math.min(200,prior+40)
        if(Math.floor(h.water/100)>Math.floor(prior/100))row.hanakoCharge=true
      }
      if(ibuki>=0 && state[ibuki].deadAt==null){
        const b=state[ibuki]
        if(!b.flower && row.cost>0 && b.buddies.includes(a)){
          b.shells+=3
          if(b.shells===12){b.flower=true;b.shells=0}
        }
      }
      let force=false, endHeldForm=false
      if(vehicles[a]&&id!==RANA){
        const limit=(forms[a][0]?.Effects?.find(f=>f.Type==='Summon')?.Duration??55000)/1000
        vehicle(a,t,step.duration>0?Math.min(limit,step.duration):limit)
        if(id===IROHA&&rider>=0)
          note('伊吹按开启搭乘计算，虎丸默认在场 55 秒。可用伊吕波本步持续时间标记提前离场。载具属性与伤害尚待校验。')
      }
      switch(id){
        case RIO:{
          s.copy=row.target
          s.copyReady=ceilFrame(t+115/fps)
          ready[slot]=Math.max(ceilFrame(t+refill),s.copyReady)
          row.copyReady=s.copyReady
          row.redraw=true
          note('莉音副本占用莉音手牌，约 3.83 秒后可用，共享本体形态和减费次数。')
          return true
        }
        case HINA:
          if(f<3){
            s.form=f+1
            arm(a,t,10)
            force=true
          }else{
            clearForm(s)
            endHeldForm=true
          }
          row.stanceUntil=s.until
          note('礼服日奈开演、第一枪和第二枪各刷新 10 秒。射击间隔先按各段动作时长估算。')
          break
        case IBUKI:
          if(!f){
            s.buddies=[row.target]
            if(step.target2!=null)s.buddies.push(step.target2)
            s.form=1
            force=true
          }
          row.buddies=s.buddies.slice()
          row.flower=s.flower
          break
        case KOKONA:{
          s.nsRevision++
          const rev=s.stampRevision
          if(!manualStamps)later(s.lock,()=>{if(s.stampRevision===rev)addStamp()})
          row.stampsBefore=s.stamps
          break
        }
        case HANAKO:
        case HIYORI:{
          if(id===HIYORI){
            const n=Math.floor(t/4.5+1e-8)
            s.water=Math.min(100,(s.water??0)+10*(n-(s.tick??0)))
            s.tick=n
          }
          row.gaugeBefore=s.water
          if(s.water>=100&&(!copied||queue.includes(a))){
            s.water-=100
            force=true
          }
          row.gaugeAfter=s.water
          break
        }
        case MIKA:
          if(f===1){
            s.uses=0
            arm(a,t,30)
            force=true
          }else if(f===2){
            clearForm(s)
            endHeldForm=true
          }else if(s.until){
            row.rapidShot=++s.uses
            force=true
          }
          row.stanceUntil=s.until
          break
        case ARIS:
          row.charge=s.uses
          if(f===2){s.uses++;force=true}
          else s.uses=0
          break
        case RABU:
          if(f===2)row.summonWeapon=['SG','AR','SR'][s.uses++%3]
          break
        case TOKI:
          if(!f){
            s.form=1;s.uses=0
            if(team[a].item>=2){
              force=t>=s.redrawAfter
              note('时的爱用品 T2 重抽按普通形态第 35 秒或退甲后估算，未核对普通技能被打断的情况。')
            }
          }else{
            row.armoredShot=++s.uses
            if(s.uses>=3){clearForm(s);s.redrawAfter=s.lock}
          }
          break
        case NERU:
          if(!f){
            s.form=1;s.uses=0
            arm(a,t,70,false)
            force=true
          }else row.duelStacks=s.uses=Math.min(5,s.uses+1)
          row.stanceUntil=s.until
          break
        case NOA:
          s.uses=(s.uses+1)%3
          s.form=s.uses===2?1:0
          if(s.form)row.secondBase=true
          note('睡衣诺亚按两次普通 EX 后切换一次强化 EX，未校正普通技能被打断。')
          break
        case SHUN:
          if(!f){
            s.form=1
            arm(a,t,9)
            force=true
          }else{
            row.budStage=Math.min(3,1+Math.floor((t-s.until+9+1e-8)/3))
            clearForm(s)
            endHeldForm=true
          }
          break
        case KISAKI:
          s.uses=(s.uses+1)%3
          s.form=s.uses?1:0
          break
        case KOKORO:
          s.form=1-f
          break
      }
      if(copied && endHeldForm && hand.includes(a)){
        discard(a,t)
        note('副本结束姿态时原牌与副本同时离手，暂按原牌先回队列。')
      }
      return force?forceDraw(row):false
    }
    function status(){
      return state.map((s,i)=>team[i]?{...s,...(s.buddies?{buddies:s.buddies.slice()}:{})}:null)
    }
    return {resolve,price,cast,views,status}
  }
  const api={applies,create}
  root.BAChain=api
  if(typeof module==='object' && module.exports)module.exports=api
})(globalThis)
