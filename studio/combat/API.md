# 六人战斗回放

工作台先排出每张牌的实际扣费秒，再把同一份操作交给本模块。这里算每次起手、命中时刻、增减益、目标血量、退场和结算。只读取调用方提供的本地数据。录像观察值和对照脚本都不参与工作台运算。

## 运行

浏览器和 Worker 各自加载同一套 `BAStats`、`BASkills`、`BAAction`、`BADamage`、`BABoss`，如有自动敌方时间轴，再加载 `BAEnemy`。这些脚本都加载完成后才调用 `BACombat`。Node 也可直接 require 对应文件。下例假定已有方案、数据和费用引擎。

```js
const replay = BAEngine.run(plan, data)
const battle = BACombat.simulate(plan, replay, data)
const hits = battle.events.filter(e =>
  e.kind === 'damage' && e.actor === 1 && e.source === 'ex'
)
console.table(hits.map(({ t, part, damage, hp, atk, def, hpScale }) =>
  ({ t, part, damage, hp, atk, def, hpScale })
))

// 固定编队批量评估。换练度、队员或数据后重新 compile。
const run = BACombat.compile(plan, data, { mode:'sample', detail:false })
const once = run(replay, { seed:37 })
const changed = { ...plan, steps:anotherSequence }
const twice = run(BAEngine.run(changed, data), { seed:37 }, changed)
```

`simulate(plan, replay, data = BAData, options = {})` 默认读取 `plan.mode` 和 `plan.seed`。可用 `options.mode`、`options.seed` 覆盖。编译版只复用固定队伍的面板和技能解析，每次都重建战斗状态。如改变轴表，第三个参数须传当前候选方案，因为技能形态、时长和手动延迟也会读取 `steps`。

- `expected` 使用逐段命中、暴击和稳定浮动的期望值。计数类概率触发采用累积近似。触发阈值、虚弱打断、击杀和换阶段都是非线性事件，所以一条期望轨迹不能直接解释为平均通关时间或通关率。
- `sample` 按种子逐段抽样。动作、伤害和敌方随机数流彼此独立。同一数据与方案使用同一个种子可以重放。要观察翻车风险，固定操作并改变种子，统计 `valid && kill != null && kill <= goal`，同时确认实际机制在模型覆盖范围内。
- `detail:false` 省略事件、状态条和部分解释性警告。伤害、生命、击杀、目标秒、退场和操作有效性应与同种子的详细版一致。搜索结果选定后重新跑详细版，检查警告与受阻操作。
- `options.enemyActions` 可传入从录像记录的敌方动作，优先于 `plan.boss.enemyActions` 和 `data.enemyActions[boss.id]`。空数组只清除该次回放的校准动作。自动周期机制仍取决于 `plan.autoBoss`。支持的敌方技能见 `BAEnemy` 随附说明。
- `options.resumeAfterStun` 默认开启。仅做对照时传 `false`，按受控前的动作日历跳过眩晕期间的动作，保留正常的打断判定。

## 时间与输入

时间单位为从战斗开始经过的秒数，倒计时为 `duration - t`。学生槽位 0 至 3 是前排，4 和 5 是后排，事件中的 -1 是首领。技能事件的 `i` 是从 0 开始的出牌行号。一次出牌先产生 `cast`，各效果再按自己的生效时刻入场。友方辅助要看实际落点，不能用扣费时间代替。

- 阵容和面板由 `plan.team` 及 `data.students/stats/skills` 给出。后排面板支援单独计算，战斗内被动再叠加。未知成员只计算能解析的部分。
- `plan.boss` 的 HP 必须为正。缺失时可按首领 id，或按关卡、难度、地形唯一匹配 `data.raids`。无法匹配时返回 `missingBoss:true, valid:false, kill:null`。此时 HP 字段为占位值，不能按清零处理。
- `replay.rows[i]` 与 `plan.steps[i]` 对应。读取真实施放者 `actor`、目标 `target`、形态 `form`、扣费秒 `t`、实际等级 `ex` 和有效性 `valid`。费用引擎判无效的行不产生动作。角色复制牌取实际施放者。时间表由 `BAAction` 提供，手动 `steps[i].delay` 平移作用时刻，`duration` 以秒覆盖该步一般状态的持续时间。
- `plan.boss.events` 可传入有录像依据的固定攻击、眩晕、护盾、无敌、转阶段等。固定扣血已是最终伤害，敌方动作表中的技能则按受击时的面板与增减益计算。敌方时钟会在我方无动作时继续推进。历史版风沙可在 `boss.studentDebuffs` 指定 `StabilityRate_Coefficient` 和 `AccuracyPoint_Coefficient` 的万分值，显式空对象关闭这项预设。
- 单体队友目标优先使用出牌行指定值，缺失时一般治疗取当前生命比例最低者，进攻型辅助取当前攻击力最高者。自身、范围、敌方和带职业或阵营限制的技能先按效果表筛选。站位与范围覆盖仍需实战确认。

状态持续区间为 **[生效，结束)**。同一时刻一般先让状态到期，推进敌方事件，处理起手与换弹，然后结算辅助、命中或恢复、附带减益、蓄积标记。命中衍生的追击就在当前段处理。由技能类型、频道与属性组成的同一项通常覆盖，显式可叠层者累加至上限。被覆盖的旧状态不会因新状态到期而恢复。跨目标切换时清除旧目标的减益和蓄积。

## 返回值

