// Минимальный ручной DOM для тестов (без jsdom/happy-dom). Только то, что нужно ядру и react-dom/client.

const camel = (name) => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

export class FakeNode {
    constructor(doc, nodeType, nodeName) {
        this.ownerDocument = doc
        this.nodeType = nodeType
        this.nodeName = nodeName
        this.parentNode = null
        this.childNodes = []
    }

    get parentElement() {
        return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null
    }
    get firstChild() { return this.childNodes[0] ?? null }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] ?? null }
    get nextSibling() {
        if (!this.parentNode) return null
        const i = this.parentNode.childNodes.indexOf(this)
        return this.parentNode.childNodes[i + 1] ?? null
    }
    get isConnected() {
        let node = this
        while (node.parentNode) node = node.parentNode
        return node === this.ownerDocument
    }

    appendChild(child) { return this.insertBefore(child, null) }
    insertBefore(child, ref) {
        if (child.parentNode) child.parentNode.removeChild(child)
        const i = ref ? this.childNodes.indexOf(ref) : -1
        if (i === -1) this.childNodes.push(child)
        else this.childNodes.splice(i, 0, child)
        child.parentNode = this
        return child
    }
    removeChild(child) {
        const i = this.childNodes.indexOf(child)
        if (i !== -1) this.childNodes.splice(i, 1)
        child.parentNode = null
        return child
    }
    contains(node) {
        for (let n = node; n; n = n.parentNode) if (n === this) return true
        return false
    }
    addEventListener() {}
    removeEventListener() {}
}

export class FakeText extends FakeNode {
    constructor(doc, text) {
        super(doc, 3, '#text')
        this.data = String(text)
    }
    get nodeValue() { return this.data }
    set nodeValue(v) { this.data = String(v) }
    set textContent(v) { this.data = String(v) }
    get textContent() { return this.data }
}

function matchesSimple(el, selector) {
    const sel = selector.trim()
    const m = sel.match(/^([a-zA-Z0-9]*)((?:\.[\w-]+)*)$/)
    if (!m) throw new Error(`fake-dom: unsupported selector ${selector}`)
    if (m[1] && el.tagName !== m[1].toUpperCase()) return false
    return m[2].split('.').filter(Boolean).every((c) => el.classList.contains(c))
}

export class Element extends FakeNode {
    constructor(doc, tag) {
        super(doc, 1, tag.toUpperCase())
        this.tagName = tag.toUpperCase()
        this._attrs = new Map()
        this.style = {setProperty(n, v) { this[camel(n)] = v }, removeProperty(n) { delete this[camel(n)] }}
        this.width = 0
        this.onload = null
        this.onerror = null
        this.complete = false
        this.naturalWidth = 0

        const self = this
        this.classList = {
            _list: () => (self.getAttribute('class') || '').split(/\s+/).filter(Boolean),
            add(...c) { self.setAttribute('class', [...new Set([...this._list(), ...c])].join(' ')) },
            remove(...c) { self.setAttribute('class', this._list().filter((x) => !c.includes(x)).join(' ')) },
            contains(c) { return this._list().includes(c) }
        }
        this.dataset = new Proxy({}, {
            get: (_, p) => (typeof p === 'string' ? self.getAttribute(`data-${kebab(p)}`) ?? undefined : undefined),
            set: (_, p, v) => { self.setAttribute(`data-${kebab(p)}`, v); return true },
            has: (_, p) => self.hasAttribute(`data-${kebab(String(p))}`)
        })
    }

    get className() { return this.getAttribute('class') || '' }
    set className(v) { this.setAttribute('class', v) }
    get id() { return this.getAttribute('id') || '' }
    get textContent() { return this.childNodes.map((c) => c.textContent).join('') }
    set textContent(v) {
        this.childNodes.slice().forEach((c) => this.removeChild(c))
        if (v) this.appendChild(new FakeText(this.ownerDocument, v))
    }

    get attributes() {
        return [...this._attrs].map(([name, value]) => ({name, value}))
    }
    // как в HTML-документе: имена атрибутов регистронезависимы
    getAttribute(n) { n = n.toLowerCase(); return this._attrs.has(n) ? this._attrs.get(n) : null }
    setAttribute(n, v) { this._attrs.set(n.toLowerCase(), String(v)) }
    removeAttribute(n) { this._attrs.delete(n.toLowerCase()) }
    hasAttribute(n) { return this._attrs.has(n.toLowerCase()) }

    set innerHTML(html) {
        this.childNodes.slice().forEach((c) => this.removeChild(c))
        parseHTML(this.ownerDocument, html, this)
    }

    matches(selector) {
        return selector.split(',').some((s) => matchesSimple(this, s))
    }
    closest(selector) {
        for (let n = this; n && n.nodeType === 1; n = n.parentNode) if (n.matches(selector)) return n
        return null
    }
    querySelectorAll(selector) {
        const out = []
        const walk = (node) => {
            node.childNodes.forEach((c) => {
                if (c.nodeType === 1) {
                    if (c.matches(selector)) out.push(c)
                    walk(c)
                }
            })
        }
        walk(this)
        return out
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null }
    getBoundingClientRect() { return {width: this.width, height: 0} }
    focus() {}
    blur() {}
}

