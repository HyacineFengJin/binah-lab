# 角色练度与关卡导入

先把[六人练度](examples/team.txt)粘进角色导入框，检查学生名和面板。再选关卡，或导入[自定义训练场](examples/encounter.json)。这两份样例用于演示录入格式，训练场的数值与时间均为自拟。

## 从一行练度开始

```text
未花 85 专三50 羁绊50 T777 5MMM 5669
```

这行选中普通未花，等级 85，角色五星，专武三星 50 级，羁绊 50，三件装备均为 T7。技能顺序为 EX、普通、强化、子技能，每个 `M` 表示该技能满级，`5MMM` 等于 `5/10/10/10`。末尾的 5669 直接覆盖面板攻击。需要按练度计算攻击时，去掉末尾的 5669。

- 每行一位学生。可写 `米卡`、`Mika`、`10059` 等学生表中收录的名字、昵称或 ID。数字昵称也能识别，例如 `168` 对应伊吕波。编号前加 `#` 强制按 ID 查找。换装另写全名。只写“临战星野”有两个候选，写“盾叔”或“炮叔”即可明确形态。
- 专武可写 `专二40`、`UE40`、`专二`。只写星级时按本档上限填入并提示。低于五星的学生不带专武。
- 装备可写 `T777`、`T10/9/9`。两位数阶数建议用斜线，避免组合有歧义。只记录阶数，模拟按该阶满级计算。
- 数字技能码可写 `5777`。没有填写技能时，首位为 1 至 5 的四位裸数字优先作为技能码并提示。用 `ATK5669` 可明确指定面板攻击。
- 还可写 `爱用品2`、`潜能0/25/0`、`HP32000`、`DEF220`、`HEAL5000`、`借用`。潜能顺序是体力、攻击、治愈。
- 空缺项默认 85 级、五星、专武 50、羁绊 20、装备 T7/T7/T7、技能 5/10/10/10，爱用品 0。缺少练度时先核对提示。角色表允许超过六人，重复 ID 会报错。

## 从 Excel 或 JSON 导入

复制含表头的区域，直接粘贴制表符分隔的内容。也可导入 UTF-8 CSV。下列两种表头分别使用整组数据和独立列，任选一种。

```csv
名字,等级,星级,专武星级,专武等级,羁绊,装备,技能,攻击
未花,85,5,3,50,50,T777,5MMM,5669
```

```csv
Name,Level,Stars,UE Stars,UE Level,Bond,Gear1,Gear2,Gear3,EX,Basic,Passive,Sub,ATK
Mika,85,5,3,50,50,7,7,7,5,10,10,10,5669
```

[完整 CSV](examples/team.csv) 与 [JSON](examples/team.json) 是同一队。JSON 支持角色对象、数组、`{"members":[...]}`、`{"students":[...]}`、`{"roster":[...]}` 和方案里的 `team`。导入角色会跳过队伍空槽。要恢复原始槽位、起手牌和出牌步骤，请使用完整方案导入。

| 字段 | 含义和输入范围 |
| --- | --- |
| `id`、`name`、`slot` | 正 ID 须能在学生表中找到。自定义学生用负 ID，另填名称和 `striker` 或 `special` |
| `level`、`stars`、`bond` | 等级 1 至 100，星级 1 至 5，羁绊 1 至 100 |
| `weaponStars`、`weapon` | 专武星级 0 至 4，等级 0 至 60。各星上限 0、30、40、50、60 |
| `ex`、`ns`、`ps`、`ss` | EX 1 至 5，其余三项 1 至 10 |
| `gear`、`item`、`potential` | 三项装备阶数 0 至 12，爱用品 0 至 2，三项潜能各 0 至 25 |
| `attack`、`hp`、`def`、`heal` | 可选面板覆盖值。攻击和体力须为正整数，防御和治愈可填 0 |
| `altBond`、`altBonds` | 前者只用于第一位换装，后者按学生 ID 逐个指定，例如 `{"10122":20}` |
| `cost`、`regen`、`borrowed` | 费用 0 至 10，回费力 0 至 100000，借用标记用布尔值 |
| `cover` | 当前是否使用掩体，用布尔值 |

以上为文件格式可接受范围。实际参与计算的装备、星级、羁绊与潜能还取决于角色资料和解锁条件，请看面板中的提示。

### 已核对的社区工具格式

