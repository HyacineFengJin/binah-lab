'use strict'
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const L = require('./model'),
  records = {...require('./observations.json'),...require('./holdout.json').observations}
const target = path.resolve(process.argv[2] || 'BinahLab09.html')
const folder = path.resolve(process.argv[3] || 'ui-checks')
fs.mkdirSync(folder, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
  })
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 1240 },
    acceptDownloads: true,
    offline: true,
  })
  let p = await ctx.newPage(),
    errors = [],
    requests = [],
    pages = 0,
    downloads = 0
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.warn(e.message)
  })
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  p.setDefaultTimeout(15000)
  const t = (s) => p.locator(s).innerText(),
    click = (s) => p.locator(s).click(),
    fill = (s, a) => p.locator(s).fill(String(a)),
    sel = (s, a) => p.locator(s).selectOption(String(a)),
    snap = async (name, fullPage = false) =>
      p.screenshot({ path: path.join(folder, name + '.png'), fullPage })
  const preset = async (id) => click('[data-p="' + id + '"]')
  const tab = async (id) => {
    await click('[data-page="' + id + '"]')
    pages++
    let txt = await t('#' + id)
    assert(!/NaN|undefined|Infinity/.test(txt))
    return txt
  }
  const grab = async (s, file) => {
    let promise = p.waitForEvent('download')
    await click(s)
    let down = await promise,
      loc = path.join(folder, file)
    await down.saveAs(loc)
    downloads++
    return fs.readFileSync(loc, 'utf8')
  }
  const search = async () => {
    await click('#auto')
    await p.waitForFunction(() => document.getElementById('auto').textContent === '自动排轴')
    assert.match(await t('#info'), /搜索 [0-9,]+ 个候选/)
  }
  try {
    await p.goto(pathToFileURL(target).href)
    await p.waitForSelector('#chart #cross')
    await snap('start')
    for (const [id, a] of Object.entries(records)) {
      await preset(id)
      const b = L.compile(L.defaults(id))
      assert((await t('#stats')).includes((b.kill / 30).toFixed(2)))
      await tab('parts')
      assert.equal(await p.locator('#parts .burst button').count(), b.groups.length)
      await click('#parts .burst button:last-child')
      await tab('routine')
      assert.equal(await p.locator('#routine > .scroll tbody tr').count(), b.s.casts.length)
      const plan = await grab('#deckCsv', id + '-plan.csv')
      assert.equal(plan.split('\r\n').length, b.s.casts.length + 1)
      await tab('compare')
      await click('#byHp')
      assert.equal(await p.locator('#obsTable tbody tr').count(), a.checkpoints.length)
      await click('#sortErrors')
      assert.equal(
        (await grab('#obsCsv', id + '-compare.csv')).split('\r\n').length,
        a.checkpoints.length + 1,
      )
      await click('#byHand')
      assert.equal(await p.locator('#auditBody tbody tr').count(), a.hand.length)
      await click('#findWindow')
      if (id === 'jp') {
        assert.match(await t('#foundTimes'), /76 个刻度/)
        await snap('window', true)
      }
      assert.equal((await grab('#handCsv', id + '-hand.csv')).split('\r\n').length, a.hand.length + 1)
      if (a.refill) {
        await click('#blankProbe summary')
        assert.equal(await p.locator('#blankProbe tbody tr').count(), a.refill.length)
      }
      if (id === 'wild') {
        assert.match(await t('.holdout'), /16 \/ 20/)
        await click('#crossReplay')
        assert.equal(await p.locator('#plan').inputValue(), L.defaults('field').plan)
        assert.match(await t('#auditBody'), /16 \/ 20/)
        await click('#thisReplay')
        assert.match(await t('#auditBody'), /20 \/ 20/)
      }
      let ac = await tab('actors')
      assert.equal(ac.includes('录像结算'), !!a.totals)
      await tab('events')
      await sel('#filter', 'all')
      assert.equal(await p.locator('#table tbody tr').count(), b.line.length)
      const ev = await grab('#csv', id + '-events.csv')
      assert.equal(ev.split('\r\n').length, b.line.length + 1)
      assert.match(await tab('mc'), /Wilson/)
      let saved = JSON.parse(await grab('#save', id + '.json'))
      assert.deepEqual(saved.config, L.defaults(id))
      await click('#next')
      await click('#prev')
      await click('#span')
      assert.equal(await p.locator('#scrub').getAttribute('max'), '5400')
      await click('#span')
      await tab('parts')
      await search()
      assert(await p.locator('#benchmark').isVisible())
      assert.match(await tab('routine'), /备用/)
      await click('#undo')
      assert.equal(await p.locator('#plan').inputValue(), L.defaults(id).plan)
      console.log('✓', id)
    }
    await preset('field')
    await tab('routine')
    await click('#lagCheck summary')
    await p.waitForSelector('#lagContent tbody')
    assert.match(await t('#lagContent'), /107,577/)
    await sel('#lagChoice', '0.5')
    assert.match(await t('#lagContent'), /194,294/)
    assert.equal((await grab('#lagCsv', 'field-delay.csv')).split('\r\n').length, 12)
    await click('#lagCheck summary')
    await click('#openCheck summary')
    assert.match(await t('#openReport'), /六种补牌中 2 种牌序可行，1 种/)
    assert.equal((await grab('#decksCsv', 'decks.csv')).split('\r\n').length, 121)
    await click('#anchor')
    assert.match(await t('#openReport'), /六种补牌中 6 种牌序可行，6 种/)
    await click('#undo')
    assert.equal(await p.locator('#plan').inputValue(), L.defaults('field').plan)
    await click('#deckBtn')
    await fill('#plan', '日鞠')
    await click('#play')
    await click('#fixOpening')
    assert(await p.locator('#results').isVisible())
    assert.match(await t('#info'), /已按当前出牌/)
    await fill('#plan', '日鞠 日鞠')
    await click('#fixOpening')
    assert.match(await t('#info'), /120 种/)
    await click('#deckBtn')
    await preset('field')
    await tab('teams')
    await click('#squads')
    await click('#squads')
    assert.match(await t('#squadStatus'), /已停止/)
    await click('#squads')
    await p.waitForFunction(
      () => document.getElementById('squadStatus').textContent.includes('已完成六队'),
      null,
      { timeout: 45000 },
    )
    assert.equal(await p.locator('#squadTable tbody tr').count(), 6)
    assert.equal((await grab('#squadCsv', 'six.csv')).split('\r\n').length, 7)
    await snap('six')
    await click('[data-pick="2"]')
    assert.match(await t('#info'), /已采用/)
    await click('#undo')
    assert.equal(await p.locator('#plan').inputValue(), L.defaults('field').plan)
    await click('#restore')
    await preset('note')
    assert.match(await tab('compare'), /手动轴原文/)
    await p.locator('#file').setInputFiles(path.join(folder, 'auto.json'))
    await p.waitForFunction(() => document.querySelector('#plan').value.includes('春风华>真纪'))
    await fill('#keep', 16)
    await sel('#objective', 'steady')
    await search()
    let cfg = JSON.parse(await grab('#save', 'with-prefix.json')).config
    assert.deepEqual(L.parse(cfg).slice(0, 16), L.parse(L.defaults('auto')).slice(0, 16))
    await preset('field')
    await fill('#plan', '')
    await sel('#objective', 'time')
    await search()
    assert((await p.locator('#plan').inputValue()).includes('未花'))
    await click('#restore')
    await click('#auto')
    await click('#auto')
    assert.match(await t('#info'), /已取消/)
    await click('#deckBtn')
    for (let [front, special] of Object.values(L.patterns)) {
      await sel('[data-slot="0"]', front)
      await sel('[data-slot="4"]', special)
      assert((await t('#crew')).includes(front))
      assert((await t('#crew')).includes(special))
      assert(await p.locator('#results').isVisible())
    }
    await preset('field')
    await sel('[data-ix="0"]', 3)
    assert.equal(await p.locator('[data-ix="2"]').inputValue(), '1')
    await click('#restore')
    await fill('#plan', '未花 忧 真纪 日鞠 茜 亚子')
    await fill('#loopCount', 6)
    await click('#loopBtn')
    assert.match(await t('#info'), /已追加/)
    await click('#undo')
    await fill('#plan', '（未花 忧 真纪 日鞠 茜 亚子）×3')
    await click('#play')
    await tab('routine')
    assert.equal(await p.locator('#routine > .scroll tbody tr').count(), 18)
    await fill('#plan', '日鞠')
    await click('#play')
    assert.match(await t('#info'), /不在手中/)
    await click('#restore')
    await click('#cfgBtn')
    await sel('#vversion', 'new')
    await click('#play')
    assert.match(await t('#caption'), /7,700,000/)
    await preset('city')
    await sel('#vphaseMode', 'estimated')
    assert(await p.locator('#vp2Wait').isVisible())
    assert(!(await p.locator('#vmove').isVisible()))
    await click('#play')
    assert.match(await t('#explain'), /按血线估算/)
    assert.match(await t('#explain'), /P2 76.00/)
    await search()
    assert.match(await t('#info'), /套转场时段/)
    await sel('#vphaseMode', 'fixed')
    await fill('#vmove', 'P2:10-30,P3:15-39')
    await click('#play')
    assert.match(await t('#info'), /不能重叠/)
    await click('#restore')
    await fill('#vtime', 22)
    await click('#play')
    assert.match(await t('#info'), /超时/)
    await click('#restore')
    await p.locator('#file').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"format":"binah-lab-4","config":{"id":"oops"}}'),
    })
    await p.waitForFunction(() => document.querySelector('#info').textContent.includes('导入失败'))
    await click('#restore')
    await click('#cfgBtn')
    await click('#deckBtn')
    await preset('jp')
    await tab('compare')
    await click('#byHand')
    await click('#findWindow')
    for (let width of [320, 375, 600, 768, 1200]) {
      await p.setViewportSize({ width, height: 850 })
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const size = await p.evaluate(() => [
        document.documentElement.scrollWidth,
        document.getElementById('plot').clientWidth,
        document.getElementById('chart').getAttribute('viewBox'),
      ])
      console.log('width', width, size)
      assert(size[0] <= width)
      if (width === 375) await snap('phone', true)
    }
    // Check the packaged plans through the actual file input. Re-exporting
    // each one catches stale form controls as well as incorrect playback.
    const sampleDir = path.join(__dirname, 'results')
    let sampleCount = 0
    if (fs.existsSync(sampleDir)) {
      await p.setViewportSize({ width: 1280, height: 900 })
      await tab('parts')
      const walk = (dir) =>
        fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
          const f = path.join(dir, entry.name)
          if (entry.isDirectory()) return walk(f)
          return entry.name.endsWith('.json') &&
            !['summary.json', 'audit.json', 'normal-fit.json'].includes(entry.name)
            ? [f]
            : []
        })
      for (let file of walk(sampleDir)) {
        const plan = JSON.parse(fs.readFileSync(file, 'utf8'))
        const result = L.compile(plan.config)
        await p.locator('#file').setInputFiles(file)
        await p.waitForFunction(() => document.getElementById('file').files.length === 0)
        assert(!/导入失败/.test(await t('#info')), file)
        assert.equal(await p.locator('#plan').inputValue(), plan.config.plan, file)
        assert(
          (await t('#stats')).includes(result.kill === null ? '未击杀' : (result.kill / 30).toFixed(2)),
          file,
        )
        // Validate the command line replay independently. Throttle the bulk
        // round trip so one page does not fire a burst of concurrent downloads.
        const trial = JSON.parse(
          execFileSync(process.execPath, [path.join(__dirname, 'cli.cjs'), file, 'replay'], {
            encoding: 'utf-8',
          }),
        )
        assert.equal(trial.damage, result.damage, file)
        assert.equal(trial.expectedKillSeconds, result.kill === null ? null : result.kill / 30, file)
        assert.equal(trial.wins, L.trials(plan.config).wins, file)
        assert.equal(trial.actions.length, result.s.casts.length, file)
        if (sampleCount % 6 === 0)
          console.log('import + CLI check', sampleCount + 1, path.relative(sampleDir, file))
        const copy = JSON.parse(await grab('#save', 'sample-' + ++sampleCount + '.json'))
        assert.deepEqual(copy, plan, file)
      }
      console.log('sample round trips', sampleCount)
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
    console.log(JSON.stringify({ pages, downloads, networkRequests: requests.length, errors: errors.length }))
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
