// Diagnostic only. Tables of video observations are never sent to the optimizer.
;(function(root){
  'use strict'
  const decks={field:'053124',city:'014235',hestia:'043512',snow:'043512',yumi:'104253',otogi:'104532',yeming:'103425'}
  function example(f){
    const base=root.BALab.example('mika')
    if(f.name==='yeming')return base
    const plan={...base,title:'录像 · '+f.label,goal:f.goal,terrain:f.terrain,opening:f.opening,
      deck:Array.from(decks[f.name],Number),
      team:f.team.map(m=>({...m,...(m.stars<5?{weapon:0}:{} )})),
      steps:f.casts.map(([actor,target,tick])=>({actor,target,time:tick/30})),
      notes:f.video+'\n推定牌序与操作时间。未知面板、借人和部分技能等级含假设，详见录像复核。\n'+(f.note||'')
    }
    if(['snow','yumi'].includes(f.name))plan.team[1].borrowed=true
    plan.boss.events=f.invulnerable.map(([time,duration])=>({kind:'invulnerable',time,duration,label:'录像停火区间'}))
    if(f.terrain!=='outdoor')plan.boss.id='binah-insane-'+f.terrain+'-legacy'
    return root.BAShare.clean(plan)
  }
  function match(p,f){
    if(!p||p.terrain!==f.terrain||p.boss?.mechanic!=='binah'||p.boss.hp!==7000000||p.deck.join('')!==decks[f.name])return false
    return f.casts.length===p.steps.length&&p.team.every((m,i)=>m?.id===f.team[i].id)&&
      f.casts.every(([actor,target,tick],i)=>{
        const s=p.steps[i]
        return actor===s.actor&&target==s.target&&Math.abs(s.time*30-tick)<.001
      })
  }
  function readings(f,plan=example(f)){
    const d=root.BAData,{battle,replay}=root.BALab.run(plan,d)
    const panel=root.BAStats.calc(plan.team[1],d)
    const skill=root.BASkills.resolve(plan.team[1],d).ex.Effects[0]
    const hits=battle.events.filter(e=>e.kind==='damage'&&e.actor===1&&e.source==='ex')
    const checks=f.observed.map(([serial,part,left,right,hp,amount])=>{
      const e=hits.find(h=>h.serial===serial&&h.part===part)
      const item={serial,part,left,right,hp,amount,e}
      if(!e)return item
      const lo=Math.round(left*30),hi=Math.round(right*30),t=Math.round(e.t*30)
      const h=root.BADamage.hit(panel,plan.boss,{
        a:e.a,d:e.d,support:battle.support,scale:e.scale,weight:e.weight,
        hpScale:root.BADamage.hpScale(skill.TargetHpRateModifier,hp,plan.boss.hp),
        terrain:plan.terrain,crit:'always',source:'ex'
      })
      return {...item,min:h.min,max:h.max,inside:amount==null?null:amount>=h.min&&amount<=h.max,
        matched:t>lo&&t<=hi,ticks:t<=lo?t-lo-1:t>hi?t-hi:0}
    })
    const hands=(f.hand||[]).map(([video,t,cost,hand])=>({video,t,cost,hand}))
    hands.forEach((v,i)=>{
      const r=replay.rows.findLast(x=>x.valid&&x.t<=v.t+1e-7)
      const first=plan.deck.slice(0,3)
      v.simHand=(r?.handAfter||first).join('')
      v.simCost=root.BAEngine.costAt(replay,v.t)
      v.note=f.hand[i][6]
      v.costOK=v.cost==null?null:Math.floor(v.simCost+1e-7)===v.cost
      v.handOK=v.hand==null?null:v.simHand===v.hand
    })
    const totals=plan.team.map((_,i)=>battle.events.filter(e=>e.kind==='damage'&&e.t<=f.goal+1e-7&&e.actor===i).reduce((s,e)=>s+e.damage,0))
    return {battle,replay,checks,hands,totals,plan}
  }
  const api={example,match,readings,decks}
  root.BAEvidence=api
  if(typeof module==='object'&&module.exports)module.exports=api
})(globalThis)
