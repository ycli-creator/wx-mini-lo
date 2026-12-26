# Love Points 部署与双人验收清单

代码和本机自动化验证已经完成。以下步骤需要登录你的微信开发者账号后操作；AppSecret、CloudBase 密钥和上传私钥不需要提供给本项目，也不要发到聊天中。

2026-09-03 上传过体验版 `0.4.0`。2026-10-25 的[部署记录](SYNC_AND_EDITOR_GAPS_2026-10-25.md)确认已新增 `diaries`、`health_profiles`、`health_days`，回读权限为仅管理端可读写，并回读 `diaries.owner_id` 和 `health_days.owner_date` 两个唯一索引。该次部署包含日记和健康日历的基础接口。

2026-10-27 的[编辑器恢复记录](DIARY_EDITOR_RESTORE_2026-10-27.md)记载当时新版 `api` 尚未部署，随后生成的二维码为本机数据开发预览。

2026-11-23 17:40，已在 `cloud1-d8grmd06k6e68e512` 更新 `api` 的日记和健康代码。使用腾讯云 CLI 的代码更新接口，关闭云端依赖重装并随包上传原有依赖。云端状态回读为 `Active`，运行时 `Nodejs16.13`、入口 `index.main`、超时 20 秒、内存 256 MB。回读的 5,852 个文件 SHA-256 全部与部署包一致，`diary.scope`、`diary.history` 和 `health.statistics` 已部署。无微信身份的冒烟调用返回预期的 `UNAUTHENTICATED`。部署前代码备份位于 `analysis/diary/deploy-20261123/online-before/`。双人真机验收、线上数据库结构全量核验和小程序体验版状态回读仍待完成。

2026-11-27 14:33，微信开发者工具从小程序主项目上传 `0.4.1`，回执记录包大小为 1,024,573 字节。上传配置过滤未使用的文件，显式保留动态图标目录 `assets/icons`。公众平台体验版标记和双人真机验收待确认。

同日 14:41:57，已在 `cloud1-d8grmd06k6e68e512` 更新现有 `api`。部署前备份的 5,852 个文件与 11 月 23 日快照一致。部署后云端状态为 `Active`，重新下载的 5,852 个文件与本次发布包的 SHA-256 全部一致。退款事务、拒绝退款日志和待办 `approvalRequired` 字段已上线。实装依赖为 `wx-server-sdk@4.0.2`、`follow-redirects@1.16.3` 和 `qs@6.17.1`。云端测试调用 `diary.history` 时未提供微信身份，函数在 7 毫秒内返回预期的 `UNAUTHENTICATED`。

本地发布目录为 `analysis/releases/0.4.1-20261127-141720/`。部署前备份为 `api-before.zip`，本次部署包为 `api-0.4.1.zip`，回读校验和微信上传回执分别保存在 `post-deploy-verification.json` 和 `upload-info.json`。

### 2026-11-27 生活日历与首页「今日记录」

