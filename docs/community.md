# 玩家战绩后台

[文档导航](README.md) · [项目首页](../README.md) · [开发指南](development.md) · [个人战绩与计分](stats.md)

**玩家汇总和匿名上传已暂停。** [网页入口](../index.html)中的 `community-endpoint` 为空。当前网页不会请求 Netlify，也不会为新对局生成匿名记录。原浏览器保留此前的队列和上传偏好。

只想在手机和电脑间合并自己的战绩，请看[跨设备同步](stats.md#跨设备同步)。个人同步直接连接 GitHub，无需部署后台。

[首次部署](#首次部署) · [恢复与暂停](#恢复与暂停) · [自动发布范围](#自动发布范围) · [武将名单](#武将名单) · [运行与限制](#运行与限制) · [故障排查](#故障排查)

## 首次部署

以下步骤供现有项目维护者使用。部署函数后，前端仍可保持暂停状态。

1. **关联代码仓库。** 在[现有 Netlify 项目](https://app.netlify.com/projects/canghai-stats-kimchou825) 中进入 **Project configuration → Build & deploy → Continuous deployment → Link repository**。关联 `kimchou825/onepiecekill` 的 `main` 分支。根目录的 [netlify.toml](../netlify.toml) 已指定发布目录 `netlify/public` 和函数目录 `netlify/functions`。
2. **授权战绩仓库。** 为后台单独[生成 GitHub 细粒度令牌](https://github.com/settings/personal-access-tokens/new?name=Canghai-Reports&contents=write)。在 **Only select repositories** 中仅选私有仓库 `onepiecekill-stats`，将 **Contents** 设为 **Read and write**。此权限覆盖整个所选仓库，仓库内不要存放其他秘密。
3. **配置函数环境。** 在 **Project configuration → Environment variables → Add a variable** 中添加 `CANGHAI_STATS_TOKEN`，值为上一步生成的令牌。标记为敏感值，使用可用的最小范围，仅供生产环境 Functions 使用。保存后重新部署。

不要将令牌写进网页、版本库、聊天或截图。不要向公开预览、未受信任的分支或外部贡献者的构建提供令牌。

## 恢复与暂停

### 恢复前检查

1. [后台胜方校验](../netlify/repository.mjs)目前只接受主忠、反贼和内奸获胜。恢复前须支持「平局」，并校验平局时八席得分均为 0。保留实际击杀数，与[个人战绩计分](stats.md#八人身份局计分)一致。
2. 检查平局上报、保存和榜单汇总，运行[项目测试](development.md#修改与测试)。确认生产函数已部署支持平局和[动态武将名单](#武将名单)的版本。
3. 将 `index.html` 中 `community-endpoint` 的 `content` 设为 `https://canghai-stats-kimchou825.netlify.app/api/matches`，再发布网页。
4. 战绩仓库所有者连接个人同步后，可在[管理页](https://kimchou825.github.io/onepiecekill/?sync=1)点「GitHub 同步」查看服务状态。`HEAD` 检查只读，不会写入对局。再从「对局数据分析」打开「玩家汇总」，验证榜单可读。

恢复后，正式网页默认在结算时提交匿名战绩。此前开启上传的浏览器会重试旧队列，暂停期间的个人战绩不会补传。玩家可在选将或规则中关闭上传，关闭时会清空待上传记录。查看公开榜单无需授权。

### 再次暂停

清空接口地址并发布网页。如需停止接收仍在运行的旧页面提交的请求，可停用函数或撤销后台专用令牌。删除 GitHub 文件不会抹除提交历史。

## 自动发布范围

GitHub Pages 从 `main` 发布游戏。[Netlify 过滤脚本](../netlify/ignore.sh)比较上次构建与当前提交，覆盖一次推送中的所有提交。

| 改动 | 后台构建 |
| --- | --- |
| 只改武将名称、技能、牌库、界面、立绘、文档或排行榜显示顺序 | 跳过。新增武将通过动态名单生效。 |
| 只改过滤脚本 | 跳过。调整脚本时同步更新[过滤测试](../test/netlify.test.js)。 |
| 身份配额、座位校验、计分记录格式判断或汇总函数发生变化 | 重新构建。相关定义改写后应核对过滤脚本能否识别。 |
| 后台函数、发布目录、Netlify 配置或 npm 依赖发生变化 | 重新构建。 |
| 首次部署、手动重试同一提交或无法比较版本 | 继续构建。 |
| 只更新令牌等环境变量 | 在 Netlify 的 Deploys 页面手动触发生产部署。 |

## 武将名单

运行 `node scripts/versions.js`，将更新后的 [generals.json](../src/data/generals.json) 与游戏改动一起提交。新记录只接受 `active` 中的武将，已入库的战绩可使用 `retired` 中的旧名。新增武将无需调整令牌权限。

[名单读取模块](../netlify/roster.mjs)从 GitHub 公开仓库的 `main` 分支读取名单，不发送战绩仓库令牌。每个函数实例缓存 60 秒。请求的规则版本变化时会提前刷新。刷新失败时，可沿用最近 15 分钟内成功读取的名单。若没有可用名单，或旧缓存无法确认新名字，接口返回 `503`。

## 管理个人战绩连接

[个人同步设置](stats.md#跨设备同步)只涉及本人私有仓库的 `matches-v1.json`。匿名上报和榜单使用 `community-v1/`，不会读取个人同步文件。仅项目指定的战绩仓库所有者在成功同步时，会清理本机与该仓库中缺少得分和击杀数的旧记录。

## 统计口径

每席记录武将、身份、得分和击杀数。榜单排除旧版体验局和缺少得分或击杀数的记录，实际为 0 的数据仍计入。最近 30 局和 100 局按服务器接收时间选取。样本很少时，个别数值可能来自单场。

## 运行与限制

| 接口 | 用途 | 每 IP、每域名限额 |
| --- | --- | --- |
| [`HEAD /api/matches`](../netlify/functions/matches.mjs) | 检查来源、名单和战绩仓库连接，成功返回 `204`。 | 与提交共用每分钟 6 次 |
| [`POST /api/matches`](../netlify/functions/matches.mjs) | 接收至多 2,048 字节的 JSON，校验来源、座位身份配额、武将与对局编号。 | 每分钟 6 次 |
| [`GET /api/leaderboard`](../netlify/functions/leaderboard.mjs) | `version` 参数需为 12 位小写十六进制规则版本。返回各范围的局数与汇总指标，按版本缓存 60 秒。 | 每分钟 20 次 |

函数核对固定仓库编号、名称和私有状态。上报时按对局编号首位写入 `community-v1/0.json` 至 `community-v1/f.json`。重试使用同一编号，更新冲突后重新读取并合并。收集接口不返回仓库内容。

客户端可伪造格式正确的结果，来源检查无法证明对局真实发生。汇总数据仅供平衡测试参考，不能用于发奖或竞技积分。请监控函数调用量、平台额度和 GitHub 写入频率，规模扩大后可考虑数据库和批量归档。

## 故障排查

| 现象 | 检查项 |
| --- | --- |
| 看不到「玩家汇总」 | 检查正式网页的接口地址。留空表示暂停，本地或离线版只展示个人战绩。 |
| 提交返回 `400`、`409` 或 `413` | 分别检查记录格式与武将名单、同一编号的内容冲突、请求大小。 |
| 返回 `503` | 先检查令牌有效期、仓库权限与可见性，再核对名单刷新、平台额度和分文件大小。追加后超过 1,000,000 字节的写入会被拒绝。 |
| 迁移仓库或域名后不可用 | 核对函数和管理端的仓库编号、名称、来源与前端接口地址。 |
