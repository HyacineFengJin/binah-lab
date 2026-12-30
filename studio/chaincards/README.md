# 多阶段 EX 状态机

`chain.js` 独立导出 `BAChain`，供费用引擎在出牌时调用。参见[机制来源与实战对照](../special/README.md)。在项目根目录运行 `node studio/chaincards/test.cjs` 可验证状态机与费用引擎，覆盖手牌守恒、超时弃牌、原牌与副本同手、少人编队和[比纳双轮六连射](binah-dress-hina.json)。

## 使用约定

- `step.actor` 为实际施放者。若要指定莉音副本，另填 `step.source` 为莉音的队伍下标。同一人物的原牌和副本都在手中时，默认选择原牌。各角色的重抽始终从真实牌堆取自己的原牌。
- `step.form` 是可选的技能形态，下标与 `BASkills.resolve(member,data).forms` 一致。一般自动判定，填入形态时按当前状态校验。泳装未花、临战爱丽丝和兰舞按目标或指定形态选择招式。
- 泳装伊吹首次 `step.target` 与可选 `step.target2` 选择好友。输出的 `row.buddies`、`row.flower` 是释放当时的好友和强化状态。莉音 `row.copyReady` 是副本开始可用秒。形态、蓄能和计次字段属于当次技能，例如 `row.charge` 为爱丽丝释放前层数。
- 时间均为从战斗开始计的秒数。可给 `BAEngine.run(plan,data,options)` 传入 `options.critTimes`，每次暴击一个数，含同秒多次暴击。若知道每次实际盖章时间，用 `options.kokonaStampTimes` 整体覆盖暴击及 EX 推算。明确的 `stun` 事件会打断礼服日奈姿态，可用 `options.events` 传入已知的 `death` 事件恢复莉音卡面。
- `BAChain.create` 使用 `options.events` 中的 `{kind:'death'|'stun',time,target,duration}`。退场事件只注销形态、未结算的印章和副本，移除物理卡与补入下一张由费用引擎负责。经过 `BAEngine.run` 调用时，应传入 `options.deadAt` 和 `options.stuns` 以同步普通卡与费用。联合战斗模拟会把实战结算产生的退场和眩晕再交给费用引擎复算。未提供事件流的独立调用才参考关卡原始眩晕安排。
- 伊吹默认允许搭乘伊吕波的虎丸，可用 `options.ibukiMount=false` 关闭。伊吕波的 `step.duration` 可缩短搭乘窗口以对齐提前离场。拉娜按普通技能的载具存续期变牌。两种载具只校验牌面、费用与轮转。
- 已知限制包括同一帧内的技能解锁优先级、延时中断和转场。两张同时回队尾的极端情况下按原牌先回队处理。参阅[退场、补牌与控制](../special/death.md)。

另运行 `node studio/chaincards/integration.cjs` 可将示例经过分享编解码、文字轴往返、费用引擎、动作排程和单体战斗模拟。测试核对 27 步的时刻、形态、卡主、费用及手牌，并检查四组三枪共 52 个伤害事件。再用两组人工关卡事件核对眩晕中断和退场后的副本恢复。输出中的伤害为示例练度的模型估计，未作实战验收标准。

可选的 `node studio/chaincards/stress.cjs` 用固定随机种子生成 1,360 组包含退场、眩晕和无效出牌请求的序列，比较完整回放与搜索使用的精简回放。检查项目包括两种模式的出牌记录和状态一致、物理牌不重复、退场与受控期间不成功施放技能。
