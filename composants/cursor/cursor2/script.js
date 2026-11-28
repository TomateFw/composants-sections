/* =====================================================================
   Curseur fluide Lenval
   Une simulation de fluide calculée par la carte graphique (WebGL / shaders).
   Quand tu bouges la souris, tu pousses un fluide invisible qui laisse une
   traînée blanc cassé sur toute la page, puis qui s'estompe.

   Ce que le script utilise :
     - <canvas data-fluid-cursor> : le canvas plein écran (voir index.html)
     - THREE (Three.js) : seulement pour parler à WebGL (via l'importmap d'index.html)
     - gsap.ticker : la boucle qui appelle step() à chaque image (GSAP chargé en <script>)

   Comment ça marche, en bref (à chaque image) :
     1. la souris ajoute de la vitesse + de la couleur (splat)
     2-5. on calcule la pression pour que le fluide reste « incompressible »
     6. on déplace la vitesse puis la couleur selon la vitesse (advection)
     7. on affiche la couleur à l'écran
   Chaque étape = un petit programme GPU (« shader ») ci-dessous.
   ===================================================================== */

import * as THREE from "three";

// =====================================================================
// PARTIE 1 : LES SHADERS (programmes GLSL exécutés par la carte graphique)
// Recopiés à l'identique de l'original (sauf l'affichage du logo du loader,
// qui n'est pas inclus ici).
// =====================================================================

