# Detection

`src/detection/` takes pixels and returns frames, with the reasons to doubt them. There is no AI recognition: several independent measurements must agree.

Exports, in `src/detection/index.ts`:

| Function | File | Answers |
|---|---|---|
| `decide(img, opt, cut)` | `src/detection/decide.ts` | Which reading of the file to keep? The entry point, used by the page and the benchmark |
| `analyse(img, opt)` | `src/detection/analyse.ts` | Where are the photos in the scan, and is it safe? |
| `plain(img, A)` | `src/detection/ordinary.ts` | Is this an ordinary photo, with nothing to crop? |
| `framed(img)` | `src/detection/ordinary.ts` | Is a print visible inside this photo? Below 10, maybe |
| `alone(img, A)` (internal) | `src/detection/leftover.ts` | Is this an already cropped photo, with some white border left? |
| `single(img)` | `src/detection/leftover.ts` | The raw measurement behind `alone`, for diagnostics |

`profile` and `toGray`, in `src/detection/pixels.ts`, read or change pixels for the page. `plain`, `framed` and `single` are exported only for the diagnostics.

## Order of decisions

`decide()` calls:

1. `analyse`: always. It handles the general case, a scan of the whole glass.
2. `plain`: if true, one frame covers the whole image, and the file will be copied as is.
3. `alone`: otherwise, if the white border is to be removed and `analyse` has a doubt. Its result is always "À vérifier" (to check).

## Inside `analyse`

1. **Background** (`lid`, `src/detection/paper.ts`): the scanner lid is modeled as a smooth surface, to absorb color variations across the glass.
2. **Paper** (`detect`, `src/detection/paper.ts`): old paper is warmer than the background, meaning red minus blue is higher. A shadow stays neutral. Hence the need to scan in color. On a dark background, only lightness counts.
3. **Shapes** (`src/detection/masks.ts`): mask cleanup, then connected shapes.
4. **Touching photos** (`src/detection/touching.ts`): `split`, `stairs`, then `seam`, from simplest to finest. Two sheets side by side let a thin line of background show between them: `seam` cuts on that line.
5. **Rectangle** (`fit`, `src/detection/geometry.ts`): angle and sides. A tear does not shrink the frame, a speck of dust does not enlarge it.
6. **Very white paper** (`grow`): each side is pushed out to the real edge.
7. **White border** (`inner`, `src/detection/border.ts`): looks for a straight, sharp line on each side. Four lines: the image is cropped. Three very sharp lines and white on the fourth side: three sides are cropped, and a doubt is raised. Otherwise the print is kept whole. An edge is never guessed.
8. **Checks** (the rest of `analyse`): detection runs again with two nearby sensitivities; if the number of photos or an outline changes, a doubt is raised. Scan edges, tears, corners, neighbors, unusual shapes and anything left outside the frames are checked too.

With no reason in `why` or in `page`, the scan is "Parfait" (perfect).

## Conventions

- **Sides**: 0 top, 1 right, 2 bottom, 3 left, in every array.
- **Units**: pixels of the image received (1,400 px at most). Express a distance threshold as a share of `m`, the short side of the photo, or `M`, the long side of the scan.
- **Common variables**: `W`, `H`, `D` for width, height and pixels; `w` and `l` for warmth and lightness; `dw` and `dl` for their distance from the background.
- **`sens`**: 6 by default, 9 for very white paper, 3 when too much background is kept. The higher it is, the more pale paper is found.
- **Pixel reads**: `noUncheckedIndexedAccess` is off in this folder only. Make sure yourself that a read stays inside the image.

## Adding a reason for doubt

1. Add it to `Reason` (one photo) or `Note` (the whole scan), in `src/detection/types.ts`.
2. Choose its prefix carefully: "le papier" and "bord blanc" are filtered depending on the white border setting (`whys()`).
3. Write its text in `src/i18n/fr.ts` and `src/i18n/en.ts`; TypeScript reports a missing one. The text says what to look at or what to do.

## Changing detection

A threshold that helps one scan often hurts others. Before changing one:

1. Start from the diagnostics of the scan at fault (see [architecture.md](architecture.md#diagnostics)): `essais` shows what each method answers, `profils` what happens around each edge.
2. Reproduce the case with a generated scan, and turn it into a test in `tests/detection.spec.js`.
3. Run `npm run bench` and compare (see below).
4. Watch first the photos **wrongly declared perfect**, and only then the number of needless warnings.

## Benchmark

`bench/scans.js` draws scans by calculation, each with its known answer: paper color, lighting, gaps, tears, pale skies and so on. Same seed, same scan. `bench/run.js` runs `decide()` on them and compares with `bench/results.json`.

| Command | Effect |
|---|---|
| `npm run bench` | Half of the scans, about a minute. This is what CI runs |
| `npm run bench -- --full` | All scans |
| `npm run bench -- ciel` | Only the cases whose name contains "ciel", with the distance and doubts of every photo |
| `npm run bench -- --save` | All scans, then records the new results |

- **Well cropped**: every corner is less than 7 px away from the expected corner, in an image 1,400 px long.
- **It fails** when more photos or scans are wrongly declared perfect, or when fewer photos are well cropped. Do not save worse results to make it pass: explain the trade-off first.
- After a deliberate change, save, commit `bench/results.json` with the code, and update the figures in `README.md`.
- To add a case, add a line to `CASES` in `bench/scans.js`, then save.
- The scans are simulations. Good figures do not prove that real scans work: ask for a diagnostics export when in doubt.

Known hard cases: paper as white as the background, touching photos, very bright sky without a white border, print photographed on a table.
