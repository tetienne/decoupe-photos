# Découpe photos

[![Vérifications](https://github.com/tetienne/decoupe-photos/actions/workflows/ci.yml/badge.svg)](https://github.com/tetienne/decoupe-photos/actions/workflows/ci.yml)
[![Analyse de sécurité](https://github.com/tetienne/decoupe-photos/actions/workflows/codeql.yml/badge.svg)](https://github.com/tetienne/decoupe-photos/actions/workflows/codeql.yml)

Découpe automatiquement les vieilles photos d'un scan : une page de scanner avec plusieurs tirages donne une image par photo, redressée et sans bord blanc.

**[Ouvrir l'outil](https://tetienne.github.io/decoupe-photos/)** (Chrome ou Edge, sur Mac ou Windows ; en français ou en anglais)

> **In English:** a free web page that finds each old photo in a flatbed scan, straightens it, removes its white border and saves one image per photo. Everything runs in the browser; nothing is uploaded. **[Open the tool in English](https://tetienne.github.io/decoupe-photos/en/)**

![Un scan de six tirages, chacun entouré d'un cadre vert](docs/demo.png)

*Images de démonstration générées par ordinateur.*

## Vie privée

Tout se passe dans le navigateur. La page n'envoie aucune photo et aucune donnée sur Internet.

## Ce que fait l'outil

- Trouve chaque photo, la redresse et retire son bord blanc.
- Affiche **Parfait** quand tous les contrôles concordent, ou **À vérifier** avec la raison.
- Surveille le dossier où le scanner enregistre, et charge les nouveaux scans tout seul.
- Enregistre les photos dans un dossier, au même format que le scan (PNG ou JPEG), sans écraser les fichiers existants.
- Peut enregistrer automatiquement les scans parfaits, pour ne laisser que les scans à regarder.
- Inscrit dans chaque fichier la résolution, l'année et des mots-clés (« déchirée », « abîmée », « à réparer »), lisibles par LightCraft.
- Permet d'écrire une légende sous chaque photo (qui, où, ce qui est écrit au dos), inscrite dans le fichier.
- Garde la date, la légende, les mots-clés et les visages repérés d'une photo JPEG ou PNG déjà découpée qu'on redécoupe.

## Démarrer

1. Poser les photos sur la vitre, avec 1 cm entre elles et avec les bords.
2. Scanner toute la vitre en **couleur**, à **600 ppp**, en PNG ou en JPEG, sans correction automatique.
3. Déposer le scan dans la page, vérifier les cadres, puis enregistrer.

Le bouton **Mode d'emploi** de la page explique tout, y compris les réglages d'Epson Scan 2.

Pour l'utiliser sans Internet, télécharger `index.html` et l'ouvrir dans Chrome ou Edge. Firefox et Safari fonctionnent avec un fichier ZIP à télécharger, sans surveillance de dossier.

## Fiabilité

Mesurée sur 220 scans simulés, soit 1 054 photos, dont beaucoup volontairement difficiles :

| | |
|---|---|
| Photos bien découpées | 968 |
| Photos déclarées parfaites | 791, dont 2 à tort |
| Scans entièrement déclarés parfaits | 95, dont 0 à tort |
| Photos bien découpées mais signalées par prudence | 179 |

Ce sont des simulations : mieux vaut contrôler les premiers scans, et **toujours garder les scans d'origine**. Les cas les plus difficiles sont le papier aussi blanc que le fond du scanner, les photos qui se touchent et les ciels très clairs sans bord blanc.

## Développement

Il faut Node.js 22. Chaque page publiée est un seul fichier sans dépendance. Les pages `index.html`, `fr/index.html` et `en/index.html`, ainsi que `sitemap.xml`, sont assemblées à partir de `src/` : elles ne se modifient pas à la main.

```sh
npm ci
npx playwright install chromium
npm run build   # assemble les pages
npm run check   # tout ce que vérifie la CI, en local
```

| Dossier | Contenu |
|---|---|
| `src/detection/` | Trouve les photos et juge si le découpage est sûr. Ne dépend pas de la page. |
| `src/app.ts` | Écran, clavier, souris et enregistrement |
| `src/metadata.ts` | Date, légende, mots-clés et visages dans les JPEG et PNG |
| `src/folders.ts`, `src/zip.ts` | Dossiers surveillés et fichier ZIP |
| `src/page.html`, `src/style.css` | Page et apparence |
| `src/i18n/` | Textes et mode d'emploi, un fichier par langue |
| `scripts/head.mjs` | Balises pour les moteurs de recherche, plan du site |
| `tests/` | Tests dans un vrai navigateur, avec des scans fabriqués sur place |

À chaque modification, la CI contrôle les types, le code, les styles, la page, le code inutilisé, les failles connues des dépendances et l'accessibilité. Elle lance les tests dans Chromium sous Linux, Chrome sous Mac et Windows, et Edge sous Windows.

TypeScript est réglé au plus strict, avec une exception : dans `src/detection/`, les lectures de pixels ne sont pas contrôlées une par une (`noUncheckedIndexedAccess`).

### Ajouter une langue

1. Copier `src/i18n/en.ts` et `src/i18n/guide.en.html`, puis les traduire.
2. Ajouter la langue dans `LANGUAGES`, dans `src/i18n/index.ts`.
3. Ajouter `docs/apercu.xx.png` et `docs/demo.xx.png`, puis lancer `npm run build`.

TypeScript refuse une langue à laquelle il manque un texte. Le menu, l'adresse `/xx/` et le plan du site suivent tout seuls.

## Licence

[MIT](LICENSE) : l'outil peut être copié, modifié, redistribué et même vendu. La seule condition est de conserver la mention « Copyright (c) 2026 tetienne » et le texte de la licence dans toute copie.
