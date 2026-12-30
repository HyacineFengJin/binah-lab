# 本地自动编队

先选择关卡，再将导入的练度表交给 [draft.js](draft.js)。每次返回 1 至 4 个可选阵容，附建议起手、选人理由和待核对的机制。没有可用学生或锁定槽位冲突时会返回空列表和原因。整个过程在本地运行，不查询账号，也不修改原方案。

## 调用

```js
const { members, errors } = BAImport.roster(text, BAData)
if (errors.length) throw new Error(errors[0].message)

const result = BADraft.suggest(plan, members, BAData, { keep: 4, locked: [1] })
const chosen = result.teams[0]
if (chosen && chosen.team.slice(0, 4).some(Boolean)) {
  const next = { ...plan, team: chosen.team, deck: chosen.deck, steps: [] }
  const found = BAStrategy.search(next, BAData, { budget: 240, allowDeck: true })
  // 这里只演示交接，界面可在 Worker 中执行搜索并保留原方案。
}
```

没有练度表时，显式传入 `BADraft.suggest(plan, [], BAData, { unrestricted: true })` 可预览全图鉴。新加入的学生按 85 级、五星、专三 50、羁绊 20、5MMM、T777、无爱用品处理。此模式不限制区服，借用标记仅来自锁定记录。

- `members` 只要非空，就严格从中选人。即使同时开启 `unrestricted`，无效记录也不会触发图鉴补位。借用学生至多 1 名。同 ID 去重，优先自有记录。同一 `exclusive` 的武装星野或泳装瞬形态只能选一个。
- `locked` 使用当前方案的 0 至 5 槽位编号。锁定身份和槽位，使用导入记录中的练度和借用标记。全图鉴模式保留原有锁定练度。锁定成员不在名单中、槽位不符或相互冲突时均停止推荐。
- 返回的 `team` 固定六槽，0 至 3 为突击位，4 和 5 为支援位。先求最大合法人数，凑不满 4+2 时保留 `null` 并提示。只有后排时仍显示候选，但不能正常开战。
- `deck` 是非空槽位的排列，前三张为建议起手。实际备牌顺序仍需进场确认。`carry` 是建议主攻槽位，`borrowedSlot` 为借用槽位，无借用时为 -1。返回的 `warnings` 分为整次请求和每套阵容两层。
- 预设优先读取 `plan.boss`。只给 ID 时补充同名预设字段，显式修改的装甲和属性优先。只有关卡名且匹配多个版本时，仅采用所有匹配项相同的机制、装甲、攻击类型和防御。
- 使用 `reason`、`warnings` 时请按普通文本显示。应用新队伍时重建出牌步骤，避免原槽位指向其他学生。选队和整场搜轴分开，编队用时不包含后续的完整搜轴。

## 如何选人

