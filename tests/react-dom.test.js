import test from 'node:test'
import assert from 'node:assert/strict'
import {installFakeDom, MockIntersectionObserver as IO, MockResizeObserver as RO} from './helpers/fake-dom.js'

const env = installFakeDom()
globalThis.IS_REACT_ACT_ENVIRONMENT = true

// react-dom определяет DOM при импорте, поэтому импорт строго после установки глобалов
const React = await import('react')
const {createRoot} = await import('react-dom/client')
const {LazySrcsetImage} = await import('../src/react.js')
const {createElement: h, act, StrictMode} = React

const quiet = {warnings: false}

async function mount(element) {
    const container = env.document.createElement('div')
    env.document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => root.render(element))
    return {container, root}
}

const findImg = (container) => container.querySelectorAll('img').find((i) => i.hasAttribute('data-srcset'))
const liveIO = () => IO.instances.filter((o) => !o.disconnected)

test.after(() => env.restore())

test('монтирование: img получает data-srcset и наблюдается IO', async () => {
    const {container, root} = await mount(h(LazySrcsetImage, {src: '/p/a.jpg', lazyOptions: quiet}))
    const img = findImg(container)
    assert.equal(img.getAttribute('data-srcset'), '/p/a.jpg')
    assert.ok(liveIO().at(-1).targets.has(img))
    await act(async () => root.unmount())
    assert.equal(liveIO().length, 0)
})

test('смена src обновляет загруженную картинку', async () => {
    const {container, root} = await mount(h(LazySrcsetImage, {src: '/p/a.jpg', lazyOptions: quiet}))
    const img = findImg(container)
    const io = liveIO().at(-1)
    await act(async () => io.intersect(img))
    img.onload()
    assert.equal(img.getAttribute('data-lazy-state'), 'loaded')

    await act(async () => root.render(h(LazySrcsetImage, {src: '/p/b.jpg', lazyOptions: quiet})))
    assert.equal(img.getAttribute('data-srcset'), '/p/b.jpg')
    assert.equal(img.getAttribute('data-lazy-state'), null)
    assert.equal(img.getAttribute('srcset'), null)
    assert.ok(liveIO().at(-1).targets.has(img))
    await act(async () => liveIO().at(-1).intersect(img))
    assert.match(img.getAttribute('srcset'), /b-320\.jpg/)
    await act(async () => root.unmount())
})

test('смена breakpoints пересоздаёт контроллер и перезагружает картинку', async () => {
    const {container, root} = await mount(h(LazySrcsetImage, {src: '/p/a.jpg', lazyOptions: {...quiet, breakpoints: [320]}}))
    const img = findImg(container)
    await act(async () => liveIO().at(-1).intersect(img))
    assert.equal(img.getAttribute('srcset'), '/p/a-320.jpg 320w')
    await act(async () => root.render(h(LazySrcsetImage, {src: '/p/a.jpg', lazyOptions: {...quiet, breakpoints: [640]}})))
    await act(async () => liveIO().at(-1).intersect(img))
    assert.equal(img.getAttribute('srcset'), '/p/a-640.jpg 640w')
    await act(async () => root.unmount())
})

test('StrictMode: mount/unmount/mount не оставляет висящих observer-ов и не грузит дважды', async () => {
    const {container, root} = await mount(
        h(StrictMode, null, h(LazySrcsetImage, {src: '/p/a.jpg', lazyOptions: quiet}))
    )
    const img = findImg(container)
    assert.equal(liveIO().length, 1)
    assert.ok(liveIO()[0].targets.has(img))
    await act(async () => liveIO()[0].intersect(img))
    assert.equal(img.getAttribute('data-lazy-state'), 'loading')
    await act(async () => root.unmount())
    assert.equal(liveIO().length, 0)
})

test('условный рендер: контроллер создаётся при появлении узла и пересоздаётся при смене key', async () => {
    const {container, root} = await mount(h('div', null, h(LazySrcsetImage, {key: 'a', src: '/p/a.jpg', lazyOptions: quiet})))
    assert.equal(liveIO().length, 1)
    await act(async () => root.render(h('div', null, h(LazySrcsetImage, {key: 'b', src: '/p/b.jpg', lazyOptions: quiet}))))
    assert.equal(liveIO().length, 1)
    const img = findImg(container)
    assert.equal(img.getAttribute('data-srcset'), '/p/b.jpg')
    assert.ok(liveIO()[0].targets.has(img))
    await act(async () => root.unmount())
})

test('forwardRef получает img', async () => {
    const ref = React.createRef()
    const {container, root} = await mount(h(LazySrcsetImage, {src: '/p/a.jpg', ref, lazyOptions: quiet}))
    assert.equal(ref.current, findImg(container))
    await act(async () => root.unmount())
})

