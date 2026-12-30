'use strict'
const assert = require('node:assert/strict')
const data = {
  students:require('../catalog/catalog.json'),
  skills:require('../skills/skills.json'),
  stats:require('../stats/stats.json')
}
const stats = require('../stats/stats.js')
const skills = require('../skills/skills.js')
const action = require(process.env.NEXT_ACTION ? './next.cjs' : './action.js')
const ticks = e => Math.round(e.t*30)
const start = (events,source) => events.filter(e=>e.kind==='start'&&e.source===source)
const damage = (events,kind) => events.filter(e=>e.kind===kind&&e.fx.Type==='Damage')
const cast = (t,form,actor=0) => ({actor,t:t/30,form})
const events = (team,rows=[],duration=90,options={}) => {
  const plan={team:team.map(m=>typeof m==='number'?{id:m}:m),duration,steps:rows,opening:2}
  return action.schedule(plan,{rows},data,options).events
}

// Recovery after reload, skill counters and projectile cancellation.
{
  const mika=events([10059])
  assert.deepEqual(start(mika,'aa').slice(0,6).map(ticks),[180,252,324,396,468,692])
  assert.deepEqual(start(mika,'ns').slice(0,3).map(ticks),[516,1028,1540])
  assert.deepEqual(damage(mika,'ns').slice(0,10).map(ticks),[566,570,575,1078,1082,1087,1590,1594,1599,1605])
  assert.deepEqual(damage(mika,'ns').slice(0,10).map(e=>e.effect),[0,0,0,0,0,0,0,0,0,1])
  const reload=mika.find(e=>e.kind==='reload')
  assert.deepEqual([reload.start,reload.t],[606/30,672/30])
  const first=damage(events([10059],[cast(191)]),'aa').filter(e=>e.serial===1)
  assert.deepEqual(first.map(ticks),[193])
  assert.ok(first[0].commit < 191/30 && first[0].t > 191/30)
  assert.equal(ticks(start(events([10059],[cast(480)]),'ns')[0]),480+177)
  assert.equal(ticks(start(events([10059],[cast(516)]),'ns')[0]),516+177)
  const cut=t=>damage(events([10059],[cast(t)]),'ns')
  assert.deepEqual(cut(558).filter(e=>e.serial===1),[])
  assert.deepEqual(cut(559).filter(e=>e.serial===1).map(ticks),[566])
  assert.equal(ticks(cut(1591).find(e=>e.effect===1)),1605)
  assert.equal(cut(1590).filter(e=>e.effect===1).length,0)
  const ex=damage(events([10059],[cast(400)]),'ex')
  assert.deepEqual(ex.map(ticks),[434,438,442,446,457,461,466,470,475,479,526])
  assert.deepEqual(ex.map(e=>e.weight),[...Array(10).fill(.05),.5])
  assert.equal(damage(events([10059],[{actor:0,t:5,valid:false}]),'ex').length,0)
  const delayed=damage(events([10059],[{actor:0,t:2,delay:4}]),'ex')
  assert.equal(delayed[0].t,6)
  assert.equal(ticks(delayed[10])-ticks(delayed[0]),92)
}

