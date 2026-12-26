# 首页「今日记录」与统一生活日历改版规范（产品设计 · 视觉审美 · Codex 开发交接）

> 本文档定义 Love Points 首页结构重构、全站统一心情模型、统一生活日历（5 大视图 + 经期收纳）与双人对比视角的完整产品与视觉规范。  
> **配套视觉素材清单**：见 [VISUAL_ASSETS_MANIFEST.md](./VISUAL_ASSETS_MANIFEST.md)（含全部图标 ID、色值、尺寸、PNG 回退路径及构建步骤）。  
> **分工说明**：交互架构、视觉规范与可预览页面 UI 已按暖纸编辑风落地；后端云函数、数据库扩展、云存储图片上传、真实双人同步、正式图标管线及自动化测试由 Codex 照这两份文档直接接入。

---

## 1. 产品目标与核心原则

1. **模块入口清晰独立**
   - **日记**与**日历**均为独立的一级功能模块入口：首页顶部快捷区以 4 枚等宽暖白卡片呈现 `积分 / 心愿 / 文档 / 日记`；紧随其下的 `今日记录` 板块标题右侧提供独立的 `日历` 与 `更多` 入口。
   - 点击 `日历` **不再默认进入经期页面**，而是进入统一生活日历（默认 `心情` 视图）；**经期记录、周期预测、亲密记录与周期设置**统一收纳至「更多」入口。
2. **首页即工作台，一触即记**
   - 首页 `今日记录` 分为 3 张横向卡片：**心情**、**饮食（早中晚 + 饮水）**、**锻炼**。用户无需跳页即可完成每日高频打卡。
3. **全站心情唯一事实来源（Single Source of Truth）**
   - 在首页、日记、生活日历或经期/更多页任意位置设置当日心情，全部写入同一数据源并在全站统一展示，彻底消除不同页面心情割裂的问题。
4. **双人对比有温度、守边界**
   - 日历支持切换「我的 / 双人」对比视角，在 375px 手机屏上优雅对照双方状态；同时严格遵守 [PRODUCT.md](../PRODUCT.md) 的隐私红线：**经期详情与日记正文/私密照片永不对伴侣泄露**。
5. **文案克制**
   - 严格遵循 [AGENTS.md](../AGENTS.md)：不堆砌解释性副标题、情绪口号或开发说明，让分组、图标、颜色与微交互自行说明功能。

---

## 2. 视觉设计系统约定（Codex 接入时必须保持）

延用全站暖纸编辑风 Token（[miniprogram/styles/tokens.wxss](../miniprogram/styles/tokens.wxss)）：

| 维度 | 规范值 | 说明 |
| --- | --- | --- |
| 画布 / 卡片 | `#f7f2ec` / `#fffefb` | 卡片使用 `1rpx solid rgba(67,47,39,.065)` 极细描边，无重投影 |
| 品牌主色 | `#c83d53` / 文字 `#b72f46` | 品牌酒红仅用于主强调、选中态、关键操作与今日高亮 |
| 圆角层级 | 卡片 `24rpx` · 控件 `14rpx` · 胶囊 `999rpx` | 首页 4 瓷砖卡片采用 `22rpx` 独立暖白格 |
| 图标规范 | 线框统一 `stroke-width="1.75"` | 线性轻量，严禁改回粗线宽或高饱和卡通贴纸 |
| 心情 5 色板 | 超开心 `#d98a2b` · 开心 `#d96b68` · 平静 `#6b8f71` · 不开心 `#5c7fa3` · 伤心 `#856e96` | 低饱和自然色，用于首页按钮与心情日历色盘 |
| 饮食 3 色板 | 早 `#d99a38`（晨金）· 中 `#d96b52`（暖橘）· 晚 `#876486`（暮梅） | 首页餐次按钮与饮食日历三色格严格一一对应 |
| 饮水色板 | 液面 `#6baec4` · 满水 `#4a93ad` · 浅底 `#edf5f7` | 用于饮水滑条、首页水位胶囊与饮水日历圆形液位 |
| 健身色板 | 训练日 `#506f2c`（青苔绿）· 休息日 `#8c7d76`（暖岩灰） | 各训练部位有独立线性图标，休息日视觉降噪 |

---

## 3. 首页「今日记录」布局与交互规范

