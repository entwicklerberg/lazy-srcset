import test from 'node:test'
import assert from 'node:assert/strict'
import {lazySrcset} from '../src/index.js'
import {installFakeDom, makeImg, MockIntersectionObserver as IO, MockResizeObserver as RO} from './helpers/fake-dom.js'

function setup(opts) {
    const env = installFakeDom(opts)
    return {...env, io: () => IO.instances.at(-1), ro: () => RO.instances.at(-1)}
}

const quiet = {warnings: false}

test('ленивая загрузка: srcset ставится только после пересечения', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document)
        const c = lazySrcset(quiet)
        assert.equal(c.intersectionObserver, io())
        assert.ok(io().targets.has(img))
        assert.equal(img.getAttribute('srcset'), null)
        assert.ok(img.classList.contains('is-blur'))
        assert.equal(img.getAttribute('loading'), 'lazy')

        io().intersect(img)
        assert.match(img.getAttribute('srcset'), /a-320\.jpg 320w/)
        assert.equal(img.getAttribute('data-lazy-state'), 'loading')
        assert.ok(!io().targets.has(img))

        img.onload()
        assert.equal(img.getAttribute('data-lazy-state'), 'loaded')
        assert.ok(img.classList.contains('is-loaded'))
        assert.ok(!img.classList.contains('is-blur'))
    } finally { restore() }
})

test('идемпотентный init: второй вызов не грузит повторно', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document)
        lazySrcset(quiet)
        io().intersect(img)
        const srcset = img.getAttribute('srcset')
        img.srcset = 'changed'
        lazySrcset(quiet)
        assert.equal(IO.instances.at(-1).targets.size, 0)
        assert.equal(img.getAttribute('srcset'), 'changed')
        assert.notEqual(srcset, 'changed')
    } finally { restore() }
})

test('destroy отключает observers; refresh после destroy ничего не делает', () => {
    const {document, restore, io, ro} = setup()
    try {
        makeImg(document)
        const c = lazySrcset(quiet)
        c.destroy()
        assert.ok(io().disconnected)
        assert.ok(ro().disconnected)
        const late = makeImg(document)
        c.refresh()
        assert.ok(!io().targets.has(late))
    } finally { restore() }
})

test('refresh подхватывает новые изображения, не дублируя старые', () => {
    const {document, restore, io} = setup()
    try {
        const a = makeImg(document)
        const c = lazySrcset(quiet)
        const b = makeImg(document, {'data-srcset': '/p/b.png'})
        c.refresh()
        assert.ok(io().targets.has(a) && io().targets.has(b))
        assert.equal(io().targets.size, 2)
    } finally { restore() }
})

test('refresh удаляет из наблюдения отсоединённые узлы и их контейнеры', () => {
    const {document, restore, io, ro} = setup()
    try {
        const box = document.createElement('div')
        box.className = 'srcset'
        document.body.appendChild(box)
        const a = makeImg(document, {}, box)
        const c = lazySrcset(quiet)
        assert.ok(ro().targets.has(box))
        document.body.removeChild(box)
        c.refresh()
        assert.ok(!io().targets.has(a))
        assert.ok(!ro().targets.has(box))
    } finally { restore() }
})

test('fallback: первая ошибка возвращает оригинал без srcset, вторая даёт errorClass', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document)
        lazySrcset(quiet)
        io().intersect(img)
        img.onerror()
        assert.equal(img.getAttribute('srcset'), null)
        assert.equal(img.getAttribute('sizes'), null)
        assert.equal(img.getAttribute('src'), '/p/a.jpg')
        assert.ok(!img.classList.contains('is-error'))
        img.onerror()
        assert.ok(img.classList.contains('is-error'))
        assert.equal(img.getAttribute('data-lazy-state'), 'error')
    } finally { restore() }
})

test('путь без расширения: грузится оригинал напрямую', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document, {'data-srcset': 'https://cdn.example.com/photo'})
        lazySrcset(quiet)
        io().intersect(img)
        assert.equal(img.getAttribute('src'), 'https://cdn.example.com/photo')
        assert.equal(img.getAttribute('srcset'), null)
    } finally { restore() }
})

