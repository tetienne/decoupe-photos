import type { Note, Reason, Rect } from "./detection/index.ts";

export type Point = [number, number];
/** Gauche, haut, largeur, hauteur. */
export type Area = [number, number, number, number];

/** Étiquette d'état : déchirée, abîmée. */
export type Tag = "torn" | "worn";

/** Cadre d'une photo dans un scan. */
export interface Box extends Rect {
  id: number;
  /** quarts de tour */
  rot: number;
  /** bord du papier ; null si le cadre a été placé à la main */
  full: Rect | null;
  /** bord de l'image, sans le blanc */
  inn: Rect | null;
  /** raisons de douter */
  why: Reason[];
  /** photo ordinaire, rien à découper */
  asis: boolean;
  tags: Tag[];
  /** légende tapée ; absente si l'utilisateur n'y a pas touché */
  cap?: string;
}

/** Nom, année et mots-clés en vigueur à l'arrivée du scan. */
export interface Lot {
  name: string;
  year: string;
  kw: string;
}

/** Fichier écrit, et sa date juste après l'écriture (null dans un ZIP). */
interface Written {
  name: string;
  t: number | null;
}

export interface Scan {
  file: File;
  W: number;
  H: number;
  /** copie réduite, pour l'écran et la détection */
  view: HTMLCanvasElement;
  thumb: HTMLCanvasElement;
  boxes: Box[];
  /** doutes sur le scan entier */
  page: Note[];
  /** états précédents, pour annuler */
  hist: string[];
  lot: Lot;
  /** résolution inscrite dans le fichier, 0 si absente */
  ppi: number;
  /** légende déjà inscrite dans le fichier */
  cap: string;
  /** validé par l'utilisateur */
  ok: boolean;
  /** cadres changés à la main */
  touched: boolean;
  /** à ne pas enregistrer tout seul */
  hold: boolean;
  /** fichier déplacé ou supprimé */
  gone: boolean;
  /** le fichier ne contient qu'une photo : elle garde son nom */
  lone: boolean;
  /** enregistré puis retiré automatiquement */
  auto: boolean;
  /** photos comptées comme enregistrées au retrait */
  swept: number;
  /** état des cadres au dernier enregistrement */
  saved: string | null;
  dir: FileSystemDirectoryHandle | null;
  files: Record<string, Written>;
}
