// Optional fixture builder for the original seven annotated recordings.
// Run in the research workspace. Public tests use the emitted numeric fixture only.
const assert = require('node:assert/strict')
const {writeFileSync} = require('node:fs')
const {join} = require('node:path')
const old = require('../../model.js')
const variants = require('../../variants.js')
const {compareVolley} = require('../../microscope.js')
const six = require('../../records.json')
const seventh = require('../../holdout.json').records

const videos = {
  field: 'BV13vwJeBEt4', city: 'BV11D421p7MY', hestia: 'BV1Vu4y167GG',
  snow: 'BV16zwne9En4', yumi: 'BV1qk4y1F7G4', otogi: 'BV1pF411S7v1', yeming: 'BV1VF411S7ZT'
}
const bp = n => Math.round(10000 * n)
const fixtures = []
for (const [run,video] of Object.entries(videos)) {
  const config = variants.scenarios(old,run).find(v => v.recommended).c
  const fight = old.compile(config), p = fight.p
  assert.equal(p.storm, true)
  assert.equal(p.ue2, true)
  assert.equal(p.hoshi, false)
  assert.equal(p.extra, 1)
  assert.equal(p.hp, 7000000)
  assert.equal(p.def, 5000)
  const file = run === 'yeming' ? seventh : six
  const shots = new Map(), active = new Map()
  for (const e of fight.line) {
    if (e.kind === 'buff') active.set(e.key,e)
    if (e.kind !== 'mika') continue
    const buff = k => active.get(k)?.end > e.t ? bp(active.get(k).value) : 0
    const mask = [buff('attack'),buff('critical'),buff('akane') + buff('maki'),
      buff('swim') + buff('clue'), buff('dodge')]
    shots.set(e.group + '/' + e.part, {mask, e})
  }
  const rows = []
  for (const d of file.bursts.filter(x => x.run === run)) {
    const q = compareVolley(old,fight,d)
    for (const r of q.rows) {
      const {mask,e} = shots.get(q.g.cast + '/' + r.part)
      assert.equal(r.known, r.k !== 'mix')
      assert.ok(Math.abs(e.scale - 15.4036 * (r.part === 11 ? .5 : .05)) < 1e-8)
      rows.push([d.serial,r.part,r.v0,r.v1,r.k,r.h0,r.h1,r.known ? r.raw : null,
        ...mask,e.atk,e.def,bp(e.cm),bp(e.type),r.low,r.high])
    }
  }
  // Independent normal/basic attacks are used only to test the final multiplier.
  const other = (file.extra?.[run] || []).filter(x => /^(aa[1-5]|ns[1-3]|meteor)$/.test(x[0]) && x[8])
    .map(x => x.slice(0,9))
  fixtures.push({run,video,attack:p.atk[1],gear:p.gear[1]/100,support:p.support,
    critDmg:p.critBase * 100,terrain:p.city ? 'urban' : 'outdoor',fuuka:p.fuuka,rows,other})
}
const fields = 'cast part videoStart videoEnd evidence hp0 hp1 shown atkBuff critBuff defDown pierceBuff evadeDown oldAtk oldDef oldCritDmg oldType oldLow oldHigh'
const out = {fields, fixtures}
writeFileSync(join(__dirname,'recordings.json'), JSON.stringify(out) + '\n')