对应页面：[miniprogram/pages/home/index.wxml](../miniprogram/pages/home/index.wxml)、[index.wxss](../miniprogram/pages/home/index.wxss)、[index.ts](../miniprogram/pages/home/index.ts)

### 3.1 顶部快捷模块（4 枚独立暖白卡片）
- 取消原「日记单占一行 + 底部四宫格」的拼合容器，改为 4 列等宽独立圆角卡片：
  1. `积分`（当前空间余额）
  2. `心愿`（当前空间心愿数量）
  3. `文档`（当前空间文档数量）
  4. `日记`（已发布日记篇数，点击直达 `/pages/diary/index`）

### 3.2 「今日记录」板块标题行
- 左侧：`今日记录`
- 右侧：
  - `日历`（带日历线性图标，点击进入 `/pages/records/index` 总日历默认心情视图）
  - `更多 >`（点击进入 `/pages/records/index?lens=period` 经期与周期管理视图）

### 3.3 三栏快记卡片规格

#### 第 1 栏：心情
- **布局**：左固定标签 `心情`，右侧 5 枚统一线性表情按钮（`超开心 / 开心 / 平静 / 不开心 / 伤心`）。
- **交互**：
  - 点击未选中表情 → 立即高亮为柔和色胶囊并同步保存当日心情；
  - 再次点击当前已选中表情 → 取消当日心情；
  - 全站任意页面修改当日心情后，回到首页 `onShow` 自动刷新为最新状态。

#### 第 2 栏：饮食（早中晚 + 饮水）
- **布局**：左固定标签 `饮食`，中间 3 枚餐次胶囊（`早` / `中` / `晚`，带晨光/日光/月色极简图标），右侧以 `1rpx` 竖线分隔的 **饮水水位条触发区**（显示水滴图标、细进度条与当前毫升数，如 `1200ml`）。
- **早 / 中 / 晚交互**：
  - **首次点击（未打卡）**：立即识别并点亮该餐次对应色胶囊，同时在页面底部安全区上方轻柔浮出一条 **轻交互通知条**：
    - 文案：`已记录早餐`（或午餐/晚餐）+ 右侧操作按钮 **`添加图片`**（带相机图标）
    - 停留 **3.8 秒** 后自动收起，不阻塞其它点击；
    - 点击 **`添加图片`** 直接唤起 `wx.chooseMedia` 选择/拍摄一张餐食照片并绑定至该餐次，照片同步展示在饮食日历图片模式中。
  - **再次点击（已打卡）**：唤起轻量底部操作弹窗（查看/替换该餐照片、取消该餐打卡）。
  - 已绑定照片的餐次右上角显示极小圆点角标提示。
- **饮水交互**：
  - 点击饮水区域 → 弹出底部 **饮水拖动滑条弹层**；
  - 顶部大号等宽数字显示当前量 `XXXX / 2000 ml` 与百分比；
  - 中间为顺滑原生 `<slider>`（`min=0`, `max=2000`, `step=50`），支持拖动实时联动；
  - 下方提供快捷加减胶囊：`+200ml`、`+350ml`、`+500ml`、`清零`，以及「完成」按钮；
  - 每日上限 `2000ml`（可按上限封顶，达到 `2000ml` 时状态转为达标清透色）。

#### 第 3 栏：锻炼
- **布局**：左固定标签 `锻炼`，右侧平铺 4 个直选胶囊：**`胸` / `背` / `腿` / `休息`**（外加轻量更多入口；若当天选择了其它部位如「有氧」，则展示对应高亮胶囊）。
- **交互**：
  - 点击任意锻炼选项 → 立即唤起轻量 **锻炼打卡弹窗（Bottom Sheet）**：
    - 4×2 图标网格可选 8 种行为：`胸 / 背 / 腿 / 肩臂 / 核心 / 有氧 / 拉伸 / 休息`（点击首页对应项时自动预选该项）；
    - 非「休息」类型支持一键点选时长胶囊（`15m / 30m / 45m / 60m / 90m`）；
    - 点击「确认记录」立即保存并点亮首页胶囊，支持「清除今日记录」。

---

## 4. 统一生活日历页（`/pages/records/index`）设计规范

对应页面：[miniprogram/pages/records/index.wxml](../miniprogram/pages/records/index.wxml)、[index.wxss](../miniprogram/pages/records/index.wxss)、[index.ts](../miniprogram/pages/records/index.ts)

