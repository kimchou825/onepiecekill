# 开发指南

[返回项目首页](../README.md) · [战绩后台部署与维护](community.md)

## 本地运行

下载并解压仓库，用浏览器打开根目录的 `index.html` 即可游玩。前端无需安装依赖或编译。若要在本地服务器上调试，在仓库根目录运行以下命令，然后访问 [localhost:3000](http://localhost:3000/)。

```bash
python3 -m http.server 3000
```

## 修改与测试

使用 Node.js 20 或更高版本，在仓库根目录执行以下命令。

```bash
node scripts/versions.js
node --test
git diff --check
```

第一条命令从游戏生成武将名单，从扩展包文档生成图鉴问答，再按文件内容更新首页引用的脚本和样式版本。新增或改名时一并提交生成的 `src/data/generals.json`，后台会从 GitHub 自动读取。只有 `src/js/game.js` 或 `src/js/deck.js` 的内容变化才会改变战绩筛选所用的规则版本。

在 `docs/generals/` 的扩展包文档中，Q&A 只收录讨论过并已确认的结算疑问，按技能归类。答案尽量简短，省去技能原文已讲清的内容，不写人机策略。问题和答案各占一行，中间留一行空引用。运行版本脚本后一起提交生成的 `src/js/hero-qa.js`，无需手动编辑该文件。

```md
> **Q**　从【兽类】变成【脚力】，别人到乔巴的距离会加 2 吗？
>
> **A**　只加 1。【脚力】暂时替换【兽类】，下次轮到乔巴时恢复。
```

## 打包离线版

```bash
node scripts/build.js
```

默认在当前目录生成 `沧海争锋.html`，包含脚本、样式、字体和内置插图。也可以指定输出路径，例如 `node scripts/build.js ./game.html`。离线版只显示个人战绩。

## 文件结构

以下路径均相对于仓库根目录。

| 文件 / 目录 | 说明 |
| --- | --- |
| `index.html` | 入口页面（由 `scripts/versions.js` 维护静态资源版本号） |
| `src/data/generals.json` | 战绩服务动态读取的武将名单，含供历史战绩校验的旧名 |
| `src/js/deck.js` | 213 张牌表与牌效定义（`name` 为内部标识，`label` 为显示牌名） |
| `src/js/game.js` | 武将、技能、回合流程、响应机制与电脑策略（基于生成器） |
| `src/js/app.js` | 牌桌交互、选将、提示、内置卡图与对局节奏控制 |
| `src/js/motion.js` | 指示线、飞牌与结算动画（不参与规则结算） |
| `src/js/stats.js` | 本地战绩、身份胜率排行与 CSV 导出 |
| `src/js/sync.js` | GitHub 私有仓库战绩合并与设备授权管理 |
| `src/js/community.js` | 匿名战绩上报与玩家汇总榜读取 |
| `src/css/style.css` | 牌桌视觉与窄屏响应式布局 |
| `scripts/versions.js` | 按文件内容摘要更新 `index.html` 中的资源缓存版本 |
| `scripts/build.js` | 打包独立离线单文件 `沧海争锋.html` |
| `assets/` | 本地字体子集（[Zhi Mang Xing](../assets/OFL-ZhiMangXing.txt)、[Ma Shan Zheng](../assets/OFL.txt)，SIL OFL 1.1）、武将立绘与卡牌插图 |
| `netlify/` | [玩家战绩后台](community.md)与自动部署过滤脚本 |
| `docs/generals/` | 按扩展包整理的武将图鉴 |
| `test/` | 规则、UI 与 500 局固定种子模拟测试 |

## 发布

GitHub Pages 从 `main` 分支的根目录自动发布，保留根目录的 `.nojekyll`。页面资源使用相对路径，以便在 `/onepiecekill/` 子路径下访问。

Netlify 单独托管战绩接口。单独新增武将或修改文档、界面、插图时会跳过后台构建。修改战绩校验、汇总逻辑或后台依赖时，参阅[自动发布范围](community.md#自动发布范围)。
