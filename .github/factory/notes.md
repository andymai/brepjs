## What you must not do

- Never remove or rename an export of a published package, and never change one so that code that uses it fails. This applies to the root package and to each package in `packages/`. When the brief needs such a change, report blocked and ask for the decision.
- Never publish a package. Do not edit a `version` in a `package.json` or in a `CHANGELOG.md`. release-please writes both, and for `brepjs-viewer` a person does it with the release.
- Never touch a release pull request or its branch. Its label is `autorelease: pending`, and only a person merges it.
- Do not mark a commit or a title as breaking. The title of the pull request becomes the commit on `main`, and release-please makes the next version number from it.

## Read first

- `CLAUDE.md` has the rules for the code, the kernels, the memory and the tests.
- Read `docs/architecture.md` when you add a file or an import between folders of `src/`.
- Read `docs/memory-management.md` when your change makes or returns a shape. Free each shape that your code makes and does not return, also in tests.
- `.greptile/config.json` has the rules that the reviewer of the pull request applies.

## Code

- Put new functionality in a `*Fns.ts` file first. Then add it to `src/topology/api.ts`.
- Return a `Result` in place of a throw in layers 2 and 3, unless the function next to it throws for the same kind of error.
- When you add or change an exported function, update its doc comment. Then run `npm run docs:generate-lookup` and `npm run format -- docs/function-lookup.md`, because the generator does not format its file.

## Tests

- Run the test files of the code that you changed with `npm run test:ci -- --maxWorkers=2 tests/<name>.test.ts`. `npx` is not on your allow list.
- For a change that can give a different result on another kernel, also run `npm run test:occt -- tests/<name>.test.ts` and `npm run test:brepkit -- tests/<name>.test.ts`. The known failures of brepkit are in `tests/knownFailures/brepkit.json`.
- Compare geometry with `toBeCloseTo(expected, precision)`, and make sure that each new solid is valid and has the correct volume.
- Do not add an entry for an existing test to `tests/knownFailures/`, `tests/helpers/kernelDivergences.ts`, `.pattern-baseline.json` or `.size-limit.json`, and do not remove a test or make it less strict. When that is the only way, say why in the pull request text.

## Before each commit

1. Run `npm run format`. It formats `src/` and `tests/`, so for a changed Markdown file or `*.config.ts` file run `npm run format -- <file>`. Then run `npm run validate`, which runs the type check, ESLint, the layer check, the format check and the tests of the changed files.
2. Run `npm run typecheck:tests` and `npm run check:patterns`.
3. Run `npm run knip` when you added, moved or removed an export or a file.
4. For a change in `packages/<name>` or `apps/<name>`, also run its checks:
   - When `.github/workflows/ci.yml` has a job for it, run the `npm run` commands of that job in the same order. The job builds the other packages first, and the type check fails without them. Leave out `eval`, `smoke` and `smoke:standalone`.
   - When it has no job, run the `typecheck`, `lint` and `test` scripts that its `package.json` has, with `npm run <script> --workspace=<folder>`, such as `--workspace=apps/playground`. When a module of this repo is missing, build that package first.
   - Here is no Chrome, so vitest skips the tests of `brepjs-cad` that make pictures. CI runs them. When your change can have an effect on them, say so in the pull request text.

## Pull request

- The title is a conventional commit of 100 characters or fewer. Its description starts with a lower-case letter and has no period at the end.
- Use the headings of `.github/pull_request_template.md`.
