# Découpe photos

Web page that finds each old photo in a scan, straightens it, removes its white border and saves one image per photo. Everything runs in the browser: no server, no request, no runtime dependency.

Audience: people digitizing hundreds of family prints, not developers. The tool must ask for as few actions as possible, and must never wrongly announce "Parfait" (perfect).

## Where to read what

| Topic | File |
|---|---|
| Modules, state, life of a scan, saving, texts, styling, publishing | [docs/architecture.md](docs/architecture.md) |
| Finding photos, judging whether the result is safe, changing a threshold | [docs/detection.md](docs/detection.md) |
| Writing and running tests, generating a scan, investigating a failure | [docs/tests.md](docs/tests.md) |
| What the user sees | `src/i18n/guide.en.html` |
| Public overview, measured reliability | [README.md](README.md) |

## Commands

Node.js 22.13 or later.

```sh
npm ci
npx playwright install chromium   # skip if a matching Chromium is already there
npm run build                     # after any change in src/ or scripts/
npm run check                     # everything CI checks, except the benchmark, npm audit and workflow security
npx playwright test saving        # one test file
npx playwright test -g "légende"  # one test by name
npm run bench                     # after any change in src/detection/: reliability on generated scans
npm run format                    # formatting
```

Tests open `index.html`, not `src/`: without `npm run build`, they check the old version.

## Rules

1. **No real photo in the repository**, which is public: no scan, no person's name, no family tree, no e-mail address. Only the four images in `docs/` are allowed, and they are computer-generated.
2. **No network request** from the page. No font, script or analytics from elsewhere. Tests fail on any request.
3. **Never edit by hand** `index.html`, `fr/index.html`, `en/index.html` or `sitemap.xml`: `npm run build` produces them. Commit them together with the sources.
4. **When in doubt, "À vérifier"** (to check). A needless warning costs one click; a badly cropped photo announced as perfect may go unnoticed.
5. **Never overwrite a file** the page did not write itself, or that has changed since.
6. **No displayed text in `src/app.ts`**: everything goes through `src/i18n/`, in French and English.
7. **French texts use neither "tu" nor "vous"**, in the page and in the README: use infinitives ("Choisir un dossier"). Short sentences, everyday words.
8. **A behavior change must be reflected** in both user guides, and where relevant in `README.md`, `llms.txt` and `docs/`.
9. Keep the copyright notice at the top of the pages: the MIT license requires it.

## Pitfalls

- **Pushing to `main` publishes the site**, even if CI fails: GitHub Pages does not wait for the tests. Run `npm run check` first.
- Reasons for doubt (`Reason`, `Note` in `src/detection/types.ts`) look like French text but are **codes**. Their prefix matters: `whys()` ignores those starting with "le papier" when the white border is removed, and those starting with "bord blanc" when it is kept.
- `T` is the current language's dictionary in `src/`, but the test toolbox in `tests/`. Never name a local variable `T`.
- Tests reach some functions of `src/app.ts` and `src/metadata.ts` **by name**. If two modules share a top-level name, esbuild renames one and the tests break. This is why the dictionary helpers are called `nScans`, `nPhotos`, `nSaved`.
- A new `id` in `src/page.html` must be added to the list in `src/dom.ts` before `$("id")` can read it.
- Call `snap()` **before** changing the frames of a scan, otherwise Undo breaks.
- Prettier touches neither the `.html` files in `src/` nor the `.md` files: in the page, whitespace is visible on screen.
- `showDirectoryPicker` does not exist in Firefox, in Safari or on iPhone. Guard everything that depends on it with `canDir`.

## Code style

- TypeScript and ESLint at their strictest. Fix the cause rather than disabling a rule; exceptions live in `eslint.config.js`, each with its reason.
- Code comments are in French and say why, not what the line does. Short names are fine in image calculations.
- No new runtime dependency. Exact versions in `package.json`, GitHub actions pinned by SHA.
- Commit messages in French: one line saying what changes for the user, then bullets if needed.
