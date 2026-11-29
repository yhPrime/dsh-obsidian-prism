# dsh-obsidian-prism

Obsidian Prism 的 DSH 主题版：四套配色、毛玻璃、弹簧动效、动态壁纸、光标水波、上下文药瓶、像素伙伴。

> 观感参考 obsidian-prism（GPL-3.0-only）。本插件为干净房重写，未复制其源码。

## 依赖插件

主题只做视觉层；数据与能力复用下列插件，缺失时自动降级，不会白屏。

| 插件 | 版本 | 用途 | 未安装时 |
|---|---|---|---|
| dsh-context | ≥0.88.0 | 上下文药瓶、缓存命中率 | 药瓶退化为装饰态，其余不受影响 |
| dsh-cost-meter | ≥1.9.95 | 会话成本、订阅额度、余额 | 成本角标隐藏 |
| dsh-better-sidebar | ≥0.33.0 | 右侧栏「主题」页签 | 退到设置页 |
| dsh-theme-picker | ≥2.3.3 | 单主题独享 | 可共存，但多主题会互相叠加 |

安装依赖：

```sh
dsh plugin --profile desktop add dsh-context dsh-cost-meter dsh-better-sidebar dsh-theme-picker
```

## 安装

```sh
dsh plugin --profile desktop add <本仓库 tgz 或 git 地址>
```

装完硬刷新浏览器（Ctrl+Shift+R）。改了 package.json / cordis.patch.yml 需重启 DSH。

## 状态

开发中，尚未发布。范围与验收见 docs/计划书.md。

## License

MIT（本仓库原创代码）；不包含 obsidian-prism 的源码。
