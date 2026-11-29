# DSH 主题插件参考调研（ref-themes）

调研对象：官方 `@deepseek-ai/dsh-client-ui-theme`、已装 `dsh-cyrene-theme`、`dsh-theme-picker`；目标：给 dsh-obsidian-prism 定架构。
只读研究，未改任何源码。

路径缩写：

- `OE/` = `C:/Users/yh/WorkDeepSeek/插件/_tmp/prism-research/ai/dsh/node_modules/@deepseek-ai/`
- `CT/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-cyrene-theme/`
- `TP/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-theme-picker/`
- `P/`  = `C:/Users/yh/WorkDeepSeek/插件/dsh-obsidian-prism/`

---

## 1. 主题插件的最小正确形态

### 1.1 package.json 的 `dsh` 字段

```jsonc
"dsh": {
  "bundle": { "patch": "./cordis.patch.yml" },   // 装包时插入插件树
  "client":  { "platform": "web", "immediately": true, "inject": [] }
}
```

- 谁读：`dsh-client-modules`。`parseDshClient` 校验 `platform` 为 string、`inject/external` 为 string[]、`immediately` 为 boolean，`lib/index.js:78-98`；只有 `decl.platform === "web"` 才进模块表，`lib/index.js:789-800`。
- 声明了 `dsh.client` 却 `exports` 没有 `"./client"` → 抛 `client-modules: <pkg> declares dsh.client but exports no "./client" bundle`（`lib/index.js:789-800`）。
- `immediately` 决定是否进启动批次（`lib/index.js:466`），本插件应为 `true`，否则主题晚到会闪一下默认配色。
- `bundle.patch` 指向的 `cordis.patch.yml` 是被 `dsh plugin --profile <p> add` 安装时读的（`P/cordis.patch.yml:1-5`；cyrene 同形态 `CT/package.json:12-20`）。
- 浏览器侧 CSS/副作用在 factory 物化时执行（`OE/dsh-client-modules/README.zh.md:77`），Loader entry 名 = 包名（同文件 `:80`）。

### 1.2 skin.json

- 本项目 `P/skin.json:1-18`：`id/name/nameEn/author/tagline/description/tags/bodyAttr/dshCompatibility/package/preview`。
- **DSH 核心与官方主题包都不读它**（对 `@deepseek-ai/*` 全量 grep `skin.json` 无命中）。读它的是商店/市场侧：theme-picker 依赖 `dsh-market` 的注册表分类，而市场「对编译进名单或带包根 skin.json 的主题」才做排他（`TP/README:12`）。
- 结论：skin.json 是**市场元数据 + 自我声明**，不是运行时契约；但它是被市场判定为「主题」的两条路之一（另一条是名称进名单），不能省。

### 1.3 客户端半入口

手写 CJS，无需构建：

```js
window.__ModuleLoader__.load({ id: "dsh-obsidian-prism", factory: (require) => {
  /* 普通 CommonJS */
  return { inject: [], apply(ctx) { ... } }
} })
```

依据：cyrene `CT/client.js:1-21`（`:19-21` 是 `__ModuleLoader__.load({ id, factory })` 本体）；本项目 `P/client.js:1-149` 已是此形态。
`exports["./client"] → ./client.js`（`P/package.json:1-22`）。

### 1.4 bodyAttr

- **没有任何框架代码机械读取它**。它只是三处约定对齐：① 自己 CSS 的作用域选择器；② skin.json 的声明；③ 第三方适配器的选择器（theme-picker 内置适配器直接硬编码 `CYRENE_BODY_ATTR="data-dsh-cyrene"`，`TP/client.js:47`，关闭态 CSS 见 `:205-210`）。
- 所以值必须「仅出现即生效」（属性存在性），不要把开关写进值里 —— 见 §5 坑 2。

### 1.5 三件套的分工

| 文件 | 读者 | 作用 |
| --- | --- | --- |
| `package.json.dsh` | client-modules / 安装器 | 声明 web 半与 patch |
| `cordis.patch.yml` | `dsh plugin add` | 把条目插进 profile 插件树 |
| `skin.json` | 市场/商店（间接影响 theme-picker 分类） | 主题元数据 + bodyAttr 声明 |
| `client.js` | 浏览器 ModuleLoader | 真正的运行时 |

---

## 2. `ctx.theme.register(ThemeDefinition)`

### 2.1 精确签名

`OE/dsh-client-ui-theme/src/client/index.ts:354`

```ts
register(definition: ThemeDefinition): () => void
```

类型（同文件）：

