import test from 'node:test'
import assert from 'node:assert/strict'
import {lazySrcset, parseImagePath, generateSrcset, createPlaceholder} from '../src/index.js'

test('parseImagePath: обычный путь с query', () => {
    assert.deepEqual(parseImagePath('/img/car.jpg?v=1'), {
        basePath: '/img/car', extension: 'jpg', query: '?v=1'
    })
})

test('parseImagePath: URL без расширения', () => {
    const r = parseImagePath('https://cdn.example.com/photo')
    assert.equal(r.extension, null)
    assert.equal(r.basePath, 'https://cdn.example.com/photo')
})

test('parseImagePath: точки в каталоге', () => {
    const r = parseImagePath('/img.v2/photo')
    assert.equal(r.extension, null)
    assert.equal(parseImagePath('/img.v2/photo.webp').basePath, '/img.v2/photo')
})

test('parseImagePath: несколько ? и #hash', () => {
    const r = parseImagePath('/a/b.png?x=1?y=2#frag')
    assert.equal(r.extension, 'png')
    assert.equal(r.query, '?x=1?y=2')
})

test('parseImagePath: dotfile не расширение', () => {
    assert.equal(parseImagePath('/a/.hidden').extension, null)
})

test('generateSrcset: фильтр, дедуп, сортировка', () => {
    const s = generateSrcset('/p/a.jpg', [640, 320, 320, -1, 0, NaN, Infinity, '480'])
    assert.equal(s, '/p/a-320.jpg 320w, /p/a-480.jpg 480w, /p/a-640.jpg 640w')
})

test('generateSrcset: без расширения пустая строка', () => {
    assert.equal(generateSrcset('https://cdn.example.com/photo', [320]), '')
})

test('createPlaceholder: формат', () => {
    assert.equal(
        createPlaceholder(),
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E"
    )
    assert.match(createPlaceholder(4, 3), /viewBox='0 0 4 3'/)
    assert.match(createPlaceholder(-1, 'x'), /viewBox='0 0 16 9'/)
})

test('SSR: lazySrcset без window возвращает no-op контроллер', () => {
    const c = lazySrcset({selector: '.x'})
    assert.equal(c.intersectionObserver, null)
    assert.equal(c.resizeObserver, null)
    assert.doesNotThrow(() => {
        c.refresh()
        c.destroy()
    })
})
