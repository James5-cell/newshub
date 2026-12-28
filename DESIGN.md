# NewsHub 前端设计规范

## 设计体系

NewsHub 是从 NewsNow 演进而来的跨平台 Web/PWA。读者用它扫读科技、科学和开发者资讯、切换来源和查找标题。管理员用来源管理页维护 RSS 和静态来源。Selah 和关于页承载较长的说明内容。现有实现采用 React、TanStack Router、UnoCSS、Radix Dialog 和 Atlaskit 拖拽。

对照六套官网的基础章节与本项目相关的卡片、列表和弹层模式后，选用 **Atlassian Design System**。它同时定义了固定宽、固定窄和流式栅格，适合并列新闻卡片、管理工具和长文阅读。语义 Token 可以直接映射到现有 UnoCSS 和 CSS，保留 NewsHub 的新闻优先层级、红色品牌与深色基调。

| 官方体系 | 与 NewsHub 的适配判断 |
| --- | --- |
| Apple HIG | 安全区、内容优先和自适应布局适合参考。布局指南、尺寸类别和材质与 Apple 平台惯例紧密相关。 [布局](https://developer.apple.com/design/human-interface-guidelines/layout) · [排版](https://developer.apple.com/design/human-interface-guidelines/typography) · [颜色](https://developer.apple.com/design/human-interface-guidelines/color) · [材质](https://developer.apple.com/design/human-interface-guidelines/materials) |
| Material Design 3 | Feed 是直接相关的布局范式。窗口等级、强调色容器和色调层级适合以 Material 组件为核心的产品。 [Feed 布局](https://m3.material.io/foundations/layout/canonical-layouts) · [间距](https://m3.material.io/m3/pages/spacing) · [窗口等级](https://developer.android.com/develop/ui/views/layout/use-window-size-classes) · [排版](https://m3.material.io/styles/typography/applying-type) · [颜色](https://m3.material.io/styles/color/the-color-system/) · [层级](https://m3.material.io/styles/elevation/applying-elevation) |
| Fluent 2 | 4px 间距基准、分组留白和尺寸分级适合桌面工作流。NewsHub 更需要现成的固定窄阅读栅格和并列资讯规则。 [布局与留白](https://fluent2.microsoft.design/layout) · [排版](https://fluent2.microsoft.design/typography) · [颜色](https://fluent2.microsoft.design/color) · [层级](https://fluent2.microsoft.design/elevation/) |
| IBM Carbon | 8px mini unit、2x Grid、productive 字体和中性表面适合高密度后台。其网格与字号更偏向企业任务和数据展示。 [2x Grid](https://www.carbondesignsystem.com/building-blocks/foundations/2x-grid/overview) · [间距](https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview) · [排版](https://www.carbondesignsystem.com/building-blocks/foundations/typography/overview) · [颜色与分层](https://www.carbondesignsystem.com/building-blocks/foundations/color/overview) |
| Atlassian | 2／6／12 列栅格、8px 基础间距、语义 Token 与两种固定阅读宽度覆盖本项目的三类页面。 [栅格](https://atlassian.design/foundations/grid/) · [间距](https://atlassian.design/foundations/spacing/) · [Token](https://atlassian.design/foundations/tokens/design-tokens/) · [排版](https://atlassian.design/foundations/typography/) · [颜色](https://atlassian.design/foundations/color/) · [层级](https://atlassian.design/foundations/elevation/) · [圆角](https://atlassian.design/foundations/radius/) |
| Ant Design | 24 列、8px 布局基准和 React 组件适合中文管理后台。NewsHub 的主要使用场景是跨设备阅读和快速扫读。 [布局](https://ant.design/docs/spec/layout/) · [对齐](https://ant.design/docs/spec/alignment/) · [分组](https://ant.design/docs/spec/proximity/) · [Grid](https://ant.design/components/grid/) · [排版](https://ant.design/docs/spec/font/) · [主题](https://ant.design/docs/react/customize-theme/) · [阴影](https://ant.design/docs/spec/shadow/) |

## 栅格、对齐与留白

| UnoCSS 断点 | 视口 CSS px | 官方栅格 | 槽宽 / 页边 | NewsHub 新闻布局 |
| --- | --- | --- | --- | --- |
| 基础（xxs） | <480 | 2 列 | 12 / 16px | 单张来源卡片，支持横滑和按钮切换 |
| `xs` | 480–767 | 6 列 | 12 / 16px | 单张来源卡片 |
| `s` | 768–1023 | 6 列 | 12 / 16px | 2 张，各占 3 列 |
| `m` | 1024–1439 | 12 列 | 16 / 32px | 3 张，各占 4 列 |
| `l` | 1440–1767 | 12 列 | 16 / 32px | 3 张 |
| `xl` | ≥1768 | 12 列 | 16 / 32px | 3 张，宽度受容器上限约束 |

官方 xxs 从 320px 开始。项目的基础规则也覆盖更窄窗口。短横屏触屏（高度 ≤500px）保留单来源阅读。固定宽含页边 1296px，用于新闻列表。固定窄含页边 864px，用于长文和来源管理。断点在 [breakpoints.ts](src/styles/breakpoints.ts)，UnoCSS 变体、CSS `@screen` 和 JS 媒体查询共用它。

- 页头与主内容使用同一页边。并列卡片按顶边、内容起始边及标题基线对齐。标题、正文和脚注尽量使用同一内容起始线。
- 栅格对齐一级区块。卡片内部用平行的内容填充和间距 Token 对齐，图标与文字居中，标题与元数据按基线排列。 [布局原语](https://atlassian.design/foundations/spacing/primitives)
- 紧密关系用 4–8px，例如图标与标签。卡片内部用 12–24px。页面区块用 32–80px。先通过间距表达分组，再按需使用分隔线。
- 新闻长标题允许换行。来源卡的可用宽度低于 22rem 时隐藏次要来源说明，保留来源名。表单和控件组随可用宽度换行。检查 320px、普通手机、平板、桌面及触屏短横屏。

## Token 与使用

[design-tokens.css](src/styles/design-tokens.css) 定义 CSS 值，[uno.config.ts](uno.config.ts) 提供对应工具类。常规间距、圆角、字号、阴影、颜色和组件尺寸必须引用 Token。新增值先定义用途及适用范围，再更新这份文档。动态新闻源图标、吉祥物动画内部几何、布局比例、满宽和弹性约束按各自的内容需求处理。

| 类型 | 约定 |
| --- | --- |
| 间距 | 官方 `space.0/025/050/075/100/150/200/250/300/400/500/600/800/1000` 对应 0 / 2 / 4 / 6 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 / 80px。用 `gap-space-100`、`px-space-200`。 |
| 圆角 | `radius-xs/small/control/card/dialog/media/full` 对应 2 / 4 / 6 / 8 / 12 / 16 / 999px。用 `rounded-control`、`rounded-card` 或 `rounded-dialog`。 |
| 排版 | `caption` 12/16，`body` 14/20，`reading` 16/24，`subheading` 20/24，`heading` 24/28，`title` 28/32，`display` 32/36。使用 `text-body` 等字号类。字重 400 / 500 / 600 / 700。 |
| 字体角色 | 系统无衬线和中文回退用于内容，等宽用于代码，Baloo 2 用于品牌字标。新闻标题用 16/24，排名和时间用 12/16，页面标题用 28/32 或 32/36。 |
| 组件尺寸 | 管理列表行高 64px。图标 16 / 20 / 24px，来源头像 28px，品牌图标 36px，触控目标至少 44px，桌面新闻卡片 512px 高。用 `size-icon`、`min-h-control`、`h-feed-card`。 |
| 颜色 | `canvas`、`surface`、`raised`、`overlay` 表达表面，`strong`、`default`、`muted`、`subtle` 表达文本层次，`accent` 用于品牌、链接及选中重点。状态使用 `danger`、`warning`、`success`、`info`。 |
| Elevation | 新闻卡片依靠表面与细边。悬浮控件和拖拽预览使用 `shadow-raised`，菜单、搜索和通知使用 `shadow-overlay`。深色表面随层级变亮。 |

正文与卡片表面的对比度为 12.51:1，次要文字与弹层表面为 5.35:1，焦点描边与弹层表面为 7.82:1。颜色状态同时使用文本、图标或选中状态。

## 界面精简与交互

1. **取消彩色左边框。** 用对齐、留白和中性色分隔线组织列表。
2. **删掉多余文字。** 省去宣传副标题、重复标题和从上下文已能推断的说明。
3. **弹窗只开一层。** 编辑、校验、错误和操作确认在同一弹窗内完成。打开弹窗时暂停其他弹窗的快捷入口。
4. **使用平实文案。** 标题写任务，按钮写动作，错误说明发生了什么以及如何继续。
5. **审视后再删一轮。** 对照用户任务逐项检查，移除重复信息和用整行动作即可替代的小按钮。
6. **标识只用于例外。** 停用、更新失败等状态才使用标签样式。来源类型、分类和时间使用普通文字。
7. **保持布局稳定。** 初次加载、取到数据和后台刷新共用布局。预留行高、列位和操作区空间，测量下方锚点的位移。
8. **让整行可点击。** 每一行的主操作使用原生按钮或链接。勾选等独立操作使用同级控件，并检查键盘、触控和焦点回归。
9. **研究真实产品。** 先观察同类任务的入口、信息层级、反馈和退出路径。来源编辑参考 FreshRSS，逐项处理参考 GitHub 收件箱。 [FreshRSS 订阅管理](https://freshrss.github.io/FreshRSS/en/users/04_Subscriptions.html) · [GitHub 通知收件箱](https://docs.github.com/en/subscriptions-and-notifications/how-tos/viewing-and-triaging-notifications/managing-notifications-from-your-inbox)
10. **只用一种骨架。** 列表共用同一个骨架行，沿用数据行的头像、文本和末列位置。行数使用当前列表的可见容量。

## 验证

运行 `pnpm design:check`、`pnpm typecheck`，然后按 [设计 Skill](.agents/skills/newsnow-frontend-design/SKILL.md) 实际打开相应页面并检查截图。交付时附截图路径及覆盖的视口、页面和交互状态。

本地复查可在两个终端运行：

```sh
pnpm dev --host 127.0.0.1 --port 4317
pnpm design:preview
```

截图默认写入 `.cache/design-preview/`。指定输出目录后可追加场景名，如 `pnpm design:preview .cache/design-preview news search`。可用 `DESIGN_URL` 指向已启动的站点，用 `DESIGN_VIEWPORTS=mobile,desktop` 限定视口。脚本默认使用 Google Chrome，`DESIGN_CHROMIUM` 可指定 Chromium 可执行文件。新闻、搜索和后台均使用本地模拟响应，便于复现。Token 静态检查随 CI 执行，视觉复查以真实截图为交付依据。
