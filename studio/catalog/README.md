# 离线学生索引

2026-12-30 版，数据来自 [SchaleDB](https://schaledb.com/) 社区数据库，另用国服官网公告校对实装情况。[区域配置](https://schaledb.com/data/config.json) 的构建号为 `1798048359`。此处按可排轴的**形态**计数，同一学生的变装和可切换形态会分别占一条。

| 统计项 | 数量 |
| --- | ---: |
| 可选形态 | 286 |
| STRIKER / SPECIAL | 193 / 93 |
| 日服 / 国际服 / 国服已实装 | 286 / 275 / 241 |
| 有其他明确费用的 EX | 13 |
| 其中可主动选择的 EX | 3 |
| 规范化后的搜索词 | 4,398 |

## 使用

网页只需加载 [catalog.json](catalog.json)。保存和分享编队时使用数字 `id`。名称可能随译名和服务器版本变化，同名条目也可能对应不同形态。

| 字段 | 读法 |
| --- | --- |
| `id` | SchaleDB 数字 ID |
| `cn`、`en`、`jp`、`aliases` | 简中显示名、英文名、日文名、其他译名和搜索别名 |
| `slot` | `striker` 为突击位，`special` 为支援位。组队限额按该字段判定 |
| `school`、`role`、`position` | 学校、战术角色、站位。站位 Back 也可能是突击位 |
| `attack`、`armor` | 沿用 BulletType、ArmorType 的原始英文枚举 |
| `cost` | EX 1 至 5 级的基础费用。等级 L 取 `cost[L - 1]`，0 是有效数值 |
| `regen` | 角色自身的 RegenCost 原值，本版全部为 700。战斗中额外回费另行计算 |
| `released` | 依次为日服、国际服、国服的实装标志。已实装不代表当前卡池可招募 |
| `extraCosts` | 可选。按 ExtraSkills 的顺序只保留有明示费用的技能，每项仍为 5 个数 |
| `selectable` | 可选。为真时，选择项对应不同 EX 分支 |
| `durationTicks`、`extraDurationTicks` | 可选。保留上游 EX.Duration 原值，后者与 extraCosts 一一对应。不能直接据此推断补牌、伤害落点或可再次出手的时刻 |
| `exclusive` | 可选。同一非空值的形态互斥。两张不同变装牌通常仍可一起编队 |
| `note`、`unofficialName` | 可选。费用或形态提示、暂译标志 |

### 检索验证

将四个名称字段合并检索，优先精确匹配。验证脚本用 Unicode NFKC 规范化，忽略大小写、空白和标点。口语简称用于搜索，不能代替 ID。

| 可输入的名称 | ID | 1 至 5 级基础费用 |
| --- | ---: | --- |
| 日鞠、阳葵、轮椅、Himari | 20020 | 3 / 3 / 3 / 3 / 3 |
| 忧、古关忧、Ui | 10035 | 5 / 5 / 4 / 4 / 3 |
| 未花、圣园弥香、彌香、Mika | 10059 | 6 / 6 / 6 / 6 / 6 |
| 爱丽丝、天童爱丽丝、Aris、Arisu | 10015 | 6 / 6 / 6 / 6 / 6 |
| 春风华、春枫香、春风香、春鍋、NY.Fuuka | 20022 | 3 / 3 / 3 / 3 / 2 |
| 水星野、水大叔、泳装星野 | 10045 | 6 / 6 / 6 / 6 / 5 |
| 水伊吹 | 20060 | 首次全等级 0，后续基础 3 |

武装星野分为盾形态 10098 和炮形态 10099，分别为 4 和 6 费，参见[国服切换说明](https://bluearchive-cn.com/news/1681)。泳装瞬 10143 与泳装雪玲 10144 也互斥，参见[形态说明](https://appmedia.jp/blue_archive/80126212)。遇到这些未区分形态的同名搜索词，应该显示两个选项。

### 多阶段费用

`extraCosts` 只表示数据中列出的额外技能费用。不同角色的触发规则各异，排轴器应结合选项、场上状态和次数判断实际消耗。

- 礼服日奈 10086 的主技能为 6 费，额外三段各 0 费。架势结束或被打断会影响后续可用性。
- 泳装未花 10122 的三个选项在满级时为 2、0、4。进入连射后费用还会改变，三个选项不能简单相加。
- 时 10062 的 2 费用于切换形态，接下来的三次 EX 才是每次 5 费。
- 体操服莲见 16011 和实梨 20026 还有额外费用上限。基础数组里没有计入额外消耗。
- 增减费、复制牌、回费速度和重抽时刻需要战斗状态。只读索引无法确定完整时间轴。

## 来源与校对

[精选来源字段](source.json) 包含原始形态、数值、各语言的名称与姓氏、抓取日期、配置构建号和源文件 SHA-256。生成器分别读取 SchaleDB 的 [cn](https://schaledb.com/data/cn/students.json)、[zh](https://schaledb.com/data/zh/students.json)、[tw](https://schaledb.com/data/tw/students.json)、[jp](https://schaledb.com/data/jp/students.json)、[en](https://schaledb.com/data/en/students.json)、[kr](https://schaledb.com/data/kr/students.json) 数据，逐项核对 ID 和数值一致性。完整响应只在联网生成时临时读入内存。目录内不收录技能原文、角色传记、图片或声音。

原始 IsReleased 的国服标记共 212 项。按 [29 条国服补充记录](cn-releases.json) 中的 28 份官方公告，另有 29 种形态在采集日已经开放。生成器只覆盖有明确依据的国服标记，同时优先采用公告中的国服译名，例如[莱依](https://bluearchive-cn.com/news/1852)和[艾利](https://bluearchive-cn.com/news/1992)。[泳装未花](https://bluearchive-cn.com/news/1959)已于 10 月 1 日实装，[兰舞](https://bluearchive-cn.com/news/2047)已于 12 月 17 日实装。[昴](https://bluearchive-cn.com/news/2056)预告于 12 月 31 日开放，未提前计入本次快照。后续补录应按实际开放日期更新记录。

日服与国际服标记沿用源数据，本期更新可对照[日服 12 月 23 日公告](https://bluearchive.jp/news/newsJump/723)及[国际服 12 月 22 日公告](https://forum.nexon.com/bluearchive-en/board_view?board=3217&thread=3606189)。日服新学生 10156 イクミ、20065 マミ 在本次上游简中数据中仍用片假名。索引用“育美”“真美”作为检索暂译，字段 `unofficialName` 和 `note` 已标明。

## 复现和维护

需要 Python 3.9 或更新版本，仅使用标准库。默认生成和测试均可离线完成。在本目录执行以下命令。

```sh
python3 generate.py
python3 generate.py --check
python3 verify.py
```

`generate.py --check` 只比较生成结果，不改文件。`verify.py` 会核对输出结构、跨角色重名、可用区服、形态互斥、费用数组和关键别名。

如需比对最新数据或刷新快照，可分别使用下列命令。

```sh
# 仅联网比对当前上游能否重现本地索引
python3 generate.py --refresh --check

# 向国服官网核对补录表的成员名、日期及武装星野切换信息
python3 verify.py --news

# 刷新精选来源字段并重新生成索引
python3 generate.py --refresh
python3 verify.py
```

另可用 `python3 generate.py --from-dir PATH` 从自备的 `config.json` 和六份语言文件 `cn.json`、`zh.json`、`tw.json`、`jp.json`、`en.json`、`kr.json` 重建快照。上游改版时请检查新形态、暂译、公告与角色规则。联网刷新本身不会自动判断新技能的特殊行为。