| 字段 | 解释 |
|---|---|
| `damage`、`hp`、`maxHP` | 首领实扣总血、剩余总血、初始总血。护盾与过杀单独记账 |
| `kill`、`wipe` | 击杀所用秒、前排全灭秒。没有发生时为 null |
| `goalDamage`、`goalHP` | 截至 `plan.goal` 秒末的累计实扣和剩余血，包含恰好在目标秒命中的段。默认取整场 |
| `totals`、`shieldDamage` | 六人各自实际扣血、消耗首领护盾数，空位为 0 |
| `students`、`support` | 每个成员的 `{hp,maxHP,deadAt,shield}`，空位为 null。另列后排对前排的四项支援 |
| `deadAt` | 六槽退场秒数组。空槽和仍在场者为 null，开场退场是 0。与 `students[i]?.deadAt` 同步 |
| `stuns` | 六槽受控区间数组。每个槽位为按时间排序的 `[{start,end}]`，左闭右开。重叠和相接时段合并，结束不晚于退场或关卡限时，空槽为空数组 |
| `counts` | 各槽位普通攻击、普通技能、EX 起手次数及子技能触发次数，区别于实际命中段数 |
| `phase`、`groggy` | 结束时的首领阶段与虚弱积累 |
| `blockedCasts`、`interruptedCasts` | 前者为眩晕、退场、转场限制或目标无效导致无法执行的行号。后者已起手，但后续部分效果被打断 |
| `valid` | 回放无错误或无效行，且无受阻操作。已经起手后部分被打断的动作仍可能合法。此字段不保证击杀 |
| `mode`、`seed`、`warnings` | 计算模式、种子及机制限制和近似说明 |
| `events`、`spans` | 详细时间线与状态条，精简模式为空数组 |

`deadAt` 和 `stuns` 在 `detail:false` 时仍完整返回。回放引擎可读取 `{deadAt:battle.deadAt,stuns:battle.stuns}`，以判断每个时点的行动资格。区间按实际受控结算，虚弱取消的攻击不会产生眩晕。触发击杀或全灭后停止新记录。眩晕与退场分开处理，眩晕期间仍在队。

以下判定适用于非空槽位。复制牌取实际施法者的槽位。退场秒可能为 0，不能用真假值判定。

```js
function available(battle, actor, t) {
  const out = battle.deadAt[actor]
  return (out == null || t < out) &&
    !battle.stuns[actor].some(({ start, end }) => start <= t && t < end)
}
```

已经起手的 EX 遭到打断时保留这次扣费，打断和起手失败分别看 `interruptedCasts` 与 `blockedCasts`。单体辅助若在起手时已失去指定目标，会判受阻。若起手后才失去目标，不再给退场队员加状态，已出牌的记录保留。此模块不修改传入的牌序或费用。若因退场影响继续回费、补牌及以后出牌秒，调用方用新的回放再模拟，复核行动资格是否发生变化。

`events` 的每项有 `t,kind,actor,target,label` 等字段。伤害事件取 `kind === 'damage'`，用 `source` 区分 `aa/ns/ex/ss/dot/release`。一次技能按 `serial` 数第几次，`effect` 是技能原效果下标，`part` 是此效果从 1 开始的段号。同一施法的多个效果可各有第一段。

- `start/commit/t` 分别为起手、弹道已发出的估计时点和命中秒。`timing` 可取 `frame` 表内帧数、`recording` 录像候选、`estimate` 估算或 `manual` 手工修正。已发射弹道在退场或眩晕后仍有可能命中。
- `kind:'interrupt'` 记录中断秒。`kind:'resume'` 记录何时发现待执行的动作受到影响，`until` 为本次受控结束秒，`delay` 是相对原就绪秒顺延的时长。受控前已经发射的弹道按原命中时点处理。
- `scale/weight/hpScale` 分别为技能倍率、段分配和命中前的 HP 修正。每段重新读取 `unitHP/unitMaxHP`，整关剩余血另看 `hpBefore/hp`。伤害明细还含有效攻防 `atk/def`、`hit/crit`、抽样的 `landed/critical`、命中范围 `min/max`、乘区 `formula`、当刻双方数值状态 `a/d`。
- `rawDamage` 是交给首领处理的本段伤害，`absorbed` 是盾吸收，`blocked` 表示无敌或旧目标等阻挡，`damage` 是实际扣血，`overkill` 是超过击杀所需的部分。蓄积释放使用单独公式。首领倍率在单段公式和首领层之间仅结算一次。
- `spans` 里的 `start/end` 是实际显示区间，遇到覆盖、击破、转场和停表会截短。`nominalEnd` 保留原到期秒，常驻为 null。`replaces` 和 `reason` 说明覆盖关系与提前结束原因。

## 覆盖界限

眩晕会阻止起手、打断未发射段，并顺延控制期间已转好的自动动作。对按普攻次数、弹匣阈值触发普通技能的学生，用动作模块按新时点重排，重新计数，并保留手动 EX 的原定时刻。定时普通技能的首轮按开场基准重排，之后以既有普通技能或 EX 为下一次对齐点。普通攻击的具体计数帧、被打断后的起手硬直、换弹剩余时长、跨越眩晕的临时攻速效果和架势解除后的恢复时间都需要实测。受击或暴击临时触发的普通技能暂未完整重排后续普攻。

当前按单个在场敌方目标计算，支持分阶段换目标。多敌人重叠、掩体、移动、击退、召唤物独立行动、驱散、部分换装状态与特殊层数尚不完整。无实测落点时按动画与枪种估算。动态暴击触发的减费需要在费用回放中另行处理。没有首领攻击数据时，不应据此判断存活能力。

在本目录运行 `node test.cjs`、`node all.cjs`、`node examples.cjs` 和 `node recordings.cjs --sample`。脚本无需网络。各测试的输入、录像来源、命中校验口径和局限见[验证说明](VALIDATION.md)。
