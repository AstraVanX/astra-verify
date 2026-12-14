# Astra Verify

**点击后跳了 210 像素，又回到 0。只看最后一眼，测不出来。**

用户读到一半，点了另一项。新内容显示正确，最终位置也一样。
整个过程里，原来读的那一行却消失了一瞬。用 Playwright 同时记录阅读位置、整页滚动和内部滚动容器，就能看见这段变化。

[在线试验](https://astravanx.github.io/astra-verify/) · [下载单文件离线演示](https://github.com/AstraVanX/astra-verify/releases/latest/download/demo.html) · [English](README.md)

## 先试试

看住第 02 行的翠鸟，点“复现故障”，再点“试试修复版”。
拖动滑块可以查看每个样本。纵向回跳、横向移动、延迟跳动和透明结果都能单独试。

本机演示需要 Node.js 20 或以上版本。

```sh
git clone https://github.com/AstraVanX/astra-verify.git
cd astra-verify
npm ci
npx playwright install chromium
npm run demo
```

故障版峰值 210 像素，结束为 0。修复版两项都为 0。
命令需要同时抓到故障并放行修复版才会成功。

## 接到已有 Playwright 测试

```sh
npm install --save-dev https://github.com/AstraVanX/astra-verify/releases/download/v0.1.0/astravanx-astra-verify-0.1.0.tgz
```

```js
import { expectStableSwitch } from '@astravanx/astra-verify'

const report = await expectStableSwitch(page, {
  anchor: '#reading-row',
  container: '#orders',
  result: '#selection',
  expectedText: '双人茶',
  tolerance: 3,
  settleMs: 800,
}, () => page.getByRole('button', { name: '选茶' }).click())

console.log(report.tracks.anchor.y)
```

先让阅读位置和按钮进入视野。`anchor` 必须始终指向同一个元素。
`container` 可省略。`result` 需要唯一，归一化空白后文字和 `expectedText` 完全一致。
默认要求结果在动作前尚未可见且匹配，确实允许重复选择时可设 `requireChange: false`。
透明、隐藏、出屏或被父容器完全裁掉的结果都不能通过。

记录从调用动作前开始，到动作结束再加 `settleMs` 为止，默认多看 650 毫秒。
`peak` 是相对起点的最大绝对偏移，`atMs` 是首次到达峰值的时间，`end` 保留最终位移的方向。
默认每根轴允许 3 个 CSS 像素。`trace: true` 会在报告里带上取样数据。
`observeSwitch` 只返回报告。`expectStableSwitch` 遇到失败或证据不足都会抛出带 `report` 的 `SwitchError`。

默认少于 4 次逐帧回调、间隔超过 150 毫秒、切到后台或阅读节点被替换，都按证据不足处理。
请根据真实操作调整观察时间。[浏览器回调](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
可能漏掉两次取样之间和结束之后的变化。几何检查不能判断文字是否清晰、是否被遮挡。
主动翻页、自动跟随和虚拟列表替换节点需要另设预期。

## 离线网页与发布版本

- `node bin/verify.js offline guide.html --ready "#chapter"` 会在新建的浏览器环境里先准备空白页，再断网运行指定 HTML，统计外部依赖、图片失败、脚本异常和意外弹窗。**只检查可信文件**。页面脚本会真正执行。此处使用模拟来源，不能代替本地双击和真机实测。
- `node bin/verify.js compare original.html received.html` 比较本地构建和已经取回的文件。`compareDelivery` 还可核对状态码和内容类型。函数自身不访问远端。即使只改变换行符也会报告字节差异。
- 浏览器命令依赖 `playwright`，可加 `--browser firefox` 或 `--browser webkit`。退出码 0 表示符合预期，1 表示结果不符，2 表示输入或环境问题。

## 六组可以搬进自己项目的对照

[故障和修复用例](test/recipes.test.js) 覆盖连续选择、弹窗重开、点击按钮内的 SVG、请求乱序、图片重试、首次进入和回访。
下载环节读取实际文件数据。复制环节只检查传给模拟复制函数的内容，不读取系统剪贴板。

```sh
npx playwright install chromium firefox webkit
npm test
node tools/build-demo.mjs --check
```

设环境变量 `ENGINE` 可单独运行一个内核。修改观测逻辑或模板后，运行 `node tools/build-demo.mjs` 重建演示。
[英文说明与完整参数](README.md) · [提交复现](CONTRIBUTING.md) · [MIT 许可](LICENSE) · [Astra Skills](https://github.com/AstraVanX/astra-skills)
