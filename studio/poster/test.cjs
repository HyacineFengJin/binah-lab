'use strict'
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const P = require('./poster.js')
const team = ['茜', '未花', '忧', '真纪', '亚子', '日鞠']
const roster = team.map((cn, i) => ({
  id: i + 1,
  slot: i > 3 ? 'special' : 'striker',
  cost: Array(5).fill([2, 6, 3, 5, 3, 3][i]),
  cn,
}))
const data = {
  students: roster,
  rules: {
    1: { target: 'enemy' },
    2: { target: 'enemy' },
    3: { target: 'other' },
    4: { target: 'enemy' },
    5: { target: 'ally' },
    6: { target: 'ally' },
  },
}
const ex = [5, 5, 5, 3, 5, 5]
const run = {
  version: 1,
  title: '比纳野外 · 未花三轮速攻',
  stage: '比纳',
  difficulty: 'INSANE',
  duration: 180,
  terrain: 'outdoor',
  team: roster.map(({ id }, i) => ({ id, ex: ex[i] })),
  deck: [1, 2, 3, 4, 0, 5],
  steps: [],
  startCost: 0,
  opening: 2,
  rate: 0.5052,
  gap: 0.033,
  refill: 0.133,
  autoEffects: true,
  notes: '起手选未花、忧、真纪。两轮增益都给未花，第三发等陨石落地。',
}
const logs = [
  [2, 9, 3, 3.54, 0.54, 4, 1, '减费 2 次', 0],
  [4, 27.6, 3, 9.93, 6.93, 0, 1, '暴击率、暴击伤害', 16],
  [1, 29.233, 3, 7.76, 4.76, 5, null, '', 0, '开完立刻接日鞠。'],
  [5, 29.633, 3, 4.96, 1.96, 2, 1, '攻击力', 13],
  [0, 29.767, 2, 2.03, 0.03, 4, null, '降防', 30],
  [2, 43.7, 3, 7.07, 4.07, 1, 1, '减费 2 次', 0],
  [1, 53, 3, 8.77, 5.77, 5, null, '', 0],
  [5, 53.3, 3, 5.92, 2.92, 0, 1, '攻击力', 13],
  [4, 53.467, 3, 3.01, 0.01, 2, 1, '暴击率、暴击伤害', 16],
  [0, 57.567, 2, 2.08, 0.08, 1, null, '降防', 30],
  [1, 63.4, 3, 3.023, 0.023, 5, null, '', 0, '看准陨石数字，再放最后一发。'],
]
const replay = { rows: [], effects: [], errors: [], warnings: [], rate: run.rate, end: 63.4 }
for (const [i, [actor, t, cost, before, after, next, target, label, len, note]] of logs.entries()) {
  const hand = i
    ? replay.rows[i - 1].hand.map((k, j) => (j === replay.rows[i - 1].slot ? replay.rows[i - 1].next : k))
    : run.deck.slice(0, 3)
  run.steps.push({ actor, time: t, target, note })
  const slot = hand.indexOf(actor)
  replay.rows.push({
    actor,
    target,
    t,
    i,
    cost,
    before,
    after,
    next,
    slot,
    valid: true,
    late: 0,
    overflow: 0,
    hand,
  })
  if (label) replay.effects.push({ label, i, actor, target, start: t + 1, end: t + 1 + len, kind: 'other' })
}
const fixtures = { normal: [run, replay, data] }
const copy = () => structuredClone(fixtures.normal)
const [long, lr, ld] = copy()
long.title = '礼服日奈（连发）与武装星野的跨波次调度，后排专武、同槽连放与保底操作，第一次配队示例'
long.notes = '排版用样例。橙色行表示未解决的冲突，长备注会在表格内自动换行。'
long.stage = '赫赛德（室内版）'
long.terrain = 'indoor'
long.steps[0].note = '等最后一个残血敌人的投射物落地再切波，避免把增益耗在转场。'.repeat(5)
long.steps[0].minCost = 3.8
long.steps[0].wait = 0.4
long.steps[0].cost = 2
lr.rows[0].overflow = 0.3
lr.rows[0].late = 1.2
lr.rows[1].valid = false
lr.rows[1].reason = '当前手牌没有亚子，尝试先用其他牌或调整起手。'
lr.rows[2].t = 186
lr.rows[3].t = null
ld.students[1].cn = '星野（武装·盾）'
ld.students[2].cn = '日奈（礼服）'
ld.students[3].cn = '优香（体操服）'
ld.students[4].cn = '亚子（礼服）'
ld.students[5].cn = '佳代子（正月）'
fixtures.long = [long, lr, ld]
const [open, or, od] = copy()
open.title = '自由练习'
open.notes = ''
open.team[0] = null
open.team[5] = null
open.deck = [1, 2, 3, 4]
open.steps = open.steps.slice(0, 4)
or.rows = or.rows.slice(0, 4)
or.rows[3].t = null
or.rows[3].valid = false
or.rows[3].reason = '队位为空。'
fixtures.empty = [open, or, od]
fixtures.blank = [{ team: Array(6).fill(null), deck: [], steps: [] }, { rows: [], effects: [] }, {}]
const [huge, hr, hd] = copy()
huge.title = '长表分页验证'
huge.duration = 1800
huge.notes = '这里有总备注，会展示阶段交替、补牌变化。'.repeat(49)
huge.steps = Array.from({ length: 240 }, (_, i) => ({
  ...long.steps[i % 11],
  note: i % 3 ? '' : '长备注会自动换行。'.repeat(17) + ' ' + i,
}))
hr.rows = huge.steps.map((s, i) => ({ ...lr.rows[i % 11], t: i * 7, i }))
hr.effects = huge.steps.map((s, i) => ({ i, start: i * 7, end: i * 7 + 13, label: '测试长轴效果' }))
fixtures.huge = [huge, hr, hd]
fixtures.photo = copy()
for (const [i, m] of fixtures.photo[0].team.entries()) {
  Object.assign(m, {
    level: 85 - i,
    stars: i === 0 ? 4 : 5,
    weapon: [0, 50, 40, 30, 40, 30][i],
    bond: 20 + i,
    ns: 10,
    ps: 10,
    ss: i === 2 ? 7 : 10,
    item: i === 4 ? 2 : 0,
    gear: i === 4 ? [12, 12, 12] : [7, 7, 7],
  })
}
const dense = copy()
dense[0].steps = dense[0].steps.slice(0, 2)
dense[0].steps[0].note = '一\n'.repeat(80)
dense[0].notes = ''
dense[0].steps[1].note = '汉'.repeat(160)
dense[0].title = '不拆开出牌步骤'.repeat(8)
fixtures.lines = dense

