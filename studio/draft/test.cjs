'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const test=require('node:test')
const draft=require('./draft.js')

function load(part,name) {
  const file = part ? part + '/' + name : name
  const options = [
    process.env.BA_DRAFT_STUDIO && path.resolve(process.env.BA_DRAFT_STUDIO,file),
    path.resolve(__dirname,'..',file),
    path.resolve(__dirname,'../v09/studio',file),
    path.resolve(__dirname,'../studio-'+part,name)
  ].filter(Boolean)
  const found=options.find(item=>fs.existsSync(item))
  if (!found) throw Error('缺少 '+file+'，请用 BA_DRAFT_STUDIO 指定工作台模块所在目录。')
  return require(found)
}

const data=globalThis.BAData={
  students:load('catalog','catalog.json'), stats:load('stats','stats.json'),
  skills:load('skills','skills.json'), rules:load('rules','rules.json'), raids:load('raids','raids.json')
}
for (const k of ['skills','stats','damage','boss','action','combat','strategy','imports']) load(k,k+'.js')
load('chaincards','chain.js')
const engine=load('','engine.js')
const lookup=new Map(data.students.map(s=>[s.id,s]))
const members=ids=>ids.map(id=>engine.defaultMember(id))
const standard=[10035,10059,13000,10007,20008,20020]
const varied=[...standard,10084,20013,20039,10073,10045,10086,10020,10050,10054,10029,
  10053,10074,20022,10017,10085,10089,10064,10066,10033,10015,10019,26003,10068,20038]
const empty=()=>Array(6).fill(null)
const ids = t=>t.team.filter(Boolean).map(x=>x.id)
function fixture(id='binah-insane-outdoor') {
  const item=data.raids.find(r=>r.boss.id===id || r.boss.mechanic===id && r.difficulty==='INSANE')
  assert.ok(item,'关卡 '+id)
  const {stage,terrain,duration,difficulty,boss}=item
  return {stage,terrain,duration,difficulty,boss:structuredClone(boss),version:1,title:'编队测试',
    team:empty(),deck:[],steps:[],opening:2,gap:.2,refill:.3,startCost:0,autoEffects:true,autoBoss:true}
}
function check(t,source,locks=[],team=empty()) {
  assert.equal(t.team.length,6)
  const picked=ids(t)
  assert.equal(new Set(picked).size,picked.length)
  assert.equal(t.deck.length,picked.length)
  assert.deepEqual(t.deck.slice().sort((a,b)=>a-b),t.team.flatMap((m,i)=>m?[i]:[]))
  assert.ok(t.deck.includes(t.carry))
  assert.ok(t.team.filter(m=>m?.borrowed).length<=1)
  assert.equal(t.borrowedSlot,t.team.findIndex(m=>m?.borrowed===true))
  const seen=new Set()
  for (const [i,m] of t.team.entries()) {
    if (!m) continue
    const detail=lookup.get(m.id) || m
    assert.equal(detail.slot,i<4?'striker':'special')
    if (detail.exclusive) {
      assert.ok(!seen.has(detail.exclusive))
      seen.add(detail.exclusive)
    }
    if (source) assert.ok(source.some(x=>x.id===m.id),'名单外学生 '+m.id)
  }
  for (const i of locks) assert.equal(t.team[i]?.id,team[i]?.id)
  assert.equal(typeof t.reason,'string')
  assert.ok(t.reason.length>0)
  assert.ok(t.warnings.every(w=>typeof w==='string'))
  assert.ok(!('damage' in t) && !('kill' in t))
}

test('未授权全图鉴时绝不扩充名单，显式空数组、坏记录和未知 ID 也不旁路',()=>{
  const p=fixture()
  assert.deepEqual(draft.suggest(p,[]).teams,[])
  assert.deepEqual(draft.suggest(p,[],data,{unrestricted:false}).teams,[])
  assert.deepEqual(draft.suggest(p,[null,{id:555555}],data,{unrestricted:true}).teams,[])
  assert.deepEqual(draft.suggest(p,{unknown:1},data,{unrestricted:true}).teams,[])
  const roster=members([10059,20008])
  const out=draft.suggest(p,roster,data,{unrestricted:true})
  assert.equal(out.teams.length,1)
  assert.equal(out.teams[0].team.filter(m=>!m).length,4)
  check(out.teams[0],roster)
  assert.match(out.warnings.join(''),/无法凑满/)
})

