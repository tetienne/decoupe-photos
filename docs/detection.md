# Détection

`src/detection/` reçoit des pixels et rend des cadres, avec les raisons d'en douter. Rien n'est reconnu au sens d'une IA : plusieurs mesures indépendantes doivent concorder.

Exports, dans `src/detection/index.ts` :

| Fonction | Fichier | Répond à |
|---|---|---|
| `analyse(img, opt)` | `src/detection/analyse.ts` | Où sont les photos du scan, et est-ce sûr ? |
| `plain(img, A)` | `src/detection/ordinary.ts` | Est-ce une photo ordinaire, sans rien à découper ? |
| `framed(img)` | `src/detection/ordinary.ts` | Un tirage est-il visible dans cette photo ? Sous 10, peut-être |
| `alone(img, A)` | `src/detection/leftover.ts` | Est-ce une photo déjà découpée, avec un reste de bord blanc ? |
| `single(img)` | `src/detection/leftover.ts` | La mesure brute derrière `alone`, pour le diagnostic |

## Ordre des décisions

`runDetect()`, dans `src/app.ts`, appelle :

1. `analyse` : toujours, et c'est le cas général d'un scan de la vitre ;
2. `plain` : si oui, un cadre couvre toute l'image, et le fichier sera copié tel quel ;
3. `alone` : sinon, si le bord blanc est à retirer et que `analyse` a un doute. Le résultat est toujours « À vérifier ».

## À l'intérieur d'`analyse`

1. **Fond** (`lid`, `src/detection/paper.ts`) : le couvercle du scanner est modélisé par une surface lisse, pour absorber les variations de teinte de la vitre.
2. **Papier** (`detect`, `src/detection/paper.ts`) : le vieux papier est plus chaud que le fond, c'est-à-dire que rouge moins bleu y est plus grand. Une ombre, elle, reste neutre. D'où l'importance de scanner en couleur. Fond noir : seule la clarté compte.
3. **Formes** (`src/detection/masks.ts`) : nettoyage du masque, puis formes d'un seul tenant.
4. **Photos qui se touchent** (`src/detection/touching.ts`) : `split`, `stairs`, puis `seam`, du plus simple au plus fin.
5. **Rectangle** (`fit`, `src/detection/geometry.ts`) : angle et côtés. Une déchirure ne rogne pas le cadre, une poussière ne l'agrandit pas.
6. **Papier très blanc** (`grow`) : chaque côté est poussé jusqu'au vrai bord.
7. **Bord blanc** (`inner`, `src/detection/border.ts`) : un trait droit et net est cherché sur chaque côté. Quatre traits : image rognée. Trois traits très nets et du blanc sur le quatrième côté : trois côtés rognés, et un doute. Sinon, le tirage reste entier. Un bord n'est jamais deviné.
8. **Contrôles** (le reste d'`analyse`) : la détection est refaite avec deux sensibilités voisines ; si le nombre de photos ou un contour change, il y a un doute. S'y ajoutent les bords du scan, les déchirures, les coins, les voisines, les formes inhabituelles et ce qui reste hors des cadres.

Sans aucune raison dans `why` ni dans `page`, le scan est « Parfait ».

## Conventions

- **Côtés** : 0 haut, 1 droite, 2 bas, 3 gauche, dans tous les tableaux.
- **Unités** : pixels de l'image reçue (1 400 px au plus). Un seuil de distance s'exprime en part de `m`, le petit côté de la photo, ou de `M`, le grand côté du scan.
- **Variables courantes** : `W`, `H`, `D` pour la largeur, la hauteur et les pixels ; `w` et `l` pour la chaleur et la clarté ; `dw` et `dl` pour leur écart au fond.
- **`sens`** : 6 par défaut, 9 pour le papier très blanc, 3 quand trop de fond est gardé autour. Plus il est haut, plus le papier pâle est retrouvé.
- **Lectures de pixels** : `noUncheckedIndexedAccess` est coupé dans ce dossier seulement. Vérifier soi-même qu'une lecture reste dans l'image.

## Ajouter une raison de douter

1. L'ajouter à `Reason` (une photo) ou `Note` (le scan entier), dans `src/detection/types.ts`.
2. Choisir son début avec soin : « le papier… » et « bord blanc… » sont filtrés selon le réglage du bord blanc (`whys()`).
3. Écrire son texte dans `src/i18n/fr.ts` et `src/i18n/en.ts` ; TypeScript signale l'oubli. Le texte dit quoi regarder ou quoi faire.

## Modifier la détection

Un seuil qui arrange un scan en dérange souvent d'autres. Avant de changer :

1. Partir du diagnostic du scan en cause (voir [architecture.md](architecture.md#diagnostic)) : `essais` montre ce que répond chaque méthode, `profils` ce qui se passe autour de chaque bord.
2. Reproduire le cas avec un scan fabriqué, et en faire un test dans `tests/detection.spec.js`.
3. Comparer les cadres avant et après sur beaucoup de scans variés : fond clair et sombre, papier jauni et blanc, photos penchées, collées, déchirées, ciels pâles. Le dépôt ne contient pas de banc de mesure : en fabriquer un, hors du dépôt, avec les outils de `tests/page.js`.
4. Surveiller d'abord les photos **déclarées parfaites à tort**, ensuite seulement le nombre d'alertes inutiles.

Cas difficiles connus : papier aussi blanc que le fond, photos qui se touchent, ciel très clair sans bord blanc, tirage photographié sur une table.
