# dsh-obsidian-prism

给 DeepSeek Harness 的「黑曜棱镜」主题：四套配色、毛玻璃、环境光壁纸、光标水波、上下文药瓶、像素伙伴，外加推理档位与思维链气泡的两块皮。

> 观感参考 obsidian-prism（GPL-3.0-only）。本插件是干净房重写，未复制其源码。

| 黑曜 | 暖炭 |
|---|---|
| ![](docs/preview/obsidian.webp) | ![](docs/preview/warm.webp) |
| **水晶** | **雪花石** |
| ![](docs/preview/crystal.webp) | ![](docs/preview/alabaster.webp) |

截图取自真机 GUI（Edge + CDP 注入本插件后 1440×900 直出），底部右侧的动漫伙伴与成本浮标来自其它已装插件，不属于本包。

## 装什么

主题只做视觉层，数据与能力复用下列插件；缺失时自动降级，不会白屏。

| 插件 | 版本 | 用途 | 未安装时 |
|---|---|---|---|
| dsh-context | ≥0.88.0 | 上下文药瓶、缓存命中率 | 药瓶退化为装饰态 |
| dsh-cost-meter | ≥1.9.95 | 会话成本、额度 | 成本行显示 `--` |
| dsh-better-sidebar | ≥0.33.0 | 右侧栏「主题」页签 | 只留设置页入口 |
| dsh-theme-picker | ≥2.3.3 | 主题切换器 | 可共存，但别同时开多个主题 |

## 安装

```sh
dsh plugin --profile desktop add <本仓库 tgz 或 git 地址>
```

装完硬刷新浏览器（Ctrl+Shift+R）。改了 `package.json` / `cordis.patch.yml` 需重启 DSH；只改 `client.js` 刷新即可。

## 用法

- 右侧栏「主题」页签，或 设置 → 主题：切换四套配色、跟随系统明暗、逐模块开关。
- 控制台：`window.__dshPrism`（`setPalette` / `setModule` / `getSettings` / `mount` / `unmount`）。
- 卸载即净：关闭后移除 `body[data-dsh-prism]`、单张样式表与全部自绘节点，主题注册一并注销。

模块：`tokens` `glass` `motion` `wallpaper` `cursor` `vial` `companion` `effort` `cot`，默认只开前三个。

## 实现要点

- 配色：每套注册一个 `obsidian-prism:<palette>` ThemeDefinition（`ctx.theme.register`），颜色写 `--dsw-*`；玻璃、圆角、壁纸等自建 CSS 挂在 `body[data-dsh-prism]` 下，不重复声明宿主 token。
- 壁纸：宿主根层自带底色，垫底会被盖住；这里做成 `z-index:2` 的环境光浮层（`pointer-events:none`，暗色 `screen`、浅色 `multiply`，总不透明度 = `wallpaper.opacity × 0.45`），不动宿主底色与布局。
- 数据桥：客户端只读 `sessions` 投影（`contextPressure` / `contextTimeline`）与 `remote.costMeter`，不新增 host 路由；host 半仍是空 `apply`。
- 组件皮只挂 `data-*` 稳定钩子（`[data-message-bubble]`、`[data-composer-card]`、`[data-cot-translation]`、`.ces-inline` 等），命中不了就保持原样。

## 测试

```sh
node test/smoke.mjs     # 无浏览器：loader 契约 / 挂载 / 切色 / 模块 / 卸载
node test/e2e/probe.mjs # 真机：Edge + CDP 注入真实 GUI、四色截图、控制台断言
```

`probe.mjs` 需要本机 `msedge.exe`、可访问的 DSH Web GUI（`DSH_WEB_URL` 覆盖默认 `http://127.0.0.1:58237`），认证 cookie 从 `~/.dsh/.credentials.yaml` 的内存态自签，不落盘。截图输出到 `_tmp/prism-e2e/`。

## 状态与文档

- 计划与验收：`docs/计划书.md`（§9 是实现结果与已知限制）
- 调研取证：`docs/research/`（ui-map / api-map / ref-themes / e2e）

已知限制：theme-picker 不会把本包识别为主题（包名不含 skin/theme）；与其它主题插件的右下角浮标可能叠放，无 DOM 冲突。

## License

MIT（本仓库原创代码）；不包含 obsidian-prism 的源码。
