'use strict'
// Same input, budget, verification seed series and playback path as the site.
require('./node.cjs')
const {BALab:L,BASolver:S}=globalThis
const {strict:assert}=require('node:assert')
const cases=process.argv.includes('--all')?L.exampleInfo.map(x=>x.key):['mika']
const budget=Number(process.env.BA_BUDGET||1200),trials=Number(process.env.BA_TRIALS||512)
const goals=['time','stable','damage']
const gaps=process.argv.includes('--all')?[.2]:[1/30,.2,.35]
for(const key of cases)for(const goal of goals)for(const gap of gaps){
  const p=L.example(key)
  p.gap=gap
  const o={budget,goal,keep:0,seed:39,trials}
  const r=S.finish(p,o,S.jobs(p,o).map(j=>S.run(j)))
  const base=r.candidates[r.baseIndex],best=r.candidates[0]
  for(const c of r.candidates)assert.equal(S.verify(c)?.changed,false)
  const result=c=>c&&{seconds:c.kill==null?null:+c.kill.toFixed(3),hpAtGoal:c.goalHP,
    wins:c.wins,rate:c.rate,interval95:c.interval,invalid:c.invalidTrials}
  console.log(JSON.stringify({key,goal,gap,budget,trials,seed:r.seed,deadline:r.deadline,
    original:result(base),suggestion:result(best),steps:best.plan.steps.length,
    casts:best.plan.steps.map(s=>s.actor).join(''),evaluations:r.count,extra:r.extra}))
}
