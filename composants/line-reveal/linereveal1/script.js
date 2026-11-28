
const DURATION = 1.2; // durée de montée d'une ligne (secondes)
const STAGGER = 0.1; // décalage entre deux lignes
const DELAY = 0.2; // délai avant le début de l'animation
const START = "top 90%"; // quand le haut du texte atteint 90% de la hauteur de l'écran
const EASE = "power4.out"; // départ rapide, arrivée douce
const OFFSET = 110; // départ : la ligne est 110% plus bas (cachée par le masque)

gsap.registerPlugin(ScrollTrigger, SplitText);


function initLineReveal() {
  const elements = gsap.utils.toArray("[data-line-reveal]");

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    gsap.set(elements, { visibility: "visible" });
    return;
  }

  elements.forEach((element) => {
    if (!element.textContent.trim()) return;

    const split = new SplitText(element, {
      type: "lines", 
      tag: "span",
      linesClass: "split-line",
      mask: "lines", 
    });

    gsap.set(split.lines, { yPercent: OFFSET });
    gsap.set(element, { visibility: "visible" });

    ScrollTrigger.create({
      trigger: element,
      start: START,
      once: true,
      onEnter: () =>
        gsap.to(split.lines, {
          yPercent: 0,
          duration: DURATION,
          delay: DELAY,
          stagger: STAGGER,
          ease: EASE,
        }),
    });
  });
}

document.fonts.ready.then(() => {
  initLineReveal();
  ScrollTrigger.refresh();
});
