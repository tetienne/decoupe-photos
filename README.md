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

Mesurée sur 220 scans fabriqués par calcul, soit 1 224 photos, dont beaucoup volontairement difficiles :

| | |
|---|---|
| Photos bien découpées | 1 149 |
| Photos déclarées parfaites | 987, dont 2 à tort |
| Scans entièrement déclarés parfaits | 136, dont 1 à tort |
| Photos bien découpées mais signalées par prudence | 164 |

Les deux erreurs viennent d'un même scan : des photos collées les unes aux autres sur un fond noir. `npm run bench -- --full` refait la mesure.

Ce sont des simulations : mieux vaut contrôler les premiers scans, et **toujours garder les scans d'origine**. Les cas les plus difficiles sont le papier aussi blanc que le fond du scanner, les photos qui se touchent et les ciels très clairs.

## Développement

Il faut Node.js 22.13 ou plus récent. Les pages publiées sont assemblées à partir de `src/` : elles ne se modifient pas à la main.

```sh
npm ci
npx playwright install chromium
npm run build   # assemble les pages
npm run check   # types, code, styles, pages et tests
```

Documentation du code, en anglais :

- [Architecture](docs/architecture.md) : modules, enregistrement, textes, publication, ajout d'une langue
- [Détection](docs/detection.md) : comment les photos sont trouvées et jugées
- [Tests](docs/tests.md) : les lancer et en écrire
- [CLAUDE.md](CLAUDE.md) : règles et pièges à connaître avant de modifier le code

## Licence

[MIT](LICENSE) : l'outil peut être copié, modifié, redistribué et même vendu. La seule condition est de conserver la mention « Copyright (c) 2026 tetienne » et le texte de la licence dans toute copie.
