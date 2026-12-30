'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')
const api = require('./avatars.js')
const catalog = require('../catalog/catalog.json')
assert.deepEqual(
  api.ids,
  catalog.map((s) => s.id).sort((a, b) => a - b),
)
assert.equal(api.ids.length, 286)
assert.equal(globalThis.BAAvatars, api)
assert(!api.has(0))
assert(!api.has('constructor'))
const seen = new Set()
for (const id of [...api.ids, -1]) {
  const svg = api.svg(id)
  assert.equal(api.has(id), id !== -1)
  assert.equal(svg, api.svg(String(id)))
  assert(!seen.has(svg), 'Duplicate student ' + id)
  seen.add(svg)
  assert(
    !/(?:script|foreignObject|href=|id=|style=|data:|url\(|<text|<image|<use|<animate|<filter|undefined|NaN|Infinity|\bon\w+=)/i.test(
      svg,
    ),
    id,
  )
  assert(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"'), id)
}
assert.equal(api.svg('<script>'), api.svg(-1))
const file = path.join(__dirname, 'avatars.js')
async function test() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
  })
  const page = await browser.newPage()
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (entry) => {
    if (entry.type() === 'error') problems.push(entry.text())
  })
  await page.route(/^https?:/, (r) => {
    problems.push(r.request().url())
    r.abort()
  })
  try {
    await page.setContent('<!doctype html><html lang="zh-CN"><title>头像验证</title><main></main></html>')
    await page.addScriptTag({ path: file })
    const result = await page.evaluate(async () => {
      const records = []
      const borders = []
      const api = window.BAAvatars
      const portraits = await api.portraits([{ id: 10035 }, 10059, 10059, null, { id: -3 }])
      if (
        portraits.size !== 2 ||
        portraits.get(10035)?.naturalWidth !== 240 ||
        portraits.get(10059)?.naturalHeight !== 240
      )
        throw Error('Invalid export portraits')
      const mount = document.querySelector('main')
      const parser = new DOMParser()
      const cvs = document.createElement('canvas')
      cvs.width = cvs.height = 120
      const c = cvs.getContext('2d', { willReadFrequently: true })
      const duplicates = []
      const signatures = new Map()
      const mini = document.createElement('canvas')
      mini.width = mini.height = 32
      const small = mini.getContext('2d', { willReadFrequently: true })
      const samples = []
      let sizes = []
      for (const id of api.ids) {
        const svg = api.svg(id)
        if (parser.parseFromString(svg, 'image/svg+xml').querySelector('parsererror'))
          throw Error('Invalid SVG ' + id)
        mount.innerHTML = [32, 48, 96]
          .map((sz) => '<div style="width:' + sz + 'px;height:' + sz + 'px">' + svg + '</div>')
          .join('')
        for (const node of mount.querySelectorAll('svg')) {
          const r = node.getBoundingClientRect()
          if (r.width !== r.height || r.width !== node.parentElement.clientWidth)
            throw Error('Bad layout ' + id)
        }
        const img = new Image()
        const source = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
        try {
          img.src = source
          await img.decode()
          if (!sizes.length) sizes = [img.naturalWidth, img.naturalHeight]
          c.clearRect(0, 0, 120, 120)
          c.drawImage(img, 0, 0, 120, 120)
          small.fillStyle = '#fafcff'
          small.fillRect(0, 0, 32, 32)
          small.drawImage(img, 0, 0, 32, 32)
          samples.push({ id, rgba: small.getImageData(0, 0, 32, 32).data })
        } finally {
          URL.revokeObjectURL(source)
        }
        const rgba = c.getImageData(0, 0, 120, 120).data
        let xmin = 120,
          xmax = 0,
          ymin = 120,
          ymax = 0,
          pixels = 0,
          hash = 23
        for (let i = 0; i < rgba.length; i++) {
          hash = Math.imul(hash ^ rgba[i], 16777619)
          if (i % 4 !== 3 || rgba[i] < 10) continue
          pixels++
          const x = (i >> 2) % 120,
            y = Math.floor(i / 480)
          xmin = Math.min(xmin, x)
          xmax = Math.max(xmax, x)
          ymin = Math.min(ymin, y)
          ymax = Math.max(ymax, y)
        }
        if (signatures.has(hash)) duplicates.push([id, signatures.get(hash)])
        signatures.set(hash, id)
        const gap = Math.min(xmin, ymin, 119 - xmax, 119 - ymax)
        if (gap < 2 || pixels < 5000) borders.push({ id, xmin, xmax, ymin, ymax, pixels })
        records.push({ id, pixels, gap })
      }
      // Track near matches at list size. A total byte difference alone misses
      // two faces that look the same when reduced to a tiny row thumbnail.
      const nearest = []
      for (let i = 0; i < samples.length; i++) {
        for (let j = 0; j < i; j++) {
          let diff = 0
          const a = samples[i].rgba,
            b = samples[j].rgba
          for (let n = 0; n < a.length; n += 4) {
            if (Math.abs(a[n] - b[n]) + Math.abs(a[n + 1] - b[n + 1]) + Math.abs(a[n + 2] - b[n + 2]) > 80)
              diff++
          }
          if (diff < 75) nearest.push([samples[i].id, samples[j].id, diff])
        }
      }
      nearest.sort((a, b) => a[2] - b[2])
      return {
        nearest: nearest.slice(0, 16),
        errors: borders,
        duplicates,
        sizes,
        count: records.length,
        minGap: Math.min(...records.map((x) => x.gap)),
        range: [Math.min(...records.map((x) => x.pixels)), Math.max(...records.map((x) => x.pixels))],
      }
    })
    console.log(JSON.stringify(result))
    console.log(
      'File',
      fs.statSync(file).size,
      'bytes. Rendered SVG strings, average',
      Math.round([...seen].reduce((n, s) => n + s.length, 0) / seen.size),
      'bytes.',
    )
    assert.equal(result.count, 286)
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.duplicates, [])
    assert(result.nearest.every(([, , changed]) => changed > 32))
    assert.deepEqual(problems, [])
    console.log('通过。全部学生 XML、透明边距、图像解码、像素唯一、32/48/96px 重复内联，无网络请求。')
  } finally {
    await browser.close()
  }
}
test().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
