// Ce que les modules de détection s'échangent
/** Image brute : 4 octets par pixel. */
export type Img = Pick<ImageData, "data" | "width" | "height">;

/** Rectangle penché : centre, taille et angle en radians. */
export interface Rect {
  cx: number;
  cy: number;
  w: number;
  h: number;
  a: number;
}

export interface Options {
  bg: string;
  /** seuil de teinte du papier : plus il est haut, plus le papier blanc est retrouvé */
  sens: number;
}

/** Contour de papier trouvé dans le scan. */
export interface Found extends Rect {
  rot: number;
  /** la photo couvre toute la vitre */
  whole?: boolean;
  /** séparée par calcul d'une photo qui la touche */
  glued?: boolean;
}

/** Image sans le bord blanc ; n = nombre de côtés trouvés. */
interface Inner extends Rect {
  n: number;
}

export interface Piece {
  full: Found;
  inn: Inner | null;
  /** coin ou bord déchiré */
  torn: boolean;
  /** bien délimitée, même si une voisine est proche */
  own: boolean;
  /** raisons de douter */
  why: string[];
}

export interface Analysis {
  boxes: Piece[];
  /** doutes sur le scan entier */
  page: string[];
}

/** Un côté du bord blanc : profondeur, clarté du papier, régularité, netteté. */
export interface Side {
  d: number;
  p: number;
  c: number;
  s: number;
  strong: boolean;
}

/** Un côté d'une photo déjà découpée : profondeur, visibilité, note, sombre resté dehors. */
export interface Border {
  d: number;
  v: number;
  s: number;
  o: number;
  S: Float32Array;
  O: Float32Array;
}

/** Écart au fond du scanner : chaleur et assombrissement. */
export interface Shade {
  w: number;
  l: number;
}

export interface Lid {
  dw: Float32Array;
  dl: Float32Array;
}

export type Range = [number, number];
