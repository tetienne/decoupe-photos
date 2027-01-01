/** Éléments de la page : demander un nom absent de cette liste est une erreur de type. */
interface Elements {
  auto: HTMLInputElement;
  back: HTMLButtonElement;
  back2: HTMLButtonElement;
  bg: HTMLSelectElement;
  clear: HTMLButtonElement;
  code: HTMLSpanElement;
  crops: HTMLElement;
  diag: HTMLButtonElement;
  dir: HTMLButtonElement;
  drop: HTMLDivElement;
  edge: HTMLSelectElement;
  file: HTMLInputElement;
  fin: HTMLDivElement;
  fin1: HTMLElement;
  fin2: HTMLSpanElement;
  fmt: HTMLSelectElement;
  gclose: HTMLButtonElement;
  guide: HTMLDialogElement;
  help: HTMLButtonElement;
  help2: HTMLButtonElement;
  intro: HTMLDivElement;
  kw: HTMLInputElement;
  lang: HTMLSelectElement;
  list: HTMLDivElement;
  loupe: HTMLCanvasElement;
  more: HTMLButtonElement;
  msg: HTMLDivElement;
  name: HTMLInputElement;
  okb: HTMLButtonElement;
  only: HTMLInputElement;
  open: HTMLButtonElement;
  open2: HTMLButtonElement;
  open3: HTMLButtonElement;
  opts: HTMLDivElement;
  qh: HTMLDivElement;
  qn: HTMLSpanElement;
  redo: HTMLButtonElement;
  redoall: HTMLButtonElement;
  save: HTMLButtonElement;
  saveall: HTMLButtonElement;
  scans: HTMLElement;
  sens: HTMLSelectElement;
  snd: HTMLInputElement;
  stage: HTMLDivElement;
  tone: HTMLSelectElement;
  undo: HTMLButtonElement;
  unzoom: HTMLButtonElement;
  verdict: HTMLDivElement;
  vt: HTMLSpanElement;
  watch: HTMLButtonElement;
  year: HTMLInputElement;
}

export const $ = <K extends keyof Elements>(id: K): Elements[K] => {
  const e = document.getElementById(id);
  if (!e) {
    throw Error(`élément absent : ${id}`);
  }
  return e as Elements[K];
};

export const mk = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

export const pen = (c: HTMLCanvasElement, options?: CanvasRenderingContext2DSettings) => {
  const x = c.getContext("2d", options);
  if (!x) {
    throw Error("le navigateur ne peut plus dessiner");
  }
  return x;
};
