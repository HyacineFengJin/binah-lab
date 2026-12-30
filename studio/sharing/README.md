# 分享排轴

把整条网址复制给朋友，保留 `#p=` 后面的全部内容。链接内含分享当时的队伍、练度、牌序、步骤、备注和已填写的首领快照。之后修改本机方案，发出去的链接也不会变化。

**拿到链接的人都能读取内容。** 分享前请检查备注。模块无需账号，不上传数据，也不访问页面、剪贴板或浏览器存储。聊天软件有时会截断长链接。遇到链接不完整、浏览器无法解压或超出上限时，可以改用 JSON 文件。

## 接入

把 `sharing.js` 作为普通脚本加载即可使用 `BAShare`。Node.js 也支持 `require('./sharing.js')`。调用方负责读取地址和复制操作。

```js
const plan = BAShare.clean({
  stage: '比纳', difficulty: 'INSANE', duration: 180,
  boss: { id: 'binah-insane-outdoor' },
  team: [{ id: 10059 }, null, null, null, { id: -1, name: '测试后援', slot: 'special', cost: 0 }],
  steps: [{ actor: 4, target: 0, time: 0, cost: 0, note: '开场测试' }]
})
const hash = await BAShare.encode(plan)
const link = location.origin + location.pathname + hash
const preview = await BAShare.decode(hash)
```

- `clean(plan)` 同步校验，按允许字段新建独立对象。错误消息带具体字段和位置，可直接向用户展示。JSON 文件应先检查大小，再解析并调用此函数。
- `encode(plan)` 先校验，异步返回以 `#p=` 开头的字符串。
- `decode(hash)` 接受地址片段或包含片段的 HTTP(S) 网址。仅解析片段，解码后再次执行完整校验。接口返回独立方案，页面宜先显示只读预览，用户选择导入后再保存副本。
- 姓名、标题与备注按纯文本保存。显示用户输入时使用 `textContent` 或等效转义。不要把内容直接拼入 HTML。

## 兼容与边界

方案版本为数字 `1`，允许旧草稿省略版本。必须提供 `team` 和 `steps` 两个数组。组装关卡时只取 `stage`、`difficulty`、`duration`、`terrain` 和 `boss`，关卡目录中的 `version` 另有含义。

- 队伍不足六槽时在末尾补空位。缺少牌序时按上场顺序补齐，也兼容只保存三张起手的旧表。学生编号须为非零安全整数。负编号可手填名字、位置、费用与回费力，缺失时依次按槽位命名、槽位推断、3 费及 700 回费力补齐。
- 保留装备、潜能、借人、掩体、专武星级和多版本羁绊，也保留技能的第二目标、副本卡来源、技能形态和锁定。空选项可省略，显式的 `0` 和 `false` 均保留。记录顺序不变，时间采用经过秒，不额外取整。
- 额外起始费用、最低等费和本次实付可填 0 到 11，含小数。学生基础费用保持 0 到 10。实际费用上限由费用引擎按编队计算，改换后援后请重新回放。
- 战斗长度限 30 到 1800 秒，最多 240 步、10 次转场、80 个首领事件和 80 条敌方动作。标题、关卡、难度、单步备注和总备注分别限 60、40、20、160 和 1000 个 Unicode 码点。校验只处理格式与边界，出牌是否合法由回放检查。
- 支持 Binah Lab 旧版 `binah-lab-4` JSON 的六种队伍组合。迁移牌序、循环、目标、出牌条件、已知面板与关卡。固定停火段转为无敌事件，血线估算保留等待和移动时间。旧版专属分段、支援与普攻等校准参数无法一一迁移，导入后会在总备注中提示。请保留原文件。

## 录入敌方动作

已确定扣血量的手动事件写入 `boss.events`。需按敌方技能与学生面板计算的实测命中记录写入 `boss.enemyActions`，使用经过秒。二者可同时保存。下例是格式演示，时间和目标为合成输入。若只填写首领编号，重新打开时会依赖学生与关卡目录的当前版本。保存自定义机制时请带上首领快照、机制名和实际难度。

```js
const selectedRaid = BAData.raids.find(({ boss }) => boss.id === 'binah-insane-outdoor')
const p = BAShare.clean({
  ...plan,
  boss: {
    ...selectedRaid.boss,
    enemyActions: [
      { kind: 'laser', start: 7.5, time: 9, phase: 1, targets: [0] },
      { kind: 'missile', time: 16, targets: [0] }
    ]
  }
})
const json = JSON.stringify(p, null, 2)
const restored = BAShare.clean(JSON.parse(json))
```

这里的 `selectedRaid` 为现版比纳 INSANE。导弹的目标数组按距离从近到远保存。每次至多四个目标，下标 0 至 3 且不能重复。白黑部分攻击的倍率写入 `scale`，激光火场停留秒数写入 `stay`，霍德荣光的 11 个实测命中时刻写入 `ticks`。校验会标明错误行号。保存时只保留观测字段，不存运行时展开的火场与激光事件。

首领快照另支持体型、掩体、控制抵抗、转场后的装甲与攻击类型。前排修正 `boss.studentDebuffs` 仅允许 `StabilityRate_Coefficient` 和 `AccuracyPoint_Coefficient`，均为 −10000 至 10000 的整数。历史比纳关闭风沙时显式保存空对象 `{}`，省略该字段会使用相应版本的默认规则。

## 传输格式

`#p=1u` 后是无填充 Base64URL 编码的 UTF-8 紧凑 JSON，`#p=1z` 额外使用浏览器原生 `deflate` 压缩。原文不足 256 字节、压缩无收益或当前环境缺少压缩接口时使用原文。片段最多 65,536 个字符，解压过程按块限制输出，原始 JSON 最多 262,144 字节。

紧凑数据依次存放六个队员、牌序字符串、步骤和方案选填字段。只有默认属性时，队员和步骤分别简写为学生编号、施放者下标。其他属性按位掩码和固定字段顺序存储。维护时保留 V1 的字段位置与默认值，新增可选字段追加到末尾，改变已有含义需另起版本。旧版无法识别的掩码会被拒绝。

旧链接的版本号和掩码布局未改动，新增的敌方动作与转场属性保存在原首领快照内。链接长短取决于备注、标识和配置。测试中的 240 步、六人、80 个事件和 80 条敌方动作合计 48,535 个 JSON 字节，在 Node.js 26 本机压缩为约 7 千个片段字符。部分聊天软件可能截断。若超出限制，编码器会明确报错，保留原方案供另存 JSON。

## 验证

使用 Node.js 20 或更新版本，在本目录运行首条命令。集成检查可在组装后的工作台目录下运行第二条，路径以本模块目录为基准。

```sh
node --test test.cjs
BA_ENGINE=../engine.js BA_RULES=../rules/rules.json BA_ENEMY=../enemy/enemy.js \
  BA_IMPORT=../imports/imports.js BA_COMBAT_FIXTURE=../combat/fixture.cjs \
  node test.cjs ../catalog/catalog.json ../raids/raids.json
```

集成检查遍历学生和关卡，核对三种费用上限下 240 步的扣费与补牌，比较独立校验与敌方模块，并逐项比较分享前后的战斗事件。格式和测试依据见[来源与兼容记录](SOURCES.md)。
