# 首领事件与战斗接口

关卡由 `plan.boss` 快照决定。可先选预置，再加入实战观察到的事件。全部时间使用**经过秒**。例如限时 180 秒，倒计时 02:10 时命中，应填 50。技能的扣费、命中和机制触发是不同的时点。

## 用事件描述实战

`boss.events` 最多 80 条。每条用 `time` 指定时间，`kind` 指定种类，`label` 可填写备注。时间相同则按输入顺序执行。持续效果从开始时刻生效，到期时刻已失效。

| kind | value | duration | 说明 |
| --- | --- | --- | --- |
| attack | 单次固定扣血 | 忽略 | target 为前排 0 至 3，省略则全前排。由战斗层扣盾、扣血、判断退场 |
| stun | 备用时长 | 眩晕秒数 | 目标可指定 0 至 5，省略则全前排。同一人的多次眩晕取最晚结束时刻 |
| shield | 首领额外护盾量 | 存续秒数 | 时间 0 表示直到耗尽，多个盾按获得顺序消耗，单独到期 |
| defense | 防御绝对值 | 持续秒数 | 后加的覆盖先加的，到期时恢复仍有效的旧值或当前阶段面板 |
| vulnerable | 独立倍率 | 持续秒数 | 增伤 20% 填 1.2。多个自定义倍率相乘 |
| invulnerable | 忽略 | 持续秒数 | 无敌期间不扣血、不扣盾、不累计虚弱 |
| groggy | 额外虚弱量 | 忽略 | 用于已有实测点数的机制，达到阈值打断攻击、眩晕事件 |
| cc | 原始控制秒数 | 忽略 | 霍德、若藻或高难度回转战士，power 默认 100，resist 默认取关卡 ccRes 或 100。勿与已由技能结算的同一次控制重复填写 |
| wave | 本次完成的数量，默认 1 | 仅五层分析需要 | 根据当前关卡解释，详见下表 |
| relic | 绿灯收到的原始治疗量 | 忽略 | 希罗尼穆斯，内部结算灯的减疗。灯的治疗需手工标记 |
| reflect | 忽略 | 忽略 | 白黑反弹成功时点。所有难度增加虚弱，INSANE 起另有易伤 |

### 关卡实测标记

以下均使用 `kind: "wave"`，编辑器中的名称为“清理波次”。多个目标可在同一时刻合并为一个数量。用经过秒填写**效果确实生效**的时点。若同刻击穿前一条血条，关卡标记先于学生命中，会按前一阶段处理。

| 首领及阶段 | 标记时机 | value |
| --- | --- | --- |
| 切赛德本体 | 小怪清完 | 本次完成波数，每波 25% 虚弱 |
| 霍德本体 | 侵蚀塔被摧毁 | 本次摧毁数量，每座 25% 虚弱，另通知敌方动作模块减少半槽 ATG |
| 佩洛洛斯拉 | 吸收小兵 | 本次吸收的已倒地大兵数量，含闪光个体 |
| 格里高利 | 圣歌队成员倒地 | 本次倒地人数，每人 5% 虚弱 |
| 格兹二阶段 | 首次分身后再度分身 | 填 1，清除普通减益。首次分身由转场自动处理 |
| 回转战队机甲 | 盘子盾实际开启 | 填 1。生效后由 EX 段数自动破盾。普通盾仍用 shield 指定吸收值 |
| Yesod 本体 | 五层分析生效 | 填 5，另填实测 duration 秒。导入示例见下文 |
| Yesod 右手 | 击破基础之柱 | 本次击破根数，每轮最多两根 |
| 油桶蟹前半 | 双钳或船体破坏 | 本次破坏部件数，三个部件全破才触发增伤 |
| 噩梦快车核心 | 便当无人机被击破 | 填 1，使存活前排回复满血。30 秒内重复标记无效 |

