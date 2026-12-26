# Love Points

当前微信小程序用于个人日记、生活日历、待办、积分、心愿与文档。打开即进入首页，每个微信账号使用自己的个人空间。旧绑定和共同空间数据保留，个人版关闭邀请、发帖、聊天、跨账号查看和微信转发。

首次使用时，云函数通过微信身份识别当前用户并创建个人空间，无需填写用户名、密码或手机号。昵称和头像可在「我的 → 编辑资料」中选填。未设置昵称时显示「我」。

「我的 → 设置 → 账号与数据管理」可查看登录方式、编辑昵称、清除本机日记暂存或注销账号。清除暂存不删除已保存的草稿。注销需要先选「继续注销」，再选「确认注销」。中断后可重试，完成后只有主动选择「重新开始」才会创建新空间。

## 工程内容

- `miniprogram/`：微信原生 TypeScript 小程序，共 24 个页面和 3 项自定义 Tab。
- `cloudfunctions/api/`：统一 CloudBase 云函数，负责微信身份、个人数据隔离和积分事务。
- `cloudfunctions/database-schema.json` 定义业务集合和索引，包括个人日历查询的 `daily_records.owner_deleted_date`。
- `web-prototype/`：个人待办、积分、心愿和文档的 React/Vite 可交互原型。
- `docs/DEVELOPMENT_PLAN.md`：产品规则、技术方案和实施状态。
- `docs/DEPLOYMENT_CHECKLIST.md`：微信开发者工具、云环境与双人真机验收步骤。
- `docs/SECURITY_NOTES.md`：权限、事务、依赖审计和部署安全说明。

## 本地验证

各子工程已安装依赖时，在仓库根目录执行：

```bash
npm run verify
```

它会依次构建 Web 原型，检查小程序结构和 TypeScript，执行本机流程测试，再执行云函数的双用户集成测试。

Windows PowerShell 提示禁止运行 `npm.ps1` 时，可将下文命令中的 `npm` 换成 `npm.cmd`，例如 `npm.cmd run verify`。

测试覆盖个人版的首次进入、旧绑定与分享卡片、账号间的数据隔离、个人积分结算和本机缓存升级，也保留历史协作逻辑的独立回归用例。

## 个人版发布

先部署 `cloudfunctions/api`、创建 `daily_records.owner_deleted_date` 并核对集合和存储访问权限，再上传小程序。新版客户端使用 `personal.` 前缀调用接口，旧云函数会拒绝请求。新版云函数也会拦截旧客户端的社交操作。

`miniprogram/config/env.ts` 配置云环境；本机体验模式使用独立缓存。网页原型展示早期设计。

开始部署前执行：

```bash
npm run verify:deployment-config
```

该检查会确认小程序 AppID 和 CloudBase 环境 ID 已替换默认占位值。

## 以往部署记录

- 本地版本为 `0.4.1`，包含日记编辑器、健康统计和日记与健康日历的心情联动。`npm run verify` 已通过。
- 2026-11-27 已更新线上 `api` 的退款处理、待办确认字段和两个依赖。云端状态为 `Active`，回读的 5,852 个文件全部与部署包一致，匿名调用按预期返回 `UNAUTHENTICATED`。
- 微信已于 2026-11-27 14:33 接收 `0.4.1` 开发版本，上传包为 1,024,573 字节。公众平台体验版标记和两名微信用户的真机验收仍待确认。日记云附件开关为关闭，帖子仅支持文字。
- 当日 21:27，生活日历与首页「今日记录」后端已部署，云端 `Active`，5,856 个文件的 SHA-256 与发布包一致。匿名 `health.partnerCalendar` 返回 `UNAUTHENTICATED`。21:31 已从主项目生成 1,186,484 字节的真机预览。[部署记录与预览回执](docs/DEPLOYMENT_CHECKLIST.md#2026-11-27-生活日历与首页今日记录)
- 线上已核对 31 个集合和 55 个自定义索引，并补建 `diaries.owner_date`。餐照路径仅创建者及管理员可读写。25 个业务集合符合权限要求，其余 6 个已获准收紧，仍待执行及回读。[逐集合核验记录](analysis/releases/0.4.1-20261127-211404/database-storage-verification.json)

帖子运营与历史数据处理说明见 `docs/COMMUNITY_MODERATION_RUNBOOK.md`。