- 部署前，`npm run verify:deployment-config`、`node scripts/sync-health-domain.cjs` 和根目录 `npm run verify` 全部通过。线上备份的 5,852 个文件与当日 14:41 的发布包逐文件一致。[部署前备份](../analysis/releases/0.4.1-20261127-211404/api-before.zip)
- 21:27:39，微信开发者工具通过「上传并部署：所有文件」更新 `cloud1-d8grmd06k6e68e512` 的 `api`。8 个业务与配置文件已更新，102 个生产依赖按当前锁文件安装。云端回读为 `Active`，`$LATEST` 承接 100% 流量，运行时 `Nodejs16.13`，入口 `index.main`，超时 20 秒，内存 256 MB。回读的 5,856 个文件与 ZIP 的 SHA-256 逐一相同。[发布包](../analysis/releases/0.4.1-20261127-211404/api-0.4.1.zip) · [文件校验](../analysis/releases/0.4.1-20261127-211404/post-deploy-verification.json)
- 云端 `config.json` 已回读到 `security.msgSecCheck` 和 `security.imgSecCheck`，并已走微信开发者工具的权限同步上传流程。匿名 `health.partnerCalendar` 返回 `UNAUTHENTICATED`，耗时 1 毫秒。微信身份下实际文本、图片审核回执仍待验收。[运行回执](../analysis/releases/0.4.1-20261127-211404/release-verification.json) · [云调用权限生效说明](https://docs.cloudbase.net/faq/knowledge/cloud-call-604101-permission-error)
- 线上 31 个集合与 55 个自定义索引已逐项核对名称、字段顺序、升降序和唯一性。已补建并回读非唯一索引 `diaries.owner_date`，字段为 `ownerOpenId` 升序、`date` 升序。云存储全桶选中「仅创建者可读写」，覆盖 `records/meals/`，管理端保留读写权限。[数据库与存储回读](../analysis/releases/0.4.1-20261127-211404/database-storage-verification.json)
- **权限待修复**。25 个业务集合已确认仅管理端可读写。`conversations`、`messages`、`daily_heat_tasks`、`heat_accounts`、`heat_ledgers`、`share_intents` 仍为「所有用户可读，仅创建者可读写」。11 月 28 日已确认收紧这 6 个集合，待执行并逐项回读。
- 21:31 主项目清理编译缓存后，以 AppID `wx2f2b626c271ccbcc` 生成真机预览，包大小 1,186,484 字节。图标回归覆盖五枚 1.75 线宽心情图标、饮水达标星点及锻炼快捷图标。此次仅生成预览，双人真机扫码验收另行记录。[预览回执](../analysis/releases/0.4.1-20261127-211404/preview-info.json) · [当次二维码](../analysis/releases/0.4.1-20261127-211404/preview-qrcode.png)

### 2026-12-26 个人版 0.4.2

- 已使用微信开发者工具上传开发版本 `0.4.2`，回执包大小 1,098,187 字节，未提交审核或正式发布。本次沿用个人版预览的独立目录构建方式，先将 TypeScript 转为 CommonJS 再上传。
- 已在更新前下载并核对线上 `api` 的 5,720 个文件。回执和备份位于本地 `analysis/releases/0.4.2-20261226-152722/`，不随源码上传。备份 `api-before.zip` 的 SHA-256 为 `301A34E82A14B8B423EEACB7FEFD84AD3F8247F05496FA6487BD891375B40DC6`。
- 小程序上传与云函数更新分别生效。账号注销、确认凭证校验及重新开始依赖同版 `api`。此次未进行真机验收。

## 1. 微信开发者工具

1. 打开微信开发者工具并登录。
2. 进入“设置 → 安全设置”，开启“服务端口”。
3. 导入包含 `project.config.json` 的仓库根目录 `wx-mini-lo`。
4. 确认 `project.config.json` 使用当前个人小程序 AppID `wx2f2b626c271ccbcc`。
5. 选择“工具 → 构建 npm”，确认生成 `miniprogram_npm/tdesign-miniprogram`。

AppID 可以写入项目；AppSecret 不可以写入项目。

## 2. CloudBase 云开发

1. 在仓库根目录执行 `npm run verify:deployment-config`，确认 AppID 一致、`CLOUD_ENV_ID` 已配置，并在开发者工具核对目标环境。
2. 对照 `cloudfunctions/database-schema.json` 核对全部 31 个集合和 55 个自定义索引，包括生活日历新增的 `diaries.owner_date`。可在云开发控制台核对，或用带 `wechatide` 的 Nightly 运行 `npm run verify:cloudbase-structure`。若命令未加入 PATH，可设置 `WECHATIDE_BIN` 为其可执行文件路径。另在控制台确认业务集合均为“仅管理端可读写”。
3. 备份当前线上 `api` 并与本地版本比较。相对 2026-11-23 的线上快照，`actions/reward.js` 增加了事务内的退款状态校验及拒绝退款日志，`lib/shared.js` 补全了退款状态 `rejected` 和待办字段 `approvalRequired`。同时核对日记保存依赖的 `diary.scope`、历史版本接口 `diary.history` 及 `health.statistics`。
4. 如需更新 `api`，保留云端已有改动及运行配置，按当前 `cloudfunctions/api/package-lock.json` 安装生产依赖。部署后回读函数状态、代码及 `follow-redirects`、`qs` 的版本，再生成联调预览。

## 3. 开发者工具验收

- 启动页、邀请、首页、任务、积分、奖励、文档、设置和解绑页面均无编译错误。
- 首次资料、个人页、情侣帖子发布、日记、健康统计和经期隐私选项均无编译错误。
- 控制台没有云函数不存在、环境 ID 无效、集合不存在或权限配置错误。
- 在常用模拟器尺寸检查底部安全区、长标题换行、输入框和弹窗。

## 4. 两名微信用户真机验收

1. A 创建邀请，B 输入 6 位短码，A 同意绑定。
2. 分别创建“需要确认”和“完成即到账”的待办。双方重新打开列表后，前者由 B 提交、A 审批，后者完成即加分。重复点击只产生一笔对应的积分流水。
3. 创建奖励并兑换；余额不足时禁止兑换，重复点击不会重复扣分。
4. A 发起退款，B 拒绝。A 重新打开兑换记录后能看到拒绝状态，余额与积分流水条数不变。A 再次申请，B 通过并重复点击，确认只返还一次积分。
5. A 编辑文档时，B 只能只读；A 保存或离开后 B 可以获得编辑锁。
6. A 发起解绑时数据仍保留；B 同意后情侣空间数据清空，双方可以重新绑定。
7. A 发布一条纯文字帖子；B 在自己的手机上能看到，任意第三方账号都看不到；帖子没有确认环节，保存后双方立即可见；图片或视频应被客户端和服务端明确阻止。
8. A 新建一条仅自己可见的经期记录，B 不可见；A 新建双方可见事件后，B 可在同一天看到。
9. 新建“双方每天各自完成”的待办，A、B 分别完成后双方进度颜色正确，积分分别到账，且只有双方完成后任务才结束。
10. 双方分别编辑同一待办并添加照片，详情页能查看修改、完成和照片记录；大任务每一步均可添加照片。
11. 发布人编辑帖子时标题与正文分别回填和保存；保存后双方立即看到最新内容，不存在待确认状态。
12. A 保存一篇测试日记，重启小程序确认内容和编辑设置回显，修改后检查历史版本。B 的日记列表中没有 A 的内容。
13. A 从日记编辑当天心情，健康日历同步显示。再从健康日历修改同一天的心情，检查日记、统计和重启后的显示，B 的记录无变化。
14. 为 `api` 启用 `security.imgSecCheck`，确认 `records/meals/` 仅创建者及管理员可读写。A 上传一张餐照并重启，B 通过双人日历查看。关闭餐照共享后，B 刷新只见餐次打卡，直接使用文件 ID 也无法申请下载链接。

## 5. 发布前安全复查

- 执行根目录 `npm run verify`。
- 2026-12-25 通过微信开发者工具复核 `cloud1-d8grmd06k6e68e512` 的存储权限，已选「仅创建者可读写」，未改动存储桶。使用独立小程序测试项目及同一 AppID，上传一张 96×96 的图标到 `diary/private/images/`。创建者可签发链接、下载并比对原始字节，日记照片组件重新编译后能够显示该图。微信官方多账号调试的虚拟测试号返回不同的 `diary.scope`，签发无可用链接，下载返回 `-403003`，覆盖返回 `-503002` 且明确提示无存储访问权。创建者再次下载校验一致，删除测试图返回成功。
- 本地客户端已打开 `DIARY_CLOUD_PHOTOS_ENABLED`，录音和手绘开关仍关闭。已用模拟数据库验证空缓存重开、旧照片迁移及失败重试。未向生产数据库写入测试日记，未发布小程序。发布前仍需同一微信账号在两台真机上验收选图、保存、重开及预览。
- 重新检查 `wx-server-sdk` 是否已有修复传递依赖告警的新版本，详见 `docs/SECURITY_NOTES.md`。
- 不上传任何 AppSecret、云密钥或 CI 私钥。
- 在云函数配置中保留 `security.msgSecCheck` 云调用权限；当前帖子已安全降级为纯文字，并已加入应用内协议、作者删除和双方隐私联动（公开同步、伴侣确认与举报流程已下线）。正式提审前仍需在微信公众平台配置完整隐私保护指引；恢复帖子图片/视频前必须接通对应媒体审核能力。
- 个人自用也建议先以“体验版”完成两台真机验收，再提交正式版本。
