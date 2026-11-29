# DSH UI 测绘：`--dsw-*` token 与组件钩子

- 更新：2026-11-30；只读研究，未改宿主源码。
- 源码根 `SRC` = `C:/Users/yh/WorkDeepSeek/插件/_tmp/prism-research/ai/dsh/node_modules/@deepseek-ai/`（下文路径均相对 `SRC`，必要时写全）。
- 方法：读 `src/*.ts(x)`、`src/**/*.module.css`；打包产物 `lib/client.js` 用 `_tmp/prism-research/extract_cssmap.py` 取 CSS module 映射。缺 `lib` 的包（`dsh-client-ui-primitives`）不在解包集内，相关项写「未找到」。
- 口径：文中的「本版哈希」= 当前 asar 构建产物；**不是契约**，宿主重新构建即变。

## 0 结论速览

1. 语义 token 全部定义在 `body`（深色是 `body[data-ds-dark-theme]`），**不在 `:root`**；`:root` 只有 8 个 `--dsw-*`（字体族 2、品牌字体 1、圆角 6 之类的基础量）。
2. `--dsw-*` 是颜色/表面/阴影的设计 token；`--dsh-*` 是几何与字体运行时量（`--dsh-chat-content-width`、`--dsh-content-font-size`）。主题插件只该动前者。
3. 第三方主题的 token 由 `ThemePresenter` 写成 **`body` 的内联 style**（`theme-presenter.ts:85-89`），样式表里同层的 `body[data-ds-dark-theme]{--x:…}` 会被内联值压住。四套配色走 `ctx.theme.register` 最省事；纯 CSS 路线必须 `!important`。
4. 组件里 `data-*` 钩子（`data-conversation-scroll`、`data-chat-flow`、`data-composer-card`、`data-shortcut-modal="settings"` 等）比哈希类名稳；哈希类名失效只会「回退默认外观」，不会崩；真正会坏功能的是布局与 `pointer-events`（见 §4.3）。

## 1 token 表

行号格式 `深色行 / 浅色行`；除注明外文件均为 `dsh-client-ui-theme/src/styles/design-platform.css`。

### 1.1 背景与表面

| token | 深色（解析值） | 浅色（解析值） | 定义处 |
|---|---|---|---|
| `--dsw-alias-bg-base` | `rgb(21,21,23)` `#151517` | `#FFFFFF` | `:329 / :177` |
| `--dsw-alias-bg-layer-1` | `rgb(35,35,36)` `#232324` | `#FFFFFF` | `:333 / :181` |
| `--dsw-alias-bg-layer-2` | `rgb(44,44,46)` `#2C2C2E` | `#FFFFFF` | `:334 / :182` |
| `--dsw-alias-bg-layer-3` | `rgb(53,54,56)` `#353638` | `#FFFFFF` | `:335 / :183` |
| `--dsw-alias-bg-module-platform` | `#353638` | `rgb(245,246,247)` | `:341 / :189` |
| `--dsw-alias-bg-overlay` | `rgb(97,102,107)` `#61666B` | `rgb(233,236,242)` | `:343 / :191` |
| `--dsw-alias-bg-mask-1` | `rgba(0,0,0,.5)` | `rgba(0,0,0,.24)` | `:336 / :184` |
| `--dsw-specific-sidebar-fill` | `rgb(27,27,28)` `#1B1B1C` | `rgb(249,250,251)` | `:471 / :320` |
| `--dsw-specific-input-major` | `#2C2C2E` | `#FFFFFF` | `:465 / :314` |
| `--dsw-specific-menu`（=`--dsw-menu-surface-fill`） | `rgba(48,49,54,.64)` | `rgba(252,253,254,.7)` | `:469→:467 / :318→:316` |
| `--dsw-specific-bubble` | `#2C2C2E` | `rgb(237,243,254)` | `:461 / :309` |
| `--dsw-specific-bubble-highlight` | `rgb(67,69,74)` `#43454A` | `rgb(211,226,255)` | `:460 / :308` |
| `--dsw-specific-tip` | `#353638` | `rgb(245,246,247)` | `:474 / :323` |
| `--dsw-alias-card-fill` | `rgb(33,33,35)` | `rgb(250,250,250)` | `:372 / :220` |
| `--dsw-alias-hovercard-bg` | `rgb(44,44,46)` | `rgb(44,44,46)`（两色相同） | `:378 / :226` |

