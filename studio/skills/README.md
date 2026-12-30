# 战斗技能表与 BASkills

`skills.json` 按学生 ID 保存技能数值和条件，`skills.js` 按编队练度选取有效等级、技能形态和效果。两者可直接离线使用。普攻时钟、抽牌与回费、目标移动、逐段伤害和随机抽样分别由调用方维护。

本次数据含 286 个可选学生条目，换装分别计数。基础技能、强化技能、专武强化、被动副技能与 EX 各 286 条，另有 193 条普通攻击、72 条爱用品强化基础技能、14 条变身普攻和 28 条关联技能。13 个条目有 19 个附加 EX 形态。递归统计共 1,737 个技能或形态、2,315 条效果，其中 724 条伤害效果含 3,496 个原始分段权重。分段数包含互斥分支、附加伤害和范围重叠，不能当作一次战斗中实际命中的次数。

## 两个最小例子

在本目录用 Node 运行。网页中从 `globalThis.BASkills` 取同名接口，默认读 `globalThis.BAData.skills`。

```js
const S = require('./skills.js')
const data = {skills: require('./skills.json')}
const mika = S.resolve({id: 10059, ex: 5, ns: 10}, data)
const hit = mika.ex.Effects[0]
const weight = hit.Hits.at(-1) / 10000
const hpFactor = S.multiplier(hit, {targetHp: 0.6})
console.log(mika.ex.cost, hit.scale, weight, hpFactor) // 6, 15.4036, 0.5, 1.6
console.log(S.triggerChance(mika.ns.Trigger, {count: 5})) // 1
console.log(S.effects(mika.ns, {nsCasts: 3}).map(e => e.Block)) // [1, 0]
```