例如 Yesod 本体在经过 21.4 秒时刚好生效五层分析，33.7 秒失效，可在关卡 JSON 的 `boss.events` 中加入 `{"time":21.4,"kind":"wave","value":5,"duration":12.3}`。上述秒数仅示范换算。缺少生效时间、提前被打断或还没有触发机制时，请根据实际战况调整标记。固定时间标记无法随换队或改变出牌时机自动移动。

`boss.phases` 最多 10 条，按剩余血量 `hp` 从高到低触发。命中后达到或低于血线，等待 `warn` 秒，再进入 `move` 秒的转场。转场结束时应用新面板。未填的属性沿用上一阶段，显式的 0 保留。可变属性有 `def`、`attack`、`evade`、`critRes`、`critDmgRes`、`damagedRatio`、`groggy` 和 `groggyTime`。时间为 0 表示这一步不占时。自定义首领明确写 `mechanic: "custom"`。

例如，一次原定 18 秒扫射的自定义首领，可以用下面的配置试验提前虚弱能否打断它。若在 16 秒提高输出打满虚弱，则 18 秒那次攻势取消。18 秒才命中会晚于首领动作。

```json
{
  "stage": "打断练习",
  "duration": 90,
  "terrain": "outdoor",
  "difficulty": "自定义",
  "boss": {
    "id": "custom", "name": "训练目标", "mechanic": "custom",
    "hp": 2000000, "level": 80, "armor": "HeavyArmor", "bullet": "Pierce",
    "attack": 0, "def": 500, "evade": 0, "critRes": 100, "critDmgRes": 5000,
    "groggy": 500000, "groggyTime": 5,
    "phases": [{"hp": 800000, "warn": 1, "move": 2, "def": 750}],
    "events": [
      {"time": 18, "kind": "attack", "value": 15000, "label": "扫射"},
      {"time": 23, "kind": "shield", "value": 90000, "duration": 5},
      {"time": 31, "kind": "vulnerable", "value": 1.2, "duration": 10}
    ]
  }
}
```

## 调用约定

`BABoss.describe(mechanic)` 给关卡编辑器返回 `{coverage,summary,wave}`。coverage 分 partial、custom 与 attributes 三种。summary 是中文机制与边界说明。wave 为 null 时没有清场类事件。否则可用 wave.label 显示该关的事件名称，wave.value 为数量栏标题，若为 null 固定填 1。wave.timed 为真时另显示可选持续秒数，用于 Yesod 本体的五层分析。

`BABoss.create(plan, data=BAData, options={})` 返回独立实例，不改写 plan 和 data。构造后先 `advance(0)`，之后按非递减时间调用。关闭 `options.detail` 仅关闭 emit。状态对象是同一份实时视图，需要保留快照时自行复制。调用方应把每条关卡事件的时点放入战斗日历，确保受击和眩晕触发的行动按时进入队列。

战斗层传入独立于队伍配置的临时对象 `options={detail,emit,onAttack,stats,skills,states,values,support,mode,rng}`。其中 `states` 为当前生命、护盾、退场等状态，`values` 包含六名学生和首领共七个临时属性字典。两者由战斗层与机制共用，每次试算都需新建。格武拉、白黑、格兹与 Yesod 写入临时属性。便当无人机直接更新存活前排生命值，不触发学生的受治疗被动。

