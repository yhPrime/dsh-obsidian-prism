# dsh-obsidian-prism · 浏览器 E2E 验证

> 状态：**脚本已就绪，真实截图待补**。本机的 DSH `ops_bash` 会话是 Low Integrity，Chromium 在该 token 下无法创建 Mojo 命名管道，起不来（证据见「限制」）。认证与注入路径已在脚本里打通，换到普通用户终端即可出图。

## 1. 结论

- 真实 GUI 可达：自签 v1 cookie 后 `GET http://127.0.0.1:58237/` 返回 `200`、50782 字节、含 `__DSH_BOOT__`，无需重启 DSH。
- 注入路径可行：GUI 启动后 `window.__ModuleLoader__` 处于 live 模式，`load(registration)` 只登记 factory；probe 因此先包一层 `load` 捕获 `dsh-obsidian-prism` 的 registration，再 `registration.factory(require)` 取 `{ apply }`，用最小 ctx 调 `apply(ctx)`。这与真实 loader 的登记路径一致，但不向宿主注册主题服务。
- 本沙箱内 0 张截图：浏览器进程启动约 0.3s 后被 Mojo 拒绝访问打死，`Page.enable` 永不返回。

## 2. 认证（不写凭据）

- 签名密钥：`C:/Users/yh/.dsh/.credentials.yaml` 的 `records."client-connection/browser-session".payload.secret`（32 字节 base64url）。
- cookie：`name = "dsh-auth-" + b64url(sha256(authority))`，`value = "v1." + b64url(JSON{version:1,authority,issuedAt,expiresAt}) + "." + b64url(HMAC-SHA256(secret, body))`；http 下 `authority = URL.host`（`127.0.0.1:58237`）。
- probe 运行时现读、只在内存里用，不打印、不落盘；也可用 `DSH_WEB_COOKIE=name=value` 覆盖。
- 页面 token 走的是每进程内存里的 launch token，磁盘拿不到；持久 cookie 是唯一可复现路线。

## 3. 运行命令

浏览器已由普通终端启动（只监听本机 9222）：

```powershell
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --headless=new --no-first-run `
  --remote-debugging-port=9222 --user-data-dir="$env:TEMP\prism-e2e-profile" about:blank
```

跑 probe：

```bash
DSH_E2E_CDP=http://127.0.0.1:9222 node dsh-obsidian-prism/test/e2e/probe.mjs
```

或让 probe 自己拉浏览器（同样要求普通用户终端，不能在 DSH 沙箱里）：

```bash
DSH_E2E_EDGE="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  node dsh-obsidian-prism/test/e2e/probe.mjs
```

退出码：`0` = 全部断言通过；`1` = 失败，stdout 末行是 JSON 摘要（含失败断言名与最近的 console error）。

## 4. 一次真实运行记录

2026-11-30 01:36 前后，在 DSH `ops_bash` 里按默认模式（probe 自己拉 Edge）实跑：

```json
{
  "ok": false,
  "summary": {
    "page": "http://127.0.0.1:58237",
    "source": "real-gui",
    "browser": "launched pid 9240",
    "screenshots": [],
    "durationMs": 7146,
    "error": "CDP connection closed"
  }
}
```

同一命令的浏览器日志（`_tmp/prism-e2e/edge-*.log`，已删）：

```
FATAL:mojo\public\cpp\platform\platform_channel.cc:187 Check failed: . : 拒绝访问。 (0x5)
```

这是环境限制，不是 probe 的失败路径；换普通终端后重跑即可。

## 5. probe 做了什么

1. 连 9222 / 自拉 Edge，`Target.createTarget` + `attachToTarget{flatten}`，`Emulation.setDeviceMetricsOverride` 固定 1440×900。
2. `Network.setCookie` 后导航到 GUI，等 `__ModuleLoader__`、`__DSH_BOOT__`、composer/sidebar 出现；先记 1.5s 基线 console error。
3. 包 `__ModuleLoader__.load` → 注入 `client.js` 源码 → 取 registration → `factory(require)` → `apply(fakeCtx)`。
4. `fakeCtx` 提供 `effect/get/on`：`theme.register` 收集四套 `obsidian-prism:<palette>`，`theme.setTheme` 把 tokens 写成 body 内联 `--dsw-*`（与宿主 ThemePresenter 的落点一致）；`slots`/`betterSidebar` 返回空注册；会话服务返回空，避免 4s 数据桥轮询覆盖演示数据。
5. `__dshPrismApply` 灌入示例上下文/成本，再把 9 个模块全部打开；断言 wallpaper/cursor/vial/buddy 节点各就位。
6. 依次 `setPalette` 四套，读 `getComputedStyle(body)` 的 `--prism-bg/--prism-surface/--prism-accent`，每套 `Page.captureScreenshot` 存 `_tmp/prism-e2e/<palette>.png`。
7. `__dshPrism.unmount()` 后断言 `body` 无 `data-dsh-prism`、`style[data-dsh-prism-style]` 为 0、`[class^="dsh-prism-"]` 为 0、四个主题 dispose 完、无新增 console error/exception。

注意：client.js 已是 0.2.0（1447 行，9 个模块），`body[data-dsh-prism]` 的值是空串，不是 `"on"`；四套主题 id 是 `obsidian-prism:obsidian|warm|crystal|alabaster`。

## 6. 截图

已产出：`docs/preview/{obsidian,warm,crystal,alabaster}.webp`（真机 1440×900 缩到 1200×750）；原图只在 `_tmp/prism-e2e/*.png`，不进仓。

复跑方式：`node test/e2e/probe.mjs`（需要本机 Edge、可访问的 GUI、认证凭据可读）。

## 7. 已知限制

- 主题注册是 probe 侧捕获：四套 theme id 能验证 `ctx.theme.register` 被调用、tokens 正确，但没有真正注册进宿主 ThemeService；宿主若拒绝重复 id，probe 不会复现该分支。
- probe 的假 theme 只写本插件的 23 个 token，宿主浅色/深色底表仍按宿主当前主题走；截图里个别浮标（cyrene 伙伴、成本气泡）是别的插件的自绘物。
- 截图里的宿主噪音（Logo、插件名单、会话标题）属于用户真实环境，不做打码。
- GUI 是只读打开：不发消息、不改设置、不装插件；用临时浏览器 profile，结束即丢弃，不会污染用户日常浏览器。
- 点击侧栏会话会触发宿主自己的 `Session reference ... is released` 错误；probe 把它单列为 `hostNoise`，不计入本插件的回归断言。
- 2026-11-30 起本机沙箱为 Medium Integrity（用户开全权限），Chromium 可正常起；Low Integrity 下的 Mojo 崩溃不再复现。

## 8. 结果（2026-11-30）

`node test/e2e/probe.mjs` → `ok: true`：

- 注入前无残留；注入后 `data-dsh-prism` 存在、单张样式表、四主题注册、`appliedTheme=obsidian-prism:obsidian`；
- 9 模块全开：wallpaper 1 + 3 blob、cursor canvas、vial、buddy 各 1；
- 四套截图产出；卸载后 body 属性 / 样式表 / 自绘节点 / 主题注册全部归零；
- 本插件 console error 0（宿主噪声另记）。