test('全图鉴默认练度与六槽牌序，保留锁定者，输出互相独立',()=>{
  const p=fixture()
  p.team[2]={...engine.defaultMember(10007),gear:[8,7,9],level:78,borrowed:true}
  const saved=structuredClone(p)
  const out=draft.suggest(p,[],data,{unrestricted:true,keep:9,locked:[2,2]})
  assert.equal(out.teams.length,4)
  assert.equal(new Set(out.teams.map(t=>ids(t).sort().join())).size,4)
  assert.deepEqual(p,saved)
  for(const t of out.teams) {
    check(t,null,[2],p.team)
    assert.equal(t.deck.length,6)
    assert.deepEqual(t.team[2],p.team[2])
    for (let i=0;i<6;i++) if (i!==2) assert.deepEqual(t.team[i],engine.defaultMember(t.team[i].id))
  }
  out.teams[0].team[2].gear[0]=1
  assert.equal(out.teams[1].team[2].gear[0],8)
  assert.deepEqual(p,saved)
})

test('锁定位冲突会拒绝，名单已有面板、借用和站位限制优先',()=>{
  const p=fixture(), roster=members([10098,10099,10035,10059,10007,20008,20020,20039])
  p.team[0]=roster[0]
  p.team[1]=roster[1]
  assert.deepEqual(draft.suggest(p,roster,data,{locked:[0,1]}).teams,[])
  assert.deepEqual(draft.suggest(p,roster,data,{locked:[8]}).teams,[])
  p.team[0]={id:10089}
  assert.deepEqual(draft.suggest(p,roster,data,{locked:[0],unrestricted:true}).teams,[])
  p.team[0]=roster[5]
  assert.deepEqual(draft.suggest(p,roster,data,{locked:[0]}).teams,[])
  p.team[0]=roster[2]
  p.team[5]=roster[7]
  p.team[0].borrowed=true
  p.team[5].borrowed=true
  assert.deepEqual(draft.suggest(p,roster,data,{locked:[0,5]}).teams,[])
  delete roster[7].borrowed
  p.team[0]={...roster[2],level:55}
  const out=draft.suggest(p,roster,data,{locked:[0,5]})
  assert.ok(out.teams.length)
  for(const t of out.teams) {
    check(t,roster,[0,5],p.team)
    assert.equal(t.team[0].level,85)
    assert.ok(t.team[0].borrowed)
  }
})

test('互斥形态、唯一可借人及稀缺后排不会导致可满编时输出残队',()=>{
  const p=fixture()
  const roster=members([10098,10099,10143,10144,10059,13000,10017,20008,20020])
  roster[4].borrowed=true
  roster[8].borrowed=true
  const result=draft.suggest(p,roster)
  assert.ok(result.teams.length)
  for (const t of result.teams) {
    check(t,roster)
    assert.equal(t.deck.length,6)
    assert.ok(ids(t).includes(20020))
    assert.ok(!ids(t).includes(10059))
  }
  const locked=structuredClone(p)
  locked.team[2]=roster[4]
  for (const t of draft.suggest(locked,roster,data,{locked:[2]}).teams) {
    check(t,roster,[2],locked.team)
    assert.equal(t.deck.length,5)
    assert.equal(t.team[5],null)
  }
})

test('录入练度原样返回，手填学生不嵌入模拟数据或其他成员',()=>{
  const text='未花 85 专三50 羁绊50 T777 5MMM 5669\n忧\n茜\n真纪\n亚子\n日鞠'
  const parsed=BAImport.roster(text,data)
  assert.deepEqual(parsed.errors,[])
  const p=fixture(), snapshot=structuredClone(parsed.members)
  const t=draft.suggest(p,parsed.members,data,{unrestricted:true,keep:0}).teams
  assert.equal(t.length,1)
  assert.deepEqual(t[0].team.find(m=>m.id===10059),parsed.members.find(m=>m.id===10059))
  assert.deepEqual(snapshot,parsed.members)
  assert.ok(t[0].reason.includes('未花'))
  const custom={id:-4,name:'试验角色',slot:'special',cost:3,regen:650,borrowed:true}
  const out=draft.suggest(p,[custom,{id:10059}])
  assert.deepEqual(out.teams[0].team[4],custom)
  assert.match(out.teams[0].warnings.join(''),/技能/)
})

