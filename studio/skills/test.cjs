'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const S = require('./skills.js')
const data = { skills: require('./skills.json') }
const resolve = (id, extra = {}, options) => S.resolve({ id, ...extra }, data, options)
const fx = (id, key, index = 0, extra = {}) => resolve(id, extra)[key].Effects[index]
const approx = (actual, wanted) => assert.ok(Math.abs(actual - wanted) < 1e-10, actual + ' vs ' + wanted)
const ids = Object.keys(data.skills)
const original = JSON.stringify(data)
assert.equal(ids.length, 286)
assert.equal(S.resolve({ id: -1 }, data), null)
assert.equal(S.resolve(null, data), null)
assert.equal(typeof globalThis.BASkills, 'object')
assert.doesNotMatch(
  fs.readFileSync(require.resolve('./skills.json'), 'utf8'),
  /[<>]|"(?:Desc|Name|Icon|Parameters)"|\.webp|&[a-z]+;|https?:/i,
)

let nSkills = 0,
  nEffects = 0,
  nDamage = 0,
  nWeights = 0
function walk(raw) {
  assert.ok(raw.Trigger.kind)
  nSkills++
  for (const e of raw.Effects) {
    nEffects++
    if (e.Type === 'Damage') {
      nDamage++
      assert.ok(Number.isInteger(e.Block))
      assert.ok(e.Hits.length > 0 && e.Hits.every(Number.isFinite))
      nWeights += e.Hits.length
    }
  }
  for (const child of raw.ExtraSkills ?? []) walk(child)
  if (raw.FormChange) walk(raw.FormChange)
}
function verify(skill, raw, lv, weapon) {
  if (!raw) return assert.equal(skill, null)
  assert.equal(skill.level, lv)
  assert.equal(skill.Effects.length, raw.Effects.length + (weapon?.Effects.length ?? 0))
  assert.equal(skill.duration, (raw.Duration ?? 0) / 30)
  for (const [i, e] of raw.Effects.entries()) {
    const a = skill.Effects[i]
    assert.equal(a.index, i)
    if (e.Scale != null) assert.equal(a.baseScale ?? a.Scale, e.Scale[Math.min(lv, e.Scale.length) - 1])
    if (e.Value != null)
      assert.deepEqual(
        a.Value,
        e.Value.map((v) => v[Math.min(lv, v.length) - 1]),
      )
    for (const k of ['scale', 'duration', 'period', 'lag', 'chance', 'defFactor'])
      assert.ok(Number.isFinite(a[k]), k)
    const mult = S.multiplier(a, { targetHp: 0.5, selfHp: 0.5, distance: 540, stats: {}, extraCost: 2 })
    assert.ok(mult >= 0 && Number.isFinite(mult))
  }
  if (raw.FormChange) verify(skill.FormChange, raw.FormChange, lv)
  for (let j = 0; j < (raw.ExtraSkills?.length ?? 0); j++) verify(skill.ExtraSkills[j], raw.ExtraSkills[j], lv)
}
for (const id of ids) {
  const raw = data.skills[id]
  for (const skill of Object.values(raw)) walk(skill)
  for (let lv = 1; lv <= 10; lv++) {
    const item = lv % 2 === 0 ? 2 : 0,
      weapon = lv < 6 ? 30 : 40,
      ex = Math.min(5, lv)
    const set = resolve(+id, { ns: lv, ps: lv, ss: lv, item, weapon, ex })
    verify(set.aa, raw.Normal, ex)
    verify(set.ex, raw.Ex, ex)
    verify(set.ns, (item === 2 && raw.GearPublic) || raw.Public, lv)
    verify(set.ss, raw.ExtraPassive, lv)
    verify(set.ps, raw.Passive, lv, set.wp)
    verify(set.wp, weapon > 30 ? raw.WeaponPassive : undefined, lv)
    assert.equal(set.forms.length, 1 + (raw.Ex.ExtraSkills ?? []).filter((s) => s.Type === 'Ex').length)
    for (const skill of [...set.forms, ...set.aaForms, ...set.nsForms, set.ps, set.ss]) {
      for (const e of S.effects(skill, {
        levels: set.levels,
        target: { armor: 'HeavyArmor', size: 'Large' },
      })) {
        assert.equal(e.Type, skill.Effects[e.index].Type)
      }
    }
  }
}
assert.deepEqual([nSkills, nEffects, nDamage, nWeights], [1737, 2315, 724, 3496])
assert.equal(ids.filter((id) => data.skills[id].GearPublic).length, 72)
assert.equal(ids.filter((id) => data.skills[id].Normal).length, 193)
assert.equal(resolve(16001, { stars: 1 }).ps, null)
assert.equal(resolve(13000, { stars: 2 }).ss, null)
assert.equal(resolve(10059, { stars: 4, weapon: 50 }).wp, null)
assert.equal(resolve(10059, { weapon: 0, weaponStars: 2 }).wp, null)
assert.equal(resolve(10059, { weapon: 30 }).ps.Effects.length, 1)
assert.equal(resolve(10059, { weapon: 1, weaponStars: 2 }).ps.Effects.length, 2)
assert.equal(resolve(10059, { weapon: 31 }).ps.Effects.length, 2)
assert.equal(resolve(10059, { weapon: 40, weaponStars: 1 }).ps.Effects.length, 1)
assert.equal(resolve(10059, { ex: 500 }).ex.level, 5)
assert.equal(resolve(10059, { ex: 0 }).ex.level, 1)
assert.equal(resolve(10059, { item: 2 }).gear, false)