- [Justin163 Resource Planner](https://justin163.com/planner/) 的版本 2 导出。读取 `characters[].current`，忽略培养目标 `target`、资源和账号信息。明确标注 `eleph.unlocked=false` 的记录会跳过。也可读取旧版扁平练度字段。参见[公开转换器中的字段映射](https://github.com/FleetingComet/Blue-Archive-Resource-Scanner/blob/main/tools/justin_planner.py)与[手写的最小样例](examples/planner.json)。
- [Schale DB](https://schaledb.com/) 的数字 ID 集合 JSON 或其 UTF-8 Base64 文本。角色星级、等级用 `s`、`l`，专武星级、等级用 `ws`、`wl`，装备和爱用品用 `e1` 至 `e4`，羁绊用 `b`，四个技能用 `s1` 至 `s4`，潜能用 `pm`、`pa`、`ph`。参见[公开转换器中的集合格式](https://github.com/FleetingComet/Blue-Archive-Resource-Scanner/blob/main/tools/schaledb.py)与[手写集合样例](examples/collection.json)。

导入以上两种角色库时，如果站内有对应换装关系，程序会把同一份文件里的其他换装羁绊关联到 `altBonds`，并在预览中提示。普通文本、CSV 和自定义 JSON 按显式填写的数据处理。装备强化进度、锁定状态和培养目标不会转入战斗。示例按公开字段手工构造，不能保证兼容所有站点分支和未来版本。

## 导入关卡

已有内置关卡时，可直接写 `{"boss":{"id":"binah-insane-outdoor"}}`。也可指定关卡名、难度、地形，若匹配多个版本会列出 ID，避免混淆历史数据。自定义关卡可从下面这份最小示例开始。

```json
{
  "stage": "训练场",
  "duration": 180,
  "terrain": "outdoor",
  "difficulty": "自定义",
  "boss": {
    "id": "custom", "name": "训练靶", "hp": 7000000, "level": 80,
    "def": 5000, "armor": "HeavyArmor", "bullet": "Pierce",
    "events": [
      {"time": 12, "kind": "attack", "value": 3000, "target": 0}
    ],
    "phases": [
      {"hp": 3500000, "warn": 1.5, "move": 3, "def": 2800}
    ]
  }
}
```

可传单个对象、数组、`{"stages":[...]}` 或 `{"raids":[...]}`。带 `boss.hp` 的记录视作完整快照。只在缺少该字段时才查找内置关卡。战斗时长为 30 至 1800 秒，地形可填 `outdoor`、`indoor`、`urban`。所有时间均从战斗开始向上计数。例中第 12 秒第一位前排受到一次 3000 点固定扣血。当首领剩余血量达到 350 万，等待 1.5 秒后进入 3 秒转场无敌，结束时防御变成 2800。

- 每个首领最多 10 个转场与 80 个事件。转场按剩余血量从高到低触发。事件按 `time` 升序排列，时间相同则保留填写顺序。
- `attack` 的 `value` 为一次固定扣血，目标槽位 `target` 为 0 至 3。`stun` 的 `duration` 为秒，槽位为 0 至 5。两者省略目标时都作用于全体前排。
- `shield` 为首领增加 `value` 点护盾，省略时长时持续到耗尽。`invulnerable` 为无敌，`defense` 覆盖绝对防御，`vulnerable` 按倍率调整伤害，增加 20% 写 1.2。后三种都需指定正的 `duration`。
- `cc`、`wave`、`relic`、`reflect`、`groggy` 分别标记控制秒数、清场波数、绿灯治疗、反弹、虚弱累积。实际效果取决于首领机制。控制事件的 `power` 和 `resist` 分别为控制强度和抵抗，基准值 100。
- `boss.cover` 表示首领是否使用掩体，`boss.ccRes` 为控制抵抗。体型 `boss.size` 可填 `Small`、`Medium`、`Large`、`XLarge`。
- `critDmgRes`、`damagedRatio` 与前排减益 `studentDebuffs` 的两项 `StabilityRate_Coefficient`、`AccuracyPoint_Coefficient` 使用万分数。自定义训练场的完整结构见[事件与转场示例](examples/encounter.json)。

## 开发与验证

加载 `imports.js` 后直接调用全局 `BAImport`。模块不访问网络、存储或 DOM，不改写传入的目录。Node 可用 `require('./imports.js')`。

| 接口 | 返回值 |
| --- | --- |
| `BAImport.roster(text, data = BAData)` | `{members, errors, warnings}` |
| `BAImport.stage(text, data = BAData)` | `{stages, errors, warnings}` |
| `BAImport.rosterCSV(members, data = BAData)` | 带 UTF-8 BOM 的 CSV 字符串 |
| `BAImport.rosterJSON(members)` | 包含 `members` 的 JSON 字符串 |
| `BAImport.stageJSON(stageOrArray)` | 关卡对象或关卡数组的 JSON 字符串 |

错误和提示均为 `{line,message}`。行号从 1 开始。存在错误时，合法记录仍供预览，应用层应暂停覆盖，等用户修正错误。展示导入的名字和提示请用 `textContent`。每份文件上限为 1048576 个 UTF-16 代码单元和 1000 条记录，重复字段、重复角色及未知 ID 会报错。

在本目录运行 `node --test test.cjs`。基础测试用小型内存目录及本目录示例。若相邻工作目录存在学生表、关卡表、分享和首领模块，还会额外检查全目录往返、方案兼容性与定时事件的实际结算。
