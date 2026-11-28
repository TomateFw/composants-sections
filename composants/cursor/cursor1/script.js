// ==========================================================================
// Cursor — Dither + fluide. Le code est expliqué ligne par ligne ci-dessous.
// ==========================================================================

// ==========================================================================
// FOND "DITHER" + TRAÎNÉE DE FLUIDE (WebGL2)
//
// Comment ça marche, en 3 étapes :
//   1. Des vagues de bruit se déplacent lentement (shader MAIN).
//   2. L'image est transformée en points noirs et blancs avec une "trame de Bayer" (le dithering).
//   3. Quand la souris bouge, on pousse un fluide invisible (vitesse + colorant). Le colorant est
//      dessiné en points menthe par-dessus : c'est la traînée.
//
// WebGL, c'est du code qui tourne sur la carte graphique : les "shaders" ci-dessous sont écrits
// en GLSL (un autre langage), dans des textes entre accents graves.
// ==========================================================================

// Réglages (vous pouvez les modifier pour voir l'effet)
const WAVE_SPEED = 0.006;      // vitesse des vagues
const PIXEL_SIZE = 2;          // taille des points
const TRAIL_FORCE = 2200;      // force de la souris sur le fluide
const TRAIL_AMOUNT = 0.35;     // quantité de colorant déposée par la souris
const VELOCITY_FADE = 1.8;     // vitesse à laquelle le mouvement s'arrête
const DYE_FADE = 3.2;          // vitesse à laquelle la traînée disparaît

// --- Shader 1 : un rectangle plein écran (commun à tous les autres) ---
const VERTEX_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;                                   // coordonnées de 0 à 1
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}`;

// --- Shader 2 : "splat" = ajoute une tache (de vitesse ou de colorant) à l'endroit de la souris ---
const SPLAT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTarget;   // ce qu'il y avait avant
uniform vec2 uPoint;         // position de la souris
uniform vec3 uValue;         // valeur à ajouter
uniform float uAspect;
uniform float uRadius;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  float strength = exp(-dot(p, p) / uRadius);   // plus on est loin de la souris, plus c'est faible
  outColor = vec4(texture(uTarget, vUv).xyz + uValue * strength, 1.0);
}`;

