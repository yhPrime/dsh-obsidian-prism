/**
 * dsh-obsidian-prism — 客户端半（Client half）。
 *
 * 手写 CJS bundle，按 DSH 客户端 module-loader 约定包装：
 *   window.__ModuleLoader__.load({ id, factory })
 * factory 返回 { inject, apply }。
 *
 * P0 范围：把 body 属性与 token 样式表挂上/撤下，别的都不做。
 * 所有外观只允许写在 body[data-dsh-prism="on"] 作用域里，
 * 撤掉属性即整块失效，不留残留。
 */
window.__ModuleLoader__.load({
  id: "dsh-obsidian-prism",
  factory(require) {
    /** 作用域锚点，与 skin.json 的 bodyAttr 一致。 */
    const BODY_ATTR = "data-dsh-prism";
    const BODY_ON = "on";
    const CSS_TAG = "dsh-obsidian-prism/tokens.css";
    const STORE_KEY = "dsh-obsidian-prism:settings";

    /** 四套配色。P1 会补齐 text/accent/border，并在 P1 先采样宿主实际取值。 */
    const PALETTES = {
      obsidian: { bg: "#0E0E11", surface: "#09090B", glassBlur: "12px", radius: "10px" },
      warm: { bg: "#141413", surface: "#10100F", glassBlur: "12px", radius: "10px" },
      crystal: { bg: "#F4F7FB", surface: "#E8EEF6", glassBlur: "10px", radius: "10px" },
      alabaster: { bg: "#F6F4EE", surface: "#EBE6DC", glassBlur: "10px", radius: "10px" },
    };

    /** 模块清单：P0 只有 tokens 默认开，其余等 P1/P2/P3 逐个接。 */
    const MODULES = [
      { id: "tokens", label: "配色", defaultOn: true },
      { id: "glass", label: "毛玻璃", defaultOn: true },
      { id: "wallpaper", label: "壁纸", defaultOn: false },
      { id: "cursor", label: "光标水波", defaultOn: false },
      { id: "vial", label: "上下文药瓶", defaultOn: false },
      { id: "companion", label: "像素伙伴", defaultOn: false },
    ];

    const state = {
      mounted: false,
      styleEl: null,
      settings: null,
    };

    function readSettings() {
      let stored = {};
      try {
        stored = JSON.parse(window.localStorage.getItem(STORE_KEY) || "{}") || {};
      } catch (error) {
        stored = {};
      }
      const modules = {};
      for (const mod of MODULES) {
        modules[mod.id] = stored.modules && mod.id in stored.modules ? !!stored.modules[mod.id] : mod.defaultOn;
      }
      return {
        palette: PALETTES[stored.palette] ? stored.palette : "obsidian",
        modules,
      };
    }

    function writeSettings(next) {
      try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch (error) {
        /* 隐私模式等场景写不进去，不影响外观 */
      }
    }

    /** 只声明变量，不覆盖任何宿主属性——P0 的视觉变化为零，等 P1 再上皮。 */
    function buildCss(palette) {
      const p = PALETTES[palette] || PALETTES.obsidian;
      return [
        'body[data-dsh-prism="on"] {',
        "  --prism-bg: " + p.bg + ";",
        "  --prism-surface: " + p.surface + ";",
        "  --prism-glass-blur: " + p.glassBlur + ";",
        "  --prism-radius: " + p.radius + ";",
        "}",
      ].join("\n");
    }

    function injectStyleSheet(palette) {
      removeStyleSheet();
      const el = window.document.createElement("style");
      el.setAttribute("data-dsh-prism-style", CSS_TAG);
      el.textContent = buildCss(palette);
      window.document.head.appendChild(el);
      state.styleEl = el;
    }

    function removeStyleSheet() {
      if (state.styleEl && state.styleEl.parentNode) state.styleEl.parentNode.removeChild(state.styleEl);
      state.styleEl = null;
    }

    function mount() {
      if (state.mounted) return;
      if (!state.settings) state.settings = readSettings();
      window.document.body.setAttribute(BODY_ATTR, BODY_ON);
      injectStyleSheet(state.settings.palette);
      state.mounted = true;
    }

    function unmount() {
      if (!state.mounted) return;
      removeStyleSheet();
      window.document.body.removeAttribute(BODY_ATTR);
      state.mounted = false;
    }

    function setPalette(palette) {
      if (!PALETTES[palette]) throw new Error("unknown prism palette: " + palette);
      state.settings = state.settings || readSettings();
      state.settings.palette = palette;
      writeSettings(state.settings);
      if (state.mounted) injectStyleSheet(palette);
    }

    function setModule(id, on) {
      state.settings = state.settings || readSettings();
      state.settings.modules[id] = !!on;
      writeSettings(state.settings);
    }

    return {
      inject: [],
      apply(ctx) {
        ctx.effect(() => {
          mount();
          return () => unmount();
        });

        /* 调试与 P1 设置页共用这个句柄；不写全局状态机，只读外观状态。 */
        window.__dshPrism = {
          version: "0.1.0",
          attrs: { body: BODY_ATTR },
          palettes: Object.keys(PALETTES),
          modules: MODULES.map((m) => ({ ...m })),
          state,
          mount,
          unmount,
          setPalette,
          setModule,
        };
      },
    };
  },
});
