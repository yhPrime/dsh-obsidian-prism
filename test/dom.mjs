/**
 * 最小 DOM 桩：给 test/*.mjs 在没有浏览器时跑通 client.js 的挂载/卸载/交互。
 * 只实现本插件真正用到的子集（不用 jsdom，保持零依赖）。
 */
export class ClassList {
  constructor(el) { this.el = el }
  get set() {
    const raw = this.el.attrs.class
    return new Set(raw ? raw.split(/\s+/).filter(Boolean) : [])
  }
  _write(set) {
    const v = [...set].join(' ')
    if (v) this.el.attrs.class = v
    else delete this.el.attrs.class
  }
  add(...names) { const s = this.set; names.forEach((n) => s.add(n)); this._write(s) }
  remove(...names) { const s = this.set; names.forEach((n) => s.delete(n)); this._write(s) }
  contains(name) { return this.set.has(name) }
  toggle(name, force) {
    const has = this.contains(name)
    const want = force === undefined ? !has : Boolean(force)
    if (want && !has) this.add(name)
    if (!want && has) this.remove(name)
    return want
  }
}

export class Style {
  constructor() { this._props = new Map(); this._cssText = '' }
  setProperty(k, v) { this._props.set(String(k), v == null ? '' : String(v)) }
  removeProperty(k) { const old = this._props.get(k) || ''; this._props.delete(k); return old }
  getPropertyValue(k) { return this._props.get(String(k)) || '' }
  get cssText() { return this._cssText }
  set cssText(v) { this._cssText = String(v || '') }
  get length() { return this._props.size }
}

export class Node {
  constructor(ownerDocument = null, tagName = 'div') {
    this.ownerDocument = ownerDocument
    this.tagName = String(tagName).toUpperCase()
    this.attrs = {}
    this.style = new Style()
    this.classList = new ClassList(this)
    this.children = []
    this.parentNode = null
    this.dataset = new Proxy({}, {
      get: (_, key) => this.attrs['data-' + camelToDash(key)],
      set: (_, key, value) => { this.attrs['data-' + camelToDash(key)] = String(value); return true },
      has: (_, key) => ('data-' + camelToDash(key)) in this.attrs,
      deleteProperty: (_, key) => { delete this.attrs['data-' + camelToDash(key)]; return true },
    })
    this._text = ''
    this._listeners = new Map()
    this._innerHTML = ''
    this.width = 0
    this.height = 0
    this.isConnected = true
  }
  get className() { return this.attrs.class || '' }
  set className(v) { if (v) this.attrs.class = v; else delete this.attrs.class }
  get id() { return this.attrs.id || '' }
  set id(v) { this.attrs.id = String(v) }
  get textContent() {
    if (this.children.length) return this.children.map((c) => c.textContent).join('')
    return this._text
  }
  set textContent(v) { this._text = String(v == null ? '' : v); this.children = [] }
  get innerHTML() { return this._innerHTML }
  set innerHTML(v) { this._innerHTML = String(v || ''); this.children = []; this._text = '' }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child)
    child.parentNode = this
    this.children.push(child)
    return child
  }
  insertBefore(child, ref) {
    if (child.parentNode) child.parentNode.removeChild(child)
    const i = ref ? this.children.indexOf(ref) : -1
    if (i < 0) this.children.push(child)
    else this.children.splice(i, 0, child)
    child.parentNode = this
    return child
  }
  removeChild(child) {
    const i = this.children.indexOf(child)
    if (i >= 0) this.children.splice(i, 1)
    child.parentNode = null
    return child
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this) }
  replaceChildren(...nodes) {
    this.children.forEach((c) => { c.parentNode = null })
    this.children = []
    nodes.forEach((n) => this.appendChild(n))
  }
  setAttribute(k, v) {
    const key = String(k)
    if (key === 'class') this.attrs.class = String(v)
    else this.attrs[key] = String(v)
    if (key.startsWith('data-')) { /* dataset proxy reads attrs */ }
  }
  getAttribute(k) { return k === 'class' ? (this.attrs.class || null) : (this.attrs[k] ?? null) }
  removeAttribute(k) { if (k === 'class') delete this.attrs.class; else delete this.attrs[k] }
  hasAttribute(k) { return k === 'class' ? 'class' in this.attrs : k in this.attrs }
  matches(selector) { return matchSimple(this, selector) }
  closest(selector) {
    let el = this
    while (el) { if (el.matches && el.matches(selector)) return el; el = el.parentNode }
    return null
  }
  querySelector(sel) { return queryAll(this, sel, true)[0] || null }
  querySelectorAll(sel) { return queryAll(this, sel, false) }
  getContext(type) {
    if (this._ctx) return this._ctx
    this._ctx = makeCanvasContext()
    return this._ctx
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: this.width || 0, bottom: this.height || 0, width: this.width || 0, height: this.height || 0 }
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set())
    this._listeners.get(type).add(fn)
  }
  removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn) }
  dispatchEvent(ev) {
    if (!ev.target) ev.target = this
    ev.currentTarget = this
    const set = this._listeners.get(ev.type)
    if (set) for (const fn of [...set]) fn.call(this, ev)
    return !ev.defaultPrevented
  }
  /** 测试用：把一个普通对象里的方法都变成可调用桩，并记录调用 */
  _track() { return (this.calls ||= []) }
}