// Fixed and percentage speed bonuses, EX suppression, skill groups and forms.
{
  const maki=events([10007],[cast(1800)])
  const ex=damage(maki,'ex')
  assert.equal(ex.length,11)
  assert.ok(ex.every(e=>e.weight===.1))
  assert.deepEqual(ex.map(ticks),Array.from({length:11},(_,i)=>1841+i*6))
  const mark=maki.find(e=>e.kind==='ns')
  assert.equal(ticks(mark)-Math.round(mark.start*30),32)
  assert.equal(mark.fx.duration,15)
  const gap=member=>{
    const [a,b]=start(events([member]),'aa').map(ticks)
    return b-a
  }
  assert.ok(gap({id:10007,weapon:50}) < gap({id:10007,weapon:30}))
  const boosted=events([10059,10030],[{actor:1,t:1,target:0}])
  assert.ok(ticks(start(boosted,'ns').find(e=>e.actor===0))<516)
  const akane=events([13000],[cast(300)]).filter(e=>e.kind==='ex')
  assert.deepEqual(akane.map(e=>[e.fx.Type,ticks(e)]),[['Damage',337],['Buff',337]])
  const hina=events([10086],[cast(300,0),cast(530,1),cast(735,2),cast(970,3)])
  assert.equal(start(hina,'aa').some(e=>ticks(e)>=300&&ticks(e)<1005),false)
  assert.deepEqual([1,2,3].map(f=>damage(hina,'ex').filter(e=>e.form===f).length),[3,3,7])
  assert.ok(damage(hina,'ex').every(e=>e.weight===1))
  const aris=events([10134],[cast(180,2),cast(350,2),cast(520,1),cast(980,1)])
  assert.deepEqual([...new Set(damage(aris,'ex').map(e=>e.effect))],[4,0])
  const meru=damage(events([10075]),'aa')
  assert.ok(meru.some(e=>e.enhanced))
  assert.ok(meru.every(e=>e.enhanced===(e.serial%3===0)))
  const fire=damage(events([10099],[cast(200)]),'aa')
  assert.deepEqual(fire.filter(e=>e.enhanced).slice(0,3).map(e=>e.part),[1,2,3])
  assert.equal(damage(events([{id:10055,ss:3}]),'aa')[0].fx.index,2)
  assert.ok(start(events([16008]),'aa').length>10)
  assert.ok(start(events([10004]),'ns').length>2)
  const arus=item=>damage(events([{id:10000,item}]),'ns').find(e=>e.effect===1)
  assert.equal(arus(0).multiplier,.5)
  assert.equal(arus(2).multiplier,1)
  const shots=damage(events([{id:20003,item:2}],[240,750,2100,2400].map(t=>cast(t))),'ex')
  assert.deepEqual(shots.filter(e=>e.effect===1).map(e=>e.multiplier),[.75,.875,1,.75])
}

// Regression against video windows. No actor reads a damage or HP observation.
{
  const ledger=require('./windows.json')
  let allEx=0, exactEx=0, allOther=0, exactOther=0
  const distance=(e,l,r)=>Math.max(0,l-ticks(e),ticks(e)-r)
  for (const [key,c] of Object.entries(ledger)) {
    const ev=events([10059],c.casts.map(t=>cast(t)),120)
    const hits=damage(ev,'ex')
    assert.equal(hits.length,c.ex.length)
    const ex=c.ex.map(([serial,part,l,r])=>distance(hits.find(e=>e.serial===serial&&e.part===part),l,r))
    const other=c.other.map(([kind,serial,l,r])=>{
      const seq=ev.filter(e=>e.serial===serial)
      if(kind.startsWith('flat')) {
        assert.equal(seq.some(e=>e.kind===(kind==='flat'?'aa':'ns')&&!distance(e,l,r)),false)
        return 0
      }
      const hit=seq.find(e=>kind==='banner'?e.source==='ns':kind==='meteor'?e.kind==='ns'&&e.effect===1:
        e.kind===kind.slice(0,2)&&e.effect===0&&e.part===+kind[2])
      assert.ok(hit,key+' '+kind+' '+serial)
      return distance(hit,l,r)
    })
    assert.ok([...ex,...other].every(d=>d<=1))
    if (key==='yeming') assert.equal(ex.filter(x=>!x).length,32)
    exactEx+=ex.filter(x=>!x).length
    exactOther+=other.filter(x=>!x).length
    allEx+=ex.length
    allOther+=other.length
  }
  assert.deepEqual([exactEx,allEx,exactOther,allOther],[238,242,46,50])
  console.log('未花 7 场录像。EX 严格入窗',exactEx+'/'+allEx,'其他动作与空窗',exactOther+'/'+allOther,'其余均差 1 刻。')
}

// Every public student and form, including one frame-check run with bond gear.
{
  let checked=0
  for(const key of Object.keys(data.skills)) for(const item of [0,2]) for(const mode of ['expected','sample']){
    const m={id:+key,item}, set=skills.resolve(m,data), panel=stats.calc(m,data)
    const rows=set.forms.map((_,form)=>cast(240+240*form,form))
    const opt={mode,seed:1234,stats:[panel],skills:[set]}
    const ev=events([m],rows,180,opt)
    assert.equal(start(ev,'ex').length,rows.length)
    let t=0
    for (const e of ev) {
      assert.ok(e.t>=t && e.t<=180 && e.start<=e.t,key+' time')
      if(e.fx) {
        assert.ok(e.start<=e.commit && e.commit<=e.t,key+' commit')
        assert.ok(Number.isFinite(e.weight) && Number.isFinite(e.multiplier),key+' weight')
      }
      t=e.t
    }
    const compact=events([m],rows,180,{...opt,detail:false})
    assert.deepEqual(ev,compact)
    checked++
  }
  console.log('学生、爱用品和模式组合',checked,'组，详细和快速回放一致。')
}
