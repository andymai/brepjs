---
name: release-publishing
description: This skill should be used when operating releases or npm publishing in brepjs — cutting or merging a release-please PR, recovering a failed npm publish, or deciding whether a commit may carry a breaking marker. Trigger phrases include "release PR", "release-please", "autorelease: pending", "publish to npm", "npm publish failed", "republish", "ETARGET from a leaf release PR ordered ahead of root", "version bump", "why did the major version bump", "breaking change commit", "trusted publisher", "dry_run", "release tag", "manifest conflict", or editing .github/workflows/publish-*.yml or release-please-config.json.
---

# Releases and npm publishing

Every release in this repo flows through one workflow: `.github/workflows/release-please.yml`. Its inline comments are the canonical deep documentation — read them before changing anything. This skill is the operator's playbook: how a normal release flows, the hard rules that prevent outages, and the recovery recipes when a step fails.

## Mental model

- **release-please, manifest mode.** Versions live in `.release-please-manifest.json`; managed packages are declared in `release-please-config.json`. On every push to `main`, release-please opens/updates a per-package release PR (`separate-pull-requests: true`), bumping the version and CHANGELOG from Conventional Commits.
- **Managed and unmanaged packages.** Managed: root `.` (`brepjs`), `packages/brepjs-opencascade`, `packages/brepjs-voxel-wasm`, `packages/brepjs-cad`, `packages/brepjs-bim`, `packages/brepjs-sheetmetal`, `packages/brepjs-families`, `packages/brepjs-mesh2solid`, `packages/create-brepjs`. `release-please-config.json` is the list of record. NOT managed by release-please: `brepjs-viewer` (versioned/published manually — see below), `packages/brepjs-voxel` and `packages/brepjs-manifold` (unpublished), and `packages/brepjs-vscode` (private).
- **release-please does not change dependency ranges.** `release-please-config.json` has `plugins: []`. The leaves that depend on `brepjs` declare a `>=` floor, and only a normal commit changes it. Some comments in `release-please.yml` and `ci.yml` describe a `node-workspace` plugin. Ignore them, because the config does not have it.
- **npm auth is OIDC trusted publishers, bound to workflow filenames.** Each package's publish authenticates via an npm trusted publisher tied to a specific `.github/workflows/publish-*.yml` filename. Renaming a publish workflow breaks auth silently.
- **Each job that publishes to npm has `environment: npm-publish`.** That GitHub environment accepts `main` and tags that match `*-v*`. A dry run uses a job with no environment and no `id-token: write`, so it runs from any branch. Give the publish job of a new package the same `environment`.

## How a normal release flows

1. Commits land on `main` with Conventional-Commit subjects (enforced by commitlint — see `commitlint.config.js`, `.husky/commit-msg`; format detail lives in the **git-pr-workflow** skill).
2. The `release-please` job (App token, `googleapis/release-please-action@v5`) opens or updates release PRs labeled `autorelease: pending`.
3. The `auto-merge` job serializes **root before leaves**: it lists open `autorelease: pending` PRs and, per branch name:
   - `*--components--brepjs-opencascade` → **permanently held** (manual, expensive WASM build).
   - root branch `release-please--branches--main--components--brepjs` → `gh pr merge --auto --squash` (merges first).
   - any other leaf → **held while a root release PR is open**; merged on a later run after root lands. `brepjs-bim` is also held while a `brepjs-families` release PR is open.
4. Root release PR merges. On `release-please--*` branches, `ci.yml` skips the paths-filter and runs only `release-install-check` (`npm ci --ignore-scripts`). `ci-pass` treats skipped jobs as pass, so `--auto` completes.
5. `publish-brepjs` runs inline in `release-please.yml`: `npm ci && npm run build && npm publish --provenance` (OIDC). This is the ONLY package published inline.
6. Merging bumps `main`. The next release-please run auto-merges the held leaf PRs. The run after a leaf merge creates its release tag, and the job of each **auto-publishing** leaf dispatches its own workflow (`publish-brepjs-<pkg>.yml` or `publish-create-brepjs.yml`) with `-f dry_run=false --ref <release-tag>`. (`brepjs-opencascade` is the exception — always manual via `publish-opencascade.yml`; `brepjs-voxel-wasm` has no publish workflow.)

Leaves dispatch against the **immutable release tag** release-please just created, never `main`: the dispatch API accepts a tag but rejects a raw SHA, and the tag pin avoids publishing the wrong commit if another push lands mid-window.

## Hard rules