function camelToDash(s) { return String(s).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) }

const TAG_RE = /^[a-z][a-z0-9-]*/i
const CLASS_RE = /^\.([\w-]+)/
const ID_RE = /^#([\w-]+)/
const ATTR_RE = /^\[([\w-]+)(?:([*^$~|]?=)"?'?([^\]"']*)"?'?)?\]/

function matchSimple(el, selector) {
  let i = 0
  while (i < selector.length) {
    const rest = selector.slice(i)
    let m
    if ((m = CLASS_RE.exec(rest))) {
      if (!el.classList.contains(m[1])) return false
      i += m[0].length
    } else if ((m = ID_RE.exec(rest))) {
      if (el.id !== m[1]) return false
      i += m[0].length
    } else if ((m = ATTR_RE.exec(rest))) {
      const val = el.getAttribute(m[1])
      if (val == null) return false
      if (m[2] === '=' && val !== m[3]) return false
      if (m[2] === '*=' && !val.includes(m[3])) return false
      if (m[2] === '^=' && !val.startsWith(m[3])) return false
      if (m[2] === '$=' && !val.endsWith(m[3])) return false
      if (m[2] === '~=' && !val.split(/\s+/).includes(m[3])) return false
      i += m[0].length
    } else if ((m = TAG_RE.exec(rest))) {
      if (el.tagName !== m[0].toUpperCase()) return false
      i += m[0].length
    } else {
      throw new Error('dom stub unsupported selector: ' + selector)
    }
  }
  return true
}

function queryAll(root, selector, first) {
  const parts = selector.trim().split(/\s+/)
  let current = [root]
  for (const part of parts) {
    const next = []
    for (const el of current) {
      for (const child of el.children) {
        if (matchSimple(child, part) && !next.includes(child)) next.push(child)
        // 后代也收（简单处理：不区分后代层级，只按顺序串起来）
        for (const deep of descend(child)) {
          if (matchSimple(deep, part) && !next.includes(deep)) next.push(deep)
        }
        if (first && next.length) return next
      }
    }
    current = next
    if (!current.length) return []
  }
  return current
}

function* descend(el) {
  for (const c of el.children) { yield c; yield* descend(c) }
}

function makeCanvasContext() {
  const gradient = { addColorStop() {} }
  const noop = () => {}
  const ctx = {
    canvas: null, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    shadowBlur: 0, shadowColor: '', filter: '', globalCompositeOperation: 'source-over',
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    setTransform: noop, resetTransform: noop, save: noop, restore: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arc: noop,
    ellipse: noop, rect: noop, quadraticCurveTo: noop, bezierCurveTo: noop,
    fill: noop, stroke: noop, clip: noop, fillRect: noop, strokeRect: noop,
    clearRect: noop, fillText: noop, strokeText: noop, measureText: () => ({ width: 10 }),
    drawImage: noop, translate: noop, rotate: noop, scale: noop,
    createPattern: () => ({}), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: noop,
  }
  return ctx
}

