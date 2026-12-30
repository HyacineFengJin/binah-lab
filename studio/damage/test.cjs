'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const D = require('./damage.js')
const {rows, calc, bounds, state} = require('./audit.cjs')

assert.equal(globalThis.BADamage,D)
const sandbox = {}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'damage.js'),'utf8'), sandbox)
assert.equal(sandbox.BADamage.hit({attack:999},{def:5000}).damage,249)
function close(a,b) { assert.ok(Math.abs(a-b) < 1e-10, a + ' ≠ ' + b) }
const supports = D.support([
  {attack:3189,hp:36785,def:99,heal:9918}, null,
  {attack:4407,hp:47328,def:571,heal:6797}
])
assert.deepEqual(supports,{attack:758,hp:8410,def:32,heal:834})
assert.equal(D.attack({attack:5669,gearAttack:.4},{support:supports,a:{AttackPower_Coefficient:13163}}),13057)
assert.equal(D.attack({attack:10,baseAttack:1000,gearAttack:.4},
  {support:{attack:200},a:{AttackPower_Base:300,AttackPower_Coefficient:5000,AttackPower_BaseOuter:100}}),2950)
assert.equal(D.maxHP({hp:880,baseHP:800,gearHP:.1},{a:{MaxHP_Base:50,MaxHP_Coefficient:2000},support:{hp:150}}),1300)
assert.equal(D.attack({attack:100},{a:{AttackPower_Coefficient:-9999}}),20)
assert.equal(D.attack({attack:100},{a:{AttackPower_Coefficient:450}}),105)
assert.equal(D.shield({heal:10000,healRate:12000},{healReceived:13500}),10000)
assert.equal(D.heal({heal:10000,healRate:12000},{healReceived:13500}),16200)
assert.equal(D.heal({baseHeal:2000,gearHeal:.2},{healReceived:10000},
  {a:{HealPower_Coefficient:3000},d:{HealEffectivenessRate_Coefficient:-5000},scale:1.5}),2250)
assert.equal(D.heal({heal:4000},{},{scale:0}),0)
const hpMod = {MinHpRate:0,MaxHpRate:10000,MultiplierMin:1,MultiplierMax:2}
assert.equal(D.hpScale(hpMod,99999,100000),1.9999)
assert.equal(D.hpScale(hpMod,1,7000000),1.0001)
assert.equal(D.hpScale(hpMod,200,100),2)
assert.equal(D.hpScale({...hpMod,MultiplierMin:3,MultiplierMax:1},30,100),2.4)
assert.equal(D.hpScale(null,0,0),1)

const armors = ['LightArmor','HeavyArmor','Unarmed','ElasticArmor','CompositeArmor','Structure']
for (const [bullet,want] of Object.entries({
  Explosion:[2,1,.5,.5,1,.5],Pierce:[.5,2,1,1,1,.5],Mystic:[1,.5,2,1,.5,.5],
  Sonic:[1,.5,1.5,2,.5,.5],Corrosive:[.5,1.5,1,1,2,.5]
})) assert.deepEqual(armors.map(armor => D.typeRate(bullet,armor)),want)
assert.equal(D.typeRate('constructor','toString'),1)
const base = {attack:10000,level:80,crit:320,accuracy:100,critDmg:23900,bullet:'Sonic',enhance:1000}
const enemy = {level:90,evade:1400,critRes:120,critDmgRes:8000,armor:'Unarmed'}
const common = D.hit(base,enemy,{a:{EnhanceSonicRate_Base:7500}})
close(common.hit,2000/5900)
close(common.crit,600/2600)
assert.equal(common.type,1.5)
assert.equal(common.level,.8)
assert.equal(common.min,12000)
assert.equal(common.max,19080)
assert.equal(D.hit(base,{...enemy,level:79}).level,1)
assert.equal(D.hit(base,{...enemy,level:119}).level,.4)
assert.equal(D.hit(base,{...enemy,critDmgRes:30000}).cm,1)
assert.equal(D.hit(base,{...enemy,critRes:400}).crit,0)
assert.equal(D.hit(base,{...enemy,evade:10100}).hit<.2,true)
assert.equal(D.hit(base,{...enemy,armor:'ElasticArmor'},
  {a:{EnhanceSonicRate_Base:7500},d:{ReduceWeakDamagedRate_Base:-1160}}).type,2.85)