- `boss.advance(t)` 和 `boss.state` 给出 `{t,hp,maxHp,unit,unitHP,unitMaxHP,def,attack,level,armor,bullet,evade,critRes,critDmgRes,shield,invulnerable,moving,blockStrikerEX,multiplier,bossRatio,phase,groggy,groggyMax,groggyTime,groggyUntil,stunUntil,stuns,cc,ccMax,healMultiplier,immuneVulnerability,forceCrit,countDebuffs,...}`。phase 和 unit 从 1 起。hp 是关卡总剩余血，unitHP 是当前目标剩余血。按目标体力比例的技能读取 unitHP / unitMaxHP。当 unit 改变，清除仅属于上一个目标的减益。
- `stuns` 存每个队员的眩晕结束秒，初始为 0。stunUntil 是六人中最大的结束秒。healMultiplier 乘学生收到的治疗量。传入 values 时，减疗写入 HealEffectivenessRate_Coefficient，healMultiplier 保持 1。noAllyHealing 禁止他人治疗。immuneVulnerability 为真时跳过学生施加的易伤。forceCrit 只作用于本来允许暴击的攻击段，forceStrikerCrit 只作用于前排。blockStrikerEX 时阻止前排起手。
- `terrain` 在噩梦快车核心阶段覆盖开场地形。`exTaken` 交给单段伤害模块处理 EX 减伤。cleanseSerial 变化时清除普通减益，keepAccumulationOnCleanse 为真时保留蓄积标记。不同目标之间不保留蓄积。
- `boss.nextTime()` 返回下一次需要战斗层对齐的动态时点，否则为 Infinity。该接口补充固定配置的时点。已加载 BAEnemy 时会调用 `BAEnemy.create(plan,data,options)`，并同步 depart、arrive、groggy、recover、hodCC、hodHalf 等信号。首领动作不能把下一触发点留在同一秒，否则抛出异常，避免日历死循环。内置循环事件按关卡时限停止，最长 1800 秒。
- `boss.hit(t,raw,{actor,studentId,bullet,kind,start,groggy,bossScaled,weak}={})` 接受攻击段并返回 `{damage,absorbed,hp,blocked}`。damage 是实际掉血，blocked 是布尔值。传入攻击属性 bullet、起手秒 start、学生 ID 和攻击类别以识别虚弱、旧目标与跨场 EX。weak 标识弱点追击，排除机甲破盾计数。groggy 显式覆盖该段虚弱量。直接传普通伤害时内部会应用首领倍率。若用 `BADamage.hit(attacker,boss.state,opt)`，必须传其 `bossScaled` 返回值，避免重复乘首领倍率。`bossRatio` 是万分倍率，`multiplier` 是对应小数。储存伤害的释放段用 `kind: "release"`。
- `boss.cc(t,duration,power=100,resist=boss.ccRes??100)` 提交一次控制。power 是施加方控制强化力，resist 是目标抵抗力。`boss.debuffs(t,count)` 在 countDebuffs 为真时，于单段伤害运算前同步去重过的学生减益条目数。格里高利自减攻由内部补算。
- `onAttack({t,kind:'attack',actor:-1,target,damage,label,ignoreShield})` 每个被击前排回调一次，战斗层负责过滤空位以及处理退场和护盾。即使关闭 detail 仍执行回调。emit 传出 `{t,kind,actor:-1,target:-1,label,hp,...}`，可能包含 phase、groggy、interrupt、boss、shield、cc、stun。攻击事件由 onAttack 单独记账。
- 事件顺序依次是到期、虚弱恢复、转场、关卡动作、学生动作。学生攻击触发的即时阶段变化对下一段生效。虚弱期间的固定攻击或眩晕直接取消。单独配置的无敌不会让首领停止攻击。
- `plan.autoBoss === false` 关闭内置专属规则。显式的面板、阶段、通用事件与虚弱阈值继续有效。`boss.warnings` 在结束后读取。各首领的覆盖边界见 [机制依据](SOURCES.md)。

## 验证

在此目录运行 `node --test test.cjs`。默认查找相邻模块的关卡 JSON 与单段演算 JS。文件被移动后可用环境变量 BA_RAIDS 和 BA_DAMAGE 指定路径。缺少依赖时只跳过相关联调项，检查测试摘要中的跳过数。

另可运行 `node verify-sources.cjs /path/to/SchaleDB/data/en`，使用同一版的英文 raids.json 和 enemies.json 核对 209 项技能参数、状态转换与面板数值。该脚本仅读取本地数据。自动测试验证程序规则和状态机一致性，游戏内误差仍需要同服同版本实战录像校准。
