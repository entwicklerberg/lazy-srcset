import type {ForwardRefExoticComponent, ImgHTMLAttributes, RefAttributes} from 'react'
import type {LazySrcsetOptions} from './index.js'

export type {LazySrcsetOptions, LazySrcsetController} from './index.js'

export interface LazySrcsetImageProps
    extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'placeholder' | 'alt'> {
    /** Путь к ОРИГИНАЛЬНОМУ изображению (попадает в data-srcset). */
    src: string
    alt?: string
    width?: number | string
    height?: number | string
    /** Например '16 / 9'. */
    aspectRatio?: string
    /** Значение для data-sizes. */
    sizes?: string
    /** Грузить сразу: loading="eager", fetchPriority="high". */
    priority?: boolean
    /** Placeholder для src (по умолчанию SVG из createPlaceholder). */
    placeholder?: string
    lazyOptions?: Omit<LazySrcsetOptions, 'elements' | 'selector'>
}

export const LazySrcsetImage: ForwardRefExoticComponent<
    LazySrcsetImageProps & RefAttributes<HTMLImageElement>
>

export function useLazySrcset<T extends HTMLImageElement = HTMLImageElement>(
    options?: LazySrcsetOptions,
    /** Ключ исходника (например значение data-srcset): при смене картинка перезагружается. */
    source?: string
): (node: T | null) => void
