# 视觉素材清单与工程落地规范（交接 Codex 执行）

> 本文档与 [HOME_AND_CALENDAR_REFORM_SPEC.md](./HOME_AND_CALENDAR_REFORM_SPEC.md) 配套使用，明确列出首页「今日记录」与统一生活日历（含双人对比视角）所需的**全部视觉素材、图标规范、色彩状态、落盘路径及自动化校验标准**，供 Codex 一次性补齐并接入图标构建管线。

---

## 1. 全站美术与技术基线（所有新增素材必须遵守）

| 项目 | 硬性规范 | 原因 / 校验要求 |
| --- | --- | --- |
| 风格定位 | 暖纸编辑风 · 极简线性手账符号 | 与全站 `#f7f2ec` 暖纸、`#fffefb` 象牙白卡片一致，严禁高饱和卡通贴纸或厚重阴影 |
| SVG 画布与线宽 | `width="24" height="24" viewBox="0 0 24 24"`，`fill="none"`，`stroke="#2f2928"`，`stroke-width="1.75"`，`stroke-linecap="round"`，`stroke-linejoin="round"` | `miniprogram/tests/navigation-icons.test.cjs` 强制断言所有 `LINE_ICON_SOURCES` 为 `24×24` 且 `stroke-width="1.75"` |
| 动态着色约定 | SVG 源中主描边统一用占位色 `#2f2928`，运行时由 `lp-icon` 替换为语义色 | 保证一套 SVG 可复用于未选态、选中态和暗底白字态 |
| PNG 回退规范 | 每枚纳入 `LINE_ICON_SOURCES` 的图标须同步生成 `96×96` 透明底 PNG 至 `miniprogram/assets/icons/line/<name>.png`（单文件 `< 4KB`） | 防止低版本微信 WebView 不兼容 SVG Data URI，同时通过 `navigation-icons.test.cjs` PNG 头检查 |
| 打包体积与配置 | 所有静态图标置于 `miniprogram/assets/icons/` 下，保持 [project.config.json](../project.config.json) 中 `packOptions.include` 包含 `assets/icons` | 确保 `ignoreUploadUnusedFiles: true` 开启时动态图标不被误裁 |
| 版权合规 | 优先选用 `web-prototype/node_modules/lucide-react`（ISC 协议）或自绘原创极简几何 SVG，新增外部来源需同步登记至 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) | 避免商用/提审版权风险 |

---

## 2. 完整视觉素材清单

### 2.1 心情图标组（5 枚 · 全站统一心情）

> **当前状态**：首页、日记、日历目前共用 MingCute 既有表情（`laugh` / `happy` / `meh` / `angry` / `sad`）。  
> **Codex 目标**：保持 5 档语义与 `MOOD_VALUES` 顺序严格一致，可保留现有 5 枚或统一升级为 `stroke-width="1.75"` 的轻润双态线框表情（推荐圆脸+微手绘五官，确保 `26rpx` 双人对比格与 `42rpx` 单人日历格均清晰可辨）。

| 素材 ID | 中文名 | 映射枚举 (`moodValue`) | 视觉隐喻 | 未选色 | 选中描边色 | 柔和圆底色 (`softBg`) | 落地位置 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `mood-elated` (`laugh`) | 超开心 | `超开心` | 弯月笑眼 + 大笑口 | `#a4958e` | `#d98a2b`（暖杏金） | `#fdf3e2` | `lp-icon` / `assets/icons/mingcute/` 或 `line/` |
| `mood-happy` (`happy`) | 开心 | `开心` | 温和微笑圆脸 | `#a4958e` | `#d96b68`（柔珊瑚） | `#fceeed` | 同上 |
| `mood-calm` (`meh`) | 平静 | `平静` | 平缓眉眼 + 轻平嘴角 | `#a4958e` | `#6b8f71`（鼠尾草绿） | `#eef5ef` | 同上 |
| `mood-upset` (`angry`) | 不开心 | `不开心` | 轻皱眉 + 下弯嘴角 | `#a4958e` | `#5c7fa3`（雾霾蓝） | `#edf2f8` | 同上 |
| `mood-sad` (`sad`) | 伤心 | `伤心` | 低垂眼 + 单颗小泪点 | `#a4958e` | `#856e96`（烟紫灰） | `#f2eef6` | 同上 |

**使用尺寸**：首页快记 `38rpx` · 心情日历单人格 `42rpx` · 双人对比格 `26rpx` · 详情胶囊 `34rpx`。

---

