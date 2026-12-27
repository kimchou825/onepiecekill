# 沧海争锋 · 八人身份场

**[在线试玩](https://kimchou825.github.io/onepiecekill/)** · [v2.5 更新公告](docs/releases/v2.5.md) · [离线游玩](#离线游玩) · [对局指南](docs/play.md) · [角色图鉴](docs/generals/README.md) · [战绩与计分](docs/stats.md) · [开发指南](docs/development.md)

一款单人身份推理卡牌游戏。你和 7 名电脑玩家同桌，开局只有船长亮明身份。谁在救人，谁在拆船长的装备，都是判断敌友的线索。

在电脑或手机浏览器中打开即可游玩，支持横竖屏。网页版图鉴收录 **11 个扩展包、50 名可选角色和 16 名预告角色**，标准、军争、用间三个牌包共 **213 张牌**。

[![八人身份场，户子担任船长，凭【花童】用梅花雷【杀】选中五号位的黑炭大蛇](docs/images/table.jpg)](https://kimchou825.github.io/onepiecekill/)

## 网页版更新

下一个扩展包[「电波讯号」](docs/generals/radio-signals.md)已在图鉴中预告，角色为摩根斯、斯潘达姆和山治【阿拉巴斯坦】。

「永恒青绿」的荒牧和宾兹首次上榜。[最新梯度榜](docs/tier-report.md)根据 80,000 局人机对战更新了全部 50 名可选角色的综合梯度和四种身份梯度。v2.5 原版离线包仍有 48 名可选角色。

- [荒牧](docs/generals/evergreen.md#aramaki)摸牌阶段摸到的牌会带上“芽”，不计入手牌上限。别人拆掉这些牌或拿走后使用，只要牌进入弃牌堆时仍有“芽”，荒牧就能收回。每次洗牌完成后，所有牌上的“芽”都会消失。出牌阶段或濒死时可发动一次【森森】，将体力回复至上限，随后失去其他所有技能。
- [宾兹](docs/generals/evergreen.md#binz)免疫连环传导和雷电伤害，受到火焰伤害时多受 1 点。出牌阶段开始时可发动【蔓生】。例如场上有 8 人、3 个势力时，宾兹可指定 2 名其他角色，亮出 8 张牌，由这两人按座次各选一张。

## v2.5 新内容

「生命游行」新增三名可选角色，全包 10 人现已开放。

| 新角色 | 基础体力 | 怎么玩 |
| --- | ---: | --- |
| [贝波【月狮】](docs/generals/life-parade.md#bepo-sulong) | 3 | 用【求药】换牌，若能使用新牌的同名虚拟牌就立即使用。其他角色濒死时，可用【护主】救人并获得【月神】【月力】。 |
| [犬岚【月狮】](docs/generals/life-parade.md#inuarashi-sulong) | 4 | 造成伤害后，可用【犬斩】弃两张牌，对攻击范围内的受伤目标追加一张无视防具的雷【杀】。出牌阶段仍需有出杀次数。 |
| [猫蝮蛇【月狮】](docs/generals/life-parade.md#nekomamushi-sulong) | 4 | 发动【猫笑】弃两张牌，可选择摸一张牌。本回合使用的所有【杀】均无视防具且没有次数限制。 |

[夏洛特·布蕾](docs/generals/otherworld-journey.md#brulee)的两种【反射】每轮共用一次，可主动用【镜镜】给自己或他人补镜。[霜月康家](docs/generals/burning-life.md#yasuie)和[户子](docs/generals/life-parade.md#toko)发动【爆笑】时，失去 1 点体力并摸三张牌后只需弃一张。

[v2.5 发布时的 48 人榜](https://github.com/kimchou825/onepiecekill/blob/v2.5/docs/tier-report.md)保留了当时的模拟结果，可与 [v2.4 的 45 人榜](https://github.com/kimchou825/onepiecekill/blob/v2.4/docs/tier-report.md)对照。

[查看 v2.5 完整公告](docs/releases/v2.5.md) · [下载 v2.5 离线包](https://github.com/kimchou825/onepiecekill/archive/11cca3432991c8a3302ed796913592b795989193.zip) · [查看 v2.4 历史公告](docs/releases/v2.4.md)

## 第一局怎么玩

点「开始游戏」，选择模式和角色。

- **常规模式**　随机分配身份，从 4 名候选角色中选 1 名。每张卡下方都标有该角色在当前身份的参考梯度。
- **自定义模式**　可逐席指定身份和角色，一号位固定为船长。想用喜欢的角色随机入座，先选「我的角色」，系统会从未指定角色的座位中抽取一席。

船长先行动，之后按逆时针顺序轮流行动。

1. **看牌。** 电脑悬停、手机长按明牌可查看牌效。点角色牌可查看技能、装备和状态。
2. **出牌。** 点手牌，按提示选择高亮目标，再点「出牌」。上图中，户子的【花童】让梅花雷【杀】不受距离限制。再点一次黑炭大蛇可取消选择，改点狂死郎就能换目标。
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

角色的势力与身份相互独立。上图中，户子左上角的「民」是势力，左下角的「船」表示她本局担任船长。只有船长可以发动领袖技和船长技。每个限定技每局只能发动一次。

## 角色与扩展包

[幻](docs/generals/phantom.md) · [燃烧生命](docs/generals/burning-life.md) · [异世之旅](docs/generals/otherworld-journey.md) · [生命游行](docs/generals/life-parade.md) · [噩梦降临](docs/generals/nightmare.md)（即将推出） · [人人果实](docs/generals/human-human.md) · [囚徒困境](docs/generals/prisoners-dilemma.md) · [兄弟团圆](docs/generals/brothers-reunion.md) · [答案回答](docs/generals/answers.md) · [永恒青绿](docs/generals/evergreen.md) · [电波讯号](docs/generals/radio-signals.md)（即将推出）

在「角色图鉴」中可以按角色名、技能或标签搜索，还可按势力、能力、标签、霸气、性别、体力和形态组合筛选。已开放的角色可查看技能问答、调整记录和分身份梯度，也可直接点「自定义模式选用」。

**梯度榜和我的胜率为什么不同？** 梯度榜来自[模拟对局](docs/generals/README.md)，「对局数据分析」默认统计本机和已同步的个人战绩。玩家汇总和匿名上传目前暂停。详见[计分规则与数据说明](docs/stats.md)。

## 离线游玩

下载下表中的 ZIP，完整解压后用浏览器打开对应的 HTML 文件。每个正式版都已内嵌插画、字体和脚本。GitHub 发布页底部的 Source code 是源码包。

| 正式版公告 | 离线包 | 打开文件 | 可选角色 |
| --- | --- | --- | ---: |
| [v2.5](https://github.com/kimchou825/onepiecekill/releases/tag/v2.5) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/11cca3432991c8a3302ed796913592b795989193.zip) | `onepiecekill-v2.5.html` | 48 |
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
