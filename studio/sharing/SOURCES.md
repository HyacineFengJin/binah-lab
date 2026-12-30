# 分享格式的来源与兼容记录

## 网址和压缩

- [MDN 的 URI 片段说明](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)解释了浏览器对井号后内容的处理。标准 HTTP 请求不会把片段发给站点服务器。页面脚本、浏览器历史记录和收到完整链接的人仍可能读到内容。分享地址没有加密。
- [RFC 4648 第 5 节](https://www.rfc-editor.org/rfc/rfc4648.html#section-5)规定适用于网址的 Base64 字母表。V1 省略末尾填充，解码时重新编码做规范性检查，拒绝非规范尾部、空负载和无效字符。
- [WHATWG Compression 标准](https://compression.spec.whatwg.org/#supported-formats)规定 `deflate` 格式及原生压缩和解压流。这里使用带 zlib 封装的 `deflate`，配合 [Compression Streams API](https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API) 分块解压。跨实现测试使用 Node.js 自带 `zlib.deflateSync` 构造数据。
- 版本前缀、字段掩码、65,536 字符和 262,144 解压字节的限制是本项目的格式约定。不同接收端对网址长度的实际限制可能更低。缺少原生解压接口时，可请对方提供 JSON。压缩结果无需逐字节一致，测试比较还原后的每个字段。

## 方案和战斗数据

- V1 的字段顺序、默认值和上限来自[分享模块](sharing.js)的方案、队员、步骤与首领白名单。压缩项通过掩码区分字段缺失和明确的 0 值。未知的顶层文件格式、版本和额外掩码位会报错。普通对象上的无关字段会被剔除。
- 费用范围对齐工作台的 `BAEngine.economy`。按模拟器当前规则，两个后援位各自满足五星、专武四星条件时，分别提高 0.5 费用上限。分享层允许 11，具体队伍能否满足条件交给回放判断。测试用三个上限 10、10.5、11 分别核对 240 次扣费、补牌和出牌时刻。
- 首领事件、转场、阶段装甲与攻击类型对齐工作台 `BABoss.create` 和 `BABoss.advance` 的输入。控制抵抗、掩体和体型对齐 `BACombat.simulate`。前排修正与校准表对齐 `BAEnemy.passive`、`BAEnemy.cleanActions`。这些字段在首领快照内，未占用新的 V1 掩码位。
- 完整工作台调用 `BAEnemy.cleanActions`。单独运行分享模块时使用内置校验，对照测试覆盖 352 个动作、难度与版本组合。敌方模块的《敌方攻击和录像校准》记录了各项机制的游戏资料和局限。此处只校验数据是否完整，未重新估算敌方命中时间。
- 历史迁移以 Binah Lab 0.9 的 `binah-lab-4` 导出结构及其六种阵容定义为依据。旧 `storm` 打开时保存稳定率修正 −5000 和命中修正 −2000，关闭时保存空对象。装备百分比没有唯一的阶数逆解，按原档位和单人已知装备近似。旧版的专属实测分段与支援覆写仍需查看原始文件。
- [固定样例和回归测试](test.cjs)包含真实旧编码器生成的 V1 片段。长轴和敌方动作样例均为边界测试数据，不代表实战观测。长轴验证包括 240 步、80 条首领事件、80 条敌方动作和每步中文备注。额外使用不可高效压缩的满长备注，确认超限时明确提示改传 JSON，原始文件内容完整。

## 关于单独导入关卡

整份方案由 `BAShare.clean` 校验。单独导入关卡和编辑关卡后保存使用 `BAImport.stage`，需要同步保留 `boss.enemyActions` 以及 `boss.phases[].armor`、`boss.phases[].bullet`。兼容修改已在导入模块副本上连同原模块测试验证过。组装后运行 README 中的联调命令即可发现旧版导入器丢字段的情况。
