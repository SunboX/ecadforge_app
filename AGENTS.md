# AGENTS

AI is welcome here, see [AI_POLICY.md](AI_POLICY.md).

## Project Overview

- Repository: `ECAD Forge` web application.
- Browser app source is in `src/`.
- Tests are in `tests/`.
- Specifications are in `spec/`.
- Documentation is in `docs/`.

## Build, Run, Test

- Install: `npm install`
- Run: `npm start`
- Open: `http://localhost:3000/`
- Test: `npm test`
- Deploy checks: `npm run check:structured-data` and `npm run build:static`

## Local Library Development

- Local sibling libraries used by the app, such as `../gerber-toolkit`, `../circuitjson-toolkit`, `../altium-toolkit`, `../kicad-toolkit`, `../pcb-scene3d-viewer`, and `../trislate`, are editable project source when they are available locally.
- When a change belongs in one of those libraries, change the library directly instead of adding app-side workarounds, overrides, adapters, or duplicated behavior.
- After changing a local library, run its repo-owned tests and the relevant app tests before reporting completion.

## STEP Import

- STEP models are read with Trislate, our importer in plain JavaScript modules (npm package `trislate`, https://github.com/SunboX/Trislate, sibling checkout `../trislate`). `pcb-scene3d-viewer` starts its import worker from `/node_modules/trislate/src/`.
- Do not add another STEP importer, a WebAssembly build, or a vendored copy.
- Never pre-compile Trislate. Its `src/` files are the ones that run, in Node.js, in tests, and with `npm start`. Only `npm run build:static` joins its modules, together with all others of the website, because the host drops connections when a page asks for hundreds of files.
- When a STEP model is read wrongly, fix the importer in Trislate and publish it, instead of repairing its meshes in the app or in the viewer.

## Fix Quality Rules

- Fixes must always address the general behavior, not a specific example, fixture, file, project, or test case.
- Do not implement workarounds, cheats, allowlists, hard-coded example handling, or special-case logic to make one sample pass.
- When you encounter existing workaround code, cheating behavior, or example-specific handling, rewrite it into general-purpose behavior immediately when it is in scope for the change.
- Keep fixes universal and structural: derive behavior from the underlying data model, format, protocol, or UI contract instead of matching known sample text, filenames, labels, or project identifiers.
- After fixing code, run the appropriate repo-owned tests and do not modify tests just to make a workaround pass.

## Coding Style & Naming Conventions

- Prettier settings are in `.prettierrc.json`: 4-space indent, single quotes, no semicolons, no trailing commas.
- Keep files under 1000 lines; split modules/classes when they grow.
- Keep each CSS file under 1000 lines; use `src/styles/` and keep `src/style.css` as entrypoint.
- Add JSDoc for every function/method, including private helpers.
- Add inline comments where non-obvious behavior needs context.
- Utility modules should use class-based organization with static methods when appropriate.
- For single-class modules, name the `.mjs` file in CamelCase to match the class name.
- For private internals, use ECMAScript private elements (`#privateField`, `#privateMethod`).
- Use getters/setters for controlled mutable state.
- Prefer `async/await` for naturally asynchronous operations.
- Use `main.mjs` as the browser entry module and keep the HTML script tag in sync.

## Testing Guidelines

- Use repo scripts only (`npm test`).
- After each code change, run `npm test` or do a UI sanity check.
- For every feature/fix/behavior change, add or update tests in `tests/`.
- Keep each test file under 1000 lines; split large suites into domain-based files when they grow.
- Keep tests focused on observable app behavior.
- Tests must use repo-owned fake schematics and fake PCB samples only; never depend on or mention real customer, vendor, or project identifiers in fixtures, test names, or assertions.
- Do not commit provided test files directly into the repository; extract only the minimum test information needed from them, obfuscate it, and keep only the obfuscated test data in embedded test data or repo-owned fake fixture helpers.
- Do not reintroduce native provided `.SchDoc` or `.PcbDoc` files under `tests/fixtures/altium/` or any similar repo path; keep only split, obfuscated, test-required pieces in code-owned loaders.
- Fixture helper APIs, fixture file names, and embedded labels must also stay obfuscated and non-source-descriptive; do not use source-descriptive helper names, file names, or any similarly guessable source-derived identifiers.
- Parser and renderer fixes must stay universal; never special-case a specific `.SchDoc`, fixture file name, or project identifier when normalizing behavior.
- Do not encode fixture-specific text phrases or library strings into production parser rules; derive behavior from generic structural signals only.

## Commit & Pull Request Guidelines

- Commit messages start with a prefix like `fix:`, `feature:`, `chore:` plus a short imperative summary.
- With every change, increment the app version in `package.json`.
- Keep merge request summaries concise and include test results.
- Attach screenshots for visual changes.

## Release & Deployment Gates

- After any package version bump, dependency update, or change that can affect SEO or deployment HTML, run `npm run sync:structured-data`, commit the generated `src/*.html` updates, and then verify `npm run check:structured-data`.
- Before pushing a release to `main`, run the local commands that mirror the `Deploy to FTP (main)` workflow for touched areas. For browser app or dependency changes this means at least `npm test`, `npm run check:structured-data`, and `npm run build:static`.
- After pushing `main`, inspect the triggered GitHub Actions run for the pushed commit with `gh run list --branch main --commit <sha>` and `gh run watch <run-id> --exit-status`.
- Do not report that a release is complete, deployed, or successful until the relevant GitHub Actions workflow has completed with conclusion `success`. If the GitHub release/tag exists but the deployment workflow fails or is still running, report that exact partial state instead of calling the release complete.

## Documentation Guidelines

- Keep root `README.md` as the entry point.
- Keep detailed docs in `docs/` and update them with behavior/architecture changes.
- Keep acceptance criteria and scope in `spec/`.

## Security & Configuration Tips

- Keep secrets out of Git; `.env` is gitignored.
- Validate user-provided input on both UI and server boundaries.
- Prefer local-first defaults; document any outbound network behavior explicitly.
