# 开发指南

[文档导航](README.md) · [项目首页](../README.md) · [角色图鉴](generals/README.md) · [玩家战绩后台](community.md)

[本地运行](#本地运行) · [修改与测试](#修改与测试) · [维护角色资料](#维护角色资料) · [打包离线版](#打包离线版) · [文件结构](#文件结构) · [发布](#发布)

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

修改单个角色时，可先运行对应的测试文件，例如 `node --test test/law.test.js`。完整测试还覆盖牌库、界面、战绩、离线打包和 500 局固定种子模拟。

[图鉴测试](../test/catalog.test.js)会核对扩展包索引、包内角色表和游戏名单。新增角色或开放选用时，同步更新图鉴和对局资料即可，无需在测试中另写一份预告名单。

### 生成文件

[版本脚本](../scripts/versions.js)按下表生成文件。提交前检查差异，将有变化的生成文件与对应源文件一并提交。

| 生成文件 | 内容来自哪里 |
| --- | --- |
| [src/data/generals.json](../src/data/generals.json) | 游戏中可选的角色进入 `active`，改名或移除的旧名保留在 `retired`，供后台核对历史战绩。 |
| [src/js/hero-qa.js](../src/js/hero-qa.js) | [问答脚本](../scripts/hero-qa.js)读取扩展包文档中的问答，按角色和技能分组。 |
| [卡片预览图](../assets/previews/)和[首屏样式](../src/css/previews.css) | [预览图脚本](../scripts/previews.js)按原画比例生成静态 WebP。普通预览宽 360 像素，高清预览按取景倍率生成，裁切后保留至少 512 像素宽。首页背景和图鉴默认立绘还会生成内嵌小图，下载期间先显示小图。点放大使用静态原画。 |
| [动态立绘](../assets/animations/) | 放入与原画同名的 420 × 560 循环 WebP（15 帧/秒，共 90 帧），再运行版本脚本。图鉴列表和自定义选角列表使用静态图，角色详情只播放正面卡片的原版动图。 |
| [牌桌动图](../assets/table-loops/) | [版本脚本](../scripts/versions.js)按原动图版本为可选角色和各形态生成 168 × 224 的循环 WebP。新增或替换时需要 ImageMagick 7 和带 libwebp_anim 的 FFmpeg。常规四选一、选角预览和八人牌桌先显示静态图，再错开加载小动图。刷新牌桌时保留图片节点，切换形态时再换图。 |
| [index.html](../index.html) 中的版本信息 | 脚本、样式和角色立绘各自按内容更新缓存版本。战绩筛选使用的规则版本取决于 `game.js`、`deck.js` 及可选角色中的霸王色名单。 |

## 维护角色资料

- **逐人核对**　按[新增角色约定](../AGENTS.md#新增角色)检查每个剧情版本的称号、势力、标签和霸气。对照角色经历检查漏标与剧透，核对技能联动，并验证图鉴详情与筛选。
- **登记种族**　每名可选、预告和衍生角色的 `tags` 至少包含一个种族。新种族需同步登记到 [hero-profiles.js](../src/js/hero-profiles.js) 的 `raceTags`。测试会按角色名检查种族是否能被识别，双种族应保留两项。
- **登记霸气**　按角色在该时期、该形态下拥有的霸气，在 [hero-profiles.js](../src/js/hero-profiles.js) 的 `haki` 中登记。已确认的先天霸王色不要求每种形态都展示过，后期习得的霸气不提前标注。测试会检查全部可选和预告角色的完整名称与「见武霸」顺序。【霸王】按「霸」徽章判断翻面范围，【契约】按伤害来源的「霸」徽章判断是否回复，见闻色、武装色及预告角色的霸气不影响规则版本。
- **新增预告**　在 [hero-profiles.js](../src/js/hero-profiles.js) 的 `previewPacks` 中填写资料，在[角色图鉴](generals/README.md#扩展包)和对应扩展包中标明「即将推出」。预告角色不进入对局名单。
- **开放选用**　在 [game.js](../src/js/game.js) 中实现角色和技能，移除对应预告，补齐测试、图鉴索引和扩展包文档。检查入口页中的名单与开放状态。改名时同步检查 [stats.js](../src/js/stats.js) 中的旧名合并规则和[后台名单](community.md#改名与预告)。
- **调整技能或属性**　用户给出技能描述时，可直接按所给原文修改，无需重复确认。未给出新描述时，保留游戏内和扩展包中的技能原文。批准改结算、测试或上线不代表同意改写描述。发现错别字、歧义或表述不合理时，可指出问题并给出建议稿。凡是与用户所给原文或现有原文不同的改写，都要先征得用户同意。结算变化写入相关问答和调整记录，并同步更新测试。按[项目约定](../AGENTS.md#角色调整记录)在 [hero-history.js](../src/js/hero-history.js) 中记录调整，按北京时间合并同一角色当天的改动。
- **更换立绘**　更新 [assets/generals](../assets/generals/) 下的图片。若文件名变化，还需更新角色配置和文档中的插画链接。即使同名替换也要运行版本脚本。新增或更换图片以及补齐缺失的预览图时需要 ImageMagick 7 的 `magick` 命令。预览图已随仓库提供，日常运行游戏和打包离线版无需安装 ImageMagick。
- **检查卡面取景**　参照小紫、狂死郎和托特姆吉卡第三阶段的卡面比例，突出脸部、上半身和标志性动作，给头顶和两侧留出空间。按各形态的原画构图分别调整缩放比例和中心。确认势力、预告角标和名字不遮脸。采用近景时，在 [hero-profiles.js](../src/js/hero-profiles.js) 的 `previewScale` 中按原图文件名（去掉扩展名）登记总放大倍率，含动图对齐缩放。运行 `node scripts/versions.js` 从原画生成高清静图，并在高像素密度屏幕上检查清晰度。
- **检查放大构图**　保留原图文件。在 [style.css](../src/css/style.css) 中为列表、详情和放大框共用同一组 `transform` 和 `transform-origin`，长图可用 `object-position` 对齐动图。参考托特姆吉卡各阶段，在手机和电脑上逐一检查主卡、衍生角色和各形态，确保静图、动图和高清大图切换时保持相同的 3:4 取景。

### 扩展包与问答格式

参照[燃烧生命](generals/burning-life.md)。包首表格列出角色、势力、基础体力和能力，角色名链接到对应锚点。角色用二级标题，技能用三级标题。衍生技在标题的全角括号中注明来源及适用点数。技能正文保留原文。

技能时机中的「出牌阶段」默认指技能拥有者自己的出牌阶段。每个出牌阶段各可发动一次，统一写「出牌阶段限一次，」，用 `phaseUsed` 记录次数。额外出牌阶段重新计次，持续至回合结束的效果仍保留。涉及其他角色的阶段时写明主体。参见《三国杀规则集》整理版的[阶段定义](https://github.com/kuangshen04/sgsrules/blob/5e0ea3ae2954bba63c48db96081710ca1ab7d33d/docs/book/ch03/6-game-flow-terms.md#L45)和[【酒】的两种用法](https://github.com/kuangshen04/sgsrules/blob/5e0ea3ae2954bba63c48db96081710ca1ab7d33d/docs/book/ch05/3-basic-cards.md#L102-L119)。

问答放在相应技能下，只收录已确认且容易产生歧义的结算问题，不写人机策略。问题和答案各占一行，用空引用行分隔。示例取自[乔巴的【蓝波】](generals/human-human.md#蓝波)。

```md
> **Q**　从【兽类】变成【脚力】，别人到乔巴的距离会加 2 吗？
>
> **A**　只加 1。【脚力】暂时替换【兽类】，下次轮到乔巴时恢复。
```

### 更新参考梯度

五张榜单和模拟条件记录在 [hero-history.js](../src/js/hero-history.js)。更新时核对综合榜与四个身份榜的角色名单、[首页](../index.html)显示的局数，以及[图鉴中的采样版本和分档说明](generals/README.md#参考梯度)。若采样后又改了技能，在公告中说明哪些调整尚未反映到榜单。

[forecast.js](../scripts/forecast.js) 专门统计诺兰度【大话】随机指定目标时的首位阵亡情况，不生成梯度榜。

## 打包离线版

更新生成文件后运行以下命令。

```bash
node scripts/build.js
```

默认在当前目录生成 `沧海争锋.html`，内含脚本、样式、字体和内置插图。也可以用 `node scripts/build.js ./game.html` 指定输出路径。在断网状态下单独打开生成的 HTML，即可检查首页、图鉴和对局。离线版只显示个人战绩。

全部动图内嵌后，HTML 超过 GitHub 仓库的单文件上限。制作正式版 ZIP 时，用下列命令将动图复制到 HTML 旁的 `assets/animations` 和 `assets/table-loops` 目录。请使用空的输出目录，打包和移动时保留这两个目录。

```bash
node scripts/build.js --external-loops ./offline/onepiecekill-v3.2.html
```

断网检查图鉴详情和八人牌桌时，确认两处均能播放动态立绘。默认命令仍可生成包含所有动图的单文件。

## 文件结构

| 要修改的内容 | 主要文件 |
| --- | --- |
| 页面与布局 | [index.html](../index.html) · [style.css](../src/css/style.css) |
| 选择角色、牌桌交互、提示与节奏 | [app.js](../src/js/app.js) · [motion.js](../src/js/motion.js)（指示线、飞牌与结算动画） |
| 角色预告与霸气 | [hero-profiles.js](../src/js/hero-profiles.js) |
| 角色、回合、响应与人机策略 | [game.js](../src/js/game.js) · [hero-history.js](../src/js/hero-history.js)（调整记录与梯度） |
| 牌库与牌效 | [deck.js](../src/js/deck.js) 中的 `name` 是内部标识，`label` 是显示牌名。 |
| 个人战绩、CSV 与设备同步 | [stats.js](../src/js/stats.js) · [sync.js](../src/js/sync.js) |
| 匿名上报与榜单 | [community.js](../src/js/community.js) · [Netlify 后台](../netlify/) |
| 立绘、卡图与字体 | [assets](../assets/) · 字体许可 [Zhi Mang Xing](../assets/OFL-ZhiMangXing.txt) 和 [Ma Shan Zheng](../assets/OFL.txt) |
| 构建与测试 | [构建脚本](../scripts/build.js) · [版本脚本](../scripts/versions.js) · [测试目录](../test/) |

牌面使用的 [ma.woff](../assets/ma.woff) 是 Ma Shan Zheng 2.003 的子集。原字库缺少「骍」和「釭」，这两个字分别取自同款字体的「骝、锌」和「金、虹」的部件，按牌面字号调整了比例。重新裁减字库时请保留这两个补字。更新字体后，将 [style.css](../src/css/style.css) 中对应的 `?v=` 改为字体文件 SHA-256 的前 12 位，再运行 `node scripts/versions.js`。运行 `node --test test/web.test.js` 可检查所有印刷牌名是否缺字。

## 发布

GitHub Pages 从 `main` 分支的根目录自动发布游戏。保留根目录的 `.nojekyll`，页面资源使用相对路径，以便在 `/onepiecekill/` 子路径下访问。

Netlify 单独托管战绩接口。只改文档、界面或立绘通常会跳过后台构建。修改战绩校验、汇总逻辑或后台依赖时，参阅[自动发布范围](community.md#自动发布范围)。

### 更新公告写法

每个正式版在 `docs/releases/vX.Y.md` 维护一份面向玩家的公告，参照 [v2.2](releases/v2.2.md)。按[用词约定](../AGENTS.md#用词约定)统一使用「角色」「角色牌」。以相邻正式版标签之间的实际变化为准，合并同一功能的多次修改，略去已撤回的方案、纯重构和空栏目。

| 顺序 | 内容 | 写法 |
| --- | --- | --- |
| 1 | 标题与摘要 | 一级标题用「沧海争锋 vX.Y 正式版」。随后放试玩、离线下载、图鉴和对局指南。写明北京时间发布日期、对比版本和最重要的变化，分别统计可选与预告角色。 |
| 2 | 新角色 | 写清哪些角色本版开放选用，标明扩展包、势力、体力和能力。按技能概括触发条件和结果，容易误解的数字给一个对局例子。新角色在本版内的改动合并到最终技能中。 |
| 3 | 角色调整 | 对照[角色调整记录](../src/js/hero-history.js)，按完整角色名区分不同版本。标注加强、削弱、平调或 Bug 修复。写清原效果、新效果和实际影响，尤其注意时点、次数和目标。单纯改写说明时写明判定是否改变。 |
| 4 | 功能、规则、人机与修复 | 新功能写入口和用法，规则写适用范围，人机写何时会如何选择。修复写触发场景、原有问题和修复后的表现。涉及梯度榜时，注明模拟局数、对比哪期榜单及未纳入的后续调整。 |
| 5 | 预告与网页更新 | 预告、立绘和别名单列，注明尚未开放的角色。正式版发布后新增的网页功能如需补记，另列「发布后网页更新」，写明日期和离线包是否包含。 |
| 6 | 离线游玩与完整改动 | 给出固定版本的 ZIP、解压后打开的 HTML 文件名及相邻版本比较链接。图鉴和规则链接固定到对应版本标签。 |

例如，写「【背刺】从【杀】命中后取牌改为对方响应前取牌。对方出【闪】，蒂奇仍保留拿到的牌」，玩家就能判断手中的【闪】能防住什么。

### 正式版核对清单

1. **确定范围。** 以正式版标签为准。回查 v2.2 时使用 `git log --oneline v2.1..v2.2` 和 `git diff v2.1 v2.2 -- src docs`。按最终效果整理新增角色、预告、技能、标签、界面、人机和修复，区分预告与可选名单。
2. **核对入口。** 检查首页标题、版本角标、[项目首页](../README.md)、[文档导航](README.md)、[图鉴](generals/README.md)与各扩展包的开放状态。运行 `node scripts/versions.js` 更新资源版本。
3. **每版重拍封面。** 在立绘、界面和特效定稿后，用待发布版本实际开局，优先展示本版新角色或改动。截取清晰完整的牌桌，替换 [主图](images/table.jpg)。同步修改 [README](../README.md) 和[对局指南](play.md#查看牌桌)的图片替代文字与示例，逐项核对角色、手牌、标记和目标。若截图后画面又有变化，重新拍摄。
4. **打标签前检查。** 在仓库根目录运行 `sha256sum docs/images/table.jpg`，将版本号和图片摘要追加到[封面记录](images/covers.json)，保留历版记录。运行[完整测试和差异检查](#修改与测试)，确认本版没有沿用旧图，并核对对局、梯度、图鉴问答与离线包。将新图、说明和记录一并提交后再打标签。
5. **核对下载。** 从对应版本源码[构建离线包](#打包离线版)。正式版 ZIP 链接固定到 `offline` 分支上该版的提交，避免后续更新改变旧版下载内容。源码标签对应 `main` 上的版本提交。两者指向不同的文件树。使用 `--external-loops` 时，除 HTML 外，还要核对解压后的两个动图目录与构建结果一致。
6. **同步公告。** [v2.2 公告正文](releases/v2.2.md)与 [GitHub Release](https://github.com/kimchou825/onepiecekill/releases/tag/v2.2) 保持一致，一级标题对应发布页标题。修订公告后核对下载地址、版本标签和线上部署。在 GitHub 仓库首页和对局指南确认新封面显示正常。

以 v2.2 为例，在该标签的干净工作区完成构建后，以下两个 Git 对象编号应一致。第二条查询需要本地已获取该版离线提交。

```bash
node scripts/build.js /tmp/onepiecekill-v2.2.html
git hash-object /tmp/onepiecekill-v2.2.html
git rev-parse 7fbbc0c282fbcc335a05190d52209beba9a0f9d4:onepiecekill-v2.2.html
```
