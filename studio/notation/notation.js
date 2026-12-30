// One team at a time. No implicit retargeting, card ordering, or roster mutation.
;(function (root) {
  'use strict'

  const limit = 240
  const maxCost = 11
  const fields = { time: ':', minCost: '@', wait: '+', cost: '!', delay: '~', duration: '^' }
  const signs = Object.fromEntries(Object.entries(fields).map(([k, v]) => [v, k]))
  const labels = {
    target: '指定目标',
    time: '经过时间',
    minCost: '最低费用',
    wait: '等待时间',
    cost: '实付费用',
    delay: '生效延迟',
    duration: '效果时长',
    note: '备注',
    source: '副本来源',
    target2: '第二目标',
    lock: '锁定状态',
    form: '技能形态',
  }
  const clean = (s) =>
    String(s ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
  const fold = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[‘’]/g, "'")
      .replace(/[\t\p{Zs}]/gu, ' ')
  const amount = /^(?:\d+(?:\.\d+)?|\.\d+)(?:e-?\d+)?/
  const seconds = /^ *(?:秒钟?|秒鐘?|secs?|s)(?![a-z.])/i
  const separator = /^(?:[,;、。/|→⇒➡➜➝➔⟶➞➤⟹➠⮕]\uFE0F? *|[=\-—–]{1,4}> *|[-—–+](?= *[^\s\d.]) *)/
  const repeat = /^(?:[x×*]|(?:重复|重複)(?: *[x×*])?) *(\d+) *(?:次)?/
  const clock = /^(\d+) *: *(\d{1,2}(?:\.\d+)?)(?![\d.])/
  const minutes = /^(\d+) *(?:分(?:钟|鐘)?|'|′) *(\d{1,2}(?:\.\d+)?)(?![\d.]) *(?:秒|"|″)?/
  const wholeMinutes = /^(\d+(?:\.\d+)?) *分(?:钟|鐘)?/
  const costPrefix = /^(\d+(?:\.\d+)?|\.\d+) *(?:cost|c|费|費)/
  const cue = /^(?:倒计时|倒計時|倒数|倒數|剩余|剩餘|还剩|還剩|剩|余|餘)(?:时间|時間)? *[=:]? */
  const elapsed = /^(?:t *[=+:] *|(?:经过|經過|开战后|開戰後) *[=:]? *)/
  const hold = /^(?:等待|等候|等|再等|间隔|間隔|延后|延後|wait) *[=:]? */
  const own = (object, k) => Object.prototype.hasOwnProperty.call(object, k)
  const stop = (message) => {
    throw new Error(message)
  }
  const number = (n) => Number(n).toString()
  const oneLine = (v) => clean(v).replace(/\s+/g, ' ')
  const snippet = (v) => (v.length > 20 ? v.slice(0, 20) + '…' : v)
  const escapeNote = (s) =>
    String(s).replace(
      /[\\[\]\r\n\t\0]/g,
      (v) => ({ '\n': '\\n', '\r': '\\r', '\t': '\\t', '\0': '\\0' })[v] || '\\' + v,
    )
  const teamClock = (p) => (Number.isFinite(p?.duration) && p.duration > 0 ? p.duration : 180)

  // A small six-member trie handles shared aliases, longer costumes and aliases
  // containing embedded spaces. Ignore out-of-team nicknames completely.
  function roster(plan, data) {
    const students = Array.isArray(data) ? data : data?.students || []
    const database = new Map(students.map((s) => [s.id, s]))
    const members = plan.team.map((m) => m && database.get(m.id))
    const names = plan.team.map((m, i) => oneLine(m?.name || members[i]?.cn || members[i]?.en || '$' + (i + 1)))
    const root = new Map()
    const add = (value, i, primary) => {
      if (typeof value !== 'string' || !value.trim() || value.length > 150) return
      const alias = fold(value).trim().replace(/ +/g, ' ')
      if (!alias || /[\r\n\u0000#\[\]$<>&:;、/@+!~^=×→]|\*(?!\p{L})/u.test(alias)) return
      let node = root
      for (let n = 0; n < alias.length; n++) {
        const key = alias[n]
        if (key === ' ') {
          node.afterSpace ??= new Set()
          node.afterSpace.add(alias[n + 1])
          continue
        }
        if (!node.has(key)) node.set(key, new Map())
        node = node.get(key)
      }
      if (!node.candidates || (primary && !node.primary)) {
        node.candidates = new Set()
        node.primary = primary
      }
      if (primary || !node.primary) node.candidates.add(i)
    }
    plan.team.forEach((m, i) => {
      if (!m) return
      const s = members[i]
      add(m.name, i, true)
      add(s?.cn, i, true)
      add(s?.jp, i, true)
      add(s?.en, i, true)
      for (const a of s?.aliases || []) add(a, i, false)
    })
    const match = (s) => {
      let node = root,
        result = null
      for (let n = 0; n < s.length; n++) {
        if (s[n] === ' ') {
          while (s[n + 1] === ' ') n++
          // Whitespace ends an existing name, except inside a recorded alias
          // or before a costume. "忧 忧" must not collapse to the nickname "忧忧".
          if (node.candidates && s[n + 1] !== '(' && !node.afterSpace?.has(s[n + 1])) break
          continue
        }
        node = node.get(s[n])
        if (!node) break
        if (node.candidates)
          result = { len: n + 1, slots: Array.from(node.candidates), afterSpace: node.afterSpace }
      }
      return result
    }
    const display = names.map((name, i) => {
      const s = fold(name),
        found = match(s)
      // A custom name containing grammar characters is represented by its slot.
      if (
        !found ||
        found.slots.length !== 1 ||
        found.slots[0] !== i ||
        found.len !== s.length ||
        ['形', '锁', '解'].some((ch) => found.afterSpace?.has(ch)) ||
        !/^\p{L}[\p{L}\p{N}·・'()*\- ]*$/u.test(s) ||
        hold.test(s) ||
        cue.test(s) ||
        elapsed.test(s)
      )
        return '$' + (i + 1)
      return name
    })
    return { names, match, display: (i) => display[i] || '$' + (i + 1) }
  }

  // Preserve the user's original punctuation, whitespace, and '#' inside notes.
  // Make note handles only within this line, before token normalization.
  function prepare(raw, notes) {
    const line = raw.replace(/\u0000/g, '�')
    let out = '',
      start = 0
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '#' || line[i] === '＃') return out + fold(line.slice(start, i))
      if (!'[【［'.includes(line[i])) continue
      out += fold(line.slice(start, i))
      const end = { '[': ']', '【': '】', '［': '］' }[line[i]]
      let value = ''
      while (++i < line.length && line[i] !== end) {
        if (line[i] === '\\' && i + 1 < line.length) {
          const next = line[++i]
          value +=
            { n: '\n', t: '\t', r: '\r', 0: '\0' }[next] ?? ('\\[]【】［］'.includes(next) ? next : '\\' + next)
        } else value += line[i]
      }
      if (i === line.length) stop('备注的右括号缺失，请补上「' + end + '」。')
      out += '\0' + notes.length + '\0'
      notes.push(value)
      start = i + 1
    }
    return out + fold(line.slice(start))
  }

  function parse(text, plan, data = root.BAData) {
    const errors = [],
      warnings = [],
      steps = []
    const issue = (line, message) => {
      if (errors.length < 24) errors.push({ line, message })
    }
    if (typeof text !== 'string') issue(1, '请粘贴要排的文字轴。')
    else if (text.length > 256 * 1024) issue(1, '文字轴过长，请分开导入。')
    if (!Array.isArray(plan?.team) || !plan.team.some(Boolean)) issue(1, '请先选择队伍成员，再粘贴文字轴。')
    if (errors.length) return { steps, errors, warnings }

    const rosterInfo = roster(plan, data)
    const duration = teamClock(plan)
    const groups = [{ line: 1, items: steps }]
    let line = 1,
      s = '',
      notes = [],
      latest = -1
    const warn = (message) => {
      if (warnings.length < 24) warnings.push({ line, message })
    }
    const consume = (re) => {
      const m = re.exec(s)
      if (m) s = s.slice(m[0].length)
      return m
    }
    const space = () => {
      s = s.trimStart()
    }
    const numberAt = (label) => {
      space()
      const m = consume(amount)
      if (!m || !Number.isFinite(+m[0])) stop(label + '缺少有效数字。')
      return +m[0]
    }
    const clockAt = (label) => {
      space()
      const m = consume(clock) || consume(minutes) || consume(wholeMinutes)
      const n = m ? 60 * +m[1] + +(m[2] || 0) : numberAt(label)
      if (m && +m[2] >= 60) stop('分秒写法的秒数应小于 60。')
      if (!s.startsWith(' ') || !rosterInfo.match(s)) consume(seconds)
      return n
    }
    const set = (step, k, value) => {
      const label = labels[k]
      if (own(step, k)) stop(label + '写了两次，请保留一个值。')
      if (k === 'note') {
        if (value.length > 320 || Array.from(value).length > 160) stop('单步备注不能超过 160 字。')
      } else if (k === 'form') {
        if (!Number.isInteger(value) || value < 0 || value > 3) stop('技能形态应为 0～3 的整数。')
      } else if (own(fields, k)) {
        const fee = k === 'cost' || k === 'minCost'
        const max = fee ? maxCost : 1800
        if (!Number.isFinite(value) || value < 0 || value > max)
          stop(label + '应在 0～' + max + (fee ? ' 费' : ' 秒') + '之间。')
      }
      step[k] = value
    }
    const member = (role) => {
      space()
      const m = consume(/^\$(\d+)/) || consume(/^(\d+) *(?:号位|號位)/)
      if (m) {
        const i = +m[1] - 1
        if (i < 0 || i > 5 || !plan.team[i]) stop('第 ' + m[1] + ' 号位没有学生。')
        return i
      }
      const hit = rosterInfo.match(s)
      if (!hit) {
        const token = s.split(/[\s,;→、|\0\/<>&@+!:~^×*]/u)[0]
        if (/^\d/.test(token)) stop('「' + snippet(token) + '」缺少单位。费用可写 9.5C，经过时间可写 t=29。')
        if (!token) stop('缺少' + role + '，请使用本队学生名或位次，如 $1。')
        stop('本队未识别' + role + '「' + snippet(token) + '」。请检查变装或使用队伍位次。')
      }
      if (hit.slots.length > 1) {
        const choices = hit.slots.map((i) => rosterInfo.names[i] + '（$' + (i + 1) + '）')
        stop('「' + snippet(s.slice(0, hit.len)) + '」可能指 ' + choices.join('、') + '。请用全名或 $ 加位次。')
      }
      s = s.slice(hit.len)
      return hit.slots[0]
    }
    const modifier = (step) => {
      const k = signs[s[0]]
      if (!k || (s[0] === '+' && !/^\+ *[.\d]/.test(s))) return false
      s = s.slice(1)
      const cost = k === 'minCost' || k === 'cost'
      const n = cost ? numberAt(labels[k]) : clockAt(labels[k])
      if (cost && (!s.startsWith(' ') || !rosterInfo.match(s))) consume(/^ *(?:cost|c|费|費)(?![a-z.])/)
      set(step, k, n)
      return true
    }
    const prefix = (step) => {
      let m
      if ((m = consume(costPrefix))) set(step, 'minCost', +m[1])
      else if (consume(/^(?:cost|c|费用|費用)(?: *[=:])? *(?=\d|\.)/))
        set(step, 'minCost', numberAt('最低费用'))
      else if (consume(cue) || clock.test(s) || minutes.test(s) || wholeMinutes.test(s)) {
        const remaining = clockAt('剩余时间')
        if (remaining > duration) stop('倒计时超过本关 ' + duration + ' 秒的时限。')
        set(step, 'time', +(duration - remaining).toFixed(9))
      } else if (consume(elapsed)) set(step, 'time', clockAt('经过时间'))
      else if (consume(hold)) {
        set(step, 'wait', clockAt('等待时间'))
        consume(/^ *(?:后|後)/)
      } else if ((m = consume(/^(\d+(?:\.\d+)?) *(?:秒|s)(?![a-z])/))) set(step, 'time', +m[1])
      else if (!modifier(step)) return false
      space()
      return true
    }
    const boxedCue = (step) => {
      const m = s.match(/^\0(\d+)\0|^\(([^()]*)\)/)
      if (!m) return false
      const inside = fold(m[1] != null ? notes[m[1]] : m[2]).trim()
      if (
        !inside ||
        !(costPrefix.test(inside) || clock.test(inside) || cue.test(inside) || elapsed.test(inside))
      )
        return false
      const saved = s
      s = inside
      const tmp = {}
      if (!prefix(tmp) || s) {
        s = saved
        return false
      }
      s = saved.slice(m[0].length).trimStart()
      for (const [key, value] of Object.entries(tmp)) set(step, key, value)
      return true
    }
    const action = () => {
      const step = {}
      while (!rosterInfo.match(s) && (boxedCue(step) || prefix(step))) {
        /* consume all explicit guards */
      }
      step.actor = member('出牌学生')
      for (;;) {
        space()
        let m
        if (consume(/^(?:>|给|給)/)) set(step, 'target', member('施放目标'))
        else if (consume(/^&/)) set(step, 'target2', member('第二目标'))
        else if (consume(/^(?:<|副本来自|副本來自|复制自|複製自)/)) set(step, 'source', member('副本来源'))
        else if (consume(/^(?:形态|形態|form) *[=:]?/)) set(step, 'form', numberAt('技能形态'))
        else if (consume(/^(?:锁定|鎖定)/)) set(step, 'lock', true)
        else if (consume(/^(?:解锁|解鎖)/)) set(step, 'lock', false)
        else if ((m = consume(/^\0(\d+)\0/))) set(step, 'note', notes[m[1]])
        else if (s.startsWith('(') && boxedCue(step)) continue
        else if (!modifier(step)) break
      }
      if (step.time != null) {
        if (step.time > duration) warn('指定的经过时间超过本关 ' + duration + ' 秒的时限。')
        if (step.time < latest) warn('这步指定的时刻早于前面的操作，回放仍按书写顺序执行。')
        latest = Math.max(latest, step.time)
      }
      return step
    }
    const append = (items) => {
      const target = groups[groups.length - 1].items
      const m = consume(repeat)
      if (!m && /^(?:×|\*|重复|重複|x(?:$| ))/.test(s)) stop('请在循环符号后写正整数，例如（茜 未花）×2。')
      const n = m ? +m[1] : 1
      if (m && /^\./.test(s)) stop('循环次数须为正整数。')
      if (!Number.isInteger(n) || n < 1 || n > limit) stop('循环次数应为 1～' + limit + ' 的整数。')
      if (target.length + items.length * n > limit) stop('展开后超过 ' + limit + ' 步，请减少循环次数。')
      if (n > 1 && items.some((x) => x.time != null))
        warn('循环内的绝对时刻不会重置。需要固定间隔时可改用 +秒数。')
      for (let k = 0; k < n; k++) for (const x of items) target.push({ ...x })
    }

    for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
      if (errors.length >= 24) break
      try {
        notes = []
        s = prepare(raw, notes).trim()
        consume(/^(?:[-*] +|\d{1,3}(?:、|\)|\.(?!\d)) *|第 *\d+ *步 *[:.]? *)/)
        while (s) {
          space()
          if (!s) break
          if (consume(separator)) continue
          if (s.startsWith(')')) {
            if (groups.length === 1) stop('多了一个右括号，请检查循环。')
            s = s.slice(1).trimStart()
            const part = groups.pop()
            if (!part.items.length) stop('循环里需要至少一步操作。')
            append(part.items)
          } else if (
            s.startsWith('(') &&
            !rosterInfo.match(s) &&
            !/^\( *(?:\d+(?:\.\d+)? *(?:cost|c|费|費) *|\d+ *: *\d+(?:\.\d+)? *)\)/.test(s)
          ) {
            if (groups.length >= 9) stop('循环嵌套过多，请拆分后再导入。')
            groups.push({ line, items: [] })
            s = s.slice(1)
          } else append([action()])
        }
      } catch (e) {
        issue(line, e.message)
        groups.length = 1
      }
      line++
    }
    if (groups.length > 1) issue(groups[1].line, '有一个未合上的左括号，请检查循环。')
    if (!errors.length && !steps.length) warnings.push({ line: 1, message: '没有读到可执行的步骤。' })
    return { steps: errors.length ? [] : steps, errors, warnings }
  }

  function formatStep(step, display) {
    let text = display(step.actor)
    if (step.source != null) text += '<' + display(step.source)
    if (step.target != null) text += '>' + display(step.target)
    if (step.target2 != null) text += '&' + display(step.target2)
    for (const [key, symbol] of Object.entries(fields))
      if (step[key] != null) text += symbol + number(step[key])
    if (step.form != null) text += ' 形态' + step.form
    if (step.lock != null) text += step.lock ? ' 锁定' : ' 解锁'
    if (step.note != null) text += ' [' + escapeNote(step.note) + ']'
    return text
  }
  function format(plan, data = root.BAData) {
    const { display } = roster(plan, data)
    return plan.steps.map((item) => formatStep(item, display)).join('\n')
  }
  function showClock(sec) {
    const ms = Math.round(Math.max(0, sec) * 1000)
    const two = (n) => String(n).padStart(2, '0')
    const tail = String(ms % 1000)
      .padStart(3, '0')
      .replace(/0+$/, '')
    return two(Math.floor(ms / 60000)) + ':' + two(Math.floor(ms / 1000) % 60) + (tail ? '.' + tail : '')
  }
  function guide(plan, replay, data = root.BAData) {
    const { display, names } = roster(plan, data)
    const duration = teamClock(plan)
    const land = { outdoor: '野外', indoor: '室内', urban: '市街' }[plan.terrain]
    const showName = (i) => (display(i) === names[i] ? names[i] : display(i) + ' ' + names[i])
    const listed = (slots) =>
      slots
        .filter((i) => plan.team[i])
        .map(showName)
        .join(' · ') || '无'
    const lines = [
      '# ' + (oneLine(plan.title) || '技能轴'),
      '# ' +
        [oneLine(plan.stage), oneLine(plan.difficulty), land, showClock(duration)].filter(Boolean).join(' · '),
      '# 前排 ' + listed([0, 1, 2, 3]),
      '# 后排 ' + listed([4, 5]),
      '# 起手 ' + listed((plan.deck || []).slice(0, 3)),
    ]
    if (plan.deck?.length > 3) lines.push('# 待补 ' + listed(plan.deck.slice(3)))
    if (plan.notes) lines.push('# ' + oneLine(plan.notes))
    lines.push('# 倒计时　学生与目标　费用变化与补牌')
    const costStr = (n) => (Number.isFinite(n) ? Number(n.toFixed(2)).toString() : '?')
    const used = new Set()
    plan.steps.forEach((step, i) => {
      const row = replay?.rows?.[i]
      const valid = row && row.valid !== false && Number.isFinite(row.t) && row.t >= 0 && row.t <= duration
      if (!valid) {
        lines.push(formatStep(step, display) + '  # ⚠ ' + (oneLine(row?.reason) || '尚未通过回放'))
        return
      }
      const action = { ...step, time: null, minCost: null, wait: null }
      for (const key of ['target', 'target2', 'source']) {
        if (key === 'source' && row.source === step.actor) continue
        if (action[key] == null && Number.isInteger(row[key]) && plan.team[row[key]]) action[key] = row[key]
      }
      for (const key of Object.keys(action)) if (action[key] != null) used.add(key)
      const next =
        row.next != null && names[row.next] && plan.team[row.next]
          ? '　' + (['左', '中', '右'][row.slot] || '') + '补' + showName(row.next)
          : ''
      const costs = costStr(row.before) + '→' + costStr(row.after) + 'C'
      // The engine rounds earliest times UP to the next 30 Hz tick. Rounding
      // 2/30 s to 0.067 s would slip a tick if this guide is pasted back.
      const ms = Math.ceil((duration - row.t) * 1000 - 1e-7)
      const clock = ms > duration * 1000 + 1e-7 ? 't=' + number(row.t) : showClock(ms / 1000)
      lines.push(clock + '  ' + formatStep(action, display) + '  # ' + costs + next)
    })
    const legend = {
      target: '> 给谁',
      target2: '& 第二目标',
      source: '< 副本来自',
      cost: '! 实付费用',
      delay: '~ 生效延迟（秒）',
      duration: '^ 持续时间（秒）',
    }
    const hints = Object.keys(legend)
      .filter((key) => used.has(key))
      .map((key) => legend[key])
    if (hints.length) lines.push('# ' + hints.join('　'))
    return lines.join('\n')
  }

  const api = { parse, format, guide }
  root.BAText = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