test('sizes: ResizeObserver, data-sizes и вложенные контейнеры', () => {
    const {document, restore, io, ro} = setup()
    try {
        const outer = document.createElement('div')
        outer.className = 'srcset'
        outer.width = 800
        const inner = document.createElement('div')
        inner.className = 'srcset'
        inner.width = 300
        document.body.appendChild(outer)
        outer.appendChild(inner)
        const a = makeImg(document, {}, outer)
        const b = makeImg(document, {}, outer)
        const fixed = makeImg(document, {'data-sizes': '50vw'}, outer)
        const nested = makeImg(document, {}, inner)

        lazySrcset(quiet)
        io().intersect(a, b, fixed, nested)
        assert.equal(a.getAttribute('sizes'), '800px')
        assert.equal(fixed.getAttribute('sizes'), '50vw')
        assert.equal(nested.getAttribute('sizes'), '300px')

        outer.width = 400
        ro().resize(outer)
        assert.equal(a.getAttribute('sizes'), '400px')
        assert.equal(b.getAttribute('sizes'), '400px')
        assert.equal(fixed.getAttribute('sizes'), '50vw')
        assert.equal(nested.getAttribute('sizes'), '300px')
    } finally { restore() }
})

test('aspect-ratio: опция, data-aspect-ratio, width+height, inline', () => {
    const {document, restore} = setup()
    try {
        const plain = makeImg(document)
        const own = makeImg(document, {'data-aspect-ratio': '1 / 1'})
        const sized = makeImg(document, {width: '800', height: '450'})
        const inline = makeImg(document)
        inline.style.aspectRatio = '2 / 1'
        lazySrcset(quiet)
        assert.equal(plain.style.aspectRatio, '16 / 9')
        assert.equal(own.style.aspectRatio, '1 / 1')
        assert.equal(sized.style.aspectRatio, undefined)
        assert.equal(inline.style.aspectRatio, '2 / 1')
    } finally { restore() }
})

test('priority и loading=eager грузятся в обход IO, loading не перезаписывается', () => {
    const {document, restore, io} = setup()
    try {
        const p = makeImg(document, {'data-priority': ''})
        const e = makeImg(document, {loading: 'eager'})
        const l = makeImg(document, {loading: 'auto'})
        lazySrcset(quiet)
        assert.ok(p.getAttribute('srcset') && e.getAttribute('srcset'))
        assert.ok(!io().targets.has(p) && !io().targets.has(e))
        assert.equal(p.getAttribute('loading'), null)
        assert.equal(e.getAttribute('loading'), 'eager')
        assert.equal(l.getAttribute('loading'), 'auto')
    } finally { restore() }
})

test('rootMargin и preloadScreens', () => {
    const a = setup()
    try {
        lazySrcset({...quiet, rootMargin: '10px'})
        assert.equal(a.io().options.rootMargin, '10px')
        lazySrcset({...quiet, preloadScreens: 3})
        assert.equal(a.io().options.rootMargin, '300% 0px')
    } finally { a.restore() }
})

test('autoInit: при readyState=loading старт откладывается до DOMContentLoaded, destroy отменяет', () => {
    const {document, restore, io} = setup()
    try {
        document.readyState = 'loading'
        const img = makeImg(document)
        const c = lazySrcset({...quiet, autoInit: true})
        assert.equal(c.intersectionObserver, null)
        assert.equal(document.listenerCount('DOMContentLoaded'), 1)
        document.dispatch('DOMContentLoaded')
        assert.ok(io().targets.has(img))
        assert.ok(c.intersectionObserver)

        const c2 = lazySrcset({...quiet, autoInit: true})
        assert.equal(document.listenerCount('DOMContentLoaded'), 1)
        c2.destroy()
        assert.equal(document.listenerCount('DOMContentLoaded'), 0)
    } finally { restore() }
})

test('без IntersectionObserver грузит сразу и возвращает контроллер', () => {
    const {document, restore} = setup({withObservers: false})
    try {
        const img = makeImg(document)
        const c = lazySrcset(quiet)
        assert.equal(c.intersectionObserver, null)
        assert.ok(img.getAttribute('srcset'))
        assert.equal(typeof c.destroy, 'function')
    } finally { restore() }
})

