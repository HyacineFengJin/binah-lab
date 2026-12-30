'use strict'
// Diagnostic ceiling, intentionally granting every subsequent shot its supremum.
// Independent of the observed pre-HP and of any randomness in the prefix.
const A = require('node:assert/strict')
const { rows, setup, csv } = require('./selection.cjs')
const summary = [],
  byTime = [],
  proof = []
const lastTrue = (f, H) => {
  let lo = 0,
    hi = H + 1
  A(f(lo))
  while (hi > lo + 1) {
    const mid = Math.floor((lo + hi) / 2)
    if (f(mid)) lo = mid
    else hi = mid
  }
  A(f(lo))
  if (lo < H) A(!f(lo + 1))
  return lo
}
const make = (e, H, pad) => {
  A(e.pc > 0 && e.cm >= 1 && e.hit > 0 && e.low >= 0 && e.low <= 1)
  let z = 0
  for (let i = 0; i < e.segments; i++) {
    z += (e.scale / e.segments) * e.cm
    if (e.bonus) z += e.bonus * e.cm
  }
  const base = z * e.base
  const scaled = e.kind === 'mika'
  A(!scaled || base / H < 0.5)
  // 1e-7 avoids counting a floating-point near-integer as one less.
  const allowance = pad * e.segments * (e.bonus ? 2 : 1)
  const raw = (hp) => Math.floor(base * (scaled ? 1 + hp / H : 1) + 1e-7) + allowance
  const left = (hp) => Math.max(0, hp - raw(hp))
  return { e, raw, left, base, allowance }
}
const bound = (S, time, pad = 0, write = false) => {
  const { events, j, H, label, raw, u, h0 } = S
  const list = events
    .slice(j)
    .filter((e) => e.t <= time)
    .map((e) => make(e, H, pad))
  const z = list[0]
  A.equal(z.e, S.x)
  const need = lastTrue((x) => z.raw(x) < raw, H) + 1
  const left = (hp) => list.reduce((h, c) => c.left(h), hp)
  const max = lastTrue((x) => left(x) === 0, H)
  A(z.raw(need) >= raw && z.raw(need - 1) < raw)
  // Reverse solution: largest possible integer HP entering each event
  // when the subsequent attacks have a finite maximum manageable HP.
  let rev = 0
  const local = []
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i],
      after = rev
    rev = lastTrue((h) => c.left(h) <= after, H)
    A(c.left(rev) <= after)
    if (rev < H) A(c.left(rev + 1) > after)
    local.push([
      label,
      i + 1,
      c.e.t,
      (c.e.t / 30).toFixed(3),
      c.e.name,
      c.e.kind,
      c.e.segments,
      c.base,
      c.e.kind === 'mika' ? 1 : 0,
      rev,
      c.raw(rev),
      c.left(rev),
      after,
      c.left(rev + 1),
    ])
  }
  A.equal(max, rev)
  if (write) proof.push(...local.reverse())
  const joint = z.raw(max)
  A.equal(joint >= raw, left(need) === 0)
  if (max < H) A(left(max + 1) > 0)
  A.equal(z.raw(h0), Math.floor(u * (1 + h0 / H) + 1e-7) + pad)
  return {
    n: list.length,
    total: list.reduce((v, c) => v + c.allowance, 0),
    need,
    short: left(need),
    max,
    joint,
    slack: joint - raw,
    window: z.raw(h0),
    next: left(max + 1),
  }
}
for (const row of rows) {
  const S = setup(row)
  const { T, x, events, H, label, id, raw, h0, video } = S
  const nominal = bound(S, T, 0, true),
    loose = bound(S, T, 1)
  const ts = [...new Set(events.filter((e) => e.t >= x.t).map((e) => e.t))]
  const first = ts.find((t) => bound(S, t).joint >= raw)
  const firstLate = Math.max(first - T, 0)
  A(first != null)
  if (first > x.t) A(bound(S, first - 1).joint < raw)
  for (const dt of [...new Set([-2, -1, 0, 1, 2, 30, 150, 300, 600, first - T])].sort((a, b) => a - b)) {
    const w = bound(S, T + dt)
    byTime.push([label, dt, T + dt, ((T + dt) / 30).toFixed(3), w.n, w.max, w.joint, raw, w.slack, w.short])
  }
  summary.push([
    label,
    id,
    T,
    x.t,
    nominal.n,
    h0,
    nominal.window,
    raw,
    nominal.need,
    nominal.max,
    nominal.joint,
    nominal.slack,
    nominal.short,
    nominal.next,
    first,
    (first / 30).toFixed(3),
    firstLate,
    (firstLate / 30).toFixed(3),
    loose.total,
    loose.joint,
    loose.slack,
    video,
  ])
  console.log(
    label,
    nominal.window,
    nominal.need,
    nominal.max,
    nominal.joint,
    nominal.slack,
    nominal.short,
    first,
    (first / 30).toFixed(3),
    loose.joint,
  )
  if (label === 'S39 原参数')
    A.deepEqual([nominal.max, nominal.joint, nominal.slack], [3438147, 1026057, -6070])
}
csv(
  'ceiling',
  [
    '分组',
    '样例',
    '录像结算刻',
    '第二尾刻',
    '含第二尾的事件数',
    '实读窗前HP',
    '固定窗前HP上限',
    '实读尾击',
    '达到实读所需最低前血',
    '允许按时击杀的最高前血',
    '按时击杀下尾击上限',
    '联合上限减实读',
    '满足实读后最低余血',
    '最高前血再加1后余血',
    '上限首次容纳实读的截止刻',
    '该刻秒数',
    '至少需放宽刻',
    '至少需放宽秒',
    '补偿取整加成总额',
    '补偿后联合上限',
    '补偿后减实读',
    '原片',
  ],
  summary,
)
csv(
  'deadline',
  [
    '分组',
    '放宽刻',
    '截止刻',
    '截止秒',
    '事件数',
    '第二尾前HP上限',
    '第二尾上限',
    '实读',
    '上限减实读',
    '满足实读后最低余血',
  ],
  byTime,
)
csv(
  'reverse',
  [
    '分组',
    '事件序',
    '刻',
    '秒',
    '事件',
    '类型',
    '段数',
    '最高基础伤害',
    '按血量加成',
    '容许的最高前血',
    '此时上限原伤',
    '此时扣后HP',
    '容许的最高后血',
    '前血再加1的扣后HP',
  ],
  proof,
)

