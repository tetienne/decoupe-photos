// Textes en français. Ce fichier fixe la liste des textes que chaque langue doit fournir.
import type { Note, Reason } from "../detection/index.ts";
import type { Lot, Tag } from "../types.ts";
import guide from "./guide.fr.html";

const s = (n: number) => (n > 1 ? "s" : ""),
  nPhotos = (n: number) => `${n} photo${s(n)}`,
  nScans = (n: number) => `${n} scan${s(n)}`,
  nSaved = (n: number) => `${nPhotos(n)} enregistrée${s(n)}`,
  WORD: Record<keyof Lot, string> = { name: "le nom", year: "l'année", kw: "les mots-clés" };

// Textes fixes de la page, désignés dans page.html par data-t, data-t-title, etc.
const page = {
  title: "Découpe photos : découper automatiquement les photos d'un scan",
  open: "Ajouter des scans",
  watch: "Surveiller un dossier de scans",
  undo: "Annuler",
  undoTip: "Annuler la dernière modification (Ctrl+Z, ou Cmd+Z sur Mac)",
  more: "Réglages",
  help: "Mode d'emploi",
  source: "Code source sur GitHub",
  lang: "Langue",
  name: "Nom",
  year: "Année",
  yearTip: "Facultatif. Sert à classer les photos par date dans LightCraft.",
  dir: "Choisir où enregistrer les photos",
  dirTip: "Choisir le dossier où enregistrer les photos découpées",
  auto: "Enregistrer automatiquement les scans parfaits",
  autoTip: "Les scans sans aucun doute sont enregistrés puis retirés de la liste. Il ne reste que ceux à regarder.",
  clear: "Retirer les scans enregistrés",
  save: "Enregistrer",
  optSaved: "Photos enregistrées",
  edge: "Bord blanc",
  edgeCut: "retirer",
  edgeKeep: "garder",
  tone: "Teinte",
  toneOrig: "d'origine",
  toneBw: "noir et blanc",
  fmt: "Format",
  fmtSame: "comme le scan",
  kw: "Mots-clés",
  kwTip: "Séparés par des virgules. Ajoutés à toutes les photos enregistrées.",
  kwExample: "famille, Bretagne",
  saveall: "Enregistrer aussi les scans à vérifier",
  optDetect: "Détection des photos",
  bg: "Fond du scanner",
  bgLight: "blanc",
  bgDark: "noir",
  sens: "Détection",
  sensAuto: "automatique",
  sensWhite: "papier très blanc",
  sensLoose: "trop de fond gardé",
  redo: "Relancer la détection de ce scan",
  redoall: "Relancer pour tous les scans non enregistrés",
  optMisc: "Divers",
  snd: "Son à chaque scan surveillé",
  diag: "Copier le diagnostic",
  diagTip: "Copie des mesures à coller dans un message. Ni photo, ni nom de fichier, ni légende.",
  scans: "Scans",
  only: "À vérifier seulement",
  back: "↩ Scan précédent",
  unzoom: "Vue entière (Échap)",
  addMore: "Ajouter d'autres scans",
  backLast: "↩ Revenir au dernier scan validé",
  drop: "Déposer les scans ici",
  intro: "Les vieilles photos d'un scan sont découpées, redressées et débarrassées de leur bord blanc automatiquement.",
  steps: `<li>Poser plusieurs photos sur la vitre, face vers le bas. Laisser 1 cm entre elles et avec les bords.</li>
<li>Scanner en couleur, à 600 ppp, en PNG ou en JPEG.</li>
<li>Déposer les fichiers ici, ou surveiller le dossier où le scanner les range. Chaque photo reçoit un cadre : vert si tout va bien, orange s'il faut vérifier.</li>
<li>Vérifier les cadres orange, puis cliquer sur Enregistrer.</li>`,
  pick: "Choisir des scans",
  crops: "Photos du scan affiché",
  close: "Fermer",
  guide,
};

/** Ce qu'il faut regarder sur une photo. */
const reasons: Record<Reason, string> = {
  "photo entière ou tirage": "Photo à garder entière, ou vieux tirage sur une table ? Valider, ou tracer un cadre.",
  "photo déjà découpée": "Photo déjà découpée : vérifier les quatre bords.",
  "un bord est peu visible": "Un bord se confond avec le papier : le cadre est peut-être un peu large.",
  "contour incertain": "Le cadre suit-il bien les bords ? Sinon, tirer les ronds blancs.",
  "bord blanc incertain": "Reste-t-il du bord blanc, ou manque-t-il un morceau de l'image ?",
  "trop près d'une autre photo": "Une autre photo est tout près : vérifier que le cadre n'en prend pas un bout.",
  "bord blanc très inégal": "Le bord blanc est inégal : vérifier que l'image est entière.",
  "bord blanc trouvé sur 3 côtés seulement": "Un des quatre côtés est incertain : vérifier les quatre.",
  "coin manquant ou déchiré": "Un coin semble manquer : photo abîmée, ou cadre trop grand ?",
  "forme inhabituelle": "Photo très allongée : y en a-t-il deux dans le cadre ?",
  "touche le bord du scan": "La photo touche le bord du scan : elle est peut-être coupée.",
  "le papier dépasse du scan": "Le papier dépasse du scan : son bord est coupé.",
  "aucun fond visible autour": "Pas de fond visible autour : vérifier les quatre bords.",
  "une autre photo semble posée dessus": "Une autre photo semble posée dessus.",
};

