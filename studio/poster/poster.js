// Local-only export for BA timeline plans. No URL lookups, DOM mounting or file writes.
;(function (root) {
  'use strict'

  const W = 1200
  const PAGE = 3880
  const palette = ['#3979dd', '#db658f', '#139484', '#bd8330', '#7767cf', '#318eaf']
  const ink = '#102e4b',
    muted = '#516d88',
    blue = '#1769d8',
    line = '#dbe7f2'
  const warning = '#9d4422',
    warnFill = '#fff4e8'
  const heights = { bar: 88, header: 65, footer: 91 }
  const family = 'Inter, "Segoe UI", Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
  const number = (v) => typeof v === 'number' && Number.isFinite(v)
  const index = (v) => Number.isInteger(v) && v >= 0
  const round = (v, d = 2) => (number(v) ? Number(v.toFixed(d)) : '')
  const fixed = (v, d = 2) => (number(v) ? v.toFixed(d) : '—')
  const pad = (v, n = 2) => String(v).padStart(n, '0')
  const nameOf = (team, i, missing = '—') => (index(i) && team[i]?.present ? team[i].name : missing)
  const normal = (s) =>
    String(s ?? '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
  const words = (s) => normal(s).replace(/\s+/g, ' ').trim()
  const note = (s) =>
    normal(s)
      .replace(/[^\S\n]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .trim()
  const unique = (values) => Array.from(new Set(values.filter(Boolean)))
  const colorOf = (i) => (index(i) ? palette[i % palette.length] : muted)
  const clock = (s, d = 2) => {
    if (!number(s)) return '—'
    const unit = 10 ** d,
      ticks = Math.round(Math.abs(s) * unit)
    return (
      (s < 0 && ticks ? '−' : '') +
      Math.floor(ticks / (60 * unit)) +
      ':' +
      pad(Math.floor(ticks / unit) % 60) +
      (d ? '.' + pad(ticks % unit, d) : '')
    )
  }
  const defaultTarget = {
    enemy: '敌方',
    self: '自身',
    team: '全队',
    area: '范围',
    ally: '友方',
    other: '其他队员',
  }
  const terrain = { outdoor: '野外', indoor: '室内', urban: '市街' }
  // An older plan may contain only EX levels. Never imply that the rest is maxed.
  function profile(m, ex) {
    const fields = [m.level, m.stars, m.weapon, m.bond, m.ns, m.ps, m.ss, m.item]
    if (!fields.some(number) && !Array.isArray(m.gear)) return []
    const group = (...parts) => parts.filter(Boolean).join('  ') || '—'
    const skills = [ex, m.ns, m.ps, m.ss].map((v) => (v === 10 ? 'M' : number(v) ? v : '–')).join('')
    const gear = Array.isArray(m.gear) ? 'T' + m.gear.slice(0, 3).join('/') : ''
    return [
      group(m.level ? 'Lv.' + m.level : '', m.stars ? '★' + m.stars : ''),
      group(m.weapon ? '专' + m.weapon : '', number(m.bond) ? '羁' + m.bond : ''),
      '技能 ' + skills,
      group(gear, m.item ? '爱' + m.item : ''),
    ]
  }
  function compactName(name) {
    return name.replace(/[（(]([^（）()]+)[）)]$/, '·$1')
  }
  // Keep the distinguishing tail of variant names visible even in the narrow deck.
  function deckName(c, m) {
    const name = compactName(m.name)
    font(c, 20, 650)
    if (c.measureText(name).width <= 115) return name
    const plain = name.replace(/·/g, '')
    if (c.measureText(plain).width <= 115) return plain
    return pad(m.i + 1) + ' ' + Array.from(plain).slice(0, 3).join('')
  }
  function effectText(list) {
    const groups = new Map()
    for (const e of list) {
      const label = words(e.label || e.kind)
      if (!label) continue
      const duration = number(e.end) && number(e.start) ? e.end - e.start : null
      const suffix = number(duration) && duration > 0 ? round(duration, 2) + ' 秒' : ''
      if (!groups.has(suffix)) groups.set(suffix, [])
      groups.get(suffix).push(label)
    }
    return [...groups]
      .map(([suffix, labels]) => [unique(labels).join('、'), suffix].filter(Boolean).join(' '))
      .join('  ·  ')
  }
  function read(plan, replay, data) {
    const students = new Map((data?.students || []).map((s) => [s.id, s]))
    const team = (plan.team || []).map((m, i) => {
      if (!m) return { i, present: false, name: '空位', color: muted }
      const s = students.get(m.id)
      const ex = Number.isInteger(m.ex) ? m.ex : 5
      return {
        i,
        present: true,
        id: m.id,
        ex,
        name: words(m.name || s?.cn || s?.en || '学生 ' + (i + 1)),
        slot: m.slot || s?.slot || (i < 4 ? 'striker' : 'special'),
        cost: m.cost ?? s?.cost?.[ex - 1],
        color: colorOf(i),
        profile: profile(m, ex),
      }
    })
    const deck = (plan.deck || []).filter((i) => team[i]?.present)
    const duration = number(plan.duration) ? plan.duration : 180
    const stageDef = data?.raids?.find?.((r) => r.id != null && String(r.id) === String(plan.stage))
    const stage = words(
      stageDef?.stage ||
        stageDef?.cn ||
        stageDef?.name ||
        stageDef?.title ||
        plan.stage ||
        plan.boss?.name ||
        '自定关卡',
    )
    const rmap = new Map((replay?.rows || []).map((r, j) => [r.i ?? j, r]))
    const effects = new Map()
    for (const e of replay?.effects || []) {
      if (!effects.has(e.i)) effects.set(e.i, [])
      effects.get(e.i).push(e)
    }
    const rows = (plan.steps || []).map((s, i) => {
      const r = rmap.get(i)
      const actor = s.actor ?? r?.actor,
        m = team[actor]
      const rule = data?.rules?.[m?.id]
      const targetIndex = r?.target ?? s.target
      const target = index(targetIndex)
        ? nameOf(team, targetIndex, '空位')
        : defaultTarget[rule?.target] || '—'
      const t = r?.t,
        left = number(t) ? duration - t : null
      const over = number(left) && left < -1e-6
      const ok = !!(r && r.valid !== false && number(t) && !over && m?.present)
      const reason = !ok
        ? unique([over ? '超出关卡时限' : '', !m?.present ? '出牌位为空' : '', words(r?.reason)]).join(
            ' · ',
          ) || (number(t) ? '请检查本步的出牌条件' : '没有可用的回放时间')
        : ''
      const fx = effects.get(i) || []
      const lines = unique([
        effectText(fx) || (s.duration > 0 ? '效果 ' + round(s.duration) + ' 秒' : ''),
        s.delay > 0 ? '延迟 ' + round(s.delay) + ' 秒' : '',
        s.wait > 0 ? '至少间隔 ' + round(s.wait) + ' 秒' : '',
        s.minCost > 0 ? '攒到 ' + round(s.minCost) + ' 费' : '',
        number(s.cost) ? '手动费用' : '',
        r?.overflow > 0.005 ? '溢出 ' + round(r.overflow) + ' 费' : '',
      ])
      const hint = note(s.note)
      const next = nameOf(team, r?.next, '')
      return {
        i,
        actor,
        who: nameOf(team, actor, '空位'),
        target,
        targetIndex,
        t,
        left,
        ok,
        reason,
        color: m?.color || muted,
        before: r?.before,
        after: r?.after,
        cost: r?.cost ?? s.cost ?? m?.cost,
        slot: r?.slot,
        next,
        nextIndex: r?.next,
        trigger: s.time,
        minCost: s.minCost,
        wait: s.wait,
        late: r?.late,
        overflow: r?.overflow,
        hint,
        detail: lines.join('  ·  '),
        fx,
        hand: (r?.hand || []).map((k) => nameOf(team, k)).join(' / '),
      }
    })
    return {
      title: words(plan.title) || '技能时间轴',
      stage,
      difficulty: words(plan.difficulty),
      terrain: plan.boss?.mechanic==='nightmare' && plan.autoBoss!==false ? '核心市街' : terrain[plan.terrain] || words(plan.terrain),
      duration,
      team,
      deck,
      rows,
      errors: rows.filter((r) => !r.ok).length,
      notes: note(plan.notes),
      rate: replay?.rate ?? plan.rate,
      start: plan.startCost ?? 0,
      opening: plan.opening,
      gap: plan.gap,
      refill: plan.refill,
    }
  }

  // Always quote values. Spreadsheet programs may parse formula prefixes even in quoted
  // cells, including after tabs, a BOM, spaces, or invisible directional characters.
  function cell(value) {
    let s = normal(value)
    if (!number(value) && (/^[\p{C}\p{Z}\s]*[=+\-@＝＋－＠]/u.test(s) || /^[\r\n\t]/.test(s))) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }
  function csv(plan, replay, data = root.BAData) {
    const d = read(plan, replay, data)
    const head = [
      '步骤',
      '剩余时间',
      '经过秒',
      '出牌',
      '目标',
      '本次费用',
      '扣前费用',
      '扣后费用',
      '补入',
      '效果与条件',
      '备注',
      '状态',
      '问题',
      '最早经过秒',
      '触发费用',
      '最短间隔秒',
      '实际延后秒',
      '溢出费用',
      '牌槽',
      '出牌前手牌',
      '效果起止（经过秒）',
      '出牌队位',
      '目标队位',
      '标题',
      '关卡',
      '难度',
      '地形',
      '限时秒',
      '队伍顺序',
      '起手',
      '后续牌序',
      '初始费',
      '每秒回费',
      '回费起点秒',
      '最短操作间隔秒',
      '同槽等待秒',
      '全局备注',
      '成员练度',
    ]
    const list = (a) => a.map((i) => nameOf(d.team, i)).join(' / ')
    const meta = [
      d.title,
      d.stage,
      d.difficulty,
      d.terrain,
      d.duration,
      d.team.map((m) => m.name).join(' / '),
      list(d.deck.slice(0, 3)),
      list(d.deck.slice(3)),
      d.start,
      round(d.rate, 5),
      d.opening,
      d.gap,
      d.refill,
      d.notes,
      d.team.map((m) => (m.present ? [m.name, 'EX ' + m.ex, ...m.profile].join(' ') : '空位')).join(' / '),
    ]
    const out = [head]
    for (const r of d.rows) {
      out.push([
        r.i + 1,
        clock(r.left, 3),
        round(r.t, 3),
        r.who,
        r.target,
        round(r.cost, 3),
        round(r.before, 4),
        round(r.after, 4),
        r.next,
        r.detail,
        r.hint,
        r.ok ? '可执行' : '需调整',
        r.reason,
        round(r.trigger, 3),
        round(r.minCost, 3),
        round(r.wait, 3),
        round(r.late, 3),
        round(r.overflow, 4),
        index(r.slot) ? r.slot + 1 : '',
        r.hand,
        r.fx.map((e) => [words(e.label), fixed(e.start, 3) + '–' + fixed(e.end, 3)].join(' ')).join(' / '),
        index(r.actor) ? r.actor + 1 : '',
        index(r.targetIndex) ? r.targetIndex + 1 : '',
        ...meta,
      ])
    }
    return '\ufeff' + out.map((a) => a.map(cell).join(',')).join('\r\n') + '\r\n'
  }

  function font(c, size, weight = 500) {
    c.font = weight + ' ' + size + 'px ' + family
  }
  function write(c, str, x, y, size, weight = 500, fill = ink, align = 'left', max = Infinity) {
    const s = String(str)
    font(c, size, weight)
    c.fillStyle = fill
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillText(s, x, y, Math.min(max, W))
  }
  function fit(c, s, width, size, weight = 500, min = 24) {
    s = String(s)
    font(c, size, weight)
    while (size > min && c.measureText(s).width > width) {
      size--
      font(c, size, weight)
    }
    if (c.measureText(s).width > width) {
      const a = Array.from(s)
      while (a.length && c.measureText(a.join('') + '…').width > width) a.pop()
      s = a.join('') + '…'
    }
    return { s, size }
  }
  function short(c, s, x, y, width, size, weight = 500, fill = ink, align = 'left', min = 24) {
    const a = fit(c, s, width, size, weight, min)
    write(c, a.s, x, y, a.size, weight, fill, align, width)
  }
  function wrap(c, s, width, size, weight = 500) {
    if (!s) return []
    font(c, size, weight)
    const lines = []
    for (const part of String(s).split('\n')) {
      let line = ''
      for (const ch of part.trim()) {
        if (line && c.measureText(line + ch).width > width) {
          let rest = ''
          const word = line.match(/[A-Za-z0-9_.+:/-]+$/)?.[0]
          if (
            word &&
            word.length < line.length &&
            /[A-Za-z0-9_.+:/-]/.test(ch) &&
            c.measureText(word + ch).width <= width
          ) {
            line = line.slice(0, -word.length)
            rest = word
          }
          if (/^[。．，、？！）】」》％.,!?%]/.test(ch) && line.length > 1) {
            const chars = Array.from(line)
            rest = chars.pop() + rest
            line = chars.join('')
          }
          lines.push(line.trimEnd())
          line = rest
        }
        line += ch
      }
      if (line.trim()) lines.push(line.trim())
    }
    return lines
  }
  function box(c, x, y, w, h, r, fill, stroke = '', sw = 1) {
    c.beginPath()
    const d = Math.max(0, Math.min(r, h / 2, w / 2))
    c.moveTo(x + d, y)
    c.arcTo(x + w, y, x + w, y + h, d)
    c.arcTo(x + w, y + h, x, y + h, d)
    c.arcTo(x, y + h, x, y, d)
    c.arcTo(x, y, x + w, y, d)
    c.closePath()
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (stroke) {
      c.strokeStyle = stroke
      c.lineWidth = sw
      c.stroke()
    }
  }
  function rule(c, x, y, a, b, color = line, width = 2) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(a, b)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function disk(c, x, y, r, fill) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
  }
  function tint(hex, alpha) {
    const n = parseInt(hex.slice(1), 16)
    return (
      'rgb(' +
      [(n >> 16) & 255, (n >> 8) & 255, n & 255]
        .map((x) => Math.max(0, Math.round(255 + (x - 255) * alpha)))
        .join(',') +
      ')'
    )
  }
  function arrow(c, x, y, color) {
    rule(c, x - 14, y, x + 13, y, color, 3.5)
    rule(c, x + 4, y - 9, x + 13, y, color, 3.5)
    rule(c, x + 4, y + 9, x + 13, y, color, 3.5)
  }

  function pagePlan(c, d) {
    const titleSize = d.title.length > 30 ? 44 : 59
    const titleLines = wrap(c, d.title, 1080, titleSize, 750)
    const info = [d.stage, d.difficulty, d.terrain, clock(d.duration, 0), d.rows.length + ' 步']
      .filter(Boolean)
      .join('   /   ')
    const infoLines = wrap(c, info, 1080, 31, 600)
    const introH = titleLines.length * (titleSize + 13) + infoLines.length * 43 + 47
    const gridH = Math.max(1, Math.ceil(d.team.length / 6))
    const deckH = Math.max(1, Math.ceil(d.deck.length / 6)) * 62
    const levelH = d.team.some((m) => m.profile?.length) ? 124 : 0
    const rates = [
      number(d.rate) ? '每秒回费 ' + round(d.rate, 5) : '',
      number(d.start) ? '初始 ' + round(d.start) + ' 费' : '',
      number(d.opening) ? '回费起点 ' + round(d.opening, 3) + ' 秒' : '',
      number(d.gap) ? '操作间隔 ' + round(d.gap, 3) + ' 秒' : '',
      number(d.refill) ? '补牌 ' + round(d.refill, 3) + ' 秒' : '',
    ].filter(Boolean)
    const timing = rates.length > 1 ? rates.join('   ·   ') : ''
    const rosterH = gridH * (248 + levelH) + deckH + 48 + (timing ? 48 : 0)
    const overviewH = heights.bar + introH + rosterH + 20
    const notes = wrap(c, d.notes, 1020, 29)
    const chunks = []
    for (let i = 0; i < notes.length; i += 8) {
      const lines = notes.slice(i, i + 8)
      chunks.push({ kind: 'notes', first: i === 0, lines, h: lines.length * 40 + 62 })
    }
    const rowBlocks = d.rows.map((r) => {
      font(c, 26)
      const side = r.detail && r.next && c.measureText(r.detail).width <= 453
      const next = r.next ? '补入 ' + compactName(r.next) : ''
      const content = side ? r.detail : [r.detail, next].filter(Boolean).join('  ·  ')
      const detail = wrap(c, content, 785, 26)
      const hint = wrap(c, r.hint, 900, 29)
      const err = wrap(c, r.reason, 900, 29, 600)
      const h =
        109 +
        Math.max(0, detail.length - 1) * 36 +
        hint.length * 40 +
        err.length * 40 +
        (hint.length || err.length ? 9 : 0)
      return { kind: 'step', r, h, detail, hint, err, side, next }
    })
    if (!d.rows.length) rowBlocks.push({ kind: 'empty', h: 136 })
    const top = (p) => (p === 0 ? overviewH : heights.bar + 112)
    const newPage = (n) => ({ n, h: top(n) + heights.footer, items: [], table: false })
    const pages = [newPage(0)]
    const itemH = (page, b) => b.h + (b.kind !== 'notes' && !page.table ? heights.header : 0)
    const add = (page, b) => {
      page.h += itemH(page, b)
      page.items.push(b)
      if (b.kind !== 'notes') page.table = true
    }
    for (const b of [...chunks, ...rowBlocks]) {
      let page = pages.at(-1)
      if (page.h + itemH(page, b) > PAGE && (page.items.length || page.n === 0)) {
        // Keep at least two skill rows together if one would be left alone on a new page.
        const old = page
        page = newPage(pages.length)
        pages.push(page)
        const prev = old.items.at(-1)
        if (
          b === rowBlocks.at(-1) &&
          old.items.filter((a) => a.kind === 'step').length > 2 &&
          prev.kind === 'step' &&
          page.h + heights.header + prev.h + b.h <= PAGE
        ) {
          old.items.pop()
          old.h -= prev.h
          add(page, prev)
        }
      }
      add(page, b)
    }
    return { titleSize, titleLines, infoLines, overviewH, pages, rosterH, levelH, timing }
  }

  async function makePlan(plan, replay, data, options) {
    if (!root.document?.createElement) throw Error('长图导出需要浏览器支持。')
    if (document.fonts?.ready) await document.fonts.ready
    const c = document.createElement('canvas').getContext('2d')
    if (!c) throw Error('当前浏览器无法创建长图。')
    const d = read(plan, replay, data)
    const layout = pagePlan(c, d)
    const name = words(typeof options.brand === 'string' ? options.brand : options.brand?.name) || 'BA 轴表'
    const site = words(options.brand?.site) || 'ba.littleica.com'
    return { d, layout, name, site }
  }

  // Copy supplied, already loaded images through isolated canvases. A non-CORS image
  // must not taint the full poster and prevent its PNG download.
  function portraits(team, images) {
    const copies = new Map()
    for (const m of team) {
      const img = m.present && (images?.get?.(m.id) || images?.[m.id])
      if (!img) continue
      try {
        const w = img.naturalWidth ?? img.width,
          h = img.naturalHeight ?? img.height
        if (!(w > 0 && h > 0)) continue
        const square = Math.min(w, h)
        const copy = document.createElement('canvas')
        copy.width = copy.height = 176
        const c = copy.getContext('2d')
        c.drawImage(img, (w - square) / 2, (h - square) * 0.26, square, square, 0, 0, 176, 176)
        c.getImageData(0, 0, 1, 1)
        copies.set(m.id, copy)
      } catch {
        /* The slot number remains visible without an image. */
      }
    }
    return copies
  }
  function frame(c, page, src) {
    const { d, name, site, layout } = src,
      H = page.h
    const wash = c.createLinearGradient(0, 0, 0, Math.min(840, H))
    wash.addColorStop(0, '#e4f1ff')
    wash.addColorStop(1, '#f1f7fd')
    c.fillStyle = wash
    c.fillRect(0, 0, W, H)
    for (let x = 0; x < W; x += 40) rule(c, x, 0, x, H, '#d6e6f6', 1)
    for (let y = 0; y < H; y += 40) rule(c, 0, y, W, y, '#d6e6f6', 1)
    c.lineCap = 'round'
    c.lineJoin = 'round'
    // The small knot at the beginning mirrors the action number column.
    box(c, 54, 24, 54, 54, 16, blue)
    rule(c, 68, 57, 81, 43, 'white', 5)
    rule(c, 81, 43, 94, 54, 'white', 5)
    disk(c, 68, 57, 6, 'white')
    disk(c, 81, 43, 6, 'white')
    disk(c, 94, 54, 7, '#87f1da')
    short(c, name, 125, 52, 490, 35, 750, ink)
    if (d.errors) {
      const label = d.errors + ' 步需调整'
      font(c, 27, 650)
      const w = c.measureText(label).width + 36
      box(c, 981 - w, 31, w, 42, 20, '#ffead4')
      write(c, label, 981 - w / 2, 52, 27, 650, warning, 'center')
    }
    box(c, 1008, 29, 138, 46, 23, ink)
    short(
      c,
      pad(page.n + 1) + ' / ' + pad(layout.pages.length),
      1077,
      53,
      119,
      26,
      700,
      'white',
      'center',
      20,
    )
    const f = H - heights.footer
    short(c, site, 57, f + 45, 370, 29, 650, blue)
    const tips = page.table ? '按倒计时出牌  ·  时间与费用取模拟值' : '时间与费用取模拟值'
    write(c, tips, 1142, f + 45, 26, 500, muted, 'right')
  }
  function intro(c, page, src, images) {
    const { layout, d } = src
    let y = heights.bar
    if (page.n) {
      short(c, d.title, 54, y + 28, 1080, 42, 750)
      const span = page.items.filter((b) => b.kind === 'step').map((b) => b.r.i + 1)
      const caption = [
        d.stage,
        d.difficulty,
        d.terrain,
        span.length ? '第 ' + span[0] + '–' + span.at(-1) + ' 步' : '',
      ]
        .filter(Boolean)
        .join('   /   ')
      short(c, caption, 56, y + 79, 1083, 28, 600, muted)
      return y + 112
    }
    y += 10
    for (const l of layout.titleLines) {
      write(c, l, 54, y + (layout.titleSize + 13) / 2, layout.titleSize, 750, ink, 'left', 1080)
      y += layout.titleSize + 13
    }
    y += 5
    for (const l of layout.infoLines) {
      write(c, l, 57, y + 22, 31, 600, muted, 'left', 1080)
      y += 43
    }
    y = layout.overviewH - layout.rosterH - 20
    box(c, 36, y, 1128, layout.rosterH, 26, 'white', line)
    roster(c, y, d, images, layout)
    return layout.overviewH
  }

  function roster(c, y, d, images, { levelH, timing }) {
    const xAt = (i) => 62 + i * 178 + (i >= 4 ? 14 : 0)
    const w = 171
    const bands = Math.max(1, Math.ceil(d.team.length / 6))
    for (let k = 0; k < bands; k++) {
      const top = y + k * (248 + levelH)
      const slots = d.team.slice(k * 6, k * 6 + 6)
      for (const j of [0, 4]) {
        const range = slots.slice(j, j ? 6 : 4)
        const role = range.find((m) => m.slot)?.slot || (j ? 'special' : 'striker')
        const label = role === 'striker' ? '前排' : '后援'
        const col = role === 'striker' ? blue : '#6656b2'
        const x = xAt(j)
        box(c, x, top + 23, 8, 24, 4, col)
        write(c, label, x + 22, top + 36, 27, 650, ink)
        write(c, role.toUpperCase(), x + 94, top + 37, 20, 700, col)
      }
      for (let j = 0; j < 6; j++) {
        const m = slots[j]
        const x = xAt(j),
          cy = top + 63,
          a = x + w / 2
        if (!m?.present) {
          box(c, x, cy, w, 172 + levelH, 16, '#f4f7fa')
          disk(c, a, cy + 51, 36, '#e6edf4')
          write(c, '—', a, cy + 52, 32, 600, '#8da2b7', 'center')
          write(c, '空位', a, cy + 118, 31, 600, muted, 'center')
          continue
        }
        const img = images.get(m.id)
        const col = m.color
        box(c, x, cy, w, 172 + levelH, 16, tint(col, 0.11))
        const r = 43
        if (img) {
          disk(c, a, cy + 51, r + 3, 'white')
          c.save()
          c.beginPath()
          c.arc(a, cy + 51, r, 0, Math.PI * 2)
          c.clip()
          c.drawImage(img, a - r, cy + 51 - r, 2 * r, 2 * r)
          c.restore()
          disk(c, x + 25, cy + 23, 18, col)
          write(c, m.i + 1, x + 25, cy + 24, 23, 750, 'white', 'center')
        } else {
          disk(c, a, cy + 51, 39, tint(col, 0.22))
          disk(c, a, cy + 51, 32, tint(col, 0.94))
          write(c, pad(m.i + 1), a, cy + 53, 31, 750, 'white', 'center')
        }
        short(c, compactName(m.name), a, cy + 117, w - 11, 32, 720, ink, 'center', 20)
        const meta = [number(m.cost) ? round(m.cost) + ' 费' : '', 'EX ' + m.ex].filter(Boolean).join(' · ')
        short(c, meta, a, cy + 151, w - 12, 23, 600, '#405976', 'center', 18)
        if (levelH) {
          rule(c, x + 15, cy + 172, x + w - 15, cy + 172, tint(col, 0.28))
          for (const [n, l] of m.profile.entries()) {
            short(c, l, a, cy + 192 + n * 28, w - 12, 23, 600, '#405976', 'center', 19)
          }
        }
      }
    }
    const cardY = y + bands * (248 + levelH) + 12
    rule(c, 64, cardY, 1136, cardY, line)
    for (let k = 0; k < Math.max(1, Math.ceil(d.deck.length / 6)); k++) {
      const cy = cardY + 44 + 62 * k
      for (let j = 0; j < 2; j++) {
        const x = j ? 615 : 64,
          start = k * 6 + j * 3
        const label = start === 0 ? '起手' : start === 3 ? '备牌' : '续牌'
        box(c, x, cy - 22, 82, 44, 11, start === 0 ? blue : '#e8f0fa')
        write(c, label, x + 41, cy, 27, 650, start === 0 ? 'white' : '#375473', 'center')
        for (let g = 0; g < 3; g++) {
          const idx = d.deck[start + g],
            face = d.team[idx],
            cx = x + 105 + g * 142
          if (!face?.present) {
            write(c, '—', cx + 60, cy, 25, 500, '#7791aa', 'center')
            continue
          }
          disk(c, cx + 5, cy, 7, face.color)
          short(c, deckName(c, face), cx + 19, cy, 115, 29, 650, ink, 'left', 20)
        }
      }
    }
    if (timing) {
      const cy = cardY + Math.max(1, Math.ceil(d.deck.length / 6)) * 62 + 27
      short(c, timing, 600, cy, 1060, 25, 550, muted, 'center', 20)
    }
  }

  function noteSection(c, b, y) {
    box(c, 36, y, 1128, b.h - 18, 22, '#fff', line)
    box(c, 60, y + 20, 8, b.h - 58, 4, '#78a9e8')
    for (const [n, l] of b.lines.entries()) {
      write(c, l, 95, y + 43 + 40 * n, 29, 500, '#314e6a', 'left', 1020)
    }
  }
  function header(c, y) {
    box(c, 36, y, 1128, heights.header, 18, ink)
    c.fillStyle = ink
    c.fillRect(36, y + 35, 1128, heights.header - 35)
    const list = [
      ['#', 90, 'center'],
      ['倒计时', 145],
      ['技能', 351],
      ['目标', 599],
      ['消耗', 818, 'center'],
      ['扣前   /   扣后', 1019, 'center'],
    ]
    list.forEach(([s, x, a]) => write(c, s, x, y + 33, 27, 650, '#f3f9ff', a))
  }
  function row(c, y, b) {
    const { r, detail, hint, err, side, next } = b
    const color = r.color,
      fg = r.ok ? ink : warning
    const bg = !r.ok ? warnFill : r.i % 2 === 1 ? '#f7faff' : '#ffffff'
    c.fillStyle = bg
    c.fillRect(36, y, 1128, b.h)
    if (!r.ok) {
      c.fillStyle = '#e0824c'
      c.fillRect(36, y, 8, b.h)
    }
    const cy = y + 38
    const label = pad(r.i + 1)
    box(c, 61, cy - 3, 58, 41, 12, tint(color, 0.14))
    write(c, label, 90, cy + 18, label.length > 2 ? 24 : 27, 700, tint(color, 1.26), 'center', 54)
    short(c, number(r.left) ? clock(r.left) : '待定', 145, cy, 183, 38, 725, fg, 'left', 26)
    const wait =
      r.late > 0.004 ? '晚 ' + round(r.late) + ' 秒' : number(r.t) ? '+' + fixed(r.t, 2) + ' 秒' : '需调整'
    short(c, wait, 146, y + 80, 178, 25, 500, r.late > 0.004 || !r.ok ? warning : muted)
    box(c, 352, cy - 15, 8, 31, 4, color)
    short(c, compactName(r.who), 372, cy, 178, 36, 725, fg, 'left', 23)
    if (r.target !== '—') arrow(c, 571, cy, '#7b9ab5')
    short(c, compactName(r.target), 600, cy, 159, 34, 620, r.target === '—' ? '#93a7ba' : fg, 'left', 22)
    const cost = number(r.cost) ? round(r.cost) : '—'
    short(c, cost, 818, cy, 89, 36, 700, blue, 'center')
    short(c, fixed(r.before), 988, cy, 93, 32, 650, fg, 'right')
    arrow(c, 1019, cy, '#7b9ab5')
    short(c, fixed(r.after), 1052, cy, 93, 32, 650, fg)
    let y2 = y + 80
    for (const [n, l] of detail.entries()) write(c, l, 352, y2 + 36 * n, 26, 500, muted, 'left', 785)
    if (side) short(c, next, 1135, y2, 265, 26, 500, muted, 'right')
    if (!r.detail && number(r.before) && number(r.after) && c.measureText(next).width < 525) {
      for (let j = 0; j < 10; j++) {
        const x = 904 + j * 23
        const before = Math.max(0, Math.min(1, r.before - j)),
          after = Math.max(0, Math.min(1, r.after - j))
        box(c, x, y2 - 6, 19, 12, 3, '#e1ebf3')
        if (before) box(c, x, y2 - 6, 19 * before, 12, 3, tint(color, 0.74))
        if (after) box(c, x, y2 - 6, 19 * after, 12, 3, '#6483a3')
      }
    }
    y2 += Math.max(0, detail.length - 1) * 36 + 45
    if (hint.length) {
      write(c, '备注', 145, y2, 26, 650, blue)
      for (const l of hint) {
        write(c, l, 230, y2, 29, 500, '#2c5075', 'left', 900)
        y2 += 40
      }
    }
    if (err.length) {
      write(c, '注意', 145, y2, 26, 650, warning)
      for (const l of err) {
        write(c, l, 230, y2, 29, 600, warning, 'left', 900)
        y2 += 40
      }
    }
    rule(c, 56, y + b.h, 1144, y + b.h, line, 2)
  }
  function draw(page, source, images, scale) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(W * scale)
    canvas.height = Math.ceil(page.h * scale)
    const c = canvas.getContext('2d')
    if (!c) throw Error('浏览器空间不足，请尝试只导出一页。')
    c.scale(scale, scale)
    frame(c, page, source)
    let y = intro(c, page, source, images),
      hasTable = false
    for (const b of page.items) {
      if (!hasTable && b.kind !== 'notes') {
        header(c, y)
        y += heights.header
        hasTable = true
      }
      if (b.kind === 'step') row(c, y, b)
      else if (b.kind === 'empty') {
        box(c, 36, y, 1128, b.h, 2, 'white')
        write(c, '还没有出牌记录', W / 2, y + b.h / 2, 34, 600, muted, 'center')
      } else noteSection(c, b, y)
      y += b.h
    }
    if (y + heights.footer !== page.h) throw Error('导出排版计算失败。')
    canvas.dataset.page = String(page.n + 1)
    canvas.dataset.pages = String(source.layout.pages.length)
    return canvas
  }
  async function count(plan, replay, data = root.BAData, options = {}) {
    return (await makePlan(plan, replay, data, options)).layout.pages.length
  }
  async function render(plan, replay, data = root.BAData, options = {}) {
    const source = await makePlan(plan, replay, data, options)
    let pages = source.layout.pages
    if (options.page != null) {
      if (!Number.isInteger(options.page) || options.page < 1 || options.page > pages.length)
        throw Error('请选择有效的长图页码。')
      pages = [pages[options.page - 1]]
    }
    const images = portraits(source.d.team, options.portraits)
    const pixels = pages.reduce((n, p) => n + p.h * W, 0)
    // Avoid retaining several hundred MB on mobile when exporting an entire very long plan.
    const base = number(options.width) ? Math.max(480, Math.min(W, Math.round(options.width))) : W
    const scale = Math.min(base / W, Math.max(0.4, Math.sqrt(25000000 / pixels)))
    return pages.map((page) => draw(page, source, images, scale))
  }
  const api = { render, count, csv }
  root.BAPoster = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