### 1.2 文本与强调

| token | 深色 | 浅色 | 定义处 |
|---|---|---|---|
| `--dsw-alias-label-primary` | `rgb(249,250,251)` `#F9FAFB` | `rgb(15,17,21)` `#0F1115` | `:411 / :259` |
| `--dsw-alias-label-secondary` | `rgb(207,211,214)` `#CFD3D6` | `rgb(97,102,107)` | `:412 / :260` |
| `--dsw-alias-label-tertiary` | `rgb(173,178,184)` `#ADB2B8` | `rgb(129,133,140)` | `:414 / :262` |
| `--dsw-alias-label-caption` | `rgb(129,133,140)` | `rgb(173,178,184)` | `:402 / :250` |
| `--dsw-alias-label-dimmed` | `rgb(67,69,74)` | `rgb(225,229,238)` | `:405 / :253` |
| `--dsw-alias-brand-primary` | `#F9FAFB` | `#0F1115` | `:355 / :203` |
| `--dsw-alias-brand-primary-new-colorprimary-new-color` | `rgb(86,134,254)` `#5686FE` | `rgb(65,118,230)` | `:354 / :202` |
| `--dsw-alias-brand-text` | `#F9FAFB` | `#0F1115` | `:356 / :204` |
| `--dsw-alias-link` | `rgb(122,170,255)` `#7AAAFF` | `rgb(65,118,230)` `#4176E6` | `:416 / :264` |
| `--dsw-alias-state-error-primary` | `rgb(242,90,90)` | `rgb(236,19,19)` | `:440 / :288` |
| `--dsw-alias-state-success-primary` | `rgb(34,197,94)` | `rgb(34,197,94)` | `:443 / :291` |
| `--dsw-alias-state-warn-primary` | `rgb(245,158,11)` | `rgb(245,158,11)` | `:447 / :295` |
| `--dsw-alias-state-done-primary` | `rgb(167,139,250)` | `rgb(124,58,237)` | `:439 / :287` |
| `--dsw-alias-state-idle-primary` | `rgb(84,85,87)` | `rgb(212,212,212)` | `:442 / :290` |

注：`:202/:354` 的 token 名在源码与 `lib/client.js` 里**都是** `--dsw-alias-brand-primary-new-colorprimary-new-color`（拼接重复，疑似上游笔误）。要引用就按原样写，别用直觉名。

### 1.3 边框、交互、浮层

| token | 深色 | 浅色 | 定义处 |
|---|---|---|---|
| `--dsw-alias-border-l1` | `rgba(255,255,255,.06)` | `rgba(0,0,0,.04)` | `:347 / :195` |
| `--dsw-alias-border-l2` | `rgba(255,255,255,.12)` | `rgba(0,0,0,.1)` | `:349 / :197` |
| `--dsw-alias-border-l3` | `rgba(255,255,255,.16)` | `rgba(0,0,0,.12)` | `:350 / :198` |
| `--dsw-alias-border-l4` | `rgba(255,255,255,.2)` | `rgba(0,0,0,.16)` | `:351 / :199` |
| `--dsw-alias-border-selected` | `rgb(173,178,184)` | 同左 | `:352 / :200` |
| `--dsw-alias-interactive-bg-hover` | `rgba(255,255,255,.08)` | `rgba(38,49,72,.06)` | `:394 / :242` |
| `--dsw-alias-interactive-bg-hover-accent` | `rgba(255,255,255,.24)` | `rgba(38,49,72,.14)` | `:391 / :239` |
| `--dsw-alias-interactive-bg-active` | `rgba(255,255,255,.14)` | `rgba(38,49,72,.1)` | `:390 / :238` |
| `--dsw-alias-interactive-bg-hover-solid` | `rgb(53,54,56)` | `rgb(241,243,245)` | `:393 / :241` |
| `--dsw-alias-scrollbar-bg-l2` | `rgb(84,85,87)` | `rgb(229,229,229)` | `:426 / :274` |
| `--dsw-mask-blur` | `none` | `none` | `gradient-shadow-text.css:18` |
| `--dsw-menu-backdrop-filter` | `blur(40px) saturate(150%)` | 同左 | `gradient-shadow-text.css:19` |

### 1.4 阴影与发光（`dsh-client-ui-theme/src/styles/gradient-shadow-text.css`）