- `:54` `type ThemeTokens = Record<string, string>`
- `:62-67` `ThemeTokenModes { light: string; dark: string }`
- `:70` `type ThemeTokenOverrides = Record<string, ThemeTokenModes>`
- `:73-97` `interface ThemeDefinition { id: string; colorScheme: 'light' | 'dark'; tokens: ThemeTokens; icons?: IconReplacements }`

校验与 disposer：

- `:355` id 不能是 `"system"` → `"system" is a preference, not a registrable theme id`
- `:356-358` 重复 id → `theme "<id>" is already registered`
- `:359` `validateIcons`（icon 映射见 README.zh.md:44：只允许 ui-primitives 的 `ICON_SYMBOLS` id，值须是完整 SVG，根需 `viewBox`，禁 `<style>/<script>`；图标仅产品图标可换，README.zh.md:139）
- `:362-369` 返回的 disposer 移除注册；若被移除的正是当前 preference，回落到 `DEFAULT_PREFERENCE` 并 publish。

### 2.2 token 覆盖字段

- `tokens` 是 `ThemeTokens`（扁平 name → 值），**不是** `{light,dark}` 二元组；`colorScheme` 决定这套 token 属于亮还是暗。
- 需要分亮/暗两套时用 `overrideTokens(source, ThemeTokenOverrides)`：`:388-397`，每个 `source` 一层，后注册层按 seq 覆盖同名 token；`:493-513` 拒绝裸字符串（`"is a bare string — pass { light: …, dark: … }"`）。折叠发生在 `composeActive` `:424-433`（按 `active.colorScheme` 取 light/dark 值）。
- 官方承认的 token 清单（inspect 用，14 个）：`--dsw-alias-bg-base`、`--dsw-alias-bg-layer-1`、`--dsw-alias-bg-layer-2`、`--dsw-alias-bg-overlay`、`--dsw-alias-border-l1`、`--dsw-alias-border-l2`、`--dsw-alias-brand-primary`、`--dsw-alias-label-primary`、`--dsw-alias-label-secondary`、`--dsw-alias-state-error-primary`、`--dsw-alias-state-idle-primary`、`--dsw-alias-state-success-primary`、`--dsw-alias-state-warn-primary`、`--dsw-specific-sidebar-fill`（`index.ts:153-168`，全部 `requiresLightAndDark: true`）。
- 官方明确：**不校验一组覆盖是否完整**（README.zh.md:137）。少一个就露默认色。

### 2.3 注册时序

- 主题服务由 ui-theme 自己的 `apply(ctx)` 提供：`:604-609`（`ctx.provide('theme', theme)`）；同文件 `:595` `inject = ['slots','locale','remote','configForms']`。
- 因此**在自己的 `apply` 里调 `ctx.theme.register(...)`** 才是安全时序。取服务推荐反射：cyrene 的 `themeService()` 用 `ctx.get("theme")` 并注释「声明成必需会让插件在没有界面的宿主里直接起不来」（`CT/client.js:2410-2430`）。
- 声明 `inject: ['theme']` 也能保证顺序，但 headless/无 UI 宿主会直接起不来。
- `setTheme(id)` `:258-266`：未知 id 抛 `theme "<id>" is not registered`；**第三方 id 不写设置**（`:264` 只在 `isThemePreference(id)` 时持久化），所以注册的主题**不跨重启**，重载后回到已保存的 `light/dark/system`（README.zh.md:44 同义）。

### 2.4 两条路线能否并用 / 优先级

能并用，优先级是硬的：

- 快照落到 DOM 是**body 上的 inline style**：`OE/dsh-client-ui-layout/src/client/theme-presenter.ts:87-90` 对 `snapshot.active.tokens` 逐个 `body.style.setProperty(name, value)`；每轮先撤自己上一轮写的（`:85-86`），dispose 全撤（`:99-109`）。
- 所以：`register/overrideTokens` 产出的 `--dsw-*`（inline）**压过**自建样式表里同名的 `--dsw-*`（作者样式），只有作者样式带 `!important` 才能反压。
- 分工建议：颜色/描边/字号走 token；玻璃模糊、壁纸、圆角、自定义模块走自建 CSS，且**不要**在自建样式表里重声明 `--dsw-*`。
- 深浅色统一看 `body[data-ds-dark-theme]`（presenter `:75-76` 只在 dark 时设），不要自己另造一套。
- `bodyAttr` 与你注册的主题 id **没有绑定关系**：注册 `obsidian-prism` 不会自动加 body 属性，反之亦然。两套系统要自己保持一致（例如在 `theme/change` 里、或注册的 colorScheme 上再决定 body 属性）。

---

