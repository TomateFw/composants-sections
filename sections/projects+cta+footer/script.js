(() => {
  // ============================================================
  //  TES PROJETS : un bloc { } = une carte (ajoute ou retire librement)
  //  image : chemin vers ton fichier (ex. 'images/ora.jpg'), format 4/3.
  //          Laisse '' pour afficher la couleur à la place.
  // ============================================================
  const PROJETS = [
    {
      nom: "CARGOLINE",
      tags: ["SITE", "LOGISTIQUE"],
      couleur: "#2a2118",
      image: "",
      description: "Site pour une société de fret et de logistique.",
    },
    {
      nom: "BELLERIVE",
      tags: ["IDENTITÉ", "LOGO"],
      couleur: "#1c3b34",
      image: "",
      description: "Identité de marque pour un club de campagne.",
    },
    {
      nom: "ORA",
      tags: ["SITE", "E-COMMERCE"],
      couleur: "#8e8e8c",
      image: "",
      description: "Boutique en ligne pour une maison de mode.",
    },
    {
      nom: "CIMES",
      tags: ["SOCIAL", "INSTAGRAM"],
      couleur: "#27503c",
      image: "",
      description: "Contenus Instagram pour une marque outdoor.",
    },
    {
      nom: "STOCKA",
      tags: ["DASHBOARD", "SAAS"],
      couleur: "#5574a8",
      image: "",
      description: "Tableau de bord pour un entrepôt connecté.",
    },
    {
      nom: "N. MARTIN",
      tags: ["PORTFOLIO", "SITE"],
      couleur: "#3a3a40",
      image: "",
      description: "Portfolio pour un photographe indépendant.",
    },
  ];

  // ===== TES RÉGLAGES =====
  const VUE = "interieur"; // 'interieur' (au centre) ou 'exterieur' (vu de dehors)
  const COURBURE_DEBUT = 0.75; // 0 = droit (à plat), 1 = enroulé (cylindre fermé)
  const COURBURE_FIN = 0.5; // différente du début : la forme change au scroll
  const SCROLL_PAR_CARTE = 0.6; // hauteurs d'écran de scroll par carte
  const INERTIE = 0.08; // 0.03 = lourd, 1 = sans inertie
  const RECUL = 0.05; // vue intérieure : recul de la caméra (0 = plein centre)
  const ESPACE = 4; // espace minimum entre deux cartes, en degrés
  const HAUTEUR = 0.75; // hauteur des cartes / leur largeur (0.75 = format 4/3)
  const FIN = 3; // écrans ajoutés : panneau, puis CTA, puis footer
  const TOUR_PANNEAU = 1.6; // rotation (en cartes) pour amener le panneau
  const COULEUR_PANNEAU = [0.84, 0.83, 0.81]; // rouge, vert, bleu de 0 à 1
  const BEND = 90; // force du bend (0 = désactivé)
  const BEND_MAX = 60; // courbure maximale, en px

  // ===== MISE EN PAGE (comme sur la capture) =====
  const LARGEUR = 0.304; // largeur d'une carte / largeur écran
  const ECART = 1.39; // distance entre 2 centres, en largeurs de carte (0 = serré)
  const DECALAGE = 13; // en vh : .is-down = +13vh, .is-up = -13vh
  const APERCU = 0.933; // bord gauche du 1er projet au départ (× largeur écran)
  const GRAND_ECRAN = matchMedia("(min-width: 992px)");

  const section = document.querySelector(".cylinder");
  const stage = section.querySelector(".cylinder__stage");
  const canvas = section.querySelector("canvas");
  const cursor = section.querySelector(".ruler__cursor");
  const labels = section.querySelector(".ruler__labels");
  const ruler = section.querySelector(".ruler");
  const works = section.querySelector(".works");
  const cta = section.querySelector(".cta");
  const footer = section.querySelector(".footer");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    powerPreference: "high-performance",
    premultipliedAlpha: true,
  });
  if (!gl) {
    stage.textContent = "WebGL2 n’est pas disponible sur ce navigateur.";
    return;
  }

  // Lenis : scroll fluide (désactivé si l'utilisateur réduit les animations)
  const lenis =
    calm || !window.Lenis ? null : new Lenis({ autoRaf: true, lerp: 0.1 }); // lerp bas = plus glissant

  const projects = PROJETS.map((p) => ({ ...p })); // copie de travail
  const last = projects.length - 1;
  const ARC = (32 * Math.PI) / 180; // angle occupé par une carte
  const STEP = Math.max(ARC + (ESPACE * Math.PI) / 180, ARC * ECART);

  // ==========================================================
  //  SHADERS : courbure du cylindre + bend
  // ==========================================================
  const VERT = `#version 300 es
  in vec2 aUv;
  uniform vec2 uRes;
  uniform float uAngle, uArc, uCurve, uRecul, uFocal, uInside, uBend;
  uniform float uTop, uHeight, uCenterY, uLine, uP;
  out vec2 vUv;
  out float vDepth;
  void main() {
    float x, y, depth = 1.0;
    float courbe = 1.0;                       // dose du bend
    if (uLine > 1.5) {                        // panneau plein écran
      float r = 1.0 - uP;                     // 0 = arrivé, à plat
      x = (aUv.x + r) * uRes.x;
      float k = x / uRes.x - 0.5;
      y = (0.5 + (aUv.y - 0.5) * (1.0 + 0.3 * k * k * r)) * uRes.y;
      x -= sin(3.14159 * aUv.y) * 0.12 * r * uP * uRes.x * (1.0 - aUv.x);
      courbe = r;
    } else if (uLine > 0.5) {                 // lignes de fond
      x = aUv.x * uRes.x;
      y = uTop;
    } else {                                  // cartes
      float a = uAngle + (aUv.x - 0.5) * uArc;
      float c = max(uCurve, 0.001);
      float side = sin(a * c) / c;
      float z = 1.0 - (1.0 - cos(a * c)) / c;
      depth = uInside > 0.5 ? z + uRecul : 2.8 - z;
      float front = uInside > 0.5 ? 1.0 + uRecul : 1.8;
      float scale = uFocal * front / max(depth, 0.05);
      x = uRes.x * 0.5 + side * scale;
      y = uCenterY + (uTop + aUv.y * uHeight) * scale;
    }
    float t = y / uRes.y * 2.0 - 1.0;
    float u = x / uRes.x * 2.0 - 1.0;
    x -= courbe * uBend * (1.0 - t * t);
    y += courbe * abs(uBend) * 0.5 * t * (1.0 - u * u);
    vUv = aUv;
    vDepth = depth;
    vec2 ndc = vec2(x / uRes.x * 2.0 - 1.0, 1.0 - y / uRes.y * 2.0);
    gl_Position = vec4(ndc * depth, 0.0, depth);
  }`;

  const FRAG = `#version 300 es
  precision highp float;
  in vec2 vUv;
  in float vDepth;
  uniform sampler2D uTex;
  uniform float uReveal, uCaption, uLine;
  uniform vec3 uColor;
  out vec4 color;
  void main() {
    if (uLine > 1.5) { color = vec4(uColor, 1.0); return; }
    if (uLine > 0.5) { color = vec4(0.0, 0.0, 0.0, 0.075); return; }
    if (vDepth < 0.2) discard;
    const float IMG = 0.8;                    // 80 % image, 20 % légende
    color = texture(uTex, vUv);               // alpha prémultiplié
    if (vUv.y < IMG) {
      if (vUv.y / IMG < 1.0 - uReveal) color = vec4(0.85, 0.84, 0.83, 1.0);
    } else {
      color *= uCaption;
    }
  }`;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const U = {};
  [
    "uRes",
    "uBend",
    "uP",
    "uColor",
    "uAngle",
    "uArc",
    "uCurve",
    "uRecul",
    "uFocal",
    "uInside",
    "uTop",
    "uHeight",
    "uCenterY",
    "uLine",
    "uReveal",
    "uCaption",
  ].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));

  // grille subdivisée : c'est elle qui se courbe et ondule
  function mesh(cols, rows) {
    const v = [];
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = i / cols,
          b = (i + 1) / cols,
          c = j / rows,
          d = (j + 1) / rows;
        v.push(a, c, b, c, a, d, a, d, b, c, b, d);
      }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aUv");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { vao, count: v.length / 2 };
  }
  const cardMesh = mesh(64, 16);
  const lineMesh = (() => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const v = [];
    for (let i = 0; i <= 200; i++) v.push(i / 200, 0);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aUv");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { vao };
  })();

  // ==========================================================
  //  VISUELS
  // ==========================================================
  const SANS = "Inter, system-ui, sans-serif";
  const MONO = '"Space Mono", ui-monospace, monospace';

  // ----- Texture d'un projet -----
  function makeTexture(p) {
    const W = 800,
      H = 750,
      S = 1.5;
    const cv = document.createElement("canvas");
    cv.width = W * S;
    cv.height = H * S;
    const c = cv.getContext("2d");
    c.scale(S, S);

    c.save();
    c.beginPath();
    c.rect(0, 0, 800, 600);
    c.clip();
    if (p.photo) {
      const s = Math.max(800 / p.photo.width, 600 / p.photo.height);
      c.drawImage(
        p.photo,
        (800 - p.photo.width * s) / 2,
        (600 - p.photo.height * s) / 2,
        p.photo.width * s,
        p.photo.height * s,
      );
    } else {
      // pas d'image : aplat de couleur
      c.fillStyle = p.couleur || "#333";
      c.fillRect(0, 0, 800, 600);
      c.fillStyle = "#fff";
      c.font = `500 72px ${SANS}`;
      c.textAlign = "center";
      c.fillText(p.nom, 400, 325);
      c.textAlign = "left";
    }
    c.restore();

    // tags en haut à gauche
    c.font = `18px ${MONO}`;
    let x = 18;
    p.tags.forEach((tag) => {
      const label = `[${tag}]`,
        w = c.measureText(label).width;
      c.fillStyle = "rgba(0,0,0,.55)";
      c.fillRect(x - 3, 14, w + 6, 24);
      c.fillStyle = "#fff";
      c.fillText(label, x, 32);
      x += w + 18;
    });

    // légende sous l'image : nom à gauche, description à droite
    c.fillStyle = "#111";
    c.font = `400 38px ${SANS}`;
    c.fillText(p.nom, 18, 660);
    c.font = `17px ${MONO}`;
    c.fillStyle = "#6d6d70";
    let line = "",
      y = 652;
    p.description
      .toUpperCase()
      .split(" ")
      .forEach((word) => {
        if (c.measureText(line + word).width > 450) {
          c.fillText(line, 330, y);
          line = "";
          y += 27;
        }
        line += word + " ";
      });
    c.fillText(line, 330, y);
    return cv;
  }

  let dirty = true; // true = il faut redessiner

  function upload(p) {
    dirty = true;
    p.tex = p.tex || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, p.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    try {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        makeTexture(p),
      );
    } catch (e) {
      // image bloquée en file:// → visuel provisoire
      console.warn(
        "Ouvrez la page avec un serveur local (Live Server) pour vos images.",
      );
      p.photo = null;
      return upload(p);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  projects.forEach((p) => {
    upload(p);
    if (p.image) {
      const img = new Image();
      img.onload = () => {
        p.photo = img;
        upload(p);
      };
      img.onerror = () => console.warn("Image introuvable : " + p.image);
      img.src = p.image;
    }
  });
  document.fonts.ready.then(() => projects.forEach(upload));

  // ==========================================================
  //  SCROLL, RÈGLE ET ANIMATION
  // ==========================================================
  const buttons = projects.map((p, i) => {
    const b = document.createElement("button");
    const x = i / last;
    b.textContent = p.nom;
    b.style.left = `${x * 100}%`;
    b.style.transform = `translateX(${-x * 100}%)`;
    b.addEventListener("click", () => {
      const top = section.getBoundingClientRect().top + scrollY;
      const y =
        top +
        ((section.offsetHeight - stage.offsetHeight * (1 + FIN)) * (i + lead)) /
          (last + lead);
      if (lenis) lenis.scrollTo(y);
      else scrollTo(0, y);
    });
    labels.appendChild(b);
    return b;
  });

  let W,
    H,
    cardW,
    target = 0,
    pos = 0,
    bend = 0,
    current = -1;
  let lead = 1.25,
    startX = 0; // avance avant le 1er projet (écran titre)

  // position à l'écran du bord gauche du 1er projet
  function firstEdge(p) {
    const inside = VUE === "interieur";
    const c = Math.max(COURBURE_DEBUT, 0.001);
    const a = -p * STEP - ARC / 2;
    const z = 1 - (1 - Math.cos(a * c)) / c;
    const depth = inside ? z + RECUL : 2.8 - z;
    const front = inside ? 1 + RECUL : 1.8;
    return (
      W / 2 +
      ((Math.sin(a * c) / c) * (cardW / ARC) * front) / Math.max(depth, 0.05)
    );
  }
  function layout() {
    dirty = true;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    W = stage.clientWidth;
    H = stage.clientHeight;
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    gl.viewport(0, 0, canvas.width, canvas.height);
    cardW = W < 760 ? W * 0.76 : Math.min(W * LARGEUR, H * 0.64);
    // de combien reculer pour que le 1er projet dépasse juste à droite
    const wanted = W * (W < 760 ? 1.03 : APERCU);
    lead = 0;
    while (lead < 2.2 && firstEdge(-lead) < wanted) lead += 0.01;
    startX = firstEdge(-lead);
    section.style.height = `${H * (1 + (last + lead) * SCROLL_PAR_CARTE + FIN)}px`;
    readScroll();
  }

  // ----- CTA puis footer -----
  function updateEnd() {
    const distance = section.offsetHeight - stage.offsetHeight * (1 + FIN);
    const q = (-section.getBoundingClientRect().top - distance) / H;

    const etape = (debut, fin) => clamp((q - debut) / (fin - debut));
    const freine = (t) => 1 - (1 - t) ** 3; // rapide puis lent
    const doux = (t) => t * t * (3 - 2 * t); // doux aux deux bouts

    const entree = freine(etape(1.05, 1.9));
    const redresse = calm ? 1 : doux(etape(1.05, 2.15));
    const sortie = doux(etape(2.2, FIN));

    // le CTA glisse sur une boule
    const glisse = calm ? 1 : freine(etape(1.05, 2.1));
    const rayon = H * 0.9; // taille de la boule
    const angle = 80 * (1 - glisse); // position sur la boule

    cta.style.translate = `0 ${-sortie * H * 0.12}px`;
    cta.style.transform = `perspective(1600px)
      translateZ(${-rayon}px)
      rotateX(${angle}deg)
      translateZ(${rayon}px)
      scale(${1 - 0.08 * sortie})`;
    cta.style.opacity = clamp(glisse * 2.5); // apparition en fondu
    cta.style.filter = `brightness(${1 - 0.4 * sortie})`;
    cta.style.visibility = glisse > 0 ? "visible" : "hidden";
    // titre, texte et bouton apparaissent l'un après l'autre
    [...cta.children].forEach((el, i) => {
      const v = freine(etape(1.45 + i * 0.13, 1.9 + i * 0.13));
      el.style.opacity = v;
      el.style.translate = `0 ${(1 - v) * 28}px`;
    });

    // le footer monte, ses coins s'aplatissent
    footer.style.translate = `0 ${(1 - sortie) * 100}%`;
    footer.style.borderRadius = `${48 * (1 - sortie)}px ${48 * (1 - sortie)}px 0 0`;
    footer.style.visibility = sortie > 0 ? "visible" : "hidden";
  }

  function readScroll() {
    const distance = section.offsetHeight - stage.offsetHeight * (1 + FIN);
    target =
      clamp(-section.getBoundingClientRect().top / distance) * (last + lead) -
      lead +
      clamp((-section.getBoundingClientRect().top - distance) / H) *
        TOUR_PANNEAU;
    updateEnd();
  }

  function render() {
    requestAnimationFrame(render);
    if (Math.abs(target - pos) < 0.0005) pos = target;
    const goal = calm ? 0 : clamp((target - pos) * BEND, -BEND_MAX, BEND_MAX);
    if (pos === target && bend === 0 && !dirty) return; // rien ne bouge
    dirty = false;

    bend += (goal - bend) * 0.12;
    if (goal === 0 && Math.abs(bend) < 0.1) bend = 0;
    pos += (target - pos) * (calm ? 1 : INERTIE);

    const inside = VUE === "interieur";
    const curve =
      COURBURE_DEBUT + (COURBURE_FIN - COURBURE_DEBUT) * clamp(pos / last);
    const front = inside ? 1 + RECUL : 1.8;
    const focal = cardW / ARC; // px par unité, face caméra

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uBend, bend);
    // lignes horizontales
    gl.uniform1f(U.uLine, 1);
    gl.bindVertexArray(lineMesh.vao);
    for (let k = 1; k <= 10; k++) {
      gl.uniform1f(U.uTop, k * H * 0.092);
      gl.drawArrays(gl.LINE_STRIP, 0, 201);
    }

    // cartes, du fond vers l'avant
    gl.uniform1f(U.uLine, 0);
    gl.uniform1f(U.uArc, ARC);
    gl.uniform1f(U.uCurve, curve);
    gl.uniform1f(U.uRecul, RECUL);
    gl.uniform1f(U.uInside, inside ? 1 : 0);
    gl.uniform1f(U.uFocal, focal);
    gl.bindVertexArray(cardMesh.vao);

    projects
      .map((p, i) => ({ p, i, d: i - pos }))
      .filter((o) => Math.abs(o.d * STEP) < Math.PI * 0.6)
      .sort((a, b) =>
        inside ? Math.abs(a.d) - Math.abs(b.d) : Math.abs(b.d) - Math.abs(a.d),
      )
      .forEach(({ p, i, d }) => {
        const cardH = ARC * HAUTEUR; // hauteur dans le monde
        const total = cardH / 0.8; // image + légende
        // 1er, 3e, 5e : is-down — 2e, 4e, 6e : is-up (grands écrans seulement)
        const shift = GRAND_ECRAN.matches
          ? (i % 2 ? -DECALAGE : DECALAGE) / 100
          : 0;
        const offset = (shift * H) / focal;
        gl.uniform1f(U.uCenterY, H * 0.47);
        gl.uniform1f(U.uAngle, d * STEP);
        gl.uniform1f(U.uTop, offset - cardH / 2);
        gl.uniform1f(U.uHeight, total);
        gl.uniform1f(U.uReveal, clamp((2.4 - d) / 0.9));
        gl.uniform1f(U.uCaption, clamp((2 - Math.abs(d)) / 0.7));
        gl.bindTexture(gl.TEXTURE_2D, p.tex);
        gl.drawArrays(gl.TRIANGLES, 0, cardMesh.count);
      });

    // panneau plein écran, par-dessus les cartes
    const p = clamp((pos - last) / TOUR_PANNEAU);
    if (p > 0) {
      gl.uniform1f(U.uLine, 2);
      gl.uniform1f(U.uP, p);
      gl.uniform3fv(U.uColor, COULEUR_PANNEAU);
      gl.drawArrays(gl.TRIANGLES, 0, cardMesh.count);
    }

    // le titre glisse avec les projets : l'écart reste le même
    works.style.translate = `${firstEdge(Math.min(pos, 0.5)) - startX}px 0`;
    works.style.visibility = pos < 0.5 ? "visible" : "hidden";

    // la règle apparaît quand on arrive sur les projets
    const shown = clamp((pos + 0.5) / 0.5) * clamp(1 - p * 3);
    ruler.style.opacity = shown;
    ruler.style.visibility = shown ? "visible" : "hidden";
    cursor.style.left = `${clamp(pos / last) * 100}%`;
    const active = clamp(Math.round(pos), 0, last);
    if (active !== current) {
      current = active;
      buttons.forEach((b, i) => b.setAttribute("aria-current", i === active));
    }
  }

  addEventListener("scroll", readScroll, { passive: true });
  addEventListener("resize", layout);
  layout();
  pos = target;
  render();
})();
