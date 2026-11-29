#!/usr/bin/env node
/**
 * dsh-obsidian-prism / e2e probe
 *
 * 在真实 Chromium 里打开 DSH Web GUI，把 client.js 注入真实的
 * window.__ModuleLoader__，捕获 factory 并以一个最小 ctx 调 apply，
 * 然后打开全部模块、切四套配色、逐张截图并断言清理契约。
 *
 * 页面来源：
 *   - 默认连接/启动真实 DSH GUI（http://127.0.0.1:58237）
 *   - 认证：运行时从 ~/.dsh/.credentials.yaml 读 browser-session secret，
 *     在内存里自签 v1 cookie；绝不打印、绝不写盘。
 *     也可用 DSH_WEB_COOKIE 直接传完整 cookie 值（仍不打印）。
 *
 * 浏览器：
 *   - 已有 Chromium 调试端口：DSH_E2E_CDP=http://127.0.0.1:9222 node test/e2e/probe.mjs
 *   - 或设 DSH_E2E_EDGE 指向浏览器 exe，让脚本自己拉起 headless。
 *   - 注意：DSH 的 ops_bash 是 Low Integrity，Chromium 在该 token 下会以
 *     mojo platform_channel ACCESS_DENIED 退出；本脚本必须在普通用户终端、
 *     或连接一个已由普通终端启动的浏览器时才能跑通。
 *
 * 截图只写 <workspace>/_tmp/prism-e2e/<palette>.png，不提交。
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

const HERE = import.meta.dirname;
const PLUGIN_ROOT = path.resolve(HERE, "../..");
const WORKSPACE = path.resolve(PLUGIN_ROOT, "..");
const CLIENT_JS = path.join(PLUGIN_ROOT, "client.js");
const OUT_DIR = path.join(WORKSPACE, "_tmp", "prism-e2e");
const GUI_URL = process.env.DSH_E2E_URL || "http://127.0.0.1:58237";
const GUARD_MS = 30 * 60 * 1000;

const PALETTES = ["obsidian", "warm", "crystal", "alabaster"];
const MODULE_IDS = ["tokens", "glass", "motion", "wallpaper", "cursor", "vial", "companion", "effort", "cot"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(...args) {
  console.log("[probe]", ...args);
}

function fail(message) {
  throw new Error(message);
}

/* ------------------------------------------------------------------ */
/* cookie：只在内存里铸，不打印、不落盘                                  */
/* ------------------------------------------------------------------ */

