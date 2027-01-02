---
name: ci-triage
description: This skill should be used when a brepjs GitHub Actions job is red or behaving oddly on github.com (a remote CI run, not a local pre-commit/pre-push hook) — "CI failed", "ci-pass is failing", "npm ci failed with EUSAGE/ETARGET in CI", "test shard timed out", "function-lookup.md diff failed in the build job", "check:patterns fails in CI on code I didn't touch", "npm publish workflow failed", "docs deploy didn't run", "playground smoke is red", "OSV scan is red", "release PR won't auto-merge", or npm ci fails in a CI run after a Dependabot bump on a workspace "*" dependency. Maps each CI job's known failure modes to causes and fixes. For a hook blocking a local commit, use quality-gates or git-pr-workflow instead.
---

# CI failure triage

Diagnose a red or stuck brepjs GitHub Actions run. Triage in two moves: first classify **which workflow and job** failed and **on what event** (PR vs push-to-main vs manual dispatch vs deployment); then match the symptom to the table below.

Most failure modes are documented in inline comments in the workflow files themselves — cite the job or the step by name (e.g. the `test` job in `.github/workflows/ci.yml`) rather than re-deriving. Do not cite line numbers, because they move. This skill is the index and the recovery recipes.

## Job map — what runs, when

The single required PR check is **`ci-pass`** (the last job in `ci.yml`). It `needs` every gate job and fails if any result is `failure` or `cancelled` (a `skipped` result passes). Read its `needs` list for the current gates. Deliberately **not** in the list: `coverage`.

The `changes` job path-filters into the outputs `code`, `site`, `voxel`, `mesh2solid`, `bim_exchange` and `docs`, which gate the rest. Branches named `release-please--*` skip the filter: release PRs run no code jobs, only `release-install-check` (they touch only CHANGELOG/version/manifest).

| Job                                        | Command(s)                                                                                                   | Event / gate                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `typecheck`                                | `npm run typecheck` + `typecheck:tests` + `check:doc-types`                                                  | PR+push, `code`                    |
| `lint`                                     | `npm run lint` + `format:check`                                                                              | PR+push, `code`                    |
| `quality`                                  | `check:boundaries` + `check:patterns` + `knip`                                                               | PR+push, `code`                    |
| `build`                                    | `npm run build` + `docs:api` + function-lookup staleness gate                                                | PR+push, `code`                    |
| `site-build`                               | `npm run build:site`, the exact build command of Vercel (playground, mesh-to-solid page and docs site)       | PR+push, `site`                    |
| `packages-viewer` / `-sheetmetal` / `-bim` | typecheck+lint+test+build per workspace (root `build` first for `-sheetmetal`/`-bim`; viewer builds no root) | PR+push, `code`                    |
| `packages-families` / `-mesh2solid`        | root `build`, then typecheck+lint+test+build (`-families` builds first; `-mesh2solid` also builds its app)   | PR+push, `code`                    |
| `packages-create`                          | `create-brepjs` tests, with a smoke test of the published starter (`SCAFFOLD_SMOKE=1`)                       | PR+push, `code`                    |
| `packages-verify` (brepjs-cad)             | build root+viewer+families+bim, then typecheck+lint+build+test, `eval`, `smoke`, `smoke:standalone`          | PR+push, `code`                    |
| `bim-exchange`                             | packs the IFC producer, then checks its files with independent validators                                    | PR+push, `bim_exchange` only       |
| `voxel-wasm-rust`                          | `cargo test` + `cargo clippy -D warnings`                                                                    | PR+push, `voxel` only              |
| `mesh2solid-engine-rust`                   | `cargo test` + `cargo clippy -D warnings`                                                                    | PR+push, `mesh2solid` only         |
| `test`                                     | `docs:extract-tests`, then `test:ci --shard=N/4`, matrix `[1,2,3,4]`                                         | PR+push, `code`                    |
| `test-brepkit`                             | `vitest run --project brepkit`, then `scripts/checkKernelBaseline.ts` against the known-failure list         | PR+push, `code`                    |
| `test-manifold`                            | `vitest run --project manifold`, then `scripts/checkKernelBaseline.ts` against the known-failure list        | PR+push, `code`                    |
| `docs-tests`                               | `docs:extract-tests`, then `vitest run tests/docs` + `check:doc-types`                                       | PR+push, `docs` without `code`     |
| `release-install-check`                    | `npm ci --ignore-scripts`                                                                                    | release PRs only                   |
| `coverage`                                 | `test:full` (maxWorkers=2, timeout 180s)                                                                     | **push-only**, `continue-on-error` |
| `size`                                     | size-limit-action                                                                                            | **PR-only**                        |
| `benchmark`                                | compare vs main, 25% regression threshold                                                                    | **PR-only**                        |

