# 沧海争锋 · 八人身份场

**[在线试玩](https://kimchou825.github.io/onepiecekill/)** · [v3.0 更新公告](docs/releases/v3.0.md) · [离线游玩](#离线游玩) · [对局指南](docs/play.md) · [角色图鉴](docs/generals/README.md) · [战绩与计分](docs/stats.md) · [开发指南](docs/development.md)

一款单人身份推理卡牌游戏。你和 7 名电脑玩家同桌，开局只有船长亮明身份。谁在救人，谁在拆船长的装备，都是判断敌友的线索。

在电脑或手机浏览器中打开即可游玩，支持横竖屏。网页版现有 **12 个扩展包、53 名可选角色和 15 名预告角色**，标准、军争、用间三个牌包共 **213 张牌**。

[![v3.0 实战画面中，一号位船长巴伦大男爵&莉莉康乃馨发动契约后手持 11 张牌，选中雷【杀】，蓝色虚线指向二号位偎取](docs/images/table.jpg)](https://kimchou825.github.io/onepiecekill/)

## 网页版更新

对局中的八张角色牌和[角色图鉴](docs/generals/README.md)都支持动态立绘。打开「幻」的[光月御田](docs/generals/phantom.md#oden)，可以看到他在沸油中托起木板。卡面每 6 秒循环一次，点放大可看高清静态原画。

[新版梯度榜](docs/tier-report.md)根据 80,000 局人机对战更新了 53 名角色的综合和四身份梯度，可与 [v3.0 的 52 人榜](https://github.com/kimchou825/onepiecekill/blob/v3.0/docs/tier-report.md)对照。

[杰伊戈路西亚·萨坦圣](docs/generals/nightmare.md#saturn)现已开放选用，首次上榜。他能用【契约】取消死亡并回满体力。对付他时，可以先用完其他牌，再单独对他出【杀】。这张牌结算后，【革职】会结束你的出牌阶段，你获得“广播”标记和【广播】技能，摸牌并临时提高手牌上限。弃牌阶段照常进行。

有了【广播】，用牌单独指定还没有标记的角色，就能让其摸牌、获得【毒】和标记。其他存活角色都有标记时，萨坦圣就会同时失去【契约】和【革职】。

男爵的摸牌技能已更名为【交易】，效果不变。上图和 v3.0 离线版沿用旧名【契约】。离线版仍有 52 名可选角色和 15 名预告角色。

## v3.0 新内容

| 新角色 | 怎么玩 |
| --- | --- |
| [偎取](docs/generals/phantom.md#kumadori) · 幻 | 开局发牌后洗入 6 张[【生命归还】](docs/play.md#生命归还)。谁用这张锦囊，偎取都摸一张牌。回合外受伤还能让伤害来源摸牌并翻面。 |
| [巴伦大男爵&莉莉康乃馨](docs/generals/evergreen.md#baron-and-lily) · 永恒青绿 | 用【重现】随机获得场上没有的技能，击杀其他角色后用【吞食】继承技能。上一轮未发动【吞食】，下一轮开始时会随机失去一个后天获得的技能。 |

两名新角色同桌时，男爵要格外小心。击杀偎取会先触发【筹款】，男爵失去全部技能，自然也无法再发动【吞食】。

- **角色调整**　路飞可自动收下每名对手每回合首次对他使用的实体【杀】。布鲁克【灵魂之王】满体力开局，日奈的【黒槛】改为按横置人数摸牌，布鲁诺的【门门】防御每轮限一次。
- **动态立绘**　在图鉴中查看[噩梦路飞和月光·莫利亚](docs/generals/nightmare.md)，在莫利亚详情页左右滑动查看僵尸。详情页卡面循环播放，点放大查看高清静态原画。牌桌八席都使用轻量动图，可在首页关闭动态立绘。
- **[v3.0 梯度榜](https://github.com/kimchou825/onepiecekill/blob/v3.0/docs/tier-report.md)**　按 80,000 局人机对战更新 52 名角色的综合和四身份梯度。可与 [v2.6 的 50 人榜](https://github.com/kimchou825/onepiecekill/blob/v2.6/docs/tier-report.md)对照。

[查看 v3.0 完整公告](docs/releases/v3.0.md) · [下载 v3.0 离线包](https://github.com/kimchou825/onepiecekill/archive/af72177fb9ee28f9150c071d428f425d59410c76.zip) · [查看 v2.6 历史公告](docs/releases/v2.6.md)

## 第一局怎么玩

点「开始游戏」，选择模式和角色。

- **常规模式**　随机分配身份，从 4 名候选角色中选 1 名。每张卡下方都标有该角色在当前身份的参考梯度。
- **自定义模式**　可逐席指定身份和角色，一号位固定为船长。想用喜欢的角色随机入座，先选「我的角色」，系统会从未指定角色的座位中抽取一席。

船长先行动，之后按逆时针顺序轮流行动。

1. **看牌。** 电脑悬停、手机长按明牌可查看牌效。点角色牌可查看技能、装备和状态。
2. **出牌。** 点手牌，按提示选择高亮目标，再点「出牌」。上图中，男爵已选中雷【杀】，蓝色虚线指向偎取。再点一次偎取即可取消选择，随后可以改选其他亮起的角色。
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

角色的势力与身份相互独立。上图中，男爵左上角的「贼」代表势力，左下角的「船」表示他是本局船长。偎取的「？」表示身份尚未公开。只有船长可以发动领袖技和船长技。每个限定技通常每局只能发动一次。偎取的【筹款】可以恢复一个已用限定技的一次使用机会。

## 角色与扩展包

[幻](docs/generals/phantom.md) · [燃烧生命](docs/generals/burning-life.md) · [异世之旅](docs/generals/otherworld-journey.md) · [生命游行](docs/generals/life-parade.md) · [噩梦降临](docs/generals/nightmare.md) · [破壳新生](docs/generals/new-beginnings.md)（即将推出） · [人人果实](docs/generals/human-human.md) · [囚徒困境](docs/generals/prisoners-dilemma.md) · [兄弟团圆](docs/generals/brothers-reunion.md) · [答案回答](docs/generals/answers.md) · [永恒青绿](docs/generals/evergreen.md) · [电波讯号](docs/generals/radio-signals.md)（即将推出）

在「角色图鉴」中可以按角色名、技能或标签搜索，还可按势力、能力、标签、霸气、性别、体力和形态组合筛选。已开放的角色可查看技能问答、调整记录和分身份梯度，也可直接点「自定义模式选用」。

**梯度榜和我的胜率为什么不同？** 梯度榜来自[模拟对局](docs/generals/README.md)，「对局数据分析」默认统计本机和已同步的个人战绩。玩家汇总和匿名上传目前暂停。详见[计分规则与数据说明](docs/stats.md)。

## 离线游玩

下载下表中的 ZIP，完整解压后用浏览器打开对应的 HTML 文件。每个正式版都已内嵌插画、字体和脚本。GitHub 发布页底部的 Source code 是源码包。

| 正式版公告 | 离线包 | 打开文件 | 可选角色 |
| --- | --- | --- | ---: |
| [v3.0](https://github.com/kimchou825/onepiecekill/releases/tag/v3.0) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/af72177fb9ee28f9150c071d428f425d59410c76.zip) | `onepiecekill-v3.0.html` | 52 |
| [v2.6](https://github.com/kimchou825/onepiecekill/releases/tag/v2.6) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/e4540dbae6bc385707250dab6eb123cf64558793.zip) | `onepiecekill-v2.6.html` | 50 |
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
