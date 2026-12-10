export interface LazySrcsetOptions {
    breakpoints?: number[]

    selector?: string
    elements?: Element | NodeListOf<Element> | Element[] | null
    containerSelector?: string
    root?: Element | Document | null
    rootMargin?: string | null
    preloadScreens?: number
    threshold?: number | number[]

    loadedClass?: string
    errorClass?: string
    loadingClass?: string
    blurClass?: string

    autoInit?: boolean
    warnings?: boolean

    decoding?: string | null
    loading?: string | null

    setAspectRatio?: boolean
    aspectRatio?: string

    autoSizes?: boolean
    defaultSizes?: string
    useResizeObserver?: boolean
}

export interface LazySrcsetController {
    intersectionObserver: IntersectionObserver | null
    resizeObserver: ResizeObserver | null
    /** Повторно собирает элементы и начинает следить за новыми. */
    refresh(): void
    /** Отключает наблюдатели и слушатели. */
    destroy(): void
}

export interface ParsedImagePath {
    basePath: string
    extension: string | null
    query: string
}

export function lazySrcset(options?: LazySrcsetOptions): LazySrcsetController
export function parseImagePath(src: string): ParsedImagePath
export function generateSrcset(src: string, breakpoints?: number[]): string
export function createPlaceholder(width?: number | string, height?: number | string): string
