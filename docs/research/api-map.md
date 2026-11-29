# dsh-obsidian-prism 依赖 API 地图

只读调研，未改任何源文件、未装插件、未提交 git。目标：给开发一份可直接照做的依赖契约，每条结论附 `文件:行号` 与最小片段。

路径缩写：

- `BS/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-better-sidebar/`（v0.33.0）
- `TP/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-theme-picker/`（v2.3.3）
- `CM/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-cost-meter/`（v1.9.95）
- `DM/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dshmarket/`（v1.85.0）
- `DC/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-context/`（v0.88.0）
- `CS/` = `C:/Users/yh/.dsh/profiles/desktop/node_modules/dsh-codex-effort-slider/`（v1.1.9）
- `OE/` = `C:/Users/yh/WorkDeepSeek/插件/_tmp/prism-research/ai/dsh/node_modules/@deepseek-ai/`
- `P/` = `C:/Users/yh/WorkDeepSeek/插件/dsh-obsidian-prism/`

结论图例：**可用**（可直接依赖）/ **需降级**（能做但要有兜底或改条件）/ **不可用**（当前形态不能当契约）。

## 0. 速查

| 能力 | 结论 | 关键依据 |
| --- | --- | --- |
| 右侧栏自定义页签 | 可用 | `BS/src/client/service.ts:786`；React 组件，不是 DOM 注入 |
| 主题选择器自动识别本插件 | 不可用（现状） | `TP/client.js:539-548` 要求市场分类或包名含 theme/skin；`skin.json` 不被读取 |
| 主题切换的软开关（免刷新） | 不可用 | `TP/client.js:334` 仅内置 `dsh-cyrene-theme` 适配器 |
| 被主题选择器整插件开关 | 可用（需刷新） | `TP/client.js:758-796`；无适配器走 `/dsh-market/toggle` |
| 上下文用量/上限 | 可用（优先官方 `contextPressure`） | `OE/dsh-token-meter/src/usage-projection.ts:167-213` |
| `contextTimeline` 明细 | 可用（头部）/ 需降级（逐请求） | `DC/lib/index.d.ts:230-290`；wire 是 head-only |
| 缓存命中率 | 需降级（无现成字段） | 用 `cost` 桶或 `requests[].cacheRead` 自算 |
| 成本/余额/配额 | 可用（host 半） | `CM/lib/index.js:4595`；`ctx.get('costMeter')` |
| 市场三条只读路由 | 可用（同源 HTTP） | `DM/lib/routes.js:4164,4446,5750` |
| 推理滑条换肤 | 可用（自有锚点） | `CS/lib/client.js:1625-1626` 等 |
| cot-translation 换肤 | 外层可用 / 内部需降级 | `OE/dsh-experimental-client-ui-cot-translation/src/client/TranslationBody.tsx:50-51` |

---

## 1. betterSidebar.registerTab

### 1.1 精确签名

```ts
// BS/src/client/service.ts:786
registerTab(descriptor: TabDescriptor): () => void
```

`TabDescriptor`（`BS/src/client/service.ts:185-316`，节选）：

```ts
interface TabDescriptor {
  id: string                         // 唯一；同时也是 tab.type，如 'my-plugin:db'
  title: string | (() => string)
  icon?: ReactNode | ((size: number) => ReactNode)
  order?: number                     // 默认 100
  hidden?: boolean
  bottomOnly?: boolean
  available?: (ctx: Context, scope: SessionScope, state: SidebarState) => boolean
  single?: boolean                   // 同一 id 只允许一个；等价 dedupeKey: () => id
  multiple?: boolean | (() => boolean)
  dedupeKey?: (tab: SidebarTab) => string | undefined
  createTab?: (state: SidebarState) => { tab: SidebarTab; patch?: Partial<SidebarTab> } | null
  urlTarget?: (url: URL) => boolean
  settings?: unknown
  badge?: (ctx, scope, state) => string | number | null | undefined
  rightActions?: (props: { tab: SidebarTab; scope: SessionScope }) => ReactNode
  onOpen?: (tab: SidebarTab, scope: SessionScope) => void
  onActivate?: (tab: SidebarTab, scope: SessionScope) => void
  onClose?: (tab: SidebarTab, scope: SessionScope) => void
  component: (props: TabComponentProps) => ReactNode  // 必填
}
```

