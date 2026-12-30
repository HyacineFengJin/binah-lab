# Binah Lab 09 实战复核资料

[逐段核对报告](../逐段核对.md) · [六局逐段数据](../逐段实测.csv) · [第七局逐段数据](../新片独立核对.csv) · [第七局验证方法](holdout7/README.md)

这里保留历史版本比纳 INS 的人工读数、分析脚本与计算结果。**前六局用来确定段距和检验练度假设。第七局在确定规则后另行复核，单独计分。** 其余视频只提供练度或动作线索。原片链接在各篇说明中，复算不需要视频文件。

## 先看三个问题

| 问题 | 复核结果 | 证据 |
|---|---|---|
| 手动轴为什么慢十几秒？ | S39 旧预设到 67.600 秒还剩 413,396 HP，最后一次 EX 已结束。模型用普攻补 353,694、普通技能补 59,702，多花 18.833 秒。换成复核输入仍剩 242,528 HP。 | [旧模型逐项对账](late9/README.md) · [不同输入的对照表](../慢轴对照.csv) · [能否兼顾尾击金额与结束时刻](selection9/README.md) |
| 换牌慢能解释多少？ | 六局有 469 个去重费条读数、62 步支付和换牌观测。7 步的同槽后续支付早于新牌可辨。统一逻辑等待取 0～5 刻均有可行解。部分连按使用 AUTO，无法据此判定手动最早拖牌时刻。 | [逐步读数](../扣费与补牌.csv) · [同槽连按与时序](fit6/README.md) |
| 未花各段能对多准？ | 前六局共 19 发，209 段有 206 段严格入窗，容许一刻误差时全部入窗。逐局留出再测为 203/209。给定复核面板、增益与段前血量，182 个已归属金额均在范围内。其余 27 窗只保留混伤合计。 | [段距与留局回测](fit6/README.md) · [增益和段前 HP 的影响](sense9/README.md) · [尾击浮动与选片偏差](roll9/README.md) |

每秒按 30 个计算刻度比较。伤害时间窗左开右闭，从上一次还没掉血到第一次确认掉血。表中 v 指播放器位置，t 指战斗经过秒数，瞄准、减速、转场都会改变两者的对应关系。单段金额检验会用录像血量。整场回放由初始 HP 正向计算，因此单段金额全部相容时，模型仍可能晚十几秒。

## 早期读数和最终判断

这些目录按问题保存，同一场会出现多份快照。重现先前判断时用该目录的输入。查看本版结果时以[逐段核对报告](../逐段核对.md)、[六局检验](fit6/README.md)和[第七局验证](holdout7/README.md)为准。

| 录像或主题 | 读数、试算与后续变化 |
|---|---|
| 旧版整体误差 | [第八版五局回放](late9/README.md)保留旧面板、旧动作和各局 50 万次抽样。[普攻与陨石原型](normals9/README.md)探索普攻是否被 EX 打断。[早期补牌实验](refill9/README.md)尚未计入恋结御伽，加入新读数后共同等待上限从 6 刻收窄至 5 刻。 |
| S39 野外 | [逐段、练度与增益边界](fieldrange9/README.md) · [原片与同作者投稿的助战线索](real9/README.md) · [三处混伤复读](recheck9/README.md)。录像能辨认助战与专武星级，武器实级、装备和攻击仍靠假设。 |
| S55 市街、踏雪 | [三局早期反推](ranges9/README.md)只纳入踏雪前两发。[第三发补读](fieldrange9/README.md)的第 9 段超过原 T777 假设的上限，后续另试 T877。 |
| 上神 Hestia | [真纪标记与 EX 时序](mark9/README.md) · [片尾连射](makifinal9/README.md)。后续观察到第三次叠盾在真纪 EX 之前。个别跳字支持更高的单拍倍率，录像未展示完整 11 拍。 |
| 恋结御伽 | [牌序与换牌](bonus9/README.md) · [六张面板及增益组合](love9/README.md) · [逐枪模型的反例](aaotogi9/README.md) · [两轮蓝盾复核](ns2check9/README.md)。第二次普通技能中途少一层降防后，原来低于下限的两笔伤害均可解释。 |
| 佑米子 | [借人和补牌记录](panelsmore9/yumi.md) · [三发逐段读数](yumihits9/README.md) · [首次连射的血量交点](aaotogi9/yumi-check.md)。首发第 2 段只取上界，未将叠字猜读写成单独伤害。 |
| 夜明绘师 | [五张面板与结算](extraPanel9/README.md) · [扣费与换牌](extraPanel9/扣费核验.md) · [事先约定](yeming1/冻结方案.md) · [留出检验](holdout7/README.md)。借入未花的攻击和专武实级未直接展示，另有[属性重算](panel7/README.md)及[逐段约束](panel7/constraints/README.md)。 |
| 其余投稿 | [四条同阵容文字练度](morepanels7/README.md)只用于核对练度假设，未计入实测局数。 |

## 离线复算

在含 `verify9.cjs` 的 Binah Lab 09 目录运行。需要 Node.js 20+ 和 Python 3.10+，只用标准库。前三条只读取文件，先核验快照及现有输出。

```sh
python3 -B studies/check_snapshots.py
node verify9.cjs --artifacts
node verify7.cjs --artifacts
```

以下命令从已有快照复算六局，并重建第七局的输入和输出，会覆盖相应研究目录中的生成表。最后一步比较网页输入与复算结果。Windows 上可改用 `python -B studies/check_snapshots.py` 完成相同的字节校验。

```sh
node studies/fit6/audit.cjs
python3 -B studies/sense9/stress.py
python3 -B studies/roll9/rolls.py
python3 -B studies/firstcross7/crosscheck.py
python3 -B studies/yeming3/subcheck/crosscheck.py
python3 -B studies/holdout7/import.py
node studies/holdout7/prior.cjs
node studies/holdout7/score.cjs
cmp holdout.json studies/holdout7/holdout.json
```

[六局拟合快照](fit6/frozen/)与 [第七局预测前保存的引擎](yeming1/frozen.txt)属于两个时间点。前者和 sense9、roll9 的输入摘要一致，后者保留预测时使用的原文件。旧实验有的只留提取过的输入和原文件摘要，如 [S39 的汇总快照](fieldrange9/readings.json)。[早期普攻试算](normals9/README.md)保留上神和踏雪当时的对照表，现版默认预设已变。各目录中的可选导出命令用于比较其他模型版本。复核归档时直接使用随附快照即可。
