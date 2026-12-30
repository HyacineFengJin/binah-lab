// field/city combine the old and reviewed settings. This panel has its own
// immutable starting point so it never depends on a user's partially edited form.
function factorLayout9() {
  const options = records9.factors[c.id]
  if (!options) return ''
  return (
    '<details id="factors9" class="explain9"><summary>拆开看，每项改动省了几秒</summary>' +
    '<div class="row"><label>从旧输入换成 <select id="target9">' +
    options.map((v, i) => '<option value="' + i + '">' + v.name + '</option>').join('') +
    '</select></label>' +
    '<div class="tools"><button id="old9" class="soft">清空</button><button id="review9" class="soft">全选</button><button id="load9">载入所选组合</button></div></div>' +
    '<div id="factorTags9" class="factorTags9"></div><div id="factorResult9"></div></details>'
  )
}
function attachFactors9() {
  const id = c.id,
    o = observations[id],
    old = L.defaults(id),
    base = L.compile(old),
    menu = scenarios(L, id)
  const book = records9.factors[id],
    fmtsec = (x) => (x > 0 ? '+' : '') + x.toFixed(3)
  let current, sel
  function prepare() {
    sel = book[+$('target9').value]
    $('factorTags9').innerHTML = sel.fields
      .map(({ label }, i) => '<label><input type="checkbox" value="' + i + '"> ' + label + '</label>')
      .join('')
    refresh()
  }
  function refresh() {
    const target = menu.find((x) => x.name === sel.name).c,
      option = { ...old }
    const active = (i) => $('factorTags9').children[i].querySelector('input').checked
    sel.fields.forEach(({ keys }, i) => {
      if (active(i)) for (const k of keys) option[k] = target[k]
    })
    const b = L.compile(option),
      end = endAudit(L, b, o),
      t = b.groups.at(-1).tail.t
    current = option
    const max = Math.max(1, ...sel.fields.map((f) => Math.abs(f.mean)))
    const bar = (x) =>
      '<span class="barDelta9"><i style="width:' +
      (Math.abs(x) * 50) / max +
      '%;' +
      (x < 0 ? 'right:50%;background:#d87935' : 'left:50%;background:#059385') +
      '"></i></span> ' +
      fmtsec(x)
    const rows = sel.fields.map(({ keys, label, reduced, mean, bounds }, i) => {
      const alt = { ...option }
      for (const k of keys) alt[k] = active(i) ? old[k] : target[k]
      const shift = (b.kill - L.compile(alt).kill) / 30
      const r = [
        label,
        active(i) ? '改回旧值' : '换复核值',
        fmtsec(shift),
        bar(mean),
        fmtsec(bounds[0]) + ' ～ ' + fmtsec(bounds[1]),
        delta(reduced),
      ]
      r.hot = active(i)
      return r
    })
    $('factorResult9').innerHTML =
      grid9([
        ['当前组合击杀', sec9(b.kill / 30) + ' 秒'],
        ['较旧输入提前', fmtsec((base.kill - b.kill) / 30) + ' 秒'],
        ['尾击刻后剩血', fmt(diagnosticHP(b, t))],
        ['录像结算刻剩血', fmt(end.h)],
      ]) +
      '<p>从原始样例开始勾选，点击载入后，所选组合才会替换当前输入。正数表示省时或少剩血。末发在 ' +
      sec9(t / 30) +
      ' 秒命中。' +
      (t > end.t ? '<b class="warn">末发比录像结算晚，结算余血里还含整发尾击。</b>' : '') +
      '</p>' +
      table(['因素', '再切换一次', '这一项可省秒', '全顺序平均省秒', '各组合省秒范围', '平均少剩 HP'], rows) +
      '<p>逐项试切换使用上方勾选组合。其余三列对 ' +
      fmt(sel.size) +
      ' 种开关组合分别回放，按所有替换顺序等权平均。每种顺序从旧输入出发，把各项逐一换成复核值。各项平均相加共省 ' +
      sec9(sel.delta) +
      ' 秒。为避免漏掉跨过录像终点的尾击，平均少剩 HP 比较各自的末发尾击所在刻。</p>' +
      '<p>这是两套模型参数间的差异。面板和技能时点有推算成分，混搭后部分组合会偏离录像。</p>'
  }
  function markAll(value) {
    $('factorTags9')
      .querySelectorAll('input')
      .forEach((x) => {
        x.checked = value
      })
    refresh()
  }
  $('factorTags9').onchange = refresh
  $('old9').onclick = () => markAll(false)
  $('review9').onclick = () => markAll(true)
  $('target9').onchange = prepare
  $('load9').onclick = () => {
    try {
      valid(current)
      L.compile(current)
      saveUndo()
      benchmark = null
      c = structuredClone(current)
      $('keep').value = 0
      fill()
      run('已载入所选参数组合，可撤回。')
    } catch (e) {
      status(e.message, true)
    }
  }
  prepare()
}