组件 props（`BS/src/client/service.ts:166-182`，节选）：

```ts
interface TabComponentProps {
  ctx: Context
  store: SidebarStore
  scope: SessionScope
  tab: SidebarTab
  visible: boolean                   // active 且面板打开
  expanded?: string[]
  revealed?: string[]
  onToggleDir?(path: string): void
  onReferenceFile?(path: string, isDir: boolean): void
  onOpenFile?(path: string): void
  onOpenDiff?(tab: SidebarTab): void
  onSubagentJump?(childSessionId: string): void
}
```

### 1.2 client 半怎么 inject

服务由 sidebar 自己的 client 半在挂载前发布，`ctx.provide` 注册：

```ts
// BS/src/client/index.tsx:176-177
const service = createBetterSidebarService(sidebarStore)
ctx.provide('betterSidebar', service)
```

消费端按 README 写法（`BS/README.md:130-142`）：

```ts
import type {} from 'dsh-better-sidebar'   // 触发 ctx.betterSidebar 类型合并
export const inject = ['betterSidebar']
export function apply(ctx: Context) {
  ctx.effect(() => ctx.betterSidebar.registerTab({
    id: 'obsidian-prism:main',
    title: '黑曜棱镜',
    component: ({ scope }) => <PrismPanel sessionId={scope.sessionId} />,
  }))
}
```

可选依赖（未装 sidebar 时不能拖垮插件）用软取：

```ts
const sb = ctx.get('betterSidebar') as BetterSidebarService | undefined
if (sb === undefined) return
```

theme-picker 就是软取 + `internal/service` 事件重挂的样板：

```js
// TP/client.js:1145-1146
ctx.on("internal/service", (name) => {
  if (name === "betterSidebar") reconcile()
})
```

### 1.3 渲染什么、怎么卸载

- **返回 React 组件，不是 DOM**。`component: (props) => ReactNode`（`BS/src/client/service.ts:316`），由原生右侧栏渲染；不要 `appendChild` 到页面。
- 重复 id 会抛错：
  ```ts
  // BS/src/client/service.ts:1147-1159
  // [dsh-better-sidebar] tab type "${descriptor.id}" already registered
  ```
- 返回 disposer：`tabs.get(id) === descriptor` 时删除并通知；包在 `ctx.effect(() => sb.registerTab(...))` 里，fiber 销毁（含 HMR）自动反注册。
- 注册顺序：client 半先 `ctx.provide`，内置 tab 也走同一个 service；消费端 `inject: ['betterSidebar']` 能拿到。

**结论：可用**。注意组件必须和宿共用同一 React 实例；id 用 `<包名>:<页签>`；卸载交给 `ctx.effect`。

---

## 2. theme-picker 的主题契约

### 2.1 它如何发现已装主题：不扫 profile，不读 skin.json

```js
// TP/client.js:474（classifyThemes）
GET /dsh-market/registry
  -> data.registry.plugins.filter(p => [].concat(p.category).includes('theme'))
  -> names += plugin.name / plugin.npm
  -> repos += repoOf(plugin.url)   // https://github.com/owner/repo
```

再读 `GET /dsh-market/installed`，拿 `installed`（name→spec）、`disabled`、`activation`、`live`（`TP/client.js:528-537`）。判定：

```js
// TP/client.js:539-548
const isTheme = (name, spec) => {
  if (name === 'dsh-theme-picker') return false
  if (classify.names.has(name)) return true
  const repo = repoFromSpec(spec)          // github:owner/repo / github.com/owner/repo
  if (repo !== null && classify.repos.has(repo)) return true
  const lower = String(name).toLowerCase()
  return lower.includes('skin') || lower.includes('theme')
}
```