function readBrowserSecret() {
  const file = path.join(os.homedir(), ".dsh", ".credentials.yaml");
  const text = fs.readFileSync(file, "utf8");
  const start = text.indexOf("client-connection/browser-session:");
  if (start < 0) fail(`credentials: client-connection/browser-session not found in ${file}`);
  // 该 record 到下一个同级 key 或文件末尾为止
  const rest = text.slice(start);
  const end = rest.slice(1).search(/\n {2}[A-Za-z0-9_.-]+:\s*$/m);
  const block = end < 0 ? rest : rest.slice(0, end + 1);
  const secretMatch = block.match(/^\s+secret:\s*["']?([A-Za-z0-9_-]{43})["']?\s*$/m);
  if (!secretMatch) fail(`credentials: browser-session secret missing in ${file}`);
  return secretMatch[1];
}

function b64url(buffer) {
  return Buffer.from(buffer).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function mintCookie(url, secret) {
  const authority = new URL(url).host;
  const now = Date.now();
  const body = b64url(JSON.stringify({ version: 1, authority, issuedAt: now - 1000, expiresAt: now + 86400000 }));
  const key = Buffer.from(secret.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const sig = b64url(crypto.createHmac("sha256", key).update(body).digest());
  const name = "dsh-auth-" + b64url(crypto.createHash("sha256").update(authority).digest());
  return { name, value: `v1.${body}.${sig}` };
}

function cookieFor(url) {
  if (process.env.DSH_WEB_COOKIE) {
    const raw = process.env.DSH_WEB_COOKIE.trim();
    const eq = raw.indexOf("=");
    if (eq > 0) return { name: raw.slice(0, eq), value: raw.slice(eq + 1) };
    fail("DSH_WEB_COOKIE must be name=value");
  }
  return mintCookie(url, readBrowserSecret());
}

/* ------------------------------------------------------------------ */
/* 最小 CDP 客户端（Node 24 全局 WebSocket/fetch）                       */
/* ------------------------------------------------------------------ */

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(typeof event.data === "string" ? event.data : String(event.data));
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${msg.error.message}${msg.error.data ? ` (${msg.error.data})` : ""}`));
        else p.resolve(msg.result);
        return;
      }
      for (const fn of this.listeners) fn(msg);
    });
    ws.addEventListener("close", () => {
      for (const p of this.pending.values()) p.reject(new Error("CDP connection closed"));
      this.pending.clear();
    });
  }

  static async connect(url, timeoutMs = 15000) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("CDP websocket open timeout")), timeoutMs);
      ws.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener("error", () => { clearTimeout(timer); reject(new Error("CDP websocket error")); }, { once: true });
    });
    return new Cdp(ws);
  }

  send(method, params = {}, sessionId, timeoutMs = 20000) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function getJson(url, attempts = 80, delayMs = 250) {
  let last;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
      last = new Error(`${url} -> ${res.status}`);
    } catch (error) {
      last = error;
    }
    await sleep(delayMs);
  }
  throw last || new Error(`${url} unreachable`);
}

function killTree(pid) {
  if (!pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    try { process.kill(-pid, "SIGTERM"); } catch {
      try { process.kill(pid, "SIGTERM"); } catch { /* ignore */ }
    }
  }
}

function findBrowserExe() {
  const fromEnv = process.env.DSH_E2E_EDGE;
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;
  const candidates = process.platform === "win32"
    ? [
        "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
        "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
      ]
    : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((p) => fs.existsSync(p));
}

async function launchBrowser() {
  const exe = findBrowserExe();
  if (!exe) fail("no Chromium found; set DSH_E2E_EDGE or DSH_E2E_CDP");
  const port = 9300 + Math.floor(Math.random() * 400);
  const profile = path.join(os.tmpdir(), `prism-e2e-profile-${process.pid}-${port}`);
  fs.rmSync(profile, { recursive: true, force: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--remote-allow-origins=*",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--window-size=1440,900",
    "about:blank",
  ];
  log("launch:", exe, "port", port);
  const child = spawn(exe, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  const version = await getJson(`http://127.0.0.1:${port}/json/version`).catch((error) => {
    fail(`browser endpoint 127.0.0.1:${port} unavailable (${error.message}); ` +
      "if the browser log shows mojo platform_channel ACCESS_DENIED, this shell runs at Low Integrity — " +
      "start the browser from a normal terminal and retry with DSH_E2E_CDP");
  });
  return { child, port, wsUrl: version.webSocketDebuggerUrl, profile };
}

/* ------------------------------------------------------------------ */
/* 页面辅助                                                            */
/* ------------------------------------------------------------------ */

function evalPage(cdp, sessionId, expression, awaitPromise = false) {
  return cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise,
    returnByValue: true,
    userGesture: true,
  }, sessionId).then((r) => {
    if (r.exceptionDetails) {
      const text = r.exceptionDetails.exception?.description || r.exceptionDetails.text;
      throw new Error(`page evaluate failed: ${text}`);
    }
    return r.result?.value;
  });
}

async function waitFor(cdp, sessionId, expression, label, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      const v = await evalPage(cdp, sessionId, expression);
      if (v) return v;
    } catch (error) {
      last = error;
    }
    await sleep(200);
  }
  fail(`waitFor timeout: ${label}${last ? ` (${last.message})` : ""}`);
}