## 3. cyrene-theme 实战（纯 bodyAttr 路线）

**不注册主题**：没有调用 `ctx.theme.register`；README:19 直言主题 UI 就是「客户端半注入一份作用域化样式表」。

- 常量：`PACKAGE_ID='dsh-cyrene-theme'`、`BODY_ATTR='data-dsh-cyrene'`、`SKIN_ATTR='data-cyrene-skin'`（`CT/client.js:27-31`）；作用域选择器 `body[data-dsh-cyrene][data-cyrene-skin="on"]`（`:122`），深色再加 `[data-ds-dark-theme]`（`:187`）。
- CSS 注入：`ctx.effect` 里建 `<style data-plugin-css="<PACKAGE_ID>">`，disposer `tag.remove()`（`:3720-3726`）；第二张 `<style data-plugin-css="<PACKAGE_ID>-hero">` 放在后面靠同权重后写覆盖（`:3730-3740`）。
- body 作用域：`ctx.effect(() => { document.body.setAttribute(BODY_ATTR,""); return () => { body.removeAttribute(BODY_ATTR); body.removeAttribute(SKIN_ATTR) } })`（`:3743-3749`）。
- 清理 loader 认领：把 `<style data-plugin="<PACKAGE_ID>":not([data-plugin-css])>` 的 `data-plugin` 摘掉，避免卸载时被 loader 连带删掉别人的运行时样式（`:3753-3756`）。**反向教训**：不写 `data-plugin` 的 `<style>` 会被 loader 认领成本插件并随卸载删除。
- 设置页/开关：`safeInject("settings.section", …)`（`:3850`）、`sidebar.footer.action`（`:3843`）、hero 槽 `priority:-1`（`:1266`，README:247：非 -1 会撞桌面版宿主 p0）。
- 外观三档：`themeService().setTheme(mode)`（`:2460-2481`，`:2465`），服务不在就自己写 `body[data-ds-dark-theme]`（`:2472-2480`）；当前值读 body 属性（`:2484-2487`）。README:219 同义。
- 卸载：全部挂在 `ctx.effect` 上，样式表与 body 属性自动还原；配置存 localStorage。README 明确「卸载时全部还原」（`CT/client.js:12`）。
- 与 theme-picker 的配合**不是插件自己对接**：picker 内置软适配器，走 `GET/POST /cyrene/state`（带 rev 乐观锁）再落到 `body[data-cyrene-skin]`（`TP/README:16`，`TP/client.js:334` 的 `SOFT_ADAPTERS`）。第三方插件除非自己提供 HTTP 状态路由并被 picker 收录，否则只有整插件开关。
- 安装要求（README:35-53）：`dsh plugin --profile desktop add <dir|npm|github>`，装完**刷新页面**；卸载 `dsh plugin --profile desktop remove dsh-cyrene-theme`。`engines.node >= 18`（`CT/package.json:50-52`）；**没有 skin.json**、package.json 的 `dsh` 里也没有 skin 相关字段（`:12-20`）。

---

## 4. theme-picker 对本插件这种皮肤插件做什么

- 列已装主题：`GET /dsh-market/installed`、`/dsh-market/registry`（`TP/README:11`）。判据 `isTheme`：排除自身 → 市场分类名/repo 命中 → 兜底**包名含 `skin` 或 `theme`**（`TP/client.js:539-548`）。
  - ⚠️ `dsh-obsidian-prism` 两个词都不含，且未进市场名单 → **本地安装时 picker 根本不会把它列为主题插件**（不会出现在皮肤列表、也不会被排他处理）。
- 切主题时（`applyTheme`，`TP/client.js:799-833`）：
  1. 先点亮目标：有适配器且已启用 → 只软开（`:777-786`）；否则 `POST /dsh-market/toggle {enabled:true}`。
  2. 再 `hideOtherThemes(keepName)`：对其它 `visual === true` 的主题，有适配器 → `setSoftState(false)`；**没有适配器 → `POST /dsh-market/toggle {name, enabled:false}`，即整插件停用，需刷新**（`:758-774`）。
  3. 复查，仍有残留则抛 `exclusiveFailed` 并点名 + 「只保留「X」」（`:836-859`，UI 黄条 `:931-946`）。
  → 对本插件：会被**整插件关掉**（不是软关），好处是 `ctx.effect` 自行还原干净；代价是必须刷新，且 picker 不知道我们的「关」长什么样。