// --- Shader 3 : "advection" = le fluide emporte avec lui ce qu'il contient ---
const ADVECT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uDt;
uniform float uFade;
void main() {
  vec2 from = vUv - uDt * texture(uVelocity, vUv).xy * uTexel;   // d'où vient ce point ?
  outColor = texture(uSource, from) / (1.0 + uFade * uDt);       // et on l'estompe un peu
}`;

// --- Shader 4 : MAIN = dessine l'image finale (vagues + dithering + traînée) ---
const MAIN_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uResolution;
uniform float uTime;
uniform float uAspect;
uniform float uWaveSpeed;
uniform float uPixelSize;
uniform sampler2D uDye;       // la traînée de fluide
uniform float uTrailOn;

// ----- Bruit de Perlin (génère des vagues douces et "naturelles") -----
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec2 fade(vec2 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
float cnoise(vec2 P) {
  vec4 Pi = floor(P.xyxy) + vec4(0.0, 0.0, 1.0, 1.0);
  vec4 Pf = fract(P.xyxy) - vec4(0.0, 0.0, 1.0, 1.0);
  Pi = mod289(Pi);
  vec4 ix = Pi.xzxz; vec4 iy = Pi.yyww;
  vec4 fx = Pf.xzxz; vec4 fy = Pf.yyww;
  vec4 i = permute(permute(ix) + iy);
  vec4 gx = fract(i * (1.0 / 41.0)) * 2.0 - 1.0;
  vec4 gy = abs(gx) - 0.5;
  vec4 tx = floor(gx + 0.5);
  gx = gx - tx;
  vec2 g00 = vec2(gx.x, gy.x); vec2 g10 = vec2(gx.y, gy.y);
  vec2 g01 = vec2(gx.z, gy.z); vec2 g11 = vec2(gx.w, gy.w);
  vec4 norm = taylorInvSqrt(vec4(dot(g00, g00), dot(g01, g01), dot(g10, g10), dot(g11, g11)));
  g00 *= norm.x; g01 *= norm.y; g10 *= norm.z; g11 *= norm.w;
  float n00 = dot(g00, vec2(fx.x, fy.x)); float n10 = dot(g10, vec2(fx.y, fy.y));
  float n01 = dot(g01, vec2(fx.z, fy.z)); float n11 = dot(g11, vec2(fx.w, fy.w));
  vec2 fade_xy = fade(Pf.xy);
  vec2 n_x = mix(vec2(n00, n01), vec2(n10, n11), fade_xy.x);
  return 2.3 * mix(n_x.x, n_x.y, fade_xy.y);
}

// Plusieurs couches de bruit superposées (de plus en plus fines)
float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amplitude * abs(cnoise(p));
    p *= 3.0;            // fréquence
    amplitude *= 0.4;    // amplitude
  }
  return value;
}

// ----- Trame de Bayer : une grille 8x8 de seuils, qui crée l'effet "points" -----
const float bayer[64] = float[64](
   0.0/64.0, 48.0/64.0, 12.0/64.0, 60.0/64.0,  3.0/64.0, 51.0/64.0, 15.0/64.0, 63.0/64.0,
  32.0/64.0, 16.0/64.0, 44.0/64.0, 28.0/64.0, 35.0/64.0, 19.0/64.0, 47.0/64.0, 31.0/64.0,
   8.0/64.0, 56.0/64.0,  4.0/64.0, 52.0/64.0, 11.0/64.0, 59.0/64.0,  7.0/64.0, 55.0/64.0,
  40.0/64.0, 24.0/64.0, 36.0/64.0, 20.0/64.0, 43.0/64.0, 27.0/64.0, 39.0/64.0, 23.0/64.0,
   2.0/64.0, 50.0/64.0, 14.0/64.0, 62.0/64.0,  1.0/64.0, 49.0/64.0, 13.0/64.0, 61.0/64.0,
  34.0/64.0, 18.0/64.0, 46.0/64.0, 30.0/64.0, 33.0/64.0, 17.0/64.0, 45.0/64.0, 29.0/64.0,
  10.0/64.0, 58.0/64.0,  6.0/64.0, 54.0/64.0,  9.0/64.0, 57.0/64.0,  5.0/64.0, 53.0/64.0,
  42.0/64.0, 26.0/64.0, 38.0/64.0, 22.0/64.0, 41.0/64.0, 25.0/64.0, 37.0/64.0, 21.0/64.0
);

void main() {
  // 1. On travaille par "gros pixels" de uPixelSize
  vec2 pixelUv = (uPixelSize / uResolution) * floor(vUv / (uPixelSize / uResolution));

  // 2. Les vagues : on déforme le bruit avec lui-même pour un aspect "liquide"
  vec2 p = pixelUv - 0.5;
  p.x *= uAspect;
  float base = fbm(p);
  float distorted = fbm(p + base * 0.5);
  float wave = fbm(p - uTime * uWaveSpeed + distorted * 0.1);
  wave = smoothstep(0.28, 0.72, wave);
  wave = pow(clamp(wave, 0.0, 1.0), 1.2);
  vec3 color = mix(vec3(0.533), vec3(0.878), wave);     // gris foncé -> gris clair

  // 3. Le dithering : on compare la couleur au seuil de la grille de Bayer
  vec2 cell = floor(vUv * uResolution / uPixelSize);
  int x = int(mod(cell.x, 8.0));
  int y = int(mod(cell.y, 8.0));
  float threshold = bayer[y * 8 + x];
  color += (threshold - 0.25);                 // on décale selon le seuil
  color = clamp(color - 0.18, 0.0, 1.0);
  color = floor(color + 0.5);                  // résultat : noir (0) ou blanc (1)

  // 4. La traînée menthe : le colorant du fluide, lui aussi transformé en points
  float dye = texture(uDye, pixelUv).r * uTrailOn;
  float isTrail = step(threshold, dye);
  vec3 mint = vec3(0.631, 1.0, 0.796);
  outColor = vec4(mix(color, mint, isTrail), 1.0);
}`;


// --------------------------------------------------------------------------
// Petites fonctions utilitaires WebGL
// --------------------------------------------------------------------------