Consequence: a **PR** failure can never come from `coverage` (push-only); a **main-only** failure can never come from `size`/`benchmark` (PR-only). All three also need `code`.

Two jobs run the smoke test in `packages/create-brepjs/tests/scaffold.test.ts`. `packages-create` uses the published starter (`create-brepjs@latest`), so it does not run a template change of the PR. `packages-verify` uses the template of the PR, with the packed `brepjs-bim` and `brepjs-cad`.

Concurrency: `ci-${{ github.ref }}`, `cancel-in-progress` on non-main refs only (`concurrency` in `ci.yml`).

## Symptom → cause → fix

Ordered roughly by frequency.

### `npm ci` fails with EUSAGE in every job's setup step

Lock file out of sync with `package.json` ("lock file does not satisfy"). Classic trigger: npm older than 11.11 drops the two top-level `@emnapi/*` entries (`node_modules/@emnapi/core` + `node_modules/@emnapi/runtime` in `package-lock.json`) that satisfy `@napi-rs/wasm-runtime`'s `peerDependencies`. The root `package.json` lists both as `devDependencies` to prevent this, so do not remove them. **Fix: surgically restore the dropped entries — never regenerate the lockfile from scratch.** Run `npm install --package-lock-only` from main to reproduce the correct shape. See the `git-pr-workflow` and `companion-packages` skills for lockfile-surgery discipline.

### `npm ci` fails with ETARGET / 404 on an internal package (in a CI run)

No published version satisfies the range for an internal workspace package. Two causes:

1. **Floor above npm**: a commit raised a `>=` floor to a version that is not on npm. release-please does not change these ranges (`plugins: []` in `release-please-config.json`).
2. **0.x caret exclusion**: a `^0.<older>` range excludes the next `0.(x+1)` minor, so an internal bump 404s any consumer still on the caret.

**Fix: use an open floor range, not a pin.** Main already does this: `brepjs-cad` has a `>=` floor for `brepjs`, and `brepjs-voxel` has one for `brepjs-voxel-wasm`. Full mechanics in the `release-publishing` skill.

Note: for **internal workspace** devDeps the `"*"` wildcard is intentional (e.g. `brepjs-cad`'s `"brepjs-viewer": "*"`) — pinning it to a concrete version is what repeatedly broke `npm ci` when the pin outran what was published. A Dependabot alert on such a `"*"` spec is a false positive: raise the floor (`>=x.y.z`) if it must be cleared, don't pin it or bump the lockfile.

### `build` job fails on `git diff --exit-code docs/function-lookup.md`

A `*Fns.ts` change added/renamed an exported function but `docs/function-lookup.md` wasn't regenerated (the gate in the `build` job runs `docs:generate-lookup` → `prettier --write` → diff; pre-commit only _reminds_, so it's easy to miss locally). **Fix: regenerate + prettier-align + commit the file** — full recipe in the `adding-operations` skill.

### `quality` job fails `check:patterns` on code the PR didn't touch

An unbaselined pattern violation reached main and now fails the `quality` job on _every_ open PR at once. **Fix: land a tiny baseline-bump PR first**, then rebase the others. Mechanism and baseline mechanics live in the `quality-gates` skill.

### `test` shard times out or stalls

OCCT WASM linear memory grows monotonically across tests; a long run over-commits the 16 GB runner into swap and a fork stalls past the 90s per-test timeout (`#1102`, rationale in the comments of the `test` job). The 4-way shard exists precisely so each fork exits before accumulation hits that threshold. **Do not "fix" by widening the timeout.** Check whether one shard is genuinely slower (real leak / new heavy test) or just an infra blip — re-run the single shard. Coverage can't shard (vitest `--merge-reports` can't recombine v8 coverage here), which is why the `coverage` job runs single-runner with a raised timeout. Test-authoring details in the `writing-tests` skill.

### `test-brepkit` or `test-manifold` fails against the known-failure list

The job ignores vitest's exit code and compares the failures with `tests/knownFailures/brepkit.json`, where each file names its kernel issue. Each `::error::` line names the cause:

- **new brepkit failure**: the change broke a test on brepkit only. Fix the code when brepkit is right. When brepkit differs by design, register a divergence in `tests/helpers/kernelDivergences.ts`. Only a real kernel fault goes on the list, after it is filed in andymai/brepkit.
- **listed test no longer fails**: brepkit (usually a `brepkit-wasm` bump) or the change fixed it. Remove it by regenerating the list.
- **listed file did not run** or **no tracking issue**: a renamed test file, or a new file on the list with `TODO` tracking.

