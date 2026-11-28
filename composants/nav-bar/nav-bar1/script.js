// ==========================================================================
// Header : toutes les animations, expliquées une par une
//   1. L'horloge (New York / Los Angeles)
//   2. Les liens qui apparaissent au chargement
//   3. Les liens de navigation : le fond entre par le côté le plus proche de la souris
//   4. Le logo qui tourne en 3D (plus vite quand on défile)
//   5. Les confettis quand on survole le logo
//   6. Le bouton de thème (avec l'effet de balayage)
// ==========================================================================


// ---------- 1) L'HORLOGE ----------
const timeNyc = document.getElementById("time-nyc");
const timeLa = document.getElementById("time-la");
const clockTrack = document.getElementById("clock-track");

// Renvoie l'heure d'un fuseau horaire, par exemple "07:40 PM"
function timeIn(timeZone) {
  return new Date().toLocaleTimeString("en-US", { timeZone: timeZone, hour: "2-digit", minute: "2-digit" });
}

function updateClock() {
  timeNyc.textContent = timeIn("America/New_York");
  timeLa.textContent = timeIn("America/Los_Angeles");
}
updateClock();
setInterval(updateClock, 1000);

// Toutes les 5 secondes, la colonne remonte d'une ligne (NYC puis LA, puis retour à NYC)
let clockLine = 0;
setInterval(function () {
  clockLine = (clockLine + 1) % 2;
  clockTrack.style.transform = "translateY(" + (-clockLine) + "em)";
}, 5000);


// ---------- 2) LES LIENS QUI APPARAISSENT AU CHARGEMENT ----------
// Chaque lien monte depuis le bas de son masque, l'un après l'autre.
document.querySelectorAll(".nav__item").forEach(function (item, index) {
  setTimeout(function () {
    item.classList.add("is-in");       // la classe .is-in active la transition CSS
  }, 150 + index * 80);
});


// ---------- 3) LES LIENS DE NAVIGATION : LE FOND ENTRE PAR LE CÔTÉ LE PLUS PROCHE ----------
// Positions "en dehors" du lien, selon le côté par lequel le fond entre / sort
const OUTSIDE = {
  left: "translate(calc(-100% - 1px), 0%)",
  right: "translate(calc(100% + 1px), 0%)",
  top: "translate(0%, calc(-100% - 1px))",
  bottom: "translate(0%, calc(100% + 1px))",
};
const INSIDE = "translate(0%, 0%)";

// Quel côté du lien est le plus proche de la souris ? (left, right, top ou bottom)
function nearestSide(rect, x, y) {
  const distances = {
    left: Math.abs(x - rect.left),
    right: Math.abs(rect.right - x),
    top: Math.abs(y - rect.top),
    bottom: Math.abs(rect.bottom - y),
  };
  let best = "bottom";
  for (const side in distances) {
    if (distances[side] < distances[best]) best = side;
  }
  return best;
}

document.querySelectorAll(".nav__link").forEach(function (link) {
  const fill = link.querySelector(".nav__fill");
  let animation = null;

  // Fait glisser le fond d'une position à une autre
  function slide(from, to) {
    if (animation) animation.cancel();
    animation = fill.animate(
      [{ transform: from }, { transform: to }],
      { duration: 600, easing: "cubic-bezier(0, 0, 0.2, 1)", fill: "forwards" }
    );
  }

  // La souris entre : le fond arrive depuis le côté le plus proche
  link.addEventListener("pointerenter", function (event) {
    const side = nearestSide(link.getBoundingClientRect(), event.clientX, event.clientY);
    slide(OUTSIDE[side], INSIDE);
  });

  // La souris sort : le fond repart par le côté le plus proche
  link.addEventListener("pointerleave", function (event) {
    const side = nearestSide(link.getBoundingClientRect(), event.clientX, event.clientY);
    // Si l'animation d'entrée n'est pas finie, on repart de là où le fond se trouve
    let current = INSIDE;
    if (animation) {
      animation.commitStyles();
      current = fill.style.transform || INSIDE;
    }
    slide(current, OUTSIDE[side]);
  });
});


// ---------- 4) LE LOGO QUI TOURNE EN 3D ----------
// Il tourne tout le temps lentement. Quand on défile, il accélère ;
// quand on défile vers le haut, il tourne dans l'autre sens.
const spinningLogo = document.getElementById("logo-spin");

