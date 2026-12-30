// Optional refresh only. The actual study reads the snapshot, never the work tree.
'use strict'
const fs = require('node:fs'),
  path = require('node:path')
const crypto = require('node:crypto')
const root = path.resolve(process.argv[2] || path.join(__dirname, '../..'))
const file = (name) => path.join(root, name)
const L = require(file('model.js')),
  V = require(file('variants.js'))
const O = require(file('observations.json')),
  R = require(file('records.json'))
const ids = ['field', 'snow', 'hestia', 'city', 'wild', 'jp', 'yumi']
const clips = {},
  cases = []
for (const id of ids) {
  if (!O[id]) continue
  const { video, duration, hand, refill, note } = O[id]
  clips[id] = {
    video,
    duration,
    hand,
    refill: refill || [],
    note,
    info: R.info[id],
    traces: R.traces[id] || [],
  }
  const list = V.scenarios(L, id)
  const add = (key, o) => cases.push({ id, key, name: o.name, config: o.c, why: o.why })
  add('base', list[0])
  if (id === 'city')
    add(
      'cityReview',
      list.find((x) => x.recommended),
    )
  if (id === 'field') {
    const pair = list.find((x) => x.name === '只改操作与补牌')
    if (pair) add('fieldPaid', pair)
    const part = list.find((x) => x.name === '再加普攻计数')
    if (part) add('fieldTiming', part)
    const review = list.find((x) => x.recommended)
    if (review) add('fieldReview', review)
    const alt = list.find((x) => x.name === '试专三 T877')
    if (alt) add('fieldAlt', alt)
  }
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const source = Object.fromEntries(
  ['model.js', 'variants.js', 'records.json', 'observations.json'].map((f) => [f, sha(file(f))]),
)
const studentFile = process.argv[4] && path.resolve(process.argv[4])
let regen
if (studentFile) {
  const students = JSON.parse(fs.readFileSync(studentFile, 'utf8'))
  const ids = [10059, 10035, 10007, 13000, 20008, 20020, 20022, 10073]
  const skill = students[20020].Skills.ExtraPassive
  regen = {
    source: 'https://schaledb.com/data/en/students.json',
    sha256: sha(studentFile),
    members: ids.map((id) => ({ id, name: students[id].Name, base: students[id].RegenCost })),
    stat: skill.Effects[0].Stat,
    targets: skill.Effects[0].Target,
    level10: skill.Effects[0].Value[0][9],
    tooltip: skill.Parameters[0][9],
  }
} else regen = require('./data.json').regen
const data = { source, regen, clips, cases }
const dest = path.resolve(process.argv[3] || __dirname)
fs.mkdirSync(dest, { recursive: true })
fs.writeFileSync(path.join(dest, 'data.json'), JSON.stringify(data, null, 1) + '\n')
fs.copyFileSync(file('model.js'), path.join(dest, 'engine.cjs'))
console.log(
  'Cases',
  cases.length,
  'samples',
  Object.values(clips).map((c) => c.traces.length),
)
