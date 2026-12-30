# BA 轴表学生头像



这些静态小头像用于学生选择、队伍栏、技能轴和分享图。所有矢量路径手工编写。头像以淡色高光、短轮廓、发型、眼睛和配饰区分学生。换装沿用基础特征，并调整发束、表情、配色或饰件。例如两种武装星野分别有盾牌和准星，泳装版本有水滴。缩小后的外观仍有相似之处，建议始终保留学生名或可访问标签。

图标是非官方的风格化识别图。配件、光环和服饰有简化与再设计，部分较新学生的造型按目前可确认的特征近似表达。[资料记录](SOURCES.md) 列出了参考范围和局限。文件中没有游戏美术资源、位图、动画和远程依赖。

## 接入

页面只需载入 `avatars.js`。模块使用普通 IIFE，同时兼容 CommonJS。

```js
const id = 10059
slot.innerHTML = BAAvatars.svg(id)
```

- `BAAvatars.svg(id)` 同步生成透明 SVG 字符串，使用 120 × 120 坐标，宽高跟随父容器。节点无内部 id，允许同一个头像在一个页面中出现多次。输入只用于索引，不会成为 SVG 内容。未知学生显示中性占位头像。
- `BAAvatars.has(id)` 检查是否有专门造型。只读数组 `BAAvatars.ids` 与本期学生目录的 286 个编号对应。
- `BAAvatars.portraits(plan.team)` 在浏览器中异步返回 `Map<number, HTMLImageElement>`。支持队员对象或编号列表，自动跳过空位、未知编号和重复编号。导出图片固定光栅尺寸并留出圆形裁切边距。

```js
const portraits = await BAAvatars.portraits(plan.team)
const pages = await BAPoster.render(plan, replay, BAData, { portraits })
```

若将头像独立放进按钮，请给按钮提供学生名。SVG 本身已设 `aria-hidden`。以内联方式使用时，给父元素设置明确的正方形边长，例如 36px。显示区域较小时，可将图标旁的学生名用于辨认版本。

## 维护与验证

`designs` 按编号列出发色、瞳色、刘海、后发、表情、重点色和可选装饰。造型参数都在同一个脚本中，增改时无需打包图像资源。

工作区已提供 playwright-core、Chromium 和学生目录。在项目根目录运行以下命令。可通过环境变量 `CHROMIUM_PATH` 改用其他本地 Chromium。

```sh
node studio/avatars/test.cjs
node studio/avatars/preview.cjs
```

第一条检查全部 286 个编号、重复内联、SVG XML 解析、图像解码、透明留边和渲染像素。额外比较小尺寸图标，便于发现几乎相同的换装。第二条写入本地预览。两条命令均会拦截浏览器外联。
