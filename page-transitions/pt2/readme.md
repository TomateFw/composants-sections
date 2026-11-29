# Overlap Page Transition

Une transition de page « overlap » en HTML, CSS et JavaScript pur, basée sur l'API native **View Transition**. Aucune librairie, aucune dépendance.

- La page actuelle recule, rétrécit et s'assombrit.
- La nouvelle page monte par-dessus.
- Le header (optionnel) sort et revient avec son propre timing.

## Navigateurs

Chrome, Edge, Safari et Firefox récents. Sur un navigateur plus ancien, la page change simplement, sans animation. L'animation est aussi désactivée si l'utilisateur a demandé moins de mouvement (`prefers-reduced-motion`).

## Installation

1. Copie le dossier `src/` dans ton projet.
2. Ajoute le CSS dans le `<head>` et le JS avant `</body>` :

```html
<link rel="stylesheet" href="src/overlap-transition.css" />
<script src="src/overlap-transition.js"></script>
```

## Utilisation

### 1. Le HTML

```html
<!-- Header partagé (optionnel) -->
<header data-overlap-header>
  <a href="#home"  data-overlap-link="home">Accueil</a>
  <a href="#about" data-overlap-link="about">À propos</a>
</header>

<!-- La page -->
<main data-overlap-page></main>

<!-- Une <template> par vue -->
<template data-overlap-view="home"><h1>Accueil</h1></template>
<template data-overlap-view="about"><h1>À propos</h1></template>
```

### 2. Le JavaScript

```html
<script>
  initOverlapTransition({ startView: "home" });
</script>
```

## Attributs

| Attribut | Rôle |
| --- | --- |
| `data-overlap-page` | La page (une seule). Elle scrolle et reçoit l'animation. |
| `data-overlap-header` | Header partagé, animé séparément (optionnel). |
| `data-overlap-view="nom"` | Sur un `<template>` : le contenu d'une vue. |
| `data-overlap-link="nom"` | Sur un lien/bouton : ouvre la vue `nom`. |

## Options JavaScript

| Option | Défaut | Description |
| --- | --- | --- |
| `startView` | première vue | Vue affichée au chargement. |
| `useHash` | `true` | Ajoute `#nom` à l'URL : le bouton retour fonctionne. |
| `onChange` | `null` | Fonction `(nom, page) => {}` appelée après chaque changement. |

La fonction renvoie `{ goTo(nom) }` pour naviguer depuis ton propre code.

## Personnalisation (variables CSS)

```css
:root {
  --overlap-duration: 1.4s;
  --overlap-ease: cubic-bezier(0.4, 0.3, 0, 1);
  --overlap-backdrop: #000;
}

/* Couleur de fond d'une vue (doit être opaque) */
[data-overlap-page][data-view="about"] { --overlap-page-bg: #1f3a5f; }
```

## Bon à savoir

- Le fond de la page doit être **opaque**, sinon on voit l'ancienne page à travers.
- Le header doit être en `position: fixed` ou `absolute`, pour ne pas décaler la page.
- Le document ne scrolle pas : c'est `[data-overlap-page]` qui scrolle. Si ton code écoute `window.scroll`, écoute plutôt cet élément.
- Les vues sont dans le même fichier HTML. Pour charger de vrais fichiers séparés, il faut ajouter `fetch()`.

## Démo dans CodePen

Colle `overlap-transition.css` et `demo.css` dans le panneau CSS, le HTML (header, main et templates) dans le panneau HTML, puis `overlap-transition.js` et l'appel `initOverlapTransition(...)` dans le panneau JS.

## Licence

MIT