const hostile = copy()
hostile[0].title = '   =SUM(0\n+1)'
hostile[0].stage = '\ufeff  @命令'
hostile[0].difficulty = '＠全角'
hostile[0].notes = '=1,"测试"'
hostile[0].steps[0].note = '\t +test'
hostile[0].steps[1].note = '第一行，带"引号"\n第二行'
hostile[0].team[0].name = '- test'
hostile[1].rows[0].valid = false
hostile[1].rows[0].reason = '=a,b'
const csv = P.csv(...hostile)
assert(csv.startsWith('\ufeff'))
const parsed = JSON.parse(
  execFileSync(
    'python3',
    [
      '-c',
      'import sys,json,csv,io;print(json.dumps(list(csv.reader(io.StringIO(sys.stdin.read().lstrip("\\ufeff"))))))',
    ],
    { input: csv, encoding: 'utf8' },
  ),
)
assert.equal(parsed.length, 12)
assert(parsed.every((r) => r.length === parsed[0].length))
for (const row of parsed.slice(1))
  for (const str of row) assert(!/^[\s\p{Z}\p{C}]*[=+\-@＝＋－＠]/u.test(str), str)
assert(parsed[1].includes("'=a,b"))
assert(parsed[2].includes('第一行，带"引号"\n第二行'))
assert(P.csv(...fixtures.blank).includes('技能') || P.csv(...fixtures.blank).includes('出牌'))
assert(P.csv(...fixtures.normal).includes('2:30.767'))
assert(P.csv(...fixtures.normal).includes('0.03'))
const dest = path.join(__dirname, 'previews')
fs.mkdirSync(dest, { recursive: true })
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
  })
  const page = await b.newPage()
  const remote = [],
    errors = []
  page.on('pageerror', (error) => errors.push(error.toString()))
  await page.route(/^https?:/, (r) => {
    remote.push(r.request().url())
    r.abort()
  })
  try {
    await page.setContent('<!doctype html><html lang="zh-CN"><title>导出验证</title><body></body></html>')
    await page.addScriptTag({ path: path.join(__dirname, 'poster.js') })
    for (const [key, fixture] of Object.entries(fixtures)) {
      const { pages, imgs, issues } = await page.evaluate(
        async ({ key, fixture }) => {
          const options = {},
            P = globalThis.BAPoster
          if (key === 'photo') {
            const avatar = document.createElement('canvas')
            avatar.width = avatar.height = 180
            const c = avatar.getContext('2d')
            c.fillStyle = '#366a95'
            c.fillRect(0, 0, 180, 180)
            c.fillStyle = '#8fd8c9'
            c.beginPath()
            c.arc(90, 157, 78, 0, 2 * Math.PI)
            c.fill()
            c.fillStyle = '#f9e5d4'
            c.beginPath()
            c.arc(88, 75, 42, 0, 2 * Math.PI)
            c.fill()
            const image = new Image()
            image.src = avatar.toDataURL()
            await image.decode()
            options.portraits = new Map(Array.from({ length: 6 }, (_, i) => [i + 1, image]))
            options.brand = { name: '我的战术记录', site: 'ba.littleica.com' }
          }
          const original = JSON.stringify(fixture)
          const pages = await P.count(...fixture, options)
          const F = CanvasRenderingContext2D.prototype
          const old = F.fillText
          const issues = []
          const recorded = new Map()
          F.fillText = function (str, x, y, max) {
            const width = Math.min(this.measureText(str).width, max)
            const scale = this.getTransform().a
            const start =
              x - (this.textAlign === 'right' ? width : this.textAlign === 'center' ? width / 2 : 0)
            const end = start + width
            if (
              !Number.isFinite(width) ||
              start < 27 ||
              end > 1173 ||
              y < 10 ||
              y * scale > this.canvas.height - 6 ||
              /NaN|undefined|object Object/.test(str)
            )
              issues.push({ str, x, y, max, start, end })
            const id = this.canvas
            const prev = recorded.get(id) || []
            const fontSize = Number(this.font.match(/([\d.]+)px/)?.[1]) || 24
            for (const box of prev.slice(-24)) {
              if (
                Math.abs(y - box.y) < 0.44 * (fontSize + box.fontSize) &&
                start < box.end - 1 &&
                end > box.start + 1
              )
                issues.push({ overlap: [box.str, str], x, y, start, end, box })
            }
            prev.push({ str, start, end, y, fontSize })
            recorded.set(id, prev)
            old.call(this, str, x, y, max)
          }
          const cs = await P.render(...fixture, options)
          F.fillText = old
          if (JSON.stringify(fixture) !== original) issues.push('输入发生改变')
          if (cs.length !== pages) issues.push('页数不等')
          const imgs = []
          let rowN = 0
          for (const [i, canvas] of cs.entries()) {
            if (canvas.width > 1200 || canvas.height > 4096 || canvas.dataset.page !== String(i + 1))
              issues.push('画布尺寸')
            const details = recorded.get(canvas)
            if (!details.length) issues.push('未绘制')
            rowN += details.filter(
              (x) => x.start >= 60 && x.end <= 119 && x.y > 250 && /^\d{2,3}$/.test(x.str),
            ).length
            if (key === 'photo' && !details.some((x) => x.str.includes('技能 5M'))) issues.push('漏绘练度')
            if (key !== 'lines' && (i === 0 || i === cs.length - 1 || (key === 'huge' && i === 1))) {
              const short = document.createElement('canvas')
              short.width = 410
              short.height = Math.round((410 * canvas.height) / canvas.width)
              short.getContext('2d').drawImage(canvas, 0, 0, short.width, short.height)
              imgs.push({
                i,
                w: canvas.width,
                h: canvas.height,
                raw: canvas.toDataURL(),
                thumb: short.toDataURL(),
              })
            }
          }
          if (rowN !== fixture[0].steps.length)
            issues.push('漏画步骤 ' + rowN + '/' + fixture[0].steps.length)
          if (key === 'huge') {
            const [single] = await P.render(...fixture, { page: pages })
            if (single.width !== 1200 || single.dataset.page !== String(pages)) issues.push('单页渲染异常')
            await P.render(...fixture, { page: pages + 1 })
              .then(() => issues.push('超出页数'))
              .catch(() => {})
          }
          return { pages, imgs, issues: issues.slice(0, 5) }
        },
        { key, fixture },
      )
      console.log(
        key,
        pages,
        imgs.map((x) => [x.w, x.h]),
        issues,
      )
      for (const { i, raw, thumb } of imgs) {
        const name = path.join(dest, key + '-' + (i + 1))
        fs.writeFileSync(name + '.png', Buffer.from(raw.split(',')[1], 'base64'))
        fs.writeFileSync(name + '-phone.png', Buffer.from(thumb.split(',')[1], 'base64'))
      }
      errors.push(...issues)
    }
    assert.deepEqual(remote, [])
    assert.deepEqual(errors, [])
    console.log('通过。CSV、公式转义、换行、手机画布、分页与缺图全部完成。')
  } finally {
    await b.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