// Compile un shader et vérifie qu'il n'y a pas d'erreur
function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

// Assemble un shader "vertex" et un shader "fragment" en un programme
function createProgram(gl, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  return program;
}

// Crée une "cible" : une texture dans laquelle on peut dessiner (valeurs décimales, pas seulement 0-255)
function createTarget(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  return { texture: texture, framebuffer: framebuffer, width: width, height: height };
}

// Une "paire" de cibles : on lit dans l'une pendant qu'on écrit dans l'autre, puis on les échange
function createPair(gl, width, height) {
  const pair = {
    read: createTarget(gl, width, height),
    write: createTarget(gl, width, height),
    swap: function () {
      const tmp = pair.read;
      pair.read = pair.write;
      pair.write = tmp;
    },
  };
  return pair;
}


// --------------------------------------------------------------------------
// La fonction principale : startDither(élément) remplit l'élément avec le fond animé
// --------------------------------------------------------------------------
function startDither(container) {
  // On crée un <canvas> (la zone de dessin) et on le met dans le conteneur
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute; inset:0; width:100%; height:100%; display:block;";
  container.appendChild(canvas);

  const gl = canvas.getContext("webgl2");
  if (!gl) {
    console.warn("WebGL2 n'est pas disponible : le fond animé est désactivé.");
    return;
  }

  // Le fluide a besoin de textures décimales : on vérifie que le navigateur sait faire
  const fluidWorks = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));

  // Les 4 programmes
  const mainProgram = createProgram(gl, MAIN_SHADER);
  const splatProgram = createProgram(gl, SPLAT_SHADER);
  const advectProgram = createProgram(gl, ADVECT_SHADER);

  // Un rectangle qui couvre tout l'écran (2 triangles), utilisé par chaque passe de dessin
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // Les données du fluide : vitesse et colorant (créées dans resize(), car elles dépendent de la taille)
  let velocity = null;
  let dye = null;
  let aspect = 1;

  // Dessine avec un programme, dans une cible (ou à l'écran si target = null)
  function draw(program, target, setUniforms) {
    gl.useProgram(program);
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.viewport(0, 0, target.width, target.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    setUniforms();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Branche une texture sur une "prise" du shader
  function bindTexture(program, name, unit, texture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }

  // Appelée au début et à chaque changement de taille du conteneur
  function resize() {
    const width = Math.floor(container.clientWidth);
    const height = Math.floor(container.clientHeight);
    if (width === 0 || height === 0) return;
    canvas.width = width;
    canvas.height = height;
    aspect = width / height;

    if (fluidWorks) {
      // La simulation est beaucoup plus petite que l'écran (c'est plus rapide)
      const simW = Math.round(128 * Math.max(aspect, 1));
      velocity = createPair(gl, simW, Math.max(1, Math.round(simW / aspect)));
      dye = createPair(gl, simW * 3, Math.max(1, Math.round(simW * 3 / aspect)));
    }
  }
  new ResizeObserver(resize).observe(container);
  resize();

  // ----- La souris -----
  const mouse = { x: 0, y: 0, hasPrevious: false };

  window.addEventListener("pointermove", function (event) {
    if (!fluidWorks || !velocity) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;          // 0 à 1 de gauche à droite
    const y = 1 - (event.clientY - rect.top) / rect.height;      // 0 à 1 de bas en haut

    const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    if (inside && mouse.hasPrevious) {
      // On pousse le fluide dans la direction où la souris vient de se déplacer
      addSplat(x, y, x - mouse.x, y - mouse.y);
    }
    mouse.x = x;
    mouse.y = y;
    mouse.hasPrevious = inside;
  });

  // Ajoute une tache de vitesse et une tache de colorant
  function addSplat(x, y, dx, dy) {
    const radius = Math.pow(48 / canvas.height, 2);

    draw(splatProgram, velocity.write, function () {
      bindTexture(splatProgram, "uTarget", 0, velocity.read.texture);
      gl.uniform2f(gl.getUniformLocation(splatProgram, "uPoint"), x, y);
      gl.uniform3f(gl.getUniformLocation(splatProgram, "uValue"), dx * TRAIL_FORCE, dy * TRAIL_FORCE, 0);
      gl.uniform1f(gl.getUniformLocation(splatProgram, "uAspect"), aspect);
      gl.uniform1f(gl.getUniformLocation(splatProgram, "uRadius"), radius);
    });
    velocity.swap();

    draw(splatProgram, dye.write, function () {
      bindTexture(splatProgram, "uTarget", 0, dye.read.texture);
      gl.uniform2f(gl.getUniformLocation(splatProgram, "uPoint"), x, y);
      gl.uniform3f(gl.getUniformLocation(splatProgram, "uValue"), TRAIL_AMOUNT, 0, 0);
      gl.uniform1f(gl.getUniformLocation(splatProgram, "uAspect"), aspect);
      gl.uniform1f(gl.getUniformLocation(splatProgram, "uRadius"), radius);
    });
    dye.swap();
  }

  // Fait avancer le fluide d'un petit pas de temps
  function stepFluid(dt) {
    // 1) la vitesse s'emporte elle-même (et ralentit peu à peu)
    draw(advectProgram, velocity.write, function () {
      bindTexture(advectProgram, "uVelocity", 0, velocity.read.texture);
      bindTexture(advectProgram, "uSource", 1, velocity.read.texture);
      gl.uniform2f(gl.getUniformLocation(advectProgram, "uTexel"), 1 / velocity.read.width, 1 / velocity.read.height);
      gl.uniform1f(gl.getUniformLocation(advectProgram, "uDt"), dt);
      gl.uniform1f(gl.getUniformLocation(advectProgram, "uFade"), VELOCITY_FADE);
    });
    velocity.swap();

    // 2) le colorant est emporté par la vitesse (et s'estompe)
    draw(advectProgram, dye.write, function () {
      bindTexture(advectProgram, "uVelocity", 0, velocity.read.texture);
      bindTexture(advectProgram, "uSource", 1, dye.read.texture);
      gl.uniform2f(gl.getUniformLocation(advectProgram, "uTexel"), 1 / dye.read.width, 1 / dye.read.height);
      gl.uniform1f(gl.getUniformLocation(advectProgram, "uDt"), dt);
      gl.uniform1f(gl.getUniformLocation(advectProgram, "uFade"), DYE_FADE);
    });
    dye.swap();
  }

  // ----- La boucle d'animation : appelée ~60 fois par seconde -----
  let time = 0;
  let lastFrame = performance.now();
  let isVisible = true;

  // On met l'animation en pause quand le fond n'est pas visible à l'écran
  new IntersectionObserver(function (entries) {
    isVisible = entries[0].isIntersecting;
  }).observe(container);

  function frame(now) {
    requestAnimationFrame(frame);
    if (!isVisible || canvas.width === 0) return;

    const dt = Math.min((now - lastFrame) / 1000, 0.1);   // temps écoulé en secondes
    lastFrame = now;
    time += dt;

    if (fluidWorks && velocity) stepFluid(Math.min(Math.max(dt, 0.001), 0.0166));

    // On dessine l'image finale à l'écran
    draw(mainProgram, null, function () {
      gl.uniform2f(gl.getUniformLocation(mainProgram, "uResolution"), canvas.width, canvas.height);
      gl.uniform1f(gl.getUniformLocation(mainProgram, "uTime"), time);
      gl.uniform1f(gl.getUniformLocation(mainProgram, "uAspect"), aspect);
      gl.uniform1f(gl.getUniformLocation(mainProgram, "uWaveSpeed"), WAVE_SPEED);
      gl.uniform1f(gl.getUniformLocation(mainProgram, "uPixelSize"), PIXEL_SIZE);
      gl.uniform1f(gl.getUniformLocation(mainProgram, "uTrailOn"), fluidWorks ? 1 : 0);
      // S'il n'y a pas de fluide, on branche quand même une texture (n'importe laquelle)
      bindTexture(mainProgram, "uDye", 0, fluidWorks && dye ? dye.read.texture : null);
    });
  }
  requestAnimationFrame(frame);
}

// ----- On lance l'effet sur l'élément #dither -----
startDither(document.getElementById("dither"));