### 4.1 顶部工具栏与透镜切换
- **顶部控制行**：
  - 左侧：月份切换（`< 2026 年 11 月 >`）与「回到今天」轻触发；
  - 右侧：**视角切换同心胶囊 `我 | 双人`** + **`更多`**（进入经期记录、统计与周期设置）。
- **横滑透镜切换条（5 大核心日历 + 经期）**：
  1. `心情`（默认入口）
  2. `饮食`（附带右侧 **`色块 | 图片`** 模式切换胶囊）
  3. `饮水`
  4. `健身`
  5. `日记`
  6. `经期`（也可经由顶部 `更多` 或首页 `更多` 传入 `?lens=period` 直达）

### 4.2 5 大日历单元格视觉规范

| 透镜 | 单人模式日历格表现 | 图例 / 月度统计 | 选中日详情卡片 |
| --- | --- | --- | --- |
| **心情日历** | 对应情绪柔和色圆 + 线性表情图标，下方小号日期 | 5 色心情图例 + 本月已记录天数 | 展示当日统一心情，支持直接切换（同步首页与日记） |
| **饮食日历（色块模式）** | 圆角暖白方格，上方日期，下方 3 段横向色槽（早金 / 中橘 / 晚梅），有图日期右上角带小圆点 | `早 / 中 / 晚` 三色图例 + `色块 \| 图片` 切换 | 展示三餐打卡状态、缩略图，可补打或添加/更换照片 |
| **饮食日历（图片模式）** | 拍立得式圆角方格，铺满当日精选餐食照片（`aspectFill`）+ 左上角暗角日期 + 多图张数角标；无图但有打卡则保留淡三色点 | 图例区显示有图天数 + `色块 \| 图片` 切换 | 展示当日全部餐食照片大图预览与补图入口 |
| **饮水日历** | `64rpx` 圆形容器内底部向上液位高度填充（`0%–100%`），居中叠印日期数字，满 `2000ml` 呈满圆达标态 | 月均饮水量 + 达标天数（`≥2000ml`） | 展示当日环形水位、毫升数与快捷调整滑条 |
| **健身日历** | 日期下方呈现对应动作专属线性图标（胸/背/腿/肩臂/核心/有氧/拉伸/休息），训练日配淡青苔底晕，休息日配暖灰底晕 | 本月训练天数 + 最常练部位 | 展示当日部位图标与时长，支持点开弹窗修改 |
| **日记日历** | 已写日记日期高亮暖红浅底，含图片日记右上角显示图片小图标，多篇显示数量角标 | 本月已写天数 + 含图篇数 | 展示当日日记摘要列表，点击直达正文或一键写当天日记 |
| **经期（更多）** | 完整保留既有经期/预测经期/易孕期/排卵日标记 | 既有 4 色周期图例 + 周期预测摘要 | 完整保留经期开关、爱爱记录、流量痛经、统计与周期设置入口 |

### 4.3 双人对比视角布局设计（针对 375px 手机屏幕）

> 设计原则：**绝不并排硬塞两个 7 列月历**（单格会被挤到 22px 不可读），也**不上下堆叠两张完整月历**（无法同屏比对同一天）。采用 **「月历同格双槽对照 + 选中日并排双栏详情」** 方案。

1. **顶部双人图例与同频汇总条**
   - 展示 `左侧/上排：我（昵称）` vs `右侧/下排：TA（昵称）` 身份色标；
   - 按当前透镜动态展示一条精炼月度对比摘要，例如：
     - 心情：`本月 12 天心情同频`
     - 饮水：`我日均 1,640ml · TA 1,420ml`
     - 饮食：`我打卡 24 天 · TA 21 天`
     - 健身：`我练 11 天 · TA 9 天 · 同练 5 天`
     - 日记：`我写 14 天 · TA 10 天`
2. **月历同格双槽对照（每格 `96rpx` 高，保持 7 列舒适点击热区）**
   - 格顶居中极小日期数字；若当天双方都有活跃记录（或同频），格边叠加极细暖酒红共鸣框；
   - 中下区域按透镜定制双槽：
     - **心情对比**：左右并排两枚柔和情绪色圆（左我右 TA）；
     - **饮水对比**：左右两根圆角竖向液位柱（左湖蓝我 · 右暖杏青 TA），直观对比水量高低；
     - **饮食对比（色块）**：上下两条紧凑三色微条（上行我 · 下行 TA）；
     - **饮食对比（图片）**：左右双半幅圆角拼贴（左我图 · 右 TA 图，单方有图另一侧以淡暖灰占位）；
     - **健身对比**：左右两枚迷你运动图标并排；
     - **日记对比**：左右两枚打卡状态徽点（实心=已写，带外环=含图，**严禁泄露日记标题与正文**）。