assert.equal(D.hit(base,{...enemy,armor:'ElasticArmor'},
  {a:{EnhanceSonicRate_Base:7500},d:{ReduceWeakDamagedRate_Base:-1160}}).weak,1.116)
assert.equal(D.hit(base,enemy,{d:{ReduceWeakDamagedRate_Base:-1160}}).weak,1)
assert.equal(D.hit(base,enemy,{crit:'Never',sureHit:true}).damage,12000)
assert.equal(D.hit(base,enemy,{crit:'Always',sureHit:true}).damage,19080)
const d1 = D.hit({attack:10000,def:2000,pen:250},{def:5000},{
  sourceStat:'DefensePower',d:{DefensePower_Coefficient:-9000},ignoreDef:.2})
assert.equal(d1.atk,2000)
assert.equal(d1.baseDef,1000)
assert.equal(d1.def,600)
assert.equal(d1.damage,1470)
assert.equal(D.hit({attack:10000,pen:6000},{def:5000}).damage,10000)
const flat = {attack:10000}
const buffs = {EnhanceExDamageRate_Base:8070,EnhanceBasicsDamageRate_Base:2595}
assert.equal(D.hit(flat,{},{a:buffs,source:'ex'}).damage,18070)
assert.equal(D.hit(flat,{},{a:buffs,source:'ns'}).damage,12595)
assert.equal(D.hit(flat,{},{a:buffs,source:'ss'}).damage,12595)
assert.equal(D.hit(flat,{},{a:buffs,source:'aa'}).damage,12595)
assert.equal(D.hit(flat,{},{a:{DamageRatio2_Coefficient:2426},d:{DamagedRatio2_Coefficient:3612}}).damage,8814)
assert.equal(D.hit(flat,{},{a:{DamageRatio2_Coefficient:2426},d:{DamagedRatio_Base:9000}}).damage,1242)
assert.equal(D.hit(flat,{},{a:{DamageRatio2_Base:1000,DamageRatio2_Coefficient:2000}}).damage,13200)
assert.equal(D.hit(flat,{},{a:{CriticalPoint_BaseOuter:200,CriticalPoint_Coefficient:5000}}).crit,600/2600)
const resist = D.hit({attack:1300,stability:0,stabilityRate:3500},{},{crit:'never'})
assert.equal(resist.low,.35)
assert.equal(D.hit({attack:1300,stability:0},{},{applyStability:false}).low,1)
assert.equal(D.hit({attack:1300,stability:9100},{}).low,1)
assert.equal(D.hit({attack:1300,stability:0},{},{a:{StabilityRate_Coefficient:-5000}}).low,.1)
assert.equal(D.hit({attack:301},{},{scale:.75,weight:.5,hpScale:2}).damage,225)
assert.equal(D.hit({attack:199},{},{scale:.75,weight:.5,hpScale:2}).damage,149)
// A single six-digit attack cap with a separate release state.
const wakamo = {attack:10000,bullet:'Mystic',level:85}
const target = {level:85,armor:'Unarmed',def:5000,critDmgRes:9000,bossRatio:1000}
assert.equal(D.accumulateBase(wakamo,{scale:13.2234}),132234)
assert.equal(D.release(wakamo,target,10000,{terrain:1.1,a:{EnhanceExDamageRate_Base:8070}}),39754)
assert.equal(D.release(wakamo,target,10000,{a:{AttackPower_Coefficient:9999}}),20000)
assert.equal(D.accumulateLimit(wakamo,target,{scale:13.2234}),264468)
assert.equal(D.release(wakamo,target,10000,{exTaken:.2}),4000)
assert.equal(D.release(wakamo,target,0),0)
assert.deepEqual([4000000,6248000,8000000,8496000,10000000,16000000,22000000,30000000].map(D.reduce),
  [4000000,5798400,6937200,7259600,8011600,10128200,10969999,10969999])
const big = {attack:8000000}
for(const detail of [true,false]) {
  const intoArmor = D.hit(big,{bossRatio:5000},{detail})
  assert.equal(intoArmor.damage,4000000)
  assert.equal(intoArmor.bossScaled,true)
  assert.equal(D.hit(big,{bossRatio:0},{detail}).damage,0)
  assert.equal(D.hit(big,{bossRatio:20000},{detail}).damage,10128200)
  assert.equal(D.hit(big,{bossRatio:30000},{detail}).damage,10969999)
  assert.equal(D.hit(big,{},{detail}).bossScaled,false)
}
assert.equal(D.hit(big,{},{weight:0.5}).damage*2,8000000)
assert.equal(D.hit({...big,stability:0,stabilityRate:5000},{}).damage,Math.floor(
  (2248000*(4000000+5798400)+1752000*(5798400+6937200))/8000000))
