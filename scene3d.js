// UC Luxury — 3D boutique. Builds the storefront and the shop floor in three.js,
// walks the camera through the door, and flies it to a stand when one is chosen.
import * as THREE from "./vendor/three.module.min.js";

const canvas = document.getElementById("gl");
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
const loader = new THREE.TextureLoader();

/* ---------- procedural PBR textures: colour + surface relief (normal) + gloss (roughness) ---------- */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// small value-noise + fbm, enough for grain, plaster clouds and marble veins
const P = new Uint8Array(512); { const a = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const fade = t => t * t * (3 - 2 * t);
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const h = (i, j) => P[(P[(xi + i) & 255] + yi + j) & 255] / 255, u = fade(xf), v = fade(yf);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v; }
function fbm(x, y, o = 4) { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= .5; } return s; }
function tex(c, srgb, repeat) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
// builds colour, height and roughness canvases pixel by pixel, then derives a tiling normal map from height
function surface(size, fn, strength, repeat) {
  const mk = () => { const c = document.createElement("canvas"); c.width = c.height = size; return c; };
  const cc = mk(), nc = mk(), rc = mk();
  const col = cc.getContext("2d").createImageData(size, size), rou = rc.getContext("2d").createImageData(size, size), nor = nc.getContext("2d").createImageData(size, size);
  const H = new Float32Array(size * size), out = { r: 0, g: 0, b: 0, h: 0, rough: .5 };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    fn(x, y, out); const i = y * size + x, k = i * 4;
    col.data[k] = out.r; col.data[k + 1] = out.g; col.data[k + 2] = out.b; col.data[k + 3] = 255;
    const r = Math.max(0, Math.min(255, out.rough * 255)); rou.data[k] = rou.data[k + 1] = rou.data[k + 2] = r; rou.data[k + 3] = 255; H[i] = out.h;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (xx, yy) => H[((yy + size) % size) * size + ((xx + size) % size)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), k = (y * size + x) * 4;
    nor.data[k] = (-dx / l * .5 + .5) * 255; nor.data[k + 1] = (dy / l * .5 + .5) * 255; nor.data[k + 2] = (1 / l * .5 + .5) * 255; nor.data[k + 3] = 255;
  }
  cc.getContext("2d").putImageData(col, 0, 0); rc.getContext("2d").putImageData(rou, 0, 0); nc.getContext("2d").putImageData(nor, 0, 0);
  return { map: tex(cc, true, repeat), normalMap: tex(nc, false, repeat), roughnessMap: tex(rc, false, repeat) };
}
const SZ = Math.min(1024, renderer.capabilities.maxTextureSize, innerWidth < 700 ? 512 : 1024);
const S = SZ / 1024;

// oak planks: staggered lengths, per-plank tone, flowing grain, bevelled joints
const ROWS = 12, rowH = SZ / ROWS, rowOff = [], plankTone = [];
for (let r = 0; r < ROWS; r++) { rowOff.push(rnd() * SZ); plankTone.push([...Array(8)].map(() => [rnd() * 8 - 4, rnd() * 10 - 5, rnd() * 10 - 6, rnd() * .15])); }
const oak = surface(SZ, (x, y, o) => {
  const r = Math.floor(y / rowH), ly = y - r * rowH, L = SZ / 3, xx = (x + rowOff[r]) % SZ, p = Math.floor(xx / L), lx = xx - p * L;
  const [dh, ds, dl, dr] = plankTone[r][p % 8];
  const g = fbm(xx * .004 * (1 / S), (y + r * 37) * .06 * (1 / S), 3), grain = Math.sin((ly / S) * .5 + g * 14) * .5 + .5, fine = vnoise(x * .9 / S, y * .15 / S);
  const edge = Math.min(ly, rowH - ly, lx, L - lx) / S, bevel = Math.min(1, edge / 2.5);
  const l = (55 + dl) * (.86 + .1 * grain + .04 * fine) * (.55 + .45 * bevel), hh = 32 + dh, ss = (30 + ds) / 100;
  const c = (1 - Math.abs(2 * l / 100 - 1)) * ss, X = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = l / 100 - c / 2;
  o.r = (c + m) * 255; o.g = (X + m) * 255; o.b = m * 255;
  o.h = bevel * (.9 + .1 * grain); o.rough = .42 + dr + grain * .12;
}, 3.2, [3, 2.25]);

