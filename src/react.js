'use client'

import {createElement, forwardRef, Fragment, useCallback, useEffect, useRef, useState, version} from 'react'
import {lazySrcset, createPlaceholder, generateSrcset} from './index.js'

/** React 19+ понимает проп fetchPriority; для 0.0.0-experimental/canary считаем что да. */
export function _supportsFetchPriorityProp(reactVersion) {
    const str = String(reactVersion)
    const major = parseInt(str, 10)

    if (Number.isFinite(major) && major >= 19) return true

    return /experimental|canary/.test(str)
}

const supportsFetchPriorityProp = _supportsFetchPriorityProp(version)

function isDomNode(value) {
    return value !== null && typeof value === 'object' && typeof value.nodeType === 'number'
}

/**
 * Стабильный ключ опций: JSON без DOM-узлов (root и elements сравниваются отдельно).
 */
function optionsKey(options) {
    try {
        return JSON.stringify(options ?? {}, (key, value) => {
            if (key === 'root' || key === 'elements' || isDomNode(value)) return undefined
            return value
        })
    } catch {
        return ''
    }
}

/**
 * Внутренний хук: callback-ref + контроллер. После каждого рендера вызывает controller.refresh().
 */
function useController(options) {
    const [node, setNode] = useState(null)
    const controllerRef = useRef(null)
    const key = optionsKey(options)
    const root = options ? options.root : undefined

    useEffect(() => {
        if (!node) return undefined

        const controller = lazySrcset({...options, elements: node})

        controllerRef.current = controller

        return () => {
            controller.destroy()
            controllerRef.current = null
        }
        // options учтены через key и root
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [node, key, root])

    // После каждого рендера: подхватываем смену источника и восстанавливаем src,
    // если React перезаписал его placeholder-ом (refresh дешёвый: один элемент)
    useEffect(() => {
        if (controllerRef.current) controllerRef.current.refresh()
    })

    return setNode
}

/**
 * Хук: возвращает callback-ref для <img>. Второй аргумент `source` — ключ исходника
 * (обычно значение data-srcset): при его смене вызывается controller.refresh(). Контроллер lazySrcset создаётся при появлении
 * узла и пересоздаётся при смене узла или опций; на unmount вызывается destroy.
 * Безопасен для React StrictMode (двойной эффект).
 */
// eslint-disable-next-line no-unused-vars
export function useLazySrcset(options, source) {
    // source нужен для явности вызова: refresh выполняется после каждого рендера,
    // поэтому смена source (рендер с новым data-srcset) подхватывается автоматически
    return useController(options)
}

function parseAspectRatio(value) {
    if (typeof value !== 'string') return null

    const match = value.match(/^\s*(\d+(?:\.\d+)?)\s*[/:]\s*(\d+(?:\.\d+)?)\s*$/)

    return match ? [Number(match[1]), Number(match[2])] : null
}

function resolvePlaceholder(placeholder, aspectRatio, width, height) {
    if (placeholder) return placeholder

    const ratio = parseAspectRatio(aspectRatio)

    if (ratio) return createPlaceholder(ratio[0], ratio[1])

    return createPlaceholder(width, height)
}

/**
 * Изображение с ленивой загрузкой. `src` это путь к ОРИГИНАЛУ (уходит в data-srcset),
 * в настоящий src кладётся placeholder. Рядом рендерится <noscript> для работы без JS.
 */
export const LazySrcsetImage = forwardRef(function LazySrcsetImage(props, forwardedRef) {
    const {
        src,
        alt = '',
        width,
        height,
        aspectRatio,
        sizes,
        priority = false,
        placeholder,
        className,
        lazyOptions,
        style,
        ...rest
    } = props

    const attachLazy = useController(lazyOptions)

    const setRef = useCallback((node) => {
        attachLazy(node)

        if (typeof forwardedRef === 'function') {
            forwardedRef(node)
        } else if (forwardedRef) {
            forwardedRef.current = node
        }
    }, [forwardedRef, attachLazy])

    const classes = ['lazy-srcset', className].filter(Boolean).join(' ')

    const imgProps = {
        ...rest,
        ref: setRef,
        src: resolvePlaceholder(placeholder, aspectRatio, width, height),
        'data-srcset': src,
        alt,
        width,
        height,
        className: classes
    }

    if (sizes) imgProps['data-sizes'] = sizes

    if (aspectRatio) {
        imgProps['data-aspect-ratio'] = aspectRatio
        imgProps.style = {aspectRatio, ...style}
    } else if (style) {
        imgProps.style = style
    }

    const breakpoints = lazyOptions && lazyOptions.breakpoints
    const srcSet = generateSrcset(src, breakpoints)
    const fallbackSizes = sizes || (lazyOptions && lazyOptions.defaultSizes) || '100vw'

    if (priority) {
        // LCP: srcset и sizes прямо в SSR-разметке, чтобы браузер начал загрузку без JS
        imgProps.src = src
        if (srcSet) imgProps.srcSet = srcSet
        imgProps.sizes = fallbackSizes
        imgProps.loading = 'eager'
        imgProps['data-priority'] = ''

        if (supportsFetchPriorityProp) imgProps.fetchPriority = 'high'
        else imgProps.fetchpriority = 'high'

        return createElement('img', imgProps)
    }

    const noscriptProps = {
        src,
        alt,
        width,
        height,
        sizes: fallbackSizes,
        loading: 'lazy'
    }

    if (srcSet) noscriptProps.srcSet = srcSet

    return createElement(
        Fragment,
        null,
        createElement('img', imgProps),
        createElement('noscript', null, createElement('img', noscriptProps))
    )
})
