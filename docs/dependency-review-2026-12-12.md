# Website dependency review, 12 December 2026

The starting point was `a5b20ee`. Of the 32 direct packages, 19 have newer versions and 8 stay at their previous versions. The release workflow replaces five packages with `git-cliff` and the GitHub CLI already available on the runner.

Bun applies the three-day release delay in `bunfig.toml`. Dependabot's seven-day delay applies to automated proposals. Use `bun outdated` to check availability and `bun install --frozen-lockfile` to reproduce this selection.

## Astro and production assets

| Package            | Previous → selected | Effect on this site                                                                                                                                                                                                        |
| ------------------ | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| astro              | 7.3.7 → 7.4.14      | Adds build timings and parallel prerendering. Also fixes stale asset links on cached pages, variable font fallbacks, collection renames and HTML escaping. Lighthouse now records timings. See the migration checks below. |
| @astrojs/mdx       | 8.1.1 → 8.1.6       | Updates Sätteri and relaxes internal Astro pins. Enabled static optimization with `a` excluded so BlogPostContent can still replace external links. Checked the visible text of all four articles and the link attributes. |
| @astrojs/rss       | 4.0.19 → 4.0.20     | Preserves numeric strings in custom XML. The feeds now use the localized blog as the channel URL and declare their own URLs with Atom self links. Both languages have browser coverage.                                    |
| @astrojs/sitemap   | 3.7.4 → 3.7.7       | Fixes chunk rewriting and locale matching. Emit only the XHTML extension. Keep the serializer because the built-in matcher pairs identical paths and article translations use different slugs.                             |
| @playform/compress | 0.2.5 → 0.2.6       | Updates Sharp, SVGO, Pipe and deepmerge-ts. Skip a second pass over Astro's generated AVIF and WebP files. Static photos, icons and Open Graph images still go through the compressor.                                     |
| astro-compressor   | 1.3.0 → 2.0.1       | Adds worker threads and per-file hooks. The defaults cover gzip, Brotli and Zstandard. Node 26 resolves the package imports. Removed the Dependabot exclusion for 2.x. See the Bun runner test below.                      |
| astro-og-canvas    | 0.13.2 → 0.13.3     | Updates entities from 8 to 9. The renderer is unchanged. Reuse its content-addressed image cache in Verify. Four local Open Graph PNGs passed the build check.                                                             |
| canvaskit-wasm     | 0.42.0              | No newer stable version. The renderer loads the full WASM binary by package path. Keeping the direct dependency lets the resolver find it without relying on hoisting.                                                     |
| sharp              | 0.35.5 → 0.35.6     | Fixes memory leaks during decoding, animation extension and buffer transfer, plus ICC handling. Keep existing dimensions and encoding settings. The asset script also imports Sharp directly.                              |
| tailwindcss        | 4.3.3 → 4.3.5       | Fixes nested scope handling, group and peer invalidation and color fallbacks. Removed the custom scrollbar utility after confirming Tailwind emits the same declaration.                                                   |
| @tailwindcss/vite  | 4.3.3 → 4.3.5       | Fixes reloads for scanned files and bundled development mode. Scoped scanning to `src/` to exclude class names found in documentation. This removed 3,384 HTML bytes across nine pages (395 bytes with Brotli).            |

Two local builds with all 26 Astro image transforms cached measured 8.15 s and 1.99 s in the PlayForm hook before and after the exclusion. A recursive comparison of the output directories found identical files. All 82 files in each compression format decompressed to their original bytes. These measurements cover the hook on this machine. CI timings will vary.

## Astro 7 migration and build behavior

The starting point already used Astro 7.3.7. The checks below include features available before 7.4 and decisions from the v7 migration guide.