3. **选中日「左我右 TA」并排详情卡**
   - 点击任意一天，月历下方详情卡自动转为两列对称结构（中间 `1rpx` 竖线分隔）：
   - **左列（我）**：显示当日该透镜完整信息，且保留直接快捷操作（切心情 / 调饮水 / 补餐食 / 改锻炼）；
   - **右列（TA）**：只读展示伴侣当日公开状态（若伴侣未开启该项共享，优雅显示「未开启共享」），不提供编辑入口。
4. **边界与降级**
   - 未绑定伴侣时点击 `双人`，引导前往 `/pages/invite/create`；
   - 在 `经期` 透镜下自动锁定为单人私密视角，隐藏 `双人` 切换按钮。

---

## 5. 全站统一心情数据模型（Codex 后端核心约束）

目前项目中心情分散在 3 处：
1. `health_days`：`moods: [0,0,0,0,0]` + `moodValue?: string`
2. `diaries`：`mood: string`（已在 `cloudfunctions/api/actions/diary.js` 中与 `health_days.moodValue` 做了双向事务联动）
3. `daily_records`：`type === 'mood'` 的历史记录

**Codex 统一改造要求**：
1. **标准 5 档枚举**：`['超开心', '开心', '平静', '不开心', '伤心']`（对应索引 `0..4`，兼容原有 `MOOD_VALUES`）。
2. **唯一事实来源**：以 `health_days.moodValue` 为某用户某日的权威心情；
   - 在 `health-domain.js`（双端保持同步，执行 `node scripts/sync-health-domain.cjs` 验证）中新增 `kind: 'mood.set'` 操作：直接设置当日唯一心情 `value: '' | '超开心' | '开心' | '平静' | '不开心' | '伤心'`（内部复用 `setDayMood`，自动维护 `moods` 计数兼容性，避免多次点击同一项把计数刷到 2、3 次）。
   - 原有 `kind: 'mood'`（`delta: +1 / -1`）**必须保留**，以兼容既有 `health-page.test.cjs` 及统计逻辑。
3. **跨模块一致性**：
   - 首页心情栏 / 总日历心情页 / 经期页 → 全部读写 `health.change({ kind: 'mood.set', value })`；
   - 日记编辑页读取和保存 → 沿用已有 `diary.js` 与 `health_days.moodValue` 的同事务联动逻辑，新建当日日记时自动预填当日已设心情；
   - `records/edit` 如仍允许录入 `type === 'mood'`，保存时同步更新 `health_days.moodValue`（或将其收敛到统一入口）。

---

## 6. 后端数据结构与云函数接口契约（给 Codex 实现）

### 6.1 `health_days` 文档扩展字段（向后兼容旧文档）

在现有 `health_days`（[cloudfunctions/api/lib/health-domain.js](../cloudfunctions/api/lib/health-domain.js) & [miniprogram/utils/health-domain.js](../miniprogram/utils/health-domain.js)）基础上扩展可选字段，缺省时由 `emptyDay(date)` 自动补齐默认值：

```ts
export type MealSlot = 'breakfast' | 'lunch' | 'dinner'
export type WorkoutType = 'chest' | 'back' | 'legs' | 'shoulders' | 'core' | 'cardio' | 'stretch' | 'rest'

export interface MealRecord {
  checked: boolean
  photoFileId?: string        // 云存储 fileID: cloud://.../records/meals/...
  updatedAt?: string          // ISO timestamp
}

export interface WorkoutRecord {
  type: WorkoutType
  durationMin?: number        // 休息日为 0 或省略；1..300
  note?: string               // <= 120 字，可选
  updatedAt?: string
}

export interface HealthDayV2 extends HealthDay {
  // 既有字段全部保留：date, flow, pain, moods, moodValue, habits, intimacy
  waterMl: number             // 整数 0..2000，默认 0
  meals: {
    breakfast: MealRecord
    lunch: MealRecord
    dinner: MealRecord
  }
  workout: WorkoutRecord | null
}
```

