'use strict'
// Offline integration test of every video tab, scenario, undo and CSV.
const { chromium } = require('playwright-core')
const fs = require('node:fs'),
  path = require('node:path'),
  A = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const V = require('./variants'),
  M = require('./microscope'),
  L = require('./model'),
  extra=require('./holdout.json'), R = structuredClone(require('./records.json')),
  O = {...require('./observations.json'),...extra.observations}
for(const [key, value] of Object.entries(extra.records)){
 if(Array.isArray(value))R[key].push(...value)
 else Object.assign(R[key],value)
}
const file = path.resolve(process.argv[2] || 'BinahLab09.html'),
  out = path.resolve(process.argv[3] || 'ui-review')
fs.mkdirSync(out, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
  })
  const errors = [],
    remote = []
  try {
    const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1320, height: 950 } })
    p.on('pageerror', (e) => {
      console.error(e.message)
      errors.push(e.message)
    })
    await p.route(/^https?:/, (route) => {
      remote.push(route.request().url())
      return route.abort()
    })
    const get = (s) => p.locator(s),
      click = async (s) => {
        await get(s).click({ timeout: 4000 })
        A.deepEqual(errors, [])
      },
      text = (s) => get(s).innerText()
    const sub = (id) => click('.scopeHead [data-sub="' + id + '"]'),
      pick = (id) => click('[data-p="' + id + '"]')
    const save = async (f) => get('.study').screenshot({ path: path.join(out, f + '.png') })
    let n = 0,
      dl = 0,
      loaded = 0
    const clean = async (label = '') => {
      const out = await text('#scope')
      A(!/undefined|NaN|Infinity|\[object Object\]/.test(out), label + out.slice(-230))
      A(!(await get('#info.error').count()), label + (await text('#info')))
      A(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + ' viewport')
      A.deepEqual(errors, [])
      n++
    }
    async function download(selector, name, lines) {
      const d = p.waitForEvent('download', { timeout: 6000 })
      await click(selector)
      const target = path.join(out, name + '.csv')
      await (await d).saveAs(target)
      const rows = fs.readFileSync(target, 'utf8').trim().split(/\r?\n/)
      A.equal(rows.length, lines + 1, name)
      dl++
    }
    await p.goto(pathToFileURL(file).href)
    await get('#scopeBody').waitFor({ timeout: 6000 })
    for (let id in O) {
      await pick(id)
      await click('[data-page="scope"]')
      let clips = R.bursts.filter((x) => x.run === id)
      if (clips.length) {
        await sub('hits')
        for (let clip of clips) {
          await click('[data-round="' + clip.serial + '"]')
          await clean(id + ' #' + clip.serial)
          A.equal(await get('.bars9 .one9').count(), 11)
          if (clip.serial === 2 && id === 'field') await save('field-old')
        }
        await download('#csvShots', id + '-hits', clips.length * 11)
        await sub('swap')
        A.equal(await get('.axis9').count(), R.swaps[id].length)
        await clean(id + ' swap')
        await download('#swapsCsv', id + '-trace', R.traces[id].length)
        if (id === 'field' || id === 'yumi') await save(id + '-swap')
      }
      for (let screen of ['panels', 'late', ...(R.extra[id] ? ['extra'] : []), 'tests']) {
        await sub(screen)
        await clean(id + ' ' + screen)
        if (screen === 'extra' && id === 'hestia') await save('marks')
        if (screen==='late' && clips.length) {
          A.equal(await get('#scopeBody .diff9').count(),clips.length*3+1)
          if(id==='field'){
            await save('late')
            A.match(await text('#ceiling9'),/45,478/)
            A.match(await text('#ceiling9'),/1,026,057/)
            await download('#ledgerCsv','ledger',10)
          }
          if(id==='yeming'){
            A.match(await text('#scopeBody'),/1,129,769/)
            A.match(await text('#scopeBody'),/45,648/)
            await get('#scopeBody .scroll').filter({has:get('.diff9')}).screenshot({path:path.join(out,'ledger.png')})
          }
        }
      }
      const menu = V.scenarios(L, id)
      for (let i = 0; i < menu.length; i++) {
        const { c, name } = menu[i],
          b = L.compile(c)
        await click('#scope [data-scenario="' + i + '"]')
        await clean(name)
        A.equal(await get('#plan').inputValue(), c.plan)
        A(
          (await text('#stats')).includes((b.kill / 30).toFixed(2)),
          id + ' ' + name + ' ' + (await text('#stats')),
        )
        loaded++
      }
      await click('#undo')
      if (clips.length) {
        await pick(id)
        await sub('swap')
        const load = '#scope button.soft[data-scenario]'
        if (await get(load).count()) {
          await click(load)
          A.equal(
            await get('#scope .early9').count(),
            M.castReview(L, L.compile(menu.find((x) => x.recommended).c), R.swaps[id]).filter((x) => x.early)
              .length,
          )
        }
        await sub('hits')
        if (id === 'field') {
          await click('[data-round="2"]')
          await save('field-new')
        }
        await sub('late')
        await clean(id + ' changed')
      }
      console.log('ok', id)
    }
    await pick('field')
    await sub('holdout')
    await clean('第七局复核')
    A.match(await text('#scopeBody'),/32 \/ 33/)
    A.match(await text('#yPreview'),/270,526/)
    A.match(await text('#yPreview'),/27 \/ 27/)
    A.match(await text('#yPreview'),/第 1 发第 11 段时间窗外/)
    await save('holdout')
    await download('#extra7Csv','holdout-fees',18)
    await get('#yFirst').selectOption('878')
    A.match(await text('#yPreview'),/57,525/)
    await get('#yThird').selectOption('1903')
    await get('#yAkane').selectOption('1729')
    await get('#yGear').selectOption('8')
    A.match(await text('#yPreview'),/26 \/ 27/)
    await click('#yReset')
    await get('#yTail').selectOption('125')
    A.match(await text('#yPreview'),/33 \/ 33/)
    await click('#yLoad')
    await clean('加载第七局 125 刻')
    A.equal(await get('[data-p="yeming"].active').count(),1)
    A.match(await text('#scopeBody'),/1,061,313/)
    await click('#undo')
    A.equal(await get('#plan').inputValue(),L.defaults('field').plan)
    await sub('holdout')
    await click('[data-case="yeming"][data-seq="2"][data-target="hits"]')
    A.match(await text('#scopeBody'),/1,025,661/)
    await click('#explainHit9 summary')
    A.match(await text('#explainHit9'),/162,865/)
    A.match(await text('#explainHit9'),/99.39/)
    await get('#explainHit9').screenshot({path:path.join(out,'hitgap.png')})
    await sub('swap')
    A.equal(await get('.axis9.early9').count(),2)
    await pick('field')
    await sub('late')
    await click('#factors9 summary')
    A.match(await text('#factorResult9'), /413,396/)
    await click('#factorTags9 label:has-text("补牌等待")')
    A.match(await text('#factorResult9'), /85.833/)
    await click('#review9')
    A.match(await text('#factorResult9'), /242,528/)
    await get('#factors9').screenshot({ path: path.join(out, 'factors.png') })
    await get('#target9').selectOption('1')
    await click('#review9')
    A.match(await text('#factorResult9'), /107,914/)
    await click('#load9')
    await clean('载入试专三 T877')
    A.match(await text('#stats'), /76.93/)
    await click('#undo')
    await clean('撤回试专三 T877')
    A.equal(await get('#plan').inputValue(), L.defaults('field').plan)
    await sub('overview')
    await clean('六局汇总')
    A.equal(await get('.heat9').count(), 209)
    A.equal(await get('.fragile9').count(), 11)
    A.equal(await get('.off9').count(), 3)
    A.equal(await get('.unknown9').count(), 27)
    A.equal(await get('.stable9').count(), 168)
    A.match(await text('#scopeBody'), /469 \/ 469/)
    await save('summary')
    await download('#allCSV', 'all', 209)
    await click('[data-case="otogi"][data-seq="2"][data-target="hits"]')
    await clean('跳入恋结第二发')
    A.match(await text('#scopeBody'), /26,646/)
    A.match(await text('#scopeBody'), /时点敏感/)
    await sub('late')
    await clean('代入核算')
    A.match(await text('#scopeBody'), /253,447/)
    A.match(await text('#scopeBody'), /48,400/)
    await save('substitution')
    await click('#undo')
    A.equal(await get('#plan').inputValue(), L.defaults('field').plan)
    await sub('extra')
    await click('#scope [data-scenario]')
    await clean('普通技能与逐枪普攻')
    A.match(await text('#scopeBody'), /14,700/)
    A.match(await text('#scopeBody'), /4,212/)
    A.equal(await get('#scopeBody tr.hit').count(), R.extra.field.length)
    await save('ordinary')
    await pick('otogi')
    await sub('extra')
    await click('#scope [data-scenario]')
    await clean('恋结普攻异例')
    A.match(await text('#scopeBody'), /26,725/)
    A.equal(await get('#scopeBody tr.hit').count(), 18)
    A.equal(await get('#scopeBody tbody tr').count(), 23)
    await save('otogi-normal')
    await pick('field')
    await click('[data-page="mc"]')
    A.match(await text('#mc'), /尾击没收掉/)
    A.match(await text('#mc'), /补刀中位/)
    A.doesNotMatch(await text('#mc'), /NaN|undefined|Infinity/)
    await get('#mc').screenshot({ path: path.join(out, 'cleanup.png') })
    await pick('note')
    await click('[data-page="scope"]')
    A.match(await text('#scope'), /文字轴/)
    for (const width of [320, 375, 650, 900, 1200]) {
      await p.setViewportSize({ width, height: 870 })
      await pick('hestia')
      await pick('city')
      await sub('late')
      await click('#factors9 summary')
      await click('#review9')
      A.match(await text('#factorResult9'), /52,143/)
      await clean('width' + width + '·factor')
      await pick('hestia')
      for (let t of ['hits', 'swap', 'extra', 'late', 'tests', 'panels', 'overview', 'holdout']) {
        await sub(t)
        await clean('width' + width + '·' + t)
        if(width===375&&t==='holdout')await save('holdout-mobile')
        if (width === 375 && t === 'hits') await save('mobile')
      }
    }
    A.deepEqual(errors, [])
    A.deepEqual(remote, [])
    console.log(JSON.stringify({ views: n, loaded, csv: dl, errors, remote }))
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