/** Ce qu'il faut regarder sur le scan entier. */
const notes: Record<Note, string> = {
  "quelque chose reste hors des cadres": "Quelque chose reste hors des cadres",
  "aucune photo trouvée": "Aucune photo trouvée : tracer un cadre à la souris",
  "le nombre de photos est incertain": "Le nombre de photos est incertain",
  "scan en niveaux de gris": "Scan en niveaux de gris : à refaire en couleur",
  "résolution faible": "Scan peu détaillé : à refaire à 600 ppp",
};

/** Mots-clés inscrits dans les fichiers, et boutons sous chaque photo. */
const tags: Record<Tag, string> = { torn: "déchirée", worn: "abîmée" };

export const fr = {
  /** Textes pour les moteurs de recherche et les liens partagés ; ils ne s'affichent pas dans la page. */
  seo: {
    description:
      "Outil gratuit pour découper, redresser et retirer le bord blanc des vieilles photos scannées à plusieurs. Dans le navigateur, sans envoyer les photos sur Internet.",
    imageAlt: "Dessin d'un scan de quatre vieilles photos, chacune entourée d'un cadre vert",
    browsers: "Chrome ou Edge pour enregistrer dans un dossier ; Firefox et Safari avec un fichier ZIP",
    features: [
      "Détecte chaque photo d'un scan",
      "Redresse les photos penchées",
      "Retire le bord blanc",
      "Signale les cadres à vérifier",
      "Surveille le dossier du scanner",
      "Reprend les photos déjà mal découpées",
      "Inscrit la date, la légende et les mots-clés dans les fichiers",
    ],
  },
  page,
  reasons,
  notes,
  tags,
  toRepair: "à réparer",

  // état d'un scan
  lost: "Fichier perdu",
  checked: "Vérifié",
  toCheck: "À vérifier",
  edited: "Modifié",
  whole: "Entière",
  perfect: "Parfait",
  photos: nPhotos,
  noName: "sans nom ni année",
  tally: (bad: number, good: number) => `${bad} à vérifier · ${good} bon${s(good)}`,

  // bandeau
  lostLong: "⚠ Fichier du scan modifié ou supprimé : retirer ce scan de la liste, puis l'ajouter de nouveau.",
  nothingToCut: "✓ Rien à découper : photo gardée telle quelle",
  checkedLong: (n: number) => `✓ Vérifié : ${nPhotos(n)}`,
  perfectLong: (n: number) => `✓ Découpage parfait : ${nPhotos(n)}`,
  editedLong: "✎ Modifié",
  toCheckLong: (l: number[]) => `⚠ À vérifier${l.length ? ` : photo${s(l.length)} ${l.join(", ")}` : ""}`,
  approveToSave: "À valider pour l'enregistrer.",
  approveIfRight: "Si le cadre convient, valider.",
  okNext: "C'est bon, scan suivant",
  okLast: "C'est bon",
  okNone: "Aucune photo ici, continuer",
  nextToCheck: "Prochain scan à vérifier",

  // carte d'une photo
  photo: (i: number) => `Photo ${i}`,
  pixels: (w: number, h: number) => `${w} × ${h} pixels`,
  doubleClick: "Double-clic : agrandir",
  enlarge: (i: number) => `Agrandir, photo ${i}`,
  rotate: (i: number) => `Pivoter d'un quart de tour, photo ${i}`,
  remove: (i: number) => `Supprimer le cadre, photo ${i}`,
  ofPhoto: (t: string, i: number) => `${t}, photo ${i}`,
  tagTip: "Étiquette lue par LightCraft",
  caption: (i: number) => `Légende, photo ${i}`,
  captionExample: "Légende : qui, où, quand…",
  removeScan: "Retirer ce scan de la liste",
  scanLabel: (f: string) => `Scan ${f}`,

  // boutons qui changent
  saveN: (n: number) => `Enregistrer ${nPhotos(n)}`,
  saveUpdate: "Mettre à jour le dossier",
  saveTip: "Enregistrer les scans parfaits et les scans vérifiés.",
  saveTipCheck: "Vérifier d'abord les scans orange.",
  savedIn: (d: string) => `Photos : ${d}`,
  stopWatching: (d: string) => `Ne plus surveiller « ${d} »`,
  resumeWatching: (d: string) => `Reprendre la surveillance de « ${d} »`,

  // écran de fin
  finished: (n: number, watching: boolean) => `✓ ${watching ? "" : "Terminé : "}${nSaved(n)}`,
  inFolder: (d: string) => `Dans le dossier « ${d} ».`,
  waitingNext: "En attente du prochain scan.",

  // ligne de message : chaque texte est une phrase complète
  stayHere: "Les photos restent sur cet ordinateur.",
  waitingIn: (d: string) => `En attente de scans dans « ${d} ».`,
  position: (i: number, k: number, n: number) => `Scan ${i} sur ${k}, ${nPhotos(n)}.`,
  leftToCheck: (n: number) => `${nScans(n)} à vérifier.`,
  allGood: "Tout est bon, prêt à enregistrer.",
  savedAlone: (n: number) => `${nSaved(n)} automatiquement.`,
  series: (l: string) => `Série en cours : ${l}.`,
  seriesAgain: (l: string) => `Repris de la dernière fois : ${l}.`,
  changeSeries: "À changer pour une autre série.",
  autoLater: "L'enregistrement automatique reprendra avec la surveillance du dossier.",
  unreadable: (l: string[]) => `Illisible dans le dossier surveillé : ${l.join(", ")}. À refaire en PNG ou en JPEG.`,
  analysing: (i: number, n: number, f: string) => `Analyse ${i} sur ${n} : ${f}…`,
  detecting: (i: number, n: number) => `Détection ${i} sur ${n}…`,
  saving: (i: number, n: number) => `Enregistrement ${i} sur ${n}…`,
  savedTo: (n: number, l: string[]) => `${nSaved(n)} dans le dossier « ${l.join(" » et « ")} ».`,
  savedZip: (n: number, f: string) =>
    `${nSaved(n)} dans ${f}, dans les téléchargements. Pour écrire directement dans un dossier, ouvrir cette page avec Chrome ou Edge.`,
  remaining: (n: number) => `${nScans(n)} encore à vérifier.`,
  diagCopied: "Diagnostic copié, sans photo ni nom. À coller dans un message, en précisant ce qui ne va pas.",
  diagSaved: "Diagnostic enregistré dans les téléchargements : diagnostic.txt. Il ne contient ni photo ni nom.",

  // problèmes
  cannotRead: (l: string[]) =>
    `Impossible de lire : ${l.join(", ")}. Enregistrer ce scan en PNG ou en JPEG, puis réessayer.`,
  sameFolder: "Il faut deux dossiers différents : un pour les scans, un pour les photos découpées.",
  cannotOpen: "Impossible d'ouvrir ce dossier. En choisir un autre, par exemple dans Images.",
  cannotWatch: "Impossible de surveiller ce dossier. En choisir un autre, par exemple Documents/Scans.",
  watchStopped:
    "La surveillance s'est arrêtée : le dossier n'est plus accessible. Cliquer sur « Reprendre » pour relancer.",
  badYear: "L'année doit avoir 4 chiffres, par exemple 1945. La case peut aussi rester vide.",
  otherTab: "Un autre onglet est en train d'enregistrer. Attendre qu'il ait fini, puis relancer.",
  someLost: (n: number, l: string[]) =>
    `${nSaved(n)}. Scans introuvables ou modifiés depuis leur ajout : ${l.join(", ")}. À ajouter de nouveau.`,
  saveFailed:
    "L'enregistrement s'est arrêté. Vérifier que le dossier existe toujours et qu'il reste de la place, puis relancer : les scans marqués ✓ ne seront pas refaits.",
  autoNeeds: "L'enregistrement automatique demande Chrome ou Edge.",

  // questions
  askEmpty: "Aucune photo sur ce scan. Le retirer de la liste ?",
  askRemove: "Ce scan a des photos non enregistrées. Le retirer quand même ? Le fichier du scan n'est pas supprimé.",
  askReuse: (n: number) =>
    `Appliquer aussi ce réglage aux scans déjà enregistrés (${n}) ? Leurs fichiers seront remplacés.`,
  askTwice: (n: number) =>
    `${nScans(n)} déjà enregistré${s(n)}. ${n > 1 ? "Les ajouter" : "L'ajouter"} encore créera des doublons. Continuer ?`,
  askLoad: (d: string, n: number) =>
    `« ${d} » contient ${n} image${s(n)} pas encore enregistrée${s(n)}. OK pour les charger, Annuler pour attendre seulement les nouveaux scans.`,
  askSeries: (n: number, k: keyof Lot, was: string, now: string) =>
    `${nScans(n)} en attente : ${WORD[k]} est « ${was} ».\n\nOK : ${n > 1 ? "ils passent" : "il passe"} à « ${now || "rien"} ».\nAnnuler : ${n > 1 ? "ils gardent" : "il garde"} « ${was} ». « ${now || "rien"} » servira aux prochains scans.`,
};