test('useLazySrcset(options, source): смена source перезагружает картинку', async () => {
    const {useLazySrcset} = await import('../src/react.js')
    function Plain({source}) {
        const ref = useLazySrcset(quiet, source)
        return h('img', {ref, className: 'lazy-srcset', src: 'data:ph', 'data-srcset': source})
    }
    const {container, root} = await mount(h(Plain, {source: '/p/a.jpg'}))
    const img = container.querySelectorAll('img')[0]
    await act(async () => liveIO().at(-1).intersect(img))
    img.onload()
    await act(async () => root.render(h(Plain, {source: '/p/b.jpg'})))
    assert.equal(img.getAttribute('srcset'), null)
    assert.equal(img.getAttribute('data-lazy-state'), null)
    await act(async () => liveIO().at(-1).intersect(img))
    assert.match(img.getAttribute('srcset'), /b-320\.jpg/)
    await act(async () => root.unmount())
})

test('priority: смена src обновляет srcset и src без возврата старого значения', async () => {
    const {container, root} = await mount(h(LazySrcsetImage, {src: '/p/a.jpg', priority: true, lazyOptions: quiet}))
    const img = findImg(container)
    assert.equal(img.getAttribute('data-lazy-state'), 'loading')
    img.onload()
    await act(async () => root.render(h(LazySrcsetImage, {src: '/p/b.jpg', priority: true, lazyOptions: quiet})))
    assert.equal(img.getAttribute('src'), '/p/b.jpg')
    assert.match(img.getAttribute('srcset'), /b-320\.jpg/)
    assert.doesNotMatch(img.getAttribute('srcset'), /a-320/)
    assert.equal(img.getAttribute('data-lazy-state'), 'loading')
    await act(async () => root.unmount())
})

async function hydrateCase(props) {
    const {renderToString} = await import('react-dom/server')
    const {hydrateRoot} = await import('react-dom/client')
    const html = renderToString(h(LazySrcsetImage, props))
    const container = env.document.createElement('div')
    env.document.body.appendChild(container)
    container.innerHTML = html
    const before = findImg(container)

    const problems = []
    const origError = console.error
    console.error = (...a) => problems.push(a.join(' '))
    let root
    try {
        await act(async () => {
            root = hydrateRoot(container, h(LazySrcsetImage, props), {onRecoverableError: (e) => problems.push(String(e))})
        })
    } finally {
        console.error = origError
    }
    return {container, root, before, problems}
}

test('hydrateRoot на выводе renderToString: обычная картинка без расхождений', async () => {
    const {container, root, before, problems} = await hydrateCase({src: '/p/a.jpg', width: 800, height: 450, lazyOptions: quiet})
    assert.deepEqual(problems, [])
    assert.equal(findImg(container), before)
    assert.ok(liveIO().at(-1).targets.has(before))
    await act(async () => root.unmount())
})

test('hydrateRoot на выводе renderToString: priority без расхождений, грузится сразу', async () => {
    const {container, root, before, problems} = await hydrateCase({src: '/p/a.jpg', priority: true, lazyOptions: quiet})
    assert.deepEqual(problems, [])
    assert.equal(findImg(container), before)
    assert.equal(before.getAttribute('data-lazy-state'), 'loading')
    assert.ok(!before.classList.contains('is-blur'))
    await act(async () => root.unmount())
})

test('определение поддержки fetchPriority по версии React', async () => {
    const {_supportsFetchPriorityProp: f} = await import('../src/react.js')
    assert.equal(f('19.0.0'), true)
    assert.equal(f('18.3.1'), false)
    assert.equal(f('0.0.0-experimental-abc-20240101'), true)
    assert.equal(f('19.1.0-canary-abc'), true)
    assert.equal(f('17.0.2'), false)
})

test('URL без расширения: перерисовка с новым placeholder не затирает оригинал в src', async () => {
    const props = (placeholder) => ({src: 'https://cdn.example.com/photo', placeholder, lazyOptions: quiet})
    const {container, root} = await mount(h(LazySrcsetImage, props('data:ph-a')))
    const img = findImg(container)
    await act(async () => liveIO().at(-1).intersect(img))
    img.onload()
    assert.equal(img.getAttribute('src'), 'https://cdn.example.com/photo')
    await act(async () => root.render(h(LazySrcsetImage, props('data:ph-b'))))
    assert.equal(img.getAttribute('src'), 'https://cdn.example.com/photo')
    assert.equal(img.getAttribute('data-lazy-state'), 'loaded')
    await act(async () => root.unmount())
})

test('fallback после ошибки: перерисовка с другим width не затирает оригинал', async () => {
    const {container, root} = await mount(h(LazySrcsetImage, {src: '/p/a.jpg', width: 100, height: 50, lazyOptions: quiet}))
    const img = findImg(container)
    await act(async () => liveIO().at(-1).intersect(img))
    img.onerror()
    assert.equal(img.getAttribute('src'), '/p/a.jpg')
    await act(async () => root.render(h(LazySrcsetImage, {src: '/p/a.jpg', width: 200, height: 50, lazyOptions: quiet})))
    assert.equal(img.getAttribute('src'), '/p/a.jpg')
    await act(async () => root.unmount())
})