`repoFromSpec` 只认两种 spec（`TP/client.js:395-401`）：

```js
/github:owner\/repo/
/github\.com[/:]owner\/repo/
```

**本插件现状**：`P/package.json` 的 name 是 `dsh-obsidian-prism`（不含 `theme`/`skin`），安装 spec 是本地 `link:`/目录，`repoFromSpec` 提不出仓库，`/dsh-market/registry` 也没有它 → `isTheme` 返回 `false`，**不会出现在主题列表，也不会被它排他**。

要让它识别，满足任一即可：

| 路径 | 做法 | 代价 |
| --- | --- | --- |
| ① 入市场（推荐） | registry 条目 `category: ["theme"]`，且 `name` 或 `npm` 或 `url` 的 github repo 对得上 | 需发布/收录；install 后即可被列表与排他 |
| ② 安装 spec 带仓库 | `dsh plugin add github:owner/repo`，且该 repo 在 registry 的 theme 列表 | 仍需 repo 已在 registry |
| ③ 改名包含 theme/skin | 如 `dsh-obsidian-theme` | 改包名/安装目录，需同步 `dsh.client`、skin.json、文档 |

**只加 `skin.json` 无效**：theme-picker 完全不读它（`TP/client.js:474-548` 无 `skin.json`）。dshmarket 也只把 `skin.json` 当 monorepo 子路径的消歧兜底：先要求 registry 里有同 repo 的 theme 条目，且 spec 带 `#path:/` 子路径、目录条目不是 root、子路径不在列表时，才用 `hasSkinManifest` 放行（`DM/lib/themes.js:96-147`；`hasSkinManifest` 在 `:31-39`）。单包本地安装走不到这个分支。

### 2.2 切换时做什么

原生主题（另一套，不影响插件）：

```js
// TP/client.js:700,742
const themeService = ctx.get("theme")
themeService.setTheme(id)
ctx.on("theme/change", ...)
```

插件主题（`TP/client.js:799-833`）：

1. 开目标：`lightUpTheme`（`:777`）——有软适配器且已 live → 只 `setSoftState(true)`；否则 `POST /dsh-market/toggle {name, enabled:true}`。
2. 关其它：`hideOtherThemes`（`:758`）——对其余 `visual === true` 的主题，有适配器软关，否则 `POST /dsh-market/toggle {name, enabled:false}`。
3. 复查；仍有残留 → 抛 `exclusiveFailed`，面板黄条 + 「只保留『X』」。
4. `needsReload = loaderChanged || othersChanged`；无适配器时提示刷新。

软适配器只有一条：

```js
// TP/client.js:334
const SOFT_ADAPTERS = {
  "dsh-cyrene-theme": {
    route: "/cyrene/state", field: "theme", attr: "data-cyrene-skin",
  },
}
```

`setSoftState`（`:359`）GET 读 `rev`，POST `{rev, [field]: on}`，成功后 `document.body.setAttribute(attr, on ? "on" : "off")`。

### 2.3 「单主题独享」的准确语义

- 同一时间只允许一个**插件主题**在画面上生效；原生主题只是它脚下的「底层配色」（`TP/README.md:12`）。
- 市场侧 `activateTheme` 也会停其它主题，但它只认 registry 分类出的主题（`DM/lib/themes.js:96-147`、`DM/lib/routes.js:5003`）。本插件不在分类里，市场不会替它排他；theme-picker 自己会补做「收掉其它主题」。
- 有软适配器 → 只关外观、插件保持启用、免刷新；无适配器 → **停用整个插件**，要刷新才彻底生效。
- 本插件没有适配器，所以：**被切换 = 整插件关/开 + 刷新**，不是软关。

