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

/** Raisons de douter d'une photo. Ce sont des codes : le texte affiché est dans src/i18n. */
export type Reason =
  | "photo entière ou tirage"
  | "photo déjà découpée"
  | "un bord est peu visible"
  | "contour incertain"
  | "bord blanc incertain"
  | "trop près d'une autre photo"
  | "bord blanc très inégal"
  | "bord blanc trouvé sur 3 côtés seulement"
  | "coin manquant ou déchiré"
  | "forme inhabituelle"
  | "touche le bord du scan"
  | "le papier dépasse du scan"
  | "aucun fond visible autour"
  | "une autre photo semble posée dessus";

/** Raisons de douter du scan entier. */
export type Note =
  | "quelque chose reste hors des cadres"
  | "aucune photo trouvée"
  | "le nombre de photos est incertain"
  | "scan en niveaux de gris"
  | "résolution faible";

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
  why: Reason[];
}

export interface Analysis {
  boxes: Piece[];
  /** doutes sur le scan entier */
  page: Note[];
}

/** Lecture retenue pour le fichier. */
export interface Choice {
  boxes: { full: Rect; inn: Rect | null; torn: boolean; why: Reason[] }[];
  page: Note[];
  /** photo ordinaire, rien à découper */
  asis: boolean;
  /** photo déjà découpée, avec un reste de bord blanc */
  lone: boolean;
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