// srcset/sizes/src отражаются в атрибуты, как у настоящего <img>
for (const prop of ['srcset', 'sizes', 'src']) {
    Object.defineProperty(Element.prototype, prop, {
        get() { return this.getAttribute(prop) ?? '' },
        set(v) { this.setAttribute(prop, v) },
        configurable: true
    })
}

export class Document extends Element {
    constructor() {
        super(null, '#document')
        this.ownerDocument = this
        this.nodeType = 9
        this.readyState = 'complete'
        this.listeners = new Map()
        this.documentElement = new Element(this, 'html')
        this.body = new Element(this, 'body')
        this.appendChild(this.documentElement)
        this.documentElement.appendChild(this.body)
        this.activeElement = null
    }
    get isConnected() { return true }
    createElement(tag) { return new Element(this, tag) }
    createElementNS(_ns, tag) { return new Element(this, tag) }
    createTextNode(t) { return new FakeText(this, t) }
    createComment(t) { const c = new FakeText(this, t); c.nodeType = 8; return c }
    addEventListener(type, fn, opts) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Map())
        const handler = opts && opts.once
            ? (e) => { this.removeEventListener(type, fn); fn(e) }
            : fn
        this.listeners.get(type).set(fn, handler)
    }
    removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn) }
    listenerCount(type) { return this.listeners.get(type)?.size ?? 0 }
    dispatch(type) { [...(this.listeners.get(type)?.values() ?? [])].forEach((fn) => fn({type})) }
}

export class MockIntersectionObserver {
    static instances = []
    constructor(callback, options) {
        this.callback = callback
        this.options = options
        this.targets = new Set()
        this.disconnected = false
        MockIntersectionObserver.instances.push(this)
    }
    observe(el) { this.targets.add(el) }
    unobserve(el) { this.targets.delete(el) }
    disconnect() { this.disconnected = true; this.targets.clear() }
    intersect(...els) {
        this.callback(els.map((target) => ({target, isIntersecting: true})))
    }
}

export class MockResizeObserver {
    static instances = []
    constructor(callback) {
        this.callback = callback
        this.targets = new Set()
        this.disconnected = false
        MockResizeObserver.instances.push(this)
    }
    observe(el) { this.targets.add(el) }
    unobserve(el) { this.targets.delete(el) }
    disconnect() { this.disconnected = true; this.targets.clear() }
    resize(...els) { this.callback(els.map((target) => ({target}))) }
}

/** Ставит глобальные window/document/observer-ы. Возвращает {document, restore}. */
export function installFakeDom({withObservers = true} = {}) {
    const document = new Document()
    const saved = {}
    const globals = {
        window: globalThis,
        document,
        Element,
        HTMLElement: Element,
        HTMLIFrameElement: class HTMLIFrameElement {},
        Node: FakeNode,
        navigator: {userAgent: 'node'}
    }
    if (withObservers) {
        globals.IntersectionObserver = MockIntersectionObserver
        globals.ResizeObserver = MockResizeObserver
    }
    MockIntersectionObserver.instances.length = 0
    MockResizeObserver.instances.length = 0

    for (const [k, v] of Object.entries(globals)) {
        saved[k] = Object.getOwnPropertyDescriptor(globalThis, k)
        Object.defineProperty(globalThis, k, {value: v, configurable: true, writable: true})
    }

    return {
        document,
        restore() {
            for (const [k, d] of Object.entries(saved)) {
                if (d) Object.defineProperty(globalThis, k, d)
                else delete globalThis[k]
            }
        }
    }
}

export function makeImg(document, attrs = {}, parent = document.body) {
    const img = document.createElement('img')
    const all = {class: 'lazy-srcset', src: 'data:placeholder', 'data-srcset': '/p/a.jpg', ...attrs}
    for (const [k, v] of Object.entries(all)) if (v !== null) img.setAttribute(k, v)
    parent.appendChild(img)
    return img
}

const VOID = new Set(['img', 'br', 'input', 'meta', 'link', 'hr'])
const decode = (v) => v
    .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/** Крошечный парсер HTML для вывода renderToString (элементы, атрибуты, текст, комментарии). */
export function parseHTML(doc, html, parent) {
    const re = /<!--([\s\S]*?)-->|<\/([a-zA-Z0-9]+)>|<([a-zA-Z0-9]+)((?:\s+[^\s=>\/]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g
    const stack = [parent]
    let m
    while ((m = re.exec(html))) {
        const top = stack[stack.length - 1]
        if (m[1] !== undefined) {
            top.appendChild(doc.createComment(m[1]))
        } else if (m[2]) {
            stack.pop()
        } else if (m[3]) {
            const el = doc.createElement(m[3])
            const attrRe = /([^\s=>\/]+)(?:="([^"]*)")?/g
            let a
            while ((a = attrRe.exec(m[4]))) el.setAttribute(a[1].toLowerCase(), a[2] === undefined ? '' : decode(a[2]))
            top.appendChild(el)
            if (!VOID.has(m[3].toLowerCase()) && !m[5]) stack.push(el)
        } else if (m[6] !== undefined) {
            top.appendChild(doc.createTextNode(decode(m[6])))
        }
    }
}
