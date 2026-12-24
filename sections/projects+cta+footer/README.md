# Section Projets

Section « Projets » pilotée par le scroll, inspirée d’un site d’agence. HTML, CSS et JavaScript sans framework, rendu en WebGL2, défilement fluide avec Lenis 1.3.25.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Structure : canvas, titre, règle, CTA, footer |
| `style.css` | Mise en page et styles |
| `script.js` | Projets, shaders, scroll, animations |

## Lancer le site

Ouvrir le dossier dans VS Code, puis clic droit sur `index.html` > **Open with Live Server**. Les images des projets nécessitent un serveur local. Lenis et les polices demandent une connexion internet.

## Déroulé au scroll

1. Écran « projets choisis »
2. Cylindre des projets
3. Panneau plein écran
4. CTA
5. Footer

## Ajouter un projet

Dans le tableau `PROJETS`, en haut de `script.js` :

```js
{
  nom: "NOM",
  tags: ["SITE", "LOGO"],
  couleur: "#2a2118",
  image: "images/nom.jpg", // format 4/3, ou "" pour un aplat
  description: "Courte description.",
},
```

## Réglages (`script.js`)

| Constante | Effet |
|---|---|
| `VUE` | `"interieur"` ou `"exterieur"` |
| `COURBURE_DEBUT`, `COURBURE_FIN` | Courbure du cylindre |
| `SCROLL_PAR_CARTE` | Longueur de scroll par projet |
| `INERTIE` | Retard de la scène sur le scroll |
| `BEND`, `BEND_MAX` | Courbure liée à la vitesse |
| `FIN` | Longueur de la séquence finale |
| `TOUR_PANNEAU` | Rotation pour amener le panneau |
| `COULEUR_PANNEAU` | Couleur du panneau (RVB de 0 à 1) |
| `lerp` (Lenis) | Fluidité du défilement |

## À remplacer avant la mise en ligne

- L’adresse `contact@exemple.fr`
- Les liens `#` (projets, Instagram, LinkedIn)
- Les textes du CTA et du footer

## Compatibilité

Navigateur avec WebGL2. Si l’utilisateur réduit les animations, Lenis, le bend et l’inertie sont désactivés.
