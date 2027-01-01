# Architecture

## Overview

```
src/page.html ─┐
src/style.css ─┤
src/app.ts ────┼─ scripts/build.mjs ─→ index.html, fr/index.html, en/index.html, sitemap.xml
src/i18n/ ─────┤                       (one self-contained file per page)
scripts/head.mjs ┘
```

| File | Role | Good to know |
|---|---|---|
| `src/app.ts` | State, screen, mouse, keyboard, saving, diagnostics | The only module that wires everything together |
| `src/detection/` | Finds the photos and says whether the result is safe | Pure computation: no screen, no displayed text. See [detection.md](detection.md) |
| `src/types.ts` | `Scan`, `Box`, `Lot`, `Tag` | Every field is documented there |
| `src/metadata.ts` | Reads and writes Exif, XMP and IPTC in JPEG and PNG | Never touches the pixels |
| `src/folders.ts` | Folder watching, writing, numbering, remembered folders | Chrome and Edge API |
| `src/zip.ts` | Uncompressed ZIP file, and CRC | Replaces folders when the browser has no access to them |
| `src/dom.ts` | Typed `$("id")`, canvas creation | Lists every `id` in use |
| `src/store.ts` | `localStorage`, without crashing when the browser refuses | |
| `src/i18n/` | Texts, user guide, language choice | |
| `bench/` | Measures the reliability of detection on generated scans. See [detection.md](detection.md#benchmark) | Not part of the page |
| `src/browser.d.ts` | Types TypeScript does not know yet | |

No framework. `src/app.ts` keeps the state in variables and redraws with `render()`.

## State

- `scans`: loaded scans. `cur`: the displayed one. `sel`: index of the selected photo, or -1.
- `dir`: output folder. `inDir`: watched folder. `oldOut`, `oldIn`: those of the previous visit, waiting for the browser's permission.
- `busy`: a save is running. `document.body.inert` then blocks the page.

Questions asked about a scan:

| Function | Meaning |
|---|---|
| `whys(b)` | Reasons to doubt a photo, given the white border setting |
| `doubtful(s)` | Some doubt remains and the user has not approved the scan |
| `perfect(s)` | Approved, or no doubt and no frame touched |
| `sure(s)` | May be saved without asking |
| `need(s)` | Waiting for an action |
| `done(s)` | Already saved in this state |
| `intact(b)` | Ordinary photo kept whole: its file is copied as is |

A photo (`Box`) is a tilted rectangle: center, size, angle in radians, plus `rot` in quarter turns. Coordinates are those of the **original scan**. `full` is the edge of the paper, `inn` the edge of the image; both are `null` when the frame was placed by hand.

`snap()` records the state before a change, for Undo. `snap(true)` is for changes that do not put the frame in doubt: tag, caption, quarter turn.

After a state change: `render()` redraws everything, `count()` updates the message line, `bar()` only the save buttons.

## Life of a scan

1. **Arrival**: `add(files)`, from the button, drag and drop, or `watchDir()`. An already saved file is recognized by its name, size and date.
2. **Reduced copy**: `view`, 1,800 px at most, for the screen. Detection works on a reduction of at most 1,400 px.
3. **Detection**: `runDetect(s)` fills `boxes` and `page`. Frames placed by hand are kept.
4. **Review**: `verdict()` shows the banner. Enter calls `validate()`, which moves on to the next scan to check.
5. **Saving**: `save()` checks the year, the folder, and that no other tab is saving. `saveNow()` then reads the **original file again at full resolution** and crops with `cut()`. `grid()` aligns an upright frame to the pixels, so the copy is exact.
6. **Automatic saving**: when the box is ticked, `sweep()` saves and removes the scans that are `sure()`.

Scans are processed one at a time on purpose: at 600 dpi, each one uses a lot of memory.

## Written files

- **Name**: `name-001.jpg`, from the first free number. A file filled by a single photo (`lone`) keeps its name, followed by `-2`, `-3` if taken.
- **Format**: that of the scan, unless chosen otherwise. JPEG at 95%.
- **Corrections**: `s.files` remembers each written file and its date. It is replaced only if that date has not moved; otherwise a new file is created.
- **Without folder access**: a ZIP file.

Information written:

| Information | Where |
|---|---|
| Resolution | JFIF or `pHYs` |
| Typed year | Exif `DateTimeOriginal`, July 1 at noon |
| Keywords, caption | XMP `dc:subject`, `dc:description` |
| "Torn", "damaged" | Keywords, plus "to repair" and the red `xmp:Label` |

When the file holds a single photo, `inherit()` also carries over its date, caption, keywords and faces, whose coordinates follow the new frame. An unreadable block must never prevent saving.

## What the browser remembers

| Where | Key | Content |
|---|---|---|
| `localStorage` | `decoupe-reglages` | Name, year, keywords and settings |
| | `decoupe-vus` | Scans already saved |
| | `decoupe-zip` | Next number in a ZIP |
| | `decoupe-langue` | Chosen language |
| IndexedDB | database `decoupe-photos`, store `h` | Chosen folders: `in` and `out` |

These keys are in use: renaming them would make users lose their settings.

## Texts and languages

`src/i18n/fr.ts` defines the list of texts; `src/i18n/en.ts` is typed after it, so a missing text is a type error. In code, a text is `T.key`, or `T.key(value)` when it contains a value.

In `src/page.html`, keys are looked up in `T.page`:

| Attribute | Fills |
|---|---|
| `data-t` | The text |
| `data-t-html` | The content with its tags (our own files only, never user input) |
| `data-t-title`, `data-t-placeholder`, `data-t-aria-label` | The attribute of the same name |

`index.html` follows the remembered choice, then the browser language, then English. `fr/` and `en/` keep their language (`data-fixed`), for search engines.

### Adding a language

1. Copy `src/i18n/en.ts` and `src/i18n/guide.en.html`, then translate them.
2. Add the language to `LANGUAGES`, in `src/i18n/index.ts`.
3. Add `docs/apercu.xx.png` (1200 × 630) and `docs/demo.xx.png`, allow them in `.gitignore`, and complete the language lists in `tests/repository.spec.js`, `tests/languages.spec.js` and `tests/mobile.spec.js`.
4. Add the page to `lint:html` in `package.json`, and the `xx/` folder to `.prettierignore` and `eslint.config.js`.
5. Run `npm run build`. The menu, the `/xx/` address and the sitemap follow.

## Styling

`src/style.css` starts with the variables: colors, spacing, radii, sizes. Use them rather than hard-coded values.

- Blue is for actions and selection, never for a state.
- Green, orange and beige are states (good, to check, edited), always doubled by a word or a sign.
- One `.main` button per area; `.quiet` for secondary commands.
- Below 900 px wide or 620 px high, the page scrolls. Below 700 px wide is the phone version: one column, with the save button fixed at the bottom.
- Accessibility: WCAG 2.2 AA, checked by axe. Everything also works from the keyboard.

## Diagnostics

Settings, then "Copier le diagnostic" (copy diagnostics): `diagnose()` copies as JSON the settings, the frames, the reasons for doubt and edge profiles of the displayed scan. No image, no name, no caption. It is the first thing to ask for when a frame is wrong.

## Publishing

- **Site**: GitHub Pages serves the root of `main`. A push to `main` is live in about a minute.
- **CI**: `.github/workflows/ci.yml` (code, tests on four browsers, detection benchmark, workflow security) and `.github/workflows/codeql.yml`.
- **Search engines**: tags and sitemap in `scripts/head.mjs`, summary for assistants in `llms.txt`. The `.txt` file with a hexadecimal name is the public IndexNow key: do not delete it.