let angle = 0;                 // angle actuel (en degrés)
let speed = -18;               // vitesse actuelle (degrés par seconde)
let direction = -1;            // -1 : on descend, 1 : on remonte
let lastScrollY = window.scrollY;
let lastTime = performance.now();

function spin(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);    // secondes écoulées
  lastTime = now;

  // Vitesse de défilement de la page (en pixels par seconde)
  const scrollSpeed = dt > 0 ? (window.scrollY - lastScrollY) / dt : 0;
  lastScrollY = window.scrollY;

  if (scrollSpeed > 50) direction = -1;
  if (scrollSpeed < -50) direction = 1;

  // La vitesse visée : 18°/s au repos, plus rapide si on défile vite
  const targetSpeed = direction * (18 + 0.05 * Math.abs(scrollSpeed));
  speed += (targetSpeed - speed) * Math.min(1, 7 * dt);   // on s'en approche en douceur
  angle += speed * dt;

  spinningLogo.style.transform = "translateZ(1px) rotateY(" + angle + "deg)";
  requestAnimationFrame(spin);
}
requestAnimationFrame(spin);


// ---------- 5) LES CONFETTIS ----------
// Au survol du logo, 18 pastilles "logo" jaillissent vers le haut, retombent (gravité) et disparaissent.
// On les dessine sur un <canvas> plein écran, créé au premier survol.

const LOGO_PATH = "M27 25.0945V25.1298C27 25.4213 26.9945 25.7111 26.984 26L25.3718 24.5773L23.2646 22.7185L22.4211 21.9743L22.1103 21.7L20.739 20.49L19.9411 19.7862C19.5181 19.413 18.9918 19.1791 18.4348 19.1292C18.2918 19.1163 18.1468 19.1099 18.0004 19.1099C17.5083 19.1099 17.0335 19.1838 16.5856 19.3223C16.3102 19.407 16.045 19.5158 15.7928 19.6465C16.1297 18.9706 16.3195 18.2057 16.3195 17.396C16.3195 16.5864 16.1297 15.8211 15.7928 15.1456C16.4557 15.4892 17.2059 15.6826 18 15.6826C18.7941 15.6826 19.5447 15.4892 20.2076 15.1456C19.8707 15.8215 19.6809 16.5864 19.6809 17.396C19.6809 17.4008 19.6809 17.4059 19.6809 17.4107C19.683 18.1979 20.028 18.9435 20.6116 19.4581L23.2667 21.8006C23.2194 19.0209 22.678 16.3641 21.7279 13.9172C21.6709 13.7697 21.6119 13.6231 21.5516 13.4774C20.6652 11.3289 19.4612 9.3506 17.9996 7.60281C16.538 9.3506 15.3336 11.3289 14.4476 13.4774C14.3877 13.6236 14.3286 13.7697 14.2717 13.9172C13.2769 16.4798 12.73 19.2728 12.7295 22.1957V22.1987C12.7295 22.372 12.7312 22.5453 12.7355 22.7177L10.6282 24.5764L9.01602 25.9991C9.00548 25.7106 9 25.4204 9 25.1289C9 24.2565 9.04892 23.3953 9.1438 22.5487C9.17037 22.3101 9.20031 22.0727 9.23489 21.8363C9.72111 18.4529 10.9453 15.3146 12.7363 12.5964C12.902 12.344 13.0732 12.095 13.2487 11.8504C14.5028 10.103 15.9977 8.54657 17.6841 7.23261C17.7854 7.15393 17.8866 7.0761 17.989 7H18.0105C18.1126 7.07653 18.2142 7.15393 18.3154 7.23261C20.0018 8.54657 21.4968 10.1026 22.7509 11.8504C22.9268 12.095 23.098 12.3436 23.2633 12.5964C25.0538 15.3146 26.2785 18.4529 26.7647 21.8363C26.7988 22.0723 26.8292 22.3096 26.8558 22.5483C26.9494 23.3833 26.9979 24.2324 26.9996 25.0932L27 25.0945Z";

// Fabrique une pastille ronde avec le logo dessus (sous forme d'image réutilisable)
function makeChip(backgroundColor, logoColor, borderColor) {
  const border = borderColor ? ' stroke="' + borderColor + '"' : "";
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36" fill="none">' +
    '<circle cx="18" cy="18" r="' + (borderColor ? 17.25 : 18) + '" fill="' + backgroundColor + '"' + border + "/>" +
    '<path d="' + LOGO_PATH + '" fill="' + logoColor + '"/></svg>';
  const image = new Image();
  image.src = "data:image/svg+xml," + encodeURIComponent(svg);
  return image;
}