| token | 值（两色共用，仅描边色随主题） | 定义处 |
|---|---|---|
| `--dsw-shadow-lv1` | `0 2px 4px 0 rgba(0,0,0,.05)` | `:5` |
| `--dsw-shadow-lv2` | `0 4px 12px 0 rgba(0,0,0,.02), 0 2px 8px 0 rgba(0,0,0,.04)` | `:7` |
| `--dsw-shadow-lv3` | `0 0 1px 0 rgba(0,0,0,.2), 0 0 4px 0 rgba(0,0,0,.02), 0 12px 32px 0 rgba(0,0,0,.08)` | `:8-9` |
| `--dsw-elevation-stroke-color` | 浅色 `border-l4`、深色菜单面 `border-l3` | `:17`；深色重绑 `:22-24` |
| `--dsw-elevation-stroke` | `0 0 0 .5px var(--dsw-elevation-stroke-color)` | `:33` |
| `--dsw-elevation-panel` | 发丝描边 + `0 3px 8px` + `0 0 16px rgba(0,0,0,.02)` | `:34-35` |
| `--dsw-elevation-prominent` | 发丝描边 + `0 3px 8px` + `0 0 20px rgba(0,0,0,.05)` | `:36-37` |
| `--dsw-elevation-soft` | 发丝描边 + `0 4px 16px` + `0 0 24px rgba(0,0,0,.03)` | `:38-39` |
| `--dsw-linear-gradient-think` | 浅 `#fff→透明`；深 `#151517→透明` | `:2`；深色 `:43` |

「发光」在本项目里就是 `--dsw-elevation-*` 的第二层大模糊（0 0 20/24px）；没有独立的 glow token。

### 1.5 字体与圆角

| token | 值 | 定义处 |
|---|---|---|
| `--dsh-font-family-text-default` | `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', …` | `dsh-client-ui-theme/src/styles/base.css:7-8` |
| `--dsw-font-family` | `var(--dsh-font-family-text-default)` | `base.css:9` |
| `--dsw-font-family-brand` | `'Montserrat', var(--dsh-font-family-text-default)` | `base.css:10` |
| `--dsh-font-family-code-default` | `'SF Mono','JetBrains Mono','Fira Code',Consolas,…` | `base.css:11-12` |
| `--dsh-font-family-text/-code/-terminal` | 用户在设置里填的字体列表（运行时写在 body） | `theme-settings.ts:85`（`--dsh-font-family-${kind}`） |
| `--dsh-content-font-size` | 10–22，默认 14 | `theme-settings.ts:58` |
| `--dsh-code-font-size` | 10–16，默认 11 | `theme-settings.ts:59` |
| `--dsh-terminal-font-size` | 10–20，默认 13 | `theme-settings.ts:60` |
| `--dsw-radius-xs/sm/md/lg/xl/panel` | 4/8/12/16/20/28px | `base.css:18-23` |
| `--ds-transition-duration(-fast/-slow)` | .2/.1/.3s；`--ds-ease-in-out` | `base.css:14-16` |

### 1.6 host 真实取值（给四套配色对齐用）

按 `var` 链解析出的实际宿主值（深色默认；浅色对照）。**未连活页面实证**——`Theme.listTokens` inspect 10s 超时（页面未开），值为静态解析。

- 深色：bg `#151517`；surface-1 `#232324`；surface-2 `#2C2C2E`；surface-3 `#353638`；侧栏 `#1B1B1C`；输入框 `#2C2C2E`；菜单 `rgba(48,49,54,.64)`。
- 深色文本：主 `#F9FAFB`；次 `#CFD3D6`；三 `#ADB2B8`；说明 `#81858C`。
- 深色强调：`#5686FE`（`brand-primary-new-color…`）/ 链接 `#7AAAFF`；边框发丝 `rgba(255,255,255,.06)`，常规 `.12`，强 `.16`，最外 `.2`；选中灰 `#ADB2B8`。
- 深色语义：错误 `#F25A5A`、成功 `#22C55E`、警告 `#F59E0B`、完成紫 `#A78BFA`。
- 浅色：bg `#FFFFFF`；侧栏 `#F9FAFB`；文本 `#0F1115`；次 `#61666B`；强调 `#4176E6`；边框 `rgba(0,0,0,.04/.1/.12/.16)`。

