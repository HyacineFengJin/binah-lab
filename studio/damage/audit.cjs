// Only the observed damage and HP windows are used for validation. Rerun with
// node audit.cjs --details to print every segment, including ambiguous windows.
const assert = require('node:assert/strict')
const D = require('./damage.js')
const {fixtures,fields} = require('./recordings.json')
const names = fields.split(' ')
const rows = fixtures.flatMap(f => f.rows.map(values => {
  assert.equal(names.length,values.length)
  return {f,...Object.fromEntries(names.map((n,i) => [n,values[i]]))}
}))

const mod = {MinHpRate:0,MaxHpRate:10000,MultiplierMin:1,MultiplierMax:2}
const boss = {hp:7000000,level:80,def:5000,armor:'HeavyArmor',evade:100,critRes:20,critDmgRes:8000}
function state(r, current, adjust = {}) {
  const {f} = r
  const p = {attack:f.attack, gearAttack:f.gear, critDmg:f.critDmg, accuracy:111, stability:1376,
    level:85,terrain:{outdoor:1.1,urban:0.8},bullet:'Pierce', ...adjust.panel}
  const a = {
    AttackPower_Coefficient:2660 + (f.fuuka ? 1732 : 0) + r.atkBuff,
    EnhancePierceRate_Base:4940 + r.pierceBuff,
    CriticalDamageRate_Coefficient:(f.fuuka ? 0 : 1732) + r.critBuff,
    DamageRatio2_Coefficient:2426, StabilityRate_Coefficient:-5000,
    AccuracyPoint_Coefficient:-2000, ...adjust.a
  }
  const d = {DefensePower_Coefficient:-r.defDown, DodgePoint_Coefficient:-r.evadeDown,...adjust.d}
  const options = {a,d,source:'ex',crit:'Always',terrain:f.terrain,scale:15.4036,
    weight:r.part === 11 ? .50 : .05,hpScale:D.hpScale(mod,current,boss.hp),
    support:{attack:f.support}, ...adjust.opt}
  return [p,boss,options]
}
function calc(r, hp, adjust) {
  return D.hit(...state(r,hp,adjust))
}
function bounds(r,adjust) {
  // Resolve unknown order of other damage within a mixed video interval.
  const before = r.hp1 === 0 ? 1 : r.shown == null ? r.hp1 : Math.min(r.hp0,r.hp1 + r.shown)
  const lower = calc(r, before, adjust)
  const upper = calc(r, r.hp0, adjust)
  const inBand = r.shown == null ? null : lower.min <= r.shown && r.shown <= upper.max
  return {before,lower,upper,inBand}
}

// Reverse integer arithmetic, independent of hit(). For y = floor(k*x / m),
// all integer x giving y in [lo,hi] are in [ceil(m*lo/k), ceil(m*(hi+1)/k)-1].
function invert(r,b,amp,exactDefense) {
  if (r.shown == null) return {ok:null}
  let lo=r.shown, hi=r.shown
  function previous(n,m=10000) {
    lo=Math.ceil(lo*m/n)
    hi=Math.ceil((hi+1)*m/n)-1
    return hi>=lo
  }
  if (!previous(amp)) return {ok:false,fail:'SS'}
  if (!previous(r.part===11 ? 5000 : 500)) return {ok:false,fail:'分段'}
  if (!previous(r.oldCritDmg)) return {ok:false,fail:'暴伤'}
  const den=10000+6*r.oldDef
  if (!(exactDefense ? previous(10000,den) : previous(Math.floor(1e8/den)))) return {ok:false,fail:'防御'}
  if (!previous(r.f.terrain==='urban'?8000:11000)) return {ok:false,fail:'地形'}
  if (!previous(r.oldType)) return {ok:false,fail:'克制'}
  // We use the closed bound only in the display. A sampled u is always < 1.
  // Every retained HP window has overlapping endpoint first-stage bands.
  const low = 1376/2376 + .1
  const initial = hp => Math.floor(Math.floor(r.oldAtk*154036/10000)*
    (10000+Math.max(1,Math.floor(10000*hp/7000000)))/10000)
  assert.ok(initial(b.before)>=Math.floor(initial(r.hp0)*low))
  for (const hp of [r.hp0,b.before]) {
    const s=initial(hp), left=Math.max(low,lo/s), right=Math.min(1,(hi+1)/s)
    if (left>=right) continue
    // A concrete witness inside a nonempty interval. It does not identify the
    // game's random seed or predict the next roll.
    const u=((left+right)/2-low)/(1-low)
    return {ok:true,hp,u}
  }
  return {ok:false,fail:'浮动'}
}