Regenerate from a full run: `npx vitest run --project brepkit --reporter=json --outputFile=brepkit-report.json`, then `npx tsx scripts/checkKernelBaseline.ts brepkit --update brepkit-report.json`. The update keeps each file's `tracking`. A hang (one example, `bench-vise`, never returns on brepkit) cannot be stopped by a test timeout, because the kernel call is synchronous. Skip it through the registry before it starts.

`test-manifold` works the same way, with the project `manifold` and the list `tests/knownFailures/manifold.json`. The adapter is in this repo (`src/kernel/manifold/`), so first repair a fault there. Track a fault that stays on the list in an issue of andymai/brepjs.

### `packages-verify` fails on `smoke` or `smoke:standalone`

`smoke` runs the **built** brepjs-cad CLI under plain node (catches bin/TS-load breaks that tsx/vitest hide in-repo). `smoke:standalone` packs the tarball into a clean project with **no brepjs present** (catches bundling / fallback-resolve breaks invisible in-repo). A green in-repo test with a red standalone smoke means a packaging or resolution regression, not a logic bug. See the `companion-packages` skill.

### `site-build` fails but the library builds fine

Type-resolution or bundler regression in `apps/playground`, `apps/mesh2solid` or `apps/docs` (this job runs what Vercel runs). Find the failing workspace in the log: `build:site` in the root `package.json` lists the order. Historical example: a duplicate `@types/three` install broke `tsc -b` only inside the playground (`#963`). See the `playground-examples` skill.

### `npm publish` failed

Publishes are OIDC-bound to the exact workflow **filename** — inlining `npm publish` elsewhere fails auth. Never re-run the failed push-event job; **re-dispatch the same workflow**. Recovery recipes:

- **Root brepjs**: `gh workflow run release-please.yml -f republish=true` (the `republish` input; the `if` of the `publish-brepjs` job reads it). It publishes at once, because this workflow has no `dry_run` input.
- **A satellite** (cad/bim/families/sheetmetal/mesh2solid): `gh workflow run publish-brepjs-<pkg>.yml -f dry_run=false --ref <release-tag>` — `dry_run` defaults to **true**, and dispatch against the immutable tag, not main. The files for `create-brepjs` and opencascade are `publish-create-brepjs.yml` and `publish-opencascade.yml`. release-please makes no tags for viewer, so dispatch `publish-brepjs-viewer.yml` from main.

Full recipe set and the OIDC-binding rationale: the `release-publishing` skill.

### `prepack` fails: "Too many files" or ".d.ts.map"

`scripts/validate-pack.sh` (root `prepack` script) caps the number of packed files at `MAX_FILES`, a constant in that script, and rejects any `.d.ts.map` sidecars (count must be 0). It fires during **pack/publish**, not PR CI, so an overflow first shows up as a red `publish-brepjs` after the release PR merges: the version is tagged and GitHub-released but missing from npm. `rollupTypes: false` emits one `.d.ts` per source module, so every new `src/` file adds one packed file. Count with `npm run build && npm pack --dry-run --ignore-scripts`. If the growth is just new modules, raise `MAX_FILES` (`ci:` commit, no release) and then `gh workflow run release-please.yml -f republish=true`. Fix `.d.ts.map` by keeping `declarationMap` off in `vite.config.ts`.

### "Deploy API Docs" didn't run after a main merge

`docs.yml` triggers on `workflow_run` of **CI completing on main with `conclusion == 'success'`**, from a push. A red CI on main blocks the docs deploy. This is exactly why `coverage` is `continue-on-error` (see the comment on that job in `ci.yml`): an informational threshold dip must not flip CI's conclusion to failure and starve the docs gate. Emergency redeploy: `gh workflow run docs.yml` (`workflow_dispatch` bypasses the CI gate, main-only).

### "Playground Smoke" is red

`playground-smoke.yml` runs on `deployment_status` from Vercel, loads the deployed playground headless, and requires the WASM kernel to reach `Ready` within 60s. A red here is a **CSP / COEP / COOP / asset-path** class regression that blocks engine init — not a build-class failure (the static build already passed).

### "OSV Scan" is red