| Rule                                                                                                                                                                                                                                                                                                                           | Why                                                                                                                                                             | Where                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Never put `!`/`BREAKING CHANGE` on a commit unless intentionally breaking the `brepjs` public API.                                                                                                                                                                                                                             | The root version is 1.0 or later, so a breaking commit on a path outside `exclude-paths` makes the next root release a major version.                           | `.release-please-manifest.json`                              |
| Root `exclude-paths` are `apps`, `tests` and every `packages/*` workspace, so a satellite-only or test-only commit never bumps root. A breaking commit touching root `docs/`, `README.md`, `scripts/`, or `.github/` still majors root.                                                                                        | Every non-excluded path attributes to the root component, and attribution uses the PR's changed-file list, not the squash commit's (see `publish-pipeline.md`). | `exclude-paths` in `release-please-config.json`              |
| Never rename or move a `publish-*.yml` file without re-registering the npm trusted publisher for that package.                                                                                                                                                                                                                 | OIDC auth is bound to the exact filename; a rename makes `npm publish` fail auth.                                                                               | comments in each `publish-*.yml`                             |
| Never merge a leaf release PR while the root `brepjs` release PR is open.                                                                                                                                                                                                                                                      | An early leaf merge can put the root PR in conflict on the shared manifest.                                                                                     | `auto-merge` job in `release-please.yml`                     |
| Never cancel an in-flight Release Please run.                                                                                                                                                                                                                                                                                  | Cancelling mid-publish leaves a tagged-but-unpublished release; the concurrency group queues, never cancels.                                                    | `concurrency` in `release-please.yml`                        |
| Manual publish dispatches default to `dry_run: true` (build-only). A real publish needs `-f dry_run=false`, from `main` or from the release tag of the package (`--ref <release-tag>`). `require-release-ref` stops a publish from any other ref. release-please makes no tags for `brepjs-viewer`, so publish it from `main`. | A bare dispatch is a safe smoke build.                                                                                                                          | every `publish-*.yml`, `.github/actions/require-release-ref` |
| `brepjs-opencascade` is always manual.                                                                                                                                                                                                                                                                                         | ~60-min Docker WASM build from `ghcr.io/andymai/opencascade.js:v8` (needs `GHCR_TOKEN`).                                                                        | `publish-opencascade.yml`                                    |

## Recovery playbook

**Root `brepjs` publish failed (release tagged, npm empty).** Do NOT re-run the failed push job — release-please would try to re-tag. Instead re-dispatch the whole workflow in republish mode:

```
gh workflow run release-please.yml -f republish=true
```

This skips the `release-please` job and runs only `publish-brepjs` against the `package.json` version of the ref: `main` by default, or the release tag with `--ref`. It publishes at once, because this workflow has no `dry_run` input. Republish covers **root brepjs only**.

**A leaf publish failed (`brepjs-cad`/`bim`/`sheetmetal`/`families`/`mesh2solid`/`create-brepjs`).** Re-dispatch that leaf's own publish workflow against the release tag:

```
gh workflow run publish-brepjs-<pkg>.yml -f dry_run=false --ref <release-tag>
```

The workflow of `create-brepjs` has no `brepjs-` prefix:

```
gh workflow run publish-create-brepjs.yml -f dry_run=false --ref <release-tag>
```

**`brepjs-opencascade` needs publishing.** Manual only:

```
gh workflow run publish-opencascade.yml -f dry_run=false --ref <release-tag>
```

