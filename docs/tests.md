# Tests

Playwright opens the published page in a real browser. Scans are generated on the spot: no image is stored in the repository.

| File | Checks |
|---|---|
| `tests/detection.spec.js` | Photos found, doubts reported, ordinary photos untouched |
| `tests/saving.spec.js` | Names, corrections, watched folder, remembered settings, ZIP, diagnostics |
| `tests/metadata.spec.js` | Date, caption, keywords and faces preserved |
| `tests/languages.spec.js` | Language choice, no French word in the English page |
| `tests/accessibility.spec.js` | WCAG 2.2 AA rules, and a full run from the keyboard |
| `tests/mobile.spec.js` | Phone: nothing overflows, save button visible |
| `tests/repository.spec.js` | No photo or e-mail in the repository, page tags, wording of French texts, paths cited in the docs |
| `tests/page.js` | Shared tools, not a test |

## Writing a test

```js
import { expect, six, test } from "./page.js";

test("ce que voit l'utilisateur, en une phrase", async ({ tool }) => {
  await tool.evaluate(async (photos) => add([await T.file(T.scan(photos), "scan.png")]), six);
  expect(await tool.evaluate(() => perfect(scans[0]))).toBe(true);
});
```

- Test names are in French and say what the user sees.
- `tool` is the opened page. The test fails if the page crashes or attempts a request.
- `answers` sets the replies to the page's questions (`answers.accept`) and records those asked (`answers.asked`).
- `tool.start()` reopens the page in the same profile, to check what is remembered.
- `six`: six tilted photos, a perfect scan.

Inside the page, `T` generates and reads back:

| Tool | Role |
|---|---|
| `T.scan(photos, options)` | A scan. Photos: center, size, angle `deg` in degrees, light band `band` |
| `T.leftover(options)` | An already cropped photo, with some paper left |
| `T.picture(w, h, seed, colour)` | A single image |
| `T.file(canvas, name, date)` | A PNG or JPEG file, depending on the name |
| `T.list`, `T.put`, `T.get` | Read and write in a folder |

`IN` and `OUT` are real private folders of the browser: the watched folder and the output folder.

To reach another function of the page, add it to `NAMES` in `tests/page.js`, and to the test `globals` in `eslint.config.js`. Prefer a user action when it is enough.

## When a test fails

- Run `npm run build`: tests read `index.html`.
- `npx playwright test mobile --headed` shows the page; `--trace on` records every step.
- In CI, the report is attached to the run for seven days.
- `CHANNEL=chrome` or `CHANNEL=msedge` uses the installed browser instead of Chromium.
- No test is retried automatically: an intermittent failure is a defect to fix.

Visual appearance is not tested. After a styling change, look at the page at 1280 and 390 px wide, empty and then with a scan.