**结论**：作为「被管理的主题插件」可用（整插件开关 + 刷新）；**免刷新软开关不可用**；**当前包名被自动识别不可用**（改名或入市场后可用）。`skin.json` 继续保留作元数据/自我声明可以，但不能当识别契约。

---

## 3. contextTimeline（dsh-context）与官方上下文投影

### 3.1 注册与读取

dsh-context 在 apply 里注册 `contextTimeline`（`DC/lib/index.js:89485`）：

```js
// DC/lib/index.js:89485-89491
function ga(e, t, n) {
  let r = Ut(e), i = { ...r, headOnly: true }
  return {
    key: 'contextTimeline',
    stateSchema: ha,
    wire: { viewSchema: ma, view: e => Ui(n, t() ? br(e) : Sr(e, r)), summary: false },
    init: () => xn(),
    apply: (e, t) => Br(e, t, i),
    stateVersion: 47,
  }
}
```

版本不满足时注册零值兜底（`DC/lib/index.js:89549` 附近的 `Cl(a)`）：

```js
// DC/lib/index.js:89565-89568（Cl）
return Sl('contextTimeline', ma, {
  ok: true,
  unsupported: { current: e, minimum: $a },
  current: { system: 0, tools: 0, user: 0, inject: 0, skill: 0, assistant: 0, tool: 0, total: 0 },
  requests: [], events: [], nodes: [], droppedNodes: 0, archive: [],
})
```

宿主读取（同步、返回 wire view）：

```ts
// OE/dsh-session-projection/src/index.ts:514-526
const snapshot = ctx.sessionProjections.snapshot(session, ['contextTimeline'])
const t = snapshot.values.contextTimeline as ContextTimeline | undefined
```

客户端读取（`ObservableSnapshot`）：

```ts
// OE/dsh-cordis-client-runner/src/client/api-catalog.ts:800
interface ProjectionsFace { faceOf(key: string): ObservableSnapshot<unknown> }

const face = ctx.sessions.binding(sessionId)?.session.projections.faceOf('contextTimeline')
const t = face?.getSnapshot() as ContextTimeline | undefined
const off = face?.subscribe(() => rerender())   // 返回取消订阅函数
```

实例可参考 `OE/dsh-client-ui-user-questions/src/client/index.ts:311-319`。注意：`ctx.sessionProjections.snapshot` 返回的也是 **wire view**，不是内部完整 state。

### 3.2 字段（`DC/lib/index.d.ts:230-290`）

```ts
interface Snapshot extends SurfaceNodeWindow {
  ok: boolean
  unsupported?: { current: string; minimum: string }
  model?: string; provider?: string; reasoningEffort?: string
  contextWindow?: number          // 上限
  maxOutputTokens?: number
  current: {
    system: number; tools: number; user: number; inject: number
    skill: number; assistant: number; tool: number
    assistantReasoning?: number; assistantAnswerTokens?: number; assistantCallTokens?: number
    total: number                 // 当前占用
  }
  counts?: TimelineCounts
  last?: TimelineLast
  detailRev?: number
  requests: RequestRecord[]       // head-only wire 里恒为 []
  events: ContextEventRecord[]
  cost?: SessionCostUsage
  costRead?: SessionCostRead
}
```

逐请求记录（`DC/lib/index.d.ts:444-455`）：

```ts
interface RequestRecord extends SlimRequestRecord {
  system: number; tools: number; user: number; inject: number
  assistant: number; tool: number; skill?: number
  cacheRead?: number; output?: number; stepCount?: number; net?: number
}
```

成本桶（`DC/lib/index.d.ts:387-425`）：

```ts
interface CostBucketTotals { uncached: number; cacheRead: number; cacheWrite: number; output: number }
type SessionCostUsage = {
  [provider: string]: { [model: string]: { peak?: CostBucketTotals; off?: CostBucketTotals } }
}
```

### 3.3 缓存命中率：没有现成字段

