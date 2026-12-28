# Memory Management

WASM objects aren't garbage-collected - you have to clean them up. brepjs gives you four ways to do it, from modern to legacy:

1. **`Symbol.dispose`** -- Modern TC39 explicit resource management
2. **`DisposalScope`** -- Scoped cleanup for multiple temporaries
3. **`FinalizationRegistry`** -- Safety net for missed cleanup
4. **Manual `delete()`** -- Legacy explicit cleanup

## Symbol.dispose (Recommended)

The `using` declaration automatically disposes objects when they go out of scope:

```typescript
{
  using b = box(10, 10, 10);
  using cyl = cylinder(5, 20);
  const result = fuse(b, cyl);
  // b and cyl are automatically disposed at block end
  return result;
}
```

All shape handles, `Blueprint`, `Curve2D`, and `BoundingBox2d` implement `Symbol.dispose`.

### Requirements

- TypeScript 5.2 or later with `"lib": ["ES2022", "ESNext.Disposable"]`
- Node.js 24 or later, or a modern browser

> **Note:** TypeScript 5.0 and 5.1 do not support `using`. See [TypeScript 5.0 and 5.1](#typescript-50-and-51). Older versions do not work with brepjs.

### Polyfill

If the environment has no `Symbol.dispose`, brepjs adds it when the library loads. A compiled `using` declaration then disposes of the object at the end of the block. See [Environment Compatibility](#environment-compatibility).

## DisposalScope

For scoped cleanup of multiple temporary objects:

```typescript
import { DisposalScope, box, cylinder, cut } from 'brepjs';

function buildPart() {
  using scope = new DisposalScope();

  // Register temporaries for cleanup
  const b = scope.register(box(10, 10, 10));
  const hole = scope.register(cylinder(2, 15));

  // Result escapes the scope
  return cut(b, hole);
  // b and hole are freed when scope exits
}
```

### How It Works

1. `new DisposalScope()` creates a scope that tracks resources
2. `scope.register(obj)` registers an object for cleanup and returns it
3. When the scope is disposed (via `using` or `scope[Symbol.dispose]()`), all registered objects are freed in LIFO order
4. Cleanup is deterministic - it happens at scope exit, not when GC runs

### Best Practices

- Register **only** intermediate objects you won't return
- Don't register objects you need to keep
- Use `using scope = new DisposalScope()` for automatic cleanup at block exit
- Nest scopes for complex operations

## FinalizationRegistry Safety Net

brepjs uses `FinalizationRegistry` as a fallback:

```typescript
// If you forget to dispose, the finalizer will eventually clean up
const shape = box(10, 10, 10);
// ... shape goes out of scope without dispose
// Eventually GC runs and FinalizationRegistry disposes it
```

**Warning**: Do not rely on FinalizationRegistry - GC timing is unpredictable and memory pressure may build up before cleanup.

## Manual delete() (Legacy)

For explicit control:

```typescript
const shape = box(10, 10, 10);
try {
  doSomething(shape);
} finally {
  shape.delete();
}
```

## Environment Compatibility

Use the `using` declaration in each environment that brepjs supports. For a target such as `ES2022`, TypeScript and esbuild compile it to code that needs only `Symbol.dispose`, and brepjs adds that symbol if necessary.

The table gives the first version with full support, from [MDN](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Symbol/dispose#browser_compatibility):

| Environment  | Native `Symbol.dispose` | `FinalizationRegistry` |
| ------------ | ----------------------- | ---------------------- |
| Node.js      | 24                      | 14.6                   |
| Chrome, Edge | 125                     | 84                     |
| Firefox      | 141                     | 79                     |
| Safari       | 27.3                    | 14.1                   |

### TypeScript 5.0 and 5.1

These versions do not support `using`, and their standard library has no `Symbol.dispose`. Do these steps:

1. Set `"skipLibCheck": true` in `tsconfig.json`.
2. Remove `"ESNext.Disposable"` from `lib`.
3. Use `withScope()`. It disposes of the registered objects when the callback returns or throws.

```typescript
import { withScope, box, cylinder, cut, unwrap } from 'brepjs';

const part = withScope((scope) => {
  const b = scope.register(box(10, 10, 10));
  const hole = scope.register(cylinder(2, 15));
  return unwrap(cut(b, hole));
});
```

### Checking Support

Do these checks before brepjs loads. When it loads, brepjs adds `Symbol.dispose` if the environment has none. If there is no `FinalizationRegistry`, brepjs logs a warning and adds one that does nothing. After that, both checks are always `true`.

```typescript
const hasNativeDispose = typeof Symbol.dispose === 'symbol';
const hasFinalizationRegistry = typeof FinalizationRegistry !== 'undefined';

if (!hasFinalizationRegistry) {
  console.warn('FinalizationRegistry unavailable - manual cleanup required');
}

const { box } = await import('brepjs');
```

## Common Memory Leaks

### 1. Loops Without Cleanup

```typescript
// ❌ Leaks one shape per iteration
for (let i = 0; i < 1000; i++) {
  const b = box(1, 1, 1);
}

// ✅ Proper cleanup
for (let i = 0; i < 1000; i++) {
  using b = box(1, 1, 1);
  processBox(b);
}

// ✅ Or with DisposalScope
for (let i = 0; i < 1000; i++) {
  using scope = new DisposalScope();
  const b = scope.register(box(1, 1, 1));
  processBox(b);
}
```

### 2. Storing References in Arrays

```typescript
// ❌ Array prevents cleanup
const shapes: AnyShape[] = [];
for (let i = 0; i < 100; i++) {
  shapes.push(box(1, 1, 1));
}
// shapes still holds references

// ✅ Clear when done
shapes.length = 0;
// Or explicitly dispose each
shapes.forEach((s) => s[Symbol.dispose]?.());
```

### 3. Event Handlers Holding References

```typescript
// ❌ Shape never cleaned up
button.onclick = () => {
  const shape = box(10, 10, 10);
  render(shape);
  // shape leaks on every click
};

// ✅ Clean up after use
button.onclick = () => {
  using shape = box(10, 10, 10);
  render(shape);
};
```

## Debugging Memory Issues

### Monitor Heap Size

```typescript
// Node.js
const used = process.memoryUsage().heapUsed;
console.log(`Heap: ${Math.round(used / 1024 / 1024)} MB`);

// Browser
if (performance.memory) {
  console.log(`Heap: ${performance.memory.usedJSHeapSize / 1024 / 1024} MB`);
}
```

### Track Object Count

```typescript
let activeShapes = 0;

const originalBox = box;
box = (...args) => {
  activeShapes++;
  const shape = originalBox(...args);
  const originalDispose = shape[Symbol.dispose];
  shape[Symbol.dispose] = () => {
    activeShapes--;
    originalDispose?.call(shape);
  };
  return shape;
};

// Later
console.log(`Active shapes: ${activeShapes}`);
```

## Summary

| Scenario             | Recommended Approach                             |
| -------------------- | ------------------------------------------------ |
| Simple temporary     | `using shape = makeShape()`                      |
| Multiple temporaries | `using scope = new DisposalScope()` + `register` |
| Long-lived objects   | Store reference, dispose when done               |
| Loops                | `using` in loop body                             |
| Legacy code          | `try/finally` with `delete()`                    |