// Vertex commun : un triangle plein écran + les uv des 4 voisins (gauche, droite, haut, bas)
const fluidVertexShader = `
    precision highp float;
    in vec3 position;
    uniform vec2 texelSize;
    out vec2 vUv;
    out vec2 vL;
    out vec2 vR;
    out vec2 vT;
    out vec2 vB;
    void main() {
      vUv = position.xy * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

// Splat : ajoute une tache gaussienne (vitesse ou densité) à l'endroit du pointeur
const splatShader = `
    uniform sampler2D uTarget;
    uniform float uAspect;
    uniform vec3 uColor;
    uniform vec2 uPoint;
    uniform float uRadius;
    void main() {
      vec2 p = vUv - uPoint;
      p.x *= uAspect;
      fragColor = vec4(texture(uTarget, vUv).xyz + exp(-dot(p, p) / uRadius) * uColor, 1.0);
    }
  `;

// Advection : déplace une texture selon le champ de vitesse (avec dissipation)
const advectionShader = `
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform float uDt;
    uniform float uDissipation;
    void main() {
      vec2 coord = vUv - uDt * texture(uVelocity, vUv).xy * texelSize;
      fragColor = vec4(uDissipation * texture(uSource, coord).xyz, 1.0);
    }
  `;

// Divergence du champ de vitesse (bords = murs)
const divergenceShader = `
    uniform sampler2D uVelocity;
    void main() {
      float L = texture(uVelocity, vL).x;
      float R = texture(uVelocity, vR).x;
      float T = texture(uVelocity, vT).y;
      float B = texture(uVelocity, vB).y;
      vec2 C = texture(uVelocity, vUv).xy;
      if (vL.x < 0.0) L = -C.x;
      if (vR.x > 1.0) R = -C.x;
      if (vT.y > 1.0) T = -C.y;
      if (vB.y < 0.0) B = -C.y;
      fragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
    }
  `;

// Multiplie une texture par une valeur (sert à atténuer la pression)
const clearShader = `
    uniform sampler2D uTexture;
    uniform float uValue;
    void main() {
      fragColor = uValue * texture(uTexture, vUv);
    }
  `;

// Pression : une itération de Jacobi
const pressureShader = `
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    void main() {
      float L = texture(uPressure, vL).x;
      float R = texture(uPressure, vR).x;
      float T = texture(uPressure, vT).x;
      float B = texture(uPressure, vB).x;
      float div = texture(uDivergence, vUv).x;
      fragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
    }
  `;

// Soustrait le gradient de pression à la vitesse (champ sans divergence)
const gradientSubtractShader = `
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    void main() {
      float L = texture(uPressure, vL).x;
      float R = texture(uPressure, vR).x;
      float T = texture(uPressure, vT).x;
      float B = texture(uPressure, vB).x;
      fragColor = vec4(texture(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0);
    }
  `;

// Affichage : transforme la densité en blanc cassé avec de la transparence
const displayShader = `
    uniform sampler2D uDensity;
    uniform vec3 uColor;
    uniform float uIntensity;
    void main() {
      float density = texture(uDensity, vUv).b;
      float a = clamp(density * uIntensity, 0.0, 1.0);
      fragColor = vec4(uColor * a, a);
    }
  `;

// Enveloppe commune des fragment shaders : déclarations d'entrée/sortie + corps propre à chaque passe
function buildFluidFragmentShader(body) {
  return `
      precision highp float;
      precision highp sampler2D;
      uniform vec2 texelSize;
      in vec2 vUv;
      in vec2 vL;
      in vec2 vR;
      in vec2 vT;
      in vec2 vB;
      out vec4 fragColor;
      ${body}
    `;
}

// =====================================================================
// PARTIE 2 : LE SCRIPT (réglages + simulation)
// =====================================================================

// Couleur de la traînée (blanc cassé)
const INK_COLOR = [249 / 255, 244 / 255, 238 / 255];
// Intensité de la traînée
const DENSITY_INTENSITY = 0.03;
// Résolution de la simulation (vitesse, pression) et de la couleur
const SIM_RESOLUTION = 128;
const DYE_RESOLUTION = 512;
// Nombre d'itérations pour calculer la pression
const PRESSURE_ITERATIONS = 3;
// Pertes d'énergie à chaque image
const DENSITY_DISSIPATION = 0.98;
const VELOCITY_DISSIPATION = 1;
const PRESSURE_DISSIPATION = 0.5;
// Rayon d'une tache, force de poussée du pointeur, pas de temps
const SPLAT_RADIUS = 0.005;
const SPLAT_FORCE = 5;
const TIME_STEP = 0.016;
// Après ce nombre d'images sans mouvement de la souris, la simulation s'arrête
const MAX_IDLE_FRAMES = 300;

async function initFluidCursor() {
  const canvas = document.querySelector("[data-fluid-cursor]");
  if (!canvas) return;

  // Moteur de rendu transparent, de la taille de la fenêtre
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    premultipliedAlpha: true,
  });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  // Un seul triangle plein écran, dessiné avec différents matériaux (une « passe » par matériau)
  const camera = new THREE.Camera();
  const triangleGeometry = new THREE.BufferGeometry();
  triangleGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const fullscreenMesh = new THREE.Mesh(triangleGeometry);
  fullscreenMesh.frustumCulled = false;

  // Textures de travail (demi-float)
  const createTarget = (size, format, filter) =>
    new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      format,
      minFilter: filter,
      magFilter: filter,
      depthBuffer: false,
    });
  // Paire lecture/écriture : on lit l'une, on écrit dans l'autre, puis on les échange
  const createDoubleTarget = (...args) => ({
    read: createTarget(...args),
    write: createTarget(...args),
    swap() {
      [this.read, this.write] = [this.write, this.read];
    },
  });

  const dye = createDoubleTarget(
    DYE_RESOLUTION,
    THREE.RGBAFormat,
    THREE.LinearFilter,
  );
  const velocity = createDoubleTarget(
    SIM_RESOLUTION,
    THREE.RGFormat,
    THREE.LinearFilter,
  );
  const pressure = createDoubleTarget(
    SIM_RESOLUTION,
    THREE.RedFormat,
    THREE.NearestFilter,
  );
  const divergence = createTarget(
    SIM_RESOLUTION,
    THREE.RedFormat,
    THREE.NearestFilter,
  );

  // Matériaux : un par étape de la simulation
  const texelSize = {
    value: new THREE.Vector2(1 / SIM_RESOLUTION, 1 / SIM_RESOLUTION),
  };
  const createMaterial = (fragmentBody, uniforms) =>
    new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: fluidVertexShader,
      fragmentShader: buildFluidFragmentShader(fragmentBody),
      uniforms: {
        texelSize,
        ...uniforms,
      },
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    });

  const splatMaterial = createMaterial(splatShader, {
    uTarget: { value: null },
    uAspect: { value: window.innerWidth / window.innerHeight },
    uColor: { value: new THREE.Vector3() },
    uPoint: { value: new THREE.Vector2() },
    uRadius: { value: SPLAT_RADIUS },
  });
  const advectionMaterial = createMaterial(advectionShader, {
    uVelocity: { value: null },
    uSource: { value: null },
    uDt: { value: TIME_STEP },
    uDissipation: { value: 1 },
  });
  const divergenceMaterial = createMaterial(divergenceShader, {
    uVelocity: { value: null },
  });
  const clearMaterial = createMaterial(clearShader, {
    uTexture: { value: null },
    uValue: { value: PRESSURE_DISSIPATION },
  });
  const pressureMaterial = createMaterial(pressureShader, {
    uPressure: { value: null },
    uDivergence: { value: divergence.texture },
  });
  const gradientSubtractMaterial = createMaterial(gradientSubtractShader, {
    uPressure: { value: null },
    uVelocity: { value: null },
  });
  const displayMaterial = createMaterial(displayShader, {
    uDensity: { value: null },
    uColor: { value: new THREE.Vector3(...INK_COLOR) },
    uIntensity: { value: DENSITY_INTENSITY },
  });

  const pendingSplats = []; // mouvements de souris en attente d'être dessinés
  let framesSinceMove = Infinity;
  let lastX = null;
  let lastY = null;

  // Dessine le triangle plein écran avec un matériau, dans une texture (ou à l'écran si target = null)
  function renderPass(material, target) {
    fullscreenMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(fullscreenMesh, camera);
  }

  // Une image de la simulation
  function step() {
    if (framesSinceMove++ > MAX_IDLE_FRAMES) return;

    // 1. Ajoute les mouvements de souris à la vitesse et à la couleur
    pendingSplats.splice(0).forEach(({ x, y, dx, dy }) => {
      splatMaterial.uniforms.uPoint.value.set(x, y);
      splatMaterial.uniforms.uColor.value.set(dx, dy, 1);
      splatMaterial.uniforms.uTarget.value = velocity.read.texture;
      renderPass(splatMaterial, velocity.write);
      velocity.swap();
      splatMaterial.uniforms.uTarget.value = dye.read.texture;
      renderPass(splatMaterial, dye.write);
      dye.swap();
    });

    // 2. Calcule la divergence de la vitesse
    divergenceMaterial.uniforms.uVelocity.value = velocity.read.texture;
    renderPass(divergenceMaterial, divergence);

    // 3. Atténue la pression de l'image précédente
    clearMaterial.uniforms.uTexture.value = pressure.read.texture;
    renderPass(clearMaterial, pressure.write);
    pressure.swap();

    // 4. Calcule la nouvelle pression (itérations)
    for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
      pressureMaterial.uniforms.uPressure.value = pressure.read.texture;
      renderPass(pressureMaterial, pressure.write);
      pressure.swap();
    }

    // 5. Retire la pression de la vitesse
    gradientSubtractMaterial.uniforms.uPressure.value = pressure.read.texture;
    gradientSubtractMaterial.uniforms.uVelocity.value = velocity.read.texture;
    renderPass(gradientSubtractMaterial, velocity.write);
    velocity.swap();

    // 6. Déplace la vitesse puis la couleur selon la vitesse
    advectionMaterial.uniforms.uVelocity.value = velocity.read.texture;
    advectionMaterial.uniforms.uSource.value = velocity.read.texture;
    advectionMaterial.uniforms.uDissipation.value = VELOCITY_DISSIPATION;
    renderPass(advectionMaterial, velocity.write);
    velocity.swap();
    advectionMaterial.uniforms.uVelocity.value = velocity.read.texture;
    advectionMaterial.uniforms.uSource.value = dye.read.texture;
    advectionMaterial.uniforms.uDissipation.value = DENSITY_DISSIPATION;
    renderPass(advectionMaterial, dye.write);
    dye.swap();

    // 7. Affiche le résultat à l'écran
    displayMaterial.uniforms.uDensity.value = dye.read.texture;
    renderPass(displayMaterial, null);
  }

  // Chaque déplacement de la souris est mis en file d'attente
  window.addEventListener("pointermove", (event) => {
    const x = event.clientX;
    const y = event.clientY;
    if (lastX !== null && !(x === lastX && y === lastY)) {
      pendingSplats.push({
        x: x / window.innerWidth,
        y: 1 - y / window.innerHeight,
        dx: (x - lastX) * SPLAT_FORCE,
        dy: (lastY - y) * SPLAT_FORCE,
      });
      framesSinceMove = 0;
    }
    lastX = x;
    lastY = y;
  });

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    splatMaterial.uniforms.uAspect.value =
      window.innerWidth / window.innerHeight;
  });

  gsap.ticker.add(step);
}

// Lancement (le module est exécuté après le chargement de la page)
initFluidCursor();
