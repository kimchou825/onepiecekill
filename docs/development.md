# 开发指南

[文档导航](README.md) · [项目首页](../README.md) · [武将图鉴](generals/README.md) · [玩家战绩后台](community.md)

[本地运行](#本地运行) · [修改与测试](#修改与测试) · [维护武将资料](#维护武将资料) · [打包离线版](#打包离线版) · [文件结构](#文件结构) · [发布](#发布)

## 本地运行

下载并解压[主分支源码](https://github.com/kimchou825/onepiecekill/archive/refs/heads/main.zip)，用浏览器打开根目录的 `index.html` 即可游玩。前端无需安装依赖或编译。

需要本地服务器时，在仓库根目录运行以下命令，然后打开 [localhost:3000](http://localhost:3000/)。

```bash
python3 -m http.server 3000 --bind 127.0.0.1
```

## 修改与测试

使用 Node.js 20 或更高版本，在仓库根目录执行以下命令。

```bash
node scripts/versions.js
node --test
git diff --check
```

修改单个武将时，可先运行对应的测试文件，例如 `node --test test/law.test.js`。完整测试还覆盖牌库、界面、战绩、离线打包和 500 局固定种子模拟。

### 生成文件

[版本脚本](../scripts/versions.js)按下表生成文件。提交前检查差异，将有变化的生成文件与对应源文件一并提交。

| 生成文件 | 内容来自哪里 |
| --- | --- |
| [src/data/generals.json](../src/data/generals.json) | 游戏中可选的武将进入 `active`，改名或移除的旧名保留在 `retired`，供后台核对历史战绩。 |
| [src/js/hero-qa.js](../src/js/hero-qa.js) | [问答脚本](../scripts/hero-qa.js)读取扩展包文档中的问答，按武将和技能分组。 |
| [index.html](../index.html) 中的版本信息 | 脚本、样式和武将立绘各自按内容更新缓存版本。战绩筛选使用的规则版本只取决于 `game.js` 和 `deck.js` 的内容。 |

## 维护武将资料

- **新增预告**　在 [app.js](../src/js/app.js) 的 `previewPacks` 中填写资料，在[武将图鉴](generals/README.md#扩展包)和对应扩展包中标明「即将推出」。预告武将不进入对局名单。
- **开放选用**　在 [game.js](../src/js/game.js) 中实现武将和技能，移除对应预告，补齐测试、图鉴索引和扩展包文档。检查入口页中的名单与开放状态。
- **调整技能或属性**　同步修改扩展包中的原文、相关问答和测试。按[项目约定](../AGENTS.md#武将调整记录)在 [hero-history.js](../src/js/hero-history.js) 中记录调整，按北京时间合并同一武将当天的改动。
- **更换立绘**　更新 [assets/generals](../assets/generals/) 下的图片。若文件名变化，还需更新武将配置和文档中的插画链接。即使同名替换也要运行版本脚本。

### 扩展包与问答格式

参照[燃烧生命](generals/burning-life.md)。包首表格列出武将、势力、基础体力和能力，武将名链接到对应锚点。武将用二级标题，技能用三级标题。衍生技在标题的全角括号中注明来源及适用点数。技能正文保留原文。

问答放在相应技能下，只收录已确认且容易产生歧义的结算问题，不写人机策略。问题和答案各占一行，用空引用行分隔。示例取自[乔巴的【蓝波】](generals/human-human.md#蓝波)。

```md
> **Q**　从【兽类】变成【脚力】，别人到乔巴的距离会加 2 吗？
>
> **A**　只加 1。【脚力】暂时替换【兽类】，下次轮到乔巴时恢复。
```

## 打包离线版

更新生成文件后运行以下命令。

```bash
node scripts/build.js
```

默认在当前目录生成 `沧海争锋.html`，内含脚本、样式、字体和内置插图。也可以用 `node scripts/build.js ./game.html` 指定输出路径。在断网状态下单独打开生成的 HTML，即可检查首页、图鉴和对局。离线版只显示个人战绩。

## 文件结构

| 要修改的内容 | 主要文件 |
| --- | --- |
| 页面与布局 | [index.html](../index.html) · [style.css](../src/css/style.css) |
| 选将、牌桌交互、提示与节奏 | [app.js](../src/js/app.js) · [motion.js](../src/js/motion.js)（指示线、飞牌与结算动画） |
| 武将、回合、响应与人机策略 | [game.js](../src/js/game.js) · [hero-history.js](../src/js/hero-history.js)（调整记录与梯度） |
| 牌库与牌效 | [deck.js](../src/js/deck.js) 中的 `name` 是内部标识，`label` 是显示牌名。 |
| 个人战绩、CSV 与设备同步 | [stats.js](../src/js/stats.js) · [sync.js](../src/js/sync.js) |
| 匿名上报与榜单 | [community.js](../src/js/community.js) · [Netlify 后台](../netlify/) |
| 立绘、卡图与字体 | [assets](../assets/) · 字体许可 [Zhi Mang Xing](../assets/OFL-ZhiMangXing.txt) 和 [Ma Shan Zheng](../assets/OFL.txt) |
| 构建与测试 | [构建脚本](../scripts/build.js) · [版本脚本](../scripts/versions.js) · [测试目录](../test/) |

## 发布

GitHub Pages 从 `main` 分支的根目录自动发布游戏。保留根目录的 `.nojekyll`，页面资源使用相对路径，以便在 `/onepiecekill/` 子路径下访问。

Netlify 单独托管战绩接口。只改文档、界面或立绘通常会跳过后台构建。修改战绩校验、汇总逻辑或后台依赖时，参阅[自动发布范围](community.md#自动发布范围)。