[未花的 EX 与基础技能](https://bluearchive.wikiru.jp/?%E3%83%9F%E3%82%AB)要分开计次。EX 前十段各占 5%，末段占 50%。若末段命中前敌方还剩 60% HP，该段技能倍率为 15.4036 × 0.5 × 1.6，之后仍要结算命中、防御、暴击伤害等。每段使用各自命中前的血量。普通攻击每累计五次可触发一次基础技能，基础技能每第三次多出陨石。普攻的弹数、命中段数与攻击次数各有自己的计数器。

```js
const S = require('./skills.js')
const data = {skills: require('./skills.json')}
const hina = S.resolve({id: 10086, ex: 5}, data)
for (const used of [0, 1, 2]) {
  const card = S.selectForm(hina, {active: true, used, elapsed: 1})
  console.log(card.form, card.cost, card.ex.Effects[0].Hits.length)
}
// 1 0 3
// 2 0 3
// 3 0 7
```

礼服日奈的起手卡耗费 6 点，进入姿态后有三张零费卡。第一张的三个 `Hits` 都是 10000，逐段各取完整倍率。按总和重新归一化，会低估伤害。每次刷新姿态后，调用方要相应更新 `elapsed` 的起算点。

## 来源与复核

2026-12-30 取自 [SchaleDB 英文学生表](https://schaledb.com/data/en/students.json) 的 `Skills`，用 [日文学生表](https://schaledb.com/data/jp/students.json) 复核，[配置](https://schaledb.com/data/config.json) 的 build 为 `1798048359`。两个语言版本来自同一数据源。数值和嵌套结构逐项比对一致，文本与显示参数未纳入跨语言比对。页面更新后同一链接的内容可能变化。

| 快照 | SHA-256 |
| --- | --- |
| 英文学生表 | `d3160cfd2bd6689a81190729d39cb423bf02f48684f0756048ea91f562d48ad3` |
| 日文学生表 | `268a74290b606697ae10de8beaf94489c3c9d47a6acd9613bfe8caaa53b111c2` |

- [技能与解锁条件](https://bluearchive.wikiru.jp/?%E3%82%B9%E3%82%AD%E3%83%AB)用于核对星级门槛。`WeaponPassive` 与 `GearPublic` 分别受专武星级和爱用品阶数控制。
- [日鞠等增益的生效帧实测](https://note.com/takoyakiak47/n/nfe0f914f730d)按每秒 30 刻换算。日鞠 EX 满级的攻击增益为 10503 万分点，生效延迟 1 秒，基础持续 13 秒，延长增益持续时间的属性由战斗层另算。
- [日和](https://bluearchive.wikiru.jp/?%E3%83%92%E3%83%A8%E3%83%AA)的 EX 计算现役阿里乌斯小队人数，同校的昴不计入。[纱织](https://bluearchive.wikiru.jp/?%E3%82%B5%E3%82%AA%E3%83%AA)的副技能还计算出身该小队的[梓](https://bluearchive.wikiru.jp/?%E3%82%A2%E3%82%BA%E3%82%B5)。按原表 `FavorAlts` 将泳装和赛车版梓也算入纱织的条件。赛车版尚缺独立实战核验，可显式传入 `ariusSquad` 覆盖人数。
- [胡桃](https://bluearchive.wikiru.jp/?%E3%82%AF%E3%83%AB%E3%83%9F)的战术盾说明以日文为准。结束时按剩余盾量的 50% 回血，持盾时收到普通盾改为按自身治愈力的 100% 补充战术盾。两个换算量保存在效果记录里，当前战斗层还没有完整处理这两步。
- 部分附属效果给出十级数值却从属于五级 EX，按父技能等级选取。用[初音未来](https://kamigame.jp/bluearchive/page/236752839416768916.html)和胡桃的 EX 满级效果做了抽查。其他召唤物的独立动作、命中帧和属性继承需要分别验证。

## 数据和单位

| 原字段 | 解析后 | 约定 |
| --- | --- | --- |
| `Ex / Public / Passive / ExtraPassive / Normal` | `ex / ns / ps / ss / aa` | EX、基础技能、强化技能、副技能、普通攻击 |
| `WeaponPassive / GearPublic` | `wp / ns` | 已解锁的专武效果追加到 `ps.Effects`，勿重复相加。爱用品强化的基础技能替换原技能 |
| 技能 `Duration`、效果 `ApplyFrame` | `skill.duration`、`e.lag` | 原始单位为刻，除以 30 得秒 |
| 效果 `Duration / Period` | `e.duration / e.period` | 原始单位毫秒。优先使用分等级的 `DurationByLevel`，缺失时可由 `WindowMs` 补充。控制类效果可由 `Scale` 给出毫秒 |
| `Scale / Hits` | `e.scale`、`e.Hits` | 常规伤害或治疗先将 Scale 除以 10000，再逐段乘 Hits 对应项并除以 10000。保留原始权重和尾差 |
| `Value` | `e.Value / e.value` | 原表按分支和等级存放。解析后数组只剩分支，`effects` 决定当前值。属性后缀 `_Coefficient` 用万分点，`_Base` 按属性定义取值 |
| `IgnoreDef` | `e.defFactor` | 防御保留比例，4000 对应 0.4。不可再取一次补数 |
| `Chance` | `e.chance` | 原始万分点，解析后为 0 到 1。触发器的 `chance` 本身已为概率 |
| `Block / Group` | `e.Block / e.Group / e.index` | 伤害块标识、互斥组和原效果下标。块标识可以从 0 或其他数开始，也可重复。筛选后 `index` 保持原值 |

`Params` 从说明参数抽取显示数，首项 `p / s / n / x` 指百分数、秒、普通数与倍数，后面按等级排列，恒定值压缩成一项。`v` 表示某一级含多组值，空级用 `null` 或空数组。计算优先用效果里的精确值。缺失时间的兼容返回值为零，不代表已证实瞬发生效。分段命中时点需要动作日历或录像另行提供。

## 调用约定

- `resolve(member, data, {form})` 接受学生 ID 或配有 `id, ex, ns, ps, ss, stars, weapon, weaponStars, item` 的对象。默认 5 星、专武 50 级、无爱用品，技能 5/10/10/10。缺失 `weaponStars` 时用专武等级超过 30 估计已开专二。已升专二但专武未升到 31 级的配置应显式填写。未收录者返回 `null`。表内数组按只读使用。
- `selectForm(set, state)` 返回 `form, ex, aa, ns, cost, active`，只查询，不消耗卡牌。形态 0 对应基础技能。所有计数均不含待放技能，`casts` 为历次释放数，`used` 为当前姿态已用的追加技能数。`active, target, elapsed, reloads, spentAmmo, mounted, summon, cc, ns` 按需要传入。读 `set.rule` 可见持续时间、序列、取消条件和影响的动作种类。
- `effects(skill, state)` 筛选当前分支和目标，保留原下标。支持 `team`、`target`、`targetIndex`、`nsCasts`、`levels`、`form`、`status`、`stacks`、`debuffs`、`enemies` 和技能专属条件。`team` 可用学生 ID 或队员对象，`targetIndex` 从 0 开始表示命中次序。瑠海的第一和第四个目标用较高治疗倍率，仅 EX5 有对应驱散。小雪的炸弹类型由调用方用 `bomb` 指定，省略时选分支 0。`matches` 只检查单效果限制。
- `triggerChance(trigger, state)` 在候选事件发生时返回概率。它检查时间、冷却、层数、计数、来源和已提供的条件。事件计数 `count` 与 `nsCasts` 包含本次候选事件，`uses` 是已经成功触发的次数。`time` 相对触发器起点，`elapsed` 为距上次触发或指定状态起点的秒数。`interval` 使用 `first + uses × every`。调用方维护独立计数器、释放冲突、是否消耗层数、随机数及打断后的状态。
- `Trigger.kind` 中 `attack / attacks` 区分单次普攻与累计普攻，`hit / critical` 区分伤害段与暴击，`chance.event` 可指普攻或每段。其余包括开场、常驻、换弹、弹量、受击、击杀、HP、层数、形态、状态结束、消耗费用、队伍构成等。`special` 需明确状态标记或 `ready`。同一技能不同效果可有各自的 `Trigger`，调用方还要判定其独立事件。
- `multiplier(e, state)` 只返回动态修正。可传 0 到 1 的 `targetHp / selfHp`、`stats`、`distance`、`extraCost` 和 `targetIndex`。若伤害层已处理敌方 HP，设置 `skipTargetHp: true` 避免重复。响的爱用品范围重叠衰减已经包含在分段中。
- `channel(e, source)` 用技能来源、通道和属性生成键，来源优先取 `OverrideSlot`。`activeBuffs(records, atTime, target)` 处理同目标同键覆盖、同效果叠层和到期。记录为 `{fx, source, target, start, end?, value?}`，按左闭右开区间生效。被覆盖的旧增益不会在新增益结束后复活。该辅助函数只聚合 `Buff`，不自动派发其他事件。

## 复现与测试

运行时无第三方依赖。单独验证已打包数据只需 Node 18 以上。重建需 Python 3.9 以上及同版本英文源文件。

```sh
node test.cjs
python -B extract.py students-en.json
python -B test_extract.py students-en.json --jp students-jp.json
```

省略文件名会读取相邻研究目录中的英文快照。日文比对可省略。提取脚本支持 `-o` 指定输出文件。Python 测试检查重建一致性、原始效果数值、嵌套条件和素材过滤，Node 测试遍历 286 个条目各十组等级与装配，并覆盖主要条件分支、形态时限、重复生效和分段倍率。新版本新增技能或变更字段时应复核触发器和预期计数后再更新。

录入效果、解析条件与在全场战斗里执行是三个层次。测试验证数据映射与接口行为。多目标实际命中顺序、特殊状态、召唤物、强制位移和部分事件的帧序仍须结合战斗日志与实战逐项核对。
