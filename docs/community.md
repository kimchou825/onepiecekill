# 玩家战绩后台

GitHub Pages 继续托管游戏。Netlify Functions 在生产环境接收对局并写入指定私有仓库。玩家无需提供任何令牌。个人战绩的 GitHub 同步独立运行。

## 首次部署

1. 在 [现有 Netlify 项目](https://app.netlify.com/projects/canghai-stats-kimchou825) 的 Project configuration → Build & deploy → Continuous deployment 下选择 Link repository，关联游戏代码仓库 `kimchou825/onepiecekill` 的 `main` 分支，使用根目录的 `netlify.toml`。发布目录为 `netlify/public`，函数目录为 `netlify/functions`。不需要上传战绩仓库。
2. 为后台单独[生成细粒度令牌](https://github.com/settings/personal-access-tokens/new?name=Canghai-Reports&contents=write)。在 Only select repositories 中仅选择私有的 `onepiecekill-stats`，Contents 选择 Read and write。GitHub 将权限授予整个所选仓库，请勿在里面存放其他秘密。
3. 在 Netlify 项目中进入 **Project configuration → Environment variables → Add a variable**，名称填 `CANGHAI_STATS_TOKEN`，值填新令牌。选用可用的最小范围，仅供生产环境 Functions 使用，标记为敏感值。禁止在公开预览、未受信任的分支或外部贡献者的构建中提供令牌。保存后重新部署。不要将令牌写进网页、版本库、聊天或截图。
4. 游戏已配置生产接口 `https://canghai-stats-kimchou825.netlify.app/api/matches`。首次打开数据页或普通结算页时，正式站点会发送一个不含战绩的 HEAD 请求。仅当后台可访问指定私有仓库且返回 204 时才展示首次分享选项。此检查不写入测试数据，最终写入权限以实际分享结果为准。已开启分享的玩家在服务中断时仍能关闭分享。
5. 通过正式游戏页面完成一局普通对局，在结算时勾选分享。查看是否提示「已分享」。用仓库拥有者的个人同步连接进入「对局数据分析 → 玩家汇总」，确认新记录出现。个人战绩与汇总独立计数。

## 运行与限制

- 函数会校验来源、请求大小、八席身份配额与武将名单，核对固定仓库编号、名称和私有状态，只写入 `community-v1/0.json` 到 `community-v1/f.json`。按对局编号首位分文件，重试时使用同一编号。更新前检查 GitHub 文件版本，冲突后重新读取合并。不会通过收集接口返回仓库内容。
- 在 Netlify 配置每 IP、每域名每分钟最多 6 个请求。公开客户端可伪造符合格式的结果，来源检查无法验证一局真的发生过。数据适合平衡测试，不能用于发奖或竞技积分。关注函数调用量、平台额度和 GitHub 的写入频率。更大规模使用应改用数据库和批量归档。
- 每个文件接近 1 MB 时停止追加，避免破坏 GitHub Contents API 的读取。遇到持续失败请先检查令牌有效期、仓库可见性、平台额度及文件大小。新增武将时一并更新后台。更改仓库或域名时同步调整函数和管理端校验。
- 暂停收集时可清空网页接口地址并发布，再停用函数或撤销后台专用令牌。已打开的旧页面可能继续尝试提交。删除 GitHub 文件不会抹除提交历史。