- 头部 wire 里 `requests` 是空数组：`fr()` 固定 `requests: []`（`DC/lib/index.js` 的 `fr`，约 `:45522`），`br()` 只补 `counts`/`last`/`detailRev`（约 `:48853`）。
- 因此客户端只能：
  - 用 `cost` 桶估算会话级命中率：`sum(cacheRead) / (sum(cacheRead) + sum(uncached))`；
  - 或走 dsh-context 的内部 HTTP `/api/dsh-context/detail` 拉 `parts.requests`，逐条 `cacheRead` 精确算。此路由没有公开类型/版本承诺，**不建议当稳定契约**。
- 结论：**需降级**。显示「缓存命中率」时标注估算口径，或只在 host 侧用内部 state 计算后下发。

### 3.4 缺失/不支持时的行为

- dsh-context 在但版本不兼容：投影仍注册，`ok: true`、`current` 全 0、`unsupported: {current, minimum}`（`DC/lib/index.js:89565` 附近）。读取不抛错。
- dsh-context 未装：`projection key` 不存在；host `snapshot()` 的 `values` 里没有该键；client `faceOf()` 返回 absent face，`getSnapshot()` 为 `undefined`。必须判空。

### 3.5 建议：用量/上限优先官方投影

官方 `@deepseek-ai/dsh-token-meter` 的投影比 dsh-context 更稳定，且总在：

```js
// OE/dsh-token-meter/src/usage-projection.ts:167-213
key: 'contextPressure'
wire.view: ({ contextWindow, pressureTokens, surfaceTokens, sampledSurfaceTokens }) => ({
  ...(contextWindow === undefined ? {} : { contextWindow }),
  ...(pressureTokens === undefined ? {} : { pressureTokens }),
  ...(pressureTokens === undefined || sampledSurfaceTokens === undefined ? {} : {
    projectedTokens: Math.max(0, pressureTokens + surfaceTokens - sampledSurfaceTokens),
  }),
})
```

以及 `contextBreakdown`（`systemTokens` / `toolsTokens` / `messageTokens`，`OE/dsh-token-meter/src/breakdown-projection.ts:144-184`）。两者都 `summary: false`，读取方式同上（host `snapshot(session, ['contextPressure'])`，client `faceOf('contextPressure')`）。

**结论**：`contextTimeline` **可用**（头部摘要 + 容错），但逐请求明细与缓存命中率**需降级**；用量/上限优先用 `contextPressure`，`contextTimeline` 只作明细增强。`/api/dsh-context/*` 内部路由**不可用**作稳定契约。

---

## 4. costMeter

### 4.1 注册位置与 host 半读取

```js
// CM/lib/index.js:4595
ctx.provide('costMeter', createService(ctx, ledger, openRouterPrices, openDesignPrices, codexSubscription, sessionSource))
```

host 插件可直接取：

```js
// CM/docs/host-price-calculators.md:3-11
export function apply(ctx) {
  ctx.inject(['costMeter'], scope => scope.effect(() =>
    scope.get('costMeter').registerPriceCalculator({
      provider: 'my-gateway',
      model: 'my-model',
      calculate({ usage, atMs }) {
        return { currency: 'USD', total, breakdown: { input, output }, context: {} }
      },
    })
  ))
}
```

`registerPriceCalculator` 返回注销函数；只接受同一 Host 进程的回调；返回 `null`/抛错/返回 Promise/校验失败时回退已有价格规则（同文档）。客户端半不能用本地 `costMeter`，要用 `ctx.get('remote.costMeter')`（`CM/lib/client.js` 6 处）。

### 4.2 公开方法（host 服务对象，均为 async）

`CM/lib/index.js:2952-3700` 的 service 对象；TYPERT 清单 `CM/lib/typert.host.js:1128-1290`：

