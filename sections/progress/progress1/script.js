/* ---------- Réglages ---------- */
const FIRST = 3; // le 3e scroll arrive au point 01
const PER_POINT = 5; // scrolls entre deux points
const LAST = FIRST + PER_POINT * 3; // point 04
const END = LAST + 1; // vue globale
const HOLD = 900; // arrêt sur chaque point, en ms
const PARALLAX = 70;
const SMOOTH = 0.09;

const $ = (s) => document.querySelector(s);
const stage = $("#stage");
const canvas = $("#sky");
const ctx = canvas.getContext("2d");
const ui = $("#ui");
const next = $("#next");
const nodes = [...document.querySelectorAll(".node")];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);

/* ---------- Découpage des textes ---------- */
nodes.forEach((node) => {
  const h2 = node.querySelector("h2");
  const text = h2.textContent;
  h2.setAttribute("aria-label", text);
  h2.innerHTML = [...text]
    .map(
      (c, i) =>
        `<span aria-hidden="true" style="--i:${i}">${c === " " ? "&nbsp;" : c}</span>`,
    )
    .join("");
  node.querySelectorAll("li").forEach((li, i) => {
    li.innerHTML = `<span style="--i:${i}">${li.textContent}</span>`;
  });
});

/* ---------- Courbes ---------- */
const N = 100;

function spline(a, b, c, d, t) {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  );
}

function curve(P) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const a = P[Math.max(i - 1, 0)],
      b = P[i],
      c = P[i + 1],
      d = P[Math.min(i + 2, 3)];
    for (let n = i ? 1 : 0; n <= N; n++) {
      const p = {};
      for (const k in b) p[k] = spline(a[k], b[k], c[k], d[k], n / N);
      out.push(p);
    }
  }
  return out;
}

const world = curve([
  { x: 0, y: 0, z: 0 },
  { x: 481, y: -643, z: 900 },
  { x: 1011, y: -195, z: 1800 },
  { x: 1434, y: -734, z: 2500 },
]);

const flat = (list, s) =>
  curve(list.map(([x, y]) => ({ x, y }))).map((p) => ({ ...p, s }));
const VIEW0 = flat(
  [
    [261, 643],
    [743, 426],
    [1057, 578],
    [1258, 453],
  ],
  0.55,
);
const VIEW1 = flat(
  [
    [498, 615],
    [985, 343],
    [1253, 536],
    [1405, 399],
  ],
  0.72,
);

// vue globale finale : courbe de Bézier calée sur la capture
const VIEW_END = [];
[
  [
    [365, 722],
    [513, 619],
    [678, 432],
    [833, 393],
  ],
  [
    [833, 393],
    [952, 363],
    [1062, 470],
    [1187, 448],
  ],
  [
    [1187, 448],
    [1277, 432],
    [1349, 333],
    [1446, 251],
  ],
].forEach((b, i) => {
  for (let n = i ? 1 : 0; n <= N; n++) {
    const t = n / N,
      u = 1 - t;
    const at = (k) =>
      u * u * u * b[0][k] +
      3 * u * u * t * b[1][k] +
      3 * u * t * t * b[2][k] +
      t * t * t * b[3][k];
    VIEW_END.push({ x: at(0), y: at(1), s: 0.7 });
  }
});

const CAM0 = { x: 720, y: -370, z: -1900 };
const CAM1 = { x: 500, y: -260, z: -1450 };
const CAM2 = { x: 109, y: -80, z: -1000 };
const mix = (a, b, t) => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  z: lerp(a.z, b.z, t),
});

function project(p, cam) {
  const depth = p.z - cam.z;
  if (depth < 120) return null;
  const s = 1000 / depth;
  return { x: 959 + (p.x - cam.x) * s, y: 495 + (p.y - cam.y) * s, s, depth };
}

/* ---------- Étoiles et poussière ---------- */
const stars = Array.from({ length: 1500 }, () => ({
  x: rand(-3500, 5000),
  y: rand(-3500, 2500),
  z: rand(-600, 5500),
  r: rand(1, 2.6),
  a: rand(0.15, 0.55),
  cross: Math.random() < 0.07,
}));

const spread = () =>
  (Math.random() + Math.random() + Math.random() - 1.5) * 120;
const dust = Array.from({ length: 330 }, () => ({
  j: Math.floor(Math.random() * world.length),
  dx: spread(),
  dy: spread(),
  r: rand(1.2, 3),
  a: rand(0.2, 0.65),
  cross: Math.random() < 0.2,
}));

