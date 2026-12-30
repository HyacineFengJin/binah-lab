;(function(root){
  'use strict'
  const E=root.BAEngine, S=root.BAShare
  const clone=o=>JSON.parse(JSON.stringify(o))
  function stage(record){
    const {stage,terrain,difficulty,duration,boss}=record
    return {stage,terrain,difficulty,duration,boss:clone(boss)}
  }
  function getStage(id,data=root.BAData){
    const found=data.raids.find(r=>r.boss.id===id)
    if(!found)throw Error('找不到关卡 '+id)
    return stage(found)
  }
  const ids=[10035,10059,13000,10007,20008,20020]
  const exampleInfo=[
    {key:'mika',title:'未花三轮速攻',line:'比纳 · 旧版 INSANE',desc:'跟着录像的 11 步看回费、补牌和每段伤害。',source:'https://www.bilibili.com/video/BV1VF411S7ZT/'},
    {key:'dress',title:'礼服日奈六连射',line:'轻甲比纳 · TORMENT',desc:'借莉音的副本再打一轮。用于检查连续抽牌。',source:'https://utaneweb.com/2025/03/20/2025-03-20-180000/'},
    {key:'hod',title:'控制后集火',line:'霍德 · INSANE',desc:'用控制技能开窗，检查主力能否吃满增伤。'},
    {key:'wakamo',title:'若藻蓄积伤害',line:'白黑 · INSANE',desc:'把爆发排在蓄积期间，比较技能结算。'},
    {key:'sandbox',title:'练习自定义关卡',line:'自定义 · 90 秒',desc:'练习避开无敌和眩晕，编辑护盾与易伤。'}
  ]
  function example(which='mika',data=root.BAData){
    const params={version:1,mode:'expected',seed:39,autoBoss:true,autoEffects:true,gap:0.2,refill:0.3,opening:2}
    if(which==='empty'){
      return S.clean({...params,...getStage('binah-insane-outdoor',data),team:Array(6).fill(null),deck:[],steps:[],title:'新建方案'})
    }
    if(which==='dress')return S.clean({...params,...clone(data.dress)})
    if(which==='mika'){
      const panels=[
        [3,0,17,[7,7,4],5,7,4,4],
        [5,50,50,[7,7,7],5,10,10,10],
        [5,30,17,[7,7,1],5,4,7,7],
        [5,50,16,[7,7,7],3,10,10,10],
        [5,30,18,[7,7,7],5,10,9,10],
        [5,40,14,[7,7,7],5,4,10,10]
      ]
      const team=panels.map(([stars,weapon,bond,gear,ex,ns,ps,ss],i)=>({id:ids[i],level:85,stars,weapon,bond,gear,ex,ns,ps,ss,item:0}))
      team[1].borrowed=true
      team[2].altBond=12
      const raid=getStage('binah-insane-outdoor-legacy',data)
      raid.boss.studentDebuffs={StabilityRate_Coefficient:-5000,AccuracyPoint_Coefficient:-2000}
      const times=[270,828,877,889,893,1311,1590,1599,1604,1727,1902]
      const steps=[0,4,1,5,2,0,1,5,4,2,1].map((actor,i)=>({actor,target:[0,4,5].includes(actor)?1:null,time:times[i]/30}))
      return S.clean({...params,...raid,title:'未花三轮速攻',team,deck:[1,0,3,4,2,5],steps,goal:67.633,
        gap:1/30,refill:4/30,notes:'夜明录像（BV1VF411S7ZT）· 国际服旧版 700 万。按观测窗内一组可行时刻扣费。借入未花的专三 50 级、T777、技能全满和茜另一形态羁绊 12 为试算值。第 4、8 步使用了 AUTO。67.633 秒为录像结束时刻。'})
    }
    const raid=which==='hod'?getStage('hod-insane-urban',data):getStage('shirokuro-insane-indoor',data)
    const key=exampleInfo.find(x=>x.key===which)
    let team,deck,steps,notes='用于机制演示。练度和出牌顺序均为自拟。'
    if(which==='hod'){
      team=[10043,10059,16008,13005,20013,20022].map(E.defaultMember)
      deck=[0,5,2,4,1,3]
      steps=Array.from({length:3},()=>[{actor:0,minCost:9},{actor:4},{actor:5,target:1},{actor:1}]).flat()
      notes+='从本体战开始，先攒费再施加控制。'
    }else if(which==='wakamo'){
      team=[10064,10033,10014,10046,20008,20020].map(E.defaultMember)
      deck=[0,4,2,1,3,5]
      steps=Array.from({length:3},()=>[{actor:0,target:1,minCost:8},{actor:4,target:1},{actor:1},{actor:5,target:1},{actor:3}]).flat()
      notes+='白黑分开扣血。观察若藻蓄积到期前能打入多少额外伤害。'
    }else{
      Object.assign(raid,{terrain:'urban',stage:'训练靶',difficulty:'CUSTOM',duration:90,
        boss:{id:'custom',mechanic:'custom',name:'训练靶',level:80,hp:9000000,attack:9000,def:2700,evade:100,
          armor:'HeavyArmor',bullet:'Normal',critRes:100,critDmgRes:5000,phases:[{hp:3800000,warn:1.5,move:3,def:1700}],
          events:[{kind:'shield',time:5,value:150000,duration:12,label:'起手护盾'},
          {kind:'invulnerable',time:16,duration:6,label:'全身防护'},
          {kind:'attack',time:26,value:15000,label:'冲击'},
          {kind:'stun',target:1,time:28,duration:4,label:'定向眩晕'},
          {kind:'vulnerable',time:38,duration:12,value:1.5,label:'破绽'}]}})
      team=ids.map(E.defaultMember)
      deck=[1,0,3,4,2,5]
      steps=[{actor:0,target:1},{actor:4,target:1,minCost:9},{actor:1},{actor:5,target:1},{actor:2},{actor:0,target:1},{actor:1,time:44}]
      notes='人为设定的练习数据。进入关卡设置可以编辑事件，观察首领的血线和技能节奏。'
    }
    const p=S.clean({...params,...raid,team,deck,steps,title:key.title,notes})
    if(!E.run(p,data).valid)p.deck=E.fitDeck(p,data).deck
    return p
  }
  // Actions can influence an incoming attack (phase break, groggy or kill),
  // and the attack can in turn delay or remove a card. Replay the same seed
  // until the timeline and its actual control/death events agree.
  function feedback(state){
    const deadAt=state.deadAt||[], stuns=state.stuns||[]
    if(!deadAt.some(x=>x!=null)&&!stuns.some(x=>x?.length))return ''
    return JSON.stringify([deadAt,stuns])
  }
  function recast(plan,replay,data=root.BAData,options={},compiled=null){
    let battle,seen,iterations=0
    const lean=options.lean??options.detail===false
    let last=feedback(replay)
    for(;;){
      battle=compiled?compiled(replay,options,plan):root.BACombat.simulate(plan,replay,data,options)
      ++iterations
      const next=feedback(battle)
      if(next===last)break
      if(iterations>=12||seen?.has(next)){
        battle.valid=false
        replay.valid=false
        replay.errors.push('多次复算后受控或退场时刻仍变化，请检查临界操作与关卡事件。')
        break
      }
      if(!seen)seen=new Set()
      seen.add(last)
      last=next
      replay=E.run(plan,data,{...options,lean,deadAt:battle.deadAt,stuns:battle.stuns})
    }
    return {plan,replay,battle,iterations}
  }
  function run(plan,data=root.BAData,options={}){
    const replay=E.run(plan,data,options)
    return recast(plan,replay,data,options)
  }
  const api={stage,getStage,example,exampleInfo,run,recast,clone}
  root.BALab=api
  if(typeof module==='object'&&module.exports)module.exports=api
})(globalThis)
