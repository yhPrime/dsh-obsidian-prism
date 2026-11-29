import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const code = fs.readFileSync(path.join(import.meta.dirname, "..", "client.js"), "utf8");

function fakeEl(tagName = "div") {
  const attrs = new Map();
  const style = {
    values: new Map(),
    setProperty(k, v) { this.values.set(k, String(v)); },
    getPropertyValue(k) { return this.values.get(k) || ""; },
    removeProperty(k) { this.values.delete(k); },
  };
  const el = {
    tagName: tagName.toUpperCase(),
    attrs,
    style,
    children: [],
    parentNode: null,
    className: "",
    listeners: new Map(),
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    hasAttribute(k) { return attrs.has(k); },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; return child; },
    addEventListener(type, fn) { this.listeners.set(type, fn); },
    removeEventListener(type) { this.listeners.delete(type); },
    getContext() {
      return {
        clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {},
        set fillStyle(v) {}, get fillStyle() { return ""; },
        set strokeStyle(v) {}, get strokeStyle() { return ""; },
        set lineWidth(v) {}, get lineWidth() { return 0; },
        set globalAlpha(v) {}, get globalAlpha() { return 1; },
      };
    },
    getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; },
  };
  let text = "";
  Object.defineProperty(el, "textContent", {
    get() { return text; },
    set(value) {
      text = String(value);
      if (value === "") {
        for (const child of el.children) child.parentNode = null;
        el.children = [];
      }
    },
  });
  return el;
}

function fakeDocument() {
  const body = fakeEl("body");
  const head = fakeEl("head");
  const listeners = new Map();
  return {
    body,
    head,
    documentElement: fakeEl("html"),
    listeners,
    createElement(tag) { return fakeEl(tag); },
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type) { listeners.delete(type); },
    querySelector() { return null; },
  };
}

const document = fakeDocument();
const store = new Map();
let loaded = null;
const themeCalls = { registered: [], set: [], disposed: [] };
const themeService = {
  register(def) {
    themeCalls.registered.push(def);
    return () => themeCalls.disposed.push(def.id);
  },
  setTheme(id) { themeCalls.set.push(id); },
  getTheme() { return { active: { id: "system", colorScheme: "dark" } }; },
};

const window = {
  document,
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 800,
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  },
  getComputedStyle: () => ({ getPropertyValue: () => "#8B7CF6" }),
  requestAnimationFrame: (fn) => setTimeout(() => fn(16), 0),
  cancelAnimationFrame: (id) => clearTimeout(id),
  setTimeout, clearTimeout,
  __ModuleLoader__: { load(cfg) { loaded = cfg; } },
};

const sandbox = { window, document, localStorage: window.localStorage, console, setTimeout, clearTimeout, JSON, Number, Math, String, Object, Array, Date, Promise };
sandbox.globalThis = sandbox;
vm.runInNewContext(code, sandbox);

assert.ok(loaded, "ModuleLoader.load 必须被调用");
assert.equal(loaded.id, "dsh-obsidian-prism");
assert.equal(typeof loaded.factory, "function");

const mod = loaded.factory(() => {
  throw new Error("no require in smoke");
});
assert.ok(Array.isArray(mod.inject), "inject 必须是数组");
assert.equal(typeof mod.apply, "function");

let dispose = null;
mod.apply({
  get(name) { return name === "theme" ? themeService : null; },
  on() { return () => {}; },
  effect(fn) { dispose = fn(); },
});

const body = document.body;
assert.ok(body.getAttribute("data-dsh-prism") !== null, "挂载后 body 属性必须存在");
assert.equal(body.getAttribute("data-dsh-prism"), "", "属性值只表示存在，不承载开关");
assert.equal(document.head.children.length, 1, "挂载后必须只有一张样式表");
assert.match(document.head.children[0].textContent, /--prism-bg: #0E0E11/);
assert.match(document.head.children[0].textContent, /backdrop-filter/, "默认开启毛玻璃");
assert.equal(themeCalls.registered.length, 4, "四套配色必须注册成四个主题");
assert.deepEqual(themeCalls.registered.map((d) => d.id), [
  "obsidian-prism:obsidian", "obsidian-prism:warm", "obsidian-prism:crystal", "obsidian-prism:alabaster",
]);
assert.equal(themeCalls.registered[0].colorScheme, "dark");
assert.equal(themeCalls.registered[2].colorScheme, "light");
assert.equal(themeCalls.set.at(-1), "obsidian-prism:obsidian", "挂载后必须激活默认配色");

const api = window.__dshPrism;
assert.ok(api && api.version === "0.2.0");

api.setPalette("crystal");
assert.match(document.head.children[0].textContent, /--prism-bg: #F4F7FB/, "切配色必须重建样式表");
assert.equal(document.head.children.length, 1, "切配色不能堆叠样式表");
assert.equal(themeCalls.set.at(-1), "obsidian-prism:crystal");

api.setModule("wallpaper", true);
assert.ok(body.getAttribute("data-prism-wallpaper") !== null, "壁纸开关必须落到 body 属性");
assert.equal(body.children.filter((c) => c.className === "dsh-prism-wallpaper").length, 1, "壁纸必须挂 1 个节点");
assert.equal(JSON.parse(store.get("dsh-obsidian-prism:settings")).modules.wallpaper, true);

api.setModule("motion", true);
assert.ok(body.getAttribute("data-prism-motion") !== null);

api.setModule("wallpaper", false);
assert.equal(body.children.filter((c) => c.className === "dsh-prism-wallpaper").length, 0, "关闭壁纸必须移除节点");

api.setPalette("warm");
assert.equal(JSON.parse(store.get("dsh-obsidian-prism:settings")).palette, "warm");
assert.throws(() => api.setPalette("nope"), /unknown prism palette/);

function textOf(el) {
  let out = el.textContent || "";
  for (const child of el.children || []) out += textOf(child);
  return out;
}

api.setModule("vial", true);
const vial = body.children.find((c) => c.className === "dsh-prism-vial");
assert.ok(vial, "药瓶必须挂载");
assert.equal(vial.getAttribute("data-open"), "false");
window.__dshPrismApply({ context: { used: 32000, max: 128000, cacheRate: 0.62 }, cost: { cost: 0.0123 } });
const vt = vial.children.find((c) => c.className === "dsh-prism-vial__panel");
assert.match(textOf(vt), /上下文/);
assert.doesNotMatch(textOf(vt), /等待 dsh-context/, "有数据后不应显示等待态");
api.setModule("vial", false);
assert.equal(body.children.filter((c) => c.className === "dsh-prism-vial").length, 0);

dispose();
assert.equal(body.getAttribute("data-dsh-prism"), null, "卸载必须移除 body 属性");
assert.equal(document.head.children.length, 0, "卸载必须移除样式表");
assert.equal(themeCalls.disposed.length, 4, "卸载必须注销四个主题");
assert.equal(body.children.length, 0, "卸载必须清空自绘节点");

console.log("PASS smoke: loader 契约 / 四主题注册 / 切色 / 模块挂载与清理 / 数据注入 / 卸载归零");
