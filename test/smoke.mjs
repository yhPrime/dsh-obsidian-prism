import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const code = fs.readFileSync(path.join(import.meta.dirname, "..", "client.js"), "utf8");

function fakeEl() {
  const attrs = new Map();
  return {
    attrs,
    children: [],
    parentNode: null,
    textContent: "",
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); child.parentNode = null; return child; },
  };
}

const body = fakeEl();
const head = fakeEl();
const store = new Map();
let loaded = null;

const window = {
  document: {
    body,
    head,
    createElement() { return fakeEl(); },
  },
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  },
  __ModuleLoader__: { load(cfg) { loaded = cfg; } },
};

vm.runInNewContext(code, { window, document: window.document, localStorage: window.localStorage, console });

assert.ok(loaded, "ModuleLoader.load 必须被调用");
assert.equal(loaded.id, "dsh-obsidian-prism");
assert.equal(typeof loaded.factory, "function");

const mod = loaded.factory(() => ({}));
assert.ok(Array.isArray(mod.inject), "inject 必须是数组");
assert.equal(typeof mod.apply, "function");

let dispose = null;
mod.apply({ effect(fn) { dispose = fn(); } });

assert.equal(body.getAttribute("data-dsh-prism"), "on", "挂载后 body 属性必须为 on");
assert.equal(head.children.length, 1, "挂载后必须只有一张样式表");
assert.match(head.children[0].textContent, /--prism-bg: #0E0E11/);

const api = window.__dshPrism;
assert.ok(api && api.version === "0.1.0");
api.setPalette("warm");
assert.match(head.children[0].textContent, /--prism-bg: #141413/, "切配色必须重建样式表");
assert.equal(head.children.length, 1, "切配色不能堆叠样式表");

api.setModule("wallpaper", true);
assert.equal(JSON.parse(store.get("dsh-obsidian-prism:settings")).modules.wallpaper, true);

assert.throws(() => api.setPalette("nope"), /unknown prism palette/);

dispose();
assert.equal(body.getAttribute("data-dsh-prism"), null, "卸载必须移除 body 属性");
assert.equal(head.children.length, 0, "卸载必须移除样式表");

console.log("PASS smoke: loader 契约 / 挂载 / 切色 / 模块开关 / 卸载清理");
