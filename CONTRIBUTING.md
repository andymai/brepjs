# Contributing to brepjs

## Contributor License Agreement

All contributors must sign our [CLA](.github/CLA.md) before their first PR
can be merged. When you open a PR, a bot will prompt you to sign by posting
a comment. You sign once per repository: brepkit and brepjs keep separate
signature stores.

## Getting Started

### Prerequisites

- Node.js 24+ and npm
- Git

### Clone and Install

```bash
git clone https://github.com/andymai/brepjs.git
cd brepjs
npm install
```

### Build the Project

```bash
npm run build
```

The build generates ES and CommonJS distributions in the `dist/` directory.

## Architecture Overview

See the chapter [Architecture & Layers](https://brepjs.dev/extending/architecture) for the layer structure, data flow diagrams, and key patterns.

**The one rule:** imports flow downward only (Layer 3 → 2 → 1 → 0, never the reverse). `npm run check:boundaries` enforces this.

## Documentation

The chapter-based docs live in `apps/docs/` and are built with VitePress. The legacy single-page docs in `docs/` are still served and kept around for inbound-link compatibility, but new content goes in `apps/docs/`.

Common docs commands:

```bash
npm run docs:dev            # local preview at http://localhost:5173
npm run docs:build          # production build (output: apps/docs/.vitepress/dist)
npm run docs:extract-tests  # extract code blocks from docs into tests/docs/extracted.test.ts
npm run test:docs           # extract + run the doc tests
npm run check:doc-types     # compile the doc examples that import something
npm run docs:api            # build TypeDoc API reference
npm run docs:generate-lookup # regenerate docs/function-lookup.md from sources
```

When you add or modify a code block in a chapter, the doc-test harness picks it up automatically. Every fenced ` ```typescript ` or ` ```ts ` block becomes a test, but the harness skips it by default. Mark a block with `<!-- @run-test -->` (immediately preceding) to run it on the default `occt-wasm` kernel. `<!-- @run-test volume=851.95 -->` also compares the volume of the default export. Use `<!-- @setup -->` for shared setup that's prepended to subsequent blocks in the same file.

CI also compiles each block that has an `import`, or a `@setup` block with one, against the types of this repo, in strict mode. Put `<!-- @fragment -->` directly above such a block when it uses names that only its page explains. Nothing checks that block then, so first try to make the example complete.

### Docs deployment

The chapter site (`apps/docs/`), the playground (`apps/playground/`), and the mesh-to-solid page (`apps/mesh2solid/`) are deployed together to Vercel at `https://brepjs.dev` via a single project rooted at the repo root (config: `vercel.json`). The build runs the playground build, the mesh-to-solid build, and then the VitePress build. It stages the assets of the two apps into `apps/docs/.vitepress/dist/`, so all three ship from one origin and the apps get the COOP/COEP headers they need. Pushing to `main` produces a production deploy. PRs get no preview deploy, because the `ignoreCommand` in `vercel.json` skips every other branch.

The TypeDoc API reference is a separate deploy on GitHub Pages (`https://andymai.github.io/brepjs/`) via `.github/workflows/docs.yml`. Keeping them split lets the chapter site iterate without re-running TypeDoc.

To set up the Vercel project (one-time): in the Vercel dashboard, create a project pointed at this repo and leave `Root Directory` at the default. Vercel reads `vercel.json` at the repo root for build/output settings.

## Development Workflow

### 1. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
```

Use descriptive branch names (e.g., `feature/box-operations`, `fix/memory-leak`, `docs/api-examples`).

### 2. Code and Commit

Make your changes and commit following [Commit Conventions](#commit-conventions) (enforced by commitlint).

### 3. Test Your Changes

```bash
npm run test              # Changed files only (fast)
npm run test:watch        # Run tests in watch mode
npm run test:full         # Full suite with coverage
```

All tests must pass before submitting a PR.

### 4. Lint and Format

```bash
npm run lint              # Check for issues
npm run lint:fix          # Auto-fix linting issues
npm run format            # Format code with Prettier
npm run typecheck         # Check TypeScript types
```

### 5. Verify Layer Boundaries

```bash
npm run check:boundaries
```

This ensures your new code doesn't violate the layered architecture. If this fails, check your imports.

### 6. Submit a Pull Request

Push your branch and open a pull request on GitHub. See [Pull Request Process](#pull-request-process) for requirements.

## Commit Conventions

We follow [Conventional Commits](https://www.conventionalcommits.org/) enforced by commitlint and husky.

### Commit Format

```
<type>(<scope>): <subject>

<body>
```

### Types

- **feat**: A new feature (e.g., `feat(topology): add box operation`)
- **fix**: A bug fix (e.g., `fix(operations): prevent memory leak in mesh`)
- **docs**: Documentation changes (e.g., `docs(readme): add example`)
- **style**: Code style changes (formatting, no logic changes)
- **refactor**: Code refactoring without new features (e.g., `refactor(core): simplify memory management`)
- **perf**: Performance improvements
- **test**: Adding or updating tests
- **chore**: Build, dependencies, or tooling changes

### Examples

```bash
git commit -m "feat(sketching): add arc drawing support"
git commit -m "fix(kernel): handle null geometry in adapter"
git commit -m "docs: update architecture guide"
```

## Code Style

### TypeScript Strict Mode

- **No `any`** - Use proper types. If you must use `any` for WASM type gaps, add an ESLint disable comment with a reason:

```typescript
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- kernel WASM binding lacks type
const shape: any = getKernel().BRepBuilderAPI_Box(...);
```

- **No non-null assertions** (`!`) - Properly handle nullable types
- **Consistent type imports** - Use `import type` for type-only imports:

```typescript
import type { Shape } from './shape.js';
```

- **No `var`** - Use `const` or `let`
- **Strict equality** - Always use `===` and `!==` (never `==` or `!=`)

### ESLint and Prettier

We use ESLint and Prettier to enforce code style automatically. Run these before committing:

```bash
npm run lint:fix
npm run format
```

### ESM Imports

All `.ts` imports must use `.js` extensions for ESM compatibility (Vite/esbuild transforms these at build time):

```typescript
// Correct
import { draw } from '../sketching/draw.js';
import type { Shape } from '../core/shape.js';

// Incorrect
import { draw } from '../sketching/draw';
import { Shape } from '../core/shape';
```

## Layer Boundaries

Import boundaries are enforced by:

1. **`scripts/check-layer-boundaries.sh`** - runs in pre-commit hook
2. **CI workflow** - runs on every PR
3. **ESLint `no-restricted-syntax`** - bans `.oc` access and `.wrapped.method()` calls in Layer 2+

```bash
npm run check:boundaries   # manual check
npx eslint src/ --quiet     # lint check
```

### If You Get a Boundary Error

```
Layer boundary violations found:

  VIOLATION: src/operations/box.ts (layer 2: operations) imports from '@/sketching/draw.js' (layer 3: sketching)
```

You're importing from a higher layer into a lower one. Fix by moving the code to a layer that can import from both, extracting shared logic into a lower layer, or refactoring to remove the dependency.

## Testing

### Run Tests

```bash
npm run test             # Run changed-file tests (fast, no coverage)
npm run test:watch       # Watch mode for development
npm run test:full        # Full suite with coverage thresholds
```

### Test Expectations

- All existing tests must pass
- New features should have corresponding tests
- Tests run in CI and must pass before merge

### Code Coverage Requirements

`npm run test:full` prints a detailed coverage report and fails when coverage is below a threshold in `vitest.config.ts`. Each threshold is the measured coverage of the default kernel, rounded down:

| Metric     | Threshold |
| ---------- | --------- |
| Functions  | **91%**   |
| Statements | **85%**   |
| Branches   | **71%**   |
| Lines      | **88%**   |

The coverage of the root suite does not block a PR. The `coverage` job in CI runs only on a push to `main` that changes code, and it does not fail the CI run. The pre-commit hook measures coverage only when you set `FULL_TESTS=1`. `brepjs-bim` has its own thresholds in `packages/brepjs-bim/vitest.config.ts`, and the `packages-bim` job fails a PR that is below them.

**If coverage drops below threshold:**

1. Add tests for new/modified functions
2. Remove untested code (may be dead code)
3. Consider if code is intentionally untested (e.g., emergency fallbacks)

**Note:** Pre-commit runs changed tests only for speed. When a PR changes code, CI runs the full test suite without coverage.

## Pull Request Process

### Before Submitting

1. Branch from `main`
2. All tests pass: `npm run test`
3. No linting issues: `npm run lint`
4. TypeScript strict: `npm run typecheck`
5. Boundaries valid: `npm run check:boundaries`
6. Code formatted: `npm run format`
7. Commit follows [Commit Conventions](#commit-conventions)

### Submission

1. Push your branch to GitHub
2. Create a pull request against `main`
3. Fill out the PR template (if available)
4. Link any related issues

### Merge Requirements

- **All CI checks must pass** (tests, linting, type checking, boundary checking)
- **At least one approval** from a project maintainer
- **Commit history** should be clean (conventional commits)

## Key Patterns

See [Architecture](docs/architecture.md#key-patterns) for detailed patterns with code examples. The essentials:

- **Kernel access:** All operations go through `getKernel()` - Layer 2+ code must never call methods on `.wrapped` directly
- **Functional API:** New code goes in `*Fns.ts` files, not class methods (class wrappers are legacy)
- **Custom kernels:** `registerKernel()` + `withKernel()` - see [Custom Kernel Guide](docs/kernel-swap.md)

## Where to Ask Questions

Open an issue on [github.com/andymai/brepjs](https://github.com/andymai/brepjs) for bug reports, feature requests, or questions. Check existing issues before opening a new one.

## Summary of Commands

```bash
# Setup
npm install
npm run build

# Development
npm run dev                # Watch mode
npm run test:watch         # Test watch mode

# Quality checks (run before committing)
npm run typecheck          # TypeScript strict check
npm run lint:fix           # Fix linting issues
npm run format             # Format code
npm run check:boundaries   # Verify layer boundaries

# Testing
npm run test               # Changed-file tests (fast)
npm run test:full          # Full suite with coverage

# Utilities
npm run knip               # Detect unused code
```
