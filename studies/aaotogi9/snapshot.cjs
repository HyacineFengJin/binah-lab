/* Optional. Reconstruct the hypothesized S39 timing using the otogi replay.
   Usage: node snapshot.cjs [path/to/model.js] > candidate.json */
const path = require('node:path')
const fs = require('node:fs')
const crypto = require('node:crypto')
const source = path.resolve(process.argv[2] || path.join(__dirname, '../../model.js'))
const lab = require(source)
const settings = {mikaMotion:'split', entryTicks:55, restartTicks:20, meteorTicks:65}
const b = lab.compile({...lab.defaults('otogi'), ...settings})
const p = b.p
const cal = lab.mikaCalendar({
  start:Math.round(p.start*30)+5,
  limit:p.limit,
  ex:b.s.casts.filter(e=>e.x===1).map(e=>e.t), moves:p.moves,
  exLock:p.lock[1], allowNs:p.sub, period:Math.round(p.period[1]*30),
  ...lab.mikaOptions(p),
})
const rows={}
function record(key,tick,kind) {
  if (!kind) return void (rows[key]={tick})
  const e=b.line.find(e=>e.t===tick && e.x===1 && e.kind===kind)
  if (!e || e.pc!==1 || e.segments!==1 || e.bonus!==0) throw new Error('Check assumptions for '+key)
  const unit=e.scale*e.cm*e.base
  // On hit, timer and damage formula from this specific build.
  rows[key]={tick,lo:Math.floor(unit*e.low),hi:Math.floor(unit),hit:e.hit,tags:e.tags}
}
for (const [i,skill] of cal.skills.slice(0,2).entries()) {
  record('NS'+(i+1)+'-banner',skill.t)
  skill.pieces.forEach((t,j)=>record('NS'+(i+1)+'-'+(j+1),t,'ns'))
}
cal.hits.filter(e=>e.kind==='aa' && e.count===15).forEach((e,i)=>record('AA-'+(i+1),e.t,'aa'))
console.log(JSON.stringify({
  run:'otogi',variant:'普攻逐枪',settings,model_sha256:crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),
  exTicks:b.s.casts.filter(e=>e.x===1).map(e=>e.t),rows},null,2))
