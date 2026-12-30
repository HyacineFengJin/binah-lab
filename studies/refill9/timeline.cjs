// A data chart, exported as a self-contained SVG for the short report.
'use strict'
const fs = require('node:fs'),
  path = require('node:path')
module.exports = function draw({ orders, bounds, pairs, tick, sec, link, nearby }) {
  const a = []
  const colors = {
    ink: '#142B45',
    muted: '#52677D',
    line: '#D3DFEB',
    blue: '#2760CA',
    gray: '#647487',
    gold: '#B45104',
    green: '#087760',
    paper: '#FFFFFF',
  }
  const { ink, muted, line, blue, gray, gold, green, paper } = colors
  const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  const tag = (t, d) => a.push('<' + t + ' ' + d + '/>')
  const rect = (x, y, w, h, color, r = 0) =>
    tag(
      'rect',
      'x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + color + '" rx="' + r + '"',
    )
  const text = (x, y, s, size = 16, col = ink, bold = 400, anchor = 'start') =>
    a.push(
      '<text x="' +
        x +
        '" y="' +
        y +
        '" font-size="' +
        size +
        '" fill="' +
        col +
        '" font-weight="' +
        bold +
        '" text-anchor="' +
        anchor +
        '">' +
        esc(s) +
        '</text>',
    )
  const dot = (x, y, r, color, stroke = color) =>
    tag(
      'circle',
      'cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        r +
        '" fill="' +
        color +
        '" stroke="' +
        stroke +
        '" stroke-width="2"',
    )
  const join = (x1, y1, x2, y2, c, w = 1, extra = '') =>
    tag(
      'line',
      'x1="' +
        x1 +
        '" y1="' +
        y1 +
        '" x2="' +
        x2 +
        '" y2="' +
        y2 +
        '" stroke="' +
        c +
        '" stroke-width="' +
        w +
        '" ' +
        extra,
    )
  const band = (x1, x2, y, c) => {
    join(x1, y, x2, y, c, 5)
    dot(x1, y, 4, paper, c)
    dot(x2, y, 4, c)
  }
  const x = (k) => 383 + 14 * k
  const ys = [
    ['field', 3, 'S39 野外首轮'],
    ['snow', 3, '踏雪首轮'],
    ['snow', 7, '踏雪第二轮'],
    ['hestia', 3, 'Hestia 首轮'],
    ['hestia', 7, 'Hestia 第二轮'],
    ['yumi', 7, '佑米子第二轮'],
    ['city', 7, '市街第一次'],
    ['city', 11, '市街第二次'],
  ]
  const plus = (n) => (n > 0 ? '+' : '') + n.toFixed(1)
  a.push(
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1250" height="942" viewBox="0 0 1250 942" role="img" aria-labelledby="title desc">',
  )
  a.push(
    '<title id="title">支付与补牌画面的先后关系</title><desc id="desc">八组录像对照。前五组按手牌推断，在新卡可辨前已扣同槽下一笔费用。市街左槽两次茜换未花的显示延迟不同。</desc>',
  )
  a.push('<g font-family="Noto Sans CJK SC, PingFang SC, Microsoft YaHei, sans-serif">')
  rect(0, 0, 1250, 942, '#F0F5FA')
  rect(20, 16, 1210, 906, paper, 16)
  text(48, 62, '支付与补牌画面的先后关系', 28, ink, 700)
  text(1202, 59, '以首次确认已扣费的画面为 0 秒', 17, muted, 500, 'end')
  band(54, 104, 100, blue)
  text(120, 106, '首笔扣费范围', 16)
  band(305, 355, 100, gold)
  text(371, 106, '同槽下一笔扣费范围', 16)
  dot(625, 100, 5, gray)
  text(641, 106, '旧牌末见', 16)
  dot(794, 100, 5, paper, gray)
  text(810, 106, '空槽读数', 16)
  dot(971, 100, 5, green)
  text(987, 106, '已可辨出新牌', 16)
  for (let i = 0; i < ys.length; i++) if (i % 2 === 0) rect(36, 163 + i * 82, 1178, 82, '#F6F9FC')
  for (let k = -9; k <= 45; k += 9) {
    join(x(k), 157, x(k), 817, k === 0 ? '#9CAEC2' : line, k === 0 ? 2 : 1)
    text(x(k), 149, k === 0 ? '0 秒' : plus(k / 30), 15, muted, k === 0 ? 700 : 400, 'middle')
  }
  text(49, 149, '录像与换牌', 15, muted, 600)
  text(1106, 149, '费条扣减至可辨', 15, muted, 600, 'middle')
  for (let [i, [id, step, label]] of ys.entries()) {
    const r = orders[id].find((j) => j.step === step),
      p = pairs.find((j) => j.样例 === id && j.原步 === step)
    const v = p && orders[id].find((j) => j.step === p.再用步),
      b = bounds(r),
      y = 163 + i * 82
    const at = (t) => x(tick(t) - tick(r.p1))
    a.push('<a xlink:href="' + link(id, nearby(id, r.p0)) + '">')
    text(50, y + 31, label, 17, ink, 700)
    text(50, y + 58, ['', '左', '中', '右'][r.slot] + '槽   ' + r.old + ' → ' + r.next, 15, muted)
    a.push('</a>')
    band(at(r.p0), at(r.p1), y + 27, blue)
    if (v && at(v.p1) <= x(45)) band(at(v.p0), at(v.p1), y + 27, gold)
    join(at(r.o || r.p1), y + 55, at(r.n || r.z1), y + 55, '#ACBDCC', 1.5, 'stroke-dasharray="4 3"')
    if (r.o) dot(at(r.o), y + 55, 4, gray)
    for (const t of new Set([r.z0, r.z1])) if (t) dot(at(t), y + 55, 5, paper, gray)
    if (r.n) dot(at(r.n), y + 55, 5, green)
    text(
      1106,
      y + 34,
      b.showMax != null ? b.showMin + '–' + b.showMax + ' 刻' : '至少 ' + b.showMin + ' 刻',
      17,
      green,
      700,
      'middle',
    )
    const timing = (n) => (n / 30).toFixed(3)
    text(
      1106,
      y + 58,
      b.showMax != null
        ? timing(b.showMin) + '–' + timing(b.showMax) + ' 秒'
        : '≥ ' + timing(b.showMin) + ' 秒',
      14,
      muted,
      400,
      'middle',
    )
  }
  join(46, 824, 1204, 824, line)
  text(
    51,
    853,
    '每刻约 0.033 战斗秒。蓝橙线左开右闭，右栏为扣费到新牌可辨的可能范围。空槽只画首、末两次读数。',
    15,
    muted,
  )
  text(
    51,
    879,
    '前五行的橙线早于新牌可辨，佑米子这次相反。牌名结合后续手牌推断。Hestia 二轮的后援两笔共享窗口。',
    15,
    muted,
  )
  text(
    51,
    905,
    '市街两次后续同槽扣费都晚于图示范围。点击左侧片名可前往录像，完整时刻见 windows.csv。',
    15,
    muted,
  )
  a.push('</g></svg>')
  fs.writeFileSync(path.join(__dirname, 'timing.svg'), a.join('\n') + '\n')
}
