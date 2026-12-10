# lazy-srcset

Zero-configuration responsive image optimization for modern websites.

Provide only the original image path and let the library automatically:

* Generate a responsive `srcset`
* Calculate the optimal `sizes` attribute
* Apply native `loading="lazy"`
* Apply native `decoding="async"`
* Prevent layout shifts (CLS) using `aspect-ratio`
* Load images using `IntersectionObserver`
* Optimize image delivery for Core Web Vitals

---

## Why lazy-srcset?

| Device           | Traditional Image | lazy-srcset     |
| ---------------- | ----------------- | --------------- |
| Mobile (390px)   | 1920px / 450 KB   | 480px / 35 KB   |
| Tablet (768px)   | 1920px / 450 KB   | 768px / 90 KB   |
| Desktop (1440px) | 1920px / 450 KB   | 1440px / 250 KB |

Benefits:

* Smaller image downloads
* Faster page rendering
* Better Lighthouse scores
* Reduced mobile bandwidth usage
* Improved Core Web Vitals
* Reduced CLS (Cumulative Layout Shift)

---

## Features

* 🚀 Automatic lazy loading
* 📱 Automatic responsive image generation
* 🖼️ `createPlaceholder()` helper for SVG placeholders
* ⚡ Automatic `sizes` calculation
* 🎨 Blur-up placeholder support
* 📏 CLS prevention using `aspect-ratio`
* ⚙️ Dependency-free
* 🌍 Framework agnostic

Works with:

* Vanilla JavaScript
* WordPress
* Static websites
* Custom CMS
* React and Next.js (App Router, SSR-safe), see [React](#react) and [Next.js](#nextjs-app-router)

> **Note**
>
> Vue, Nuxt and other framework integrations are currently being tested and are considered experimental in this release.

---

## Installation

```bash
npm install lazy-srcset
```

---

## Basic Usage

### JavaScript

```javascript
import { lazySrcset } from 'lazy-srcset'

lazySrcset()
```

### HTML

Put a placeholder in `src` (a tiny SVG data URI is enough, see `createPlaceholder()`) and the path of the **original** image in `data-srcset`.

```html
<img
        class="lazy-srcset"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E"
        data-srcset="/images/porsche911/porsche911.jpg"
        alt="Porsche 911"
/>
```

That's it.

The library automatically:

* Generates `srcset`
* Calculates `sizes`
* Applies lazy loading
* Applies async decoding
* Prevents CLS
* Loads the image before it enters the viewport

You provide only the placeholder in `src` and the original path in `data-srcset`; `srcset` and `sizes` are generated for you.

---

## How It Works

1. Add the original image path in `data-srcset` and a placeholder in `src`.

```html
<img
        class="lazy-srcset"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E"
        data-srcset="/images/porsche911/porsche911.jpg"
        alt="Porsche 911"
/>
```

2. Generate resized image versions using the naming convention:

```text
image-320.jpg
image-480.jpg
image-640.jpg
image-768.jpg
image-1024.jpg
image-1280.jpg
image-1440.jpg
image-1920.jpg
```

3. The library automatically:

* Detects the image format
* Generates a responsive `srcset`
* Calculates the optimal `sizes`
* Loads images before they enter the viewport

4. The browser automatically downloads the most appropriate image size for the current device.

---

## Image Preparation

Create resized image versions using the following pattern:

```text
/path/to/image-{breakpoint}.{extension}
```

All image files should be stored in the same directory.

Example:

```text
/images/porsche911/

porsche911.jpg
porsche911-320.jpg
porsche911-480.jpg
porsche911-640.jpg
porsche911-768.jpg
porsche911-1024.jpg
porsche911-1280.jpg
porsche911-1440.jpg
porsche911-1920.jpg
```

WebP example:

```text
/images/porsche911/

porsche911.webp
porsche911-320.webp
porsche911-480.webp
porsche911-640.webp
porsche911-768.webp
porsche911-1024.webp
porsche911-1280.webp
porsche911-1440.webp
porsche911-1920.webp
```

AVIF example:

```text
/images/porsche911/

porsche911.avif
porsche911-320.avif
porsche911-480.avif
porsche911-640.avif
porsche911-768.avif
porsche911-1024.avif
porsche911-1280.avif
porsche911-1440.avif
porsche911-1920.avif
```

---

## Default Breakpoints

```javascript
[
	320,
	480,
	640,
	768,
	1024,
	1280,
	1440,
	1920
]
```

| Name     | Width | Typical Device                        |
| -------- | ----- | ------------------------------------- |
| minimum  | 320w  | Small mobile phones                   |
| improved | 480w  | Standard mobile phones                |
| normal   | 640w  | Large mobile phones                   |
| middle   | 768w  | Tablets (portrait)                    |
| good     | 1024w | Tablets (landscape) and small laptops |
| super    | 1280w | Laptops and medium screens            |
| maximum  | 1440w | Large laptops and desktop monitors    |
| full     | 1920w | Full HD desktop displays              |

---

## Supported Formats

The library automatically detects the file format from the `data-srcset` attribute.

Supported formats:

* JPG
* JPEG
* WebP
* AVIF
* PNG

Example:

```html
<img
        class="lazy-srcset"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E"
        data-srcset="/images/porsche911/photo.jpg"
        alt="photo"
/>

<img
        class="lazy-srcset"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E"
        data-srcset="/images/banner/banner.jpg"
        alt="banner"
/>

<img
        class="lazy-srcset"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E"
        data-srcset="/images/hero/hero.avif"
        alt="hero"
/>
```

Each image can use its own format.

No additional configuration is required.

---

## Configuration

```javascript
import { lazySrcset } from 'lazy-srcset'

lazySrcset({
	preloadScreens: 2,
	aspectRatio: '16 / 9'
})
```

### Options

```javascript
lazySrcset({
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
})
```

| Option            | Type                          | Default                               | Description |
| ----------------- | ----------------------------- | ------------------------------------- | ----------- |
| breakpoints       | number[]                      | [320,480,640,768,1024,1280,1440,1920] | Widths used for `srcset`. Invalid values are dropped, duplicates removed, result sorted ascending. |
| selector          | string                        | .lazy-srcset                          | CSS selector used to find images. |
| elements          | Element, NodeList or Array    | null                                  | Use these images instead of `selector`. |
| containerSelector | string                        | .srcset                               | Closest container used to measure `sizes` (falls back to the parent element). |
| root              | Element, null                 | null                                  | Custom IntersectionObserver root. |
| rootMargin        | string, null                  | null                                  | Overrides the computed `${preloadScreens * 100}% 0px`. |
| preloadScreens    | number                        | 2                                     | Viewport heights before the image enters the screen when loading begins. |
| threshold         | number                        | 0                                     | IntersectionObserver threshold. |
| loadedClass       | string                        | is-loaded                             | Applied after successful loading. |
| errorClass        | string                        | is-error                              | Applied when loading fails (after the fallback to the original also failed). |
| loadingClass      | string                        | is-loading                            | Applied while the image is loading. |
| blurClass         | string                        | is-blur                               | Applied before loading, removed on load. |
| autoInit          | boolean                       | false                                 | If true and the document is still loading, start on `DOMContentLoaded`. |
| warnings          | boolean                       | true                                  | Print `console.warn` for missing `src` / `data-srcset`. |
| decoding          | string                        | async                                 | Native decoding attribute. |
| loading           | string                        | lazy                                  | Native loading attribute. An existing `loading` attribute is never overwritten. |
| setAspectRatio    | boolean                       | true                                  | Apply CSS `aspect-ratio`. |
| aspectRatio       | string                        | 16 / 9                                | Aspect ratio when `setAspectRatio` is enabled. |
| autoSizes         | boolean                       | true                                  | Calculate `sizes` from the container width. |
| defaultSizes      | string                        | 100vw                                 | Fallback `sizes` value. |
| useResizeObserver | boolean                       | true                                  | Update `sizes` when the container width changes (rotation, resize). |

### Controller

`lazySrcset()` always returns a controller (also on the server, where it is a no-op):

```javascript
const controller = lazySrcset()

controller.intersectionObserver // IntersectionObserver | null
controller.resizeObserver       // ResizeObserver | null
controller.refresh()            // collect elements again and observe the new ones
controller.destroy()            // disconnect observers and remove listeners
```

Calling `lazySrcset()` twice is safe: images that already have a `data-lazy-state` are skipped.

### Data attributes

| Attribute             | Description |
| --------------------- | ----------- |
| `data-srcset`         | Path of the ORIGINAL image (required). |
| `data-sizes`          | Fixed `sizes` value; the library never overrides it. |
| `data-aspect-ratio`   | Per-image aspect ratio, overrides the option. |
| `data-priority`       | Load immediately (LCP image). Same for `loading="eager"`. |
| `data-lazy-state`     | Set by the library: `loading`, `loaded` or `error`. |

The `aspect-ratio` is not set automatically when the image has both `width` and `height` attributes or already has an inline `aspect-ratio`.

### Container `.srcset`

`sizes` is calculated from the width of the closest `.srcset` container (or the parent element). All lazy images inside an observed container are updated when it is resized.

```html
<div class="srcset">
  <img class="lazy-srcset" src="..." data-srcset="/images/hero/hero.jpg" alt="Hero" />
</div>
```

### Error fallback

On the first error after `srcset` was used, the library drops `srcset`/`sizes` and loads the original `data-srcset` path. Only if that fails too, `errorClass` is added. If `srcset` cannot be generated (the path has no extension), the original is loaded directly.

### createPlaceholder

```javascript
import { createPlaceholder } from 'lazy-srcset'

createPlaceholder(16, 9)
// data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E
```

---

## React

```bash
npm install lazy-srcset react
```

React is an optional peer dependency (`>=17`). The React entry point is `lazy-srcset/react`.

```jsx
import { LazySrcsetImage } from 'lazy-srcset/react'

export function Card() {
  return (
    <LazySrcsetImage
      src="/images/porsche911/porsche911.jpg"
      alt="Porsche 911"
      width={1600}
      height={900}
      sizes="(min-width: 1024px) 50vw, 100vw"
    />
  )
}
```

`LazySrcsetImage` props:

| Prop          | Description |
| ------------- | ----------- |
| `src`         | Path of the ORIGINAL image (rendered as `data-srcset`). |
| `alt`         | Alt text, default `''`. |
| `width`, `height` | Image size. Also used for the placeholder proportions. |
| `aspectRatio` | For example `'16 / 9'`; used for CSS and placeholder. |
| `sizes`       | Rendered as `data-sizes`. |
| `priority`    | `loading="eager"`, `fetchPriority="high"`, `data-priority`; loaded immediately. Use it for the LCP image. |
| `placeholder` | Custom `src` placeholder (default: `createPlaceholder(width, height)`). |
| `className`   | Extra classes; `lazy-srcset` is always included. |
| `lazyOptions` | Options passed to `lazySrcset` (breakpoints, rootMargin, ...). |
| `ref`         | Forwarded to the `<img>`. |

Other props are forwarded to `<img>`. A `<noscript>` image with a full `srcset` is rendered next to it, so images work without JavaScript. The component is StrictMode-safe.

> **Note**
>
> The library adds state classes (`is-blur`, `is-loading`, `is-loaded`) to the DOM element. Keep the `className` prop stable between renders (React would reset the `class` attribute when it changes) and style states through `[data-lazy-state]` in CSS. For `priority` the component renders `srcset`, `sizes` and `src` (the original) directly in the HTML so the browser can start the download without JavaScript. `fetchPriority="high"` is passed as the `fetchPriority` prop on React 19 and as the lowercase `fetchpriority` attribute on React 17/18 (no dev warning).

Changing the `src` prop (or `lazyOptions.breakpoints`) of a mounted component resets the image and loads it again.

Hook for your own `<img>` (`useLazySrcset` returns a callback ref, so it also works with conditional rendering):

```jsx
'use client'
import { useLazySrcset } from 'lazy-srcset/react'
import { createPlaceholder } from 'lazy-srcset'

export function Hero() {
  const ref = useLazySrcset({ preloadScreens: 1 }, '/images/hero/hero.jpg')

  return (
    <img
      ref={ref}
      className="lazy-srcset"
      src={createPlaceholder(16, 9)}
      data-srcset="/images/hero/hero.jpg"
      alt="Hero"
    />
  )
}
```

The optional second argument of `useLazySrcset(options, source)` is the source key (normally the same value as `data-srcset`). When it changes, the hook calls `controller.refresh()` and the image is reset and loaded again.

## Next.js (App Router)

The React entry point starts with `'use client'`, so it can be imported from Server Components; the image markup (including `<noscript>`) is rendered on the server and the lazy loading starts after hydration.

```jsx
// app/page.jsx (Server Component)
import { LazySrcsetImage } from 'lazy-srcset/react'

export default function Page() {
  return (
    <main>
      <LazySrcsetImage priority src="/images/hero/hero.jpg" alt="Hero" width={1920} height={1080} />
      <LazySrcsetImage src="/images/porsche911/porsche911.jpg" alt="Porsche 911" aspectRatio="16 / 9" />
    </main>
  )
}
```

`createPlaceholder` and `generateSrcset` are not exported from `lazy-srcset/react`. In Server Components import them from the core entry point, which is SSR-safe: `import { createPlaceholder, generateSrcset } from 'lazy-srcset'`.

Hook usage needs a Client Component:

```jsx
'use client'
import { useLazySrcset } from 'lazy-srcset/react'
```

Note: functions and DOM nodes (except `root`) in `lazyOptions` are not part of the effect dependencies; pass serializable options. Next.js `next/image` optimization is not used: your files must exist as `-320 ... -1920` variants (see Image Preparation).

> Images must exist in all breakpoint variants (`photo-320.jpg ... photo-1920.jpg`), the library only builds the URLs and does not resize anything.

---

## Core Web Vitals Optimizations

lazy-srcset automatically applies:

* Native `loading="lazy"`
* Native `decoding="async"`
* Responsive image selection with `srcset`
* Automatic `sizes` calculation
* Optional `aspect-ratio` support
* CLS prevention

These optimizations help improve:

* Lighthouse Performance
* Largest Contentful Paint (LCP)
* Cumulative Layout Shift (CLS)
* Mobile PageSpeed Insights scores

---

## Browser Support

Supports all modern browsers that implement:

* IntersectionObserver
* srcset
* sizes

Fallback behavior:

* No IntersectionObserver → images load immediately
* No srcset support → browser falls back to the placeholder image
* Server side (no `window`) → `lazySrcset()` is a no-op and returns a controller

---

## CSS Example

Classes applied by the library: `is-blur` (before loading, it stays until the image has loaded), `is-loading` (while loading), `is-loaded` (after loading), `is-error`. The attribute `data-lazy-state` (`loading` | `loaded` | `error`) is set as well and is the most robust hook for React.

```css
.lazy-srcset {
    display: block;
    width: 100%;
    height: auto;
    object-fit: cover;
    transition: filter 0.3s ease, transform 0.3s ease;
}

.lazy-srcset.is-blur,
.lazy-srcset[data-lazy-state="loading"] {
    filter: blur(10px);
    transform: scale(1.02);
}

.lazy-srcset.is-loaded,
.lazy-srcset[data-lazy-state="loaded"] {
    filter: none;
    transform: none;
}

.lazy-srcset.is-error,
.lazy-srcset[data-lazy-state="error"] {
    filter: none;
    opacity: 0.5;
}

/* Priority (LCP) images should not blur */
.lazy-srcset[data-priority] {
    filter: none;
    transform: none;
}
```

---

## License

MIT