对齐口径建议：`--prism-text` 取 `label-primary`，`--prism-accent` 取 `brand-primary-new-color…`（或 `link`），`--prism-border` 取 `border-l2`（常规）/`l3`（分区线），`--prism-surface` 取 `bg-layer-1`，页面底取 `bg-base`。四套色都要同时给浅/深（`ThemeTokenModes` 双值强制，`index.ts:62-67`）。

## 2 组件钩子表

选择器均按「CSS 能直接写」给出；`[class*="_x"]` 的哈希前缀见每行证据所在构建。

| 目标 | 稳定选择器 | 源码证据（`SRC` 相对） | 失效表现 |
|---|---|---|---|
| 侧栏列容器 | `[class*="_sidebarCol"]` | `dsh-client-ui-layout/src/client/AppFrame.tsx:314`；`AppFrame.module.css:59-67`（`background: var(--dsw-specific-sidebar-fill)`、`border-right: .5px var(--dsw-alias-border-l3)`） | 类哈希变 → 回退默认侧栏底色/分界线，不崩 |
| 侧栏导航滚动区 | `[data-sidebar-scrollport]` | `dsh-client-ui-sidebar/src/client/SidebarRoot.tsx:414` | 属性改名 → 覆盖失效，回退默认 |
| 侧栏导航行 / 激活行 | `[class*="_panelRow"]`、`[class*="_panelEntryActive"]` | `SidebarRoot.module.css:708`（行色 `:721` 用 `--dsw-alias-label-primary`）、`:639`、`:660-661` | 哈希变 → 回退默认行样式 |
| 侧栏底部设置区 | `[class*="_settingsArea"]` | `SidebarRoot.module.css:810`（`.settingsArea, .footerActions`） | 哈希变 → 回退 |
| 侧栏 macOS 顶条 | `[class*="_topStrip"]` | `SidebarRoot.tsx:329`（仅 `darwinDesktop` 渲染） | 非 macOS 不存在；改名只影响该平台 |
| 会话顶栏 | `header:has([data-conversation-header-leading])` | `dsh-client-ui-conversation/src/client/skeleton/ConversationHeader.tsx:18-19`；样式 `ConversationRoot.module.css:23-32`（`min-height:76px`、`border-bottom:.5px var(--dsw-alias-border-l3)`） | 选择器落空 → 回退默认顶栏，不崩 |
| 顶栏标题行 | `[class*="_titleRow"]` | `ConversationHeader.tsx:24`；`ConversationRoot.module.css:65-89` | 回退默认排布 |
| 底栏槽（`shell.bottom`） | `[data-shell-bottom]` | `dsh-client-ui-layout/src/client/AppFrame.tsx:325`；`AppFrame.module.css:355-361` | 默认空（仅 inspector 占用，`dsh-experimental-inspector/src/client/bottom/page.tsx:63`）；改它只影响空槽 |
| composer 底 dock | `[data-composer-dock]` | `dsh-client-ui-conversation/src/client/skeleton/InputBar.tsx:596` | 属性改名 → 回退默认状态条 |
| 消息列表滚动容器 | `[data-conversation-scroll]` | `ConversationContent.tsx:202`；`ChatView.module.css:49-53`（`overscroll-behavior-y:none`） | 落空 → 滚动照旧，只少皮 |
| 消息列 / 流容器 | `[data-chat-flow]` | `dsh-client-ui-chat/src/client/chat/ChatView.tsx:244`；`ChatView.module.css:69-82` | 落空 → 回退默认列宽 |
| 用户消息行 | `[data-chat-flow-kind="user"]` | `ChatNodeSeat.tsx:160-166`（`data-chat-flow-kind={node.kind}`）；行布局 `MessageItem.module.css:3-8`（右对齐） | 落空 → 回退默认右对齐 |
| 用户气泡 | `[data-message-bubble]` | `dsh-client-ui-chat/src/client/chat/UserContent.tsx:47`（`<UserMessageBubble data-message-bubble="" …>`，来自 `dsh-client-ui-primitives`） | 气泡自身 class 未找到：primitives 未解包；`data-*` 仍在 |
| 助手消息体 | `[data-chat-flow-kind="assistant-step"]` | 节点 key `assistant-step`：`register-node-renderers.ts:58-73`；正文 `AssistantMarkdown.tsx:149-150`；`AssistantMarkdown.module.css:9-15`（`color: var(--dsw-alias-label-primary)`） | 落空 → 回退默认字色 |
| 助手「气泡」 | **无气泡容器**：`AssistantMarkdown.module.css:9-15` 无 background/border/radius，`.flowItem` 也无 | 同左；`ChatView.module.css:102` | 想加气泡底色只能自绘 wrapper 或给 `[data-chat-group-part="response"]` 加背景（会改观感，不改布局） |
| 响应分组 / 推理分组 | `[data-chat-group-part="response"]`、`[data-chat-group-part="reasoning"]` | `ChatNodeSeat.tsx:160`；`AssistantMarkdown.module.css:27`（reasoning 块间距 4px） | 落空 → 回退默认分组样式 |
| 思维链/过程行 | `[data-chat-flow-kind="turn-process"]` | `ChatView.module.css:140`；`ChatNodeSeat.tsx:165` | 回退默认折叠行 |
| composer 卡片 | `[data-composer-card]` | `InputBar.tsx:461-462`；`InputBar.module.css:9-14 / :63-86`（`background: var(--dsw-specific-input-major)`；`box-shadow: var(--dsw-elevation-soft)`；`--dsw-elevation-stroke-color: var(--dsw-alias-border-l2)`） | 落空 → 回退默认卡片 |
| composer 座位 | `[data-composer-seat]` | `ConversationContent.tsx:185` | 落空 → 输入框不贴底，但功能正常 |
| 设置面板 | `[data-shortcut-modal="settings"]` | `dsh-client-ui-settings-general/src/client/SettingsRoot.tsx:71-73`；`SettingsRoot.module.css:67-119`（遮罩 `--dsw-alias-bg-mask-1`、面板 `bg-layer-2` + `elevation-prominent`） | 落空 → 回退默认设置页 |
| 设置导航格 | `[class*="_navCell"]` / 激活 `[class*="_navCell"][class*="_active"]` | `SettingsRoot.module.css:159-186` | 哈希变 → 回退 |
| 右键/斜杠菜单项 | `[class*="_itemName"]` 等 | `dsh-client-ui-input-trigger` 的 `MenuView`，本版前缀 `pc3rQa_`（`item/itemAlias/itemDescription/itemIcon/itemName`） | 回退默认菜单项 |
| 首页标题组 | `[class*="_headline"]` | `EmptyHero.tsx:137`；`HeroShell.module.css:29-45`（`font-size:26px`/`line-height:32px`/`font-weight:500`、`color: var(--dsw-alias-label-primary)`） | 落空 → 回退默认标题；`[class*="_headline"]` 也会命中 ContextMeter 的 `A6Bq1a_headline` |
| 右侧栏列 | `[data-rightbar-col]` | `AppFrame.tsx:59`（`RightbarColumn`）与 `:321`；`AppFrame.module.css:264` | 落空 → 回退默认面板 |
| 全局浮层 | `[data-shell-overlay]` | `AppFrame.tsx:328`；`AppFrame.module.css:363-372`（层 `pointer-events:none`，子项 `auto`） | 若把层改成 `auto` → 挡住全应用点击（**别改**） |

