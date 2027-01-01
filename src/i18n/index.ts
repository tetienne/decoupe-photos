// Langue de la page : celle choisie dans le menu, sinon celle du navigateur, sinon l'anglais.
// Ajouter une langue : copier en.ts et guide.en.html, traduire, puis l'inscrire dans LANGUAGES.
import { store } from "../store.ts";
import { en } from "./en.ts";
import { fr } from "./fr.ts";

export const LANGUAGES = {
  fr: { label: "Français", locale: "fr_FR", texts: fr },
  en: { label: "English", locale: "en_US", texts: en },
};
type Language = keyof typeof LANGUAGES;
type PageText = keyof typeof fr.page;

const known = (l: string | null | undefined): l is Language =>
    l !== null && l !== undefined && Object.hasOwn(LANGUAGES, l),
  first = (): Language => {
    const { lang, dataset } = document.documentElement;
    // fr/ et en/ gardent la langue de leur adresse
    if (dataset["fixed"] !== undefined && known(lang)) {
      return lang;
    }
    const chosen = store.get("decoupe-langue"),
      own = navigator.language.toLowerCase().split("-")[0];
    return known(chosen) ? chosen : known(own) ? own : "en";
  };

/** Textes de la langue en cours. */
export let T: typeof fr = fr;

/** Passe la page dans une langue. Les textes qui dépendent de l'état restent à redessiner. */
function show(l: Language) {
  T = LANGUAGES[l].texts;
  document.documentElement.lang = l;
  for (const e of document.querySelectorAll<HTMLElement>("[data-t]")) {
    e.textContent = T.page[e.dataset["t"] as PageText];
  }
  // textes avec des balises : ils viennent de nos propres fichiers, jamais de l'utilisateur
  for (const e of document.querySelectorAll<HTMLElement>("[data-t-html]")) {
    e.innerHTML = T.page[e.dataset["tHtml"] as PageText];
  }
  for (const name of ["title", "placeholder", "aria-label"]) {
    for (const e of document.querySelectorAll(`[data-t-${name}]`)) {
      e.setAttribute(name, T.page[e.getAttribute(`data-t-${name}`) as PageText]);
    }
  }
}

/** Remplit le menu des langues, affiche le code de celle en cours, et prévient quand la langue change. */
export function languages(menu: HTMLSelectElement, code: HTMLElement, changed: () => void) {
  const now = first();
  menu.replaceChildren(
    ...Object.entries(LANGUAGES).map(([l, { label }]) => {
      const o = new Option(label, l, l === now, l === now);
      o.lang = l;
      return o;
    }),
  );
  menu.addEventListener("change", () => {
    if (known(menu.value)) {
      store.set("decoupe-langue", menu.value);
      show(menu.value);
      code.textContent = menu.value.toUpperCase();
      changed();
    }
  });
  show(now);
  code.textContent = now.toUpperCase();
}