1. 读取 [SchaleDB 学生数值](https://schaledb.com/data/en/students.json) 精选后的 `students`、`stats`、`skills` 和 `rules`。通过 BAStats、BASkills 和 BADamage 估算主攻的属性克制、地形倍率、练度、暴击、贯通与免防、技能费用和普攻贡献。多段倍率按各段权重求和。输出和覆盖范围都参与清场筛选。
2. 按学生身份和互斥组做动态规划，确定在锁定、前后排与借用限制下实际能填满多少位置。随后从若干主攻出发，逐个位置保留得分较高的组合及一份能达到最大人数的方案。优先满足关卡职责，再比较增益、减防、减费、回费与生存。相同技能栏、频道和属性的加成只取较高的筛选贡献。多名后排的同类回费增益也只计最高值。
3. 最多挑出 16 套差异较大的候选，每套通过 BAEngine 试排最多两种起手顺序，每次最多 10 步、最长 56 秒。资料齐全时再用 BACombat 期望模式检查受阻、退场和实际伤害，并据此小幅调整顺序。传 `probe: false` 可关闭短轴复核。引擎无该角色数据时仍会保留其已知面板与位置。
4. 输出按成员集合去重的候选。名单充足时尽量让备选在主攻或辅助组合上有所区别。没有把短轴伤害、假定分数或通关时间当作成绩返回。内部权重只用于筛选，未搜索全部队伍、站位和轴，无法保证全局最优。

## 关卡依据与范围

[关卡表](https://schaledb.com/data/en/raids.json) 与[学生表](https://schaledb.com/data/en/students.json)决定属性和技能。下列攻略用于判断哪些职责值得在编队时优先覆盖，未照搬现成队伍。

| 关卡 | 选人重点和需要手动确认的内容 |
| --- | --- |
| [比纳](https://kamigame.jp/bluearchive/page/255865844825883829.html) | 高防御时重视不同技能栏的减防。窗口能否同时覆盖主攻要看命中时点。 |
| [主教](https://kamigame.jp/bluearchive/page/243708706120828664.html)、[格武拉](https://kamigame.jp/bluearchive/page/353016348093244465.html) | 优先主动 EX 治疗。自疗、被动奶和持续区域治疗不保证能启动装置。需要另排绿灯治疗事件，核对减疗、目标与站位。 |
| [霍德](https://kamigame.jp/bluearchive/page/259489297458041132.html)、[气垫船](https://kamigame.jp/bluearchive/page/274256331290980233.html) | 结合目标装甲、技能等级、控制强化和首领阈值筛选控制手。保守估算不把概率控制当成稳定覆盖。船体阶段兼看多段攻击。塔与导弹另核。 |
| [切赛德](https://kamigame.jp/bluearchive/page/257481981443488592.html)、[佩洛洛斯拉](https://kamigame.jp/bluearchive/page/240182916196368723.html)、[黑影](https://kamigame.jp/bluearchive/page/291958223466948853.html) | 范围伤害分别搭配清波、弱化解除、群疗。范围尺寸仅作参考，不能据此直接乘上目标数量。 |
| [白黑](https://kamigame.jp/bluearchive/page/245730525300420257.html)、[格兹](https://kamigame.jp/bluearchive/page/254443553504132006.html) | 关注位移、掩体、群盾和集中火力。实际反弹路线、分身与真身位置另核。 |
| [格里高利](https://kamigame.jp/bluearchive/page/268397504377181483.html)、[回转战队](https://kamigame.jp/bluearchive/page/259504154874013934.html) | 前者关注多种减益，后者考虑范围命中和破盾段数。减益同时存在的数量取决于轴与解除时点。 |
| [Yesod](https://kamigame.jp/bluearchive/page/392401178752718944.html)、[油桶蟹](https://kamigame.jp/bluearchive/page/425147675663410082.html)、[噩梦快车](https://kamigame.jp/bluearchive/page/446318009699559077.html) | 分别参考灯柱控制与群体增益、多部位范围伤害、左右承伤与前排回避。装甲切换、制动杆和具体分路需手动确认。 |

遇到未完全模拟的召唤、透支、状态转换、条件型控制或特殊目标，请以引擎提示和录像为准。若方案已手填回费率，编队会沿用该值。关闭自动效果时，选队不会计算技能回费与减费。

## 验证

```sh
node --check draft.js
node --test test.cjs
BA_DRAFT_ALL=1 node --test test.cjs
```

测试会加载相邻的工作台模块，也可用 `BA_DRAFT_STUDIO` 指定包含 `engine.js` 和各数据目录的工作台位置。覆盖名单隔离、锁定、互斥、借用、练度、克制、地形、角色导入、牌序合法性和实际搜轴。另对 70 组小名单做穷举对照，检查能否取得最大合法人数。

全量模式逐个运行 192 个预设，并对 15 个首领各选一个 INSANE 预设实际搜轴，再交给费用引擎和战斗引擎复核。Node 26.15.1 本机一轮测得单关编队中位 60 毫秒、最长 92 毫秒。时间会随设备、数据版本与运行环境变化。