// limewash plaster: soft cloudy tone, fine trowel grain
const plaster = surface(SZ, (x, y, o) => {
  const cloud = fbm(x * .004 / S, y * .004 / S, 4), grain = fbm(x * .08 / S, y * .08 / S, 2);
  const v = 228 + (cloud - .5) * 16 + (grain - .5) * 6;
  o.r = v + 8; o.g = v + 2; o.b = v - 9; o.h = cloud * .6 + grain * .4; o.rough = .9;
}, 1.2, [3, 1]);

// walnut for counter bodies and plinths
const walnut = surface(SZ / 2, (x, y, o) => {
  const g = fbm(x * .03 / S, y * .004 / S, 3), grain = Math.sin(x * .55 / S + g * 5) * .5 + .5, fleck = vnoise(x * 1.2 / S, y * .08 / S);
  const v = 36 + grain * 8 + fleck * 5;
  o.r = v * 1.45; o.g = v * 1.02; o.b = v * .72; o.h = grain; o.rough = .5 + grain * .15;
}, 1.0, [2, 1]);

// white marble with grey veining
const marble = surface(SZ / 2, (x, y, o) => {
  const w = fbm(x * .006 / S, y * .006 / S, 5), vein = Math.pow(Math.abs(Math.sin((x + y * .6) * .012 / S + w * 9)), .18);
  const v = 232 * vein + 160 * (1 - vein);
  o.r = v + 4; o.g = v + 2; o.b = v; o.h = vein; o.rough = .18 + (1 - vein) * .2;
}, .8, [1, 1]);

// stone pavement slabs with real grooves
const stone = surface(SZ / 2, (x, y, o) => {
  const t = SZ / 8, gx = (x % t) / S, gy = (y % t) / S, e = Math.min(gx, t / S - gx, gy, t / S - gy), groove = Math.min(1, e / 3);
  const n = fbm(x * .03 / S, y * .03 / S, 3), v = (178 + (n - .5) * 22) * (.6 + .4 * groove);
  o.r = v + 6; o.g = v + 2; o.b = v - 6; o.h = groove * (.85 + .15 * n); o.rough = .85;
}, 2.5, [8, 4]);

