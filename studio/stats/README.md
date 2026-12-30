# 学生面板

`BAStats.calc(member, data)` 返回开战前的学生自身面板。`BAStats.explain(member, data)` 还会列出体力、攻击、防御、治疗这四项的计算过程。两者都只读输入，默认用 `globalThis.BAData.stats`。无需联网。

以恋结御伽录像中的未花为例，在本目录用 Node.js 运行以下代码。

```js
const BAStats = require('./stats.js')
const data = {stats: require('./stats.json')}
const mika = {id: 10059, level: 85, stars: 5, weapon: 50, bond: 28, gear: [7, 7, 7]}
const p = BAStats.explain(mika, data)
console.log(p.attack, p.critDmg, p.terrain.outdoor) // 5565, 23900, 1.1
console.log(p.breakdown.attack)
```

未花在 85 级的攻击基础为 2,139，升至五星后为 3,273。加上专武 594 和羁绊 108，得到 3,975。T7 帽子加 40%，面板显示 5,565。实战中应在 3,975 上添加后援等定值，再将装备百分比和同类战斗增益合并计算。重复给 5,565 乘帽子增益会高估伤害。[游戏内属性分层及借人规则](https://bluearchive.wikiru.jp/?ステータス/戦闘場所評価)

## 练度输入

|字段|默认值|规则|
|---|---|---|
|`id`|必填|整数学生 ID。没有资料时 `known=false`，可用手填四项，其他数值为占位，无法据此精确模拟。|
|`level`、`stars`|85、5|按学生初始星级至五星计算。当前资料上限 90 级，91 至 100 级使用表内端点推演并给出警告。|
|`weapon`、`weaponStars`|50、按等级推断|角色需五星。专武等级 0 表示未装。专一至专四上限为 30、40、50、60。只给专武星级就用该星级满级，只给等级就取满足该等级的最低星级。专三但等级仍为 40 时请同时填写两个字段。|
|`gear`|[7,7,7]|三格依次填阶数，0 表示空格，其他按该阶满强化计算。第 2、3 格分别从 15、35 级起计。最高有 T10 数值，T11 和 T12 回退到 T10 并提示。|
|`bond`|20|一至五星的羁绊上限分别按 10、10、20、30、100 处理，属性只累计到 50。[羁绊与调整记录](https://bluearchive.wikiru.jp/?贈り物)|
|`altBond`、`altBonds`|0、{}|单值只给 `stats[id].alts[0]`。多换装可填 `altBonds: {20019: 12, 20057: 20}`，同一 ID 的明确数值优先，0 也有效。只计学生表中关联的换装，每套使用自己的羁绊加成。可切换姿态只算一次。|
|`borrowed`|false|为 true 时仅计本人的羁绊，忽略其他换装。|
|`item`|0|爱用品 T1、T2 分别需要羁绊 15、20。资料中有 72 件，T1 和 T2 的数值加成都相同。T2 的普通技能变化交给技能模块。|
|`potential`|[0,0,0]|按体力、攻击、治疗顺序分别输入能力解放等级 0 至 25。需学生 90 级且五星。[官方系统说明](https://forum.nexon.com/bluearchive-en/board_view?allBoard=1&board=3217&thread=2647987)与[解锁条件](https://bluearchive.wikiru.jp/?能力解放)|
|`attack`、`hp`、`def`、`heal`|不覆盖|可逐项填入游戏面板的最终整数。攻击、体力大于零，防御和治疗可为零。按已填装备百分比反推战斗前定值，无法精确反推时采用最近整数，并给出警告。|

采用同一套日服、国际服上限做跨版本试算，不自动按历史赛季或地区筛掉装备、爱用品与换装。[区域配置快照源](https://schaledb.com/data/config.json) 的 build 为 1798048359，当时国服专武上限为 50、第 3 格装备上限为 T9。历史轴请按当期实际练度填写。

## 结果与单位

- `attack/hp/def/heal` 为最终面板整数。`baseAttack/baseHP/baseDef/baseHeal` 已含装备与爱用品定值，尚未乘装备百分比。`gearAttack/gearHP/gearDef/gearHeal` 是小数增量，0.4 表示增加 40%。兼容 `baseHp/gearHp`。
- `crit/critRes/accuracy/evade/stability/pen/ccPower/ccRes` 是点数，`pen` 为定值穿透。`critDmg/critDmgRes/stabilityRate/attackSpeed/healRate/healReceived` 是万分数，攻速、给与治疗倍率和受治疗倍率均以 10000 为基准。[绫音的爱用品](https://bluearchive.wikiru.jp/?アヤネ) 提升给与治疗倍率，徽章提升受治疗倍率。
- `terrain` 以 `urban/outdoor/indoor` 返回伤害倍率，`grade` 返回同顺序的适性档位 0 至 5，对应 D 至 SS。已计入专三。地形倍率由战斗模块实际应用。
- `enhance` 是自身攻击属性的特效增量，单位万分数，含爱用品及前排专四的 1000。只在相应弱点生效。后排专四的 `maxCostBonus` 为 0.5，单位是费用。专二被动、主动、子技能、后援支援均由战斗模块另算。[官方专武突破规则](https://forum.nexon.com/bluearchive-en/board_view?board=3217&thread=3142901)与[弱点特效说明](https://bluearchive.wikiru.jp/?よくある質問)
- `weaponType/ammo/ammoCost/range/sight/cover/position/size/bullet/armor/slot/regen` 分别记录武器类型、弹匣、每轮耗弹、射程、视野、掩体使用、站位、体型、攻击属性、装甲、前后排和费用恢复力。原表无可靠的普通弹道飞行速度，不能由射程或弹匣推断实际命中帧。
- `warnings` 列出回退与矛盾配置。`breakdown` 仅在 explain 输出。每项的 `initial/star/talent/weapon/bond/alts/fixed` 分别记录等级插值、升星后数值、能力解放增量、专武、自身羁绊、其他换装羁绊及装备和爱用品定值。`rate` 为装备万分比增量，`flat/total` 为手填覆盖前的计算定值和面板，`override/before/actual` 为手填输入、最终定值和最终显示面板。

## 核对结果

以下数字来自旧录像的逐项读数。普通装备均按该阶满级计算，未读到个人面板的借入学生不进入分母。直接复算时不输入任何换装羁绊，也不使用手填面板覆盖。

|录像|直接吻合|独立检查|
|---|---:|---|
|[上神 Hestia](https://www.bilibili.com/video/BV1Vu4y167GG/?t=113)|6 / 6|六人攻击，未花 5,418，后援攻击支援 765。|
|[恋结御伽](https://www.bilibili.com/video/BV1pF411S7v1/)|24 / 24|六人各四项，未花 5,565，后援攻击支援 694。|
|[夜明绘师](https://www.bilibili.com/video/BV1VF411S7ZT/?t=116)|18 / 20|茜的体力少 84、攻击少 57。固定其他输入时，兔女郎茜羁绊 12 可同时解释两项。|
|[佑米子](https://www.bilibili.com/video/BV1qk4y1F7G4/?t=2)|18 / 20|茜的体力少 210、攻击少 83。相同方法反推兔女郎茜羁绊 15。|
|[踏雪](https://www.bilibili.com/video/BV16zwne9En4/?p=1&t=75)|4 / 5|茜的攻击在 1,956.5 边界。模型为 1,957，实读 1,956，保留此差异。|

合计直接吻合 70 / 75。两组兔女郎羁绊仅为限定条件下的推算，录像没有展示该值。若只允许兔女郎茜一套换装并在 1 至 50 级间枚举，这两组输入各有一个同时吻合体力、攻击、防御和治疗的解。加入这两项假设后为 74 / 75。录像覆盖的是上述学生和练度。全 286 人的自动检查只验证数据、增长和输出约束。

剩下的 1 点差异可以做单精度对照。`explain` 中的 `float32Total` 将装备倍率及乘积分别转换为 Float32，再四舍五入。踏雪的茜为 1,505 × 1.3，单精度乘积约为 1,956.499878，结果为 1,956。上神的日鞠同为 30% 装备加成，3,425 × 1.3 的单精度乘积仍为 4,452.5，结果为 4,453。这个对照只改变上述 75 项中的一项。现有资料无法证明游戏采用此精度，默认面板和战斗计算都不使用这个对照值。

## 算法依据与已知误差

1. 依据 [Schale DB 早期等级表和面板算法](https://github.com/SchaleDB/SchaleDB/blob/98fc5f8a15e20e90a3ceec33aeb23195e3d6dcb9/js/common.js) 与[归档版本](https://raw.githubusercontent.com/SchaleDB/SchaleDB/master/js/common.js)。用 1 级、100 级两端插值，等级比例按万分位四舍五入。舍入属性后，乘升星累计倍率并向上取整。最后将加法项汇总，合并装备乘数并四舍五入。一般专武同样先量化比例。
2. 能力解放每级按未升星的等级属性乘 0.2%，单独四舍五入后加回。此算法与[日文 Wiki 的白子、星野及泳装小春示例](https://bluearchive.wikiru.jp/?ステータス/戦闘場所評価)吻合。遥香的 90 级五星、体力解放 25 示例存在舍入差。升星和能力解放合计 64,254，示例为 64,253。计入专武、羁绊和 T10 装备后为 111,783，示例为 111,781。尚无该例实拍可定论。
3. `LateBloom` 和 `Premature` 两种非标准成长共 11 把专武。归档算法保留完整比例，30、40、50 级与下列 Wiki 表格一致。60 级有六个数值差 1，统一使用这 11 把的公开 60 级表。其余中间等级使用归档插值并提示。
   - [日奈](https://bluearchive.wikiru.jp/?ヒナ)、[伊织](https://bluearchive.wikiru.jp/?イオリ)、[泉](https://bluearchive.wikiru.jp/?イズミ)、[瞬](https://bluearchive.wikiru.jp/?シュン)、[柚子](https://bluearchive.wikiru.jp/?ユズ)、[莲见](https://bluearchive.wikiru.jp/?ハスミ)
   - [椿](https://bluearchive.wikiru.jp/?ツバキ)、[遥香](https://bluearchive.wikiru.jp/?ハルカ)、[响](https://bluearchive.wikiru.jp/?ヒビキ)、[泳装日富美](https://bluearchive.wikiru.jp/?ヒフミ（水着）)、[喜美](https://bluearchive.wikiru.jp/?ヨシミ)

## 维护与复算

```sh
node test.cjs
python3 build.py --check
python3 audit.py
```

第一条命令只使用本目录的 JS、JSON 与 Node.js 标准库。后两条命令需 Python 3.9 以上标准库、同版本的 [students.json](https://schaledb.com/data/en/students.json) 和 [equipment.json](https://schaledb.com/data/en/equipment.json)。将它们分别命名为 `students.json` 和 `equip.json`，放在 `../research` 或通过 `--source` 指向数据目录。构建脚本校验文件摘要，只保留面板所需数值、标识符及枚举，不引入人物介绍、台词、图像或第三方脚本。

`audit.py` 从原表按每名学生 12 组练度独立用有理数复算，并调用 Node.js 对照本目录程序。默认种子 20261230，共 3,432 组、14 个字段、48,048 次对照。可传入 `--seed` 更换种子。该检查只验证程序是否按输入表和指定算法计算。11 把特殊成长专武的 60 级实表来自 Wiki，不在原始两表的抽查范围内。

`python3 build.py` 会重建按 ID 索引的 `stats.json`，并更新 `stats.js` 两个标记之间的 9 类 90 条满级装备数据。新源文件须人工检查版本及字段后使用 `--allow-update`，同步更新脚本中的摘要、特殊成长表及测试。线上加载仅需 `stats.js` 和 `stats.json`。