本版构建哈希（仅供 grep 定位，别写死）：layout `mP3x-q_`、sidebar `wtg9ga_`、chat `V4vHZW_`、MessageItem `LOmM4q_`、AssistantMarkdown `xMeOpW_`、conversation `an3WzG_`、HeroShell `WOwLGG_`、InputBar `GRgSLq_`、ContextMeter `A6Bq1a_`、MenuView `pc3rQa_`。

## 3 主题落盘机制

### 3.1 首屏（脚本运行前）

- head 预涂画布：`:root{color-scheme:light|dark}` + `body{background-color:…}`，浅 `#fff` / 深 `#151517`（`dsh-client-ui-theme/src/boot-theme.ts:19-24`）。
- body 脚本在应用脚本前写：`document.documentElement.dataset.dsThemeSource = preference`、`document.body.toggleAttribute('data-ds-dark-theme', dark)`，并写三个字号与各字体变量（`boot-theme.ts:35-42`）。
- `dark` 判定：`preference==='dark' || (preference==='system' && matchMedia('(prefers-color-scheme: dark)').matches)`（`boot-theme.ts:37-40`）。默认偏好 `system`（`theme-settings.ts:21`）。

### 3.2 运行期（谁在写属性）

`dsh-client-ui-layout/src/client/theme-presenter.ts`：

