/**
 * dsh-obsidian-prism — 客户端半（Client half）。
 *
 * 手写 CJS bundle，按 DSH 客户端 module-loader 约定包装：
 *   window.__ModuleLoader__.load({ id, factory })
 * factory 返回 { inject, apply }。
 *
 * 设计要点（2026-11-30 调研结论，见 docs/research/）：
 * 1. 颜色/表面走 ctx.theme.register(ThemeDefinition)：四套配色 = 四个主题 id，
 *    token 由宿主写成 body 内联变量，优先级最高，不必用 !important 打架。
 * 2. 结构/毛玻璃/壁纸等 token 表达不了的，走 body[data-dsh-prism] 作用域 CSS。
 * 3. 作用域属性只看「存在性」；开/关皮肤 = 加/删属性，卸载即整块失效。
 * 4. 所有自绘节点与 rAF 都登记在 ctx.effect 的清理函数里，关闭后 0 节点。
 */
window.__ModuleLoader__.load({
  id: "dsh-obsidian-prism",
  factory(require) {
    /** 作用域锚点，与 skin.json 的 bodyAttr 一致（只看属性存在性）。 */
    const BODY_ATTR = "data-dsh-prism";
    const CSS_TAG = "dsh-obsidian-prism/prism.css";
    const STORE_KEY = "dsh-obsidian-prism:settings";
    const THEME_PREFIX = "obsidian-prism";

    /**
     * 四套配色。tokens 直接喂给 ctx.theme.register：
     * 亮/暗由 colorScheme 决定，宿主 ThemePresenter 会把它们写成 body 内联变量。
     * 玻璃的半透明来自 alpha，backdrop-filter 由自建 CSS 加。
     */
    const PALETTES = {
      obsidian: {
        id: "obsidian",
        label: "黑曜",
        scheme: "dark",
        swatch: ["#0E0E11", "#16161A", "#8B7CF6"],
        tokens: {
          "--dsw-alias-bg-base": "rgba(14,14,17,0.84)",
          "--dsw-alias-bg-layer-1": "rgba(22,22,26,0.74)",
          "--dsw-alias-bg-layer-2": "rgba(29,29,34,0.8)",
          "--dsw-alias-bg-layer-3": "rgba(38,38,44,0.86)",
          "--dsw-alias-bg-overlay": "rgba(42,42,49,0.94)",
          "--dsw-specific-sidebar-fill": "rgba(16,16,19,0.6)",
          "--dsw-specific-input-major": "rgba(26,26,31,0.8)",
          "--dsw-specific-bubble": "rgba(34,34,42,0.92)",
          "--dsw-specific-bubble-highlight": "rgba(48,48,59,0.96)",
          "--dsw-specific-menu": "rgba(24,24,29,0.74)",
          "--dsw-specific-tip": "rgba(38,38,44,0.96)",
          "--dsw-alias-card-fill": "rgba(26,26,31,0.82)",
          "--dsw-alias-label-primary": "#F2F3F7",
          "--dsw-alias-label-secondary": "#C3C6CF",
          "--dsw-alias-label-tertiary": "#9A9EA9",
          "--dsw-alias-label-caption": "#7E828C",
          "--dsw-alias-brand-primary-new-colorprimary-new-color": "#8B7CF6",
          "--dsw-alias-link": "#A79BFF",
          "--dsw-alias-border-l1": "rgba(255,255,255,0.07)",
          "--dsw-alias-border-l2": "rgba(255,255,255,0.12)",
          "--dsw-alias-border-l3": "rgba(255,255,255,0.18)",
          "--dsw-alias-interactive-bg-hover": "rgba(255,255,255,0.07)",
          "--dsw-alias-interactive-bg-active": "rgba(255,255,255,0.12)",
          "--dsw-alias-scrollbar-bg-l2": "rgba(255,255,255,0.16)",
          "--dsw-alias-scrollbar-hover-l2": "rgba(255,255,255,0.3)",
        },
        vars: { bg: "#0E0E11", surface: "#16161A", text: "#F2F3F7", accent: "#8B7CF6", border: "rgba(255,255,255,0.12)", glass: "14px", radius: "12px" },
      },
      warm: {
        id: "warm",
        label: "暖炭",
        scheme: "dark",
        swatch: ["#141413", "#1B1A18", "#C9A227"],
        tokens: {
          "--dsw-alias-bg-base": "rgba(20,20,19,0.84)",
          "--dsw-alias-bg-layer-1": "rgba(27,26,24,0.74)",
          "--dsw-alias-bg-layer-2": "rgba(35,34,32,0.8)",
          "--dsw-alias-bg-layer-3": "rgba(44,42,39,0.86)",
          "--dsw-alias-bg-overlay": "rgba(48,46,42,0.94)",
          "--dsw-specific-sidebar-fill": "rgba(23,22,20,0.6)",
          "--dsw-specific-input-major": "rgba(32,31,28,0.8)",
          "--dsw-specific-bubble": "rgba(41,39,35,0.92)",
          "--dsw-specific-bubble-highlight": "rgba(55,52,46,0.96)",
          "--dsw-specific-menu": "rgba(30,29,26,0.74)",
          "--dsw-specific-tip": "rgba(44,42,39,0.96)",
          "--dsw-alias-card-fill": "rgba(32,31,28,0.82)",
          "--dsw-alias-label-primary": "#F3EFE7",
          "--dsw-alias-label-secondary": "#C9C2B4",
          "--dsw-alias-label-tertiary": "#A39B8B",
          "--dsw-alias-label-caption": "#857D6E",
          "--dsw-alias-brand-primary-new-colorprimary-new-color": "#C9A227",
          "--dsw-alias-link": "#E0B84A",
          "--dsw-alias-border-l1": "rgba(255,250,240,0.07)",
          "--dsw-alias-border-l2": "rgba(255,250,240,0.12)",
          "--dsw-alias-border-l3": "rgba(255,250,240,0.18)",
          "--dsw-alias-interactive-bg-hover": "rgba(255,250,240,0.07)",
          "--dsw-alias-interactive-bg-active": "rgba(255,250,240,0.12)",
          "--dsw-alias-scrollbar-bg-l2": "rgba(255,250,240,0.16)",
          "--dsw-alias-scrollbar-hover-l2": "rgba(255,250,240,0.3)",
        },
        vars: { bg: "#141413", surface: "#1B1A18", text: "#F3EFE7", accent: "#C9A227", border: "rgba(255,250,240,0.12)", glass: "14px", radius: "12px" },
      },
      crystal: {
        id: "crystal",
        label: "水晶",
        scheme: "light",
        swatch: ["#F4F7FB", "#FFFFFF", "#3D7BD9"],
        tokens: {
          "--dsw-alias-bg-base": "rgba(244,247,251,0.86)",
          "--dsw-alias-bg-layer-1": "rgba(255,255,255,0.78)",
          "--dsw-alias-bg-layer-2": "rgba(237,242,248,0.84)",
          "--dsw-alias-bg-layer-3": "rgba(227,234,243,0.9)",
          "--dsw-alias-bg-overlay": "rgba(233,238,246,0.96)",
          "--dsw-specific-sidebar-fill": "rgba(237,242,248,0.66)",
          "--dsw-specific-input-major": "rgba(255,255,255,0.86)",
          "--dsw-specific-bubble": "rgba(231,239,250,0.94)",
          "--dsw-specific-bubble-highlight": "rgba(214,228,248,0.98)",
          "--dsw-specific-menu": "rgba(250,252,255,0.78)",
          "--dsw-specific-tip": "rgba(237,242,248,0.97)",
          "--dsw-alias-card-fill": "rgba(255,255,255,0.84)",
          "--dsw-alias-label-primary": "#101820",
          "--dsw-alias-label-secondary": "#4C5A6B",
          "--dsw-alias-label-tertiary": "#7A8899",
          "--dsw-alias-label-caption": "#93A0AE",
          "--dsw-alias-brand-primary-new-colorprimary-new-color": "#3D7BD9",
          "--dsw-alias-link": "#2F6FD0",
          "--dsw-alias-border-l1": "rgba(16,24,32,0.08)",
          "--dsw-alias-border-l2": "rgba(16,24,32,0.14)",
          "--dsw-alias-border-l3": "rgba(16,24,32,0.2)",
          "--dsw-alias-interactive-bg-hover": "rgba(16,24,32,0.05)",
          "--dsw-alias-interactive-bg-active": "rgba(16,24,32,0.09)",
          "--dsw-alias-scrollbar-bg-l2": "rgba(16,24,32,0.16)",
          "--dsw-alias-scrollbar-hover-l2": "rgba(16,24,32,0.28)",
        },
        vars: { bg: "#F4F7FB", surface: "#FFFFFF", text: "#101820", accent: "#3D7BD9", border: "rgba(16,24,32,0.14)", glass: "12px", radius: "12px" },
      },
      alabaster: {
        id: "alabaster",
        label: "雪花石",
        scheme: "light",
        swatch: ["#F6F4EE", "#FFFDF8", "#A8763E"],
        tokens: {
          "--dsw-alias-bg-base": "rgba(246,244,238,0.88)",
          "--dsw-alias-bg-layer-1": "rgba(255,253,248,0.8)",
          "--dsw-alias-bg-layer-2": "rgba(239,235,225,0.86)",
          "--dsw-alias-bg-layer-3": "rgba(229,223,210,0.92)",
          "--dsw-alias-bg-overlay": "rgba(240,236,226,0.96)",
          "--dsw-specific-sidebar-fill": "rgba(240,236,226,0.68)",
          "--dsw-specific-input-major": "rgba(255,253,248,0.88)",
          "--dsw-specific-bubble": "rgba(239,232,218,0.94)",
          "--dsw-specific-bubble-highlight": "rgba(226,217,198,0.98)",
          "--dsw-specific-menu": "rgba(253,251,246,0.8)",
          "--dsw-specific-tip": "rgba(239,235,225,0.97)",
          "--dsw-alias-card-fill": "rgba(255,253,248,0.86)",
          "--dsw-alias-label-primary": "#1D1A14",
          "--dsw-alias-label-secondary": "#5A5346",
          "--dsw-alias-label-tertiary": "#867D6C",
          "--dsw-alias-label-caption": "#9C9381",
          "--dsw-alias-brand-primary-new-colorprimary-new-color": "#A8763E",
          "--dsw-alias-link": "#96683A",
          "--dsw-alias-border-l1": "rgba(29,26,20,0.08)",
          "--dsw-alias-border-l2": "rgba(29,26,20,0.14)",
          "--dsw-alias-border-l3": "rgba(29,26,20,0.2)",
          "--dsw-alias-interactive-bg-hover": "rgba(29,26,20,0.05)",
          "--dsw-alias-interactive-bg-active": "rgba(29,26,20,0.09)",
          "--dsw-alias-scrollbar-bg-l2": "rgba(29,26,20,0.16)",
          "--dsw-alias-scrollbar-hover-l2": "rgba(29,26,20,0.28)",
        },
        vars: { bg: "#F6F4EE", surface: "#FFFDF8", text: "#1D1A14", accent: "#A8763E", border: "rgba(29,26,20,0.14)", glass: "12px", radius: "12px" },
      },
    };
    const PALETTE_ORDER = ["obsidian", "warm", "crystal", "alabaster"];

    /** 模块清单：tokens/glass/motion 默认开，其余按计划默认关。 */
    const MODULES = [
      { id: "tokens", label: "配色", hint: "四套色板与宿主 token", defaultOn: true },
      { id: "glass", label: "毛玻璃", hint: "侧栏/输入卡/弹层的背景模糊", defaultOn: true },
      { id: "motion", label: "弹簧动效", hint: "悬停与入场弹簧过渡", defaultOn: true },
      { id: "wallpaper", label: "动态壁纸", hint: "极光或自定义图片背景", defaultOn: false },
      { id: "cursor", label: "光标水波", hint: "点击扩散与拖尾", defaultOn: false },
      { id: "vial", label: "上下文药瓶", hint: "上下文/缓存/成本读数", defaultOn: false },
      { id: "companion", label: "像素伙伴", hint: "右下角的小棱镜", defaultOn: false },
      { id: "effort", label: "档位滑条皮", hint: "重绘推理强度滑条", defaultOn: false },
      { id: "cot", label: "思维链气泡皮", hint: "翻译气泡的字色与间距", defaultOn: false },
    ];

    const DEFAULTS = {
      palette: "obsidian",
      followScheme: true,
      modules: Object.fromEntries(MODULES.map((m) => [m.id, m.defaultOn])),
      glass: { blur: 14, tint: 0.5 },
      wallpaper: { mode: "aurora", url: "", opacity: 0.55, blur: 0, speed: 1 },
      cursor: { ripple: true, trail: true },
      vial: { open: false },
      companion: { quips: true },
    };

    const state = {
      mounted: false,
      settings: null,
      styleEl: null,
      cssText: "",
      themeService: null,
      themeDisposers: [],
      appliedThemeId: null,
      moduleRuntimes: {},
      subscribers: new Set(),
      lastScheme: null,
      applyingPalette: false,
    };

    /* ------------------------------------------------------------------ */
    /* 设置读写                                                            */
    /* ------------------------------------------------------------------ */

    function clone(value) {
      return JSON.parse(JSON.stringify(value));
    }

    function mergeSettings(stored) {
      const out = clone(DEFAULTS);
      if (!stored || typeof stored !== "object") return out;
      if (PALETTES[stored.palette]) out.palette = stored.palette;
      if (typeof stored.followScheme === "boolean") out.followScheme = stored.followScheme;
      if (stored.modules && typeof stored.modules === "object") {
        for (const mod of MODULES) {
          if (mod.id in stored.modules) out.modules[mod.id] = !!stored.modules[mod.id];
        }
      }
      for (const key of ["glass", "wallpaper", "cursor", "vial", "companion"]) {
        if (stored[key] && typeof stored[key] === "object") {
          out[key] = Object.assign(out[key], stored[key]);
        }
      }
      return out;
    }

    function readSettings() {
      let stored = null;
      try {
        stored = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
      } catch (error) {
        stored = null;
      }
      return mergeSettings(stored);
    }

    function writeSettings() {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(state.settings));
      } catch (error) {
        /* 隐私模式等写不进去，不影响外观 */
      }
      for (const fn of [...state.subscribers]) {
        try {
          fn(state.settings);
        } catch (error) {
          /* 订阅方自己的问题不拖垮皮肤 */
        }
      }
    }

    function subscribe(fn) {
      state.subscribers.add(fn);
      return () => state.subscribers.delete(fn);
    }

    /* ------------------------------------------------------------------ */
    /* CSS：基础皮 + 组件皮 + 模块                                    */
    /* ------------------------------------------------------------------ */

    const BASE_CSS = `
body[data-dsh-prism] {
  --prism-glass-blur: 14px;
  --prism-radius: 12px;
  --prism-tint: 0.5;
  --prism-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
}
body[data-dsh-prism], body[data-dsh-prism] * { scrollbar-color: var(--prism-border) transparent; }
body[data-dsh-prism] {
  background: var(--prism-bg) !important;
}
body[data-dsh-prism] ::selection { background: color-mix(in srgb, var(--prism-accent) 34%, transparent); }

/* 壁纸层挂在 body 下、z-index 负层；宿主表面 token 带 alpha，透出壁纸。 */
body[data-dsh-prism] { position: relative; }
html:has(body[data-dsh-prism][data-prism-wallpaper]) { background: transparent !important; }
/* 说明：宿主自己的根层不透明，纯垫底会被整块盖住；这里做成“环境光”浮层（混合模式 + 低不透明度），
   既保留动态壁纸的观感，又不动宿主底色与布局。 */
body[data-ds-dark-theme] > .dsh-prism-wallpaper { mix-blend-mode: screen; }
body:not([data-ds-dark-theme]) > .dsh-prism-wallpaper { mix-blend-mode: multiply; }
body[data-dsh-prism] > .dsh-prism-wallpaper {
  position: fixed; inset: 0; z-index: 2; pointer-events: none; overflow: hidden;
  opacity: calc(var(--prism-wallpaper-opacity, 0.55) * 0.45);
}

/* 侧栏：背景 token 已半透明，这里只补模糊与高光。 */
body[data-dsh-prism] [class*="_sidebarCol"] {
  backdrop-filter: blur(var(--prism-glass-blur)) saturate(140%);
  -webkit-backdrop-filter: blur(var(--prism-glass-blur)) saturate(140%);
  box-shadow: inset -1px 0 0 var(--prism-border);
}
body[data-dsh-prism] [data-sidebar-scrollport] { background: transparent; }

/* 标题组：只改字色/字距，不动布局。 */
body[data-dsh-prism] [class*="_headline"] {
  color: var(--prism-text);
  letter-spacing: 0.01em;
}

/* 用户气泡：data-* 是稳定钩子；primitives 的哈希类名变了也不影响命中。 */
body[data-dsh-prism] [data-message-bubble] {
  background: var(--prism-bubble) !important;
  border: 1px solid var(--prism-border);
  border-radius: calc(var(--prism-radius) + 4px) calc(var(--prism-radius) + 4px) 6px calc(var(--prism-radius) + 4px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12);
}

/* 助手没有气泡容器（调研结论），给响应分组一层很淡的底，不改变列宽。 */
body[data-dsh-prism] [data-chat-group-part="response"] {
  border-radius: var(--prism-radius);
  background: linear-gradient(180deg, color-mix(in srgb, var(--prism-surface) 34%, transparent), transparent 72%);
}

/* 输入卡：模糊 + 描边 + 聚焦环。 */
body[data-dsh-prism] [data-composer-card] {
  backdrop-filter: blur(var(--prism-glass-blur)) saturate(150%);
  -webkit-backdrop-filter: blur(var(--prism-glass-blur)) saturate(150%);
  border: 1px solid var(--prism-border) !important;
  border-radius: var(--prism-radius) !important;
  box-shadow: var(--prism-shadow), 0 0 0 1px color-mix(in srgb, var(--prism-accent) 10%, transparent);
}
body[data-dsh-prism] [data-composer-card]:focus-within {
  border-color: color-mix(in srgb, var(--prism-accent) 52%, transparent) !important;
  box-shadow: var(--prism-shadow), 0 0 0 3px color-mix(in srgb, var(--prism-accent) 18%, transparent);
}

/* 会话顶栏与右栏：只改分隔线与底色。 */
body[data-dsh-prism] header:has([data-conversation-header-leading]) {
  border-bottom-color: var(--prism-border);
  backdrop-filter: blur(calc(var(--prism-glass-blur) * 0.7));
}
body[data-dsh-prism] [data-rightbar-col] { background: var(--prism-surface); }

/* 设置面板与菜单：毛玻璃浮层。 */
body[data-dsh-prism] [data-shortcut-modal="settings"] > * {
  backdrop-filter: blur(calc(var(--prism-glass-blur) * 1.4)) saturate(150%);
}
body[data-dsh-prism] [data-menu-material],
body[data-dsh-prism] [class*="_menuSurface"] {
  backdrop-filter: blur(calc(var(--prism-glass-blur) * 1.4)) saturate(160%);
}

/* 滚动条：细、随配色。 */
body[data-dsh-prism] ::-webkit-scrollbar { width: 8px; height: 8px; }
body[data-dsh-prism] ::-webkit-scrollbar-thumb {
  background: var(--prism-border);
  border-radius: 999px;
}
body[data-dsh-prism] ::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--prism-accent) 55%, var(--prism-border)); }
body[data-dsh-prism] ::-webkit-scrollbar-track { background: transparent; }
`;

    const MOTION_CSS = `
body[data-dsh-prism][data-prism-motion] [data-chat-flow] > * {
  animation: prism-rise 360ms cubic-bezier(0.16, 1, 0.3, 1) both;
}
body[data-dsh-prism][data-prism-motion] [data-chat-flow] > *:nth-child(2) { animation-delay: 20ms; }
body[data-dsh-prism][data-prism-motion] [data-chat-flow] > *:nth-child(3) { animation-delay: 40ms; }
@keyframes prism-rise {
  from { opacity: 0; transform: translateY(10px) scale(0.995); }
  to { opacity: 1; transform: none; }
}
body[data-dsh-prism][data-prism-motion] button,
body[data-dsh-prism][data-prism-motion] [role="button"],
body[data-dsh-prism][data-prism-motion] [class*="_panelRow"] {
  transition: background-color 160ms cubic-bezier(0.34, 1.56, 0.64, 1), color 160ms ease, border-color 160ms ease, transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
body[data-dsh-prism][data-prism-motion] button:active,
body[data-dsh-prism][data-prism-motion] [role="button"]:active {
  transform: scale(0.97);
}
@media (prefers-reduced-motion: reduce) {
  body[data-dsh-prism][data-prism-motion] [data-chat-flow] > * { animation: none; }
  body[data-dsh-prism][data-prism-motion] button,
  body[data-dsh-prism][data-prism-motion] [role="button"] { transition: none; }
}
`;

    const WALLPAPER_CSS = `
/* 壁纸层在 body 负层；开壁纸时把 body 与 .frame 的底色让开，否则两层 alpha 叠成实色。 */
body[data-dsh-prism][data-prism-wallpaper] { background-color: transparent !important; }
body[data-dsh-prism][data-prism-wallpaper] .frame { background-color: transparent !important; }

body[data-dsh-prism] .dsh-prism-wallpaper { opacity: 1; }
body[data-dsh-prism] .dsh-prism-wallpaper__aurora { position: absolute; inset: -18%; filter: blur(96px) saturate(125%); opacity: var(--prism-wallpaper-opacity, 0.55); }
body[data-dsh-prism] .dsh-prism-wallpaper__blob { position: absolute; border-radius: 50%; mix-blend-mode: screen; animation: prism-drift var(--prism-wallpaper-speed, 26s) ease-in-out infinite alternate; }
body[data-dsh-prism] .dsh-prism-wallpaper__blob:nth-child(1) { width: 46vmax; height: 46vmax; left: -8%; top: -12%; background: radial-gradient(circle at 30% 30%, color-mix(in srgb, var(--prism-accent) 55%, transparent), transparent 70%); }
body[data-dsh-prism] .dsh-prism-wallpaper__blob:nth-child(2) { width: 38vmax; height: 38vmax; right: -6%; top: 18%; background: radial-gradient(circle at 60% 40%, color-mix(in srgb, var(--prism-accent) 32%, #5AC8FA 68%), transparent 68%); animation-duration: calc(var(--prism-wallpaper-speed, 26s) * 1.35); }
body[data-dsh-prism] .dsh-prism-wallpaper__blob:nth-child(3) { width: 42vmax; height: 42vmax; left: 18%; bottom: -18%; background: radial-gradient(circle at 50% 50%, color-mix(in srgb, var(--prism-accent) 22%, #FF7AB6 78%), transparent 72%); animation-duration: calc(var(--prism-wallpaper-speed, 26s) * 0.8); }
@keyframes prism-drift {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(4vw, -3vh, 0) scale(1.12); }
  100% { transform: translate3d(-3vw, 4vh, 0) scale(0.96); }
}
body[data-dsh-prism] .dsh-prism-wallpaper__image {
  position: absolute; inset: -4%;
  background-image: var(--prism-wallpaper-image);
  background-size: cover;
  background-position: center;
  opacity: var(--prism-wallpaper-opacity, 0.55);
  filter: blur(var(--prism-wallpaper-blur, 0px));
  transform: scale(1.04);
}
body[data-dsh-prism] .dsh-prism-wallpaper__grain {
  position: absolute; inset: 0; opacity: 0.05; mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
}
@media (prefers-reduced-motion: reduce) {
  body[data-dsh-prism] .dsh-prism-wallpaper__blob { animation: none; }
}
`;

    const CURSOR_CSS = `
body[data-dsh-prism] .dsh-prism-cursor {
  position: fixed; inset: 0; z-index: 2147483000;
  pointer-events: none; mix-blend-mode: screen;
}
`;

    const VIAL_CSS = `
body[data-dsh-prism] .dsh-prism-vial {
  position: fixed; right: 18px; bottom: 200px; z-index: 60;
  width: 52px; height: 132px; pointer-events: auto;
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  filter: drop-shadow(0 10px 22px rgba(0,0,0,0.35));
  font: 500 10px/1.2 var(--prism-font, inherit);
  color: var(--prism-text);
  transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
body[data-dsh-prism] .dsh-prism-vial:hover { transform: translateY(-3px); }
body[data-dsh-prism] .dsh-prism-vial__glass {
  position: relative; width: 34px; height: 96px;
  border-radius: 10px 10px 14px 14px;
  border: 1px solid var(--prism-border);
  background: color-mix(in srgb, var(--prism-surface) 55%, transparent);
  overflow: hidden;
  backdrop-filter: blur(6px);
}
body[data-dsh-prism] .dsh-prism-vial__cap {
  width: 18px; height: 8px; border-radius: 4px 4px 2px 2px;
  background: linear-gradient(180deg, var(--prism-accent), color-mix(in srgb, var(--prism-accent) 50%, transparent));
  opacity: 0.9;
}
body[data-dsh-prism] .dsh-prism-vial__liquid {
  position: absolute; left: 0; right: 0; bottom: 0;
  height: 42%;
  background: linear-gradient(180deg, color-mix(in srgb, var(--prism-accent) 82%, transparent), color-mix(in srgb, var(--prism-accent) 38%, transparent));
  transition: height 600ms cubic-bezier(0.16, 1, 0.3, 1);
}
body[data-dsh-prism] .dsh-prism-vial__liquid::after {
  content: ""; position: absolute; left: -20%; right: -20%; top: -5px; height: 10px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--prism-accent) 60%, white 8%);
  animation: prism-slosh 2.6s ease-in-out infinite alternate;
}
@keyframes prism-slosh { from { transform: translateX(-6%) rotate(-1.2deg); } to { transform: translateX(6%) rotate(1.2deg); } }
body[data-dsh-prism] .dsh-prism-vial__ticks { position: absolute; inset: 0; }
body[data-dsh-prism] .dsh-prism-vial__ticks i { position: absolute; right: 3px; width: 6px; height: 1px; background: var(--prism-border); }
body[data-dsh-prism] .dsh-prism-vial__label { letter-spacing: 0.04em; opacity: 0.8; white-space: nowrap; }
body[data-dsh-prism] .dsh-prism-vial__panel {
  position: absolute; left: 60px; bottom: 0; width: 216px;
  padding: 12px 14px; border-radius: 14px;
  background: color-mix(in srgb, var(--prism-surface) 78%, transparent);
  border: 1px solid var(--prism-border);
  backdrop-filter: blur(18px) saturate(150%);
  box-shadow: 0 18px 44px rgba(0,0,0,0.3);
  opacity: 0; transform: translateX(-6px) scale(0.98); transform-origin: left bottom;
  pointer-events: none;
  transition: opacity 180ms ease, transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
body[data-dsh-prism] .dsh-prism-vial[data-open="true"] .dsh-prism-vial__panel { opacity: 1; transform: none; pointer-events: auto; }
body[data-dsh-prism] .dsh-prism-vial__panel h4 { margin: 0 0 8px; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; opacity: 0.9; }
body[data-dsh-prism] .dsh-prism-vial__row { display: flex; justify-content: space-between; gap: 10px; padding: 3px 0; font-size: 11px; opacity: 0.92; }
body[data-dsh-prism] .dsh-prism-vial__row b { font-weight: 600; color: var(--prism-text); font-variant-numeric: tabular-nums; }
body[data-dsh-prism] .dsh-prism-vial__row span { color: color-mix(in srgb, var(--prism-text) 62%, transparent); }
body[data-dsh-prism] .dsh-prism-vial__meter { height: 4px; border-radius: 999px; background: color-mix(in srgb, var(--prism-text) 12%, transparent); overflow: hidden; margin: 6px 0 8px; }
body[data-dsh-prism] .dsh-prism-vial__meter i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, var(--prism-accent), color-mix(in srgb, var(--prism-accent) 40%, white)); transition: width 500ms ease; }
@media (prefers-reduced-motion: reduce) {
  body[data-dsh-prism] .dsh-prism-vial__liquid::after { animation: none; }
}
`;

    const COMPANION_CSS = `
body[data-dsh-prism] .dsh-prism-buddy {
  position: fixed; right: 18px; bottom: 118px; z-index: 45;
  width: 64px; height: 64px; pointer-events: auto; cursor: pointer;
  filter: drop-shadow(0 8px 18px rgba(0,0,0,0.35));
  animation: prism-bob 3.2s ease-in-out infinite;
  user-select: none;
}
body[data-dsh-prism] .dsh-prism-buddy canvas { width: 64px; height: 64px; image-rendering: pixelated; }
body[data-dsh-prism] .dsh-prism-buddy__bubble {
  position: absolute; right: 70%; bottom: 74%; min-width: 74px; max-width: 190px;
  padding: 7px 10px; border-radius: 12px 12px 4px 12px;
  background: color-mix(in srgb, var(--prism-surface) 86%, transparent);
  border: 1px solid var(--prism-border);
  backdrop-filter: blur(12px);
  font-size: 11px; line-height: 1.35; color: var(--prism-text);
  opacity: 0; transform: translateY(4px); transition: opacity 160ms ease, transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1);
  pointer-events: none;
}
body[data-dsh-prism] .dsh-prism-buddy[data-talk="true"] .dsh-prism-buddy__bubble { opacity: 1; transform: none; }
@keyframes prism-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@media (prefers-reduced-motion: reduce) { body[data-dsh-prism] .dsh-prism-buddy { animation: none; } }
`;

    const EFFORT_CSS = `
/* dsh-codex-effort-slider：稳定锚是 .ces-inline / [data-ces-part]，不要依赖官方菜单哈希类。 */
body[data-dsh-prism][data-prism-effort] .ces-inline [data-ces-part="track"] {
  border-radius: 999px !important;
  background: color-mix(in srgb, var(--prism-accent) 16%, transparent) !important;
}
body[data-dsh-prism][data-prism-effort] .ces-inline [data-ces-part="fill"] {
  background: linear-gradient(90deg, color-mix(in srgb, var(--prism-accent) 80%, transparent), var(--prism-accent)) !important;
  box-shadow: 0 0 12px color-mix(in srgb, var(--prism-accent) 50%, transparent);
}
body[data-dsh-prism][data-prism-effort] .ces-inline [data-ces-part="tick"],
body[data-dsh-prism][data-prism-effort] .ces-inline [data-ces-part="star"] {
  color: color-mix(in srgb, var(--prism-accent) 80%, white) !important;
}
body[data-dsh-prism][data-prism-effort] .ces-inline { --ces-accent: var(--prism-accent); }
`;

    const COT_CSS = `
/* 官方 cot-translation：外层 data-* 是稳定契约，内部 toolbar 只写降级选择器。 */
body[data-dsh-prism][data-prism-cot] [data-cot-translation] {
  border-left: 2px solid color-mix(in srgb, var(--prism-accent) 55%, transparent);
  border-radius: 0 calc(var(--prism-radius) - 2px) calc(var(--prism-radius) - 2px) 0;
  padding-left: 10px;
  margin-left: 2px;
}
body[data-dsh-prism][data-prism-cot] [data-cot-translation][data-translation-view="translated"] {
  color: color-mix(in srgb, var(--prism-text) 86%, transparent);
  line-height: 1.78;
  letter-spacing: 0.01em;
}
body[data-dsh-prism][data-prism-cot] [data-cot-translation] [class*="toolbar"] {
  opacity: 0.72;
  transition: opacity 160ms ease;
}
body[data-dsh-prism][data-prism-cot] [data-cot-translation]:hover [class*="toolbar"] { opacity: 1; }
`;

    const MODULE_CSS = {
      motion: MOTION_CSS,
      wallpaper: WALLPAPER_CSS,
      cursor: CURSOR_CSS,
      vial: VIAL_CSS,
      companion: COMPANION_CSS,
      effort: EFFORT_CSS,
      cot: COT_CSS,
    };

    function paletteVars(palette) {
      const p = PALETTES[palette] || PALETTES.obsidian;
      const v = p.vars;
      const lines = [
        `--prism-bg: ${v.bg};`,
        `--prism-surface: ${v.surface};`,
        `--prism-text: ${v.text};`,
        `--prism-accent: ${v.accent};`,
        `--prism-border: ${v.border};`,
        `--prism-radius: ${v.radius};`,
        `--prism-glass-blur: ${state.settings && state.settings.glass ? state.settings.glass.blur + "px" : v.glass};`,
        `--prism-bubble: ${p.tokens["--dsw-specific-bubble"]};`,
        `--prism-font: var(--dsw-font-family);`,
        `--prism-wallpaper-opacity: ${state.settings ? state.settings.wallpaper.opacity : 0.55};`,
        `--prism-wallpaper-blur: ${state.settings ? state.settings.wallpaper.blur + "px" : "0px"};`,
        `--prism-wallpaper-speed: ${26 / Math.max(0.2, state.settings ? state.settings.wallpaper.speed : 1)}s;`,
      ];
      return lines.join("\n");
    }

    function buildCss() {
      const palette = state.settings.palette;
      const parts = [
        "/* dsh-obsidian-prism — generated, do not edit */",
        `body[${BODY_ATTR}] {`,
        paletteVars(palette)
          .split("\n")
          .map((line) => "  " + line)
          .join("\n"),
        "}",
        BASE_CSS,
      ];
      for (const mod of MODULES) {
        if (!state.settings.modules[mod.id]) continue;
        if (MODULE_CSS[mod.id]) parts.push(MODULE_CSS[mod.id]);
      }
      return parts.join("\n");
    }

    function applyCss() {
      const css = buildCss();
      if (css === state.cssText && state.styleEl) return;
      state.cssText = css;
      if (!state.styleEl) {
        state.styleEl = window.document.createElement("style");
        state.styleEl.setAttribute("data-dsh-prism-style", CSS_TAG);
      }
      if (state.styleEl.textContent !== css) state.styleEl.textContent = css;
      if (!state.styleEl.parentNode) window.document.head.appendChild(state.styleEl);
    }

    function removeStyleSheet() {
      state.cssText = "";
      if (state.styleEl && state.styleEl.parentNode) state.styleEl.parentNode.removeChild(state.styleEl);
      state.styleEl = null;
    }

    /* ------------------------------------------------------------------ */
    /* 主题注册：四套配色 = 四个 ThemeDefinition                            */
    /* ------------------------------------------------------------------ */

    function themeId(palette) {
      return `${THEME_PREFIX}:${palette}`;
    }

    function getThemeService(ctx) {
      try {
        return typeof ctx.get === "function" ? ctx.get("theme") : null;
      } catch (error) {
        return null;
      }
    }

    function registerThemes(ctx) {
      const svc = getThemeService(ctx);
      state.themeService = svc;
      if (!svc || typeof svc.register !== "function") return;
      for (const key of PALETTE_ORDER) {
        const p = PALETTES[key];
        try {
          const dispose = svc.register({
            id: themeId(key),
            colorScheme: p.scheme,
            tokens: Object.assign({}, p.tokens),
          });
          if (typeof dispose === "function") state.themeDisposers.push(dispose);
        } catch (error) {
          /* 重复注册/宿主拒绝：保留 bodyAttr 路线，颜色退化为宿主默认 */
        }
      }
    }

    function disposeThemes() {
      for (const dispose of state.themeDisposers) {
        try {
          dispose();
        } catch (error) {
          /* 宿主已清理时忽略 */
        }
      }
      state.themeDisposers = [];
    }

    function applyThemePreference() {
      const svc = state.themeService;
      if (!svc || typeof svc.setTheme !== "function") return;
      const target = themeId(state.settings.palette);
      if (state.appliedThemeId === target) return;
      try {
        svc.setTheme(target);
        state.appliedThemeId = target;
      } catch (error) {
        /* 主题服务还没就绪：下一次 theme/change 再试 */
      }
    }

    /* ------------------------------------------------------------------ */
    /* 模块运行时                                                          */
    /* ------------------------------------------------------------------ */

    function node(tag, className, attrs) {
      const el = window.document.createElement(tag);
      if (className) el.className = className;
      if (attrs) {
        for (const [key, value] of Object.entries(attrs)) {
          if (value == null) continue;
          if (key === "textContent") { el.textContent = String(value); continue; }
          el.setAttribute(key, value);
        }
      }
      return el;
    }

    const runtimeFactories = {
      wallpaper() {
        const host = node("div", "dsh-prism-wallpaper", { "aria-hidden": "true" });
        const aurora = node("div", "dsh-prism-wallpaper__aurora");
        for (let i = 0; i < 3; i += 1) aurora.appendChild(node("div", "dsh-prism-wallpaper__blob"));
        const image = node("div", "dsh-prism-wallpaper__image");
        const grain = node("div", "dsh-prism-wallpaper__grain");
        host.appendChild(aurora);
        host.appendChild(image);
        host.appendChild(grain);
        window.document.body.appendChild(host);
        const BASE_TOKEN = "--dsw-alias-bg-base";
        let savedBase = null;
        function setBackdrop(settings) {
          const on = !!settings.modules.wallpaper;
          if (on) {
            if (savedBase === null) savedBase = window.document.body.style.getPropertyValue(BASE_TOKEN);
          }
          if (on) {
            window.document.body.style.setProperty(BASE_TOKEN, "color-mix(in srgb, var(--prism-bg) 58%, transparent)");
          } else if (savedBase !== null) {
            if (savedBase) window.document.body.style.setProperty(BASE_TOKEN, savedBase);
            else window.document.body.style.removeProperty(BASE_TOKEN);
            savedBase = null;
          }
        }
        return {
          update(settings) {
            const wp = settings.wallpaper;
            host.style.setProperty("--prism-wallpaper-opacity", String(wp.opacity));
            host.style.setProperty("--prism-wallpaper-blur", `${wp.blur}px`);
            host.style.setProperty("--prism-wallpaper-speed", `${26 / Math.max(0.2, wp.speed)}s`);
            const useImage = wp.mode === "image" && wp.url;
            aurora.style.display = useImage ? "none" : "";
            image.style.display = useImage ? "" : "none";
            if (useImage) image.style.setProperty("--prism-wallpaper-image", `url("${String(wp.url).replace(/"/g, "%22")}")`);
            setBackdrop(settings);
          },
          destroy() {
            if (host.parentNode) host.parentNode.removeChild(host);
          },
        };
      },

      cursor() {
        const canvas = node("canvas", "dsh-prism-cursor", { "aria-hidden": "true" });
        window.document.body.appendChild(canvas);
        const ctx2d = canvas.getContext("2d");
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const ripples = [];
        const trail = [];
        let raf = 0;
        let last = 0;

        function resize() {
          canvas.width = Math.floor(window.innerWidth * dpr);
          canvas.height = Math.floor(window.innerHeight * dpr);
          canvas.style.width = `${window.innerWidth}px`;
          canvas.style.height = `${window.innerHeight}px`;
        }
        resize();

        function accent() {
          const styles = window.getComputedStyle && window.getComputedStyle(window.document.body);
          return (styles && styles.getPropertyValue("--prism-accent")) || "#8B7CF6";
        }

        function draw(ts) {
          raf = 0;
          const dt = Math.min(48, ts - last || 16);
          last = ts;
          ctx2d.clearRect(0, 0, canvas.width, canvas.height);
          const color = accent();
          for (let i = ripples.length - 1; i >= 0; i -= 1) {
            const r = ripples[i];
            r.age += dt;
            const t = r.age / 620;
            if (t >= 1) { ripples.splice(i, 1); continue; }
            const radius = (10 + t * 64) * dpr;
            ctx2d.globalAlpha = (1 - t) * 0.55;
            ctx2d.strokeStyle = color;
            ctx2d.lineWidth = (2.4 - t * 1.8) * dpr;
            ctx2d.beginPath();
            ctx2d.arc(r.x * dpr, r.y * dpr, radius, 0, Math.PI * 2);
            ctx2d.stroke();
          }
          for (let i = trail.length - 1; i >= 0; i -= 1) {
            const p = trail[i];
            p.age += dt;
            const t = p.age / 420;
            if (t >= 1) { trail.splice(i, 1); continue; }
            ctx2d.globalAlpha = (1 - t) * 0.3;
            ctx2d.fillStyle = color;
            ctx2d.beginPath();
            ctx2d.arc(p.x * dpr, p.y * dpr, (1 + (1 - t) * 2) * dpr, 0, Math.PI * 2);
            ctx2d.fill();
          }
          ctx2d.globalAlpha = 1;
          if (ripples.length || trail.length) raf = window.requestAnimationFrame(draw);
        }

        function kick() {
          if (!raf) raf = window.requestAnimationFrame(draw);
        }

        function onDown(ev) {
          if (!state.settings.cursor.ripple) return;
          ripples.push({ x: ev.clientX, y: ev.clientY, age: 0 });
          kick();
        }
        function onMove(ev) {
          if (!state.settings.cursor.trail) return;
          trail.push({ x: ev.clientX, y: ev.clientY, age: 0 });
          if (trail.length > 24) trail.shift();
          kick();
        }
        function onResize() { resize(); }

        window.addEventListener("pointerdown", onDown, { passive: true });
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("resize", onResize);
        return {
          update() {},
          destroy() {
            if (raf) window.cancelAnimationFrame(raf);
            window.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("resize", onResize);
            if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
          },
        };
      },

      vial() {
        const host = node("div", "dsh-prism-vial", { role: "button", tabindex: "0", "aria-label": "上下文药瓶", "data-open": "false" });
        const cap = node("div", "dsh-prism-vial__cap");
        const glass = node("div", "dsh-prism-vial__glass");
        const liquid = node("div", "dsh-prism-vial__liquid");
        const ticks = node("div", "dsh-prism-vial__ticks");
        for (let i = 1; i < 5; i += 1) ticks.appendChild(node("i", null, { style: `bottom: ${i * 20}%` }));
        const panel = node("div", "dsh-prism-vial__panel");
        const label = node("div", "dsh-prism-vial__label", { textContent: "CTX" });
        glass.appendChild(liquid);
        glass.appendChild(ticks);
        host.appendChild(cap);
        host.appendChild(glass);
        host.appendChild(label);
        host.appendChild(panel);
        window.document.body.appendChild(host);

        let open = !!state.settings.vial.open;
        let frame = {};

        function fmtPct(value) {
          if (!Number.isFinite(value)) return "--";
          return `${Math.round(value * 100)}%`;
        }
        function fmtNum(value) {
          if (!Number.isFinite(value)) return "--";
          if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
          if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
          return String(Math.round(value));
        }
        function fmtMoney(value) {
          if (!Number.isFinite(value)) return "--";
          if (value < 0.01) return `$${value.toFixed(4)}`;
          return `$${value.toFixed(2)}`;
        }

        function paint(data) {
          frame = data || {};
          const ctxData = frame.context || {};
          const used = Number(ctxData.used);
          const max = Number(ctxData.max);
          const ratio = Number.isFinite(used) && Number.isFinite(max) && max > 0 ? Math.min(1, used / max) : null;
          liquid.style.height = `${ratio == null ? 42 : Math.max(4, Math.round(ratio * 100))}%`;
          label.textContent = ratio == null ? "CTX" : fmtPct(ratio);
          const rows = [];
          if (ratio != null) {
            rows.push(["上下文", `${fmtNum(used)} / ${fmtNum(max)}`]);
            const meter = node("div", "dsh-prism-vial__meter");
            const bar = node("i");
            bar.style.width = `${Math.round(ratio * 100)}%`;
            meter.appendChild(bar);
            rows.push([meter, ""]);
          }
          if (Number.isFinite(Number(ctxData.cacheRate))) {
            rows.push(["缓存命中", fmtPct(Number(ctxData.cacheRate))]);
          }
          const cost = frame.cost || {};
          if (Number.isFinite(Number(cost.cost))) rows.push(["本次成本", fmtMoney(Number(cost.cost))]);
          if (Number.isFinite(Number(cost.quota)) && Number(cost.quota) > 0) rows.push(["配额", fmtMoney(Number(cost.quota))]);
          if (!rows.length) rows.push(["状态", "等待 dsh-context"]);
          panel.textContent = "";
          panel.appendChild(node("h4", null, { textContent: "棱镜读数" }));
          for (const [left, right] of rows) {
            if (typeof left === "object") { panel.appendChild(left); continue; }
            const row = node("div", "dsh-prism-vial__row");
            row.appendChild(node("span", null, { textContent: left }));
            row.appendChild(node("b", null, { textContent: right }));
            panel.appendChild(row);
          }
        }
        paint(window.__dshPrismData);

        function toggle() {
          open = !open;
          host.setAttribute("data-open", open ? "true" : "false");
          if (open && !state.settings.vial.open) {
            state.settings.vial.open = true;
            writeSettings();
          }
        }
        function onClick() { toggle(); }
        function onKey(ev) {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); }
        }
        host.addEventListener("click", onClick);
        host.addEventListener("keydown", onKey);
        return {
          update(settings) {
            open = !!settings.vial.open;
            host.setAttribute("data-open", open ? "true" : "false");
            paint(window.__dshPrismData);
          },
          setData(data) { paint(data); },
          destroy() {
            host.removeEventListener("click", onClick);
            host.removeEventListener("keydown", onKey);
            if (host.parentNode) host.parentNode.removeChild(host);
          },
        };
      },

      companion() {
        const host = node("div", "dsh-prism-buddy", { role: "button", tabindex: "0", "aria-label": "像素伙伴", "data-talk": "false" });
        const canvas = node("canvas", null, { width: "16", height: "16" });
        const bubble = node("div", "dsh-prism-buddy__bubble");
        host.appendChild(canvas);
        host.appendChild(bubble);
        window.document.body.appendChild(host);
        const BASE_TOKEN = "--dsw-alias-bg-base";
        let savedBase = null;
        function setBackdrop(settings) {
          const on = !!settings.modules.wallpaper;
          if (on) {
            if (savedBase === null) savedBase = window.document.body.style.getPropertyValue(BASE_TOKEN);
          }
          if (on) {
            window.document.body.style.setProperty(BASE_TOKEN, "color-mix(in srgb, var(--prism-bg) 58%, transparent)");
          } else if (savedBase !== null) {
            if (savedBase) window.document.body.style.setProperty(BASE_TOKEN, savedBase);
            else window.document.body.style.removeProperty(BASE_TOKEN);
            savedBase = null;
          }
        }

        const SPRITE = [
          "......1111......",
          "....11222211....",
          "...1222222221...",
          "..122332233221..",
          ".12233223322321.",
          ".12222222222221.",
          ".12244444442221.",
          ".12244444442221.",
          ".12222222222221.",
          "..122222222221..",
          "...1222222221...",
          "....11222211....",
          ".....111111.....",
          "....1.1..1.1....",
          "...11.1..1.11...",
          "......1..1......",
        ];
        const COLORS = { 1: "#0B0B0E", 2: "#3D7BD9", 3: "#E8F0FF", 4: "#4FD1C5" };

        function draw() {
          const c2d = canvas.getContext("2d");
          c2d.clearRect(0, 0, 16, 16);
          for (let y = 0; y < 16; y += 1) {
            const row = SPRITE[y];
            for (let x = 0; x < 16; x += 1) {
              const ch = row[x];
              if (ch === ".") continue;
              c2d.fillStyle = COLORS[ch] || "#fff";
              c2d.fillRect(x, y, 1, 1);
            }
          }
        }
        draw();

        const QUIPS = ["棱镜在线", "玻璃擦亮了", "点击有波纹", "壁纸在呼吸", "今天的配色不错", "上下文还够用"];
        let timer = 0;
        function say(text) {
          bubble.textContent = text;
          host.setAttribute("data-talk", "true");
          if (timer) window.clearTimeout(timer);
          timer = window.setTimeout(() => host.setAttribute("data-talk", "false"), 2600);
        }
        function onClick(ev) {
          ev.stopPropagation();
          if (!state.settings.companion.quips) return;
          say(QUIPS[Math.floor(Math.random() * QUIPS.length)]);
        }
        host.addEventListener("click", onClick);
        return {
          update() { draw(); },
          destroy() {
            if (timer) window.clearTimeout(timer);
            host.removeEventListener("click", onClick);
            if (host.parentNode) host.parentNode.removeChild(host);
          },
        };
      },
    };

    function syncModules() {
      for (const mod of MODULES) {
        const want = !!state.settings.modules[mod.id];
        const has = !!state.moduleRuntimes[mod.id];
        const factory = runtimeFactories[mod.id];
        if (want && !has && factory) {
          try {
            state.moduleRuntimes[mod.id] = factory();
            if (state.moduleRuntimes[mod.id].update) state.moduleRuntimes[mod.id].update(state.settings);
          } catch (error) {
            delete state.moduleRuntimes[mod.id];
            console.warn(`[dsh-obsidian-prism] 模块 ${mod.id} 启动失败`, error);
          }
        } else if (!want && has) {
          try { state.moduleRuntimes[mod.id].destroy(); } catch (error) { /* 已经没了 */ }
          delete state.moduleRuntimes[mod.id];
        } else if (want && has && state.moduleRuntimes[mod.id].update) {
          state.moduleRuntimes[mod.id].update(state.settings);
        }
      }
      for (const mod of MODULES) {
        const attr = `data-prism-${mod.id}`;
        if (state.settings.modules[mod.id]) window.document.body.setAttribute(attr, "");
        else window.document.body.removeAttribute(attr);
      }
    }

    function destroyModules() {
      for (const id of Object.keys(state.moduleRuntimes)) {
        try { state.moduleRuntimes[id].destroy(); } catch (error) { /* 忽略 */ }
      }
      state.moduleRuntimes = {};
      for (const mod of MODULES) window.document.body.removeAttribute(`data-prism-${mod.id}`);
    }

    /* ------------------------------------------------------------------ */
    /* 挂载/卸载与对外 API                                                 */
    /* ------------------------------------------------------------------ */

    function applySettings(next, { persist = true } = {}) {
      state.settings = mergeSettings(next);
      if (persist) writeSettings();
      if (!state.mounted) return;
      applyCss();
      applyThemePreference();
      syncModules();
      for (const id of Object.keys(state.moduleRuntimes)) {
        const rt = state.moduleRuntimes[id];
        if (rt.update) rt.update(state.settings);
      }
    }

    function setPalette(palette) {
      if (!PALETTES[palette]) throw new Error("unknown prism palette: " + palette);
      const next = clone(state.settings);
      next.palette = palette;
      applySettings(next);
    }

    function setFollowScheme(on) {
      const next = clone(state.settings);
      next.followScheme = !!on;
      applySettings(next);
    }

    function setModule(id, on) {
      if (!MODULES.some((m) => m.id === id)) throw new Error("unknown prism module: " + id);
      const next = clone(state.settings);
      next.modules[id] = !!on;
      applySettings(next);
    }

    function patch(group, patchValue) {
      const next = clone(state.settings);
      next[group] = Object.assign({}, next[group], patchValue);
      applySettings(next);
    }

    function mount() {
      if (state.mounted) return;
      state.settings = state.settings || readSettings();
      state.mounted = true;
      window.document.body.setAttribute(BODY_ATTR, "");
      applyCss();
      syncModules();
      applyThemePreference();
      if (window.__dshPrismData) {
        for (const id of Object.keys(state.moduleRuntimes)) {
          if (state.moduleRuntimes[id].setData) state.moduleRuntimes[id].setData(window.__dshPrismData);
        }
      }
    }

    function unmount() {
      if (!state.mounted) return;
      state.mounted = false;
      destroyModules();
      removeStyleSheet();
      window.document.body.removeAttribute(BODY_ATTR);
      disposeThemes();
      state.appliedThemeId = null;
    }

    /* ------------------------------------------------------------------ */
    /* 数据桥：客户端只读公开面（sessions 投影 / remote.costMeter）         */
    /* ------------------------------------------------------------------ */

    function safeGet(ctx, key) {
      try {
        return typeof ctx.get === "function" ? ctx.get(key) : undefined;
      } catch (error) {
        return undefined;
      }
    }

    function pickNumber(...values) {
      for (const value of values) {
        const n = Number(value);
        if (Number.isFinite(n)) return n;
      }
      return NaN;
    }

    function cacheRateOf(timeline) {
      let hit = 0;
      let miss = 0;
      const cost = timeline && timeline.cost;
      if (!cost || typeof cost !== "object") return NaN;
      for (const models of Object.values(cost)) {
        if (!models || typeof models !== "object") continue;
        for (const buckets of Object.values(models)) {
          if (!buckets || typeof buckets !== "object") continue;
          const bucket = buckets.peak || buckets.off || buckets;
          hit += pickNumber(bucket.cacheRead, 0);
          miss += pickNumber(bucket.uncached, 0);
        }
      }
      return hit + miss > 0 ? hit / (hit + miss) : NaN;
    }

    function readProjection(sessions, sessionId, key) {
      try {
        const binding = sessions.binding(sessionId);
        const face = binding && binding.session && binding.session.projections.faceOf(key);
        return face ? face.getSnapshot() : undefined;
      } catch (error) {
        return undefined;
      }
    }

    function publishPrismData(data) {
      window.__dshPrismData = data;
      for (const id of Object.keys(state.moduleRuntimes)) {
        const rt = state.moduleRuntimes[id];
        if (rt && rt.setData) {
          try { rt.setData(data); } catch (error) { /* 单个模块失败不影响数据桥 */ }
        }
      }
    }

    function installDataBridge(ctx) {
      ctx.effect(() => {
        const sessions = safeGet(ctx, "sessions");
        const uiSession = safeGet(ctx, "uiSession");
        const remote = safeGet(ctx, "remote");
        if (!sessions || !uiSession || !uiSession.adapter || !uiSession.adapter.current) {
          return () => {};
        }

        let disposed = false;
        let timer = 0;
        const stops = [];
        let sessionId = null;
        let costInFlight = false;

        function currentKey() {
          try {
            const snap = uiSession.adapter.current.getSnapshot();
            return snap && typeof snap.key === "string" ? snap.key : null;
          } catch (error) {
            return null;
          }
        }

        async function pullCost(id) {
          const costMeter = remote && remote.costMeter;
          if (!costMeter || typeof costMeter.getSessionCost !== "function") return null;
          if (costInFlight) return null;
          costInFlight = true;
          try {
            const reply = await costMeter.getSessionCost(id);
            if (reply && reply.ok === false) return null;
            const value = reply && reply.ok === true ? reply.value : reply;
            if (!value || typeof value !== "object") return null;
            return {
              cost: pickNumber(value.cost, value.apiCost, value.totalCost, value.total && value.total.cost),
              quota: pickNumber(value.budgetUsed, value.budget && value.budget.amount),
            };
          } catch (error) {
            return null;
          } finally {
            costInFlight = false;
          }
        }

        async function refresh() {
          if (disposed) return;
          const id = currentKey();
          sessionId = id;
          if (!id) {
            publishPrismData({ context: {}, cost: {} });
            return;
          }
          const pressure = readProjection(sessions, id, "contextPressure");
          const timeline = readProjection(sessions, id, "contextTimeline");
          const used = pickNumber(
            pressure && pressure.projectedTokens,
            pressure && pressure.pressureTokens,
            timeline && timeline.current && timeline.current.total,
          );
          const max = pickNumber(
            pressure && pressure.contextWindow,
            timeline && timeline.contextWindow,
          );
          let cost = null;
          if (timeline && timeline.costRead && Number.isFinite(Number(timeline.costRead.cost))) {
            cost = { cost: Number(timeline.costRead.cost) };
          }
          if (!cost) cost = await pullCost(id);
          if (disposed || sessionId !== id) return;
          publishPrismData({
            sessionId: id,
            context: {
              used: Number.isFinite(used) ? used : undefined,
              max: Number.isFinite(max) ? max : undefined,
              cacheRate: cacheRateOf(timeline),
              model: (timeline && timeline.model) || (pressure && pressure.model),
            },
            cost: cost || {},
          });
        }

        function bindCurrent() {
          for (const stop of stops.splice(0)) {
            try { stop(); } catch (error) { /* 已失效 */ }
          }
          if (typeof uiSession.adapter.current.subscribe === "function") {
            stops.push(uiSession.adapter.current.subscribe(refresh));
          }
          if (sessions.list && typeof sessions.list.subscribe === "function") {
            stops.push(sessions.list.subscribe(refresh));
          }
          refresh();
        }

        bindCurrent();
        timer = window.setInterval(refresh, 4000);
        // 会话投影会随轮次变化，但客户端不一定给 face 事件；4s 轮询足够便宜（只读快照）。
        return () => {
          disposed = true;
          if (timer) window.clearInterval(timer);
          for (const stop of stops.splice(0)) {
            try { stop(); } catch (error) { /* 已失效 */ }
          }
          window.__dshPrismData = undefined;
        };
      });
    }

    /* ------------------------------------------------------------------ */
    /* 设置页：右侧栏页签（betterSidebar）+ 设置分区（slots）              */
    /* ------------------------------------------------------------------ */

    function getReact() {
      try {
        return require("react");
      } catch (error) {
        return null;
      }
    }

    function SettingsPanel() {
      const React = getReact();
      if (!React) return null;
      const h = React.createElement;
      const [, bump] = React.useState(0);
      React.useEffect(() => {
        const off = subscribe(() => bump((n) => n + 1));
        return off;
      }, []);
      const s = state.settings || readSettings();
      const mod = (id) => !!s.modules[id];

      const swatches = PALETTE_ORDER.map((key) =>
        h(
          "button",
          {
            key,
            type: "button",
            onClick: () => setPalette(key),
            title: PALETTES[key].label,
            style: {
              display: "flex", alignItems: "center", gap: 8, padding: "8px 10px",
              borderRadius: 12, cursor: "pointer",
              border: `1px solid ${s.palette === key ? "var(--prism-accent)" : "var(--prism-border)"}`,
              background: s.palette === key ? "color-mix(in srgb, var(--prism-accent) 14%, transparent)" : "transparent",
              color: "inherit", width: "100%", textAlign: "left",
            },
          },
          h("span", { style: { display: "inline-flex", gap: 3 } },
            PALETTES[key].swatch.map((c, i) => h("i", { key: i, style: { width: 12, height: 12, borderRadius: 4, background: c, display: "block", border: "1px solid rgba(127,127,127,.35)" } }))),
          h("span", { style: { fontSize: 12 } }, `${PALETTES[key].label} · ${PALETTES[key].scheme === "dark" ? "深" : "浅"}`),
        ),
      );

      const toggles = MODULES.map((m) =>
        h("label", {
          key: m.id,
          style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "7px 0", cursor: "pointer" },
        },
          h("span", { style: { display: "flex", flexDirection: "column", gap: 2 } },
            h("span", { style: { fontSize: 12.5 } }, m.label),
            h("span", { style: { fontSize: 10.5, opacity: 0.6 } }, m.hint)),
          h("input", { type: "checkbox", checked: mod(m.id), onChange: (e) => setModule(m.id, e.target.checked) }),
        ),
      );

      return h("div", { style: { padding: "14px 16px 24px", display: "flex", flexDirection: "column", gap: 14, color: "var(--prism-text)", font: "12px/1.5 var(--dsh-font-family, system-ui)" } },
        h("div", { style: { display: "flex", alignItems: "baseline", justifyContent: "space-between" } },
          h("strong", { style: { fontSize: 13, letterSpacing: ".04em" } }, "黑曜棱镜"),
          h("span", { style: { fontSize: 10.5, opacity: 0.55 } }, "dsh-obsidian-prism")),
        h("section", { style: { display: "flex", flexDirection: "column", gap: 6 } },
          h("div", { style: { fontSize: 10.5, letterSpacing: ".12em", opacity: 0.55 } }, "配色"),
          ...swatches,
          h("label", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 4 } },
            h("span", { style: { fontSize: 11.5 } }, "跟随系统明暗"),
            h("input", { type: "checkbox", checked: !!s.followScheme, onChange: (e) => setFollowScheme(e.target.checked) }))),
        h("section", { style: { display: "flex", flexDirection: "column", gap: 2 } },
          h("div", { style: { fontSize: 10.5, letterSpacing: ".12em", opacity: 0.55 } }, "模块"),
          ...toggles),
        h("section", { style: { display: "flex", flexDirection: "column", gap: 8 } },
          h("div", { style: { fontSize: 10.5, letterSpacing: ".12em", opacity: 0.55 } }, "毛玻璃"),
          h("label", { style: { display: "flex", alignItems: "center", gap: 8 } },
            h("span", { style: { width: 34 } }, "模糊"),
            h("input", { type: "range", min: 0, max: 30, step: 1, value: s.glass.blur, onChange: (e) => patch("glass", { blur: Number(e.target.value) }) })),
          h("div", { style: { fontSize: 10.5, opacity: 0.55 } }, "壁纸"),
          h("input", {
            type: "text", placeholder: "图片 URL（留空用极光）", defaultValue: s.wallpaper.url,
            onBlur: (e) => patch("wallpaper", { url: e.target.value, mode: e.target.value ? "image" : "aurora" }),
            style: { padding: "6px 8px", borderRadius: 8, border: "1px solid var(--prism-border)", background: "color-mix(in srgb, var(--prism-surface) 60%, transparent)", color: "inherit" },
          }),
          h("label", { style: { display: "flex", alignItems: "center", gap: 8 } },
            h("span", { style: { width: 34 } }, "不透明"),
            h("input", { type: "range", min: 0, max: 1, step: 0.05, value: s.wallpaper.opacity, onChange: (e) => patch("wallpaper", { opacity: Number(e.target.value) }) })),
          h("label", { style: { display: "flex", alignItems: "center", gap: 8 } },
            h("span", { style: { width: 34 } }, "模糊"),
            h("input", { type: "range", min: 0, max: 20, step: 1, value: s.wallpaper.blur, onChange: (e) => patch("wallpaper", { blur: Number(e.target.value) }) }))),
        h("div", { style: { fontSize: 10, opacity: 0.45 } }, "关闭皮肤即移除全部节点与样式表。"),
      );
    }

    function registerSurfaces(ctx) {
      const disposers = [];
      ctx.effect(() => {
        try {
          const slots = typeof ctx.get === "function" ? ctx.get("slots") : null;
          if (slots && typeof slots.register === "function") {
            disposers.push(slots.register({
              name: "settings.section",
              id: "obsidian-prism:settings",
              order: 60,
              title: "黑曜棱镜",
              component: SettingsPanel,
            }));
          }
        } catch (error) {
          /* 没有槽位就只留右侧栏/调试句柄 */
        }
        return () => {
          for (const dispose of disposers) {
            try { dispose(); } catch (error) { /* 忽略 */ }
          }
          disposers.length = 0;
        };
      });

      ctx.effect(() => {
        let off = null;
        try {
          const sidebar = typeof ctx.get === "function" ? ctx.get("betterSidebar") : null;
          if (sidebar && typeof sidebar.registerTab === "function") {
            off = sidebar.registerTab({
              id: "obsidian-prism:theme",
              title: "主题",
              description: "黑曜棱镜：配色、模块与壁纸",
              order: 70,
              component: SettingsPanel,
            });
          }
        } catch (error) {
          /* betterSidebar 未装：退到设置页 */
        }
        return () => {
          if (typeof off === "function") off();
        };
      });
    }

    /* ------------------------------------------------------------------ */
    /* 宿主主题变化：跟随明暗                                              */
    /* ------------------------------------------------------------------ */

    function installThemeListener(ctx) {
      ctx.effect(() => {
        const svc = state.themeService;
        if (!svc || typeof ctx.on !== "function") return () => {};
        const off = ctx.on("theme/change", (snapshot) => {
          const scheme = snapshot && snapshot.active && snapshot.active.colorScheme;
          const activeId = snapshot && snapshot.active && snapshot.active.id;
          if (state.applyingPalette) return;
          // 原生主题被切走：如果用户要求跟随，就把皮肤切到同明暗的默认色板。
          if (activeId && activeId.startsWith(THEME_PREFIX + ":")) {
            state.lastScheme = scheme;
            return;
          }
          state.lastScheme = scheme;
          if (!state.settings.followScheme || !scheme) return;
          const current = PALETTES[state.settings.palette];
          if (current && current.scheme === scheme) return;
          const target = scheme === "dark" ? "obsidian" : "crystal";
          state.applyingPalette = true;
          try {
            setPalette(target);
          } finally {
            state.applyingPalette = false;
          }
        });
        return () => { if (typeof off === "function") off(); };
      });
    }

    /* ------------------------------------------------------------------ */
    /* 入口                                                                */
    /* ------------------------------------------------------------------ */

    return {
      inject: [],
      apply(ctx) {
        state.settings = readSettings();

        ctx.effect(() => {
          registerThemes(ctx);
          mount();
          installThemeListener(ctx);
          registerSurfaces(ctx);
          installDataBridge(ctx);
          return () => unmount();
        });

        /* 调试/验收/设置页共用句柄；只读外观状态，不接管宿主状态机。 */
        window.__dshPrism = {
          version: "0.2.0",
          attrs: { body: BODY_ATTR },
          palettes: PALETTE_ORDER.map((key) => ({ id: key, label: PALETTES[key].label, scheme: PALETTES[key].scheme, swatch: PALETTES[key].swatch })),
          modules: MODULES.map((m) => ({ ...m })),
          state,
          mount,
          unmount,
          setPalette,
          setModule,
          setFollowScheme,
          patch,
          subscribe,
          getSettings: () => clone(state.settings),
          refresh: () => applySettings(state.settings),
        };
        window.__dshPrismApply = (data) => publishPrismData(data);
      },
    };
  },
});
