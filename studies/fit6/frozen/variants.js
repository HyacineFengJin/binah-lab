// All scenarios are ordinary inputs. The model does not receive expected HP.
function individual9(L, id) {
  const r = L.defaults(id),
    timing = { cadence: 'measured' }
  const opt = (name, c, why, recommended = false) => ({ name, c, why, recommended })
  const motion = opt(
    '只改未花普攻',
    { ...r, mikaMotion: 'sequence' },
    '分开起手、射击与换弹，第三轮普通技能可追加陨石。仅作敏感性测试。',
  )
  const flight = { mikaMotion: 'flight', entryTicks: 45, restartTicks: 20, meteorTicks: 65 }
  const travel = (b) =>
    opt(
      '五局共用普攻参数',
      { ...b, ...flight },
      '沿用本局复核面板。按轮次计算未花普攻，起手 45 刻，EX 后 20 刻，普通技能三枪在 50、54、58 刻，陨石在 65 刻。按五局野外窗口选取，无法由此确认唯一参数。',
    )
  if (id === 'yeming') {
    return [
      opt('事先约定 · T777',r,'仅按费用与手牌取可行出手的最早一组。未花攻击 5,669 和 T777 均属假设。其他五人有面板，支援为 758。未使用该片的掉血结果校准。',true),
      opt('跨版本 · T877',{...r,atk:r.atk.map((v,i)=>i===1?5871:v),gear:r.gear.map((v,i)=>i===1?45:v),critBase:241},'当期国际服装备上限 T7。仅作跨版本对照，试同羁绊的 T8 帽。对照第三发第 2 段的 58,993。'),
      opt('跨版本 · T8 帽专武 48',{...r,atk:r.atk.map((v,i)=>i===1?5842:v),gear:r.gear.map((v,i)=>i===1?45:v),critBase:241},'仅作数值对照。相同支援与满技能，试专武 48 级、T877。用全部可拆段检验，不能从单段推断装备。'),
      opt('两次标记按图标',{...r,markAt:'1@28.633,2@53.833'},'用首次可见蓝边与次轮上标时刻试算。第一层被瞄准框遮挡，直到 29.167 秒才完整看清。此为事后对照，真实生效时刻未确认。'),
      opt('只改尾击为 125 刻',{...r,cadence:'custom',offsets:r.offsets.replace(/126$/, '125')},'前六局可取的另一组段距。支付时刻与主检验相同。'),
      opt('改回 08 等间隔',{...r,cadence:'uniform'},'相同出手比较。本对照不改变逐枪动作与练度。'),
      opt('窗口内取最晚出手',{...r,plan:r.plan.replace('29.233','29.3').replace('57.567','57.633').replace('63.4','63.433')},'每一步取录像费用和牌槽都允许的最迟组合。具体分段时刻见实测伤害。'),
    ]
  }
  if (id === 'otogi') {
    const same = { ...r, mikaMotion: 'packet' }
    const old = { ...same, friendPace: 'manual', period: [3.05, 2.4, 1.55, 1.3], makiReload: 52 }
    const flat = { ...r, cadence: 'uniform' }
    return [
      opt(
        '专三 · 六人面板',
        r,
        '模拟战。按首轮独立血差 27,358，茜在扣费后 39 刻落地。次轮前两段按亚子晚 32 刻、日鞠晚 31 刻试算。真纪两次标记按图标分别指定。未花普攻逐枪，转场时机仍为假设。',
        true,
      ),
      opt(
        '标记按旧冷却',
        { ...r, markAt: '' },
        '从 28.5 秒开始每 25 秒一次。第二次普通技能的后两枪超出范围。',
      ),
      opt(
        '首标后固定 25 秒',
        { ...r, markAt: '1@27.233' },
        '只指定第一轮，第二轮自动排在 52.233 秒，无法覆盖第三发尾击。',
      ),
      opt(
        '次标前后差一刻',
        { ...r, markAt: '1@27.233,2@53.533' },
        '次标取 53.533 秒。比图标上标晚一刻，结束落在蓝盾由双变单的区间内。',
      ),
      opt(
        '改标记和逐枪前',
        { ...r, ...flight, markAt: '' },
        '真纪首标 28.500 秒，未花普通技能按起手 45 刻，普攻整轮合并。保留复查前的误差作对照。',
      ),
      travel(r),
      opt(
        '扣费复核前的生效延迟',
        { ...r, akaneLag: 1.333, akoLag: 1.033 },
        '沿用收窄支付窗口之前的 40 刻茜、31 刻亚子。按实读支付窗重放，第一轮第 4 段和第二轮第 1 段超出可解释范围。',
      ),
      opt(
        '只改尾击到 125 刻',
        { ...r, cadence: 'custom', offsets: '34,38,42,46,57,61,66,70,75,79,125' },
        '按本局可见血条试一次，不作为跨局默认。',
      ),
      opt('只换回等间隔', flat, '只把未花 EX 换回 08 版等间隔。'),
      opt('只换回旧普攻', same, '其他人不变，未花改用 08 普攻与普通技能日历。'),
      opt('全队旧普攻', old, '全员普攻和换弹时长沿用旧版。仍采用这条录像中的真纪副技能。'),
      opt(
        '只改真纪附伤',
        { ...r, panelStats: { ...r.panelStats, makiSS: 10 } },
        '专三真纪副技能从片头的 7 级改成原模型默认的 10 级。',
      ),
      opt('起手改为 20 刻', { ...r, entryTicks: 20 }, '试算提前起手。这会改变第九轮普攻是否先于未花 EX。'),
      opt('只改同槽等待', { ...r, draw: 0.3 }, '使用 08 版同槽补牌锁 9 刻。检验旧时长能否复放 AUTO 连按。'),
      opt(
        '不放片尾真纪',
        { ...r, plan: r.plan.split(' 真纪:')[0] },
        '保留前三轮，取消第 12 步的真纪，比较收尾用时。',
      ),
      opt('只改真纪段距', { ...r, makiSteps: 'legacy' }, '保留面板，真纪使用原 11 等分段距。'),
      opt('只改支援为 640', { ...r, support: 640 }, '仅改回旧版示例支援。此局实读的两位后援给出 694。'),
    ]
  }
  const ref = opt('保留原输入', r, '原样例的全部参数。')
  if (id === 'city') {
    const a = { ...r, support: 860 }
    const m = {
      ...a,
      atk: [3983, 5971, 1565, 5148, 3905, 4706],
      gear: [35, 45, 4, 40, 45, 35],
      panelStats: { swimPS: 4, swimCharm: 8, makiGlove: 8, makiWatch: 8, himariWatch: 8, himariNS: 10 },
    }
    const q = { ...m, ...timing }
    const pair = {
      ...q,
      plan: q.plan.replace('未花@9.5 日鞠:58.2', '未花:57.133 日鞠:57.667'),
      himariLag: 1.067,
    }
    const all = {
      ...pair,
      open: 1.967,
      firstMark: 28.033,
      plan: '春风华:6.133 茜:10.7 水忧:27.5\n未花:36.667 日鞠:37.133 春风华:37.4 茜:37.9\n未花:57.133 日鞠:57.667 春风华:59.267 茜:60.067 未花:63.567\n日鞠:74.833 春风华:77.667 茜:78.433 未花:83.4',
    }
    const partial = {
      ...r,
      plan: r.plan.replace(
        '未花@9.5 日鞠:58.2 春风华 茜:61 未花@3',
        '未花:57.13 日鞠:57.67 春风华:59.27 茜:60.07 未花:63.57',
      ),
    }
    return [
      ref,
      opt(
        '只改第 8–12 步',
        partial,
        '对照原版，仅换第二发至第三发操作。原开费 2.5 秒仍会让第三发拖至 63.9 秒。',
      ),
      opt('第 8–12 步及开费', { ...partial, open: 2 }, '接上行，仅把开费改到 2 秒。保留等间隔和原先面板。'),
      opt('只改支援', a, '640 改为 860，其他输入保持不变。'),
      opt('按练度估面板', m, '片头等级和简介装备，羁绊未知取 20，专武按当前星级练满，支援 860。'),
      opt('再改段距', q, '未花使用踏雪前两发估出的非等间隔。'),
      opt(
        '再改第二轮',
        pair,
        '未花 57.133、日鞠 57.667 秒，日鞠生效延迟按 1.067 秒假设，避免第四段提早吃到增益。',
      ),
      opt('按录像复核', all, '进一步结合费条和第一轮等操作调整触发时刻。支援和几个动画时长仍是估算。', true),
      motion,
      ...[840, 871].map((n) =>
        opt('支援 ' + n, { ...all, support: n }, '其余同复核版，仅测试后援羁绊未知对支援的影响。'),
      ),
    ]
  }
  const even = opt('只换回等间隔', { ...r, cadence: 'uniform' }, '保留全部出手和练度，换回 08 段距。')
  if (id === 'yumi') {
    return [
      opt('借专三 · 羁绊 50', r, '支援按录像取 763。未花试专三 Lv.50、T777、羁绊 50，攻击 5,669。', true),
      opt(
        '借专三 · 羁绊 20',
        { ...r, atk: r.atk.map((v, i) => (i === 1 ? 5543 : v)) },
        '同为 T777，未花羁绊改为 20。',
      ),
      opt(
        '借专二 · 羁绊 25',
        { ...r, atk: r.atk.map((v, i) => (i === 1 ? 5418 : v)) },
        '用 Hestia 的专二面板作对照，未核实本场借人。',
      ),
      even,
      motion,
      travel(r),
    ]
  }
  if (id === 'snow') {
    const m = { ...r, gear: r.gear.slice(), atk: r.atk.slice() }
    m.gear[1] = 45
    m.atk[1] = 5859
    m.critBase = 241
    const low = { ...r, atk: r.atk.slice() }
    low.atk[1] = 5519
    return [
      opt('借专三 T777', r, '羁绊 48 来自简介，专三 Lv.50、T777 和 5,657 攻击是情景假设。'),
      opt(
        '借专三 T877',
        m,
        '同样的裸攻，T8 帽把面板提升至 5,859，暴伤从 239% 升至 241%。未展示助战装备。',
        true,
      ),
      opt(
        'T877 逐轮普攻',
        { ...m, mikaMotion: 'sequence', meteorTicks: 66 },
        '沿用 T877，按轮次计算普攻，陨石从起手算 66 刻。',
      ),
      opt('借专二 T777', low, '同一羁绊改专二 Lv.40，用来检验读到的大字能否打出。'),
      even,
      motion,
      travel(m),
    ]
  }
  if (id === 'hestia') {
    const omitted = { ...r, plan: r.plan.split(' 真纪:')[0] }
    return [
      opt(
        '按六人面板',
        r,
        '未花 5,418，后援 3,202 和 4,453，逐人取整共 765 攻击。标记按固定冷却与动作冲突估计。',
      ),
      opt(
        '按三次图标',
        { ...r, markAt: '1@28.633,2@53.8,3@78.133' },
        '在图标变化窗内选取各轮时刻。第三次发生在真纪 EX 之前。只适用于本条复盘。',
        true,
      ),
      opt(
        '图标与真纪原权重',
        { ...r, markAt: '1@28.633,2@53.8,3@78.133', makiWeights: 'raw' },
        '改按每段 10% 试算，名义总伤害增加 10%。片尾两次 22,000 以上的飘字提示应核对分段和来源。',
      ),
      opt(
        '重排真纪连射',
        { ...r, markAt: '1@28.633,2@53.8,3@78.133', makiWeights: 'raw', makiSteps: 'observed' },
        '沿用每段 10% 假设，片尾真纪主击按 41 刻起手每 6 刻一击。只观察到前 8 击对应窗口，后三击顺延。',
      ),
      opt(
        '标记每 25 秒',
        { ...r, firstMark: 28.033 },
        '首标改到 28.033 秒，再按 25 秒顺延。第三次也早于真纪 EX，前两次比图标变化更早。',
      ),
      opt(
        '只改第三次标记',
        { ...r, markAt: '3@78.133' },
        '在 78.100 至 78.300 秒的图标变化窗口内，试取 78.133 秒。保留前两次原时刻。',
      ),
      opt(
        '省去最后日鞠',
        { ...r, plan: r.plan.split(' 日鞠>真纪')[0] },
        '只删片尾的日鞠，检查增攻能否赶上末段。',
      ),
      opt('不放收尾技能', omitted, '省略转场后的真纪和日鞠，观察还需多久普攻和自动技能才能打完。'),
      opt('只改支援为 640', { ...r, support: 640 }, '其余相同，检验过去示例值对本局的影响。'),
      even,
      motion,
      travel({ ...r, markAt: '1@28.633,2@53.8,3@78.133' }),
    ]
  }
  const standard = [
    ref,
    motion,
    opt('只改未花段距', { ...r, ...timing }, '按踏雪前两发的非等间隔回放，其他输入完全不变。'),
  ]
  if (id === 'field') {
    const paid = {
      ...r,
      draw: 0.2,
      gap: 0.033,
      open: 1.967,
      rate: 0.5052,
      plan: '忧@3 日鞠:26 未花:29.067 亚子:29.267 茜:29.733\n忧:43.8 未花:53.067 亚子:53.467 日鞠:53.5 茜 未花:63.367',
    }
    const fit = { ...paid, ...timing, firstMark: 28.033, akaneLag: 1.3, himariLag: 1.067, akoLag: 1.067 }
    const ns = { ...fit, mikaMotion: 'sequence', meteorTicks: 66 }
    const panel = {
      ...ns,
      support: 790,
      atk: ns.atk.map((x, i) => (i === 1 ? 5669 : x)),
      panelStats: { uiGlove: 7, uiCharm: 7, uiNS: 7, uiPS: 10 },
    }
    return [
      ...standard,
      opt('只改操作与补牌', paid, '按 7→4→1→2→0 与 8→5→6→3→0 复核，开费 1.967 秒，回费 0.5052。'),
      opt('再改段距和辅助', fit, '改用非均匀段距和增益延迟假设，真纪首标取 28.033 秒。'),
      opt('再加普攻计数', ns, '按轮次区分重新起手与出招，调整第三次陨石时机。'),
      ...[765, 790].map((n) =>
        opt('再试支援 ' + n, { ...ns, support: n }, '借用另一条录像的后援做对照，本局未核实此支援。'),
      ),
      opt(
        '试专三 T777',
        panel,
        '以其他录像的支援 790 配合 85 级专三、羁绊 50、T777。仅测试能否解释逐击范围，本局没有完整练度。',
        true,
      ),
      opt(
        '试专三 T877',
        {
          ...panel,
          critBase: 241,
          atk: panel.atk.map((x, i) => (i === 1 ? 5871 : x)),
          gear: panel.gear.map((x, i) => (i === 1 ? 45 : x)),
        },
        '同羁绊和支援，未花改用 T8 帽，暴伤同时升到 241%。',
      ),
      travel(panel),
    ]
  }
  if (id === 'wild')
    return [
      ...standard,
      ...[765, 790].map((n) =>
        opt(
          '仅试支援 ' + n,
          { ...r, support: n },
          '借用另一条录像的后援数值做敏感性试验。本局未核实该支援。',
        ),
      ),
    ]
  return standard
}
function scenarios(L, id) {
  const cases = individual9(L, id)
  const sample = cases.find((v) => v.recommended)
  if (!sample || id === 'yeming') return cases
  const common = { ...sample.c, himariLag: 1.033, akoLag: 1.067, akaneLag: 1.3 }
  if (id !== 'otogi')
    cases.push({
      name: '六局共用增益时刻',
      c: common,
      why: '只修改增益或降防相对付款的延迟。日鞠 31、亚子 32、茜 39 刻。市街的春风华保留原设置。组合并不唯一。',
    })
  // Fuuka EX is a different ability. Keep her discount & buff timing.
  if (id === 'city') {
    common.akoLag = sample.c.akoLag
    return cases
  }
  const split = { mikaMotion: 'split', entryTicks: 55, restartTicks: 20, meteorTicks: 65 }
  if (id !== 'otogi')
    cases.push({
      name: '普攻逐枪',
      c: { ...sample.c, ...split },
      why: '按 S39 野外普攻和三次横幅推算。每轮五枪分开算命中、增益和打断。猜测动作已开始就保留轮次。第一枪之前被打断可能为零伤害。',
    })
  if (id === 'field')
    cases.push({
      name: '逐枪和两次实读标记',
      c: { ...sample.c, ...split, markAt: '1@28.633,2@53.800' },
      why: '首轮按图标移位，次轮按蓝盾变成两层。两处与上神的图标窗口相交。标记往后移才能容纳 3,061 的单发假设。',
    })
  if (id !== 'otogi')
    cases.push({
      name: '逐枪和共用增益',
      c: { ...common, ...split },
      why: '普攻逐枪的参数，加上六局共用的辅助延迟。两项效果会互相影响。',
    })
  return cases
}
if (typeof module !== 'undefined' && module.exports) module.exports = { scenarios }
