# Utils

Low-level helper functions that import nothing from other folders in `src/` (Layer 0 foundation).

## Key Files

| File                | Purpose                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `bug.ts`            | `BrepBugError` class and `bug(location, message): never` for invariant violations (like Rust's `panic!`) |
| `uuid.ts`           | `uuidv()` generates UUID v4 via Web Crypto API                                                           |
| `objText.ts`        | `objText(mesh, groupId)` writes the Wavefront OBJ text of a triangle mesh                                |
| `precisionRound.ts` | `precisionRound(number, precision)` with epsilon adjustment; also exports `round2(v)` and `round5(v)`    |
| `range.ts`          | `range(len)` generates `[0, 1, ..., len-1]`                                                              |
| `zip.ts`            | Type-safe array transpose, stops at shortest array length                                                |

## Gotchas

1. **Never catch bug()**: `bug()` should never be caught, it signals programmer errors (invariant violations), not recoverable failures
2. **Inter-file dependencies**: `zip.ts` imports from `range.js`, and `objText.ts` imports from `vec3.js`
3. **Export patterns**: `range.ts` and `zip.ts` use default exports. `precisionRound.ts` has both a default export and named `round2`/`round5` exports. The other files use named exports
