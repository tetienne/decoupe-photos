import { expect, six, test } from "./page.js";

// plus grand écart entre les coins trouvés et les vrais coins
function gap(box, truth) {
  const at = ({ cx, cy, w, h, a }) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => [
      cx + (i * w * Math.cos(a) - j * h * Math.sin(a)) / 2,
      cy + (i * w * Math.sin(a) + j * h * Math.cos(a)) / 2,
    ]);
  const real = at({ cx: truth.x, cy: truth.y, w: truth.w, h: truth.h, a: (truth.deg * Math.PI) / 180 });
  return Math.max(...at(box).map(([x, y]) => Math.min(...real.map(([u, v]) => Math.hypot(x - u, y - v)))));
}
const detect = (page, photos, options) =>
  page.evaluate(
    async ([p, o]) => {
      await add([await T.file(T.scan(p, o), "scan.png")]);
      const [s] = scans;
      return { boxes: s.boxes, page: s.page, perfect: perfect(s) };
    },
    [photos, options],
  );

test("six photos penchées : toutes trouvées, droites, sans bord blanc", async ({ tool }) => {
  const r = await detect(tool, six);
  expect(r.boxes).toHaveLength(6);
  expect(r.perfect).toBe(true);
  for (const truth of six) {
    expect(Math.min(...r.boxes.map((b) => gap(b, truth)))).toBeLessThan(5);
  }
});

test("une large bande claire ne coupe pas une photo en deux", async ({ tool }) => {
  const r = await detect(tool, [{ ...six[0], band: 26, deg: 1 }, ...six.slice(1)]);
  expect(r.boxes).toHaveLength(6);
});

test("deux photos qui se touchent ne sont jamais annoncées parfaites en un seul cadre", async ({ tool }) => {
  const r = await detect(tool, [
    { x: 300, y: 400, w: 300, h: 220, deg: 0 },
    { x: 636, y: 400, w: 300, h: 220, deg: 0 },
  ]);
  expect(r.boxes.length === 2 || !r.perfect).toBe(true);
});

test("une vitre vide ne donne aucune photo", async ({ tool }) => {
  const r = await detect(tool, []);
  expect(r.boxes).toHaveLength(0);
  expect(r.perfect).toBe(false);
});

test("une photo déjà découpée est recadrée, mais reste à vérifier", async ({ tool }) => {
  const r = await tool.evaluate(async () => {
    await add([await T.file(T.leftover({ left: 0 }), "ancienne.jpg")]);
    return { boxes: scans[0].boxes, perfect: perfect(scans[0]) };
  });
  expect(r.boxes).toHaveLength(1);
  expect(r.perfect).toBe(false);
  expect(gap(r.boxes[0], { x: 400, y: 324, w: 800, h: 600, deg: 0 })).toBeLessThan(8);
});

test("une photo ordinaire est gardée à l'identique", async ({ tool }) => {
  const r = await tool.evaluate(async () => {
    const f = await T.file(T.picture(1200, 900, 5, true), "vacances.jpg");
    dir = OUT;
    await add([f]);
    await save(todo());
    const copy = new Uint8Array(await (await T.get(OUT, "vacances.jpg")).arrayBuffer());
    const start = new Uint8Array(await f.arrayBuffer());
    return {
      whole: intact(scans[0].boxes[0]),
      same: copy.length === start.length && copy.every((v, i) => v === start[i]),
    };
  });
  expect(r).toEqual({ whole: true, same: true });
});

test("déplacer le cadre d'une photo ordinaire ne bloque pas la page", async ({ tool }) => {
  await tool.evaluate(async () => {
    dir = OUT;
    await add([await T.file(T.picture(1200, 900, 5, true), "village.jpg")]);
  });
  await expect(tool.locator("#verdict")).toContainText("Rien à découper");
  const stage = await tool.locator("#stage").boundingBox(),
    [x, y] = [stage.x + stage.width / 2, stage.y + stage.height / 2];
  await tool.mouse.move(x, y);
  await tool.mouse.down();
  await tool.mouse.move(x + 40, y + 20, { steps: 4 });
  await tool.mouse.up();
  await expect(tool.locator("#verdict")).toContainText("Modifié");
  await tool.click("#okb");
  await expect(tool.locator("#verdict")).toContainText("Vérifié");
  expect(await tool.evaluate(() => save(todo()))).toBe(true);
});
