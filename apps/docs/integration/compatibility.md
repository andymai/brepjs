---
title: Compatibility Matrix
description: "What's tested and what works: Node.js versions, browser support, bundlers, frameworks, edge runtimes, and known gotchas."
---

# Compatibility Matrix

What's tested, what works, what to avoid. brepjs targets modern browsers, Node 24+, and any reasonable WASM-capable runtime. Server-side rendering is unsupported; brepjs requires WASM to execute.

## Node.js

| Version | Status                                             |
| ------- | -------------------------------------------------- |
| 24.x    | ✓ Supported, CI tested                             |
| 22.x    | ✓ Likely works (no test gate)                      |
| 20.x    | ✓ Likely works (no test gate); uses fewer features |
| 18.x    | ✗ End of life, not tested                          |
| < 18    | ✗ Unsupported                                      |

CI runs on Node 24. The version floor comes from the brepjs `package.json`, which sets `"node": ">=24"` in `engines`. On an older version, npm shows an `EBADENGINE` warning and installs brepjs. Anything with first-class WASM and ESM support should work.

## Browsers

| Browser | Minimum version |
| ------- | --------------- |
| Chrome  | 114             |
| Firefox | 121             |
| Safari  | 17.2            |
| Edge    | 114             |

These versions come from the [`occt-wasm` README](https://github.com/andymai/occt-wasm#browser-compatibility). The kernel loaded in tests on Chrome 114, Safari 17.2, and Firefox 146. There is no test on Firefox 121. Edge has the same engine as Chrome.

The default `occt-wasm` kernel uses WASM SIMD and WASM exception handling, and the brepjs bundles use ECMAScript 2022 syntax. An older browser that supports all of these can work, but there is no test of it. The brepjs CI runs only the Chrome version that Puppeteer installs, so it does not test these minimum versions.

For mobile:

| Mobile browser          | Status |
| ----------------------- | ------ |
| iOS Safari 17.2+        | ✓      |
| Chrome Android (latest) | ✓      |
| Samsung Internet        | ✓      |

WASM performance on mobile is slower than desktop; CAD-quality rendering at 60 fps is challenging on lower-end devices.

## TypeScript

| Version  | What changes                                                                                |
| -------- | ------------------------------------------------------------------------------------------- |
| 5.2+     | ✓ Supported. `using` works.                                                                 |
| 5.0, 5.1 | No `using`. Use `withScope()`, and set `skipLibCheck: true`.                                |
| < 5.0    | ✗ Does not work. The brepjs types use a `const` type parameter, which TypeScript 5.0 added. |

The types of brepjs use `Blob`. Put `DOM` into `lib` to get this type. For a program without `DOM`, install `@types/node` or set `skipLibCheck: true`.

With 5.0 and 5.1, also remove `ESNext.Disposable` from `lib`, because these versions do not know it. From 5.0 to 5.2, the value of a `choice` parameter in `defineParams` has the type `string`. To get the literal types, add `as const` to the argument.

Strict mode (`"strict": true` in `tsconfig.json`) is required. Specifically:

- `strictNullChecks`: enabled
- `noUncheckedIndexedAccess`: recommended; brepjs uses it internally
- `exactOptionalPropertyTypes`: recommended

## Frameworks (tested)

| Framework              | Status                                         |
| ---------------------- | ---------------------------------------------- |
| Vite                   | ✓ First-class; the brepjs playground uses Vite |
| React + R3F            | ✓ Documented integration                       |
| Next.js (app router)   | ✓ With `'use client'` and dynamic import       |
| Next.js (pages router) | ✓ With `dynamic({ ssr: false })`               |
| Astro                  | ✓ With `client:only`                           |
| Nuxt 3                 | ✓ With `<ClientOnly>`                          |
| SvelteKit              | ✓ With `onMount` and `if (browser)`            |
| Remix                  | ✓ With `useEffect` deferred import             |
| webpack 5              | ✓ With `experiments.asyncWebAssembly`          |
| webpack 4              | ✗ Unsupported: no async WASM                   |

See [Vite, Next.js, Astro](./frameworks) for per-framework recipes.

## Server runtimes

| Runtime                    | Status                                     |
| -------------------------- | ------------------------------------------ |
| Cloudflare Workers         | ⚠ Likely works but untested; memory limits |
| Vercel Edge Functions      | ⚠ Likely works but untested                |
| Deno                       | ⚠ Likely works but untested                |
| Bun                        | ⚠ Likely works but untested                |
| Cloudflare Durable Objects | ⚠ WASM should work but untested            |

For server-side STEP generation, edge compute is fine for one-off conversions but not for sustained workloads (memory pressure on every cold start).

## Server-side rendering: NOT SUPPORTED

brepjs requires WASM to execute. SSR frameworks render on the server, where instantiating the WASM module is possible but operating on shapes is not; the kernel mutates state, including state that's tied to a particular browser-like execution context.

The supported pattern is **client-only rendering**: wrap brepjs-using components in `dynamic({ ssr: false })` (Next.js), `<ClientOnly>` (Nuxt), `client:only` (Astro), or equivalent.

## Bundle size

| Resource                                                    | Compressed (gzip) |
| ----------------------------------------------------------- | ----------------- |
| `brepjs` JS: `init`, `box`, `cylinder`, `cut`, `unwrap`     | ~99 KB            |
| `brepjs/quick` JS: `shape`, `box`, `cylinder`, `exportSTEP` | ~166 KB           |
| `brepjs` JS: all exports                                    | ~309 KB           |
| `occt-wasm` WASM (default kernel)                           | ~6.9 MB           |
| `brepkit-wasm` WASM (alt)                                   | ~5.0 MB           |

The JS sizes are for minified esbuild bundles of brepjs 20.33.15. They include the npm dependencies that each import uses, such as `opentype.js`. They do not include the kernel package, which has its own JavaScript.

The WASM is the dominant cost. brepjs is treeshakeable per sub-path: importing only `brepjs/measurement` skips the topology bundle.

## What's not supported

These are intentional non-goals:

- **Headless rendering on a server** for image generation. Pre-render via puppeteer at build time instead.
- **WebGPU compute** for kernel operations. The kernel is C++ / Rust to WASM; WebGPU isn't on the roadmap.
- **Multiple concurrent kernels in the same context.** Use `withKernel` to switch the active kernel; do not run two kernels in parallel inside one tab.
- **Pre-Emscripten WASM runtimes.** occt-wasm is built with Emscripten; runtimes that don't support Emscripten's `Module` interface (rare) won't work.

## Specific known issues

### iOS Safari first-paint

iOS Safari sometimes delays paint while the WASM module compiles in the background. Visible as a "blank canvas for 2 seconds" on first load. Mitigations:

- Show an explicit loading indicator (use the manual init path).
- Compress the WASM via brotli at the CDN.

### Cloudflare Workers memory

The 128 MB per-isolate cap is fine for simple CAD operations but tight for STEP imports. Paid Workers have the same cap, so run routine third-party STEP imports in a runtime with more memory.

### Cross-origin isolation

The default `occt-wasm` kernel doesn't need `Cross-Origin-Opener-Policy` or `Cross-Origin-Embedder-Policy` headers.

## Reporting compatibility issues

If brepjs fails on a tested platform, file a bug at [github.com/andymai/brepjs/issues](https://github.com/andymai/brepjs/issues) with:

- Platform / version
- A minimal repro (ideally a playground link)
- The error message and stack trace

If it fails on an untested platform, please first confirm the runtime supports WASM and ESM modules. The default `occt-wasm` kernel also needs WASM SIMD and WASM exception handling.

## Next steps

- [Vite, Next.js, Astro](./frameworks): per-framework setup recipes
- [Status, Stability & Versioning](../introduction/stability): what's covered by semver
- [Three.js Integration](./threejs): rendering across the platforms above