function draw(p,q,args,x) {
  let i=0
  const got = D.hit(p,q,{...args,rng:()=>x[i++],mode:'sample'})
  assert.equal(i,3)
  return got
}
const missed = draw(base,enemy,{crit:'Always'},[.99,0,.99])
assert.equal(missed.damage,0)
assert.equal(missed.landed,false)
assert.equal(missed.critical,false)
assert.equal(draw(base,enemy,{crit:'Never'},[0,0,.99]).damage,12000)
assert.equal(draw(base,enemy,{crit:'Always'},[0,.99,.99]).damage,19080)
assert.equal(draw(base,enemy,{crit:'normal'},[0,0,.99]).damage,19080)
assert.equal(draw(base,enemy,{crit:'normal'},[0,.99,.99]).damage,12000)
const r = rows.find(r=>r.f.run==='yeming'&&r.cast===3&&r.part===2)
assert.equal(r.shown,58993)
const y = calc(r,1376373)
assert.equal(y.scaled,201124)
assert.equal(y.initial,240664)
assert.equal(y.atk,13057)
assert.equal(y.def,1368)
assert.equal(y.cm,3.7573)
assert.equal(y.type,2.494)
assert.equal(y.received,1)
assert.equal(y.amp,1.2426)
assert.equal(y.hpScale,1.1966)
assert.equal(y.low,1376/2376+.1)
assert.equal(y.defense,.5492)
assert.deepEqual([y.min,y.max],[57483,84645])
const t8=calc(r,r.hp0,{panel:{baseAttack:4049,gearAttack:.45,critDmg:24100}})
assert.ok(t8.min>r.shown)
for (const changed of [
  {a:{AttackPower_Coefficient:2660}},
  {a:{CriticalDamageRate_Coefficient:1732}},
  {d:{DefensePower_Coefficient:-3775}},
  {d:{DefensePower_Coefficient:-3489}}
]) assert.ok(calc(r,r.hp0,changed).max<r.shown)
const lower = rows.find(x=>x.f.run==='yeming'&&x.cast===3&&x.part===3)
assert.equal(bounds(lower).upper.max,84044)
assert.ok(calc(lower,lower.hp0,{panel:{baseAttack:4039}}).max < lower.shown)
// Deterministic property checks. Inputs and the sequence of draws are shared
// between the silent search path and the detailed timeline path.
let seed=73923
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const pick=n=>Math.floor(n*rng())
for (let j=0;j<3000;j++) {
  const a={attack:1+pick(100000),crit:pick(900),critDmg:12000+pick(38000),accuracy:pick(1000),
    stability:pick(3000),level:1+pick(99),bullet:'Pierce'}
  const d={def:pick(5000),evade:pick(3200),critRes:pick(300),critDmgRes:pick(9000),
    level:1+pick(115),armor:armors[pick(5)],bossRatio:1000+pick(31000)}
  const o={scale:pick(400000)/10000,weight:pick(10001)/10000,hpScale:1+rng(),source:j%2?'ex':'aa',
    a:{AttackPower_Coefficient:pick(25000)-10000,EnhancePierceRate_Base:pick(12000),
      DamageRatio2_Coefficient:pick(9000),EnhanceExDamageRate_Base:pick(20000)},
    d:{DefensePower_Coefficient:-pick(12000)},rng:()=>{throw Error('期望模式不得使用随机数')}}
  const mean=D.hit(a,d,o)
  assert.ok(mean.min>=0&&mean.max>=mean.min&&mean.max<=10969999)
  assert.ok(mean.damage>=0&&mean.damage<=mean.max)
  assert.ok(Number.isSafeInteger(mean.damage))
  assert.equal(mean.damage,D.hit(a,d,{...o,detail:false}).damage)
  const x=[rng(),rng(),rng()]
  const s=draw(a,d,o,x), compact=draw(a,d,{...o,detail:false},x)
  for(const k of ['landed','critical','damage','raw','hit','crit','roll','bossScaled']) assert.equal(s[k],compact[k])
  assert.ok(s.landed ? s.damage>=mean.min && s.damage<=mean.max : s.damage===0)
}
console.log('BADamage 单测通过，含浏览器导出、3000 组明细与搜索路径一致性以及夜明 T777 对照。')