// contact shadows (ambient occlusion) — floor: darker by the walls and under every fixture
function floorAOtex() {
  const w = 600, h = 450, c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  const edge = (x0, y0, x1, y1, a) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); };
  edge(0, 0, 0, 34, .45); edge(0, 0, 34, 0, .45); edge(w, 0, w - 34, 0, .45); edge(0, h, 0, h - 26, .35);
  const pt = (x, z) => [(x + 6) / 12 * w, (z + 4.5) / 9 * h];
  const blob = (x, z, rx, rz, a) => { const [cx, cy] = pt(x, z); g.save(); g.translate(cx, cy); g.scale(rx / 12 * w, rz / 9 * h);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(.55, `rgba(0,0,0,${a * .7})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  blob(-1.2, .4, 1.15, .55, .55); blob(1.4, .4, 1.15, .55, .55); blob(3.9, 1.2, .45, .45, .55);
  blob(-3.35, -2.6, .3, .18, .4); blob(-1.45, -2.6, .3, .18, .4); blob(-2.4, -2.6, 1.2, .35, .2);
  blob(3.4, -4.3, 1.1, .35, .4); blob(-3, 4.1, .8, .38, .45); blob(3, 4.1, .8, .38, .45);
  return tex(c, false);
}
function wallAOtex() {
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, n, n);
  const edge = (x0, y0, x1, y1, a) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, n, n); };
  edge(0, n, 0, n - 40, .42); edge(0, 0, 0, 22, .3); edge(0, 0, 14, 0, .22); edge(n, 0, n - 14, 0, .22);
  return tex(c, false);
}
const floorAO = floorAOtex(), wallAO = wallAOtex();

function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
/* soft environment for reflections on glass and chrome */
const envTex = canvasTex(512, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#fffaf0"); gr.addColorStop(.5, "#e8dccb"); gr.addColorStop(1, "#8a7255");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = "#ffffff"; for (let i = 0; i < 6; i++) g.fillRect(i * 90 + 20, 30, 40, 14);
});
envTex.mapping = THREE.EquirectangularReflectionMapping;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(envTex).texture;
scene.background = new THREE.Color("#d9cfc1");

/* ---------- materials ---------- */
const M = {
  floor: new THREE.MeshStandardMaterial({ ...oak, aoMap: floorAO, aoMapIntensity: 1, normalScale: new THREE.Vector2(.8, .8) }),
  wall: new THREE.MeshStandardMaterial({ ...plaster, aoMap: wallAO, aoMapIntensity: 1, normalScale: new THREE.Vector2(.35, .35) }),
  facade: new THREE.MeshStandardMaterial({ ...plaster, normalScale: new THREE.Vector2(.35, .35) }),
  ceil: new THREE.MeshBasicMaterial({ color: "#ece5d9" }),
  panel: new THREE.MeshStandardMaterial({ color: "#e2d8c8", roughness: .9 }),
  ink: new THREE.MeshStandardMaterial({ color: "#1d1a17", roughness: .45, metalness: .1 }),
  walnut: new THREE.MeshStandardMaterial({ ...walnut }),
  marble: new THREE.MeshStandardMaterial({ ...marble, envMapIntensity: .8 }),
  black: new THREE.MeshStandardMaterial({ color: "#050505", roughness: .35 }),
  chrome: new THREE.MeshStandardMaterial({ color: "#d9d9d9", roughness: .18, metalness: 1 }),
  gold: new THREE.MeshStandardMaterial({ color: "#c9a45c", roughness: .3, metalness: 1 }),
  velvet: new THREE.MeshStandardMaterial({ color: "#3b2a24", roughness: 1 }),
  oak: new THREE.MeshStandardMaterial({ color: "#cdb693", roughness: .7 }),
  glass: new THREE.MeshStandardMaterial({ color: "#e4eef0", roughness: .04, metalness: .05, transparent: true, opacity: .07, envMapIntensity: .35, depthWrite: false }),
  pave: new THREE.MeshStandardMaterial({ ...stone, normalScale: new THREE.Vector2(.9, .9) }),
  glow: new THREE.MeshBasicMaterial({ color: "#fff6dc" }),
};

function box(w, h, d, mat, x, y, z, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m;
}
function cyl(r, h, mat, x, y, z, rotZ = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat);
  m.position.set(x, y, z); m.rotation.z = rotZ; m.castShadow = true; scene.add(m); return m;
}
/* product cut-out: a photo standing in the room, casting a real shadow */
const products = [];
function product(file, h, x, y, z, rotY = 0, rotX = 0, stand) {
  const mat = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: .08, roughness: .6, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.position.set(x, y, z); mesh.rotation.set(rotX, rotY, 0); mesh.castShadow = true; mesh.visible = false;
  mesh.userData.stand = stand; scene.add(mesh); products.push(mesh);
  loader.load(`img/${file}.webp`, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mat.map = t; mat.needsUpdate = true;
    const a = t.image.width / t.image.height; mesh.scale.set(h * a, h, 1); mesh.position.y = y + h / 2; mesh.visible = true; dirty = true;
  });
  return mesh;
}

/* ---------- room: 12 m wide, 9 m deep, 4 m high ---------- */
const W = 12, D = 9, H = 4, FZ = D / 2;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.ceil);
ceiling.rotation.x = Math.PI / 2; ceiling.position.y = H; scene.add(ceiling);
box(W, H, .2, M.wall, 0, H / 2, -FZ - .1, false);            // back wall
box(.2, H, D, M.wall, -W / 2 - .1, H / 2, 0, false);          // left wall
box(.2, H, D, M.wall, W / 2 + .1, H / 2, 0, false);           // right wall
box(W, .12, .04, M.panel, 0, .06, -FZ + .02, false);          // skirting
box(.04, .12, D, M.panel, -W / 2 + .02, .06, 0, false);
box(.04, .12, D, M.panel, W / 2 - .02, .06, 0, false);

/* front wall with door and two display windows (built from blocks) */
const T = .3, FZc = FZ + T / 2;
const cols = [[-6, -4, "solid"], [-4, -2, "win"], [-2, -1.1, "solid"], [-1.1, 1.1, "door"], [1.1, 2, "solid"], [2, 4, "win"], [4, 6, "solid"]];
for (const [a, b, kind] of cols) {
  const w = b - a, cx = (a + b) / 2;
  if (kind === "solid") box(w, H, T, M.facade, cx, H / 2, FZc, false);
  if (kind === "win") { box(w, .6, T, M.facade, cx, .3, FZc, false); box(w, 1.2, T, M.facade, cx, 3.4, FZc, false);
    box(w, 2.2, .02, M.glass, cx, 1.7, FZ + .02, false); box(w, .05, T + .02, M.ink, cx, .62, FZc); box(w, .05, T + .02, M.ink, cx, 2.78, FZc); }
  if (kind === "door") box(w, 1.2, T, M.facade, cx, 3.4, FZc, false);
}
// glass door leaves that slide apart
const leafL = new THREE.Group(), leafR = new THREE.Group();
for (const [g, x] of [[leafL, -.55], [leafR, .55]]) {
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.76, .03), M.glass); g.add(glass);
  const frame = (w, h, px, py) => { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, .05), M.ink); f.position.set(px, py, 0); g.add(f); };
  frame(1.1, .05, 0, 1.38); frame(1.1, .05, 0, -1.38); frame(.05, 2.8, -.53, 0); frame(.05, 2.8, .53, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(.03, .6, .04), M.gold); handle.position.set(x < 0 ? .42 : -.42, 0, .05); g.add(handle);
  g.position.set(x, 1.4, FZ + .2); scene.add(g);
}
// black fascia with the real gold logo
box(W + .4, 1.0, .5, new THREE.MeshBasicMaterial({ color: "#000000" }), 0, 3.55, FZ + .45);
loader.load("img/logo.webp", t => {
  t.colorSpace = THREE.SRGBColorSpace;
  const a = t.image.width / t.image.height, hh = .86;
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(hh * a, hh), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  logo.position.set(0, 3.55, FZ + .71); scene.add(logo); dirty = true;
});
// upper storey above the shopfront, with a cornice and two shuttered windows
box(W + .4, 3.2, .3, M.facade, 0, 5.65, FZc, false);
box(W + .8, .14, .5, M.ink, 0, 7.3, FZc + .1, false);
for (const x of [-3, 3]) { box(1.6, 1.5, .06, M.ink, x, 5.6, FZ + .32, false); box(1.4, 1.3, .07, new THREE.MeshStandardMaterial({ color: "#cdbfa9", roughness: .7 }), x, 5.6, FZ + .34, false); }
// pavement and a soft sky outside
const pave = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), M.pave);
pave.rotation.x = -Math.PI / 2; pave.position.set(0, -.002, FZ + 7.3); pave.receiveShadow = true; scene.add(pave);
const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: canvasTex(4, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#efe7da"); gr.addColorStop(1, "#d6cab8"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }));
sky.position.set(0, 10, -FZ - 10); scene.add(sky);
// window displays
box(1.2, .5, .5, M.marble, -3, .25, FZ - .4); box(1.2, .5, .5, M.marble, 3, .25, FZ - .4);
product("ol-side", .38, -3, .5, FZ - .4, Math.PI, 0, null).rotation.y = 0;
product("pd-green", .42, 3, .5, FZ - .4, 0, 0, null);

/* ---------- ceiling track lights ---------- */
const spots = [];
function spot(x, z, tx, ty, tz, intensity = 26) {
  const s = new THREE.SpotLight("#fff1d6", intensity, 9, .55, .7, 1.6);
  s.position.set(x, H - .05, z); s.target.position.set(tx, ty, tz); scene.add(s, s.target); spots.push(s);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .06, 20), M.glow); disc.position.set(x, H - .03, z); scene.add(disc);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .14, 20), M.ink); can.position.set(x, H - .09, z); scene.add(can);
}
scene.add(new THREE.HemisphereLight("#fff7ea", "#7a5f45", .75));
const sun = new THREE.DirectionalLight("#fff3e0", 1.4);
sun.position.set(3, 7, 6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -7; sun.shadow.camera.right = 7; sun.shadow.camera.top = 7; sun.shadow.camera.bottom = -7;
sun.shadow.bias = -.0004; sun.shadow.radius = 4; scene.add(sun);

/* ---------- stands ---------- */
const standMeshes = [];
const tagStand = m => { m.userData.stand = m.userData.stand || current; standMeshes.push(m); return m; };
let current = null;
function group(key, fn) { current = key; const before = scene.children.length; fn(); scene.children.slice(before).forEach(o => { if (o.isMesh) tagStand(o); }); current = null; }

// sneaker wall (left wall)
group("sneakers", () => {
  box(.06, 2.5, 3.4, M.panel, -5.95, 1.85, .6, false);
  for (const y of [1.05, 1.8, 2.55]) box(.4, .04, 3.1, M.ink, -5.72, y, .6);
  product("ol-side", .3, -5.62, 2.57, .05, Math.PI / 2, 0, "sneakers");
  product("sv-side", .33, -5.62, 2.57, 1.1, Math.PI / 2, 0, "sneakers");
  spot(-4.4, .6, -5.9, 1.8, .6, 16);
});
// clothing rack
const hanger = (x, y, z) => {
  const g = new THREE.Group();
  const hook = new THREE.Mesh(new THREE.TorusGeometry(.035, .005, 8, 24, Math.PI * 1.3), M.chrome); hook.position.y = .05; hook.rotation.z = -.3; g.add(hook);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .42, 8), M.ink); bar.rotation.z = Math.PI / 2; bar.position.y = -.12; g.add(bar);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .25, 8), M.ink); arm.position.set(s * .1, -.06, 0); arm.rotation.z = s * 1.0; g.add(arm); }
  g.position.set(x, y, z); g.children.forEach(c => c.castShadow = true); scene.add(g); return g;
};
group("clothes", () => {
  const cx = -2.4, cz = -2.6;
  cyl(.022, 1.75, M.chrome, cx - .95, .9, cz); cyl(.022, 1.75, M.chrome, cx + .95, .9, cz);
  cyl(.022, 2.0, M.chrome, cx, 1.76, cz, Math.PI / 2);
  box(.5, .03, .05, M.chrome, cx - .95, .02, cz); box(.5, .03, .05, M.chrome, cx + .95, .02, cz);
  for (const dx of [-.7, -.45, .5, .72]) hanger(cx + dx, 1.62, cz).children.forEach(c => tagStand(c));
  product("ai-shirt", 1.0, cx, .74, cz + .02, 0, 0, "clothes");
  spot(cx, cz + 1.4, cx, 1.2, cz, 30);
});
// caps peg wall (back wall)
group("caps", () => {
  box(1.5, 1.7, .05, M.panel, .7, 1.95, -FZ + .03, false);
  for (const px of [.25, .7, 1.15]) for (const py of [1.45, 1.95, 2.45]) cyl(.015, .12, M.ink, px, py, -FZ + .1).rotation.x = Math.PI / 2;
  product("ai-cap", .26, .7, 1.84, -FZ + .2, 0, 0, "caps");
  spot(.7, -FZ + 1.6, .7, 1.9, -FZ, 26);
});
// bag cubes (back wall)
group("bags", () => {
  const cx = 3.4, y0 = 1.1, s = .62, d = .4, z = -FZ + d / 2;
  for (let i = 0; i <= 3; i++) box(.03, s * 2, d, M.oak, cx - 1.5 * s + i * s, y0 + s, z);
  for (let j = 0; j <= 2; j++) box(s * 3, .03, d, M.oak, cx, y0 + j * s, z);
  box(s * 3, s * 2, .02, M.panel, cx, y0 + s, -FZ + .01, false);
  product("ai-bag", .4, cx, y0 + s + .02, z + .05, 0, 0, "bags");
  spot(cx, -FZ + 1.6, cx, 1.7, -FZ, 26);
});
// perfume glass shelves (right wall)
group("perfume", () => {
  box(.06, 1.3, 1.8, M.panel, 5.95, 1.75, -1.0, false);
  for (const y of [1.35, 1.9]) { box(.3, .015, 1.6, M.glass, 5.8, y, -1.0); box(.02, .02, 1.6, M.glow, 5.93, y - .02, -1.0, false); }
  product("ai-perfume", .3, 5.78, 1.91, -1.0, -Math.PI / 2, 0, "perfume");
  spot(4.8, -1.0, 5.9, 1.6, -1.0, 24);
});
// glass counters
function counter(cx, cz, key) {
  box(1.6, .9, .62, M.walnut, cx, .45, cz);
  box(1.58, .03, .6, M.velvet, cx, .915, cz);
  box(1.6, .36, .62, M.glass, cx, 1.1, cz, false);
  for (const [x, z] of [[-.8, -.31], [.8, -.31], [-.8, .31], [.8, .31]]) box(.015, .36, .015, M.gold, cx + x, 1.1, cz + z);
  box(1.62, .015, .64, M.gold, cx, 1.285, cz);
}
group("watches", () => {
  counter(-1.2, .4);
  [["pd-rose", -1.75], ["pd-green", -1.38], ["cr-sky", -1.02], ["cr-blue", -.66]].forEach(([f, x]) => product(f, .22, x, .93, .4, 0, 0, "watches"));
  spot(-1.2, 1.4, -1.2, .9, .4, 22);
});
group("jewellery", () => {
  counter(1.4, .4);
  product("ai-chain", .2, 1.4, .93, .4, 0, -.25, "jewellery");
  spot(1.4, 1.4, 1.4, .9, .4, 22);
});
group("sunglasses", () => {
  box(.5, 1.0, .5, M.walnut, 3.9, .5, 1.2); box(.58, .06, .58, M.marble, 3.9, 1.03, 1.2); box(.585, .012, .585, M.gold, 3.9, 1.0, 1.2);
  product("ai-shades", .17, 3.9, 1.08, 1.2, -.3, 0, "sunglasses");
  spot(3.9, 2.2, 3.9, 1.0, 1.2, 22);
});
// small seating island for depth

/* ---------- camera shots ---------- */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SHOTS = {
  outside: [V(0, 1.7, 11), V(0, 2.0, FZ)],
  floor: [V(0, 1.75, 4.0), V(0, 1.25, -1.6)],
  sneakers: [V(-3.3, 1.9, .9), V(-5.9, 1.8, .6)],
  clothes: [V(-2.4, 1.45, -.5), V(-2.4, 1.2, -2.6)],
  caps: [V(.7, 1.85, -2.4), V(.7, 1.9, -FZ)],
  bags: [V(3.4, 1.8, -2.3), V(3.4, 1.7, -FZ)],
  perfume: [V(4.0, 1.65, -1.0), V(5.95, 1.6, -1.0)],
  watches: [V(-1.2, 1.55, 1.85), V(-1.2, .95, .4)],
  jewellery: [V(1.4, 1.55, 1.85), V(1.4, .95, .4)],
  sunglasses: [V(3.9, 1.5, 2.6), V(3.9, 1.1, 1.2)],
};
const ANCHOR = { sneakers: V(-5.8, 2.95, .6), clothes: V(-2.4, 2.05, -2.6), caps: V(.7, 2.95, -FZ), bags: V(3.4, 2.65, -FZ), perfume: V(5.9, 2.5, -1.0), watches: V(-1.2, 1.36, .75), jewellery: V(1.4, 1.36, .75), sunglasses: V(3.9, 1.45, 1.2) };

const cam = { pos: SHOTS.outside[0].clone(), tgt: SHOTS.outside[1].clone(), yaw: 0, pitch: 0 };
let tween = null, dirty = true, inside = false, atStand = null, onThrough = null;
resize();
// tall phone screens: step the camera back and look a little further down so the whole stand fits
function shot(key) {
  const [p, t] = SHOTS[key], a = innerWidth / innerHeight;
  if (a >= 1) return [p, t];
  if (key === "outside") return [V(0, 1.6, 13.5), V(0, 2.5, FZ)];
  if (key === "floor") return [V(0, 2.3, 4.25), V(0, .85, -2.6)];
  const back = t.clone().add(p.clone().sub(t).multiplyScalar(1.45)); back.y += .15;
  return [back, t];
}
function flyTo(pos, tgt, ms, done) {
  if (RM) { cam.pos.copy(pos); cam.tgt.copy(tgt); dirty = true; done && done(); return; }
  tween = { p0: cam.pos.clone(), t0: cam.tgt.clone(), p1: pos.clone(), t1: tgt.clone(), start: performance.now(), ms, done };
}
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/* ---------- resize ---------- */
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < .8 ? 78 : w / h < 1.2 ? 66 : 60;
  if (!inside && !tween) { const [p, t] = shot("outside"); cam.pos.copy(p); cam.tgt.copy(t); } camera.updateProjectionMatrix(); dirty = true;
}
addEventListener("resize", resize);

/* ---------- labels follow their stands ---------- */
const tags = () => document.querySelectorAll("#tags .tag");
const tmp = new THREE.Vector3();
function placeTags() {
  const show = inside && !atStand && !tween;
  document.body.classList.toggle("tags-on", show);
  if (!show) return;
  tags().forEach(el => {
    const a = ANCHOR[el.dataset.stand]; if (!a) return;
    tmp.copy(a).project(camera);
    const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
    el.style.display = vis ? "" : "none";
    el.style.left = ((tmp.x + 1) / 2 * innerWidth) + "px";
    el.style.top = ((1 - tmp.y) / 2 * innerHeight) + "px";
  });
}

/* ---------- look around (drag) and pick a stand (tap) ---------- */
let drag = null, moved = false;
canvas.addEventListener("pointerdown", e => { if (!inside || atStand || tween) return; drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; moved = false; });
addEventListener("pointermove", e => {
  if (!drag) { hover(e); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 6) moved = true;
  cam.yaw = Math.max(-.75, Math.min(.75, drag.yaw - dx * .004));
  cam.pitch = Math.max(-.25, Math.min(.2, drag.pitch - dy * .003)); dirty = true;
});
addEventListener("pointerup", e => { if (!drag) return; const wasMoved = moved; drag = null; if (!wasMoved) pick(e); });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hit(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects([...standMeshes, ...products.filter(p => p.userData.stand)], true)[0];
  if (!h) return null; let o = h.object; while (o && !o.userData.stand) o = o.parent; return o && o.userData.stand;
}
function hover(e) { if (!inside || atStand || tween || e.target !== canvas) return; canvas.style.cursor = hit(e) ? "pointer" : "grab"; }
function pick(e) { const k = hit(e); if (k && window.UC) window.UC.openStand(k); }

/* ---------- public API used by the page ---------- */
window.gl = {
  enter(done, through) {
    if (inside) return; onThrough = through || null;
    const t0 = performance.now(), slide = () => {
      const k = Math.min(1, (performance.now() - t0) / 900), e = ease(k);
      leafL.position.x = -.55 - e * 1.05; leafR.position.x = .55 + e * 1.05; dirty = true;
      if (k < 1 && !RM) requestAnimationFrame(slide); else { leafL.position.x = -1.6; leafR.position.x = 1.6; }
    };
    slide();
    setTimeout(() => flyTo(...shot("floor"), 2400, () => { inside = true; dirty = true; done && done(); }), RM ? 0 : 450);
  },
  fly(key) { if (!SHOTS[key]) return; atStand = key; cam.yaw = 0; cam.pitch = 0; flyTo(...shot(key), 1500); },
  home() { atStand = null; flyTo(...shot("floor"), 1300); },
};

/* ---------- render loop: draws only when something changed ---------- */
const look = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  if (tween) {
    const k = Math.min(1, (now - tween.start) / tween.ms), e = ease(k);
    cam.pos.lerpVectors(tween.p0, tween.p1, e); cam.tgt.lerpVectors(tween.t0, tween.t1, e);
    if (k >= 1) { const d = tween.done; tween = null; d && d(); }
    dirty = true;
  }
  if (onThrough && cam.pos.z < FZ + .9) { const f = onThrough; onThrough = null; f(); }
  if (!dirty) return; dirty = false;
  camera.position.copy(cam.pos);
  // yaw/pitch rotate the view direction around the camera, so dragging looks around the room
  const dir = look.copy(cam.tgt).sub(cam.pos);
  dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), cam.yaw);
  dir.y += cam.pitch * dir.length();
  camera.lookAt(dir.add(cam.pos));
  renderer.render(scene, camera);
  placeTags();
}
requestAnimationFrame(frame);
document.body.classList.add("gl-ready");
