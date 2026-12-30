# BA 排轴器

[打开排轴台](https://ba.littleica.com/) · [下载离线版](https://github.com/HyacineFengJin/binah-lab/raw/refs/heads/main/BATimeline.html) · [比纳实验室](https://ba.littleica.com/binah/) · [模型和数据](studio/README.md) · [录像核对](逐段核对.md)

《蔚蓝档案》非官方战斗时间轴规划工具。选首领、导入练度，手排或让浏览器搜索整场技能顺序。用逐段伤害和手牌变化检查每一步，最后把轴表发给朋友。无需登录，也可以下载 `BATimeline.html` 后双击离线使用。

## 试排一条轴

1. 打开「未花三轮速攻」示例。拖动时间线核对手牌、费用与剩余 HP，点「伤害分析」可展开未花 EX 的 11 段命中。
2. 点首领卡片选择关卡。也能在「导入」粘贴[自定义关卡 JSON](studio/imports/examples/encounter.json)，修改面板、转场、无敌、眩晕和敌方动作。
3. 把[六人练度](studio/imports/examples/team.txt)粘进「导入」，确认姓名、练度与站位。可以选择一键编队，也可以从练度库选人，指定要保留的位置和一名助战。
4. 「自动找轴」里选尽快击杀、稳定通关或限时伤害。设定操作间隔、补牌、起手和预算。想保留一段手排开局就锁住最后一步。搜索后先比较候选，再决定是否应用。
5. 「分享方案」可以复制链接、文字攻略，保存 PNG 长图、CSV 和可再次导入的 JSON。`Ctrl/⌘ + Z` 撤销，`Ctrl/⌘ + S` 另存到本机。

单行练度可写成 `未花 85 专三50 羁绊50 T777 5MMM 5669`。完整样例有 [TXT](studio/imports/examples/team.txt)、[CSV](studio/imports/examples/team.csv) 和 [JSON](studio/imports/examples/team.json)。另有[导入说明](studio/imports/README.md)与[文字轴语法](studio/notation/README.md)。

## 结果能信到哪里

- 资料快照含 286 个[学生与换装条目](studio/catalog/README.md)、15 个首领的 192 份[关卡参数](studio/raids/README.md)。牌面、面板和伤害按各层规则处理。条目数量只说明可选范围。技能特殊条件、召唤、多目标、走位和敌方攻击的还原程度各不相同。
- 先看当前方案的「计算范围」。有些关卡从本体或核心战开始，需要手填清场和攻击落点。默认示例用历史国际服比纳，选关卡时可切到另一版本。
- 模型每秒用 30 个时刻排扣费。期望击杀是平均伤害累计清空 HP 的时刻。实际操作还受命中、稳定值、暴击、站位、设备和版本影响。抽样通过率只描述当前模型。
- 自动找轴用[本地搜索](studio/strategy/README.md)学习高分操作，支持多轮循环、起手和备牌选择。结果可复算，无法保证全局最优。默认一个后台线程，可手动选两个，不使用外部 AI 接口。
- [七局核对](studio/combat/VALIDATION.md)保留逐段命中、可读伤害和混合伤害的区别。扣费时点和初始牌序部分来自录像反推。旧版比纳的 [18.833 秒差额](BINAH.md)、[逐击记录](单击拆解.csv)和[计算档案](studies/README.md)也可单独查看。

## 隐私与保存

所有模拟、导入与搜索都在浏览器执行。练度库、关卡、草稿和方案库存于本机。更换浏览器、清理数据或改用本地文件会影响可见存档，请定期导出 JSON。分享链接把方案放在 `#p=` 之后，收到链接的人可查看队伍练度、备注和关卡，发送前请检查内容。长链接可能被聊天软件截断，可直接发 JSON。[分享格式](studio/sharing/README.md)

## 构建与检查

Python 3.10+、Node.js 20+，网站构建和核心测试只使用标准库及仓库中的数据。推荐在当前版本 Chromium、Firefox 或 Safari 中打开。

```sh
python3 -B studio/bundle.py
python3 -B site.py --zip
node studio/check.cjs
node studio/compare.cjs
```

第一条命令生成离线版，第二条生成 `public/` 和可上传到 Cloudflare Pages 的 `pages.zip`。当前网站采用手动发布，推送 GitHub 后还需发布对应的构建产物。浏览器端测试及数据复核方法见[开发说明](studio/README.md)。历史模型保留[独立运行和复核步骤](BINAH.md)。

本项目供玩家研究，和游戏官方无关联。游戏相关名称归各自权利人所有。使用独立绘制的静态示意图，不提供游戏客户端、游戏控制功能、账号读取或录像文件。资料与历史项目见[来源记录](实战校验.md)及各模块文档。