### 6.2 `health_profiles` 共享偏好扩展

在 `health_profiles.settings` 中增加伴侣可见性白名单（默认均为安全开关，且经期/亲密永不列入）：

```ts
export interface CalendarShareSettings {
  mood: boolean       // 默认 true（仅在已绑定伴侣时生效）
  water: boolean      // 默认 true
  diet: boolean       // 默认 true
  dietPhotos: boolean // 默认 true（饮食餐照）
  workout: boolean    // 默认 true
  diaryStatus: boolean // 默认 false 或 true（仅共享「已写/含图」布尔标记，永不共享正文与日记照片）
}
```

### 6.3 `health.change` 新增 Action `kind`

在 `applyChange` 中新增以下幂等、乐观锁校验（`version` + `operationId`）操作：

| `kind` | 参数 | 服务端校验规则 |
| --- | --- | --- |
| `mood.set` | `value: '' \| '超开心' \| '开心' \| '平静' \| '不开心' \| '伤心'` | 仅允许空串或 5 档合法值，复用 `setDayMood` |
| `water.set` | `waterMl: number` | 必须为整数且 `0 <= waterMl <= 2000`；同步更新 `habits[2]`（`waterMl >= 1500` 或 `>= 2000` 可视需求联动，注意不破坏旧单测） |
| `meal.save` | `slot: 'breakfast' \| 'lunch' \| 'dinner'`, `checked: boolean`, `photoFileId?: string` | `slot` 白名单校验；`photoFileId` 若非空必须匹配 `^cloud://[^/]+/records/meals/[a-zA-Z0-9_/-]+\.(jpg\|jpeg\|png\|webp)$`；若 `slot === 'breakfast'` 可选同步 `habits[0]` |
| `workout.save` | `type: WorkoutType`, `durationMin?: number`, `note?: string` | `type` 白名单校验；`durationMin` 为 `0..300` 整数；`note` 截断 120 字；非 `rest` 可选同步 `habits[3]` |
| `workout.clear` | 无额外字段 | 将 `day.workout = null` |
| `share.settings` | `share: Partial<CalendarShareSettings>` | 布尔值白名单更新 `profile.settings.share` |

### 6.4 新增云函数接口：`health.partnerCalendar`

- **请求**：`{ start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' }`（复用 `validateRange`，单次不超过 63 天）
- **鉴权与隐私裁剪（强制要求）**：
  1. 校验调用者当前处于有效已绑定情侣关系（`couples` 表状态 `active`），取另一方 `partnerOpenId`；未绑定直接返回 `{ bound: false, partner: null, days: [] }`。
  2. 读取伴侣的 `health_profiles.settings.share`（及隐私设置），按项决定是否投影字段。
  3. **严格白名单投影**，返回给调用者的每一天只允许包含：
     ```ts
     {
       date: string
       moodValue?: string              // share.mood === true
       waterMl?: number                // share.water === true
       meals?: {
         breakfast: { checked: boolean; photoFileId?: string } // photoFileId 仅在 share.dietPhotos === true 时返回
         lunch: { checked: boolean; photoFileId?: string }
         dinner: { checked: boolean; photoFileId?: string }
       }
       workout?: { type: WorkoutType; durationMin?: number } | null // share.workout === true
       diary?: { hasEntry: boolean; hasImage: boolean; count: number } // 仅当 share.diaryStatus === true，由服务端聚合 diaries 布尔状态，严禁返回正文/标题/图片 fileId！
     }
     ```
  4. **安全红线**：严禁在响应中出现 `flow`、`pain`、`intimacy`、`cycles`、日记 `title/body/images/audio/drawing` 或伴侣 `ownerOpenId`。

### 6.5 饮食图片上传与云存储规范
- **客户端上传流程**：
  1. 用户点击「添加图片」→ `wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album', 'camera'] })`；
  2. `wx.compressImage({ src, quality: 75 })` 控制体积；
  3. 上传至 CloudBase 存储路径：`records/meals/${coupleOrOwnerScope}/${date}/${slot}_${Date.now()}.jpg`；
  4. 拿到 `fileID` 后调用 `health.change({ kind: 'meal.save', slot, checked: true, photoFileId: fileID })`；
  5. 展示时使用 `wx.cloud.getTempFileURL` 批量换取并缓存临时链接（类似 `diary-media.ts`）。
