import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToString} from 'react-dom/server'
import {LazySrcsetImage} from '../src/react.js'
import {createPlaceholder, generateSrcset} from '../src/index.js'

const render = (props) => renderToString(createElement(LazySrcsetImage, props))

test('рендерит data-srcset, класс и placeholder', () => {
    const html = render({src: '/img/car.jpg', alt: 'Car', width: 800, height: 450, className: 'rounded'})
    assert.match(html, /data-srcset="\/img\/car\.jpg"/)
    assert.match(html, /class="lazy-srcset rounded"/)
    assert.ok(html.includes('data:image/svg+xml'))
    assert.ok(!html.includes('loading="eager"'))
})

test('priority даёт eager и data-priority', () => {
    const html = render({src: '/img/car.jpg', priority: true})
    assert.match(html, /loading="eager"/)
    assert.match(html, /data-priority/)
    assert.match(html, /fetchPriority="high"|fetchpriority="high"/i)
    // srcset и sizes прямо в SSR-разметке, src = оригинал
    assert.match(html, /src="\/img\/car\.jpg"/)
    assert.ok(html.includes('/img/car-320.jpg 320w'))
    assert.match(html, /sizes="100vw"/)
    assert.ok(!html.includes('data:image/svg+xml'))
})

test('noscript содержит srcset с breakpoints из lazyOptions', () => {
    const html = render({src: '/img/car.jpg', lazyOptions: {breakpoints: [320, 640]}})
    assert.match(html, /<noscript>/)
    assert.ok(html.includes('/img/car-320.jpg 320w, /img/car-640.jpg 640w'))
})

test('aspectRatio даёт placeholder нужных пропорций и data-aspect-ratio', () => {
    const html = render({src: '/img/car.jpg', aspectRatio: '4 / 3'})
    assert.ok(html.includes('viewBox=&#x27;0 0 4 3&#x27;'))
    assert.match(html, /data-aspect-ratio="4 \/ 3"/)
})

test('react.js не реэкспортирует хелперы ядра', async () => {
    const mod = await import('../src/react.js')
    assert.equal(mod.createPlaceholder, undefined)
    assert.equal(mod.generateSrcset, undefined)
    assert.equal(typeof createPlaceholder, 'function')
    assert.equal(generateSrcset('/a.jpg', [100]), '/a-100.jpg 100w')
})