- 原生主题区（`pickNative`，`:739-747`）：只 `themeService.setTheme(id)`，**不关任何皮肤插件**。若我们注册了 theme id，picker 会把它当原生主题列一行，label 直接是裸 id（`:896-900`），点它 → 只换底层 token、皮肤照旧，且该 id 不持久化（§2.3）。
- 独占判定的边界：市场只对**注册表分类里的主题**排他，本地目录/私有仓库/名单外皮肤走普通开关、不排他（`TP/README:12`）。
- 卸载：`POST /dsh-market/uninstall`（`:861-874`）。

---

## 5. 结论：本项目推荐架构

### 5.1 推荐：`ctx.theme.register`（颜色/表面 token）+ bodyAttr 作用域 CSS（结构/玻璃/壁纸）

具体：

1. 客户端 `apply` 里反射取 `ctx.get('theme')`（不要 `inject:['theme']`），有则
   `register({ id:'obsidian-prism', colorScheme:'dark', tokens:{ …14 个别名 token 的暗色值… } })`，disposer 存起来由 `ctx.effect` 归还。
2. 同时保留 `body[data-dsh-prism]` 作用域自建 CSS，负责 token 覆盖不到的东西：壁纸层、玻璃 `backdrop-filter`、圆角、光标、琉璃瓶等自定义模块；**不在此表里重声明 `--dsw-*`**。
3. 深浅：注册的 `colorScheme` 决定宿主 `body[data-ds-dark-theme]`，我们的 CSS 用它分支，不自己造布尔。
4. `theme/change` 监听只做「皮肤当前 palette 是否与底层明暗一致」这类同步，不反向 `setTheme`。

理由：

- 纯 bodyAttr（cyrene 路线）能跑通，代价是**每个表面都要自己重画**；漏一个弹层/原生控件就露白，而 token 一处覆盖全局生效。
- token 覆盖无法表达模糊/壁纸/圆角（README:137 不校验完整性，且只有别名颜色层），所以自建 CSS 必须有。
- 两者并用顺序确定（inline 优先，theme-presenter.ts:87-90），不会互相打架，只要自建表不碰 `--dsw-*`。

现状差距：`P/client.js:71-81` 只声明了 `--prism-*` 变量而没有任何规则消费它们，所以 P0 **视觉变化为零**；且用的是 `body[data-dsh-prism="on"]`，与 skin.json 的 `bodyAttr: "data-dsh-prism"`（无值）不一致。

### 5.2 三个常见坑

1. **自建样式表里的 `--dsw-*` 会被 inline 压掉。** 宿主每轮把 token 写到 `body.style`（theme-presenter.ts:87-90）；想抢必须在作者样式里 `!important`，否则白写。正确做法是走 `register/overrideTokens`，自建表只碰自己的 `--prism-*`。
2. **bodyAttr 的「值」不是开关位。** 我们的 CSS 用 `body[data-dsh-prism="on"]`，但 skin.json 声明的是无值属性；外部（市场/picker 适配器/别人写的规则）只看属性存在性，用值做判断会误判。cyrene 的解法是把开关拆到第二个属性 `data-cyrene-skin`（`CT/client.js:29-31`、`:122`）。建议：作用域属性仅存在性，开/关另开 `data-dsh-prism-skin` 之类的属性。
3. **注册的 theme id 不持久化、也不完整。** `setTheme` 只对 `light/dark/system` 写设置（`index.ts:264`），重启回到保存的 preference，皮肤却还在 → 底层突然变亮/变暗；同时注册不校验 token 完整性（README.zh.md:137），少一个 token 就局部露默认色。要么把「皮肤常开 + 底层明暗跟随」当设计，要么在 `theme/change` 里自己纠偏。

附：包名不含 `skin|theme` 且未进市场名单时 picker 不认（§4），如需被 picker 管理，包名/仓库名要带 `theme`。

---

### 参考（源码锚点速查）

- 官方主题服务：`OE/dsh-client-ui-theme/src/client/index.ts:54,62-97,148-168,258-266,330-342,354-370,388-433,493-513,595,604-653`
- 快照落 DOM：`OE/dsh-client-ui-layout/src/client/theme-presenter.ts:69-93,99-109`
- 设置 schema：`OE/dsh-client-ui-theme/src/theme-settings.ts:6,9,12,21,57-61,72-76,84-86`
- 客户端模块机制：`OE/dsh-client-modules/README.zh.md:34,77,80`；`lib/index.js:78-98,466,789-800`
- cyrene：`CT/client.js:19-31,122,187,3720-3756,2410-2487,1266,3832-3850`；`CT/README:19,35-53,219,247,277`
- picker：`TP/client.js:47,205-210,334,539-548,587-599,739-747,758-786,799-859,896-900,931-946,1056-1057`；`TP/README:10-19,62`