- **Compiler and routing.** Vite 8, the Rust compiler and Sätteri work with these components and MDX posts. There are no obsolete experimental flags, custom container renderers, Astro DB imports, internal transition imports or conflicts with the reserved `src/fetch.ts` path. Navigation uses native document transitions.
- **Whitespace.** A trial with JSX whitespace compression joined visible words, including the Spanish greeting. Retain HTML whitespace handling in Astro and Prettier. The trial saved only 352 Brotli bytes across nine pages.
- **CSS.** Adopted the guide’s browser targets for Lightning CSS. The production build now retains WebKit mask declarations for the hero and company list. The isolated change added 68 Brotli bytes across the site.
- **Pagination.** Astro’s `paginate()` provides slices, page numbers and previous and next links. Its `format` callback formats links only. The rest parameter also has to match the public paths `/blog/`, `/blog/page/2/` and their Spanish equivalents. Numbered links reuse the generated URLs. A page advertises another language only if that page exists.
- **Incremental builds.** Article keys combine the collection digest with the translated article ID. Listing keys track the displayed fields, page URLs and availability of the alternate language. Without a digest the article is rendered on every build. Both keys include the middleware digest because Astro skips middleware when it restores a page. Verify caches the manifest, reusable output, image transforms and OG images for subsequent runs of the same PR. Lighthouse and release jobs start clean.
- **Parallel rendering.** Two workers match the two-core verification runner. Both parallel prerendering and incremental builds are experimental. Leave `build.concurrency` at 1 because larger values disable incremental caching. Use `bun run build --force --timings` to bypass reuse.
- **Other 7.4 APIs.** Local Inter uses Astro’s built-in font provider, which implements the new properties callback. This site has no custom provider, static redirect pages, separate server image service, adapter or fetch handler that needs the new APIs.

### Build checks

An isolated build with 21 posts per language generated three pages per language with 10, 10 and 1 entries. It produced no `/page/1/` or bare `/2/` routes. The next build restored all 48 blog pages. Editing one title and body invalidated two pages. Renaming that post invalidated three, including its translation. Removing the extra Spanish page removed its alternate link from the English listing and the sitemap. Removing all test posts pruned the extra pages.

The browser suite builds a temporary site with 11 English posts and 21 Spanish posts. It verifies numbered links and the missing English alternate on the last Spanish page. A second build changes only the middleware and checks that both listings and articles reflect the edit.

The real site restored all six blog pages. A recursive comparison of the forced and incremental output directories found identical files. The check covered the two feeds, sitemap, four Open Graph images and 82 files in each compression format. The separate `bunx --bun --no-install playwright test --reporter=failures` experiment made Bun 1.4.5 run the preview server, which could not resolve `#/compressor.js` in astro-compressor 2.0.1. The project command `CI=true bun run test:browser` passed under Node.

## Development and release tooling

| Package                                   | Previous → selected          | Effect on this site                                                                                                                                                                                                                 |
| ----------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| @astrojs/check                            | 0.9.10 → 0.9.12              | Restores CLI argument handling and fixes watch mode for specific project paths. No argument padding was present. Keep the Astro-aware checker for components and virtual modules.                                                   |
| typescript                                | 6.0.3                        | Check accepts TypeScript 5 or 6. Volar 2.4.33 also requires a version below 7. Revisit 7.0.2 when both ranges allow it.                                                                                                             |
| @playwright/test                          | 1.64.0 → 1.65.2              | Waits for elements to leave inert subtrees and refines accessible names. Tested the new Bun runner and failures reporter. Forcing Bun broke preview startup. Kept the standard Node runner and added localized feed and MDX checks. |
| vitest                                    | 5.1.0 → 5.1.2                | Improves matcher diffs, fixture teardown and setup error reporting. Release tests run git-cliff against a temporary Git repository. The existing suite fits in a single run without extra caching.                                  |
| oxlint                                    | 1.93.0 → 1.97.0              | Adds type-aware assignment checks, Vitest spacing rules and JSDoc rules. Tested `--type-check` alongside `--type-aware`. It reported unresolved Astro imports, so Astro still handles type checking.                                |
| oxlint-tsgolint                           | 7.0.2006 → 7.0.2009          | Meets Oxlint’s minimum of 7.0.2008. Fixes recursive array checks and conditional types. The existing type-aware lint command exercises the updated engine.                                                                          |
| prettier                                  | 3.10.1 → 3.10.2              | Fixes ignored class field formatting and file type detection. The updated configuration passed the repository-wide formatting check.                                                                                                |
| @prettier/plugin-oxc                      | 0.2.4                        | No new release. Prettier selects Oxc for JavaScript and TypeScript with this plugin loaded. No parser overrides are needed for those files.                                                                                         |
| prettier-plugin-astro                     | 1.1.2                        | No new release. Keep the explicit Astro parser and HTML whitespace mode in sync with Astro’s `compressHTML: true`.                                                                                                                  |
| prettier-plugin-packagejson               | 3.1.0                        | No new release. The plugin formats and sorts the manifest, including the new development dependency. No second sorting tool is needed.                                                                                              |
| prettier-plugin-tailwindcss               | 0.8.1                        | No new release. Configured `tailwindStylesheet` to load the v4 theme and utilities from the actual CSS entry point. Keep this plugin last.                                                                                          |
| husky                                     | 9.1.7                        | No new release. The pre-commit hook uses the installed lint-staged binary with `--no-install`. Tested the hook with staged Astro, TypeScript and MJS files in a temporary repository.                                               |
| lint-staged                               | 17.6.0 → 17.7.0              | Improves recovery of partially staged edits and three-way retries. Serialize overlapping tasks so Oxlint reads Prettier’s output and include MJS configuration files in linting.                                                    |
| @commitlint/cli                           | 21.2.4 → 21.3.0              | Handles Git comment settings, symlinked repositories and whitespace more accurately. Verified the most recent commit range with the existing CI command.                                                                            |
| @commitlint/config-conventional           | 21.2.4 → 21.3.0              | Uses the updated rule set. Per-type scope lists are now possible, but the repository has no such scope policy.                                                                                                                      |
| badge-maker                               | 6.0.0                        | No new release. Keep the existing Lighthouse score labels and coloring. The badge tests exercise SVG generation.                                                                                                                    |
| semantic-release                          | 25.0.9 → removed             | Its default installation includes the npm publisher and its bundled CLI even for GitHub-only projects.                                                                                                                              |
| @semantic-release/commit-analyzer         | 13.0.1 → removed             | The commit parsers in `cliff.toml` select release-worthy changes.                                                                                                                                                                   |
| @semantic-release/release-notes-generator | 14.1.1 → removed             | The git-cliff template groups fixes, features, performance changes, reverts and breaking changes.                                                                                                                                   |
| @semantic-release/github                  | 12.0.10 → removed            | GitHub CLI creates a release targeting the build commit. The job no longer requests issue or pull request write permissions.                                                                                                        |
| @semantic-release/exec                    | 7.1.0 → removed              | Actions runs the build and passes the tag to the deployment and badge jobs.                                                                                                                                                         |
| git-cliff                                 | New direct dependency 2.14.2 | Calculates the next tag and renders Markdown release notes from local Git history.                                                                                                                                                  |
| Bun in CI                                 | 1.4.0 → 1.4.5                | Includes runtime fixes and security updates. The pinned Bun installs the frozen lockfile and runs package scripts. Node runs the Astro, Playwright and release CLIs.                                                                |

