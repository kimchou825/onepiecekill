# 沧海争锋 · 八人身份场

**[在线试玩](https://kimchou825.github.io/onepiecekill/)** · [v3.2 更新公告](docs/releases/v3.2.md) · [离线游玩](#离线游玩) · [对局指南](docs/play.md) · [角色图鉴](docs/generals/README.md) · [战绩与计分](docs/stats.md) · [开发指南](docs/development.md)

一款单人身份推理卡牌游戏。你和 7 名电脑玩家同桌，开局只有船长亮明身份。谁在救人，谁在拆船长的装备，都是判断敌友的线索。

在电脑或手机浏览器中打开即可游玩，支持横竖屏。v3.2 网页端收录 **17 个扩展包、58 名可选角色和 37 名预告角色**，标准、军争、用间三个牌包共 **213 张牌**。

[![v3.2 实战画面中，一号位船长噩梦路飞有 2 点体力、1 点护甲、1 枚“影”和 6 张手牌，选中黑桃 4 雷【杀】，蓝色虚线指向同有“镜”标记的五号位哗哗【MMA】](docs/images/table.jpg)](https://kimchou825.github.io/onepiecekill/)

## v3.2 新内容

[噩梦路飞](docs/generals/nightmare.md#nightmare-luffy)开局有 1 点护甲和 1 枚“影”。场上任何角色每弃置一张手牌，他获得 2 枚“影”。其他角色阵亡后，他还会获得等同于其体力上限的“影”。首次达到 100 枚或更多时，他回复所有体力并觉醒。此后每次使用或打出手牌都要消耗“影”，可用【暴风】争取一个至少保留 1 枚“影”的额外回合。

[哗哗【MMA】](docs/generals/nightmare.md#huahua-mma)使用任意一种【杀】指定其他角色时都可以判定，判黑就给目标一枚“雨”。如果使用的是雷【杀】且随后造成雷电伤害，刚放上的“雨”就能触发【暴雨】。受雷击者和两侧连续带“雨”的角色各失去 1 点体力。每个回合首次有角色失去体力时，哗哗因【梦魇】摸一张牌。

[安普里奥·伊万科夫](docs/generals/nightmare.md#ivankov)已在「噩梦降临」开放选用。每次改变自己的性别时，伊万科夫摸一张牌。处于「人妖」形态时，【桃色】的摸牌或弃牌效果翻倍。若场上没有女性，除伊万科夫外，没有“炼”标记的男性都能通过【试炼】。伊万科夫一旦变为女性，这些角色就会失去【试炼】提供的加成。[查看形态与判定规则](docs/play.md#伊万科夫的三种形态)

网页端新增[月光·莫利亚](docs/generals/nightmare.md#moria)，可将影子放入阵亡角色的身体，令僵尸在原座位登场。[卡文迪许](docs/generals/nightmare.md#cavendish)受控制时能切换为白马，尽可能为单目标非装备牌追加第二名目标。v3.2 离线包仍保留发布时的 56 名可选角色。

[最新梯度榜](docs/tier-report.md)已收录全部 58 名可选角色。本期 80,000 局已计入莫利亚的【入影】调整，僵尸以 3 点体力登场并摸 2 张牌。[人机选敌](docs/play.md#人机如何判断敌友)已取消历史胜率加权，根据本局公开信息判断威胁。

**实战提示**　封面中，噩梦路飞没有装备武器，却能用雷【杀】指定相隔四个座次的哗哗。布蕾开局发动【镜世】，两人都有“镜”标记，使用牌时没有距离限制。[看懂这局牌桌](docs/play.md#查看牌桌)

[查看 v3.2 完整公告](docs/releases/v3.2.md) · [下载 v3.2 离线包](https://github.com/kimchou825/onepiecekill/archive/9f1460f926661ee5d7775249f7a09c206994cbae.zip) · [查看 v3.1 历史公告](docs/releases/v3.1.md)

## 第一局怎么玩

点「开始游戏」，选择模式和角色。

- **常规模式**　随机分配身份，从 4 名候选角色中选 1 名。每张卡下方都标有该角色在当前身份的参考梯度。
- **自定义模式**　可逐席指定身份和角色，一号位固定为船长。想用喜欢的角色随机入座，先选「我的角色」，系统会从未指定角色的座位中抽取一席。

船长先行动，之后按逆时针顺序轮流行动。

1. **看牌。** 电脑悬停、手机长按明牌可查看牌效。点角色牌可查看技能、装备和状态。
2. **出牌。** 点手牌，按提示选择高亮目标，再点「出牌」。上图中，萨坦圣已选中普通【杀】，金色虚线指向五档路飞。再点一次路飞即可取消选择，随后可以改选其他亮起的角色。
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

角色的势力与身份相互独立。上图中，萨坦圣左上角的「政」代表势力，左下角的「船」表示他是本局船长。五档路飞的「？」表示身份尚未公开。只有船长可以发动领袖技和船长技。每个限定技通常每局只能发动一次。偎取的【筹款】可以恢复一个已用限定技的一次使用机会。

## 角色与扩展包

[幻](docs/generals/phantom.md) · [燃烧生命](docs/generals/burning-life.md) · [异世之旅](docs/generals/otherworld-journey.md) · [生命游行](docs/generals/life-parade.md) · [噩梦降临](docs/generals/nightmare.md) · [破壳新生](docs/generals/new-beginnings.md)（即将推出） · [人人果实](docs/generals/human-human.md) · [囚徒困境](docs/generals/prisoners-dilemma.md) · [兄弟团圆](docs/generals/brothers-reunion.md) · [答案回答](docs/generals/answers.md) · [永恒青绿](docs/generals/evergreen.md) · [电波讯号](docs/generals/radio-signals.md)（即将推出） · [天赐礼物](docs/generals/heavenly-gifts.md)（即将推出） · [人生之问](docs/generals/lifes-questions.md)（即将推出） · [宛如星辰](docs/generals/like-stars.md)（即将推出） · [娑婆世界](docs/generals/saha-world.md)（即将推出） · [永恒青春](docs/generals/eternal-youth.md)（即将推出）

在「角色图鉴」中可以按角色名、技能或标签搜索，还可按势力、能力、种族、标签、霸气、性别、体力和形态组合筛选。「标签」和「不含」都支持搜索，可用「不含」排除指定种族或标签。已开放的角色可查看技能问答、调整记录和分身份梯度，也可直接点「自定义模式选用」。

**梯度榜和我的胜率为什么不同？** 梯度榜来自[模拟对局](docs/generals/README.md)，「对局数据分析」默认统计本机和已同步的个人战绩。玩家汇总和匿名上传目前暂停。详见[计分规则与数据说明](docs/stats.md)。

## 离线游玩

下载下表中的 ZIP，完整解压后用浏览器打开对应的 HTML 文件。**从 v3.1 起，请保留 HTML 旁的 `assets` 文件夹**，动态立绘从里面读取。静态插画、字体和脚本已内嵌。GitHub 发布页底部的 Source code 是源码包。

| 正式版公告 | 离线包 | 打开文件 | 可选角色 |
| --- | --- | --- | ---: |
| [v3.2](https://github.com/kimchou825/onepiecekill/releases/tag/v3.2) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/9f1460f926661ee5d7775249f7a09c206994cbae.zip) | `onepiecekill-v3.2.html` | 56 |
| [v3.1](https://github.com/kimchou825/onepiecekill/releases/tag/v3.1) | [下载 ZIP](https://github.com/kimchou825/onepiecekill/archive/74ff864e417d686b77cef9a9cf0a91bbfbe53d40.zip) | `onepiecekill-v3.1.html` | 53 |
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
