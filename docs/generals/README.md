# 武将图鉴

[文档导航](../README.md) · [项目首页](../../README.md) · [对局指南](../play.md) · [战绩与计分](../stats.md)

## 扩展包

点击包名查看全包资料，点击武将名直达个人条目。当前可选 **39 名**，另有 **13 名**即将推出。

| 扩展包 | 武将 |
| --- | --- |
| [幻](phantom.md) | [光月御田](phantom.md#oden)、[马歇尔·D·蒂奇](phantom.md#teach)、[偎取](phantom.md#kumadori)（即将推出） |
| [燃烧生命](burning-life.md) | [唐吉诃德·罗西南迪](burning-life.md#rosinante)、[文斯莫克·索拉](burning-life.md#sora)、[佩德洛](burning-life.md#pedro)、[波特卡斯·D·露玖](burning-life.md#rouge)、[贝尔梅尔](burning-life.md#bellemere)、[希鲁鲁克](burning-life.md#hiriluk)、[乙姬](burning-life.md#otohime)、[蒙布朗·诺兰度](burning-life.md#noland)、[费舍尔·泰格](burning-life.md#tiger)、[霜月康家](burning-life.md#yasuie) |
| [异世之旅](otherworld-journey.md) | [夏洛特·布蕾](otherworld-journey.md#brulee)、[夏洛特·蒙多尔](otherworld-journey.md#mont-dor)、[田中先生](otherworld-journey.md#tanaka)、[佩罗娜](otherworld-journey.md#perona)、[布鲁诺](otherworld-journey.md#blueno)、[布鲁克](otherworld-journey.md#brook)、[卡彭·贝基](otherworld-journey.md#bege)、[特拉法尔加·罗](otherworld-journey.md#law)、[赛尼奥尔·皮克](otherworld-journey.md#senor-pink)、[光月时](otherworld-journey.md#toki) |
| [生命游行](life-parade.md) | [布鲁克【灵魂之王】](life-parade.md#soul-king)<br>即将推出　[小紫](life-parade.md#komurasaki)、[南子](life-parade.md#toko)、[狂死郎](life-parade.md#kyoshiro)、[黑炭大蛇](life-parade.md#orochi)、[加洛特【月狮】](life-parade.md#carrot-sulong)、[贝克慕斯【月狮】](life-parade.md#pekoms-sulong)、[贝波【月狮】](life-parade.md#bepo-sulong)、[犬岚【月狮】](life-parade.md#inuarashi-sulong)、[猫蝮蛇【月狮】](life-parade.md#nekomamushi-sulong) |
| [人人果实](human-human.md) | [托尼·托尼·乔巴](human-human.md#chopper)、[战国](human-human.md#sengoku)、[牛鬼丸](human-human.md#gyukimaru)、[蒙奇·D·路飞【五档】](human-human.md#luffy-gear5) |
| [囚徒困境](prisoners-dilemma.md) | [雷藏](prisoners-dilemma.md#raizo)、[福禄寿](prisoners-dilemma.md#fukurokuju)、[缇娜](prisoners-dilemma.md#hina) |
| [兄弟团圆](brothers-reunion.md) | [波特卡斯·D·艾斯](brothers-reunion.md#ace)、[萨博](brothers-reunion.md#sabo)、[蒙奇·D·路飞](brothers-reunion.md#luffy) |
| [答案回答](answers.md) | [艾斯【少年】](answers.md#young-ace)、[蒙奇·D·路飞【顶上战争】](answers.md#marineford-luffy)、[爱德华·纽盖特](answers.md#newgate)、[斯库亚德](answers.md#squard)、[蒙奇·D·卡普](answers.md#garp)、[卡利·达旦](answers.md#dadan) |
| [永恒青绿](evergreen.md)（即将推出） | [荒牧](evergreen.md#aramaki)、[宾兹](evergreen.md#binz)、[巴伦大男爵&莉莉康乃馨](evergreen.md#baron-and-lily) |

## 在游戏中查武将

在首页打开「角色图鉴」，可按武将名、称号、技能或标签搜索，也可以按势力筛选。点开武将后可查看技能原文。已开放的武将可直接点「自定义模式选用」。

| 想查什么 | 入口 |
| --- | --- |
| 伤害、判定或技能互动如何结算 | 武将详情 → Q&A |
| 不同身份下的表现 | 图鉴 → 梯度榜，或查看详情中的[参考梯度](#参考梯度) |
| 自己的对局表现 | 武将详情 → 胜率，查看综合与四种身份的[个人战绩](../stats.md#查看排行榜) |
| 某次更新改了什么 | 武将详情 → 调整记录，或在图鉴首页看[全部调整](#调整记录) |

## 参考梯度

梯度榜根据模拟对局分档，分为综合、船长、忠臣、反贼和内奸五个榜。常规模式选将时，候选卡显示本局身份对应的档位。未上榜显示「待评」。同档不分先后。

**梯度和胜率的数据来源不同。** 模拟结果不计入玩家战绩。图鉴中的胜率来自个人战绩。从「对局数据分析」点开武将时，胜率沿用当前的数据来源、座位和对局范围。

<details>
<summary>查看本期模拟样本和分档算法</summary>

本期按版本 `dca8034` 模拟 40,000 局。每局从 39 名可选武将中随机抽取 8 名，由人机操作。五张榜单使用同一批对局。本期反贼获胜 26,885 局，主忠获胜 11,688 局，内奸获胜 1,427 局，无平局。

先在各身份内分别将胜率、场均得分换算成距平均值的标准差数，再按 60% 和 40% 加权。综合榜取四个身份的加权结果平均值，各榜分别分档。

</details>

## 调整记录

在「角色图鉴」点「武将调整记录」。记录按北京时间从新到旧排列，同日依次显示加强、削弱、平调和 Bug 修复，同类按图鉴顺序排列。

- **看改动**　每名武将每天合并为一条记录，先列属性，再按技能顺序对比当天首次修改前和最终生效的效果。加粗处为变化内容。
- **看分类**　筛选依据是武将当天的总体评价。若同时有加强和削弱，以影响较大的一项为准，得失相当时归为平调。只有修复时归为 Bug 修复。
- **查历史**　筛选后仍可看到当天的完整记录。[调整记录源文件](../../src/js/hero-history.js)随游戏版本保存，不收录人机策略调整。

## 牌的范围

| 技能用语 | 对应区域 |
| --- | --- |
| 手牌 | 手牌区 |
| 一名角色的牌 | 手牌区、装备区 |
| 一名角色区域内的牌 | 手牌区、装备区、判定区 |

木牛存牌可如手牌般使用或打出，但不属于手牌。用语参考《三国杀官方规则集》V2.2 的公开整理本，见[区域定义](https://github.com/zz412000428/sgsrule/blob/master/Chapter2/Section3.md#L18-L53)与[角色的牌](https://github.com/zz412000428/sgsrule/blob/master/Chapter2/Section5.md#L21-L26)。

[返回扩展包目录](#扩展包) · [查看技能与选人规则](../play.md#技能与选人)