### 2.2 饮食餐次图标组（3 枚 · 正式纳入 `lp-icon`）

> **当前状态**：已在 [miniprogram/utils/life-log-ui.ts](../miniprogram/utils/life-log-ui.ts) 中以临时内联 SVG Data URI 实现，视觉已定稿。  
> **Codex 目标**：通过 `miniprogram/scripts/generate-line-icons.mjs` 正式迁入 `LINE_ICON_SOURCES` 并生成对应 `96×96` PNG 回退文件，替换 `life-log-ui.ts` 中的手写内联字符串。

| 素材 ID (`line-*`) | 名称 | 推荐 Lucide 组件 | 视觉隐喻 | 未选色 | 选中描边色 | 柔色底 (`softBg`) | 日历色条色 | PNG 输出路径 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `line-sunrise` | 早餐（早） | `Sunrise` | 地平线升起的晨阳 | `#8c7e78` | `#b87a1d` | `#fdf3e1` | `#d99a38` | `miniprogram/assets/icons/line/sunrise.png` |
| `line-sun` | 午餐（中） | `Sun` | 明朗正午太阳 | `#8c7e78` | `#bf5038` | `#fceee9` | `#d96b52` | `miniprogram/assets/icons/line/sun.png` |
| `line-moon` | 晚餐（晚） | `Moon` | 温柔弯月 | `#8c7e78` | `#704d6f` | `#f3edf3` | `#876486` | `miniprogram/assets/icons/line/moon.png` |

**使用尺寸**：首页饮食胶囊 `26rpx` · 日历详情行 `32rpx`。

---

### 2.3 健身动作图标组（8 枚 · 正式纳入 `lp-icon`）

> **当前状态**：已在 [miniprogram/utils/life-log-ui.ts](../miniprogram/utils/life-log-ui.ts) 中以临时内联 SVG Data URI 实现。  
> **Codex 目标**：正式合入 `generate-line-icons.mjs` → `line-sources.ts` + `assets/icons/line/*.png`，确保在 `26rpx`（双人对比格）和 `38rpx`（单人日历格 / 选择弹窗）下线条清晰不糊边。

| 素材 ID (`line-*`) | 锻炼类型 (`WorkoutType`) | 中文名 | 图标来源 / 造型建议 | 选中描边色 | 柔和底色 (`softBg`) | PNG 输出路径 |
| --- | --- | --- | --- | --- | --- | --- |
| `line-dumbbell` | `chest` | 胸 | Lucide `Dumbbell`（斜置哑铃） | `#b24535` | `#fceeeb` | `miniprogram/assets/icons/line/dumbbell.png` |
| `line-pull` | `back` | 背 | 定制极简引体/背展箭头（见 `life-log-ui.ts` `WORKOUT_SVG_BODIES.back`） | `#3b6a94` | `#edf3f9` | `miniprogram/assets/icons/line/pull.png` |
| `line-walk` *(已有)* | `legs` | 腿 | 复用现有 `line-walk`（Lucide `Footprints`） | `#436022` | `#edf5e4` | 已有 `walk.png` |
| `line-mountain` | `shoulders` | 肩臂 | Lucide `Mountain`（稳定三角峰线） | `#9e6a1d` | `#fcf3e4` | `miniprogram/assets/icons/line/mountain.png` |
| `line-target` | `core` | 核心 | Lucide `Target`（同心稳定环） | `#745180` | `#f3eef6` | `miniprogram/assets/icons/line/target.png` |
| `line-flame` | `cardio` | 有氧 | Lucide `Flame`（燃脂火苗） | `#b72f46` | `#fdf0f1` | `miniprogram/assets/icons/line/flame.png` |
| `line-wind` | `stretch` | 拉伸 | Lucide `Wind`（柔风舒展线） | `#39756d` | `#ebf5f3` | `miniprogram/assets/icons/line/wind.png` |
| `line-coffee` | `rest` | 休息 | Lucide `Coffee`（热茶/恢复日） | `#665952` | `#f1ebe5` | `miniprogram/assets/icons/line/coffee.png` |

**视觉检查点**：8 枚图标必须外形轮廓差异明显（即使单色缩放到 `26rpx` 也能一眼分辨胸/背/腿/有氧/休息），其中 `rest`（休息）底色采用低存在感暖灰 `#f1ebe5`，与 7 种训练日的色相自然区隔。

---

### 2.4 饮水、日记与辅助交互素材组