function readClientSource() {
  const source = fs.readFileSync(CLIENT_JS, "utf8");
  if (!source.includes("__ModuleLoader__.load")) fail("client.js no longer registers via __ModuleLoader__.load");
  return source;
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const started = Date.now();
  const errors = [];
  const baselineErrors = [];
  let phase = "boot";
  let browser = null;
  let cdp = null;
  let sessionId = null;
  let keepalive = null;
  const summary = {
    page: GUI_URL,
    source: "real-gui",
    browser: null,
    palettes: [],
    themes: [],
    modules: [],
    assertions: {},
    screenshots: [],
    errors,
    durationMs: 0,
  };

  keepalive = setInterval(() => {}, 1000);
  try {
    /* 1. 浏览器 */
    phase = "browser";
    let wsUrl;
    if (process.env.DSH_E2E_CDP) {
      const base = process.env.DSH_E2E_CDP.replace(/\/+$/, "");
      const version = await getJson(`${base}/json/version`);
      wsUrl = version.webSocketDebuggerUrl;
      summary.browser = version.Browser;
    } else {
      browser = await launchBrowser();
      wsUrl = browser.wsUrl;
      summary.browser = `launched pid ${browser.child.pid}`;
    }    log("browser:", summary.browser);

    /* 2. 连接 + 新建页面 */
    phase = "cdp";
    cdp = await Cdp.connect(wsUrl);
    cdp.on((msg) => {
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        const text = msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(" ");
        (phase === "inject" || phase === "modules" || phase === "palettes" || phase === "cleanup" ? errors : baselineErrors).push(text);
      }
      if (msg.method === "Runtime.exceptionThrown") {
        const detail = msg.params.exceptionDetails;
        const text = detail.exception?.description || detail.text;
        (phase === "inject" || phase === "modules" || phase === "palettes" || phase === "cleanup" ? errors : baselineErrors).push(`pageerror: ${text}`);
      }
    });
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const attached = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    sessionId = attached.sessionId;
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
    }, sessionId);

    /* 3. 认证 + 打开真实 GUI */
    phase = "navigate";
    const cookie = cookieFor(GUI_URL);
    await cdp.send("Network.setCookie", {
      name: cookie.name, value: cookie.value,
      domain: new URL(GUI_URL).hostname, path: "/", httpOnly: false, sameSite: "Lax",
    }, sessionId);
    const nav = await cdp.send("Page.navigate", { url: GUI_URL }, sessionId);
    if (nav.errorText) fail(`navigation failed: ${nav.errorText}`);
    await waitFor(cdp, sessionId, "document.readyState === 'complete'", "document complete", 30000);
    await waitFor(cdp, sessionId,
      "window.__ModuleLoader__ && window.__DSH_BOOT__ && !!(document.querySelector('[data-composer-card], [data-sidebar-scrollport], main'))",
      "DSH app shell", 30000);
    // 给宿主 boot / 首批插件一点时间，先记录基线噪音
    await sleep(1500);
    const hostErrors = baselineErrors.length;
    log("host baseline console errors:", hostErrors);
    const dismissDialog = `(() => {
      const buttons = [...document.querySelectorAll('[role="dialog"] button, [data-shortcut-modal] button, button')];
      const target = buttons.find((b) => /知道了|关闭|Close|OK|确定|继续|开始使用|Start/.test((b.textContent || "").trim()) && b.offsetParent);
      if (target) { target.click(); return target.textContent.trim(); }
      return false;
    })()`;


    /* 4. 注入 client.js：先截获 registration，再调 factory */
    phase = "inject";
    const before = await evalPage(cdp, sessionId, `(() => ({
      bodyAttr: document.body.hasAttribute("data-dsh-prism"),
      styles: document.querySelectorAll('style[data-dsh-prism-style]').length,
      nodes: document.querySelectorAll('[class^="dsh-prism-"]').length
    }))()`);
    summary.assertions.before = before;
    if (before.bodyAttr || before.styles || before.nodes) fail("prism already active before injection; refusing to disturb a user session");

    await evalPage(cdp, sessionId, `(() => {
      if (window.__e2eCapture) throw new Error("probe already injected");
      window.__e2eCapture = [];
      const realLoad = window.__ModuleLoader__.load;
      window.__ModuleLoader__.load = function (registration) {
        window.__e2eCapture.push(registration);
        return realLoad.call(this, registration);
      };
      return true;
    })()`);

    const source = readClientSource();
    await cdp.send("Runtime.evaluate", { expression: source, returnByValue: true }, sessionId)
      .then((r) => { if (r.exceptionDetails) fail(`client.js evaluate failed: ${r.exceptionDetails.text}`); });

    const captured = await evalPage(cdp, sessionId, `(() => {
      const list = window.__e2eCapture || [];
      const reg = list.find(r => r.id === "dsh-obsidian-prism");
      if (!reg) throw new Error("client.js did not register dsh-obsidian-prism");
      return true;
    })()`);
    if (!captured) fail("factory not captured");

    /* 5. 自造最小 ctx：theme 服务把 tokens 写成 body 内联变量（与宿主一致） */
    await evalPage(cdp, sessionId, `(() => {
      const themes = new Map();
      const handlers = {};
      const noop = () => {};
      const theme = {
        register(def) {
          themes.set(def.id, def);
          return () => themes.delete(def.id);
        },
        setTheme(id) {
          const def = themes.get(id);
          if (!def) throw new Error("probe theme not registered: " + id);
          for (const [name, value] of Object.entries(def.tokens || {})) document.body.style.setProperty(name, value);
          document.body.dataset.dsTheme = id;
          document.body.toggleAttribute("data-ds-dark-theme", def.colorScheme === "dark");
          document.documentElement.style.colorScheme = def.colorScheme || "light";
          document.body.style.colorScheme = def.colorScheme || "light";
          window.__e2eAppliedTheme = id;
        },
        getTheme() { return { active: themes.get(window.__e2eAppliedTheme) }; },
      };
      window.__e2eThemes = themes;
      window.__e2eCtx = {
        disposers: [],
        effect(fn) { const d = fn(); this.disposers.push(d); return d; },
        get(key) {
          if (key === "theme") return theme;
          if (key === "slots") return { register: () => noop };
          if (key === "betterSidebar") return { registerTab: () => noop };
          // 数据桥依赖真实会话服务；probe 里返回空，让它直接 bail（避免 4s 轮询覆盖演示数据）。
          return undefined;
        },
        on(event, cb) { (handlers[event] ||= []).push(cb); return () => {}; },
      };
      const reg = window.__e2eCapture.find(r => r.id === "dsh-obsidian-prism");
      const mod = reg.factory((spec) => { throw new Error("unexpected require: " + spec); });
      if (!mod || typeof mod.apply !== "function") throw new Error("client.js factory has no apply");
      mod.apply(window.__e2eCtx);
      return true;
    })()`);

    await waitFor(cdp, sessionId, "window.__dshPrism && document.body.hasAttribute('data-dsh-prism')", "prism mount", 10000);
    summary.assertions.mounted = await evalPage(cdp, sessionId, `(() => ({
      api: !!window.__dshPrism,
      version: window.__dshPrism.version,
      bodyAttr: document.body.getAttribute("data-dsh-prism"),
      styles: document.querySelectorAll('style[data-dsh-prism-style]').length,
      styleTag: document.querySelector('style[data-dsh-prism-style]')?.getAttribute("data-dsh-prism-style") || null,
      themes: [...window.__e2eThemes.keys()],
      appliedTheme: window.__e2eAppliedTheme
    }))()`);
    log("mounted:", JSON.stringify(summary.assertions.mounted));

    /* 6. 打开全部模块 + 灌一点只读数据 */
    phase = "modules";
    await evalPage(cdp, sessionId, `(() => {
      window.__dshPrismApply({
        sessionId: "probe",
        context: { used: 121000, max: 200000, cacheRate: 0.82, model: "deepseek-v4-pro" },
        cost: { cost: 0.42, quota: 5 },
      });
      const ids = window.__dshPrism.modules.map(m => m.id);
      for (const id of ids) window.__dshPrism.setModule(id, true);
      return ids;
    })()`);
    await sleep(700);
    summary.modules = await evalPage(cdp, sessionId, `(() => ({
      enabled: window.__dshPrism.modules.filter(m => window.__dshPrism.getSettings().modules[m.id]).map(m => m.id),
      wallpaper: document.querySelectorAll(".dsh-prism-wallpaper").length,
      wallpaperBlobs: document.querySelectorAll(".dsh-prism-wallpaper__blob").length,
      cursor: document.querySelectorAll("canvas.dsh-prism-cursor").length,
      vial: document.querySelectorAll(".dsh-prism-vial").length,
      buddy: document.querySelectorAll(".dsh-prism-buddy").length,
      style: document.querySelectorAll('style[data-dsh-prism-style]').length,
    }))()`);
    log("modules:", JSON.stringify(summary.modules));

    summary.diagnostics = await evalPage(cdp, sessionId, `(() => {
      const bg = (el) => el ? getComputedStyle(el).backgroundColor : null;
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n)); };
      const wall = document.querySelector(".dsh-prism-wallpaper");
      const blob = document.querySelector(".dsh-prism-wallpaper__blob");
      const rightEdge = [];
      for (const y of [40, 300, 600]) {
        let el = document.elementFromPoint(1436, y);
        const chain = [];
        while (el && chain.length < 5) { chain.push([el.tagName, el.className && String(el.className).slice(0, 60), bg(el), rect(el)]); el = el.parentElement; }
        rightEdge.push(chain);
      }
      const whites = [];
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.width * r.height < 4000) continue;
        if (r.right < 1300) continue;
        const c = bg(el);
        if (/^rgb\(255, 255, 255\)/.test(c || "") || /^rgba\(255, 255, 255, (0\.9|1)\)/.test(c || "")) {
          whites.push([el.tagName, String(el.className).slice(0, 60), c, rect(el)]);
          if (whites.length >= 6) break;
        }
      }
      const rootEl = document.querySelector('[class*="_root"]');
      const up = [];
      let cur = rootEl;
      while (cur && up.length < 8) { up.push([cur.tagName, String(cur.className).slice(0, 50), bg(cur), getComputedStyle(cur).position, getComputedStyle(cur).zIndex]); cur = cur.parentElement; }
      return { up, baseVar: getComputedStyle(document.body).getPropertyValue("--dsw-alias-bg-base").trim(), inlineBase: document.body.style.getPropertyValue("--dsw-alias-bg-base"), htmlBg: bg(document.documentElement), body: bg(document.body), frame: bg(document.querySelector(".frame")), wall: wall ? { rect: rect(wall), opacity: getComputedStyle(wall).opacity, z: getComputedStyle(wall).zIndex } : null, blob: blob ? { rect: rect(blob), opacity: getComputedStyle(blob).opacity, bg: getComputedStyle(blob).background.slice(0, 120) } : null, rightEdge, whites };
    })()`);
    log("diagnostics:", JSON.stringify(summary.diagnostics, null, 1));

    /* 7. 四套配色 + 截图 */
    phase = "palettes";
    // 打开一个真实会话，让气泡/思维链皮也能进截图（只影响本探针窗口）。
    await evalPage(cdp, sessionId, dismissDialog).catch(() => false);
    await sleep(300);
    const opened = await evalPage(cdp, sessionId, `(() => {
      const rows = [...document.querySelectorAll('[data-sidebar-scrollport] *')];
      const hit = rows.find((el) => el.children.length === 0 && /Prism|交接主题/.test(el.textContent || ""));
      const button = hit && (hit.closest('button, [role="button"], a') || hit.parentElement);
      if (button) { button.click(); return (button.textContent || "").trim().slice(0, 40); }
      return false;
    })()`).catch(() => false);
    log("opened session:", opened);
    await sleep(2500);

    for (const palette of PALETTES) {
      await sleep(500);
      await evalPage(cdp, sessionId, dismissDialog).catch(() => false);
      await sleep(650);
      await evalPage(cdp, sessionId, dismissDialog).catch(() => false);
      await sleep(250);
      const applied = await evalPage(cdp, sessionId, `(() => {
        window.__dshPrism.setPalette(${JSON.stringify(palette)});
        const s = getComputedStyle(document.body);
        return {
          palette: window.__dshPrism.getSettings().palette,
          bodyAttr: document.body.getAttribute("data-dsh-prism"),
          bg: s.getPropertyValue("--prism-bg").trim(),
          surface: s.getPropertyValue("--prism-surface").trim(),
          accent: s.getPropertyValue("--prism-accent").trim(),
          theme: window.__e2eAppliedTheme,
          style: document.querySelectorAll('style[data-dsh-prism-style]').length,
        };
      })()`);
      await sleep(450);
      const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId, 30000);
      const png = Buffer.from(shot.data, "base64");
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      if (width !== 1440 || height !== 900) fail(`screenshot ${palette} is ${width}x${height}, expected 1440x900`);
      const file = path.join(OUT_DIR, `${palette}.png`);
      fs.writeFileSync(file, png);
      summary.palettes.push(applied);
      summary.screenshots.push(file);
      log("palette", palette, JSON.stringify(applied), "->", file);
    }

    /* 8. 关闭并断言清理 */
    phase = "cleanup";
    await evalPage(cdp, sessionId, "window.__dshPrism.unmount(); true");
    await sleep(300);
    summary.assertions.afterUnmount = await evalPage(cdp, sessionId, `(() => ({
      bodyAttr: document.body.hasAttribute("data-dsh-prism"),
      styles: document.querySelectorAll('style[data-dsh-prism-style]').length,
      nodes: document.querySelectorAll('[class^="dsh-prism-"]').length,
      themes: [...window.__e2eThemes.keys()],
      settingsKey: localStorage.getItem("dsh-obsidian-prism:settings"),
    }))()`);
    log("after unmount:", JSON.stringify(summary.assertions.afterUnmount));

    /* 9. 断言汇总 */
    const a = summary.assertions;
    const checks = {
      mountedApi: a.mounted.api === true && a.mounted.version === "0.2.0",
      bodyAttr: a.mounted.bodyAttr === "",
      singleStyle: a.mounted.styles === 1,
      themesRegistered: PALETTES.every((p) => a.mounted.themes.includes("obsidian-prism:" + p)),
      allModulesOn: summary.modules.enabled.length === MODULE_IDS.length,
      wallpaperBuilt: summary.modules.wallpaper === 1 && summary.modules.wallpaperBlobs === 3,
      cursorBuilt: summary.modules.cursor === 1,
      vialBuilt: summary.modules.vial === 1,
      buddyBuilt: summary.modules.buddy === 1,
      fourShots: summary.screenshots.length === 4,
      cleanupBody: a.afterUnmount.bodyAttr === false,
      cleanupStyles: a.afterUnmount.styles === 0,
      cleanupNodes: a.afterUnmount.nodes === 0,
      cleanupThemes: a.afterUnmount.themes.length === 0,
      noConsoleErrors: errors.length === 0,
    };
    for (const [key, value] of Object.entries(checks)) {
      if (!value) fail(`assertion failed: ${key} (${JSON.stringify({ checks, errors })})`);
    }
    summary.ok = true;
    summary.durationMs = Date.now() - started;
    summary.hostBaselineErrors = hostErrors;
    console.log(JSON.stringify({ ok: true, summary }, null, 2));
    return 0;
  } catch (error) {
    summary.ok = false;
    summary.durationMs = Date.now() - started;
    summary.error = error.message;
    if (/CDP connection closed|CDP timeout: Page.enable|Requesting main frame/.test(error.message)) {
      summary.hint = "browser died or never created a renderer; at Low Integrity this is mojo platform_channel ACCESS_DENIED — run the browser from a normal terminal";
    }
    if (cdp && sessionId) {
      try { await evalPage(cdp, sessionId, "window.__dshPrism && window.__dshPrism.unmount(); true"); } catch { /* page 可能已经没了 */ }
    }
    summary.baselineErrors = baselineErrors.slice(-10);
    // 宿主自身的会话引用噪声（点击侧栏会话时出现）不是本皮肤的回归，单独记账。
    const HOST_NOISE = /Sidebar Session opening failed|session reference .* is released/i;
    summary.hostNoise = errors.filter((e) => HOST_NOISE.test(e)).slice(-5);
    summary.errors = errors.filter((e) => !HOST_NOISE.test(e)).slice(-10);
    console.error(JSON.stringify({ ok: false, summary }, null, 2));
    return 1;
  } finally {
    if (cdp) cdp.close();
    if (browser) killTree(browser.child.pid);
    if (keepalive) clearInterval(keepalive);
    setTimeout(() => process.exit(process.exitCode ?? 0), 100).unref();
  }
}

const code = await main();
process.exitCode = code;
// 给 finally 的清理一点时间
setTimeout(() => process.exit(code), 1500);