const logoLink = document.getElementById("logo");
let confettiCanvas = null;
let confettiContext = null;
let chips = [];                // les 2 modèles de pastilles
let particles = [];            // les pastilles en train de voler
let animating = false;
let lastFrame = 0;

function createConfettiCanvas() {
  chips = [makeChip("#191919", "#FFFFFF"), makeChip("#FFFFFF", "#191919", "#191919")];
  confettiCanvas = document.createElement("canvas");
  confettiCanvas.style.cssText = "position:fixed; inset:0; width:100%; height:100%; pointer-events:none; z-index:20;";
  document.body.appendChild(confettiCanvas);
  confettiContext = confettiCanvas.getContext("2d");
  resizeConfettiCanvas();
  window.addEventListener("resize", resizeConfettiCanvas);
}

function resizeConfettiCanvas() {
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
}

// Boucle d'animation des confettis
function drawConfetti(now) {
  const dt = Math.min((now - lastFrame) / 1000, 1 / 30);
  lastFrame = now;
  const friction = Math.pow(0.92, 60 * dt);

  confettiContext.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

  // On parcourt la liste à l'envers pour pouvoir supprimer des pastilles sans problème
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    p.vy += 2200 * dt;                 // la gravité tire vers le bas
    p.vx *= friction;                  // les frottements ralentissent
    p.vy *= friction;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.spin * dt;
    p.life -= dt;

    // Pastille finie (temps écoulé ou sortie de l'écran) : on la supprime
    if (p.life <= 0 || p.y - p.size > confettiCanvas.height) {
      particles.splice(i, 1);
      continue;
    }

    // On dessine la pastille (elle s'estompe pendant sa dernière demi-seconde)
    confettiContext.globalAlpha = Math.min(1, p.life / 0.45);
    confettiContext.save();
    confettiContext.translate(p.x, p.y);
    confettiContext.rotate(p.rotation);
    confettiContext.drawImage(p.chip, -p.size / 2, -p.size / 2, p.size, p.size);
    confettiContext.restore();
  }
  confettiContext.globalAlpha = 1;

  if (particles.length > 0) {
    requestAnimationFrame(drawConfetti);
  } else {
    animating = false;
  }
}

logoLink.addEventListener("pointerenter", function () {
  if (!confettiCanvas) createConfettiCanvas();

  // Le point de départ : le centre du logo
  const rect = logoLink.getBoundingClientRect();
  const startX = rect.left + rect.width / 2;
  const startY = rect.top + rect.height / 2;

  for (let i = 0; i < 18; i++) {
    // Direction aléatoire, surtout vers le haut
    const angle = -Math.PI / 2 + (Math.random() * 2 - 1) * 0.55 * Math.PI;
    const speed = 640 + 540 * Math.random();
    particles.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 16 + 22 * Math.random(),
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() * 2 - 1) * 7,
      chip: chips[i % chips.length],
      life: 1.5,                       // durée de vie en secondes
    });
  }

  if (!animating) {
    animating = true;
    lastFrame = performance.now();
    requestAnimationFrame(drawConfetti);
  }
});


// ---------- 6) LE BOUTON DE THÈME (clair / sombre) ----------
const themeButton = document.getElementById("theme-toggle");
const root = document.documentElement;   // la balise <html>

// On relit le thème choisi la dernière fois (s'il existe)
const savedTheme = localStorage.getItem("theme");
if (savedTheme) root.setAttribute("data-theme", savedTheme);

function applyTheme(theme) {
  root.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
}

let switching = false;

themeButton.addEventListener("click", function () {
  if (switching) return;
  const newTheme = root.getAttribute("data-theme") === "dark" ? "light" : "dark";

  // Si le navigateur ne sait pas faire de "balayage", on change simplement le thème
  if (!document.startViewTransition) {
    applyTheme(newTheme);
    return;
  }

  // Le balayage : la nouvelle couleur traverse l'écran (voir @keyframes sweep-* dans style.css)
  const sweepClass = newTheme === "dark" ? "sweep-ltr" : "sweep-rtl";
  switching = true;
  root.classList.add(sweepClass);

  document.startViewTransition(function () {
    applyTheme(newTheme);
  }).finished.finally(function () {
    root.classList.remove(sweepClass);
    switching = false;
  });
});
