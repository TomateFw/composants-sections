// ==========================================================================
// Nav-bar : la "pilule" glisse sous le bouton survolé (ou cliqué).
// ==========================================================================

// ---------- Nav-bars : on prépare chaque barre de la page (il y en a deux) ----------
document.querySelectorAll(".navbar").forEach(setupNavbar);

function setupNavbar(navbar) {
  const pill = navbar.querySelector(".navbar__pill");
  const buttons = Array.from(navbar.querySelectorAll(".navbar__button"));

  // Place la pilule exactement sous un bouton
  function movePillTo(button) {
    pill.style.width = button.offsetWidth + "px";
    pill.style.transform = "translateX(" + button.offsetLeft + "px)";
  }

  // Met en avant un bouton (texte noir) et déplace la pilule dessous
  function highlight(button) {
    buttons.forEach(function (other) {
      other.classList.toggle("is-highlighted", other === button);
    });
    movePillTo(button);
  }

  // Le bouton "choisi" : celui sur lequel on a cliqué en dernier (au départ : celui qui a la classe is-active)
  let selected = navbar.querySelector(".is-active") || buttons[0];

  function select(button) {
    selected = button;
    buttons.forEach(function (other) {
      other.classList.toggle("is-active", other === button);
      other.setAttribute("aria-selected", String(other === button));
    });
    highlight(button);
  }

  // AU SURVOL : la pilule glisse sous le bouton survolé
  buttons.forEach(function (button) {
    button.addEventListener("mouseenter", function () {
      highlight(button);
    });
    button.addEventListener("focus", function () {
      // même chose avec le clavier (Tab)
      highlight(button);
    });
    button.addEventListener("click", function () {
      // le clic mémorise le choix
      select(button);
    });
  });

  // Quand la souris quitte la barre, la pilule revient sous le bouton choisi
  navbar.addEventListener("mouseleave", function () {
    highlight(selected);
  });

  // Flèches gauche / droite du clavier
  navbar.addEventListener("keydown", function (event) {
    const current = buttons.indexOf(document.activeElement);
    let next = current;
    if (event.key === "ArrowRight")
      next = Math.min(current + 1, buttons.length - 1);
    if (event.key === "ArrowLeft") next = Math.max(current - 1, 0);
    if (next !== current && next >= 0) {
      buttons[next].focus();
      select(buttons[next]);
    }
  });

  // Au chargement : la pilule se place sans animation (on coupe la transition une fraction de seconde)
  function placeWithoutAnimation() {
    pill.style.transition = "none";
    select(selected);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        pill.style.transition = ""; // on remet la transition du CSS
      });
    });
  }
  placeWithoutAnimation();

  // Si la fenêtre change de taille (ou quand la police est chargée), on replace la pilule sans animation
  window.addEventListener("resize", placeWithoutAnimation);
  document.fonts.ready.then(placeWithoutAnimation);
}