test('смена data-srcset: refresh сбрасывает состояние и грузит заново', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document)
        const c = lazySrcset(quiet)
        io().intersect(img)
        img.onload()
        img.setAttribute('data-srcset', '/p/new.jpg')
        c.refresh()
        assert.equal(img.getAttribute('srcset'), null)
        assert.equal(img.getAttribute('src'), 'data:placeholder')
        assert.equal(img.getAttribute('data-lazy-state'), null)
        assert.ok(img.classList.contains('is-blur'))
        assert.ok(!img.classList.contains('is-loaded'))
        io().intersect(img)
        assert.match(img.getAttribute('srcset'), /new-320\.jpg/)
    } finally { restore() }
})

test('defaults не мутируются', () => {
    const {document, restore} = setup()
    try {
        makeImg(document)
        const opts = {...quiet, breakpoints: [640, 320]}
        lazySrcset(opts)
        assert.deepEqual(opts.breakpoints, [640, 320])
    } finally { restore() }
})

test('alreadyLoaded: SSR-priority картинка уже загружена до init, load не придёт', () => {
    const {document, restore, io} = setup()
    try {
        const ready = makeImg(document, {'data-priority': '', srcset: '/p/a-320.jpg 320w, /p/a-480.jpg 480w'})
        ready.complete = true
        ready.naturalWidth = 100
        lazySrcset({...quiet, breakpoints: [320, 480]})
        assert.equal(ready.getAttribute('data-lazy-state'), 'loaded')
        assert.ok(ready.classList.contains('is-loaded'))
        assert.ok(!ready.classList.contains('is-blur'))
        assert.equal(io().targets.size, 0)
    } finally { restore() }
})

test('упала до гидратации: complete и naturalWidth=0 запускает fallback, затем errorClass', () => {
    const {document, restore} = setup()
    try {
        const img = makeImg(document, {'data-priority': '', srcset: '/p/a-320.jpg 320w'})
        img.complete = true
        img.naturalWidth = 0
        lazySrcset({...quiet, breakpoints: [320]})
        assert.equal(img.getAttribute('srcset'), null)
        assert.equal(img.getAttribute('src'), '/p/a.jpg')
        assert.equal(img.getAttribute('data-lazy-state'), 'loading')
        img.onerror()
        assert.equal(img.getAttribute('data-lazy-state'), 'error')
        assert.ok(img.classList.contains('is-error'))
    } finally { restore() }
})

test('priority: blur не ставится, обычные картинки получают blur', () => {
    const {document, restore} = setup()
    try {
        const p = makeImg(document, {'data-priority': ''})
        const n = makeImg(document)
        lazySrcset(quiet)
        assert.ok(!p.classList.contains('is-blur'))
        assert.ok(n.classList.contains('is-blur'))
    } finally { restore() }
})

test('сброс не затирает src, который изменился снаружи (React)', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document)
        const c = lazySrcset(quiet)
        io().intersect(img)
        img.onload()
        img.setAttribute('src', 'data:new-placeholder')
        img.setAttribute('data-srcset', '/p/b.jpg')
        c.refresh()
        assert.equal(img.getAttribute('src'), 'data:new-placeholder')
    } finally { restore() }
})

test('placeholder (data: URI) с complete=true не считается загруженной картинкой: blur ставится', () => {
    const {document, restore} = setup()
    try {
        const img = makeImg(document)
        img.complete = true
        img.naturalWidth = 16
        const real = makeImg(document, {'data-priority': '', srcset: '/p/a-320.jpg 320w'})
        real.complete = true
        real.naturalWidth = 100
        const realNoPriority = makeImg(document, {srcset: '/p/a-320.jpg 320w'})
        realNoPriority.complete = true
        realNoPriority.naturalWidth = 100
        lazySrcset({...quiet, breakpoints: [320]})
        assert.ok(img.classList.contains('is-blur'))
        assert.ok(!real.classList.contains('is-blur'))
        assert.ok(!realNoPriority.classList.contains('is-blur'))
    } finally { restore() }
})

test('после reset старая загруженная картинка не считается готовой', () => {
    const {document, restore, io} = setup()
    try {
        const img = makeImg(document)
        const c = lazySrcset(quiet)
        io().intersect(img)
        img.complete = true
        img.naturalWidth = 100
        img.onload()
        img.setAttribute('data-srcset', '/p/b.jpg')
        c.refresh()
        assert.ok(img.classList.contains('is-blur'))
        assert.equal(img.getAttribute('srcset'), null)
    } finally { restore() }
})
