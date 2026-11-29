/* ==========================================================
   Overlap Page Transition : JS du composant
   Utilisation : initOverlapTransition({ startView: "home" })
   ========================================================== */

function initOverlapTransition(options = {}) {
  // Réglages (tu peux les surcharger en passant un objet)
  const settings = {
    startView: null,   // vue affichée au départ (par défaut : la première)
    useHash: true,     // met #nom dans l'URL pour que le bouton retour marche
    onChange: null,    // fonction appelée après chaque changement de vue
    ...options,
  };

  // 1. On trouve la page
  const page = document.querySelector("[data-overlap-page]");
  if (!page) {
    console.warn("Overlap: aucun élément [data-overlap-page] trouvé.");
    return;
  }

  // 2. On récupère les vues (les <template data-overlap-view="nom">)
  const templates = {};
  document.querySelectorAll("template[data-overlap-view]").forEach((template) => {
    templates[template.dataset.overlapView] = template;
  });
  const names = Object.keys(templates);
  if (names.length === 0) {
    console.warn("Overlap: aucun <template data-overlap-view> trouvé.");
    return;
  }

  // 3. On active le CSS du composant
  document.documentElement.setAttribute("data-overlap-transition", "");
  page.setAttribute("tabindex", "-1"); // permet de donner le focus à la page

  let current = null;

  // 4. Affiche une vue (sans animation)
  function render(name) {
    page.replaceChildren(templates[name].content.cloneNode(true));
    page.dataset.view = name;   // permet de styler chaque vue en CSS
    page.scrollTop = 0;         // on repart en haut
    current = name;

    // Met à jour le lien actif du menu
    document.querySelectorAll("[data-overlap-link]").forEach((link) => {
      const isActive = link.dataset.overlapLink === name;
      link.classList.toggle("is-active", isActive);
      if (isActive) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    page.focus({ preventScroll: true });
    if (settings.onChange) settings.onChange(name, page);
  }

  // 5. Change de vue AVEC la transition
  function goTo(name, updateHistory = true) {
    if (!templates[name] || name === current) return;

    // Historique : permet le bouton retour du navigateur
    if (settings.useHash && updateHistory) {
      history.pushState(null, "", "#" + name);
    }

    // Navigateur trop ancien : changement simple, sans animation
    if (!document.startViewTransition) {
      render(name);
      return;
    }

    const transition = document.startViewTransition(() => render(name));
    transition.ready.catch(() => {}); // évite une erreur si l'animation est annulée
  }

  // 6. Clic sur n'importe quel [data-overlap-link]
  document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-overlap-link]");
    if (!link) return;
    event.preventDefault();
    goTo(link.dataset.overlapLink);
  });

  // 7. Bouton retour / avant du navigateur
  window.addEventListener("popstate", () => {
    const name = location.hash.slice(1);
    if (templates[name]) goTo(name, false);
  });

  // 8. Premier affichage (sans animation)
  const hashName = location.hash.slice(1);
  const firstView = templates[hashName]
    ? hashName
    : settings.startView && templates[settings.startView]
    ? settings.startView
    : names[0];
  render(firstView);

  // On expose goTo pour pouvoir naviguer depuis ton propre JS
  return { goTo };
}
