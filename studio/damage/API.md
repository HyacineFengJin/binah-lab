# BADamage 单段演算接口

普通 JS 文件，不依赖其他模块。浏览器挂到 `globalThis.BADamage`，Node 侧可 `require('./damage')`。调用者按时间、目标和通道筛掉已结束或被覆盖的效果。仅传结算时生效且已经按属性相加的数值。单次调用不修改任何面板、HP 或状态。

- `support([后排面板, 后排面板])` → `{attack,hp,def,heal}`。单人取整后求和，不要掺入战斗内被动。仅给前排传此值。
- `maxHP(panel,{a,support})` 和 `attack(panel,{a,support})` → 当前最大体力、攻击力。
- `hpScale(effect.TargetHpRateModifier, currentHP, maxHP)` → 倍率，未配置时返回 1。每个伤害判定前重新取血。
- `hit(attacker, defender, opt)` → 一段的详细数值，默认按期望估算。
- `heal(caster, target, opt)` 和 `shield(caster, target, opt)` → 治疗量或护盾量的非负整数。治疗上限、叠盾和时效在外层处理。
- `typeRate(bullet,armor)` → 不含特效的基础克制倍率。

`attacker`、`defender` 可为 BAStats.calc 结果或 boss。二者缺少 level 时不做等级补正，缺少地形时取中立。面板优先提供 baseAttack/baseDef/baseHeal/baseHP 及 gearAttack/gearDef/gearHeal/gearHP。gear 增量用小数，暴伤和暴伤抵抗、enhance 用万分数。

## 参数 opt

|键|用法|
|---|---|
|a / d|攻方 / 守方已生效的数值字典，按 SchaleDB 原始键名和单位，如 `{AttackPower_Coefficient:10503, CriticalDamageRate_Base:1000, StabilityRate_Coefficient:-5000}` 和 `{DefensePower_Coefficient:-7264}`。DamagedRatio2_Coefficient 正数减伤、负数易伤。|
|support / targetSupport|攻方 / 守方吃到的后排支援，缺省为零。治疗、护盾时 a 代表施术者，d 代表目标。|
|scale|技能倍率。传 Scale[技能等级-1] / 10000，例如未花 EX5 传 15.4036。|
|weight|**单段分配倍率，和 scale 分开**。例如未花第 1 段 0.05，第 11 段 0.5，缺省 1。|
|hpScale / extra|血量补正与额外独立倍率，缺省均为 1。extra 仅供自定义情景。|
|source|技能来源 `'aa' / 'ex' / 'ns' / 'ss' / 'dot'`。默认 'aa'。|
|sourceStat|默认攻击。若传 'DefensePower' 改按防御。|
|terrain|地图 `'indoor' / 'outdoor' / 'urban'`，也可直接传地形倍率。|
|bullet|适用的攻击属性，默认读面板 bullet。|
|crit|传 `'always' / 'never' / 'normal'`，兼容 SchaleDB 的 `'Always' / 'Never' / 'Check'`。|
|sureHit / applyStability|前者传 true 跳过命中判定，后者传 false 跳过稳定浮动。|
|ignoreDef|忽略防御的比例，0~1。SchaleDB 中 IgnoreDef 是剩余比例，有该项时传 1 − IgnoreDef[等级-1] / 10000。|
|mode / rng|`'expected'` 估算期望，不消耗随机数。`'sample'` 做命中、会心、稳定三次随机抽取，请提供返回 [0,1) 的无参数 rng。|
|detail|可传 false 跳过只用于展示的运算，不改变 damage 或随机数序列。|

## hit 返回字段

- damage 为单段原伤整数，未扣目标盾、剩余 HP 或伤害上限。raw 为期望浮点或抽样时的伤害值。hit、crit 为命中概率与命中后的会心概率。sample 时另有 landed、critical、roll。
- atk 为技能换算使用的战斗内属性整数，def 为有效防御，pen 为定值穿透。level、type、terrain、amp、received、skill、cm、low 分别为等级、含特效属性、地形、增减伤两个乘区、技能类别、暴击倍率和稳定下限。各倍率均用小数。
- min、max 为命中时整数范围。未命中单独记为 0。detail=false 时可省略 min、max 等展示字段。
