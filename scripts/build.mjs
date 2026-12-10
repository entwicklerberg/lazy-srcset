import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {minify} from 'terser'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = (name) => path.join(root, 'src', name)
const dist = (name) => path.join(root, 'dist', name)

await mkdir(path.join(root, 'dist'), {recursive: true})

async function build(input, output, transform = (code) => code, banner = '') {
    const code = transform(await readFile(src(input), 'utf8'))
    const result = await minify(code, {module: true, compress: true, mangle: true})

    if (!result.code) throw new Error(`terser returned empty output for ${input}`)

    await writeFile(dist(output), banner + result.code, 'utf8')
}

await build('index.js', 'lazy-srcset.min.js')

await build(
    'react.js',
    'lazy-srcset.react.min.js',
    (code) => {
        if (!code.includes(`'./index.js'`)) {
            throw new Error(`react.js: import './index.js' not found`)
        }
        return code.replace(`'./index.js'`, `'./lazy-srcset.min.js'`)
    },
    // terser отбрасывает неизвестные директивы, возвращаем 'use client' вручную
    `'use client';`
)

const react = await readFile(dist('lazy-srcset.react.min.js'), 'utf8')

if (!react.startsWith(`'use client';`)) {
    throw new Error(`'use client' directive is missing in the react bundle`)
}

await copyFile(src('index.d.ts'), dist('index.d.ts'))
await copyFile(src('react.d.ts'), dist('react.d.ts'))

console.log('Build done: dist/lazy-srcset.min.js, dist/lazy-srcset.react.min.js, d.ts')
