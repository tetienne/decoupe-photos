# Detection

`src/detection/` takes pixels and returns frames, with the reasons to doubt them. There is no AI recognition: several independent measurements must agree.

Exports, in `src/detection/index.ts`:

| Function | File | Answers |
|---|---|---|
| `analyse(img, opt)` | `src/detection/analyse.ts` | Where are the photos in the scan, and is it safe? |
| `plain(img, A)` | `src/detection/ordinary.ts` | Is this an ordinary photo, with nothing to crop? |
| `framed(img)` | `src/detection/ordinary.ts` | Is a print visible inside this photo? Below 10, maybe |
| `alone(img, A)` | `src/detection/leftover.ts` | Is this an already cropped photo, with some white border left? |
| `single(img)` | `src/detection/leftover.ts` | The raw measurement behind `alone`, for diagnostics |

`isGray`, `profile` and `toGray`, in `src/detection/pixels.ts`, read or change pixels for the page.

## Order of decisions

`runDetect()`, in `src/app.ts`, calls:

1. `analyse`: always. It handles the general case, a scan of the whole glass.
2. `plain`: if true, one frame covers the whole image, and the file will be copied as is.
3. `alone`: otherwise, if the white border is to be removed and `analyse` has a doubt. Its result is always "À vérifier" (to check).

## Inside `analyse`

1. **Background** (`lid`, `src/detection/paper.ts`): the scanner lid is modeled as a smooth surface, to absorb color variations across the glass.
2. **Paper** (`detect`, `src/detection/paper.ts`): old paper is warmer than the background, meaning red minus blue is higher. A shadow stays neutral. Hence the need to scan in color. On a dark background, only lightness counts.
3. **Shapes** (`src/detection/masks.ts`): mask cleanup, then connected shapes.
4. **Touching photos** (`src/detection/touching.ts`): `split`, `stairs`, then `seam`, from simplest to finest.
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
3. Compare the frames before and after on many varied scans: light and dark background, yellowed and white paper, tilted, touching and torn photos, pale skies. The repository has no benchmark: build one outside the repository, with the tools in `tests/page.js`.
4. Watch first the photos **wrongly declared perfect**, and only then the number of needless warnings.

Known hard cases: paper as white as the background, touching photos, very bright sky without a white border, print photographed on a table.