| 素材 ID / 组件 | 用途 | 视觉规范 | 现状与 Codex 任务 |
| --- | --- | --- | --- |
| `line-water` *(已有)* | 首页饮水栏、水滴标识 | 已有 `water.png`，着色 `#4a93ad`（有水）/ `#968780`（0ml） | 复用即可 |
| 饮水日历液位圆 *(CSS 实现)* | 饮水日历单人圆形液面、首页弹窗水球、双人对比双液柱 | 单人圆 `78rpx×78rpx`；液面渐变 `#86c3d6 → #5ca3bd`，满 `2000ml` 转 `#4a93ad`；双人对比左我 `#5ca3bd` · 右 TA `#6ea894` | 已落地 CSS，Codex 保留即可；可选追加一个满水 `100%` 轻星点徽标 `line-sparkles`（Lucide `Sparkles`） |
| `line-camera` / `line-image` *(已有)* | 饮食「添加图片」通知条、日记日历含图角标 | 已有 `camera.png`、`image.png`；补一枚 `camera-white.png` 供深色通知条回退使用 | 在 `generate-line-icons.mjs` 的白色回退白名单中加入 `'camera'` |
| `line-calendar` / `line-book` / `line-more` *(已有)* | 首页「日记」瓷砖、「日历」胶囊、「更多」入口 | 已有 PNG 与 `1.75` SVG | 复用即可 |
| `line-lock` *(已有)* | 双人对比中伴侣关闭某项共享时的隐私占位 | 着色 `#a4958e`，尺寸 `24rpx` | 在双人详情卡「对方未开启共享」态中调用 |

---

### 2.5 占位图、空态与品牌纹理素材（可选精修项）

| 素材名称 | 使用场景 | 尺寸 / 格式 | 视觉要求 | 优先级 |
| --- | --- | --- | --- | --- |
| 饮食图片加载占位 / 破图兜底图 | 饮食日历「图片模式」加载中或云图临时链接失效时 | `160×160` 轻量 SVG 或纯 CSS 暖灰骨架 | 暖底 `#efe8e0` + 极淡 `line-image` 居中，禁止微信默认灰色裂图 | P1（建议 Codex 必做） |
| 双人对比未绑定引导图 | 未绑定伴侣用户点击 `双人` 视角时弹出的轻量引导态 | 极简双圆线框 SVG（`120×72`） | 沿用 [PRODUCT.md](../PRODUCT.md)「两个独立圆通过共享点相连」品牌符号，描边 `#a26356` + `#c83d53` | P2 |
| 餐食照片缩略图规范 | 饮食日历图片格、双人拼贴格、详情缩略图 | 客户端压缩至最长边 `≤ 1280px`、`quality: 75` | 列表/日历格统一 `mode="aspectFill"` + `lazy-load="{{true}}"`，防止 31 格同时解码卡顿 | P0（Codex 必做） |

---

## 3. Codex 素材工程化落地步骤

1. **扩展图标生成脚本**（[miniprogram/scripts/generate-line-icons.mjs](../miniprogram/scripts/generate-line-icons.mjs)）：
   - 在 `icons` 映射表中新增：`sunrise: 'Sunrise'`、`sun: 'Sun'`、`moon: 'Moon'`、`dumbbell: 'Dumbbell'`、`mountain: 'Mountain'`、`target: 'Target'`、`flame: 'Flame'`、`wind: 'Wind'`、`coffee: 'Coffee'`、`sparkles: 'Sparkles'`，并支持自定义 SVG path 条目 `pull`（`back` 背部训练图标）。
   - 将白色回退 PNG 名单从 `['plus', 'compose', 'tick']` 扩展为 `['plus', 'compose', 'tick', 'camera']`。
   - 保持 `strokeWidth = 1.75`，运行脚本重新生成 `miniprogram/components/base/lp-icon/line-sources.ts` 及对应 `miniprogram/assets/icons/line/*.png`。
2. **清理临时内联 SVG**：
   - 将 [miniprogram/utils/life-log-ui.ts](../miniprogram/utils/life-log-ui.ts) 中的 `MEAL_SVG_BODIES` / `WORKOUT_SVG_BODIES` 改为直接引用 `<lp-icon name="line-sunrise" ... />` 等标准组件调用，获得自动 PNG 回退能力。
3. **补齐测试与体积核验**：
   - 运行 `node --import tsx miniprogram/tests/navigation-icons.test.cjs`（会自动验证所有新增 `LINE_ICON_SOURCES` 的 `stroke-width="1.75"`、着色与真实 PNG 头）。
   - 运行根目录 `npm run verify` 并确认主包新增 PNG 总体积 `< 40KB`。
