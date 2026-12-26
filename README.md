# 沧海争锋 · 八人身份场

**[在线试玩](https://kimchou825.github.io/onepiecekill/)** · [v2.4 更新公告](docs/releases/v2.4.md) · [离线游玩](#离线游玩) · [对局指南](docs/play.md) · [角色图鉴](docs/generals/README.md) · [战绩与计分](docs/stats.md) · [开发指南](docs/development.md)

一款单人身份推理卡牌游戏。你和 7 名电脑玩家同桌，开局只有船长亮明身份。谁在救人，谁在拆船长的装备，都是判断敌友的线索。

在电脑或手机浏览器中打开即可游玩，支持横竖屏。图鉴收录 **10 个扩展包、48 名可选角色和 15 名预告角色**，标准、军争、用间三个牌包共 **213 张牌**。

[![v2.3 八人身份场，南子担任船长，凭【花童】用梅花雷【杀】选中五号位的黑炭大蛇](docs/images/table.jpg)](https://kimchou825.github.io/onepiecekill/)

## 网页版更新

[最新梯度榜](docs/tier-report.md)收录全部 48 名可选角色，综合榜和四张身份榜共用 80,000 局人机模拟。贝波、犬岚、猫蝮蛇的【月狮】版本首次上榜。

[霜月康家](docs/generals/burning-life.md#yasuie)的基础体力降至 4。他和[南子](docs/generals/life-parade.md#toko)发动【爆笑】时，失去 1 点体力并摸三张牌后只需弃一张。[加洛特【月狮】](docs/generals/life-parade.md#carrot-sulong)的基础体力调整为 4，[蒙奇·D·路飞（兄弟团圆）](docs/generals/brothers-reunion.md#luffy)调整为 3。

[夏洛特·布蕾](docs/generals/otherworld-journey.md#brulee)保留【镜世】，两种【反射】每轮共用一次。移除【护兄】，改为每个出牌阶段可发动一次【镜镜】，弃一张牌，给自己或其他没有“镜”标记的角色补上标记。

「噩梦降临」新增[托特姆吉卡](docs/generals/nightmare.md#tot-musica)、[乌塔](docs/generals/nightmare.md#uta)、[拉斐特](docs/generals/nightmare.md#laffitte)、[赞高](docs/generals/nightmare.md#jango)四名预告角色，「幻」新增[利莫西弗·麒麟戈姆圣](docs/generals/phantom.md#killingham)预告。五名角色仅在图鉴中展示，立绘暂无。

「噩梦降临」新增[卡文迪许](docs/generals/nightmare.md#cavendish)预告。打开图鉴详情，左右滑动或点露出的牌角，即可在 3 体力的「海贼贵公子」卡文迪许和 4 体力的「隆美尔的镰鼬」白马之间切换。

「生命游行」的 10 名角色现已全部开放。[猫蝮蛇【月狮】](docs/generals/life-parade.md#nekomamushi-sulong)基础体力为 4。出牌阶段可发动【猫笑】弃置两张牌，自选是否摸一张牌。本回合使用的所有【杀】均无视防具且没有次数限制。

「噩梦降临」新增[噩梦路飞](docs/generals/nightmare.md#nightmare-luffy)和[月光·莫利亚](docs/generals/nightmare.md#moria)预告。两人均为贼势力，能力为特，基础体力分别为 1 和 3。

「生命游行」开放[犬岚【月狮】](docs/generals/life-parade.md#inuarashi-sulong)和[贝波【月狮】](docs/generals/life-parade.md#bepo-sulong)。

犬岚造成伤害后，若受伤角色在攻击范围内，可发动【犬斩】弃两张牌，用无视防具的雷【杀】追击。猫蝮蛇、犬岚、加洛特和贝克慕斯共用觉醒技【月狮】，回合开始时可选择是否判定。

贝波可用【求药】换牌，若能使用新牌的同名虚拟牌则立即使用。贝波可在其他角色濒死时发动【护主】救人并获得【月神】【月力】。v2.4 原版离线包保留发布时的 45 名可选角色。

## v2.4 新内容

「生命游行」开放[加洛特【月狮】](docs/generals/life-parade.md#carrot-sulong)和[贝克慕斯【月狮】](docs/generals/life-parade.md#pekoms-sulong)。变身后可发动【月神】，翻开牌堆顶 5 张牌，依次使用其中有合法目标的普通【杀】和雷【杀】。

[夏洛特·布蕾](docs/generals/otherworld-journey.md#brulee)在 v2.4 原版中新增【护兄】。【反射】可以弃牌保护多名持镜角色，也能把单目标手牌或技能改给另一名持镜角色。两种效果每轮各限一次。

v2.4 发布时的梯度榜覆盖当时的 45 名可选角色。[噩梦降临](docs/generals/nightmare.md)新增安普里奥·伊万科夫和哗哗【MMA】的预告。

[查看 v2.4 更新公告](docs/releases/v2.4.md) · [查看最新梯度榜](docs/tier-report.md) · [下载 v2.4 离线包](https://github.com/kimchou825/onepiecekill/archive/e06541299026a92b4dd808c14aec4acf439e789f.zip)

## 第一局怎么玩

点「开始游戏」，选择模式和角色。

- **常规模式**　随机分配身份，从 4 名候选角色中选 1 名。每张卡下方都标有该角色在当前身份的参考梯度。
- **自定义模式**　可逐席指定身份和角色，一号位固定为船长。想用喜欢的角色随机入座，先选「我的角色」，系统会从未指定角色的座位中抽取一席。

船长先行动，之后按逆时针顺序轮流行动。

1. **看牌。** 电脑悬停、手机长按明牌可查看牌效。点角色牌可查看技能、装备和状态。
2. **出牌。** 点手牌，按提示选择高亮目标，再点「出牌」。上图中，南子的【花童】让梅花雷【杀】不受距离限制。再点一次黑炭大蛇可取消选择，改点狂死郎就能换目标。
3. **结束回合。** 手动操作时，即使无牌可出也要点「结束回合」，再按提示弃牌。托管时电脑会自动弃牌并结束回合。
4. **响应其他玩家。** 需要响应时，选亮起的牌点「打出」，或点「放弃」。点对手的「？」可标记你猜测的身份，只有自己能看到。

> 右下角可调整倍速或开启托管。托管时，电脑也会决定是否发动技能，并代你选择目标和牌。左下角可[回放本局操作](docs/play.md#人机托管与回放)。要暂停，点左上角「沧海争锋」返回首页，再点「继续游戏」即可接着玩。**刷新页面或新开一局会清空当前对局和回放。**

## 胜利条件

| 身份 | 人数 | 获胜目标 |
| --- | ---: | --- |
| 船长 | 1 | 存活并消灭全部反贼和内奸。 |
| 忠臣 | 2 | 保护船长，协助消灭全部反贼和内奸。 |
| 反贼 | 4 | 击败船长，防止内奸成为唯一幸存者。 |
| 内奸 | 1 | 淘汰其他角色，最后与船长单挑并取胜。 |

角色的势力与身份相互独立。上图中，南子左上角的「民」是势力，左下角的「船」表示她本局担任船长。只有船长可以发动领袖技和船长技。每个限定技每局只能发动一次。

## 角色与扩展包

[幻](docs/generals/phantom.md) · [燃烧生命](docs/generals/burning-life.md) · [异世之旅](docs/generals/otherworld-journey.md) · [生命游行](docs/generals/life-parade.md) · [噩梦降临](docs/generals/nightmare.md)（即将推出） · [人人果实](docs/generals/human-human.md) · [囚徒困境](docs/generals/prisoners-dilemma.md) · [兄弟团圆](docs/generals/brothers-reunion.md) · [答案回答](docs/generals/answers.md) · [永恒青绿](docs/generals/evergreen.md)（即将推出）

在「角色图鉴」中可以按角色名、技能或标签搜索，还可同时筛选势力、能力、标签和霸气。已开放的角色可查看技能问答、调整记录和分身份梯度，也可直接点「自定义模式选用」。

**梯度榜和我的胜率为什么不同？** 梯度榜来自[模拟对局](docs/generals/README.md)，「对局数据分析」默认统计本机和已同步的个人战绩。玩家汇总和匿名上传目前暂停。详见[计分规则与数据说明](docs/stats.md)。

## 离线游玩

下载下表中的 ZIP，完整解压后用浏览器打开对应的 HTML 文件。每个正式版都已内嵌插画、字体和脚本。GitHub 发布页底部的 Source code 是源码包。

| 正式版公告 | 离线包 | 打开文件 | 可选角色 |
| --- | --- | --- | ---: |
| [v2.4](https://github.com/kimchou825/onepiecekill/releases/tag/v2.4) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/e06541299026a92b4dd808c14aec4acf439e789f.zip) | `onepiecekill-v2.4.html` | 45 |
| [v2.3](https://github.com/kimchou825/onepiecekill/releases/tag/v2.3) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/482f013de7553c4030c5e7616e37b742d78240a4.zip) | `onepiecekill-v2.3.html` | 43 |
| [v2.2](https://github.com/kimchou825/onepiecekill/releases/tag/v2.2) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/7fbbc0c282fbcc335a05190d52209beba9a0f9d4.zip) | `onepiecekill-v2.2.html` | 40 |
| [v2.1](https://github.com/kimchou825/onepiecekill/releases/tag/v2.1) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/592c97e3c1c358b3c74a1a13c89dc015ee0e9f7d.zip) | `onepiecekill-v2.1.html` | 39 |
| [v2.0](https://github.com/kimchou825/onepiecekill/releases/tag/v2.0) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/72e3c3e57c10d2f577d155b99ffe6124ea7843f6.zip) | `onepiecekill-v2.0.html` | 32 |
| [v1.0](https://github.com/kimchou825/onepiecekill/releases/tag/v1.0) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/9435baf97e52fd72ac1f8f4c0c4f9cf322f4f6d9.zip) | `onepiecekill-v1.0.html` | 15 |

想体验最新改动，也可以[下载主分支源码](https://github.com/kimchou825/onepiecekill/archive/refs/heads/main.zip)。完整解压后打开根目录的 `index.html`，保留同目录下的 `src` 和 `assets` 文件夹。

## 本地开发

前端无需安装依赖或编译。使用 Node.js 20 或更高版本，在仓库根目录运行以下命令。

```bash
node scripts/versions.js  # 更新角色名单、图鉴问答和静态资源版本
node --test               # 运行全部测试
git diff --check          # 检查改动中的空白字符
node scripts/build.js     # 将当前版本打包成单文件「沧海争锋.html」
```

[全部文档](docs/README.md) · [项目结构与发布流程](docs/development.md) · [战绩后台部署与维护](docs/community.md)
