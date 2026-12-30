# BA 轴表长图和 CSV


预览由测试自建的样例生成，时间、费用和技能效果仅供检查排版，不能当作实战攻略。头像是本机画的几何占位图。可以运行本页末尾的预览脚本生成原尺寸图。

## 接入

页面载入 `poster.js` 后，可直接访问 `globalThis.BAPoster`。它只读取当前方案和回放，无需联网，不创建下载链接，也不会修改原数据。

```js
const replay = BAEngine.run(plan, BAData)
const pages = await BAPoster.render(plan, replay, BAData)
const csvText = BAPoster.csv(plan, replay, BAData)
const csvFile = new Blob([csvText], { type: 'text/csv;charset=utf-8' })
const firstPNG = await new Promise(resolve => pages[0].toBlob(resolve, 'image/png'))
```

`data` 默认使用全局 `BAData`。输入字段遵循 [工作台接口](../README.md)。调用方应传入同一方案的最新回放。缺失回放时间、未入队、超过时限和引擎标记无效的步骤都会在图中提示。

- `BAPoster.render(plan, replay, data, options)` 异步返回 `HTMLCanvasElement[]`。首张包含编队、起手、备牌、基本回费参数和全局备注。练度字段可选，填写后会展示等级、星级、专武、羁绊、技能与装备。每步按原顺序绘制，优先显示剩余时间。晚于触发条件的步骤另标迟到秒数。图中显示的百分之一秒是数值格式，实际误差取决于回放。
- `BAPoster.count(plan, replay, data, options)` 在浏览器里异步返回总页数，无需生成所有页面。每个画布的 `dataset.page` 和 `dataset.pages` 分别为当前页和总页数字符串。
- `BAPoster.csv(plan, replay, data)` 同步返回带 UTF-8 BOM、双引号转义和 CRLF 行尾的中文字符串。每步一行，包含手牌、目标、效果起止、条件、费用、练度与异常原因。时间保留到毫秒。队位和牌槽从 1 起算。疑似公式的文本会加单引号，包括空白、不可见字符后的半角和全角公式起始符。可在 Node 中通过 `require('./poster.js')` 单独运行 CSV 导出。

### 图片选项

| 字段 | 行为 |
| --- | --- |
| `brand` | 可传品牌字符串，或 `{name, site}` 同时修改页首和页脚。默认使用 BA 轴表和 ba.littleica.com。 |
| `portraits` | 键为学生 id 的对象或 Map，值为已加载、可在本机画布读取的 HTMLImageElement。缺失、加载失败或跨域不可读时自动用彩色队位编号。 |
| `width` | 默认 1200 像素，范围 480 至 1200。一次生成很多页时会降低分辨率以减少内存占用。 |
| `page` | 从 1 起算，指定后只绘制这一页，返回单元素数组。越界时抛出错误。 |

手机导出长轴时，建议逐页转为 PNG，然后释放画布。这样不会为了控制总内存而降低分辨率。

```js
const count = await BAPoster.count(plan, replay)
for (let page = 1; page <= count; page++) {
  const [canvas] = await BAPoster.render(plan, replay, BAData, { page })
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
  // 在这里用调用方自己的存储或分享逻辑处理 png。
  canvas.width = canvas.height = 1
}
```

## 离线检查

工作区已提供 playwright-core、Chromium 及 Python 3。在项目根目录运行以下命令，可重新生成预览。

```sh
node studio/poster/test.cjs
```

Chromium 路径默认为 `/usr/bin/chromium`，可用环境变量 `CHROMIUM_PATH` 覆盖。测试阻断外联，核对 CSV 解析与公式前缀、文本边界及重叠、无头像、空队、长备注、240 步分页、单页导出、每步仅出现一次和输入对象不被改写。
