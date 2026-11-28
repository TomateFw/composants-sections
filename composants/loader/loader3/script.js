/* =====================================================================
   preloader – TRANSITION n°1 : courbe qui se dessine + grille sombre qui s'ouvre
   Besoin : GSAP (CDN). Si le composant page-transition est présent, il doit être chargé AVANT
   (pour que le préloader soit sauté quand on arrive par un clic). Lenis optionnel.
   ===================================================================== */

(function () {
  function initPreloader(show) {
    const root = document.querySelector(".preloader");
    if (!root) return false;
    if (!show) {
      root.remove(); // pas de préloader : on supprime le bloc
      return false;
    }

    const blocks = root.querySelector(".preloader-blocks");
    const svg = root.querySelector(".preloader-svg");
    const base = root.querySelector(".preloader-path-base"); // trait gris
    const fill = root.querySelector(".preloader-path-fill"); //  trait ambre

    window.lenis?.stop(); // pas de scroll pendant le chargement

    // Grille de carrés (même principe que la transition entre pages)
    const size = window.innerWidth < 1000 ? 80 : 120;
    const cols = Math.ceil(window.innerWidth / size);
    const rows = Math.ceil(window.innerHeight / size);
    blocks.innerHTML = "";
    blocks.style.setProperty("--preloader-columns", String(cols));
    blocks.style.setProperty("--preloader-block-size", size + "px");
    const cells = [];
    for (let i = 0; i < rows * cols; i++) {
      const cell = document.createElement("div");
      cell.className = "preloader-cell";
      blocks.appendChild(cell);
      cells.push(cell);
    }
    gsap.set(cells, { scale: 1.05, transformOrigin: "50% 50%" }); // grille pleine au départ

    // Tracé de la courbe : on « cache » le trait avec un tiret aussi long que la courbe,
    // puis on fait glisser strokeDashoffset de length à 0 pour le dessiner.
    const length = base.getTotalLength();
    const dash = length + " " + length;
    gsap.set(base, { strokeDasharray: dash, strokeDashoffset: length });
    gsap.set(fill, {
      strokeDasharray: dash,
      strokeDashoffset: length,
      opacity: 0,
    });
    gsap.set(svg, { visibility: "visible" });

    gsap
      .timeline({
        delay: 0.5,
        onComplete: () => {
          window.lenis?.start(); // le scroll est de nouveau autorisé
          setTimeout(() => root.remove(), 100);
        },
      })
      // a) le trait gris se dessine (1 s)
      .to(base, {
        strokeDashoffset: 0,
        duration: 1,
        ease: "power1.inOut",
        onComplete: () => gsap.set(fill, { opacity: 1 }),
      })
      // b) le trait ambre se dessine par-dessus (3 s)
      .to(
        fill,
        { strokeDashoffset: 0, opacity: 1, duration: 3, ease: "power2.inOut" },
        "+=0.25",
      )
      // c) les deux traits s'effacent vers la droite (1,5 s)
      .to(
        base,
        { strokeDashoffset: -length, duration: 1.5, ease: "power2.inOut" },
        "+=0.25",
      )
      .to(
        fill,
        { strokeDashoffset: -length, duration: 1.5, ease: "power2.inOut" },
        "<",
      )
      .set(svg, { visibility: "hidden" })
      // d) la grille sombre se vide depuis le centre → on découvre le hero
      .fromTo(
        cells,
        { scale: 1.05 },
        {
          scale: 0,
          duration: 0.5,
          ease: "power2.inOut",
          stagger: { grid: [rows, cols], from: "center", each: 0.05 },
        },
      );
    return true;
  }

  // Le préloader joue au premier chargement, mais PAS quand on revient sur l'accueil
  // par un clic interne (c'est alors la transition n°2 qui s'en charge).
  const PRELOADED_KEY = "epochs:preloaded";
  let alreadySeen = false;
  try {
    alreadySeen = sessionStorage.getItem(PRELOADED_KEY) === "1";
  } catch (e) {}
  const showPreloader = !(window.epochsArrivedByTransition && alreadySeen);
  initPreloader(showPreloader);
  try {
    sessionStorage.setItem(PRELOADED_KEY, "1");
  } catch (e) {}

  // Pendant le préloader (≈ 7 s), le texte du hero attend la fin de l'animation
  if (showPreloader) {
    document
      .querySelector(".hero-header [data-copy]")
      ?.setAttribute("data-copy-delay", "7");
    document
      .querySelectorAll(".hero-footer [data-copy]")
      .forEach((el) => el.setAttribute("data-copy-delay", "7.5"));
  }
})();
