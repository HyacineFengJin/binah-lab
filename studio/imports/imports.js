// Offline roster and encounter interchange. Text is data, never HTML or code.
;(function (root) {
  'use strict'

  const maxRows = 1000, maxValue = 2e9
  const own = (v, k) => Object.prototype.hasOwnProperty.call(v, k)
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v)
  const blank = v => v == null || (typeof v === 'string' && !v.trim())
  const norm = s => String(s).normalize('NFKC').trim()
  const key = s => norm(s).toLowerCase().replace(/[\s._·・\-()[\]【】]+/g, '')
  const short = s => String(s).slice(0, 64).replace(/[\n\r\t]/g, ' ')
  function fail(message, line) {
    const error = new Error(message)
    error.line = line
    throw error
  }
  function txt(v, max, label, multi = false) {
    if (typeof v !== 'string') fail(label + '应为文本。')
    if (v.length > max * 2 || Array.from(v).length > max) fail(label + '最多 ' + max + ' 字。')
    const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    return multi ? s : s.replace(/[\t\n\u2028\u2029]/g, ' ').trim()
  }
  function num(v, lo, hi, label, integer = true) {
    if (typeof v === 'string' && /^-?(?:\d+\.?\d*|\.\d+)$/.test(norm(v))) v = Number(norm(v))
    if (!Number.isFinite(v) || (integer && !Number.isInteger(v)) || v < lo || v > hi)
      fail(label + '请填 ' + lo + ' 至 ' + hi + ' 的' + (integer ? '整数。' : '数字。'))
    return v === 0 ? 0 : v
  }
  function list(v, max, label) {
    if (!Array.isArray(v)) fail(label + '需要一个数组。')
    if (v.length > max) fail(label + '最多 ' + max + ' 项。')
    return v
  }
  function flag(v, title) {
    if (['string', 'boolean', 'number'].includes(typeof v)) {
      const value = norm(v).toLowerCase()
      if (['true', '1', '是', 'yes'].includes(value)) return true
      if (['false', '0', '否', 'no'].includes(value)) return false
    }
    fail(title + '请填是、否、true 或 false。')
  }
  function read(input, field, parse) {
    const result = { [field]: [], errors: [], warnings: [] }
    const errors = result.errors
    const warn = (line, message) => result.warnings.push({ line, message })
    function row(line, produce) {
      try {
        const item = produce(message => warn(line, message))
        if (item != null) result[field].push(item)
      } catch (error) {
        errors.push({ line: error.line || line, message: error.message || '无法读取这条记录。' })
      }
    }
    try {
      if (typeof input !== 'string') fail('请粘贴文本或选择 UTF-8 文本文件。')
      if (input.length > 1048576) fail('内容超过 1048576 个字符，请拆分后导入。')
      const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
      if (!text.trim()) fail('请先粘贴' + (field === 'stages' ? '关卡 JSON。' : '角色练度。'))
      parse(text, row, warn)
      if (!errors.length && !result[field].length) fail(field === 'stages' ? '没有可用关卡。' : '没有可用角色，请检查空行和未拥有的学生。')
    } catch (error) {
      errors.push({ line: error.line || 1, message: error.message || '文件无法解析。' })
    }
    return result
  }

  // JSON.parse validates syntax. A bounded second pass records source lines and
  // rejects repeated keys so a later ID cannot silently replace an earlier one.
  function json(text) {
    let data
    try { data = JSON.parse(text) }
    catch (error) {
      const pos = error.message.match(/position (\d+)/i)
      const line = Number(error.message.match(/line (\d+)/i)?.[1]) ||
        (pos ? text.slice(0, Number(pos[1])).split('\n').length : 1)
      fail('JSON 语法有误，请检查双引号、逗号和括号。', line)
    }
    const lines = new WeakMap(), stack = []
    let line = 1
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], parent = stack[stack.length - 1]
      if (ch === '\n') line++
      else if (ch === '"') {
        const start = i
        while (++i < text.length && text[i] !== '"') if (text[i] === '\\') i++
        if (parent?.readingKey) {
          const k = JSON.parse(text.slice(start, i + 1))
          if (parent.keys.has(k)) fail('JSON 字段「' + short(k) + '」重复，请保留一个。', line)
          if (['__proto__', 'constructor', 'prototype'].includes(k)) fail('不允许该 JSON 字段。', line)
          parent.keys.add(k)
          parent.idx = k
          parent.readingKey = false
        }
      } else if (ch === '{' || ch === '[') {
        if (stack.length >= 48) fail('JSON 嵌套过深。', line)
        const node = parent ? parent.node[parent.idx] : data
        lines.set(node, line)
        stack.push({ node, idx: 0, keys: ch === '{' ? new Set() : null, readingKey: ch === '{' })
      } else if (ch === ',') {
        if (parent.keys) parent.readingKey = true
        else parent.idx++
      } else if (ch === '}' || ch === ']') stack.pop()
    }
    return { data, lineOf: (node, index) => lines.get(node) || index + 1 }
  }

  // Display labels are input headers too. Internal keys are always accepted.
  const columns = {
    id: 'ID 学生ID 角色ID 编号 学生编号 角色编号 StudentID CharacterID',
    student: '学生 學生 角色 姓名 名字 学生名 角色名 名称 昵称 Student Character StudentName CharacterName',
    name: '显示名 自定义名 DisplayName Name',
    level: '等级 等級 学生等级 角色等级 LV Lvl',
    stars: '星级 星級 星数 星等 星 Star StarGrade Rarity',
    weaponStars: '专武星级 专武星数 專武星級 武器星级 固有武器星级 专属武器星级 UEStars UEStar WeaponStar',
    weapon: '专武等级 专武 專武 專武等級 固有武器 固有武器等级 专属武器等级 武器等级 WeaponLevel UELevel UELv UE',
    bond: '羁绊 羈絆 绊 絆 好感 好感度 羁绊等级 BondLevel Affection Relationship B',
    gear: '装备 裝備 装备阶数 装备等级 Equipment Gears Equip',
    gear1: '装备1 装备一 裝備1 第一装备 一装 T1 Equipment1 Equip1',
    gear2: '装备2 装备二 裝備2 第二装备 二装 T2 Equipment2 Equip2',
    gear3: '装备3 装备三 裝備3 第三装备 三装 T3 Equipment3 Equip3',
    skills: '技能 技能等级 Skill SkillLevels',
    ex: 'EX EX技能 EX等级 EXSkill EXLevel',
    ns: 'NS 普通技能 基础技能 基本技能 小技能 Basic Normal BasicSkill NormalSkill',
    ps: 'PS 强化技能 被动技能 被动 Passive Enhanced PassiveSkill EnhancedSkill',
    ss: 'SS 子技能 辅助技能 副技能 Sub SubSkill ExtraPassive',
    item: '爱用品 爱用 愛用品 愛用 好感装备 专属道具 BondGear Gear4 E4',
    attack: '攻击 攻击力 面板攻击 攻击覆盖 面板攻击力 ATK AttackPower',
    hp: '生命 生命值 血量 面板生命 MaxHP',
    def: '防御 防御力 面板防御 Defense DefensePower',
    heal: '治疗 治愈 治愈力 治疗量 面板治愈 Healing HealPower',
    altBond: '其他版本羁绊 变装羁绊 换装羁绊',
    altBonds: '多版本羁绊 变装羁绊表',
    potential: '潜能 潜力 潜能等级 Talent Talents',
    borrowed: '借用 借人 助战 Assist',
    cover: '使用掩体 掩体 躲在掩体后 InCover',
    cost: '费用 费 EX费用 EXCost',
    regen: '回费力 回费 CostRegen CostRecovery',
    slot: '位置 队伍位置 类型 Position'
  }
  const headers = new Map(), label = {}
  for (const [field, names] of Object.entries(columns)) {
    label[field] = names.split(' ')[0]
    for (const name of [field, ...names.split(' ')]) headers.set(key(name), field)
  }
  const exportFields = Object.keys(columns).filter(k => !['gear', 'skills'].includes(k))
  const caps = [0, 30, 40, 50, 60]
  const skillNames = ['ex', 'ns', 'ps', 'ss']
  const memberLimits = {
    level: [1, 100], stars: [1, 5], weaponStars: [0, 4], weapon: [0, 60],
    bond: [1, 100], altBond: [0, 100], item: [0, 2], attack: [1, maxValue],
    hp: [1, maxValue], def: [0, maxValue], heal: [0, maxValue],
    cost: [0, 10, false], regen: [0, 100000]
  }

  function indexOf(data) {
    const byId = new Map(), names = new Map()
    const students = Array.isArray(data) ? data : data?.students || []
    for (const student of students) {
      byId.set(student.id, student)
      for (const alias of [student.cn, student.en, student.jp, ...(student.aliases || [])]) {
        if (!alias) continue
        const k = key(alias)
        if (!k) continue
        if (!names.has(k)) names.set(k, new Set())
        names.get(k).add(student.id)
      }
    }
    return { byId, names }
  }
  function assign(out, k, v) {
    if (blank(v)) return
    if (own(out, k)) fail(label[k] + '填了两次，请只保留一个值。')
    out[k] = v
  }
  function resolve(fields, catalogue, warn) {
    let id
    const result = {}
    if (!blank(fields.id)) {
      id = num(fields.id, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, '学生 ID')
      if (!id) fail('学生 ID 不能为 0。')
    }
    const title = fields.student ?? fields.name
    if (id < 0) {
      const name = txt(fields.name ?? title, 40, '自定义角色名')
      if (!name) fail('负 ID 是自定义角色，请填写名字。')
      result.name = name
    } else {
      if (!id && typeof title === 'string' && /^\d+$/.test(norm(title))) {
        // Some nicknames are entirely numeric, for example 168 (Iroha).
        const alias = catalogue.names.get(key(title))
        if (!alias) id = num(title, 1, Number.MAX_SAFE_INTEGER, '学生 ID')
        else if (catalogue.byId.has(Number(norm(title))) && !alias.has(Number(norm(title))))
          fail('「' + short(title) + '」既是昵称也是学生 ID。请写完整名字，或在编号前加 #。')
      }
      if (id && !catalogue.byId.has(id))
        fail('学生 ID ' + id + ' 不在当前学生表中，请核对编号或更新学生表。')
      if (!id && blank(title)) fail('请填写学生 ID 或名字。')
      if (!blank(title)) {
        const name = txt(title, 80, '角色名')
        const candidates = catalogue.names.get(key(name))
        if (candidates?.size) {
          if (id && !candidates.has(id)) fail('名字「' + name + '」与学生 ID ' + id + ' 指向不同角色。')
          if (!id && candidates.size > 1) {
            const options = Array.from(candidates, n => catalogue.byId.get(n).cn + '（ID ' + n + '）')
            fail('「' + name + '」有多个候选，请填写完整名称或 ID。可选 ' + options.join('、') + '。')
          }
          id ??= candidates.values().next().value
        } else if (!(id && norm(name) === String(id))) {
          if (!id || fields.student != null) fail('未找到「' + name + '」，请核对换装名或填写学生 ID。')
          warn('显示名「' + name + '」未收录，按 ID ' + id + ' 识别为' + catalogue.byId.get(id).cn + '。')
        }
      }
      if (fields.name != null && (fields.id != null || fields.student != null)) {
        result.name = txt(fields.name, 40, '显示名')
        const known = catalogue.names.get(key(result.name))
        if (known?.size && !known.has(id)) fail('显示名指向另一位学生，请核对学生 ID 和换装。')
      }
    }
    if (fields.slot != null) {
      if (typeof fields.slot !== 'string') fail('位置请填前排或后排。')
      const slot = key(fields.slot)
      if (['前排', '前卫', 'striker', 'front'].includes(slot)) result.slot = 'striker'
      else if (['后排', '支援', 'special', 'back'].includes(slot)) result.slot = 'special'
      else fail('位置请填前排（striker）或后排（special）。')
      if (id > 0 && catalogue.byId.get(id).slot && catalogue.byId.get(id).slot !== result.slot)
        fail('位置与学生表不符，请检查角色和换装。')
    }
    if (id < 0 && !result.slot) fail('自定义角色请注明位置，填 striker 或 special。')
    return { id, ...result }
  }
  function tuple(v, size, name, compact = false) {
    if (Array.isArray(v) && v.length === size) return v
    if (typeof v === 'string' || typeof v === 'number') {
      let s = norm(v).toUpperCase()
      if (name === '装备') s = s.replace(/^T/, '').replace(/(\d)T(?=\d)/g, '$1/').replace(/([,\/|·、\s-])T/g, '$1')
      const parts = s.split(/\s*(?:[,/|·、-]|\s+)\s*/)
      if (parts.length === size && !parts.some(blank)) return parts
      if (compact && /^[\dM]+$/.test(s) && s.length <= size * 2) {
        const matches = []
        function split(i, seq) {
          if (seq.length === size) {
            if (i === s.length) matches.push(seq)
            return
          }
          if (i >= s.length) return
          const gear = name === '装备'
          if (gear ? s[i] !== 'M' : s[i] !== '0') split(i + 1, [...seq, s[i]])
          const pair = s.slice(i, i + 2)
          if (gear ? /^1[0-2]$/.test(pair) : (seq.length > 0 && pair === '10'))
            split(i + 2, [...seq, pair])
        }
        split(0, [])
        if (matches.length === 1) return matches[0]
      }
    }
    fail(name + '请填 ' + size + ' 项，使用斜线分隔，例如 ' + (size === 4 ? '5/10/10/10' : name === '装备' ? '10/9/9' : '0/25/0') + '。')
  }
  function skillLevel(v, field) {
    const max = field === 'ex' ? 5 : 10
    if (typeof v === 'string' && /^(M|MAX|满|满级)$/i.test(norm(v))) return max
    return num(v, 1, max, label[field] + '等级')
  }
  function gearTier(v, i) {
    return num(typeof v === 'string' ? norm(v).replace(/^T/i, '') : v, 0, 12, '装备 ' + (i + 1) + ' 阶数')
  }
  function weaponParts(value, out) {
    const s = norm(value).replace(/^専/, '专')
    const match = s.match(/^(?:专武?|專武?|UE)([一二三四1-4])(?:星|★|\*)?(?:LV\.?|[-/])?(\d{1,2})?$/i)
    if (match && !/^(?:专武?|專武?|UE)\d\d$/i.test(s)) {
      assign(out, 'weaponStars', Number(match[1]) || '零一二三四'.indexOf(match[1]))
      assign(out, 'weapon', match[2])
    } else {
      const level = s.replace(/^(?:专武?|專武?|UE)(?:LV\.?)?/i, '')
      if (!level) fail('专武缺少等级或星级，请填写专三50、UE50 等格式。')
      assign(out, 'weapon', level)
    }
  }
  function headerFields(record, warn) {
    if (!object(record)) fail('每位角色都需要一个对象。')
    const out = Object.create(null), unknown = []
    for (const [k, v] of Object.entries(record)) {
      const field = headers.get(key(k))
      if (blank(v)) continue
      if (!field) { unknown.push(short(k)); continue }
      if (field === 'weapon' && typeof v === 'string' && /^(专|專|専|UE)/i.test(norm(v))) weaponParts(v, out)
      else assign(out, field, v)
    }
    if (unknown.length) warn('未使用的角色字段有 ' + unknown.slice(0, 6).join('、') + '。')
    return out
  }
  function member(f, catalogue, warn) {
    const m = resolve(f, catalogue, warn)
    const missing = []
    const fallback = (field, value) => {
      if (f[field] == null) { missing.push(label[field]); m[field] = value }
    }
    for (const [k, [lo, hi, int]] of Object.entries(memberLimits)) {
      let v = f[k]
      if (v == null) continue
      if (typeof v === 'string') {
        v = norm(v)
        if (k === 'level') v = v.replace(/^LV\.?\s*/i, '').replace(/级$/, '')
        if (k === 'stars' || k === 'weaponStars') {
          v = v.replace(/[星★☆*]$/, '').replace(/^(专|專)武?/, '')
          if (/^[一二三四五]$/.test(v)) v = '零一二三四五'.indexOf(v)
        }
        if (k === 'item') v = v.replace(/^T/i, '')
      }
      m[k] = num(v, lo, hi, label[k], int)
    }
    fallback('level', 85)
    if (m.stars == null && (m.weaponStars > 0 || m.weapon > 0)) m.stars = 5
    if (m.stars == null) fallback('stars', 5)
    if (m.weapon == null) {
      if (m.weaponStars != null) {
        m.weapon = caps[m.weaponStars]
        if (m.weaponStars) warn('只写了专武星级，专武等级按该星级上限 ' + m.weapon + ' 计算。')
      } else if (m.stars < 5) m.weapon = 0
      else fallback('weapon', 50)
    }
    if (m.stars < 5 && (m.weapon > 0 || m.weaponStars > 0)) fail('角色未到五星，专武星级和等级须为 0。')
    if (m.weaponStars != null && (m.weapon > caps[m.weaponStars] || (m.weaponStars > 0 && m.weapon === 0)))
      fail('专武等级和星级不符。专一至专四上限依次为 30、40、50、60，未开启请将两项都填 0。')
    fallback('bond', 20)
    m.item ??= 0
    if (f.gear != null) {
      if (['gear1', 'gear2', 'gear3'].some(k => f[k] != null)) fail('整组装备与分列装备重复。')
      m.gear = tuple(f.gear, 3, '装备', true).map(gearTier)
    } else {
      m.gear = [1, 2, 3].map((i, j) => {
        const v = f['gear' + i]
        if (v != null) return gearTier(v, j)
        missing.push(label['gear' + i])
        return 7
      })
    }
    if (f.skills != null) {
      if (skillNames.some(k => f[k] != null)) fail('整组技能与分列技能重复。')
      tuple(f.skills, 4, '技能', true).forEach((v, i) => { m[skillNames[i]] = skillLevel(v, skillNames[i]) })
    } else {
      for (const k of skillNames) {
        if (f[k] != null) m[k] = skillLevel(f[k], k)
        else fallback(k, k === 'ex' ? 5 : 10)
      }
    }
    if (f.borrowed != null) {
      if (['借', '借用'].includes(f.borrowed)) m.borrowed = true
      else if (f.borrowed === '自有') m.borrowed = false
      else m.borrowed = flag(f.borrowed, '借用')
    }
    if (f.cover != null) m.cover = flag(f.cover, '使用掩体')
    if (f.potential != null)
      m.potential = tuple(f.potential, 3, '潜能').map(v => num(v, 0, 25, '潜能'))
    if (f.altBonds != null) {
      let bonds = f.altBonds
      if (typeof bonds === 'string') {
        try { bonds = json(bonds).data } catch (e) { fail('多版本羁绊中的 ' + e.message) }
      }
      if (!object(bonds) || Object.keys(bonds).length > 64) fail('多版本羁绊需要按学生 ID 填写的 JSON 对象，最多 64 项。')
      m.altBonds = {}
      for (const [k, v] of Object.entries(bonds)) {
        if (!/^-?[1-9]\d*$/.test(k) || !Number.isSafeInteger(Number(k))) fail('多版本羁绊中的学生 ID 无效。')
        m.altBonds[k] = num(v, 0, 100, '多版本羁绊')
      }
    }
    if (m.id < 0) { m.cost ??= 3; m.regen ??= 700 }
    if (missing.length) warn(missing.length > 8
      ? '缺少多项练度，按默认值补齐，请核对等级、星级、专武、羁绊、装备与技能。'
      : '请核对使用默认值的项目 ' + missing.join('、') + '。')
    return m
  }

  // Collect a complete name before examining numeric shorthand.
  function shorthand(line, catalogue, warn) {
    if (line.length > 2048) fail('单行过长，请每行只写一位学生。')
    const tokens = norm(line).split(/[\s,，;；、]+/).filter(Boolean)
    const out = Object.create(null)
    if (!tokens.length) fail('未填写角色名。')
    let count = 1
    for (let i = Math.min(tokens.length, 12); i >= 1; i--) {
      if (catalogue.names.has(key(tokens.slice(0, i).join(' ')))) { count = i; break }
    }
    const name = tokens.splice(0, count).join(' ')
    if (/^#\d+$/.test(name)) out.id = name.slice(1)
    else out.student = name
    for (const token of tokens) {
      const part = token.replace(/[:=]/, '')
      const explicit = token.match(/^([^:=]+)[:=](.+)$/)
      let m
      if (explicit && headers.has(key(explicit[1]))) {
        const field = headers.get(key(explicit[1]))
        if (field === 'weapon' && /^(专|專|専|UE)/i.test(explicit[2])) weaponParts(explicit[2], out)
        else assign(out, field, explicit[2])
      } else if (/^\d{1,2}$/.test(part) && out.weaponStars && out.weapon == null && out.level != null) {
        assign(out, 'weapon', part)
      } else if (/^(?:LV\.?|等级|等級)?\d{1,3}级?$/i.test(part) &&
          (!/^\d+$/.test(part) || out.level == null)) {
        assign(out, 'level', part.replace(/^(LV\.?|等级|等級)|级$/gi, ''))
      } else if (/^(?:[一二三四五\d][星★☆*]|[★☆*]\d)$/.test(part)) {
        assign(out, 'stars', part.replace(/[星★☆*]/g, ''))
      } else if (/^(专|專|専|UE).+/i.test(part)) {
        weaponParts(part, out)
      } else if ((m = part.match(/^(羁绊|羈絆|绊|絆|好感度?|bond|b|爱用品?|愛用品?|攻击力?|面板攻击|atk|hp|def|heal|回费力?|费用|潜能|ex|ns|ps|ss|技能|装备)([\dMT.\/|-]+)$/i))) {
        assign(out, headers.get(key(m[1])), m[2])
      } else if (/^(借|借用|助战)$/.test(part)) {
        assign(out, 'borrowed', true)
      } else if (/^T[\dT\/|-]+$/i.test(part) || (/^\d{3}$/.test(part) && !out.gear)) {
        assign(out, 'gear', part)
      } else if (!out.skills && !skillNames.some(k => own(out, k)) &&
                 (/^[1-5M][\dM]{3,6}$/i.test(part) || /^[\dM]+(?:[\/|-][\dM]+){3}$/i.test(part))) {
        assign(out, 'skills', part)
        if (/^\d{4}$/.test(part)) warn('将 ' + part + ' 识别为技能等级。若为面板攻击，请写成 ATK' + part + '。')
      } else if (/^\d{4,10}$/.test(part)) {
        assign(out, 'attack', part)
      } else fail('无法识别「' + short(token) + '」，请用空格分隔各项，或改用带列名的表格。')
    }
    return out
  }

  // RFC-style quoting for Excel CSV/TSV, including newlines and doubled quotes.
  function delimited(text, delimiter) {
    const records = []
    let fields = [], cell = '', quoted = false, closed = false, line = 1, start = 1
    for (let i = 0; i <= text.length; i++) {
      const c = i === text.length ? '\n' : text[i]
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++ }
          else { quoted = false; closed = true }
        } else {
          if (c === '\n') line++
          cell += c
        }
      } else if (c === delimiter || c === '\n') {
        fields.push(cell.trim())
        cell = ''
        closed = false
        if (fields.length > 128) fail('列数超过 128，请检查分隔符。', start)
        if (c === '\n') {
          if (fields.some(Boolean)) records.push({ line: start, fields })
          if (records.length > maxRows + 1) fail('每次最多导入 ' + maxRows + ' 位学生。', start)
          fields = []
          start = ++line
        }
      } else if (closed && !/\s/.test(c)) fail('引号后只能跟分隔符或换行。', line)
      else if (c === '"' && !cell.trim()) quoted = true
      else if (c === '"') fail('单元格内的双引号请写成两个连续的双引号。', line)
      else cell += c
    }
    if (quoted) fail('表格引号未闭合。', start)
    return records
  }
  const spreadsheetText = s => /^[=+\-@']/.test(norm(s))
  function plainRows(text, catalogue, add, warn) {
    const first = text.trimStart().split('\n', 1)[0]
    const delimiter = ['\t', ',', '，', ';', '；'].find(v => first.includes(v))
    const records = delimited(text, delimiter)
    if (!records.length) fail('表格为空。')
    const header = records[0]
    const fields = header.fields.map(h => headers.get(key(h)))
    const table = fields.some(k => ['id', 'student', 'name'].includes(k))
    if (table) {
      records.shift()
      const used = new Set()
      fields.forEach((field, i) => {
        if (!field) warn(header.line, '已忽略第 ' + (i + 1) + ' 列「' + short(header.fields[i]) + '」。')
        else if (used.has(field)) fail('「' + label[field] + '」列重复。', header.line)
        else used.add(field)
      })
    } else if (fields.filter(Boolean).length >= 2) fail('表头缺少学生名或学生 ID。', header.line)
    list(records, maxRows, '角色')
    for (const entry of records) {
      add(entry.line, notify => {
        if (!table) return shorthand(entry.fields.join(' '), catalogue, notify)
        if (entry.fields.length > fields.length && entry.fields.slice(fields.length).some(Boolean))
          fail('数据列多于表头，请检查单元格里的逗号，或改用制表符分隔。')
        const obj = Object.create(null)
        fields.forEach((field, i) => {
          if (!field) return
          let val = entry.fields[i]
          if ((field === 'student' || field === 'name') && val?.startsWith("'") && spreadsheetText(val.slice(1)))
            val = val.slice(1)
          obj[field] = val
        })
        return headerFields(obj, notify)
      })
    }
  }

  // Public export adapters. Only owned/current values represent this player's roster.
  function importedFields(r, id, schale, warn) {
    if (!object(r)) fail('练度导出缺少当前练度，请检查导出版本。')
    const values = schale
      ? { id, level: r.l, stars: r.s, weaponStars: r.ws, weapon: r.wl, bond: r.b,
          ex: r.s1 ?? 1, ns: r.s2 ?? 1, ps: r.s3 ?? 1, ss: r.s4 ?? 1,
          gear: [r.e1, r.e2, r.e3], item: r.e4 ?? 0, potential: [r.pm ?? 0, r.pa ?? 0, r.ph ?? 0] }
      : { id, level: r.level, stars: r.star, weaponStars: r.ue, weapon: r.ue_level, bond: r.bond,
          ex: r.ex, ns: r.basic, ps: r.passive, ss: r.sub,
          gear: [r.gear1, r.gear2, r.gear3], item: r.bond_gear ?? 0,
          potential: [r.book_hp ?? 0, r.book_atk ?? 0, r.book_heal ?? 0] }
    for (const [k, v] of Object.entries(values))
      if (blank(v)) fail('学生 ' + short(id) + ' 的导出缺少' + label[k] + '，请检查文件版本。')
    for (const [field, stars] of [['ps', 2], ['ss', 3]]) {
      if (Number(values[field]) === 0 && Number(values.stars) < stars) {
        values[field] = 1
        warn('学生 ' + short(id) + ' 的 ' + label[field] + ' 尚未解锁，以 1 占位，战斗时按星级禁用。')
      }
    }
    if (schale && [r.el1, r.el2, r.el3].some(x => x != null))
      warn('学生 ' + short(id) + ' 的装备包含强化等级，当前只导入阶数，按每阶满级估算。')
    return values
  }
  function jsonRows(text, catalogue, add, warn) {
    const { data, lineOf } = json(text)
    if (object(data) && /^binah-lab-/.test(data.format || '')) fail('这是旧版排轴方案，请使用方案导入。')
    if (object(data) && own(data, 'characters')) {
      if (![undefined, 1, 2].includes(data.exportVersion)) fail('不支持该练度规划器导出版本。')
      let skipped = 0
      for (const [i, entry] of list(data.characters, maxRows, '练度规划器角色').entries()) {
        if (entry?.eleph?.unlocked === false) { skipped++; continue }
        add(lineOf(entry, i), notify => {
          if (!object(entry)) fail('练度规划器角色应为对象。')
          const flat = data.exportVersion === 1 || (data.exportVersion == null && !own(entry, 'current') && own(entry, 'star'))
          const current = flat ? entry : entry.current
          const fields = importedFields(current, entry.id, false, notify)
          if (typeof entry.name === 'string' && catalogue.names.has(key(entry.name))) fields.student = entry.name
          return fields
        }, true)
      }
      if (skipped) warn(1, '跳过了 ' + skipped + ' 位标记为未拥有的学生。')
      return
    }
    if (object(data) && Object.keys(data).some(k => /^\d+$/.test(k))) {
      for (const [i, [id, value]] of list(Object.entries(data), maxRows, '角色').entries()) {
        const schale = object(value) && ['s', 'l', 'e1', 'e2', 'e3', 'ws', 'wl', 's1'].some(k => own(value, k))
        add(lineOf(value, i), notify => {
          if (!/^[1-9]\d*$/.test(id) || !object(value)) fail('角色表的每个键应为学生 ID，值应为练度对象。')
          if (schale) return importedFields(value, id, true, notify)
          const fields = headerFields(value, notify)
          if (!Object.keys(fields).length) fail('学生 ' + id + ' 缺少可识别的练度字段。')
          if (fields.id != null && String(fields.id) !== id) fail('角色表中的 ID 与记录 ID 不一致。')
          fields.id = id
          return fields
        }, schale)
      }
      return
    }
    const wrappers = object(data) ? ['members', 'students', 'team', 'roster'].filter(k => own(data, k)) : []
    if (wrappers.length > 1) fail('检测到多份角色表，请只保留一份。')
    const source = wrappers.length ? data[wrappers[0]] : (Array.isArray(data) ? data : [data])
    for (const [i, entry] of list(source, maxRows, '角色').entries()) {
      if (entry == null && wrappers[0] === 'team') continue
      add(lineOf(entry, i), notify => {
        if (typeof entry === 'number') return { id: entry }
        if (typeof entry === 'string') return shorthand(entry, catalogue, notify)
        return headerFields(entry, notify)
      })
    }
  }
  function roster(text, data = root.BAData) {
    return read(text, 'members', (input, row, warn) => {
      const catalogue = indexOf(data)
      const ids = new Map(), forms = new Map(), external = new Map()
      function add(line, parse, fromCollection = false) {
        row(line, notify => {
          const m = member(parse(notify), catalogue, notify)
          if (ids.has(m.id)) fail('学生 ID ' + m.id + ' 与第 ' + ids.get(m.id) + ' 行重复，请只保留一份练度。')
          ids.set(m.id, line)
          const form = catalogue.byId.get(m.id)?.exclusive
          if (form) {
            if (forms.has(form)) notify('该形态与第 ' + forms.get(form) + ' 行共用角色，组队只能选一个。')
            forms.set(form, line)
          }
          if (fromCollection) external.set(m.id, m)
          return m
        })
      }
      let source = input
      if (/^\s*e[yw][\w+/=]{14}/.test(source)) {
        try {
          const decoded = root.atob(source.replace(/\s/g, ''))
          source = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(decoded, c => c.charCodeAt(0)))
          if (!source.trimStart().startsWith('{')) fail('不是集合对象。')
        } catch { fail('无法读取 Schale DB 集合，请粘贴完整的 Base64 文本或 JSON。') }
      }
      if (/^\s*[\[{]/.test(source)) jsonRows(source, catalogue, add, warn)
      else plainRows(source, catalogue, add, warn)
      // Only a collection export represents one account. A pasted team may
      // contain borrowed characters or equipment copied from another player.
      let linked = 0
      for (const m of external.values()) {
        const stats = data?.stats?.[m.id]
        if (!stats) continue
        if (stats.linked && !external.has(stats.linked))
          warn(ids.get(m.id), '该角色有多种形态，此行只导入 ID ' + m.id + '。另一形态 ID 为 ' + stats.linked + '。')
        for (const id of stats.alts || []) {
          const alternate = external.get(id) || external.get(data.stats[id]?.linked)
          if (!alternate || alternate.borrowed) continue
          m.altBonds ??= {}
          m.altBonds[id] = alternate.bond
        }
        if (m.altBonds) linked++
      }
      if (linked) warn(1, '已为 ' + linked + ' 位学生关联同一份角色库内的换装羁绊。')
    })
  }

  function csvCell(value) {
    if (value == null) return ''
    if (Array.isArray(value)) value = value.join('/')
    if (object(value)) value = JSON.stringify(value)
    if (typeof value === 'string' && spreadsheetText(value)) value = "'" + value
    const text = String(value)
    return /[",\n\r;\t]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
  }
  const membersOf = values => (Array.isArray(values) ? values : values.members ?? values.team ?? [values]).filter(Boolean)
  function rosterCSV(members, data = root.BAData) {
    const { byId } = indexOf(data)
    const rows = [exportFields.map(k => label[k]).join(',')]
    for (let m of membersOf(members)) {
      if (typeof m === 'number') m = { id: m }
      const record = { ...m, student: byId.get(m.id)?.cn, gear1: m.gear?.[0], gear2: m.gear?.[1], gear3: m.gear?.[2] }
      rows.push(exportFields.map(field => csvCell(record[field])).join(','))
    }
    return '\uFEFF' + rows.join('\r\n') + '\r\n'
  }
  function rosterJSON(members) {
    return JSON.stringify({ members: membersOf(members) }, null, 2)
  }

  // All stage times are elapsed seconds. Boss stats stay in the simulator's
  // units. Defense events are absolute values and vulnerability is a multiplier.
  const stageKeys = ['stage', 'duration', 'terrain', 'difficulty', 'boss']
  const statNames = {
    def: '防御力', attack: '攻击力', evade: '闪避', critRes: '暴击抵抗', critDmgRes: '暴伤抵抗',
    damagedRatio: '受伤倍率', groggy: '虚弱阈值', groggyTime: '虚弱时长'
  }
  const bossKeys = ['id', 'name', 'hp', 'level', 'armor', 'bullet', 'mechanic', 'note',
    'phases', 'events', 'enemyActions', 'studentDebuffs', 'ccRes', 'size', 'cover', ...Object.keys(statNames)]
  const phaseKeys = ['hp', 'warn', 'move', 'armor', 'bullet', ...Object.keys(statNames)]
  const eventKeys = ['kind', 'time', 'duration', 'value', 'target', 'power', 'resist', 'label']
  const terrains = { outdoor: '屋外 野外 室外 outdoors', indoor: '室内 屋内 indoors', urban: '市街 市街地 城市 街区' }
  const armorTypes = {
    LightArmor: '轻装甲 轻甲', HeavyArmor: '重装甲 重甲', Unarmed: '特殊装甲 特殊装甲型 特甲',
    ElasticArmor: '弹性装甲 弹力装甲', CompositeArmor: '复合装甲', Normal: '一般 普通', Structure: '建筑'
  }
  const bulletTypes = { Explosion: '爆发 爆炸', Pierce: '贯穿', Mystic: '神秘', Sonic: '振动 震动', Corrosive: '腐蚀', Normal: '一般 普通' }
  const eventKinds = {
    attack: '攻击', stun: '眩晕', shield: '护盾 盾', defense: '防御 防御变更', vulnerable: '易伤',
    invulnerable: '无敌', cc: '控制', wave: '清场', relic: '绿灯', reflect: '反弹', groggy: '虚弱'
  }
  function choice(v, options, title) {
    if (typeof v === 'string') {
      for (const [name, aliases] of Object.entries(options))
        if ([name, ...aliases.split(' ')].some(s => key(v) === key(s))) return name
    }
    fail(title + '无效，可填 ' + Object.keys(options).join('、') + '。')
  }
  function extraFields(v, allowed, title, warn) {
    const unknown = Object.keys(v).filter(k => !allowed.includes(k))
    if (unknown.length) warn(title + '未使用字段 ' + unknown.slice(0, 6).map(short).join('、') + '。')
  }
  function bossStats(v, out, title) {
    for (const [k, name] of Object.entries(statNames)) {
      if (v[k] == null) continue
      const hi = k === 'critDmgRes' ? 30000 : (k === 'groggyTime' ? 1800 : maxValue)
      out[k] = num(v[k], 0, hi, title + name, k !== 'groggyTime')
    }
    return out
  }
  function phase(v, index, maxHP, warn) {
    const title = '转场 ' + (index + 1) + ' 的'
    if (!object(v)) fail(title + '配置应为对象。')
    extraFields(v, phaseKeys, title, warn)
    return bossStats(v, {
      ...(v.armor == null ? {} : { armor: choice(v.armor, armorTypes, title + '装甲') }),
      ...(v.bullet == null ? {} : { bullet: choice(v.bullet, bulletTypes, title + '攻击属性') }),
      hp: num(v.hp, 1, maxHP - 1, title + '触发剩余血量'),
      warn: num(v.warn ?? 0, 0, 1800, title + '等待秒数', false),
      move: num(v.move ?? 0, 0, 1800, title + '无敌秒数', false)
    }, title)
  }
  function event(v, index, duration, warn) {
    const title = '事件 ' + (index + 1) + ' 的'
    if (!object(v)) fail(title + '配置应为对象。')
    extraFields(v, eventKeys, title, warn)
    const kind = choice(v.kind, eventKinds, title + '种类')
    const out = {
      kind,
      time: num(v.time, 0, duration, title + '触发时间', false),
      duration: num(v.duration ?? 0, 0, 1800, title + '持续时间', false),
      value: 0,
      label: txt(v.label ?? '', 100, title + '说明')
    }
    const required = ['attack', 'shield', 'defense', 'vulnerable', 'cc', 'relic', 'groggy'].includes(kind)
    if (required && blank(v.value)) fail(title + 'value 不能为空。')
    const hi = kind === 'cc' || kind === 'stun' ? 1800 : maxValue
    out.value = num(v.value ?? (kind === 'wave' ? 1 : 0), 0, hi, title + '数值',
      ['attack', 'defense', 'shield', 'wave'].includes(kind))
    if (['attack', 'shield', 'cc', 'relic', 'groggy', 'wave', 'vulnerable'].includes(kind) && !out.value)
      fail(title + '数值必须大于 0。')
    if (['invulnerable', 'vulnerable', 'defense'].includes(kind) && !out.duration)
      fail(title + '持续时间必须大于 0 秒。')
    if (kind === 'stun' && !out.duration && !out.value) fail(title + '眩晕时长必须大于 0 秒。')
    if (kind === 'attack' && out.duration) warn('攻击按一次固定扣血处理，持续时间不产生额外攻击。')
    if (kind === 'vulnerable' && out.value >= 10) warn('易伤 value 按倍率计算。增加 20% 请填 1.2。')
    if (v.target != null) {
      if (!['attack', 'stun'].includes(kind)) fail(title + '类型不支持指定队员，只有攻击和眩晕可设置 target。')
      out.target = num(v.target, 0, kind === 'attack' ? 3 : 5, title + '目标槽位')
    }
    if (kind === 'cc') {
      out.power = num(v.power ?? 100, 0, maxValue, title + '控制强度', false)
      if (v.resist != null) out.resist = num(v.resist, 0, maxValue, title + '控制抵抗', false)
    } else if (v.power != null || v.resist != null) fail(title + 'power 和 resist 仅适用于控制事件。')
    return out
  }
  function boss(v, name, duration, warn) {
    if (!object(v)) fail('首领配置 boss 应为对象。')
    extraFields(v, bossKeys, '首领', warn)
    const id = v.id ?? 'custom'
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_.:-]{1,80}$/.test(id) || id === 'prototype' || own(Object.prototype, id))
      fail('首领 ID 仅允许 1 至 80 个英文字母、数字、点、下划线、短横线或冒号。')
    const out = bossStats(v, {
      id, name: txt(v.name ?? name, 80, '首领名称'),
      hp: num(v.hp, 1, maxValue, '首领最大生命值'),
      level: num(v.level ?? 1, 1, 120, '首领等级'),
      armor: choice(v.armor ?? 'Normal', armorTypes, '装甲'),
      bullet: choice(v.bullet ?? 'Normal', bulletTypes, '攻击属性')
    }, '首领')
    if (v.mechanic != null) out.mechanic = txt(v.mechanic, 160, '首领机制')
    if (v.note != null) out.note = txt(v.note, 1000, '首领备注', true)
    if (v.cover != null) out.cover = flag(v.cover, '首领使用掩体')
    if (v.ccRes != null) out.ccRes = num(v.ccRes, 0, maxValue, '首领控制抵抗', false)
    if (v.size != null) out.size = choice(v.size, { Small: '小', Medium: '中', Large: '大', XLarge: '超大' }, '首领体型')
    if (v.studentDebuffs != null) {
      if (!object(v.studentDebuffs)) fail('首领施加给前排的减益应为对象。')
      const allowed = ['StabilityRate_Coefficient', 'AccuracyPoint_Coefficient']
      extraFields(v.studentDebuffs, allowed, '前排减益', warn)
      out.studentDebuffs = {}
      for (const k of allowed) {
        const value = v.studentDebuffs[k]
        if (value != null) out.studentDebuffs[k] = num(value, -10000, 10000, '前排减益 ' + k)
      }
    }
    if (v.level == null || v.armor == null || v.def == null)
      warn('未提供完整首领面板，缺省等级按 1、装甲按普通、防御按 0 计算。')
    if (v.phases != null) {
      const phases = list(v.phases, 10, '首领转场').map((p, i) => phase(p, i, out.hp, warn))
      if (new Set(phases.map(p => p.hp)).size !== phases.length) fail('多次转场的触发血量不能相同。')
      if (phases.some((p, i) => i > 0 && p.hp > phases[i - 1].hp)) warn('转场已按触发血量从高到低排列。')
      out.phases = phases.sort((a, b) => b.hp - a.hp)
    }
    if (v.events != null) {
      const events = list(v.events, 80, '首领事件').map((e, i) => event(e, i, duration, warn))
      if (events.some((e, i) => i > 0 && e.time < events[i - 1].time)) warn('事件已按经过时间排列，同时发生的事件维持原顺序。')
      out.events = events.sort((a, b) => a.time - b.time)
    }
    return out
  }
  function pick(v, fields) {
    return Object.fromEntries(fields.filter(f => own(v, f)).map(f => [f, v[f]]))
  }
  function encounter(v, raids, warn) {
    if (typeof v === 'string') v = { boss: { id: v } }
    if (!object(v)) fail('关卡需要包含名称、时长、地形、难度和首领的 JSON 对象。')
    if (own(v, 'boss') && !object(v.boss)) fail('boss 请填首领对象。')
    if (own(v, 'boss') && bossKeys.some(k => own(v, k) && k !== 'id' && k !== 'name' && k !== 'note'))
      fail('请将首领属性、转场和事件统一放入 boss 对象。')
    if (!own(v, 'team') && !own(v, 'steps'))
      extraFields(v, [...stageKeys, 'version', 'aliases', 'source', ...(own(v, 'boss') ? [] : bossKeys)], '关卡', warn)
    const b = v.boss ?? pick(v, bossKeys)
    const terrain = v.terrain == null ? undefined : choice(v.terrain, terrains, '地形')
    let ref
    if (b.hp == null) {
      let matches
      if (b.id && b.id !== 'custom') matches = raids.filter(s => s.boss?.id === b.id)
      else if (typeof v.stage === 'string' && v.stage.trim()) {
        matches = raids.filter(s => [s.stage, ...(s.aliases || [])].some(name => key(v.stage) === key(name)) &&
          (!terrain || terrain === s.terrain) &&
          (!v.difficulty || key(v.difficulty) === key(s.difficulty)) &&
          (!['legacy', 'jp'].includes(v.version) || v.version === s.version))
      }
      if (!matches?.length) fail('请填写首领最大生命值 boss.hp，或填写内置关卡的准确 boss.id。')
      if (matches.length > 1) fail('有多份关卡符合条件，请明确 boss.id。可选 ' +
        matches.slice(0, 5).map(s => s.boss.id).join('、') + (matches.length > 5 ? ' 等。' : '。'))
      ref = matches[0]
      if (terrain && terrain !== ref.terrain) fail('地形与引用的关卡 ID 不一致。')
      if (v.difficulty && key(v.difficulty) !== key(ref.difficulty)) fail('难度与引用的关卡 ID 不一致。')
    }
    const stageName = txt(v.stage ?? ref?.stage ?? b.name ?? '自定义', 40, '关卡名称')
    const duration = num(v.duration ?? ref?.duration ?? 180, 30, 1800, '战斗时长', false)
    const difficulty = txt(v.difficulty ?? ref?.difficulty ?? 'INSANE', 20, '难度')
    if (!stageName || !difficulty) fail('关卡和难度不能为空。')
    const source = { ...ref?.boss, ...b }
    const out = {
      stage: stageName, duration, terrain: terrain ?? ref?.terrain ?? 'outdoor', difficulty,
      boss: boss(source, stageName, duration, warn)
    }
    if (source.enemyActions != null) {
      const { enemyActions } = source
      if (root.BAEnemy?.cleanActions)
        out.boss.enemyActions = root.BAEnemy.cleanActions(out, enemyActions)
      else if (root.BAShare?.clean)
        out.boss.enemyActions = root.BAShare.clean({
          ...out, team: [], steps: [], boss: { ...out.boss, enemyActions }
        }).boss.enemyActions
      else fail('当前版本未加载敌方动作校验模块，请更新排轴器。')
    }
    return out
  }
  function stage(text, data = root.BAData) {
    return read(text, 'stages', (input, row) => {
      const { data: parsed, lineOf } = json(input)
      const raids = Array.isArray(data) ? data : data?.raids || []
      if (object(parsed) && own(parsed, 'stages') && own(parsed, 'raids')) fail('请只保留一个关卡列表。')
      const source = Array.isArray(parsed) ? parsed : parsed?.stages ?? parsed?.raids ?? [parsed]
      for (const [i, entry] of list(source, maxRows, '关卡').entries())
        row(lineOf(entry, i), notify => encounter(entry, raids, notify))
    })
  }
  function stageJSON(value) {
    const source = value?.stages ?? value?.raids ?? value
    const exportStage = s => object(s) && own(s, 'boss') ? pick(s, stageKeys) : s
    return JSON.stringify(Array.isArray(source) ? source.map(exportStage) : exportStage(source), null, 2)
  }

  const api = { roster, rosterCSV, rosterJSON, stage, stageJSON }
  root.BAImport = api
  if (typeof module === 'object' && module.exports) module.exports = api
})(globalThis)