export function createEnvironment({ width = 1440, height = 900, dpr = 2, persist = true } = {}) {
  const store = new Map()
  const rafQueue = new Map()
  let rafId = 1
  const timers = new Set()
  const cleanups = []

  const document = {
    readyState: 'complete',
    documentElement: null,
    head: new Node(null, 'head'),
    body: new Node(null, 'body'),
    createElement(tag) { return new Node(document, tag) },
    createTextNode(text) { const n = new Node(document, '#text'); n._text = String(text); return n },
    createDocumentFragment() { return new Node(document, 'fragment') },
    querySelector(sel) { return document._root().querySelector(sel) },
    querySelectorAll(sel) { return document._root().querySelectorAll(sel) },
    getElementById(id) {
      for (const el of descend(document.body)) if (el.id === id) return el
      for (const el of descend(document.head)) if (el.id === id) return el
      return null
    },
    addEventListener(type, fn) { document._listeners ||= new Map(); (document._listeners[type] ||= new Set()).add(fn) },
    removeEventListener(type, fn) { document._listeners?.get?.(type)?.delete(fn) },
    _listeners: new Map(),
    _root() { return document.documentElement },
    cookie: '',
  }
  document.documentElement = new Node(document, 'html')
  document.documentElement.appendChild(document.head)
  document.documentElement.appendChild(document.body)
  document.body.ownerDocument = document

  const localStorage = {
    getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
    setItem: (k, v) => { if (persist) store.set(String(k), String(v)) },
    removeItem: (k) => store.delete(String(k)),
    clear: () => store.clear(),
    key: (i) => [...store.keys()][i] ?? null,
    get length() { return store.size },
  }

  const window = {
    document,
    innerWidth: width,
    innerHeight: height,
    devicePixelRatio: dpr,
    localStorage,
    navigator: { userAgent: 'dsh-dom-stub', platform: 'test' },
    location: { href: 'http://127.0.0.1:58237/', origin: 'http://127.0.0.1:58237' },
    matchMedia: (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame(fn) {
      const id = rafId++
      rafQueue.set(id, fn)
      return id
    },
    cancelAnimationFrame(id) { rafQueue.delete(id) },
    setTimeout(fn, ms) { const t = setTimeout(fn, ms); timers.add(t); return t },
    clearTimeout(t) { timers.delete(t); clearTimeout(t) },
    addEventListener(type, fn) { (window._listeners[type] ||= new Set()).add(fn) },
    removeEventListener(type, fn) { window._listeners[type]?.delete(fn) },
    _listeners: {},
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) { this.type = type; this.detail = init.detail; this.bubbles = !!init.bubbles }
    },
    Event: class Event {
      constructor(type, init = {}) { this.type = type; this.bubbles = !!init.bubbles; this.defaultPrevented = false }
      preventDefault() { this.defaultPrevented = true }
      stopPropagation() {}
    },
    /** 测试用：把上一帧排队的 rAF 全部执行一遍 */
    _flushRaf(ts = 0) {
      const jobs = [...rafQueue.entries()]
      rafQueue.clear()
      for (const [, fn] of jobs) fn(ts)
      return jobs.length
    },
    _rafPending: () => rafQueue.size,
    _fire(type, ev) {
      const set = window._listeners[type]
      if (set) for (const fn of [...set]) fn(ev || new window.Event(type))
    },
    _store: store,
    _cleanup() {
      for (const t of timers) clearTimeout(t)
      timers.clear()
      rafQueue.clear()
      for (const fn of cleanups) fn()
      window._listeners = {}
    },
  }

  return { window, document, localStorage, store }
}
