import { expect, six, test } from "./page.js";

// Une photo déjà découpée qui contient une date, une légende, un mot-clé et un visage nommé
const prepare = (page) =>
  page.evaluate(() => {
    window.old = async (name = "ancienne.jpg") => {
      const rdf = "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
        face = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="${rdf}"><rdf:Description rdf:about=""
          xmlns:dc="http://purl.org/dc/elements/1.1/"
          xmlns:mwg-rs="http://www.metadataworkinggroup.com/schemas/regions/"
          xmlns:stArea="http://ns.adobe.com/xmp/sType/Area#"
          xmlns:stDim="http://ns.adobe.com/xap/1.0/sType/Dimensions#">
          <dc:subject><rdf:Bag><rdf:li>plage</rdf:li></rdf:Bag></dc:subject>
          <dc:description><rdf:Alt><rdf:li xml:lang="x-default">Été à la mer</rdf:li></rdf:Alt></dc:description>
          <mwg-rs:Regions rdf:parseType="Resource">
          <mwg-rs:AppliedToDimensions stDim:w="848" stDim:h="648" stDim:unit="pixel"/>
          <mwg-rs:RegionList><rdf:Bag><rdf:li><rdf:Description mwg-rs:Type="Face" mwg-rs:Name="Zoé">
          <mwg-rs:Area stArea:x="0.25" stArea:y="0.5" stArea:w="0.1" stArea:h="0.1" stArea:unit="normalized"/>
          </rdf:Description></rdf:li></rdf:Bag></mwg-rs:RegionList></mwg-rs:Regions>
          </rdf:Description></rdf:RDF></x:xmpmeta>`,
        f = await T.file(T.leftover(), name);
      return new File([await stamp(f, 300, "1938:08:14 10:00:00", face)], name, { type: f.type, lastModified: 1 });
    };
    window.read = async (name) => {
      const f = await T.get(OUT, name),
        m = await readMeta(f),
        x = m.xmp || "";
      return {
        caption: await readCaption(f),
        date: m.tiff ? exif(m.tiff, 1, 1, "").info.date : "",
        words: [...x.matchAll(/<rdf:li>([^<]*)<\/rdf:li>/g)].map((q) => q[1]),
        name: /mwg-rs:Name="([^"]*)"/.exec(x)?.[1],
        area: Object.fromEntries([...x.matchAll(/stArea:([xywh])="([^"]*)"/g)].map((q) => [q[1], Number(q[2])])),
      };
    };
    dir = OUT;
  });

for (const format of ["jpeg", "png"]) {
  test(`redécouper garde la date, la légende, les mots-clés et le visage (${format})`, async ({ tool }) => {
    await prepare(tool);
    const r = await tool.evaluate(async (fmt) => {
      $("fmt").value = fmt;
      await add([await old()]);
      await save(todo());
      return { m: await read(`ancienne.${fmt === "png" ? "png" : "jpg"}`), b: scans[0].boxes[0] };
    }, format);
    expect(r.m).toMatchObject({ caption: "Été à la mer", date: "1938:08:14 10:00:00", words: ["plage"], name: "Zoé" });
    // le visage doit rester sur le même point de l'image
    expect(r.m.area.x).toBeCloseTo((0.25 * 848 - (r.b.cx - r.b.w / 2)) / r.b.w, 2);
    expect(r.m.area.y).toBeCloseTo((0.5 * 648 - (r.b.cy - r.b.h / 2)) / r.b.h, 2);
  });
}

test("une année tapée remplace la date, sauf si c'est déjà la bonne", async ({ tool }) => {
  await prepare(tool);
  await tool.fill("#year", "1938");
  await tool.evaluate(async () => add([await old("a.jpg")]));
  await tool.fill("#year", "1950");
  await tool.evaluate(async () => {
    scans[0].lot.year = "1938";
    await add([await old("b.jpg")]);
    await save(todo());
  });
  expect((await tool.evaluate(() => read("a.jpg"))).date).toBe("1938:08:14 10:00:00");
  expect((await tool.evaluate(() => read("b.jpg"))).date).toBe("1950:07:01 12:00:00");
});

test("des informations abîmées n'empêchent pas l'enregistrement", async ({ tool }) => {
  await prepare(tool);
  const names = await tool.evaluate(async () => {
    const f = await T.file(T.leftover(), "x.jpg"),
      bad = await stamp(f, 300, "", "<x:xmpmeta pas fini", new Uint8Array([73, 73, 42, 0, 255, 255, 255, 127]));
    await add([new File([bad], "abimee.jpg", { type: "image/jpeg" })]);
    await save(todo());
    return T.list(OUT);
  });
  expect(names).toEqual(["abimee.jpg"]);
});

test("la légende tapée est inscrite telle quelle, photo par photo", async ({ tool }) => {
  await prepare(tool);
  await tool.evaluate(async (p) => add([await T.file(T.scan(p), "scan.png")]), six);
  const fields = tool.locator("#crops textarea");
  await expect(fields).toHaveCount(6);
  await fields.nth(1).fill("Mémé & Pépé <1936>, « au bal »");
  await fields.nth(1).press("Enter");
  await tool.click("#save");
  await expect(tool.locator("#msg")).toContainText("6 photos enregistrées");
  const captions = await tool.evaluate(async () => {
    const out = [];
    for (const n of await T.list(OUT)) {
      out.push((await read(n)).caption);
    }
    return out;
  });
  expect(captions).toEqual(["", "Mémé & Pépé <1936>, « au bal »", "", "", "", ""]);
});

test("une légende existante s'affiche et peut être effacée", async ({ tool }) => {
  await prepare(tool);
  await tool.evaluate(async () => add([await old()]));
  const field = tool.locator("#crops textarea");
  await expect(field).toHaveValue("Été à la mer");
  await field.fill("");
  await tool.evaluate(() => save(todo()));
  expect((await tool.evaluate(() => read("ancienne.jpg"))).caption).toBe("");
});

test("changer la légende d'un fichier IPTC retire l'ancienne et garde le reste", async ({ tool }) => {
  await prepare(tool);
  const r = await tool.evaluate(async () => {
    // bloc IPTC tel que l'écrivent les logiciels photo : date (2:55) et légende (2:120)
    const text = (t) => [...new TextEncoder().encode(t)],
      field = (n, t) => [0x1c, 2, n, 0, text(t).length, ...text(t)],
      data = [...field(55, "19330801"), ...field(120, "Été à la ferme")],
      block = new Uint8Array([
        ...text("8BIM"),
        4,
        4,
        0,
        0,
        0,
        0,
        0,
        data.length,
        ...data,
        ...(data.length % 2 ? [0] : []),
      ]),
      f = await T.file(T.leftover(), "ferme.jpg");
    await add([new File([await stamp(f, 300, "", "", null, block)], "ferme.jpg", { type: "image/jpeg" })]);
    const before = scans[0].cap;
    $("crops").querySelector("textarea").value = "Les moissons";
    $("crops").querySelector("textarea").dispatchEvent(new Event("input"));
    await save(todo());
    const { iptc } = await readMeta(await T.get(OUT, "ferme.jpg"));
    return { before, after: (await read("ferme.jpg")).caption, left: new TextDecoder().decode(iptc) };
  });
  expect(r.before).toBe("Été à la ferme");
  expect(r.after).toBe("Les moissons");
  expect(r.left).toContain("19330801");
  expect(r.left).not.toContain("ferme");
});