| 方法 | 返回/用途 |
| --- | --- |
| `getState()` | `Promise<CostState>`：今日/本月/累计、预算、余额、配额 |
| `getStateSince(pricesRev)` | 价格版本变化后的增量状态 |
| `updateConfig(patch)` | 更新配置，返回 `CostState` |
| `getSessionCost(sessionId)` | 单会话成本 |
| `getTurnCost(sessionId, startSeq, endSeq, displayCurrency?)` | 单轮成本 |
| `getSessionListCosts({ sessionIds, period })` | 批量会话成本 |
| `getDaySessions(date)` | 某日完整记录（含会话明细） |
| `getTopSessions(limit, sort?, dir?)` | 成本/时间/最近排序 |
| `getBillingStatistics(query)` / `getSessionBilling(query)` / `getBillingExport(query)` | 账单统计/导出 |
| `refreshBalance()` / `refreshGoQuota()` / `refreshGatewayQuota()` / `refreshCustomBalance()` / `refreshCodingPlan(provider)` | 主动刷新余额/配额 |
| `getPiAiCodexQuota()` / `getChatgptSubQuota()` | 套餐配额 |
| `getContextCosts(sessionId)` | 上下文成本 |
| `getPriceCatalog()` | 价格目录 |
| `registerPriceCalculator(spec)` | 仅 host；自定义计价 |

### 4.3 字段样例（按 `CM/lib/typert.host.js:36-46,499-509,699-760` 的 schema）

```jsonc
{
  "today": {
    "date": "2026-11-30",
    "input": 120000, "output": 8000,
    "cacheRead": 90000, "cacheWrite": 0,
    "calls": 42, "cost": 0.12, "apiCost": 0.12
  },
  "month": { "date": "2026-11", "input": 0, "output": 0, "cacheRead": 0, "cacheWrite": 0, "calls": 0, "cost": 0 },
  "total": { "input": 0, "output": 0, "cacheRead": 0, "cacheWrite": 0, "calls": 0, "cost": 0 },
  "history": [],
  "budgetUsed": 0.12,
  "balance": {
    "status": "ok",              // 'off' | 'ok' | 'error'
    "currency": "CNY",
    "totalBalance": 12.34,
    "grantedBalance": 2.0,
    "toppedUpBalance": 10.34,
    "fetchedAt": 1730000000000,
    "message": ""
  }
}
```

其余字段：`goQuota`、`customBalance`/`customBalances`、`gatewayQuotas`、`codingPlans`、`localSavings`、`config`、`pricesRev`。日/会话记录里的 `sessions[]` 含 `id/title?/at?` 与同样的 token/cost 计数（`CM/lib/typert.host.js:36-46`）。

**结论：可用**。host 半 `ctx.get('costMeter')` 完整；客户端必须走 `remote.costMeter`；**缓存命中率没有现成字段**，用 `cacheRead` 与 `input` 自算并注明口径。

---

## 5. `/dsh-market/*` 路由

提供者：profile 插件 `dshmarket` v1.85.0（`DM/package.json` 的 name 是 `dshmarket`）。宿主半在 `apply` 里挂 HTTP 路由（`DM/lib/index.js:442` 注释 `dsh-market: http routes`），定义在 `DM/lib/routes.js`。均为同源 HTTP，web 客户端直接 `fetch`，无需宿主服务。

### 5.1 `GET /dsh-market/registry`

`DM/lib/routes.js:4164`。非 GET → 405 `allow: GET`。

```jsonc
{
  "registry": {
    "plugins": [{
      "name": "milancat-bot",
      "owner": "alexbu512",
      "url": "https://github.com/alexbu512/milancat-bot",
      "page": "https://awesome-dsh-plugin.com/p/alexbu512/milancat-bot/",
      "category": ["agi"],
      "description": { "en": "...", "zh": "..." },
      "npm": null,
      "version": null,
      "install": "dsh plugin --profile web add github:alexbu512/milancat-bot",
      "screenshots": ["https://raw.githubusercontent.com/..."]
    }]
  },
  "hostVersion": "1.x.x",
  "policy": { }                  // 可选
}
```

