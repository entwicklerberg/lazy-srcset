const defaults = {
    breakpoints: [320, 480, 640, 768, 1024, 1280, 1440, 1920],

    selector: '.lazy-srcset',
    elements: null,
    containerSelector: '.srcset',
    root: null,
    rootMargin: null,
    preloadScreens: 2,
    threshold: 0,

    loadedClass: 'is-loaded',
    errorClass: 'is-error',
    loadingClass: 'is-loading',
    blurClass: 'is-blur',

    autoInit: false,
    warnings: true,

    decoding: 'async',
    loading: 'lazy',

    setAspectRatio: true,
    aspectRatio: '16 / 9',

    autoSizes: true,
    defaultSizes: '100vw',
    useResizeObserver: true
}

const STATE_ATTR = 'data-lazy-state'

// Подпись, с которой изображение было загружено (исходник + итоговый srcset)
const signatures = new WeakMap()
// Исходный placeholder из src, чтобы вернуть его при сбросе
const placeholders = new WeakMap()
// Значение src, которое записала сама библиотека (fallback на оригинал)
const writtenSrc = new WeakMap()

/**
 * Разбирает путь к картинке. Работает только с последним сегментом пути:
 * точки в каталогах и в домене не считаются расширением, dotfile не имеет расширения.
 * Хеш (#...) отбрасывается, query (?...) сохраняется как есть.
 */
export function parseImagePath(src) {
    const str = String(src ?? '')

    const hashIndex = str.indexOf('#')
    const noHash = hashIndex === -1 ? str : str.slice(0, hashIndex)

    const queryIndex = noHash.indexOf('?')
    const path = queryIndex === -1 ? noHash : noHash.slice(0, queryIndex)
    const query = queryIndex === -1 ? '' : noHash.slice(queryIndex)

    const slashIndex = path.lastIndexOf('/')
    const dir = path.slice(0, slashIndex + 1)
    const segment = path.slice(slashIndex + 1)

    const dotIndex = segment.lastIndexOf('.')

    // dotIndex <= 0: точки нет или это dotfile (.htaccess); конец на точке тоже не расширение
    if (dotIndex <= 0 || dotIndex === segment.length - 1) {
        return {basePath: path, extension: null, query}
    }

    return {
        basePath: dir + segment.slice(0, dotIndex),
        extension: segment.slice(dotIndex + 1),
        query
    }
}

/**
 * Строит srcset вида `base-320.ext 320w, ...`. Брейкпоинты фильтруются
 * (конечные положительные числа), дедуплицируются и сортируются по возрастанию.
 */
export function generateSrcset(src, breakpoints = defaults.breakpoints) {
    const {basePath, extension, query} = parseImagePath(src)

    if (!extension) return ''

    const widths = [...new Set(
        (Array.isArray(breakpoints) ? breakpoints : [])
            .map(Number)
            .filter((width) => Number.isFinite(width) && width > 0)
    )].sort((a, b) => a - b)

    return widths
        .map((width) => `${basePath}-${width}.${extension}${query} ${width}w`)
        .join(', ')
}

/**
 * Data URI с пустым SVG нужных пропорций. Чистая функция, безопасна для SSR.
 */
export function createPlaceholder(width = 16, height = 9) {
    const w = Number(width)
    const h = Number(height)
    const safeW = Number.isFinite(w) && w > 0 ? w : 16
    const safeH = Number.isFinite(h) && h > 0 ? h : 9

    return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${safeW} ${safeH}'%3E%3C/svg%3E`
}

function createNoopController() {
    return {
        intersectionObserver: null,
        resizeObserver: null,
        refresh() {},
        destroy() {}
    }
}

function isElement(value) {
    return typeof Element !== 'undefined' && value instanceof Element
}

