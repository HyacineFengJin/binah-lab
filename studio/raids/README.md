# 总力战关卡表

[raids.json](raids.json) 收录 15 组首领、188 个日版难度与场地组合，以及比纳的 4 个旧版组合。网站可直接离线读取。选择预设时按 `boss.id` 区分场地与版本，用 `aliases` 搜索中文、日文、英文名或玩家简称。只将 `stage`、`difficulty`、`terrain`、`duration` 和 `boss` 复制进方案，保留方案自己的数字版本号。

## 版本与可复核来源

- `version = jp` 对应 [SchaleDB 数据版本](https://schaledb.com/data/config.json) 1798048359，构建时间为 2026 年 12 月 23 日 UTC。关卡、时长、装甲、难度上限与场地来自 [Raid 表](https://schaledb.com/data/en/raids.json)。每项的 `source` 列出按出场顺序选取的 [Enemies 表](https://schaledb.com/data/en/enemies.json) 编号。选用日版基础值，未混入国服字段覆盖。
- 表内地形是关卡允许的地形。一个地形与难度的组合未必在真实赛季出现过。例如噩梦快车的市街地在本快照的日服总力战赛季列表中尚无记录。切赛德与白黑最高为 TORMENT。
- 使用 [国服名称](https://schaledb.com/data/cn/raids.json)、[中文名称](https://schaledb.com/data/zh/raids.json) 与 [日文名称](https://schaledb.com/data/jp/raids.json) 核对关卡身份。四个语言包的地图、时长、难度与敌人编号一致。另逐条比较过 [国服语言包敌人表](https://schaledb.com/data/cn/enemies.json)、[日文敌人表](https://schaledb.com/data/jp/enemies.json) 与英文版，选用的 166 个敌人编号的战斗字段相符。语言与服务器数值版本分开处理。
- `version = legacy` 采用 [SchaleDB 固定历史快照](https://github.com/SchaleDB/SchaleDB/blob/98fc5f8a15e20e90a3ceec33aeb23195e3d6dcb9/data/en/enemies.json) 的 7300500 和 7300600，血量和虚弱值同时匹配当前数据中 `ServerData.Cn` 的覆盖值。旧版 INSANE 的阈值来自[日服总力战第 67 期](https://bluearchive.wikiru.jp/?総力戦/シーズン67)，日版可参照[第 86 期](https://bluearchive.wikiru.jp/?総力戦/シーズン86)。旧市街地暂沿用户外阈值。旧 EXTREME 缺乏足够证据，保留空阶段。
- 难度等级按 [SchaleDB 关卡页](https://schaledb.com/raid/binah) 当期数据逻辑为 17、25、35、50、70、80、90、90。可对照[日文总力战状态表](https://bluearchive.wikiru.jp/?総力戦)与[各关卡等级表](https://www.gacha.gg/blue-archive/bosses)。

| 比纳 | 血量 | 虚弱槽 | 切换阶段时剩余血量 |
| --- | ---: | ---: | --- |
| 日版 INSANE | 7,700,000 | 2,310,000 | 4,620,000 和 1,925,000 |
| 旧版 INSANE | 7,000,000 | 2,100,000 | 4,000,000 和 1,500,000 |
| 日版 EXTREME | 4,500,000 | 1,500,000 | 2,700,000 和 1,125,000 |
| 旧版 EXTREME | 6,000,000 | 2,000,000 | 待核对 |

## 如何处理多目标

下面的血量例子采用 INSANE。表中记录首领的初始属性和血量事件。每关的 `boss.note` 提醒哪些动作还依赖于战斗模块、手动事件或录像校准。

| 关卡 | 血条选择与已知限制 |
| --- | --- |
| [白黑](https://bluearchive.wikiru.jp/?総力戦/シーズン46) | 白 1000 万，黑 1000 万。切换目标时攻击从 5500 变为 13000。 |
| [回转战队](https://bluearchive.wikiru.jp/?総力戦/シーズン70) | 前半五人共享 600 万，以绿战士作为单体受击代表，后半为 1000 万机甲。EXTREME 单个战士表为 400 万，采用赛季记录的共享 500 万，机甲另有 750 万。[大决战第 29 期](https://bluearchive.wikiru.jp/?大決戦/シーズン29)也记录了相同的分段数值。 |
| [气垫船](https://kamigame.jp/bluearchive/page/274256331290980233.html) | 若藻 1250 万加船体 1800 万，导弹和引导装置独立。 |
| [Yesod](https://kamigame.jp/bluearchive/page/392401178752718944.html) | 本体 750 万加右手两轮各 360 万，合计 1470 万。进入右手阶段时防御从 100 变为 5000，灯柱单独处理。 |
| [油桶蟹](https://bluearchive.wikiru.jp/?総力戦/シーズン93) | 仅计总血条 1 亿，余 4500 万转形态，防御从 1200 变为 2000。身体、钳子和桶没有重复相加。暂未套用不同部位的属性伤害修正。 |
| [佩洛洛斯拉](https://schaledb.com/raid/perorodzilla) | INSANE 的两个首领编号对应两个场地，每场只用一个 2200 万本体。室内选 7305600，室外选 7405600。两条记录的血量阈值不同。 |
| 切赛德、霍德、希罗尼穆斯 | 只计核心或本体。杂兵波次、高塔与圣遗物没有并入总血量。 |
| 格兹、格里高利、黑影 | 只计本体。分身和唱诗班等目标的范围命中与传伤需另算。 |
| 格武拉、噩梦快车 | 只计本体或核心。加热器、冰块、制动杆和杂兵均单列在上游数据中。 |

## 数值约定

- 时间使用游戏内秒数。`GroggyTime` 由毫秒除以 1000，例如格武拉为 11.3 秒。`groggy` 保留原始槽值。部分关卡有极大的槽值或专属触发规则，仅凭槽值无法判定虚弱窗口。
- 血量、攻击和防御都取对应等级。当前仅回转战队的单体代表有攻击成长，采用常规 1 级到 100 级插值，比例先四舍五入至小数点后四位，然后舍入属性值。
- [SchaleDB 网页计算逻辑](https://schaledb.com/assets/index-ec9b64e7.js) 对缺失的暴击抵抗和暴伤抵抗分别使用 100 和 5000。`critDmgRes` 为万分数。Yesod 在 TORMENT 和 LUNATIC 的原表值为 30000，保留 300%。
- `damagedRatio` 保存原始万分数字段，缺省为 10000，交由首领模块结算一次。以霍德的 19000 为例，基础承伤为 10%。
- 单体阶段保留上游的 `HPUnder` 阈值。串行战斗则使用剩余各段的血量之和，阶段属性按需覆盖。预设中的 `warn` 和 `move` 为 0 表示缺少可靠时长，模拟时按瞬时切换，真实过场可能明显更长。未推断精确帧序、走位或技能中断。

## 复现与测试

在本目录用 Python 3.10 以上运行，脚本只依赖标准库。离线测试直接检查已发布预设。

```sh
python3 test_raids.py -v
```

重新生成时优先读取 `../research/raids.json` 和 `../research/enemies.json` 中与版本哈希匹配的文件。其他输入由首次显式下载填入本地 `.cache`。也可用 `--cache` 和 `--research` 指定已有快照目录。

```sh
python3 generate.py --download --verify
python3 generate.py
python3 generate.py --verify
```

`--verify` 重建并逐字节比对文件，不覆盖预设。若公开数据已滚动更新，校验会停止并提示文件名与新哈希。更新版本时应先复核关卡结构、共享血量例外和历史版本，再调整 [generate.py](generate.py) 的快照哈希及 [回归测试](test_raids.py)。