function check(r,amp=12426,exactDefense=false) {
  const adjust={a:{DamageRatio2_Coefficient:amp-10000},opt:{exactDefense}}
  const b=bounds(r,adjust)
  const v=invert(r,b,amp,exactDefense)
  if (v.ok) {
    const [p,target,opt]=state(r,v.hp,adjust)
    let draws=0
    const test=D.hit(p,target,{...opt,mode:'sample',rng:()=>++draws===3?v.u:0})
    assert.equal(test.damage,r.shown)
    assert.ok(b.inBand)
    assert.ok(v.u>=0 && v.u<1)
  }
  return {...v,...b}
}
function lastStage(values,amp) {
  let count=0
  for (const amount of values) {
    const n=Math.ceil(amount*10000/amp)
    count+=+(Math.floor(n*amp/10000)===amount)
  }
  return count
}
function candidates(values) {
  const ok=[]
  for(let i=12000;i<=13000;i++) if(lastStage(values,i)===values.length) ok.push(i)
  return ok
}

function audit(details=false) {
  const byRun={}, segments=[], groups=[
    {ids:['field','snow'],amp:12425,count:59,other:22},
    {ids:['city','hestia','yumi','otogi','yeming'],amp:12426,count:150,other:14}
  ]
  for (const g of groups) {
    const ex=rows.filter(r=>g.ids.includes(r.f.run)&&r.shown!=null).map(r=>r.shown)
    const other=fixtures.filter(f=>g.ids.includes(f.run)).flatMap(f=>f.other.map(x=>x[8]))
    assert.equal(ex.length,g.count)
    assert.equal(other.length,g.other)
    assert.deepEqual(candidates(ex),[g.amp])
    assert.equal(lastStage(other,g.amp),other.length)
    console.log(g.ids.join('/'),'末级兼容倍数',g.amp/10000,
      'EX 对照',lastStage(ex,12426)+'/'+ex.length,
      '另核普攻、基本技能',lastStage(other,12426)+'/'+other.length,
      '分组后末级相容',lastStage(other,g.amp)+'/'+other.length)
  }
  for(const r of rows) {
    const g=groups.find(g=>g.ids.includes(r.f.run))
    const b=check(r), h=b.upper
    const split=check(r,g.amp), noRound=check(r,g.amp,true)
    const id=[r.f.run,r.cast,r.part].join('-')
    assert.equal(h.atk,r.oldAtk,id)
    assert.equal(h.def,r.oldDef,id)
    assert.equal(Math.round(h.cm*10000),r.oldCritDmg,id)
    assert.equal(Math.round(h.type*10000),r.oldType,id)
    const q=byRun[r.f.run] ||= {n:0,read:0,range:0,exact:0,split:0,continuousDEF:0,clean:0,cleanExact:0,mix:0}
    q.n++
    if(r.shown!=null) {
      q.read++
      q.range+=+b.inBand
      q.exact+=+b.ok
      q.split+=+split.ok
      q.continuousDEF+=+noRound.ok
      if(r.evidence==='both') {
        q.clean++
        q.cleanExact+=+b.ok
        assert.equal(r.hp0-r.hp1,r.shown,id)
      }
    } else q.mix++
    segments.push({id,kind:r.evidence,shown:r.shown,min:b.lower.min,max:h.max,
      oldMin:r.oldLow,oldMax:r.oldHigh,inBand:b.inBand,possible:b.ok,split:split.ok,
      failed:b.fail,u:b.u})
  }
  const sum=k=>Object.values(byRun).reduce((n,v)=>n+v[k],0)
  assert.deepEqual(['n','read','mix','range','exact','split','continuousDEF','clean','cleanExact'].map(sum),
    [242,209,33,209,192,205,202,155,147])
  assert.equal(byRun.yeming.exact,27)
  if(details) console.table(segments)
  console.table(byRun)
  console.table(segments.filter(x=>['yeming-3-2','yeming-3-3','yeming-2-11','yeming-3-11'].includes(x.id)))
  console.log('分组后仍无法精确生成',segments.filter(x=>x.split===false).map(x=>x.id))
  return {byRun,segments}
}
if(require.main===module) audit(process.argv.includes('--details'))
module.exports={state,rows,calc,bounds,check,audit}