- `:17` `DARK_ATTRIBUTE='data-ds-dark-theme'`；`:28` `THEME_SOURCE_ATTRIBUTE='data-ds-theme-source'`。
- `apply(snapshot)` `:70-89`：`documentElement.style.colorScheme = active.colorScheme`；`data-ds-theme-source` = `preference==='system' ? 'system' : scheme`；`body.setAttribute/removeAttribute('data-ds-dark-theme')`；三个字号逐条 `body.style.setProperty`；字体列表空则 `removeProperty`；先移除上一轮 `appliedTokens`，再把 `active.tokens` 逐条 `body.style.setProperty`（`:85-89`）。
- 订阅：`dsh-client-ui-layout/src/client/index.ts:237-238`（`presenter.apply(ctx.theme.getTheme())` + `ctx.on('theme/change', …)`）。
- 卸载：`theme-presenter.ts:99-107` 对称删除属性与内联变量。

结论：`body[data-ds-dark-theme]` 由 **ThemePresenter** 按 `active.colorScheme` 写，不按主题 id（`index.ts:76-79` 注释明说）；首屏还有 boot 脚本先写一次。

### 3.3 `--dsw-*` 注入在哪

- 语义 token：`body`（浅色，`design-platform.css:176` 起）与 `body[data-ds-dark-theme]`（深色，`:328` 起）。
- `:root` 只放 `--dsh-font-family-*`、`--dsw-font-family(-brand)`、`--dsw-radius-*`、过渡曲线（`base.css:6-24`，其中 `--dsw-*` 8 个）。
- 第三方主题 token：`body` 的内联 style（§3.2），优先级高于任何样式表同层声明。

### 3.4 字体变量

- 字体族：`--dsh-font-family-text|code|terminal`（空串 = 用内置栈）；合成栈 `--dsw-font-family` / `--dsw-font-family-brand`（`base.css:9-10`）。
- 字号：`--dsh-content-font-size` / `--dsh-code-font-size` / `--dsh-terminal-font-size`（`theme-settings.ts:58-60`），由 presenter 写成 body 内联。
- 字体列表规范化：逗号分隔、去引号/反斜杠/尖括号/控制字符、非 generic 名字补双引号（`theme-settings.ts:163-169`）。

### 3.5 客户端如何拿 ThemeSnapshot

- 服务：`ctx.theme`（`dsh-client-ui-theme/src/client/index.ts:134-135`），事件 `'theme/change'(snapshot)`（`:144`）。
- 快照：`ThemeSnapshot`（`:100-117`）= `{ preference, fontSizes, fontFamilies, active, themes, revision }`；`active.tokens` 已把覆盖层按当前色彩模式折入。
- 读：`ctx.theme.getTheme()`（`:229`）；写：`setTheme(id)`（`:258`，未知 id 抛 `theme "${id}" is not registered`）、`setFontSize`（`:274`）、`setFontFamily`（`:312`）、`register(definition)`（`:354`，`'system'` 不可注册，重复 id 抛错，返回 disposer）、`overrideTokens(source, tokens)`（`:388`，按 source 整层替换）。
- 组件侧只读 CSS 变量，不自己存主题状态（README.zh.md:28）。

## 4 给主题插件的最小安全覆盖建议

### 4.1 两条通道，按需选

1. **颜色/表面 token 走 `ctx.theme.register`**：`ThemeDefinition.tokens` 由宿主写成 body 内联变量，不会被任何样式表反压，也不必猜 token 名之外的 DOM。四套配色 = 四个 id（都 `colorScheme:'dark'`，或两深两浅各一），每个 tokens 给全色板。
2. **结构/毛玻璃/壁纸等 token 覆盖不到的，走 `body[data-dsh-prism]` 作用域 CSS**：选择器优先用 `data-*`（§2），哈希类名只做兜底。
3. **绝不要用 `:root` 覆盖 `--dsw-*`**：宿主 token 定义在 body，`:root` 会被 body 的声明覆盖；而 `body` 内联 token 又会压过样式表。要改 token，要么 register，要么在 body 选择器上加 `!important`（并注释原因）。

### 4.2 可以放心改的（只外观）

