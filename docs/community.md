# 玩家战绩后台

目前已暂停玩家汇总。将 `index.html` 的 `community-endpoint` 留空时，网页不会请求 Netlify，也不会为新对局生成匿名记录。已有队列和上传偏好仍保存在原浏览器，个人战绩的 GitHub 同步独立运行。

恢复前，需在 `netlify/repository.mjs` 的胜方校验中加入「平局」，校验平局各座位分数均为 0，并确认 Netlify 已部署支持平局和动态武将名单的版本。然后按下方第 4 步恢复接口地址并发布网页。此前开启上传的浏览器会重试原有队列，暂停期间的个人战绩不会补传。

## 首次部署

1. 在 [现有 Netlify 项目](https://app.netlify.com/projects/canghai-stats-kimchou825) 的 Project configuration → Build & deploy → Continuous deployment 下选择 Link repository，关联游戏代码仓库 `kimchou825/onepiecekill` 的 `main` 分支，使用根目录的 `netlify.toml`。发布目录为 `netlify/public`，函数目录为 `netlify/functions`。不需要上传战绩仓库。
2. 为后台单独[生成细粒度令牌](https://github.com/settings/personal-access-tokens/new?name=Canghai-Reports&contents=write)。在 Only select repositories 中仅选择私有的 `onepiecekill-stats`，Contents 选择 Read and write。GitHub 将权限授予整个所选仓库，请勿在里面存放其他秘密。
3. 在 Netlify 项目中进入 **Project configuration → Environment variables → Add a variable**，名称填 `CANGHAI_STATS_TOKEN`，值填新令牌。选用可用的最小范围，仅供生产环境 Functions 使用，标记为敏感值。禁止在公开预览、未受信任的分支或外部贡献者的构建中提供令牌。保存后重新部署。不要将令牌写进网页、版本库、聊天或截图。
4. 将 `index.html` 中 `community-endpoint` 的 `content` 设为生产接口 `https://canghai-stats-kimchou825.netlify.app/api/matches`。正式网页默认在每局结算后自动提交匿名战绩。玩家可在选将或规则中关闭统计。旧版未记录得分和击杀的对局不再入库。
5. 仓库拥有者可打开[管理页](https://kimchou825.github.io/onepiecekill/?sync=1)，点击「GitHub 同步」查看服务状态。只读 HEAD 检查不会写入对局。「对局数据分析」默认展示个人战绩。启用接口后，玩家可点击「玩家汇总」读取匿名榜单，无需管理授权。

## 自动发布范围

GitHub Pages 继续从 `main` 发布游戏。Netlify 通过 `netlify/ignore.sh` 比较上次构建与当前提交，覆盖一次推送中的所有提交。

- 只新增武将、改名、调整武将技能、卡牌规则、排行榜排序、界面、立绘或文档时，跳过 Netlify 构建，现有战绩接口继续运行。单独修改过滤脚本也会跳过。
- 身份配额、战绩座位校验（含身份列表）、汇总计算函数 `totals`、后台函数、发布目录、Netlify 配置或 npm 依赖发生变化时，重新部署后台。增加后台依赖或调整这些定义的写法时，同步更新过滤脚本与测试。
- 首次部署或无法比较提交时继续构建。单独更新令牌等环境变量后，请在 Netlify 的 Deploys 页面手动触发生产部署。

## 武将名单

发布前运行 `node scripts/versions.js`，将生成的 [src/data/generals.json](../src/data/generals.json) 和游戏改动一起提交。脚本从游戏读取当前武将名，改名或移除的旧名会自动保留在 `retired` 中，仅供核对已入库的战绩。新增武将无需修改后台或令牌权限。

上报与榜单函数从 GitHub 公开仓库的 `main` 读取同一份 JSON，不发送战绩仓库令牌。每个函数实例缓存 60 秒，收到不同规则版本时提前刷新。刷新失败时，最多沿用 15 分钟内成功读取的名单。无法核对名单或旧缓存不认识新名字时返回 503，客户端保留待上传战绩并重试。正式名单外的名字不能写入。

## 管理个人战绩连接

1. 用自己的 GitHub 账号新建名为 `onepiecekill-stats` 的 **Private** 仓库，勾选 Add README。手机和电脑共用这个仓库。
2. 在每台设备打开[管理页](https://kimchou825.github.io/onepiecekill/?sync=1)，点击「GitHub 同步」，通过页面链接创建细粒度令牌。选择 Only select repositories，仅选 `onepiecekill-stats`，将 Contents 设为 Read and write。建议每台设备各建一个令牌，便于分别撤销。
3. 只在自己信任的游戏页面输入令牌，点击「连接并合并战绩」。游戏直接访问 GitHub API，按对局编号合并所有本机和云端战绩。请勿将令牌发给他人或提交到代码仓库。
4. 默认连接只在本页有效。勾选「记住连接」后，浏览器在 IndexedDB 中保存加密后的令牌和密钥。该站点同源脚本可使用授权，仅在个人设备上启用。可在游戏里「断开并忘记」，或在 GitHub 设置中撤销令牌。断开不会删除战绩。

已连接时，进入数据页、对局结算或恢复联网时会尝试同步。离线战绩先保留在本机，也可点击「立即同步」补传。云端文件为私有仓库默认分支的 `matches-v1.json`，历史版本留在仓库提交中。不同设备上已结束的对局会合并去重，未结束的牌局无法跨设备续玩。

日常游戏页面不显示连接入口。管理页地址只控制入口显示，跨设备个人战绩合并仍需 GitHub 授权。查看公开榜单无需令牌。

## 统计口径

每席按顺序记录武将、身份、得分和击杀数。榜单只统计有完整四项的出场，得分或击杀数为零也计入。仓库拥有者成功同步后，本机与该仓库中缺少得分和击杀的旧记录会被清理。玩家汇总与个人战绩使用相同口径。击杀数包含误杀其他角色，排除自损及无来源死亡。实际结算公式可在数据页展开「八人身份局计分规则」查看。

## 运行与限制

- 函数会校验来源、请求大小、八席身份配额与武将名单，核对固定仓库编号、名称和私有状态，只写入 `community-v1/0.json` 到 `community-v1/f.json`。按对局编号首位分文件，重试时使用同一编号。更新前检查 GitHub 文件版本，冲突后重新读取合并。不会通过收集接口返回仓库内容。
- 只读接口 `GET /api/leaderboard?version=<12位小写十六进制规则版本>` 从 `community-v1/` 读取已上报的战绩并按武将、身份和座位类型汇总。只返回各统计范围内的局数和累计指标，排除旧版体验局，不读取个人同步文件。最近 30/100 局按服务器接收时间选取，覆盖全部对局时复用全量汇总。Netlify 按版本缓存 60 秒。局数很少时，个别数值可能来自单场。
- 在 Netlify 配置每 IP、每域名每分钟最多 6 次战绩收集请求，榜单读取单独限制为每分钟 20 次。公开客户端可伪造符合格式的结果，来源检查无法验证一局真的发生过。数据适合平衡测试，不能用于发奖或竞技积分。关注函数调用量、平台额度和 GitHub 的写入频率。更大规模使用应改用数据库和批量归档。
- 每个文件接近 1 MB 时停止追加，避免破坏 GitHub Contents API 的读取。遇到持续失败请先检查令牌有效期、仓库可见性、平台额度及文件大小。更改仓库或域名时同步调整函数和管理端校验。
- 暂停收集时可清空网页接口地址并发布，再停用函数或撤销后台专用令牌。已打开的旧页面可能继续尝试提交。删除 GitHub 文件不会抹除提交历史。