**Conflicted release PRs (serializer bypassed — e.g. a human merged a leaf early).** Not tooled; manual fix. For each still-open release PR: merge `main` into its branch, take the union of `.release-please-manifest.json` (keep every package's highest intended version), resolve CHANGELOG/package.json, push. Then let the `auto-merge` job re-arm on the next run.

**`npm install`/CI fails with ETARGET after a merge.** No published version satisfies a range in a workspace manifest. Compare the range in the error with `npm view <package> version`. If root has a release tag but is not on npm, republish root (above). If not, lower the floor to a published version and open a fix PR. Related consumer-side symptoms are covered in **ci-triage** and **companion-packages**.

**Pack validation failed (`prepack`).** Root `npm pack`/`npm publish` runs `scripts/validate-pack.sh` (wired as `prepack`, with `prepublishOnly: npm run build`). It fails when the package has more files than `MAX_FILES` in that script, or has any `.d.ts.map` sidecar. Inspect with `npm pack --dry-run --ignore-scripts` after a build. Without `--ignore-scripts`, the command runs the `prepack` check again. `.d.ts.map` files mean `declarationMap` got re-enabled — check `vite.config.ts`.

## Package publish matrix

| Package              | Managed?                 | Auto-merge?       | Auto-publish?               | Publish route                                    |
| -------------------- | ------------------------ | ----------------- | --------------------------- | ------------------------------------------------ |
| `brepjs` (root)      | yes                      | yes (first)       | yes, inline                 | `release-please.yml` job `publish-brepjs` (OIDC) |
| `brepjs-cad`         | yes                      | yes (after root)  | yes, dispatched             | `publish-brepjs-cad.yml`                         |
| `brepjs-bim`         | yes                      | yes (after root)  | yes, dispatched             | `publish-brepjs-bim.yml`                         |
| `brepjs-sheetmetal`  | yes                      | yes (after root)  | yes, dispatched             | `publish-brepjs-sheetmetal.yml`                  |
| `brepjs-families`    | yes                      | yes (after root)  | yes, dispatched             | `publish-brepjs-families.yml`                    |
| `brepjs-mesh2solid`  | yes                      | yes (after root)  | yes, dispatched             | `publish-brepjs-mesh2solid.yml`                  |
| `create-brepjs`      | yes                      | yes (after root)  | yes, dispatched             | `publish-create-brepjs.yml`                      |
| `brepjs-opencascade` | yes                      | **held (manual)** | **manual only**             | `publish-opencascade.yml` (Docker WASM)          |
| `brepjs-voxel-wasm`  | yes (bumps `Cargo.toml`) | yes (after root)  | **no workflow, not on npm** | none                                             |
| `brepjs-viewer`      | **no**                   | n/a               | manual                      | `publish-brepjs-viewer.yml`                      |
| `brepjs-voxel`       | no                       | n/a               | not published               | none                                             |

Build prerequisites baked into the publish workflows: `brepjs-cad` restores OCCT WASM (`scripts/ensure-wasm.sh`, 3× retry) then builds root + `brepjs-viewer` + itself (viewer is a build-time devDep whose dist is bundled into the `brepjs-cad` build output). `bim`, `families`, `sheetmetal` and `mesh2solid` build root `brepjs` first (their `vite-plugin-dts` needs root's emitted types), and `bim` then builds `brepjs-families`. `create-brepjs` has no build step. The Rust engine of `mesh2solid` is the committed build in `wasm/`, so its publish needs no Rust toolchain. `brepjs-viewer` uses `npm ci --ignore-scripts` and publishes `--access public`.

## Notes and gotchas

- **release-please does not manage `brepjs-viewer`.** Set its version by hand and publish it with `publish-brepjs-viewer.yml`.
- **The Claude-plugin marketplace version is independent of the npm version.** release-please does not bump `packages/brepjs-cad/.claude-plugin/plugin.json`; the plugin version and the npm `brepjs-cad` version move separately.
- **Docs deploy is not release-triggered.** `.github/workflows/docs.yml` chains off successful CI on `main` (`workflow_run`); emergency redeploy is a main-only `workflow_dispatch`.
- **`npm unpublish` is never available for `brepjs`.** The published satellites (`brepjs-bim`, `brepjs-families`, `brepjs-sheetmetal`, `brepjs-mesh2solid`, `brepjs-cad`) declare a `>=` floor for `brepjs`, and npm refuses to unpublish a version that any registry package depends on, even inside the 72-hour window; only `npm deprecate` is offered. A mistaken release therefore stays: annotate its changelog section and GitHub release notes instead (brepjs 20.0.0, 2026-09-21, was a no-op major kept this way). Rewinding the manifest is not an option either, since the version remains on the registry.
- **First publish of a new package.** The repo `.npmrc` sets `provenance=true`, so a local `npm publish` stops with "Automatic provenance generation not supported for provider: null". Either pass `--provenance=false`, or run `npm stage publish` and approve the staged version with 2FA on npmjs.com. Until the approval finishes, a direct publish of that version gets 409 "Cannot publish over previously staged version". Then bind the trusted publisher to the package's `publish-*.yml` and allow the publish action (a stage-only permission gives 403 "OIDC permission denied for this action" in CI). Last, register the package in `release-please-config.json`, the manifest and `release-please.yml` (#2703 is the pattern). release-please then cuts a release from the package history at once.
- **`scripts/publish-all.sh` is a legacy manual OTP fallback** (opencascade → root only, `--no-provenance`). The OIDC workflows supersede it; use only as a local last resort, and note it does not cover cad/bim/sheetmetal/viewer.

## Additional resources

- Commit format and the `!` decision: `git-pr-workflow` skill.
- CI job failure modes (npm ci EUSAGE/ETARGET, release PR won't merge, publish red): `ci-triage` skill.
- Which package to edit and how a change ripples to consumers: `companion-packages` skill.
- Canonical deep reference: the inline comments in `.github/workflows/release-please.yml`.