## Compatibility and audit follow-up

- Astro 7.5.1, MDX 8.2.0, sitemap 3.7.8 and Playwright 1.66.0 were inside the three-day delay. Upgrade Astro and MDX together because MDX 8.2.0 requires Astro 7.5 or later. The new collection metadata option is experimental. It could help Markdown plugins that need collection context, which the current posts do not use.
- Remove the deepmerge-ts, sharp and svgo overrides because PlayForm now selects the required versions. PostCSS selects nanoid 3.3.20. cosmiconfig resolves js-yaml 4.3.3.
- Keep yaml 2.9.1 for its recursive merge limit. Override css-what to 8.1.0 until SVGO and css-select accept the patched ESM parser. Check SVG output again when removing this override.

### GitHub releases and dependency inventory

The initial update reduced 75 advisories to 26, all from npm bundled by the release toolchain. Switching to git-cliff removed that entire dependency path and the temporary local plugin override. A clean install passed both audits. The dependency snapshot contained 604 entries, including platform binaries, with no missing dependency links.

On a push to main, git-cliff calculates a tag from the full Git history. Reverting or reapplying a published change triggers a patch. An unreleased change and its revert cancel each other. Reapplying it before publication restores the original version bump. An existing tag skips the build, release and deployment. For a new tag the workflow generates notes, builds the site and uploads the artifact before publishing. GitHub CLI targets the exact commit that produced the artifact. Cloudflare Pages deploys that artifact and Lighthouse attaches the badges to the same release. The job posts no PR comments.

To preview the next tag locally, run `bun scripts/release-notes.ts --bumped-version`. To preview notes, run `bun scripts/release-notes.ts --bump`. Replaying the 33 releases in the 2.x series reproduced every tag. The configuration also skipped an already tagged commit and a maintenance-only change.

CI uses Node 26. The site also supports Node 24 from 24.14.0, which added the package import syntax used by astro-compressor. Local builds passed on 24.23.0 and 26.15.0.

## Local verification