test('经典六人队支持费用回放、自动搜轴及完整战斗模块联调',()=>{
  const p=fixture(), roster=members(standard)
  const before=structuredClone([p,roster])
  const result=draft.suggest(p,roster)
  assert.deepEqual([p,roster],before)
  assert.deepEqual(draft.suggest(p,roster.slice().reverse()),result)
  assert.equal(result.teams.length,1)
  const t=result.teams[0]
  check(t,roster)
  assert.equal(t.team[t.carry].id,10059)
  assert.ok(t.deck.slice(0,3).includes(t.carry))
  const ready={...p,team:t.team,deck:t.deck,steps:[],duration:75,goal:65}
  const found=BAStrategy.search(ready,data,{allowDeck:true,size:2,budget:24,seed:35})
  assert.ok(found.best?.steps.length>0)
  const replay=engine.run(found.best,data)
  assert.equal(replay.valid,true)
  const sim=BACombat.simulate(found.best,replay,data,{detail:false,mode:'expected'})
  assert.equal(sim.valid,true)
  assert.ok(sim.damage>0)
})

test('同一份名单对不同首领选择不同职责，缺少机制明确提示',()=>{
  const roster=members(varied)
  const request=(id,list=roster)=>draft.suggest(fixture(id),list,data,{keep:3}).teams
  const cases = [
    ['hieronymus',[10050,10054,10020,26003]], ['hod',[10084,20013]], ['goz',[10053,20038]],
    ['chesed',[10017,10068]], ['kurokage',[10020,10054]], ['perorodzilla',[10029,10068]]
  ]
  for(const [stage,expected] of cases) {
    const options=request(stage)
    assert.ok(options.length)
    for (const t of options) {
      check(t,roster)
      assert.ok(ids(t).some(id=>expected.includes(id)),stage+' '+ids(t))
      assert.ok(t.team.some(m=>lookup.get(m.id).role!=='DamageDealer'))
    }
  }
  const none=members(standard)
  assert.match(request('hieronymus',none)[0].warnings.join(''),/缺少.*治疗/)
  assert.match(request('hod',none)[0].warnings.join(''),/缺少.*控制/)
})

test('攻击克制、地形、练度、借用、锁定与自定义降级，不虚构技能',()=>{
  const fake={
    students:Array.from({length:8},(_,i)=>({id:i+1,cn:'学生'+(i+1),slot:i<6?'striker':'special',
      role:i<2?'DamageDealer':'Supporter',attack:i?'Mystic':'Pierce',cost:[3,3,3,3,3]})),
    stats:{1:{terrain:{outdoor:1.3,indoor:.8}},2:{terrain:{outdoor:.8,indoor:1.3}}}
  }
  const roster=fake.students.map(s=>({id:s.id,attack:5000,level:85}))
  const get=(terrain='outdoor',armor='None')=>{
    const p={team:empty(),terrain,duration:70,boss:{mechanic:'custom',armor}}
    const out=draft.suggest(p,roster,fake,{probe:false,keep:1})
    const t=out.teams[0]
    return t.team[t.carry].id
  }
  assert.equal(get('outdoor'),1)
  assert.equal(get('indoor'),2)
  assert.equal(get('outdoor','Unarmed'),2)
  roster[0].attack=50
  assert.equal(get('outdoor'),2)
})

test('弱化发动条件针对当前首领装甲核对，重装限定控制不会通用化',()=>{
  const p=fixture('hod'), roster=members([...standard,20013])
  const out=draft.suggest(p,roster,data,{keep:1})
  assert.ok(ids(out.teams[0]).includes(20013))
  p.boss.armor='Unarmed'
  const other=draft.suggest(p,roster,data,{keep:1})
  assert.match(other.teams[0].warnings.join(''),/缺少.*控制/)
})