背景/前景色、`border-color`、`box-shadow`、`backdrop-filter`、`border-radius`、`opacity`、`transition`（仅颜色/阴影属性）、`font-family`/`font-size`（正文层，别动 `--dsh-content-font-size` 本身）、`letter-spacing`、`background-image`（渐变/噪点，别盖内容可读性）。

### 4.3 别碰（会坏功能 / 会错位）

| 对象 | 证据 | 后果 |
|---|---|---|
| `[data-shell-overlay]` 的 `pointer-events` | `AppFrame.module.css:363-372` | 改成 `auto` → 全应用点不动 |
| `.frame` 的 `grid-template-columns` / 宽度 | `AppFrame.tsx:289-297`（内联 style） | 三栏错位、拖拽把手脱节 |
| `[class*="_widthHandle"]` | `ConversationRoot.module.css:344-393` | 拖列宽失效/把手消失 |
| `[class*="_drawerMask"]` | `AppFrame.module.css:310`；`AppFrame.tsx:312` | 抽屉点遮罩关闭失效 |
| `[data-window-drag]` 行的 `pointer-events`/`-webkit-app-region` | `ConversationHeader.tsx:18`；`SidebarRoot.tsx:330` | 顶栏不能拖窗 |
| `[data-conversation-scroll]` 的 `scrollbar-gutter`/`overflow` | `ConversationRoot.module.css:202-215` | 输入卡左右跳、滚动锚定异常 |
| `--dsh-chat-content-width`、`--dsh-composer-card-max-width`、`--dsh-composer-side-clearance` | `ConversationRoot.module.css:100-110` | 消息列与输入卡错位 |
| `position`/`display`/`z-index` on 布局列 | §2 各行 | 层叠或点击顺序改变 |

### 4.4 五个高风险点

1. **内联 token 压样式表**：第三方主题激活时，`body[data-ds-dark-theme]{--dsw-alias-bg-base:…}` 不生效；必须 register 或 `!important`。这也是「切主题只变一半」的根因。
2. **字号也是内联**：`--dsh-content-font-size` 由 presenter 写 body 内联；插件在 CSS 里改它无效，要走 `ctx.theme.setFontSize('text', px)`。
3. **哈希类名随构建变**：`mP3x-q_` 之类在升级后静默失配；清单里每条都填了失效表现，升级后逐项验。只回退外观，不崩。
4. **助手没有气泡容器**：`AssistantMarkdown.module.css:9-15` 无背景；想「气泡」只能自绘或给响应分组加背景，别指望改一个 class 就出现。
5. **浮层 click-through 契约**：`[data-shell-overlay]` 自身不接收事件，条目自行 `pointer-events:auto`；自绘壁纸/水波若要全屏铺，挂 body 自建容器，别塞进 overlay 层并改其 pointer-events。

## 5 复现与自检

```bash
cd "C:/Users/yh/WorkDeepSeek/插件/_tmp/prism-research"
python extract_cssmap.py "ai/dsh/node_modules/@deepseek-ai/<包>/lib/client.js"   # 看 key -> 哈希类名
```

源码侧核对（均在本报告引用处）：

```bash
SRC="ai/dsh/node_modules/@deepseek-ai"
grep -n "data-ds-dark-theme\|dsThemeSource" $SRC/dsh-client-ui-theme/src/boot-theme.ts
grep -n "setAttribute\|style.setProperty" $SRC/dsh-client-ui-layout/src/client/theme-presenter.ts
grep -rn "data-conversation-scroll\|data-chat-flow\|data-composer-card\|data-shortcut-modal=\"settings\"\|data-shell-bottom\|data-shell-overlay" $SRC/dsh-client-ui-*/src
```

本报告每行均已按上述方式命中；未命中项只有一处：`UserMessageBubble` 的类名（`dsh-client-ui-primitives` 未解包，稳定钩子用 `data-message-bubble`）。

## 6 缺口（下一轮可补）

- `dsh-client-ui-primitives` 未解包 → 用户气泡/按钮/菜单的类名与内部 token 未测绘；需要时从 `app.asar` 补解该包。
- 活页面实测未做（`Theme.listTokens` 超时）：§1.6 的值是静态解析，若要与实际 computed style 对齐，开页面后重跑 inspect。
- 官方 `cot-translation`、`dsh-codex-effort-slider` 等第三方插件的 DOM 钩子不在本报告范围（计划书 §4.4 单列）。