const mika = resolve(10059)
assert.equal(mika.ex.cost, 6)
assert.equal(mika.ex.duration, 5.9)
assert.equal(mika.ex.Effects[0].Scale, 154036)
assert.equal(mika.ex.Effects[0].Hits.length, 11)
assert.equal(mika.ex.Effects[0].Hits.at(-1), 5000)
assert.equal(mika.ex.Effects[0].CriticalCheck, 'Always')
assert.equal(mika.ps.Effects[1].value, 4940)
assert.deepEqual(mika.ns.Trigger, { kind: 'attacks', every: 5 })
for (const count of [1, 5, 10, 11, 15]) {
  assert.equal(S.triggerChance(mika.ns.Trigger, { count }), +(count % 5 === 0))
}
for (const nsCasts of [1, 2, 3, 4, 5, 6]) {
  const meteors = S.effects(mika.ns, { nsCasts })
  assert.equal(meteors.length, nsCasts % 3 === 0 ? 2 : 1)
  assert.equal(meteors[0].index, 0)
  assert.equal(meteors[0].Block, 1)
  if (meteors[1]) assert.equal(meteors[1].Block, 0)
}
for (const hp of [-0.3, 0, 0.5, 1, 1.3]) {
  const targetHp = Math.min(1, Math.max(hp, 0))
  approx(S.multiplier(mika.ex.Effects[0], { targetHp: hp }), 1 + targetHp)
  approx(S.multiplier(fx(26014, 'ex'), { targetHp: hp }), 3 - 2 * targetHp)
  approx(S.multiplier(mika.ex.Effects[0], { targetHp: hp, skipTargetHp: true }), 1)
}
assert.equal(S.multiplier(mika.ex.Effects[0], { targetHp: false }), 1)
assert.equal(S.multiplier(fx(10136, 'ns'), { stats: { AttackSpeed: 25000 } }), 2.4)
approx(S.multiplier(fx(10136, 'ns'), { stats: { AttackSpeed_Coefficient: 7500 } }), 1.7)
approx(S.multiplier(fx(16020, 'aa'), { stats: { EnhanceExDamageRate_Base: 7200 } }), 1.72)
approx(S.multiplier(fx(16010, 'ss'), { distance: 750 }), 1.25)
approx(S.multiplier(fx(20026, 'ex'), { extraCost: 8 }), 2.05)
for (const [id, minHp, maxHp] of [
  [10009, 0, 1],
  [13007, 1, 0],
]) {
  const e = fx(id, 'ss')
  approx(S.multiplier(e, { selfHp: minHp }) * e.Scale, e.MultiplierConstant)
  approx(S.multiplier(e, { selfHp: maxHp }), 1)
}
console.log(nSkills, nEffects, nDamage, nWeights)
const hina = resolve(10086)
assert.deepEqual(
  hina.forms.map((z) => z.cost),
  [6, 0, 0, 0],
)
assert.deepEqual(
  hina.forms.slice(1).map((z) => z.Effects[0].Hits.length),
  [3, 3, 7],
)
assert.equal(S.selectForm(hina, { active: true, used: 2 }).form, 3)
assert.equal(S.selectForm(hina, { active: true, used: 2 }).aa, null)
assert.equal(S.selectForm(hina, { active: false }).form, 0)
assert.equal(S.selectForm(hina, { active: true, elapsed: 10 }).form, 0)
assert.equal(S.selectForm(hina, { active: true, cc: true }).form, 0)
assert.equal(S.selectForm(hina, { form: 99 }).form, 0)
assert.equal(resolve(10086, {}, { form: 99 }).form, 0)
assert.deepEqual(resolve(10086, {}, { form: 2 }).ex, hina.forms[2])
const toki = resolve(10062, { item: 2 })
assert.equal(toki.forms[1].Effects[0].defFactor, 0.4)
assert.equal(S.selectForm(toki, { active: true }).ns.Trigger.first, 0)
assert.equal(S.selectForm(toki, { active: true }).aa, toki.aaForms[1])
assert.equal(S.selectForm(toki, { active: true, used: 2 }).form, 1)
assert.equal(S.selectForm(toki, { active: true, used: 3 }).form, 0)
assert.equal(S.selectForm(toki, { active: true, used: 3 }).aa, toki.aa)
assert.equal(S.effects(toki.forms[1]).length, 2)
assert.equal(S.effects(toki.forms[1], { secondary: true }).length, 3)
const swim = resolve(10122)
assert.equal(S.selectForm(swim, { target: 'self' }).cost, 2)
assert.equal(S.selectForm(swim, { active: true, target: 'self' }).cost, 0)
assert.equal(S.selectForm(swim, { target: 'enemy' }).cost, 4)
assert.deepEqual(
  [0, 1, 2, 3, 4, 5].map((used) => S.selectForm(swim, { active: true, used }).cost),
  [4, 4, 6, 6, 10, 10],
)
assert.equal(S.selectForm(resolve(10109), { casts: 2 }).form, 1)
assert.equal(resolve(10013, { ex: 4 }).rule.reloads, 1)
assert.equal(resolve(10013).rule.reloads, 2)
assert.equal(fx(10065, 'ns', 0, { ns: 1 }).duration, 25)
assert.equal(fx(10065, 'ns', 0, { ns: 10 }).duration, 40)
assert.equal(fx(13010, 'ex', 0, { ex: 1 }).duration, 15)
assert.equal(fx(13010, 'ex').duration, 25)
assert.equal(resolve(20007, { ex: 5, ps: 10 }).ex.ExtraSkills[0].Effects[0].value, 3405)
const kurumi = resolve(10140).ex
assert.equal(kurumi.Effects[0].HealOnEndByRemainingShield, 0.5)
assert.equal(kurumi.Effects[0].ReplaceIncomingShieldByOwnHeal, 1)
assert.equal(kurumi.ExtraSkills[0].Effects[0].Scale, 3406)
assert.equal(kurumi.ExtraSkills[0].Effects[0].MaxHits, 30)
assert.equal(kurumi.ExtraSkills[0].Effects[1].duration, 3.1)
assert.equal(fx(10039, 'ex').MaxHits, 120)
assert.equal(fx(20023, 'ex', 1, { ex: 2 }).rate, 0.3)
assert.equal(fx(20023, 'ex', 1).duration, 15)
assert.equal(fx(10008, 'ex', 1, { item: 2 }).Scale, 152571)
assert.equal(fx(10008, 'ex', 1).Scale, 129689)
assert.equal(fx(10000, 'ns', 0).chance, 1)
assert.equal(fx(10000, 'ns', 1).chance, 0.5)
assert.equal(fx(10000, 'ns', 1, { item: 2 }).chance, 1)
assert.equal(S.effects(resolve(20003).ex, { Mashiro_default_GearPublic: 2 })[1].chance, 1)
assert.equal(S.effects(resolve(20003).ex, { Mashiro_default_GearPublic: 0 })[1].chance, 0.75)
assert.equal(S.effects(resolve(10016).ss, { team: [10016, 13011] })[0].value, 3448)
assert.equal(S.effects(resolve(10016).ss, { team: [10016] })[0].value, 2873)
assert.equal(S.effects(resolve(10016).ex, { team: [10016] }).length, 1)
assert.equal(S.effects(resolve(10016).ex, { team: [10016, 13011] }).length, 2)
assert.equal(S.effects(resolve(10048).ss, { team: [10048] }).length, 0)
assert.equal(S.effects(resolve(10048).ss, { team: [10048, 10019] })[0].value, 3671)
assert.equal(S.effects(resolve(10048).ss, { team: [10048, 10021] })[0].value, 3671)
assert.equal(S.effects(resolve(10048).ss, { team: [10048, 20063] })[0].value, 3671)
assert.equal(S.effects(resolve(20017).ex, { team: [20017, 10048, 10019] })[1].value, -3015)
assert.equal(S.effects(resolve(20017).ex, { team: [20017, 10048, 10130] })[1].value, -3015)
assert.equal(S.effects(resolve(20017).ex, { team: [20017, 10048, 10041] })[1].value, -5168)
assert.equal(S.effects(resolve(16009).ss, { team: [{ id: 16009 }, 10014, 10040] })[0].value, 4788)
assert.equal(S.effects(resolve(10053).ns, { shielded: true })[0].Type, 'Buff')
assert.equal(S.effects(resolve(10053).ns, { shielded: false })[0].Type, 'Shield')
assert.equal(
  S.effects(resolve(20060).ns, { target: { role: 'Supporter' }, buddySameRole: true, CH0347_Ex_01: 1 })[0]
    .duration,
  25,
)
assert.equal(resolve(10031, { ss: 4 }).ss.stacks.max, 4)
assert.equal(resolve(10091, { ex: 5 }).ex.stacks.gain, 2)
assert.equal(S.effects(resolve(10099).aa, { levels: { ss: 10 } })[0].defFactor, 0.15)
assert.equal(S.effects(resolve(10099).aa, { levels: { ss: 9 } })[0].defFactor, 0.4)
assert.equal(S.effects(resolve(10099).aa, { levels: { ss: 9 } }).length, 1)
assert.equal(S.effects(resolve(10099, { ss: 9 }).aa)[0].defFactor, 0.4)
assert.equal(S.effects(resolve(10099, { ss: 10 }).aa)[0].defFactor, 0.15)
assert.equal(S.effects(resolve(20033).ex, { enemies: 11 })[0].Group, 2)
assert.equal(S.effects(resolve(10041).ss, { debuffs: 0 }).length, 0)
assert.equal(S.effects(resolve(10041).ss, { debuffs: 8 })[0].Group, 4)
assert.equal(S.effects(resolve(10015).ex, { energy: 1 })[0].Group, 1)
assert.equal(S.effects(resolve(10063).ex, { bomb: 2 }).length, 1)
assert.deepEqual(
  S.effects(resolve(10070, { ex: 1 }).ex).map((e) => e.index),
  [0, 1],
)
assert.deepEqual(
  S.effects(resolve(10070, { ex: 3 }).ex).map((e) => e.index),
  [0, 1, 2],
)
assert.deepEqual(
  S.effects(resolve(10070, { ex: 5 }).ex).map((e) => e.index),
  [0, 1, 2, 3],
)
assert.equal(S.effects(resolve(26000, { ex: 2 }).ex).length, 1)
assert.equal(S.effects(resolve(26000, { ex: 3 }).ex).length, 2)
assert.equal(S.effects(resolve(10005, { ex: 2 }).ex).length, 2)
assert.equal(S.effects(resolve(10005, { ex: 3 }).ex).length, 3)
const recipients = (id, n, ex = 5) => S.effects(resolve(id, { ex }).ex, { targetIndex: n }).map((e) => e.index)
assert.deepEqual(recipients(10069, 0, 4), [0])
assert.deepEqual(
  [0, 1, 2, 3, 4].map((n) => recipients(10069, n)),
  [[0, 2], [1], [1], [0, 2], []],
)
assert.deepEqual(
  [0, 1, 2].map((n) => S.effects(resolve(10036, { item: 2 }).ns, { targetIndex: n }).map((e) => e.index)),
  [[0], [1], []],
)
assert.deepEqual(
  [0, 1, 2].map((n) => S.effects(resolve(10034, { item: 2 }).ns, { targetIndex: n }).map((e) => e.index)),
  [[0, 1], [1], [1]],
)
assert.deepEqual(
  [1, 2, 3, 4].map((nsCasts) => S.effects(resolve(26011).ns, { nsCasts, targetIndex: 2 }).length),
  [0, 0, 1, 1],
)
approx(S.multiplier(fx(10002, 'ex'), { targetIndex: 2 }), 0.8)
approx(S.multiplier(fx(10002, 'ex'), { targetIndex: 9 }), 0.3)
approx(S.multiplier(fx(16006, 'ex'), { targetIndex: 1 }), 0.9)
const hibiki = resolve(20000, { item: 2 }).ns
assert.equal(hibiki.Falloff.includedInHits, true)
assert.deepEqual(hibiki.Effects[0].Hits, [10000, 5500, 1000, 1000, 1000])
approx(S.multiplier(hibiki.Effects[0], { targetIndex: 2 }), 1)
assert.equal(S.effects(resolve(26014).ex, { targetHp: 0.2 }).length, 1)
assert.equal(S.effects(resolve(26014).ex, { targetHp: 0.199 }).length, 4)
assert.equal(S.effects(resolve(26014).ex, { targetHp: null }).length, 1)
const ssChance = (id, state) => S.triggerChance(resolve(id).ss.Trigger, state)
assert.equal(ssChance(10009, { selfHp: 0 }), 1)
assert.equal(ssChance(10043, { targetHp: 0.3 }), 0)
assert.equal(ssChance(10043, { targetHp: 0.299 }), 1)
assert.equal(ssChance(10043, { targetHp: null }), 0)
assert.equal(ssChance(16010, { distance: 0 }), 1)
assert.equal(ssChance(10097, { target: { Size: 'XLarge' } }), 1)
assert.equal(ssChance(10097, { target: { size: 'Medium' } }), 0)
assert.equal(ssChance(16019, { target: { armor: 'HeavyArmor' } }), 1)
assert.equal(ssChance(10061, { target: { ArmorType: 'LightArmor' } }), 0)
assert.equal(ssChance(16007, { target: { shield: 1 } }), 1)
assert.equal(ssChance(10004, { target: { cover: false } }), 1)
assert.equal(ssChance(10004, { target: {} }), 0)
assert.equal(ssChance(10040, { cc: true }), 1)
assert.equal(ssChance(10041, { debuffs: 1 }), 1)
assert.equal(ssChance(10041, { debuffs: 1, event: 'ex' }), 0)
assert.equal(ssChance(10091, { stacks: { CH0220_Public: 1 } }), 1)
assert.equal(S.triggerChance(resolve(10009).ns.Trigger, { elapsed: 9, event: 'attack' }), 0)
assert.equal(S.triggerChance(resolve(10009).ns.Trigger, { elapsed: 10, event: 'attack' }), 0.2)
assert.equal(S.triggerChance(resolve(10009).ns.Trigger, { elapsed: 10, event: 'hit' }), 0)
assert.equal(S.triggerChance(resolve(10020).ns.Trigger, { hp: 0.5, self: false }), 0)
assert.equal(S.triggerChance(resolve(10020).ns.Trigger, { hp: 0.49, self: false }), 1)
assert.equal(S.triggerChance(resolve(10020).ns.Trigger, { hp: 0.49, self: true }), 0)
assert.equal(S.triggerChance(resolve(16008).ns.Trigger, { ammo: 3 }), 1)
assert.equal(S.triggerChance(resolve(16008).ns.Trigger, { ammo: 4 }), 0)
assert.equal(resolve(10117, { ss: 10 }).ss.Trigger.every, 2)
assert.equal(resolve(10117, { ss: 6 }).ss.Trigger.every, 4)
assert.equal(resolve(10007).ns.Trigger.first, 25)
assert.equal(resolve(13014).ns.Trigger.first, 0)
assert.equal(S.triggerChance(resolve(13014).ns.Trigger, { time: 40, uses: 1 }), 1)
assert.equal(S.triggerChance(resolve(13014).ns.Trigger, { time: 39.9, uses: 1 }), 0)
const himari = fx(20020, 'ex')
assert.equal(himari.value, 10503)
assert.equal(himari.lag, 1)
assert.equal(himari.duration, 13)
const records = [
  { fx: fx(10085, 'ex'), source: 'Ex', target: 1, start: 0, end: 30 },
  { fx: fx(10085, 'ns'), source: 'ns', target: 1, start: 1, end: 25 },
  { fx: himari, source: 'ex', target: 1, start: 3 },
  { fx: himari, source: 'ex', target: 2, start: 4 },
]
assert.deepEqual(
  S.activeBuffs(records, 3, 1).map((r) => r.value),
  [10503, 2436],
)
assert.deepEqual(
  S.activeBuffs(records, 16, 1).map((r) => r.value),
  [2436],
)
assert.equal(S.activeBuffs(records, 25, 1).length, 0)
const stack = [0, 1, 2, 3, 4, 5].map((start) => ({ fx: fx(10022, 'ss'), start, source: 'ss', target: 0 }))
assert.equal(S.activeBuffs(stack, 6, 0)[0].stacks, 5)
assert.equal(JSON.stringify(data), original)
console.log('技能表与适配层验证通过')