分页：无 `?page` 且无请求头 `x-dsh-catalog-paging: 1` 时返回全量；分页时额外 `snapshot/page/pages`（`DM/lib/routes.js:4175-4220`）。非法页 400；快照过期 409；registry 读取失败 502 `{error}`。

### 5.2 `GET /dsh-market/installed`

`DM/lib/routes.js:4446`。非 GET → 405。

顶层字段（`DM/lib/routes.js:4549-4595`，实测与代码一致）：

`profile, installed, descriptions, repoIdentities, repoHints, present, activation, diagnostics, live, disabled, groups, groupOrder, notes, installTimes, favorites, blocked, updateExempt, patch, patchDisabled, unbundled, brokenPlugins, patchForced, bundles`，可选 `configNamespaces`。

```jsonc
{
  "profile": "desktop",
  "installed": {
    "dsh-theme-picker": "git+https://github.com/yhPrime/dsh-theme-picker.git",
    "dsh-better-sidebar": "0.33.0"
  },
  "activation": {
    "dsh-better-sidebar": { "state": "live", "reasons": ["已热加载(bundle patch)..."], "bundle": true, "hot": true }
  },
  "live": ["dsh-better-sidebar"],
  "disabled": ["dsh-univer-office"],
  "groups": {}
}
```

`installed` 的值是安装 spec 字符串（版本号 / `git+https://...#sha` / 目录），不是对象；`activation.state` 可取 `live | disabled | restart | failed`（实测）。

### 5.3 `GET /dsh-market/status`

`DM/lib/routes.js:5750`。非 GET → 405。

顶层字段（`DM/lib/routes.js:5760-5795` 实测）：

`active, target, seconds, lastLine, phase, done, total, currentPackage, downloaded, size, ndjson, error, cancelling, busy, runningAgents, agentDrain, drainActive, drainOperations, drainHistory, startupRepair, checkoutRecovery, pnpm, boot, agentGuardAvailable, version, channel, channels, region, regions, anonymousCount, anonymousCountLocked, buildEnv, githubProxy, githubRoutes, githubProxyCustom, githubProxyManaged, githubProxyByPolicy, regionAuto, sidebarEntry, desktopHost, restart, supervisor, debugger, restartReachable, selfUninstallReachable, selfManaged, selfReload, settingsNamespace, installed`。

写路由另有两个（`POST /dsh-market/toggle` `DM/lib/routes.js:5003`、`POST /dsh-market/use-skin` `:4964`），均检查 `sameOrigin`，否 → 403 `{error:'untrusted origin'}`；`toggle` body `{name, enabled:boolean}`，`use-skin` body `{name}`。

**结论：可用**。theme-picker 已证明这条同源 HTTP 消费路径可行；`/dsh-market/toggle` 的 `refresh` 字段可判断是否需要刷新（客户端半变更时为 true）。

---

## 6. dsh-codex-effort-slider 与官方 cot-translation 的 DOM 可覆盖性

### 6.1 dsh-codex-effort-slider：能皮，依赖它自己的锚点

它不改官方包，靠 DOM 找「推理等级」行并追加第二行：

```js
// CS/lib/client.js:1472-1493
const seat = composerOf(...)                      // 祖先带 [data-composer-card]
  ?.querySelector('button[aria-haspopup="menu"][aria-expanded="true"]')
const menu = document.getElementById(seat.getAttribute('aria-controls'))
const row = [...menu.querySelectorAll('button[role="menuitem"]')]
  .find(el => EFFORT_ROW_LABELS.includes(el.querySelector('span')?.textContent?.trim()))
```

`EFFORT_ROW_LABELS`（`CS/lib/client.js:46`）：`推理等级 / Effort / 強度 / 推論の強さ / Esfuerzo / Effort de raisonnement / Aufwand / Усилие / Интенсивность рассуждений / Esforço`。官方行的 class 名是哈希的，**不能依赖**；它自己按文本与 ARIA 找。

挂载出的自有节点（`CS/lib/client.js:1596-1634`）：

