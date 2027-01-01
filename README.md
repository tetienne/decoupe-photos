# Découpe photos

Découpe automatiquement les vieilles photos d'un scan : une page de scanner avec plusieurs tirages donne une image par photo, redressée et sans bord blanc.

**[Ouvrir l'outil](https://tetienne.github.io/decoupe-photos/)** (Chrome ou Edge, sur Mac ou Windows)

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

1. Pose les photos sur la vitre, avec 1 cm entre elles et avec les bords.
2. Scanne toute la vitre en **couleur**, à **600 ppp**, en PNG ou en JPEG, sans correction automatique.
3. Dépose le scan dans la page, vérifie les cadres, puis enregistre.

Le bouton **Mode d'emploi** de la page explique tout, y compris les réglages d'Epson Scan 2.

Pour l'utiliser sans Internet, télécharge `index.html` et ouvre-le dans Chrome ou Edge. Firefox et Safari fonctionnent avec un fichier ZIP à télécharger, sans surveillance de dossier.

## Fiabilité

Mesurée sur 220 scans simulés, soit 1 054 photos, dont beaucoup volontairement difficiles :

| | |
|---|---|
| Photos bien découpées | 968 |
| Photos déclarées parfaites | 791, dont 2 à tort |
| Scans entièrement déclarés parfaits | 95, dont 0 à tort |
| Photos bien découpées mais signalées par prudence | 179 |

Ce sont des simulations : contrôle tes premiers scans, et **garde toujours les scans d'origine**. Les cas les plus difficiles sont le papier aussi blanc que le fond du scanner, les photos qui se touchent et les ciels très clairs sans bord blanc.

## Licence

[MIT](LICENSE)
