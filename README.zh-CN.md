# Astra Verify · 网站上线前，别让访客先发现问题

**先查 24 项，把点不开的菜单、发错的表单、下载到的旧文件拦在上线前。**

[开始上线前检查](https://astravanx.github.io/astra-verify/checks.html#launch) · [上线后复核 10 项](https://astravanx.github.io/astra-verify/checks.html#live)

[打开网站检查库](https://astravanx.github.io/astra-verify/checks.html) · [下载离线检查库](https://github.com/AstraVanX/astra-verify/releases/latest/download/checks.html) · [下载独立 Skill](https://github.com/AstraVanX/astra-verify/releases/download/v0.2.0/website-regression-0.2.0.zip) · [English](README.md)

页面写着「已保存」，草稿真的没发出去吗？在[这个表单示例](https://astravanx.github.io/astra-verify/checks.html#AV-415)里，按回车可能把草稿直接提交。两种结果在屏幕上看起来一样。[运行故障和修复对照](test/recipes.test.js)，就能看到实际请求去了哪里。示例使用虚构数据，所有请求都由测试程序接住。

上线前在测试副本上走一遍访客路径，导出发现的问题、缺少的证据和恢复步骤。上线后再用未登录的浏览器打开正式网址，核对实际版本、深层链接和收录设置。

| 手边有什么 | 从哪里开始 |
| --- | --- |
| 一句用户反馈 | 搜「点菜单没反应」「旧图覆盖新图」或「页面乱跳」 |
| 准备交付的网站 | 选择上线前检查、上线后复核、现有站改版、门店、表单、相册、动效、手机或离线交付清单 |
| 自己制作的单文件网页 | 在本机检查两种宽度，把报告导进检查库 |
| Playwright 测试 | 测量动作过程，或把已打开的菜单、表单交给检查器查看 |
| Codex 项目 | 安装 [website-regression](skills/website-regression/SKILL.md)，描述真实访问路径 |

**11 类共 420 条检查，32 种浏览器信号。** 检查项还包括动手操作、真机验证、视觉判断、事实核对和交付取证。没有发现自动信号时，这些环节仍需按实际范围验证。

想先体验一次，可以打开[虚构订单页的样例报告](https://astravanx.github.io/astra-verify/checks.html#sample)。找到三处问题，试着标记、导出清单。退出样例时会清除练习标记。

打开 [AV-373](https://astravanx.github.io/astra-verify/checks.html#AV-373) 试试。分别点菜单图标和按钮内边距。如果按钮在点击时换掉了旧图标，外部点击监听器可能把刚才点到的旧节点误判成外部区域。可以看[故障和修复对照](test/recipes.test.js)，再去真机检查关闭、重开、跳转和返回。

## 翠鸟为什么跳了 210 像素，最终位移却是 0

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

## 从自动检查到人工复测

先按上面步骤准备运行环境。在仓库根目录单独运行下面一条。这个[虚构订单页](examples/checkout.html)故意留了三个问题，所以正常情况下会返回退出码 **1**。

```sh
node bin/verify.js inspect examples/checkout.html --json > inspection.json
```

打开[检查库](https://astravanx.github.io/astra-verify/checks.html)，点击“导入文件”或“粘贴报告”。
你会看到 AV-012、AV-079、AV-372，分别对应空的联系地址、失效的页内链接和放不下的长选项。
桌面和窄屏发现的同一问题会合到一条。展开能看到宽高及 DOM 顺序号。
亲自复测后选择结果，再导出 Markdown 清单。导出包含当前筛选下的全部页。
标记只保留在当前页面，刷新前先导出。报告在浏览器本地处理，大小上限为 8 MiB。

**只在可信 HTML 上运行。** `inspect` 和 `offline` 都会真正执行页面脚本。
默认检查 1280 × 800、390 × 844 两种视口。可加 `--reduce` 测简化动态，或用
`--browser webkit`、`--browser firefox` 换内核。退出码 0 表示所测状态中没有发现信号，
1 表示发现需复核项目、检查结果被截断或离线异常，2 表示参数或运行环境有问题。

```js
import { inspectPage } from '@astravanx/astra-verify'

await page.getByRole('button', { name: '菜单' }).click()
const current = await inspectPage(page)
console.log(current.findings)
```

`inspectPage` 只看当前主文档，不主动导航、点击或进入子框架、影子树。
报告不含页面正文、网址和选择器。DOM 序号从 1 开始，0 代表文档级观察。页面重绘后序号可能改变。
有些溢出、图像复用或字符属于有意设计，请结合当前状态复查。提交反馈前请另行检查日志和自己添加的文字。

## 把检查库带进 Codex

检查 [Skill 压缩包](https://github.com/AstraVanX/astra-verify/releases/download/v0.2.0/website-regression-0.2.0.zip) 的内容，
把完整文件夹放在可信项目下，入口应为 `.agents/skills/website-regression/SKILL.md`。
已有同名技能时请保留原件。可以说「用 `$website-regression` 查查为什么菜单点一下就关，按真实路径复测」。
从源码运行清单只需 Python 3.10 以上和标准库。

```sh
python skills/website-regression/scripts/guide.py --plan launch --lang zh --format markdown
python skills/website-regression/scripts/guide.py --plan live --lang zh --format markdown
python skills/website-regression/scripts/guide.py "点菜单没反应" --lang zh --limit 5
python skills/website-regression/scripts/guide.py --plan gallery --lang zh --format markdown
python skills/website-regression/scripts/guide.py --report inspection.json --lang zh
python skills/website-regression/scripts/guide.py --list --lang zh
```

`--all` 列出所有匹配，`--id AV-344` 定位一项，`--signals` 只看有浏览器检测信号的检查。
搜索会按短语、中文相邻字和近义词排序。找不到时可换更短的对象与动作。生成的清单初始都标为未执行。

## 接到已有 Playwright 测试

```sh
npm install --save-dev https://github.com/AstraVanX/astra-verify/releases/download/v0.2.0/astravanx-astra-verify-0.2.0.tgz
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

## 七组可以搬进自己项目的对照

[故障和修复用例](test/recipes.test.js) 覆盖连续选择、弹窗重开、点击按钮内的 SVG、请求乱序、图片重试、首次进入和回访，以及回车与点击提交的差异。
下载环节读取实际文件数据。复制环节只检查传给模拟复制函数的内容，不读取系统剪贴板。

```sh
npx playwright install chromium firefox webkit
npm test
node tools/build-demo.mjs --check
node tools/build-checks.mjs --check
python -m unittest discover -s test -p "test_*.py"
python tools/package_skill.py
```

设环境变量 `ENGINE` 可单独运行一个内核。修改观测逻辑或模板后，运行 `node tools/build-demo.mjs` 重建演示。修改检查库或其模板后运行 `node tools/build-checks.mjs`。
[英文说明与完整参数](README.md) · [提交复现](CONTRIBUTING.md) · [MIT 许可](LICENSE) · [Astra Skills](https://github.com/AstraVanX/astra-skills)