| Command                                                                                                                             | Result                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun install --frozen-lockfile` and `bun outdated`                                                                                  | Reproduced the lockfile. Four packages are age-limited and TypeScript is peer-limited.                                                                                  |
| `bun run build --force --timings` and `bun run build --timings`                                                                     | Nine HTML pages. An isolated run with only the cache paths from Verify restored all six blog pages and produced identical blog output. The hosted workflow has not run. |
| `bun run test scripts/release.test.ts` and `bun run test`                                                                           | All 14 release tests passed, as did all 68 tests in eight files.                                                                                                        |
| `CI=true bun run test:browser`                                                                                                      | 25 checks passed across desktop and mobile Chromium.                                                                                                                    |
| `bun run dev`                                                                                                                       | Local HTTP checks returned 200 for the home page, both blog indexes, a post and the Spanish feed.                                                                       |
| `bun run check`, `bun run lint`, `bun run fmt` and `git diff --check`                                                               | Passed. Astro reported zero errors, warnings or hints across 118 files.                                                                                                 |
| `bunx --no-install commitlint --from HEAD~1 --to HEAD` and `sh .husky/pre-commit`                                                   | Passed. The staged-file test ran separately in a temporary repository.                                                                                                  |
| `actionlint` and `zizmor --offline --persona=pedantic --strict-collection --collect=workflows --collect=dependabot --color=never .` | Passed using zizmor 1.29.0 with one existing suppression.                                                                                                               |
| `bun audit --prod` and `bun audit`                                                                                                  | Zero advisories in 341 production packages and 563 packages overall.                                                                                                    |

## Upstream references

- Version selection and release notes — https://git-cliff.org/docs/usage/bump-version/ and https://git-cliff.org/docs/configuration/git/
- Release targets and Node compatibility — https://cli.github.com/manual/gh_release_create and https://nodejs.org/en/blog/release/v24.14.0
- Migration and pagination — https://docs.astro.build/en/guides/upgrade-to/v7/ and https://astro.build/blog/astro-710/
- Incremental builds and CI — https://docs.astro.build/en/reference/experimental-flags/incremental-build/ and https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching
- MDX optimization and feeds — https://docs.astro.build/en/guides/integrations-guide/mdx/#optimize and https://docs.astro.build/en/recipes/rss/
- Tailwind sources and sorting — https://tailwindcss.com/docs/detecting-classes-in-source-files and https://github.com/tailwindlabs/prettier-plugin-tailwindcss
- Formatting and hooks — https://github.com/withastro/prettier-plugin-astro and https://github.com/lint-staged/lint-staged and https://typicode.github.io/husky/how-to.html

- Astro features and fixes — https://astro.build/blog/astro-740/ and https://github.com/withastro/astro/blob/main/packages/astro/CHANGELOG.md
- Integrations — https://github.com/withastro/astro/blob/main/packages/integrations/mdx/CHANGELOG.md and https://github.com/withastro/astro/blob/main/packages/integrations/sitemap/CHANGELOG.md
- Feeds and type checks — https://github.com/withastro/astro/blob/main/packages/astro-rss/CHANGELOG.md and https://github.com/withastro/astro/blob/main/packages/language-tools/astro-check/CHANGELOG.md
- Image and compression packages — https://registry.npmjs.org/@playform/compress/0.2.6 and https://registry.npmjs.org/astro-og-canvas/0.13.3 and https://registry.npmjs.org/astro-compressor/-/astro-compressor-2.0.1.tgz and https://sharp.pixelplumbing.com/changelog/v0.35.6/
- CSS — https://github.com/tailwindlabs/tailwindcss/blob/main/CHANGELOG.md
- Browser and unit tests — https://playwright.dev/docs/release-notes#version-165 and https://github.com/vitest-dev/vitest/releases/tag/v5.1.1 and https://github.com/vitest-dev/vitest/releases/tag/v5.1.2
- Lint and format — https://github.com/oxc-project/oxc/blob/main/npm/oxlint/CHANGELOG.md and https://github.com/oxc-project/tsgolint/releases and https://github.com/prettier/prettier/blob/main/CHANGELOG.md
- Commit checks — https://github.com/conventional-changelog/commitlint/releases/tag/v21.3.0 and https://github.com/lint-staged/lint-staged/releases/tag/v17.7.0
- Runtime and bundled packages — https://bun.com/blog/bun-v1.4.5 and https://registry.npmjs.org/npm/12.2.3
- Parser fixes — https://github.com/advisories/GHSA-4x64-245j-54h4 and https://github.com/eemeli/yaml/releases/tag/v2.9.1