test('仅给关卡名或预设 ID 时解析实际字段，显式自定义首领保持原样',()=>{
  const mixed=members([...standard,10084,20013])
  const named=draft.suggest({stage:'霍德',difficulty:'INSANE',terrain:'indoor'},mixed,data,{keep:1})
  const keyed=draft.suggest({boss:{id:'hod-insane-indoor'}},mixed,data,{keep:1})
  for(const result of [named,keyed]) assert.match(result.teams[0].reason,/控制/)
  const custom=draft.suggest({stage:'霍德',boss:{id:'custom',armor:'HeavyArmor'}},mixed,data,{keep:1})
  assert.doesNotMatch(custom.teams[0].reason,/负责控制/)
})

test('资源分配与小名单穷举对照，验证槽位最大化',()=>{
  let seed=841
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const keys=[10098,10099,10143,10144,10059,10035,10084,20008,20020,20022,20027]
  const p=fixture()
  for(let n=0;n<70;n++) {
    const chosen=keys.filter(()=>random()<.65)
    const roster=members(chosen)
    if (!roster.length) continue
    for (const m of roster) m.borrowed=random()<.45
    let best=0
    for (let bits=1;bits<(1<<roster.length);bits++) {
      const subset=roster.filter((_,i)=>(bits>>i)&1)
      if (subset.length<=best || subset.filter(m=>m.borrowed).length>1) continue
      const students=subset.map(m=>lookup.get(m.id))
      const f=students.filter(s=>s.slot==='striker').length
      if(f<=4 && subset.length-f<=2 && new Set(students.map(s=>s.exclusive||s.id)).size===subset.length)
        best=subset.length
    }
    const out=draft.suggest(p,roster,data,{probe:false})
    assert.ok(out.teams.length)
    for(const t of out.teams) {
      check(t,roster)
      assert.equal(t.deck.length,best,chosen.join(','))
    }
  }
})

test('完整目录覆盖所有首领，输出可执行的独立牌序并记录本机耗时', t=>{
  const exhaustive=process.env.BA_DRAFT_ALL==='1'
  const cases=exhaustive ? data.raids.map(r=>r.boss.id) : [...new Set(data.raids.map(r=>r.boss.mechanic))]
  const checked=new Set()
  const durations=[]
  for (const key of cases) {
    const p=fixture(key), start=performance.now()
    const result=draft.suggest(p,[],data,{unrestricted:true})
    durations.push(performance.now()-start)
    assert.equal(result.teams.length,4,key)
    if (exhaustive && !checked.has(p.boss.mechanic) && p.difficulty==='INSANE') {
      const {team,deck}=result.teams[0]
      const found=BAStrategy.search({...p,team,deck,steps:[]},data,{budget:18,allowDeck:true,seed:99})
      assert.ok(found.best?.steps.length>0,key)
      const replay=engine.run(found.best,data)
      assert.ok(replay.valid,key)
      assert.ok(BACombat.simulate(found.best,replay,data,{mode:'expected',detail:false}).valid,key)
      checked.add(p.boss.mechanic)
    }
    assert.ok(!result.warnings.some(s=>s.includes('未能完成引擎')),key)
    for (const option of result.teams) {
      check(option)
      assert.equal(option.deck.length,6)
      assert.ok(option.team.some(m=>lookup.get(m.id).role!=='DamageDealer'),key)
      const replay=engine.run({...p,team:option.team,deck:option.deck},data)
      assert.ok(replay.valid)
      assert.deepEqual(replay.hand,option.deck.slice(0,3))
    }
  }
  durations.sort((a,b)=>a-b)
  if (exhaustive) assert.equal(checked.size,new Set(data.raids.map(r=>r.boss.mechanic)).size)
  t.diagnostic(cases.length+' 个关卡，中位 '+Math.round(durations[Math.floor(cases.length/2)])+' ms，最长 '+
    Math.round(durations.at(-1))+' ms，额外搜轴 '+checked.size+' 个首领')
})