/* ---------- Taille ---------- */
let W, H, dpr, S, OX, OY;
function resize() {
  dpr = Math.min(devicePixelRatio, 2);
  W = stage.clientWidth;
  H = stage.clientHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  S = Math.min(W / 1919, H / 991);
  OX = (W - 1919 * S) / 2;
  OY = (H - 991 * S) / 2;
  ui.style.transform = `translate(${OX}px, ${OY}px) scale(${S})`;
}
addEventListener("resize", resize);
resize();

/* ---------- Scroll ---------- */
let step = 0;
let value = 0;
let acc = 0;
let last = 0;
let lockedUntil = 0;

function move(dir) {
  const now = performance.now();
  if (now < lockedUntil) return;
  const target = clamp(step + dir, 0, END);
  if (target === step) return;
  step = target;
  if (step === END || (step >= FIRST && (step - FIRST) % PER_POINT === 0)) {
    lockedUntil = now + HOLD;
  }
}

// vrai quand on doit laisser la page défiler normalement
const leaving = (dir) =>
  dir > 0 && step === END && performance.now() >= lockedUntil;

addEventListener(
  "wheel",
  (e) => {
    const d = e.deltaY * (e.deltaMode === 1 ? 40 : 1);
    if (scrollY > 1 || leaving(d)) return;
    e.preventDefault();
    if (Math.abs(d) >= 50) {
      if (e.timeStamp - last > 80) {
        move(Math.sign(d));
        last = e.timeStamp;
      }
      acc = 0;
    } else {
      acc += d;
      if (Math.abs(acc) >= 100) {
        move(Math.sign(acc));
        acc = 0;
      }
    }
  },
  { passive: false },
);

let touchY = 0;
stage.addEventListener("touchstart", (e) => (touchY = e.touches[0].clientY));
stage.addEventListener("touchmove", (e) => {
  const d = touchY - e.touches[0].clientY;
  if (Math.abs(d) <= 50) return;
  if (leaving(d)) next.scrollIntoView({ behavior: "smooth" });
  else move(Math.sign(d));
  touchY = e.touches[0].clientY;
});

addEventListener("keydown", (e) => {
  const dir = ["ArrowDown", "PageDown", " "].includes(e.key)
    ? 1
    : ["ArrowUp", "PageUp"].includes(e.key)
      ? -1
      : 0;
  if (!dir || scrollY > 1 || leaving(dir)) return;
  e.preventDefault();
  move(dir);
});

/* ---------- Souris ---------- */
const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener("pointermove", (e) => {
  if (reduced) return;
  mouse.x = (e.clientX / W) * 2 - 1;
  mouse.y = (e.clientY / H) * 2 - 1;
});
document.addEventListener("mouseleave", () => (mouse.x = mouse.y = 0));

const shift = (q) =>
  q && {
    ...q,
    x: q.x - mouse.sx * PARALLAX * Math.min(q.s, 1.6),
    y: q.y - mouse.sy * PARALLAX * 0.7 * Math.min(q.s, 1.6),
  };
const zoomBy = (q, z) =>
  q && { ...q, x: 959 + (q.x - 959) * z, y: 495 + (q.y - 495) * z };

/* ---------- Dessin ---------- */
function particle(x, y, size, alpha, isCross) {
  const color = `rgba(255,255,255,${alpha})`;
  if (!isCross) {
    ctx.fillStyle = color;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
    return;
  }
  const h = Math.min(size * 2.5, 9);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - h, y);
  ctx.lineTo(x + h, y);
  ctx.moveTo(x, y - h);
  ctx.lineTo(x, y + h);
  ctx.stroke();
}