- **内容安全**：若开启 `share.dietPhotos`（伴侣可见），在保存前预留 `security.imgSecCheck` / 现有合规开关钩子，详见 [docs/SECURITY_NOTES.md](./SECURITY_NOTES.md)。

---

## 7. 前端已落地 UI 资产与 `TODO(codex)` 对接清单

以下文件已完成视觉设计与交互原型并验证通过，**Codex 接入真实数据时请保留现有视觉结构、样式 Token 与布局节奏，仅替换数据读写适配层**：

| 文件 | 已完成的 UI 与交互 | Codex 需接入的点（文中均已标 `TODO(codex)`） |
| --- | --- | --- |
| [miniprogram/utils/life-log-ui.ts](../miniprogram/utils/life-log-ui.ts) | 统一心情/餐次/锻炼元数据、自定义 `1.75` 线框 SVG 图标生成、本地暂存适配器、双人对比月度演示数据适配器 | 将 `readLocalLifeLog` / `writeLocalLifeLog` 升级对接 `healthService` 扩展字段；将 `readPartnerCalendarPreview` 替换为真实 `health.partnerCalendar` 云函数调用 |
| [miniprogram/pages/home/index.wxml](../miniprogram/pages/home/index.wxml) & [index.wxss](../miniprogram/pages/home/index.wxss) & [index.ts](../miniprogram/pages/home/index.ts) | 4 枚独立模块瓷砖 + `今日记录` 三栏（心情/饮食+饮水/锻炼）+ 底部「添加图片」轻提示条 + 饮水滑条弹层 + 锻炼选择弹窗 | 心情已直连 `healthService`，需把 `setTodayMood` 切至 `kind: 'mood.set'`；把饮水、三餐打卡、餐食图片上传、锻炼保存接入 `health.change` 持久化与云存储上传 |
| [miniprogram/pages/records/index.wxml](../miniprogram/pages/records/index.wxml) & [index.wxss](../miniprogram/pages/records/index.wxss) & [index.ts](../miniprogram/pages/records/index.ts) | 总日历 5 大视图（心情/饮食色块&图片/饮水/健身/日记）+ 经期收纳进「更多」+ 双人对比视角（月历同格双槽 + 汇总条 + 并排详情卡） | 将月度水/食/练读取切至 `healthService.read` 新字段；将双人对比切至 `health.partnerCalendar`；将云端 `photoFileId` 批量换取临时图链接；在「我的/设置」补齐 `CalendarShareSettings` 隐私开关 |
| [cloudfunctions/api/lib/health-domain.js](../cloudfunctions/api/lib/health-domain.js) & [cloudfunctions/api/actions/health.js](../cloudfunctions/api/actions/health.js) | 未改动（保持线上兼容） | 按第 5、6 节扩展 domain 校验、`health.change` 与 `health.partnerCalendar`，同步 `miniprogram/utils/health-domain.js` |

---

## 8. Codex 验收标准（Definition of Done）

Codex 完成开发后必须全部满足以下条件：
1. **心情全站一致**：在首页设心情 → 日记编辑页与总日历心情视图立即可见同一心情；在日记改心情 → 首页与日历同步更新。
2. **饮水 / 饮食 / 锻炼持久化**：首页修改饮水量、打卡早中晚、上传餐食图、选择锻炼部位后，杀死/重启小程序及切换至总日历对应透镜，云端回显完全一致。
3. **总日历 5 透镜 + 经期收纳**：点击首页 `日历` 默认展示 `心情` 透镜；5 透镜均可正确渲染月度真实数据；饮食支持 `色块 / 图片` 切换；点击 `更多` 可完整使用原有经期记录、统计与周期设置。
4. **双人对比与隐私隔离**：双账号集成测试验证：
   - 绑定伴侣后 `health.partnerCalendar` 返回允许共享的字段；
   - 关闭某项共享开关后该项不再下发；
   - 经期、流量、痛经、亲密记录、日记正文与私密图片在任何条件下均不会返回给伴侣；
   - 第三方未绑定账号调用越权被拒。
5. **回归全绿**：
   - `node scripts/sync-health-domain.cjs` 通过；
   - 根目录 `npm run verify`（`web-prototype` + `miniprogram` + `cloudfunctions/api`）全部通过，不删除或削弱任何已有测试。
