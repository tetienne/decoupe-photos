// Choisit la bonne lecture du fichier : scan de la vitre, photo ordinaire ou photo déjà découpée
import { analyse } from "./analyse.ts";
import { alone } from "./leftover.ts";
import { framed, plain } from "./ordinary.ts";
import { isGray } from "./pixels.ts";
import type { Choice, Img, Options } from "./types.ts";

/** cut : le bord blanc est à retirer. */
export function decide(img: Img, opt: Options, cut: boolean): Choice {
  const A = analyse(img, opt);
  if (plain(img, A)) {
    const full = { cx: img.width / 2, cy: img.height / 2, w: img.width, h: img.height, a: 0 };
    return {
      boxes: [{ full, inn: null, torn: false, why: framed(img) < 10 ? ["photo entière ou tirage"] : [] }],
      page: [],
      asis: true,
      lone: false,
    };
  }
  const gray = opt.bg === "light" && isGray(img.data),
    one = cut ? alone(img, A) : null;
  let { boxes, page }: Pick<Choice, "boxes" | "page"> = A;
  if (one) {
    const { sides, ...full } = one;
    page = [];
    boxes = [
      {
        full,
        inn: { ...full },
        torn: false,
        why: Math.min(...sides) < 0.3 ? ["photo déjà découpée", "un bord est peu visible"] : ["photo déjà découpée"],
      },
    ];
  }
  return { boxes, page: gray ? [...page, "scan en niveaux de gris"] : page, asis: false, lone: one !== null };
}