function stroke(points, dash, alpha) {
  ctx.setLineDash(dash);
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  let pen = false;
  for (const q of points) {
    if (!q) {
      pen = false;
      continue;
    }
    pen ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
    pen = true;
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function frame(time) {
  value = reduced ? step : lerp(value, step, SMOOTH);
  mouse.sx = lerp(mouse.sx, mouse.x, 0.05);
  mouse.sy = lerp(mouse.sy, mouse.y, 0.05);

  const route = clamp((value - FIRST) / PER_POINT, 0, 3);
  const i0 = Math.min(Math.floor(route * N), world.length - 2);
  const k = route * N - i0;
  const out = clamp(value - LAST); // 0 → 1 vers la vue globale

  let cam;
  if (value < 1) cam = mix(CAM0, CAM1, value);
  else if (value < FIRST) cam = mix(CAM1, CAM2, (value - 1) / (FIRST - 1));
  else {
    const h = mix(world[i0], world[i0 + 1], k);
    const back = 1000 + Math.sin(Math.PI * (route % 1)) * 350;
    cam = { x: h.x + 109, y: h.y - 80, z: h.z - back };
  }

  let pts;
  let alpha = 1;
  if (value < FIRST) {
    const [A, B, t] =
      value < 1
        ? [VIEW0, VIEW1, value]
        : [
            VIEW1,
            world.map((p) => project(p, CAM2)),
            (value - 1) / (FIRST - 1),
          ];
    pts = A.map((a, i) =>
      shift({
        x: lerp(a.x, B[i].x, t),
        y: lerp(a.y, B[i].y, t),
        s: lerp(a.s, B[i].s, t),
      }),
    );
  } else if (out < 0.5) {
    // le gros plan s'éloigne et s'efface
    alpha = 1 - out * 2;
    pts = world.map((p) => zoomBy(shift(project(p, cam)), 1 - out * 0.5));
  } else {
    // la vue globale apparaît en dézoomant
    alpha = out * 2 - 1;
    pts = VIEW_END.map((p) => zoomBy(shift(p), 1 + (1 - out) * 0.6));
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * OX, dpr * OY);

  const starCam = mix(cam, CAM0, out);
  stars.forEach((st, i) => {
    const q = shift(project(st, starCam));
    if (!q) return;
    const twinkle = reduced ? 1 : 0.8 + 0.2 * Math.sin(time / 700 + i);
    const fade = clamp((q.depth - 120) / 500);
    particle(
      q.x,
      q.y,
      Math.min(st.r * q.s, 4),
      st.a * twinkle * fade,
      st.cross,
    );
  });

  ctx.globalAlpha = alpha;

  dust.forEach((d) => {
    const q = pts[d.j];
    if (!q) return;
    const s = Math.min(q.s, 1.6);
    particle(
      q.x + d.dx * s,
      q.y + d.dy * s,
      Math.min(d.r * s, 4),
      d.a,
      d.cross,
    );
  });

  const a = pts[i0],
    b = pts[i0 + 1];
  const head = a && b ? { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) } : null;

  [
    [9, 11],
    [5, 7],
    [2, 5],
  ].forEach((dash, i) => {
    const from = i * N,
      to = from + N;
    if (i0 >= to - 1 && route >= i + 1) {
      stroke(pts.slice(from, to + 1), [], 0.7);
    } else if (i0 >= from && route > i) {
      stroke([...pts.slice(from, i0 + 1), head], [], 0.7);
      stroke([head, ...pts.slice(i0 + 1, to + 1)], dash, 0.3);
    } else {
      stroke(pts.slice(from, to + 1), dash, 0.3);
    }
  });

  nodes.forEach((node, i) => {
    const q = pts[i * N];
    const target = FIRST + i * PER_POINT;
    const on = step === target && Math.abs(value - target) < 0.35;
    const all = step === END && out > 0.6;
    node.classList.toggle("on", on);
    node.classList.toggle("all", all);
    node.style.visibility = q ? "visible" : "hidden";
    if (!q) return;
    node.style.transform = `translate(${q.x}px, ${q.y}px)`;

    if (on || all) return;
    particle(q.x, q.y, 4, 0.9, true);
    ctx.fillStyle = `rgba(255,255,255,${route > i ? 0.8 : 0.28})`;
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(`0${i + 1}`, q.x + 14, q.y - 14);
  });

  if (head && route > 0 && Math.abs(route - Math.round(route)) > 0.03) {
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(head.x - 6, head.y - 6);
    ctx.lineTo(head.x + 6, head.y + 6);
    ctx.moveTo(head.x + 6, head.y - 6);
    ctx.lineTo(head.x - 6, head.y + 6);
    ctx.moveTo(head.x + 3.5, head.y);
    ctx.arc(head.x, head.y, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;

  $("#spark").classList.toggle("glow", step === 0);

  const minutes = String(Math.abs(Math.round(cam.x / 25)) % 60).padStart(
    2,
    "0",
  );
  const dec = Math.round(cam.y / 200);
  $("#coords").textContent =
    `RA 00H ${minutes}M 55S · DEC ${dec > 0 ? "+" : ""}${dec}° 42'`;

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