```js
row.style.height = 'auto'
row.style.flexWrap = 'wrap'
const host = document.createElement('div')
host.className = 'ces-inline'
host.dataset.cesPart = 'host'
row.appendChild(host)
```

自有样式锚：

- `.ces-inline`（`:1625`）
- `[data-ces-part="host|root|track|fill|tick|star|particle|energy|sweep"]`（`:1626,2614,2647,2657,2724,2736,2755,2762`）
- CSS 变量 `--ces-accent`（`:108`）、`--ces-energy`（`:121`）
- 自建 `<style data-plugin-css="...">`（`:171-175`）
- 暗色：官方 `body[data-ds-dark-theme]`（`:142,158`）

它给 row/host 写内联样式，主题覆盖需要更高优先级或 `!important`：

```css
.ces-inline [data-ces-part="fill"] { background: var(--prism-accent) !important; }
.ces-inline [data-ces-part="track"] { border-radius: 999px !important; }
```

**结论：能皮**。稳定锚是 `.ces-inline` / `[data-ces-part]` / 两个 CSS 变量 / `body[data-ds-dark-theme]`；不要依赖官方菜单行的哈希 class，也不要依赖「按文本找行」这一插件内部逻辑。

### 6.2 官方 cot-translation：外层能皮，内部只能降级

它走 slot，不做 DOM 注入：

```ts
// OE/dsh-experimental-client-ui-cot-translation/src/client/mount.ts:101-104
ctx.slots.inject('conversation.chat.reasoning.body', () =>
  ctx.slots.register({ name: 'conversation.chat.reasoning.body', locale: NS, inject: injected }, TranslationBody))
```

外层有稳定 data 属性：

```tsx
// OE/dsh-experimental-client-ui-cot-translation/src/client/TranslationBody.tsx:50-51
<div
  data-cot-translation="true"
  data-translation-state={failed | 'pending' | 'ready'}
  data-translation-view={original | 'translated'}
>
```

内层原文/译文继续走 `conversation.chat.reasoning.content` slot（同文件 `:59`）。内部 toolbar 用 CSS Modules 哈希类（`Translation.module.css:2-19` 的 `.toolbar/.viewToggle/.failure/.spinner`），没有导出 class 契约。

可做：

```css
[data-cot-translation][data-translation-view="translated"] { /* 外层容器 */ }
[data-cot-translation] [class*="toolbar"] { /* 降级命中，不承诺稳定 */ }
```

**结论**：外层**可用**（`data-cot-translation` / `data-translation-state` / `data-translation-view`）；内部 toolbar 的类名**不可用**作稳定契约，只能 `[class*="..."]` 或 `:has()` 降级，且该包是 `experimental` + `rc` 版本（`0.2.2-rc.5`），升级可能变。

---

## 7. 给开发的落地清单

1. **页签**：`ctx.get('betterSidebar')` 软取；有则 `ctx.effect(() => sb.registerTab({ id: 'obsidian-prism:main', component }))`，组件返回 ReactNode。
2. **主题身份**：当前 `dsh-obsidian-prism` 不会被 theme-picker 识别；二选一：改名为含 `theme`/`skin` 的包名，或进 dsh-market registry 的 `theme` 分类。`skin.json` 保留但不作契约。
3. **主题切换**：接受「整插件停用/启用 + 刷新」；不要承诺免刷新软开关（软适配器只服务 `dsh-cyrene-theme`）。
4. **上下文**：用量/上限用官方 `contextPressure`；需要明细再取 `contextTimeline` 头部；逐请求缓存命中率走降级估算或内部 detail 路由，不作为稳定 API。
5. **成本**：host 半 `ctx.inject(['costMeter'], ...)`；client 半 `ctx.get('remote.costMeter')`；余额/配额字段按 §4.3。
6. **换肤**：第三方 UI 只依赖 `.ces-inline`、`[data-ces-part]`、`[data-cot-translation]` 这类显式锚点；内部哈希类一律写降级选择器。