// A common HP axis for the three S39 inputs and the independently checked video.
function drawBounds() {
  const fs = require('node:fs'),
    path = require('node:path')
  const xs = [summary[0], summary[1], summary[2], summary[8]]
  const left = 171,
    right = 1088,
    x = (h) => left + ((h - 2800000) / 1100000) * (right - left)
  const n = (h) => h.toLocaleString('en-US')
  const dark = '#17324c',
    gray = '#536e84',
    teal = '#007a73',
    orange = '#a54417',
    blue = '#165fbd'
  const text = (x, y, v, size = 17, color = dark, align = 'start', weight = '400') =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="' +
    color +
    '" text-anchor="' +
    align +
    '" font-size="' +
    size +
    '" font-weight="' +
    weight +
    '">' +
    v +
    '</text>'
  const line = (x, y, w, z, color, width = 1, add = '') =>
    '<line x1="' +
    x +
    '" y1="' +
    y +
    '" x2="' +
    w +
    '" y2="' +
    z +
    '" stroke="' +
    color +
    '" stroke-width="' +
    width +
    '" ' +
    add +
    '/>'
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1130" height="567" viewBox="0 0 1130 567" role="img" aria-labelledby="title desc"><title id="title">第二发尾击前允许的 HP 区间</title><desc id="desc">S39 旧参数下，达到实读尾击需至少 349 万 9889 点，按时击杀最多允许 343 万 8147 点，两个条件无交集。其余三组不能由这个检验排除。</desc><rect width="1130" height="567" rx="12" fill="#f7fafc"/><g font-family="Noto Sans CJK SC, Microsoft YaHei, sans-serif">',
    text(32, 42, '第二发尾击既要够高，又要赶上录像时限', 26, dark, 'start', 700),
    text(32, 75, '横轴为尾击前的 HP。血量越高，未花能打出的上限越高，但留给后续攻击的负担也越重。', 17, gray),
    line(36, 109, 69, 109, teal, 9),
    text(82, 115, '两项条件可能同时满足', 16, gray),
    line(360, 109, 393, 109, orange, 9),
    text(406, 115, '最低要求超过可收尾上限', 16, gray),
    line(702, 97, 702, 121, blue, 3),
    text(718, 115, '录像窗前 HP', 16, gray),
  ]
  for (let h = 2800000; h <= 3900000; h += 100000) {
    svg.push(line(x(h), 155, x(h), 490, '#dfe8ef'), text(x(h), 148, h / 10000 + '万', 14, gray, 'middle'))
  }
  for (const [i, t] of xs.entries()) {
    const cy = 201 + i * 82,
      lo = x(t[8]),
      hi = x(t[9]),
      obs = x(t[5]),
      bad = lo > hi,
      col = bad ? orange : teal
    A(Math.min(lo, hi, obs) >= left && Math.max(lo, hi, obs) <= right)
    svg.push(
      text(32, cy + 6, t[0], 18, dark, 'start', 700),
      line(left, cy, right, cy, '#c8d6e3', 3),
      line(lo, cy, hi, cy, col, 11),
      line(lo, cy - 8, lo, cy + 8, col, 2),
      line(hi, cy - 8, hi, cy + 8, col, 2),
      line(obs, cy - 11, obs, cy + 13, blue, 3),
      text(lo, cy - 14, '至少 ' + n(t[8]), 15, col, lo - left < 60 ? 'start' : 'middle', '600'),
      text(hi, cy + 27, '至多 ' + n(t[9]), 15, col, right - hi < 85 ? 'end' : 'middle', '600'),
    )
    if (i === 0) svg.push(text(hi - 49, cy - 13, '相差 ' + n(t[8] - t[9]), 15, col, 'end', '600'))
  }
  svg.push(
    line(32, 501, 1098, 501, '#d0dce7'),
    text(32, 530, '从第二发尾击开始，每一击都按命中、暴击和浮动上限计算。区间仅表示必要条件。', 16, gray),
    text(
      32,
      553,
      'S39 比较相同手动录像的三套输入。夜明绘师用另一个实战样本，未花的专武与装备均是假设。',
      16,
      gray,
    ),
    '</g></svg>',
  )
  fs.writeFileSync(path.join(__dirname, 'thresholds.svg'), svg.join('\n') + '\n')
}
drawBounds()
