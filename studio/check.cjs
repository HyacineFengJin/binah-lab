'use strict'
// Run one test process at a time so the long search and browser suites do not compete.
const {spawnSync}=require('node:child_process')
const path=require('node:path')
const cases=[
 'verify','action/test','boss/test','chaincards/test','chaincards/integration','chaincards/stress','combat/test','combat/all --control',
 'combat/examples','combat/recordings','damage/test','damage/audit','draft/test','enemy/test',
 'imports/test','notation/test','rules/verify-engine','sharing/test','skills/test','stats/test','strategy/test'
]
if(process.argv.includes('--browser')){
  cases.push('avatars/test','poster/test','browser/view 1440 1280 768 390 320')
  for(const n of [1280,390])for(const test of ['smoke','battle','workspace'])cases.push('browser/'+test+' '+n)
  cases.push('browser/workspace 320','browser/workspace 768')
}
let failures=0
for(const key of cases){
  const [file,...args]=key.split(' ')
  const target=path.resolve(__dirname,file+'.cjs')
  const start=Date.now()
  const r=spawnSync(process.execPath,[target,...args],{cwd:path.dirname(target),encoding:'utf8',maxBuffer:8388608})
  const error=!!r.error||r.status!==0
  console.log(error?'FAIL':'PASS',key,(Date.now()-start)+'ms')
  if(error||process.argv.includes('--verbose'))console.log(r.error??'',r.stdout,r.stderr)
  if(error)failures++
}
console.log(cases.length-failures,'/',cases.length,'suites passed')
process.exitCode=failures?1:0