`osv-scan.yml` scans `package-lock.json` for known-vulnerable versions. It splits by event: **`scan-pr` ("OSV Scan (report-only)")** on pull requests never fails the merge (findings surface in the Security tab only), while **`scan-main` ("OSV Scan (blocking)")** on push-to-main and the weekly cron fails closed. So a red OSV check on a PR is informational; a red one on main is a real gate. Fix a genuine finding by bumping the vulnerable transitive dep (lockfile surgery, see `git-pr-workflow`).

### Dependabot flags a security alert on a workspace `"*"` dependency

False positive. An internal devDep pinned to `"*"` (e.g. `brepjs-cad`'s `"brepjs-viewer": "*"`) is intentional — pinning it to a concrete version is what repeatedly broke `npm ci`. **Fix: raise the spec floor to `>=x.y.z` if the alert must be cleared — do not pin the spec or bump the lockfile.** Mechanism in the `companion-packages` skill.

### A release PR won't auto-merge

Expected during a release train: while the **root** brepjs release PR (branch `release-please--branches--main--components--brepjs`) is open, every **leaf** PR is held; leaves auto-merge only after root merges. The `brepjs-bim` PR also waits for an open `brepjs-families` PR. `brepjs-opencascade` is held **permanently** (manual, expensive WASM build). Mechanism: the `auto-merge` job in `release-please.yml`; deep dive in the `release-publishing` skill.

## Looks like a failure but isn't

- **`coverage` red on main**: informational only (`continue-on-error`, push-only, out of `ci-pass`). Not a gate. The thresholds are in `vitest.config.ts`.
- **benchmark "main install failed" warning**: `continue-on-error` on the main-baseline install so a broken main can't deadlock the PR that fixes it (`Install main branch dependencies` step of the `benchmark` job). The PR's own benchmark still runs; only the comparison is skipped.
- **benchmark shows a small change**: shared runners vary run-to-run. The job alternates 5 rounds of PR and main. A slower result fails the job only when its median ratio is above `REGRESSION_THRESHOLD_PCT` (25%). An error in a PR round also fails the job.
- **held release PRs**: opencascade always held; leaves held while root is open. See above.
- **`skipped` jobs**: a skipped `needs` result passes `ci-pass` — only `failure`/`cancelled` fail it.

## Blind spots — things CI never runs

- **No CI job runs these `alwaysExclude` files** (`vitest.config.ts`): `tests/brepkit-adapter.test.ts`, `tests/brepkit-validation.test.ts`, `tests/kernel-agreement.test.ts`, `tests/io-stress.test.ts`, and each `*.bench.test.ts` file in `benchmarks/` except `regression.bench.test.ts`. They rot silently, so run them locally when you touch that code. For the four test files, see "Excluded suites" in `writing-tests/references/multi-kernel.md`.
- **The other `alwaysExclude` entries are not blind spots**: `packages-verify`, `packages-viewer` and `packages-mesh2solid` run the tests of `brepjs-cad`, `brepjs-viewer` and `brepjs-mesh2solid`. `packages-verify` also runs the test of the `create-brepjs` template. `apps/` has no test files. The worktree and `node_modules` dirs are not repo code.
- **The `occt` project never runs in CI**: the gates are occt-wasm (`test`), brepkit (`test-brepkit`) and Manifold (`test-manifold`). Run `npm run test:occt` locally when touching that adapter.
- **`test-manifold` does not run every file**: `excludeTests` of `manifold` in `tests/helpers/kernelRegistry.ts` has the files that it leaves out. A change to the adapter can break a test there, and CI stays green. To run one of these files, first remove its line from `tests/helpers/manifoldExcludedFiles.ts` for that run.
- **`test-brepkit` skips the docs snippets**: it does not run `docs:extract-tests`, so `tests/docs/extracted.test.ts` runs on occt-wasm only.
- **No job runs ESLint on apps/playground**: `site-build` gates its types, its examples' types and its bundle, and `tests/playground*.test.ts` run in the `test` job. See `playground-examples`.

## Additional resources

Sibling skills (each fact lives in exactly one — link, don't duplicate):

- `release-publishing` — release-please serialization (root-before-leaves), OIDC filename binding, per-package dispatch recipes, republish recovery, concurrency/label races.
- `quality-gates` — check:patterns / knip / boundary rule details and baseline mechanics.
- `git-pr-workflow` — hooks, conventional commits, worktrees, merge / auto-merge, lockfile surgery.
- `companion-packages` — workspace deps, ETARGET / build order, workspace `"*"` specs.
- `writing-tests` — test skeleton, shard/coverage authoring, kernel divergence skips.
- `adding-operations` — the function-lookup gate and export surfaces.
- `playground-examples` — the three playground gates (types, geometry, thumbnail).