export function lazySrcset(options = {}) {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return createNoopController()
    }

    const settings = {
        ...defaults,
        ...options
    }

    const controller = {
        intersectionObserver: null,
        resizeObserver: null,
        refresh() {},
        destroy() {}
    }

    let destroyed = false
    let started = false
    let domReadyListener = null

    // Все изображения, за которыми следит этот экземпляр
    const managed = new Set()
    const observedContainers = new Set()

    const warn = (...args) => {
        if (settings.warnings) console.warn(...args)
    }

    const collectImages = () => {
        const {elements} = settings

        if (elements) {
            const list = isElement(elements)
                ? [elements]
                : Array.from(elements)

            return list.filter(isElement)
        }

        return Array.from(document.querySelectorAll(settings.selector))
    }

    const getContainer = (img) =>
        (settings.containerSelector && img.closest(settings.containerSelector)) ||
        img.parentElement

    const isPriority = (img) =>
        img.getAttribute('loading') === 'eager' || img.hasAttribute('data-priority')

    const prepareImage = (img) => {
        placeholders.set(img, img.getAttribute('src'))

        if (!img.getAttribute('src')) {
            warn(
                '[lazySrcset] Attribute "src" is required and should contain a placeholder (for example a small SVG data URI).',
                img
            )
        }

        if (!img.dataset.srcset) {
            warn(
                '[lazySrcset] Attribute "data-srcset" is required and should contain the path of the ORIGINAL image.',
                img
            )
        }

        if (settings.decoding) {
            img.setAttribute('decoding', settings.decoding)
        }

        // Существующий loading никогда не перезаписываем; priority-картинки не делаем lazy
        if (settings.loading && !img.hasAttribute('loading') && !isPriority(img)) {
            img.setAttribute('loading', settings.loading)
        }

        if (settings.setAspectRatio && !img.style.aspectRatio) {
            const own = img.dataset.aspectRatio
            const hasSize = img.hasAttribute('width') && img.hasAttribute('height')

            if (own) {
                img.style.aspectRatio = own
            } else if (!hasSize) {
                img.style.aspectRatio = settings.aspectRatio
            }
        }

        // Priority-картинки (в т.ч. отрендеренные сервером с srcset) и уже загруженные не размываем
        // Placeholder (data: URI, LQIP) не считается загруженной картинкой: нужен настоящий исходник
        const hasRealSource =
            img.hasAttribute('srcset') ||
            (Boolean(img.dataset.srcset) && img.getAttribute('src') === img.dataset.srcset)
        const alreadyDone = hasRealSource && img.complete && img.naturalWidth > 0

        if (!img.hasAttribute('data-priority') && !alreadyDone) {
            img.classList.add(settings.blurClass)
        }
    }

    const measureSizes = (img, container) => {
        if (container) {
            const width = container.getBoundingClientRect().width

            if (width > 0) return `${Math.ceil(width)}px`
        }

        return settings.defaultSizes
    }

    const setImageSizes = (img) => {
        if (img.dataset.sizes) {
            img.sizes = img.dataset.sizes
            return
        }

        img.sizes = measureSizes(img, getContainer(img))
    }

    const loadImage = (img) => {
        if (img.getAttribute(STATE_ATTR)) return

        const original = img.dataset.srcset

        if (!original) return

        img.setAttribute(STATE_ATTR, 'loading')
        img.classList.add(settings.loadingClass)

        const srcset = generateSrcset(original, settings.breakpoints)
        let usedSrcset = Boolean(srcset)

        signatures.set(img, signatureOf(img))

        // Картинка уже загружена до гидратации (SSR с готовым srcset): load не придёт
        const alreadyLoaded =
            usedSrcset &&
            img.complete &&
            img.naturalWidth > 0 &&
            img.getAttribute('srcset') === srcset

        // Картинка упала до гидратации: error-события уже не будет
        const alreadyFailed =
            usedSrcset &&
            img.complete &&
            img.naturalWidth === 0 &&
            img.getAttribute('srcset') === srcset

        // Обработчики вешаем до установки srcset/src, чтобы не пропустить кэшированную загрузку
        img.onload = () => {
            img.classList.remove(settings.loadingClass)
            img.classList.remove(settings.blurClass)
            img.classList.add(settings.loadedClass)
            img.setAttribute(STATE_ATTR, 'loaded')
        }

        img.onerror = () => {
            if (usedSrcset) {
                // Первая ошибка: пробуем оригинал без srcset
                usedSrcset = false
                img.removeAttribute('srcset')
                img.removeAttribute('sizes')
                writtenSrc.set(img, original)
                img.src = original
                return
            }

            img.classList.remove(settings.loadingClass)
            img.classList.add(settings.errorClass)
            img.setAttribute(STATE_ATTR, 'error')
        }

        if (usedSrcset) {
            setImageSizes(img)
            img.srcset = srcset
        } else {
            // Расширения нет: srcset не построить, грузим оригинал
            writtenSrc.set(img, original)
            img.src = original
        }

        if (alreadyLoaded) img.onload()
        else if (alreadyFailed) img.onerror()
    }

    const signatureOf = (img) =>
        `${img.dataset.srcset || ''}|${generateSrcset(img.dataset.srcset, settings.breakpoints)}`

    /** Сбрасывает состояние, чтобы изображение можно было инициализировать заново. */
    const resetImage = (img) => {
        img.onload = null
        img.onerror = null
        img.removeAttribute('srcset')
        img.removeAttribute('sizes')
        img.removeAttribute(STATE_ATTR)
        img.classList.remove(
            settings.loadingClass,
            settings.loadedClass,
            settings.errorClass
        )
        signatures.delete(img)

        // src возвращаем только если его записала сама библиотека (fallback);
        // иначе актуальный src принадлежит разметке/React и не трогаем
        if (writtenSrc.has(img)) {
            const written = writtenSrc.get(img)
            writtenSrc.delete(img)

            if (img.getAttribute('src') === written) {
                const placeholder = placeholders.get(img)

                if (placeholder) img.setAttribute('src', placeholder)
                else img.removeAttribute('src')
            }
        }

        if (controller.intersectionObserver) {
            controller.intersectionObserver.unobserve(img)
        }
    }

    const updateSizes = (container) => {
        const width = container.getBoundingClientRect().width

        if (!(width > 0)) return

        managed.forEach((img) => {
            if (!img.getAttribute(STATE_ATTR)) return
            if (img.dataset.sizes) return
            if (getContainer(img) !== container) return

            img.sizes = `${Math.ceil(width)}px`
        })
    }

    const observeContainer = (img) => {
        if (!controller.resizeObserver) return

        const container = getContainer(img)

        if (container && !observedContainers.has(container)) {
            observedContainers.add(container)
            controller.resizeObserver.observe(container)
        }
    }

    const track = (img) => {
        const known = managed.has(img)

        managed.add(img)
        observeContainer(img)

        if (img.getAttribute(STATE_ATTR)) {
            // Уже обработана; если исходник или breakpoints изменились, сбрасываем и грузим заново
            if (signatures.get(img) === signatureOf(img)) {
                // Если React вернул src на placeholder, а оригинал туда писала библиотека, восстанавливаем
                const written = writtenSrc.get(img)

                if (written && img.getAttribute('src') !== written) {
                    img.setAttribute('src', written)
                }

                return
            }

            resetImage(img)
        } else if (known) {
            // Уже подготовлена и ждёт появления в зоне видимости
            return
        }

        prepareImage(img)

        if (isPriority(img) || !controller.intersectionObserver) {
            loadImage(img)
            return
        }

        controller.intersectionObserver.observe(img)
    }

    /** Убирает из наблюдения элементы, которых уже нет в документе. */
    const prune = () => {
        managed.forEach((img) => {
            if (img.isConnected) return

            if (controller.intersectionObserver) {
                controller.intersectionObserver.unobserve(img)
            }

            managed.delete(img)
        })

        const needed = new Set()
        managed.forEach((img) => {
            const container = getContainer(img)
            if (container) needed.add(container)
        })

        observedContainers.forEach((container) => {
            if (needed.has(container)) return

            if (controller.resizeObserver) {
                controller.resizeObserver.unobserve(container)
            }

            observedContainers.delete(container)
        })
    }

    const start = () => {
        if (destroyed || started) return
        started = true

        if (
            settings.autoSizes &&
            settings.useResizeObserver &&
            typeof ResizeObserver !== 'undefined'
        ) {
            controller.resizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    updateSizes(entry.target)
                }
            })
        }

        if (typeof IntersectionObserver !== 'undefined') {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return

                    loadImage(entry.target)
                    observer.unobserve(entry.target)
                })
            }, {
                root: settings.root,
                rootMargin:
                    settings.rootMargin ?? `${settings.preloadScreens * 100}% 0px`,
                threshold: settings.threshold
            })

            controller.intersectionObserver = observer
        }

        collectImages().forEach(track)
    }

    controller.refresh = () => {
        if (destroyed || !started) return

        prune()
        collectImages().forEach(track)
    }

    controller.destroy = () => {
        destroyed = true

        if (domReadyListener) {
            document.removeEventListener('DOMContentLoaded', domReadyListener)
            domReadyListener = null
        }

        if (controller.intersectionObserver) {
            controller.intersectionObserver.disconnect()
        }

        if (controller.resizeObserver) {
            controller.resizeObserver.disconnect()
        }

        managed.clear()
        observedContainers.clear()
    }

    if (settings.autoInit && document.readyState === 'loading') {
        domReadyListener = () => {
            domReadyListener = null
            start()
        }

        document.addEventListener('DOMContentLoaded', domReadyListener, {once: true})
    } else {
        start()
    }

    return controller
}
