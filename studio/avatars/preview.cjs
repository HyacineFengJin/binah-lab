'use strict'
const { chromium } = require('playwright-core')
const path = require('node:path')
const fs = require('node:fs')
const api = require('./avatars.js')
const catalog = require('../catalog/catalog.json')
const names = Object.fromEntries(catalog.map(({ id, cn }) => [id, cn]))
const prime = [10035, 10059, 13000, 10007, 20008, 20020, 10086, 20041, 20022, 10045, 20027, 10074]
const store = path.join(__dirname, 'previews')
fs.mkdirSync(store, { recursive: true })
async function draw() {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
  })
  const page = await b.newPage()
  await page.route(/^https?:/i, (r) => r.abort())
  try {
    const make = async (file, ids, n = 6, size = 148, showMini = false) => {
      const cols = Math.min(n, ids.length)
      const icon = (id, w) => '<span style="width:' + w + 'px;height:' + w + 'px">' + api.svg(id) + '</span>'
      const sheet = ids
        .map(
          (id) => '<article>' + icon(id, size) + '<b>' + names[id] + '</b><small>' + id + '</small></article>',
        )
        .join('')
      const small = showMini ? '<section>' + ids.map((id) => icon(id, 36)).join('') + '</section>' : ''
      const css =
        '*{box-sizing:border-box;margin:0}body{background:#f2f6fc;font-family:Inter,Arial,"Noto Sans CJK SC",sans-serif;color:#273954;padding:18px}main{display:grid;grid-template-columns:repeat(' +
        cols +
        ',1fr);gap:9px}article{display:flex;align-items:center;justify-content:center;flex-direction:column;min-height:' +
        (size + 62) +
        'px;background:white;padding:5px;border-radius:15px}span,svg{display:block}b{font-size:' +
        (size > 90 ? 18 : 13) +
        'px}small{font-size:12px;letter-spacing:.06em;color:#7789a3;font-weight:600}section{margin-top:16px;display:flex;justify-content:space-around;padding:14px;background:#1d304a;border-radius:14px}'
      await page.setViewportSize({ width: cols * (size + 34) + 36, height: 160 })
      await page.setContent(
        '<!doctype html><html lang="zh-CN"><style>' +
          css +
          '</style><main>' +
          sheet +
          '</main>' +
          small +
          '</html>',
      )
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: path.join(store, file + '.png'), fullPage: true })
    }
    await make('lineup', prime, 6, 156, true)
    if (api.ids.length > 20) {
      const ids = api.ids
      for (let n = 0; n < ids.length; n += 80)
        await make('students-' + (1 + n / 80), ids.slice(n, n + 80), 10, 86)
      await make(
        'variants',
        [
          10005, 10045, 10098, 10099, 10004, 10022, 10086, 10059, 10122, 20001, 10027, 26014, 10006, 10023,
          20007, 10079, 10080, 26011,
        ],
        6,
        130,
        true,
      )
    }
    const poster = path.join(__dirname, '../poster/poster.js')
    if (fs.existsSync(poster)) {
      await page.addScriptTag({ path: path.join(__dirname, 'avatars.js') })
      await page.addScriptTag({ path: poster })
      const png = await page.evaluate(
        async ({ students, prime }) => {
          const team = prime.slice(0, 6).map((id) => ({ id, ex: 5 }))
          const plan = {
            title: '阵容预览',
            stage: '比纳',
            duration: 180,
            terrain: 'outdoor',
            team,
            deck: [0, 1, 3, 4, 2, 5],
            steps: [],
          }
          const portraits = await BAAvatars.portraits(team)
          const [canvas] = await BAPoster.render(plan, { rows: [], effects: [] }, { students }, { portraits })
          return canvas.toDataURL()
        },
        { students: catalog, prime },
      )
      fs.writeFileSync(path.join(store, 'poster.png'), Buffer.from(png.split(',')[1], 'base64'))
    }
  } finally {
    await b.close()
  }
}
draw().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
