# 排轴台开发说明

[使用指南](../README.md) · [命中记录与误差](combat/VALIDATION.md) · [搜索基准](strategy/README.md) · [方案交换格式](sharing/README.md)

## 从一条操作到整场结算

`manifest.json` 列出打包顺序。`bundle.py` 仅展开本地白名单，浏览器、离线文件和 Node 测试共用同一套 JS。`node.cjs` 提供无浏览器入口。以下脚本可在项目根目录运行。

```js
const data = require('./studio/node.cjs')
const p = BALab.example('mika')
const {replay,battle,iterations} = BALab.run(p, data)
console.table(replay.rows.map(({i,t,actor,cost,before,after,nextReady}) =>
  ({step:i+1,t,actor,cost,before,after,nextReady})))
console.log({kill:battle.kill,goalHP:battle.goalHP,iterations})
```

| 部分 | 输入与实际责任 |
| --- | --- |
| [名录](catalog/README.md)和[面板](stats/README.md) | 形态、站位、成长、装备、爱用品、羁绊与手填数值。 |
| [导入](imports/README.md)、[文字轴](notation/README.md)、[编队](draft/README.md) | 外部文本、表格和 JSON 进入标准方案。选人考虑持有范围、位置锁定和借人限制。 |
| [费用表](rules/README.md)、[出牌引擎](engine.js)、[特殊牌面](chaincards/README.md) | 回费、费用事件、手牌和备牌。多段形态、复制、特殊抽牌按各自规则更新。 |
| [技能表](skills/README.md)、[动作](action/action.js)和[伤害](damage/API.md) | 各技能等级、动作中断和发射与命中时刻、单段倍率与取整。存在数据字段不代表对应事件均已实现。 |
| [关卡](raids/README.md)、[首领](boss/API.md)和[敌方动作](enemy/README.md) | 选择面板、阶段切换、状态机、定时事件和攻击校准。逐关证据与缺口见[机制来源](boss/SOURCES.md)。 |
| [战斗](combat/API.md)与[整场回放](lab.js) | 运行事件序列，统计每名学生的伤害、血量、受控区间、退场时刻、技能覆盖、击杀和未击杀余血。 |
| [策略](strategy/README.md)与[候选复核](solver.js) | 基于模拟反馈搜索出牌、指向与时机，再用完整回放复核候选，使用新种子比较抽样结果。 |
| [录像读数](evidence.js)、[图标](avatars/README.md)、[导出](poster/README.md) | 检查已知录像、识别学生、绘制轴表与导出。原始观测只随界面加载，未放入搜索线程。 |

### 出牌和受控

数组槽位 `0…3` 为前排，`4…5` 为后援。`deck` 前三名为起手，余下为补牌顺序。`actor` 是施放者，`source` 可指定复制牌的来源。`time` 是开战后允许施放的最早秒数，`wait` 是和上一步的最小间隔，`minCost` 是要求的余额。实际施放取同时满足这些条件、手牌、回费、动作锁与控制的最早刻度。手填目标已退场时会报错，自动选人会跳过已退场者。

`gap` 表示两次操作的最短间隔，`refill` 表示同槽新卡可用的等待，两者分别约束。按 30 刻/秒向上排程，不把能辨认新卡的首帧等同于可用时刻。起手及循环参考[日服 Wiki 技能](https://bluearchive.wikiru.jp/?スキル)和[常见问题](https://bluearchive.wikiru.jp/?よくある質問)。[费用说明](https://news.17173.com/z/blda/content/04212023/183526261.shtml)与[回费测试](https://gall.dcinside.com/mgallery/board/view/?id=projectmx&no=3308455)支持按在场成员调整贡献。退场时移牌及同刻结算顺序仍是[待验证假设](special/death.md)。

`BALab.run` 把战斗产生的受控与退场返回给费用引擎，重复结算直至两个时间表一致。遇到循环或 12 次仍不一致会标记无效。手填全队每秒回费时固定为输入值。格武拉按[关卡技能数据](https://schaledb.com/data/en/raids.json)对前排回费力增加 25%，供热器与低温症需要额外校准。噩梦快车按[第 94 期记录](https://note.com/hikari_archive/n/necd5cc6d8245)和[核心战说明](https://note.com/nurumayu_ryota/n/n8cf99b5f6cb0)从市街地核心段开始。预设保留原关卡地形，内置机制打开时核心段覆盖地形。

### 模拟结果的适用范围

`battle.kill` 是首次 HP 清空的秒数，未击杀为 `null`。期望模式逐段使用平均伤害，受到过杀、转场、蓄积等非线性影响。其击杀时刻通常与多次随机试验的平均击杀时间不同。`plan.goal` 单独指定统计截止秒，`duration` 是整场时限。额外验证对同一候选列表使用相同的种子序列。即使复用种子，不同出牌序列也可能改变随机数的消耗顺序。95% Wilson 区间只反映有限次抽样误差。模型偏差、筛选候选造成的偏差及实战手速均未包含在区间内。

`BAEvidence` 区分观测血量下的逐段伤害范围和从开场自行累计的模拟血线。7 局中未花 EX 共 242 个命中窗，238 个落入窗口，另外 4 个相差一刻。209 个可拆分伤害中 204 个落入计算范围，另有 33 个混合窗。整数费用核对 422/424，可读卡位 168/168。部分读数用于选择扣费时点和初始牌序，不能当作盲测。可检查[逐段记录](../逐段核对.md)和[战斗层复核](combat/VALIDATION.md)。

## 复算与回归

在项目根目录执行。`check.cjs` 逐套串行，`--verbose` 显示各项原始输出。`--browser` 额外要求 `playwright-core` 和 Chromium。可通过 `CHROMIUM_PATH` 指定浏览器路径，默认 `/usr/bin/chromium`。浏览器检查使用本机环回地址、生产 CSP 与空白配置，输出在 `ui-checks/` 和各模块的 `previews/`。

```sh
python3 -B studio/bundle.py
python3 -B site.py --zip
node studio/check.cjs
node studio/compare.cjs
BA_BUDGET=240 BA_TRIALS=32 node studio/compare.cjs --all
npm install --no-save --package-lock=false playwright-core
node studio/check.cjs --browser
```

`compare.cjs` 默认用夜明示例，在三种目标与三个操作间隔下逐个搜索。种子 39，固定原始牌序，保留 0 步，每次预算 1200，额外复核每条轴 512 次。网页复核从 `BASolver.seedAt(39, 900000)` 开始。`strategy/benchmark.cjs` 对照不同策略并使用独立的抽样批次，比较通过次数时请核对种子与设置。`--all` 切换到五份示例，统一用 0.2 秒操作间隔。

更新数据时请按各模块的来源与生成说明准备快照。仓库仅随附离线运行和验证需要的整理后数据。`site.py` 限定了生产目录可写文件，包含首页、历史比纳页、404 与响应头。`public/index.html` 与离线 `BATimeline.html` 可以逐字节比较。变更后要同时更新构建产物。
