# Compatibility Matrix

> **This page has moved.** The maintained compatibility matrix now lives at **[brepjs.dev/integration/compatibility](https://brepjs.dev/integration/compatibility)**. This copy is kept only for inbound-link compatibility.

## Runtime Environments

| Environment | Tested     | Notes                 |
| ----------- | ---------- | --------------------- |
| Node.js 24  | ✅ Primary | CI tested             |
| Node.js 22  | ⚠️         | LTS, untested in CI   |
| Node.js 20  | ⚠️         | LTS, untested in CI   |
| Node.js 18  | ⚠️         | End of life, untested |
| Deno        | 🔲         | Untested              |
| Bun         | 🔲         | Untested              |

## Browsers

| Browser       | Status | Notes                                                                        |
| ------------- | ------ | ---------------------------------------------------------------------------- |
| Chrome 114+   | ✅     | `occt-wasm` tested on 114                                                    |
| Firefox 121+  | ✅     | `occt-wasm` tested on 146, not on 121                                        |
| Safari 17.2+  | ✅     | `occt-wasm` tested on 17.2                                                   |
| Edge 114+     | ✅     | Same engine as Chrome                                                        |
| Safari < 17.2 | ❌     | Untested. Safari below 16.4 has no WASM SIMD, which the default kernel needs |
| IE 11         | ❌     | Not supported                                                                |

## TypeScript

| Version | Support                                                          |
| ------- | ---------------------------------------------------------------- |
| 5.2+    | ✅ Supported                                                     |
| 5.0-5.1 | ⚠️ No `using`. Use `withScope()`, and set `"skipLibCheck": true` |
| < 5.0   | ❌ Not supported                                                 |

### tsconfig.json Requirements

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "ESNext.Disposable"],
    "strict": true
  }
}
```

The types of brepjs use `Blob`. `DOM` gives this type. For a program without `DOM`, install `@types/node` or set `"skipLibCheck": true`.

TypeScript 5.0 and 5.1 do not know `ESNext.Disposable`. With these versions, remove it from `lib`.

## Bundlers

| Bundler   | Tested     | Notes                     |
| --------- | ---------- | ------------------------- |
| Vite 8    | ✅ Primary | Used in development       |
| Vite 5-6  | ✅         | Works                     |
| esbuild   | ✅         | Direct usage              |
| Webpack 5 | ⚠️         | Requires externals config |
| Rollup    | ⚠️         | Requires externals config |
| Parcel    | 🔲         | Untested                  |

### WASM External

The kernel WASM module must be external. For the default `occt-wasm` kernel:

**Vite:**

```typescript
// vite.config.ts
export default defineConfig({
  optimizeDeps: {
    exclude: ['occt-wasm'],
  },
});
```

**Webpack:**

```javascript
// webpack.config.js
module.exports = {
  externals: {
    'occt-wasm': 'commonjs occt-wasm',
  },
};
```

## WASM Requirements

brepjs requires WebAssembly support:

| Feature         | Required                              |
| --------------- | ------------------------------------- |
| Basic WASM      | ✅                                    |
| WASM Exceptions | ✅ (occt-wasm and brepjs-opencascade) |
| WASM BigInt     | ✅                                    |
| WASM Threads    | ❌ (no kernel package uses them)      |
| WASM SIMD       | ✅ (occt-wasm and brepkit-wasm)       |

### WASM Module Variants

**occt-wasm** (default kernel):

| Module           | Size   | Features                                                        |
| ---------------- | ------ | --------------------------------------------------------------- |
| `occt-wasm.wasm` | ~21 MB | Arena-based OCCT V8, single-threaded, handle-based memory model |

**Alternative kernels** (optional peer dependencies):

| Package              | Description                                             | How to select it                                                                                                          |
| -------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `brepjs-opencascade` | Deprecated OCCT build with one variant, `brepjs_single` | `init()` tries it if `occt-wasm` does not load. `initFromOC()` registers it and makes it the default                      |
| `brepkit-wasm`       | Alternative kernel with growing operation coverage      | `init()` tries it if no OCCT package loads. `registerKernel()` makes it the default only if no other kernel is registered |

All kernels are optional peer dependencies; install whichever you need. If a kernel is already registered and no load is in progress, `init()` returns the ID of the default kernel and loads nothing. See [Custom Kernel Guide](./kernel-swap.md) for initialization details and for the Manifold preview kernel.

## Known Limitations

### 1. WASM Memory

- Maximum: 4 GB in `occt-wasm` and `brepjs-opencascade`
- Node.js: `--max-old-space-size` sets the limit of the JavaScript heap. It does not change the WASM limit
- Dispose of the shapes that you do not need, so that the kernel can use their memory again. This has no effect in `brepkit-wasm`. See [Memory Management](./memory-management.md)

### 2. Threading

- Kernel operations are single-threaded and block the thread that calls them
- No kernel package has a multi-threaded build, so the kernels do not need SharedArrayBuffer or cross-origin isolation (COOP/COEP headers)
- Consider Web Workers for heavy computation

### 3. No SSR Support

- WASM must load in a browser/Node.js context
- Server-side rendering requires dynamic import:

```typescript
// In SSR context
let brepjs;
if (typeof window !== 'undefined') {
  brepjs = await import('brepjs');
}
```

## Feature Detection

Do these checks before brepjs loads, because brepjs adds `Symbol.dispose` and `FinalizationRegistry` if the environment has none.

```typescript
// Check WASM support
const hasWasm = typeof WebAssembly !== 'undefined';

// Check BigInt support (required)
const hasBigInt = typeof BigInt !== 'undefined';

// Check explicit resource management
const hasDispose = typeof Symbol.dispose === 'symbol';

// Check FinalizationRegistry
const hasFinReg = typeof FinalizationRegistry !== 'undefined';

if (!hasWasm || !hasBigInt) {
  throw new Error('brepjs requires WebAssembly and BigInt support');
}
```

## Tested Configurations

The following configurations are tested in CI:

```yaml
- Node.js 24 on Ubuntu
- Build: Vite 8, TypeScript 6.0
- Tests: Vitest 5
- Coverage: V8 provider
```

For other configurations, please report issues at [GitHub](https://github.com/andymai/brepjs/issues).
