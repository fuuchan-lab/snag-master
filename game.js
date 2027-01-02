// スナッグ・マスター — 釣りの仕組みは「レイメイ紡険譚」の fishing.js を引き継ぎ
'use strict';
const WATER = 0, DECK = 1.5, EYE = DECK + 1.6;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const $ = id => document.getElementById(id);

// ---------------- 画面 ----------------
// 動いている印。ふつうに閉じれば消すので、残っていれば前回は途中で落ちている。その時は軽い設定で始める(device.js)
const liveMark = on => { try { on ? sessionStorage.setItem('snag-live', 1) : sessionStorage.removeItem('snag-live'); } catch (e) { /* 覚えられない環境 */ } };
const frail = (() => { try { if (sessionStorage.getItem('snag-live')) sessionStorage.setItem('snag-frail', 1); return !!sessionStorage.getItem('snag-frail'); } catch (e) { return false; } })();
liveMark(true);
const renderer = new THREE.WebGLRenderer({ antialias: !frail });
renderer.setPixelRatio(Math.min(frail ? 1.25 : 2, window.devicePixelRatio || 1));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb9cfdc, 60, 780);                                 // 遠いほど少しずつ淡く。奥の山(霧をかけず色で霞ませる)より、手前の物が白くならない濃さにする
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .05, 900);
camera.rotation.order = 'YXZ';
scene.add(camera);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const SUN = V(-.45, .55, -.7).normalize();
scene.add(new THREE.HemisphereLight(0xd6ebff, 0x4a4a40, .75));
const sunLight = new THREE.DirectionalLight(0xfff1d8, .85); sunLight.position.copy(SUN); scene.add(sunLight);

// ---------------- 空と海 ----------------
const nightDeep = { value: 0 };                  // 夜の更け具合(0〜1)。深夜ほど空を暗く
const SKY_GLSL = `
uniform float nightDeep;
vec3 skyColor(vec3 d, vec3 sun){
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(vec3(0.76,0.84,0.88), vec3(0.22,0.46,0.76), pow(h, 0.55));
  c *= mix(vec3(1.0), vec3(0.3,0.32,0.42), nightDeep);
  float s = max(dot(d, sun), 0.0);
  return c + vec3(1.0,0.86,0.62) * (pow(s, 900.0)*1.6 + pow(s, 12.0)*0.18);
}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }   // sin を使わない(一部のGPUで四角いまだらになる)
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }`;
const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN }, time: { value: 0 }, nightDeep },
  vertexShader: 'varying vec3 vd; void main(){ vd = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: SKY_GLSL + `
  uniform vec3 sun; uniform float time; varying vec3 vd;
  void main(){
    vec3 d = normalize(vd); vec3 c = skyColor(d, sun);
    vec2 p = d.xz/(d.y+0.18)*2.2 + vec2(time*0.008, 0.0);
    float n = noise(p)*0.55 + noise(p*2.3)*0.3 + noise(p*5.1)*0.15;
    c = mix(c, vec3(0.96,0.97,0.98)*mix(1.0, 0.32, nightDeep), smoothstep(0.5,0.82,n)*smoothstep(0.02,0.2,d.y)*0.85);
    gl_FragColor = vec4(c, 1.0);
  }` }));
scene.add(sky);

const waterMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { sun: { value: SUN }, time: { value: 0 }, nightDeep },
  vertexShader: 'varying vec3 wp; void main(){ vec4 w = modelMatrix*vec4(position,1.0); wp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: SKY_GLSL + `
  uniform vec3 sun; uniform float time; varying vec3 wp;
  float height(vec2 p){
    float h = noise(p*0.55 + vec2(time*0.35, time*0.18))*0.55;
    h += noise(p*1.4 - vec2(time*0.5, -time*0.33))*0.28;
    h += noise(p*3.6 + vec2(-time*0.9, time*0.7))*0.1;
    return h;
  }
  void main(){
    vec3 toCam = cameraPosition - wp; float dist = length(toCam); vec3 v = toCam/dist;
    float e = 0.08, amp = 0.42*clamp(1.0 - dist/260.0, 0.15, 1.0);
    float h0 = height(wp.xz);
    vec3 n = normalize(vec3((h0 - height(wp.xz+vec2(e,0.0)))/e*amp, 1.0, (h0 - height(wp.xz+vec2(0.0,e)))/e*amp));
    float fres = 0.02 + 0.98*pow(1.0 - max(dot(n,v),0.0), 5.0);
    vec3 r = reflect(-v, n); r.y = abs(r.y);
    vec3 refl = skyColor(r, sun);
    vec3 deep = vec3(0.045,0.17,0.17);
    vec3 c = mix(deep, refl, clamp(fres*1.1, 0.0, 1.0));
    c += vec3(1.0,0.9,0.7)*pow(max(dot(r, sun),0.0), 180.0)*1.3;
    float a = clamp(0.3 + fres*1.3 + smoothstep(8.0, 45.0, dist)*0.55, 0.0, 1.0);
    c = mix(c, vec3(0.72,0.81,0.86), .8*smoothstep(70.0, 460.0, dist));
    gl_FragColor = vec4(c, a);
  }` });
const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), waterMat);
water.rotation.x = -Math.PI / 2; water.renderOrder = 1; scene.add(water);

// ---------------- 港 ----------------
function canvasTex(w, h, draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 8;
  return t;
}
const speckle = base => (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .12})`; c.fillRect(Math.random() * w, Math.random() * h, rnd(1, 3), rnd(1, 3)); }
  for (let i = 0; i < 20; i++) { const x = Math.random() * w, y = Math.random() * h, r = rnd(10, 40), gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(60,55,40,${rnd(.08, .18)})`); gr.addColorStop(1, 'rgba(60,55,40,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); }   // ふちをぼかした染み
};
const lam = (color, extra) => new THREE.MeshLambertMaterial(Object.assign({ color }, extra));
const phong = (color, shininess) => new THREE.MeshPhongMaterial({ color, shininess: shininess === undefined ? 30 : shininess });
function add(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || harbor.target || scene).add(m); return m; }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylg = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n || 16);

const harbor = { boats: new THREE.Group(), wall: new THREE.Group(), hills: new THREE.Group(), quay: new THREE.Group(), decor: new THREE.Group(), target: null, quayMat: null };
scene.add(harbor.boats, harbor.wall, harbor.hills, harbor.quay, harbor.decor);
// ---------------- 係留の綱 ----------------
const moorings = [];
function moorShips() {
  for (const m of moorings) {
    m.boat.updateMatrixWorld();
    const a = m.from.clone().applyMatrix4(m.boat.matrixWorld), b = m.to, sag = .04;   // ほんの少したるむ
    let prev = a;
    m.parts.forEach((part, i) => {
      const k = (i + 1) / m.parts.length, p = a.clone().lerp(b, k); p.y -= 4 * k * (1 - k) * sag;
      const d = p.clone().sub(prev), len = d.length();
      part.position.copy(prev).addScaledVector(d, .5); part.scale.y = len * 1.08; part.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      prev = p;
    });
  }
}
function hull(g, len, beam, h, color, y, flare) {                           // 舳先(+x)が反り、船尾が丸い船体
  const s = new THREE.Shape(), a = len / 2, b = beam / 2;
  s.moveTo(-a + b * .5, -b); s.lineTo(a - beam * 1.3, -b); s.quadraticCurveTo(a - beam * .25, -b * .75, a, 0); s.quadraticCurveTo(a - beam * .25, b * .75, a - beam * 1.3, b);
  s.lineTo(-a + b * .5, b); s.quadraticCurveTo(-a, b * .8, -a, 0); s.quadraticCurveTo(-a, -b * .8, -a + b * .5, -b);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }), P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) { const k = P.getZ(i) / h, x = P.getX(i); if (x > a - beam) P.setX(i, x + (flare || 0) * k * (x - a + beam) / beam); }
  geo.computeVertexNormals();
  const m = add(geo, phong(color, 25), 0, y, 0, g); m.rotation.x = -Math.PI / 2; return m;
}
// 漁船(舳先は +x、長さ11)。沖を走る船も、岸壁に係留する船もこの形
function fishingBoat(g, trim) {
  const paint = {}, c = col => paint[col] || (paint[col] = phong(col, 25));
  const put2 = (w, h, d, col, px, py, pz) => add(box(w, h, d), c(col), px, py, pz || 0, g);
  const rod2 = (r, h, col, px, py, pz) => add(cylg(r, r, h, 10), c(col), px, py, pz || 0, g);
  hull(g, 11, 3, .5, trim, 0, .5); hull(g, 11, 3.05, .8, 0xf1f1ec, .5, 1.3); put2(9.6, .14, 3.1, 0xc8382e, -.8, 1.2);
  put2(2.6, 1.6, 2, 0xf4f6f7, -2.2, 2.1); put2(2.66, .55, 2.06, 0x22303c, -2.2, 2.45); put2(3, .18, 2.3, trim, -2.2, 2.98);
  rod2(.07, 3.6, 0x3a4046, -.4, 3.1); put2(.08, .08, 1.6, 0x3a4046, -.4, 4.4); rod2(.03, 2.4, 0xcfd6da, -3.2, 4.2);
  for (const s of [-1, 1]) { const r = rod2(.04, 4.5, 0x3a4046, -4.2, 2.9, s * 1.3); r.rotation.z = .9; }
  for (let i = -3; i <= 3; i += 2) for (const s of [-1, 1]) { const t = add(new THREE.TorusGeometry(.26, .1, 6, 12), c(0x1b1d20), i * 1.1, .85, s * 1.56, g); t.frustumCulled = true; }
  put2(1.4, .5, 1.2, 0xc99a2e, 1.8, 1.55); put2(.5, .9, .5, 0xe05a2a, -4, 1.75);
}
// 堤防などのコンクリート: 打ち継ぎの目地、型枠の穴、雨だれ、ひびを描いた絵(4m四方)。水際は濡れて藻が付く
let concreteMat = null;
// 消波ブロックの肌: 砂利の粒と汚れ
let tetraTex = null;
const tetraMat = color => lam(color, { map: tetraTex || (tetraTex = canvasTex(256, 256, c => {
  speckle('#e4e1d8')(c, 256, 256);
  for (let i = 0; i < 1800; i++) { c.fillStyle = `rgba(45,42,34,${rnd(.15, .5)})`; const s = rnd(1, 3); c.fillRect(rnd(0, 256), rnd(0, 256), s, s); }
  for (let i = 0; i < 24; i++) { const x = rnd(0, 256), y = rnd(0, 256), r = rnd(12, 40), gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(80,74,56,${rnd(.12, .28)})`); gr.addColorStop(1, 'rgba(80,74,56,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); }
}, 2, 1)) });
function concreteBox(w, h, d, x, y, z, parent, tint) {
  if (!concreteMat) concreteMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: canvasTex(512, 512, c => {
    c.fillStyle = '#aaa79d'; c.fillRect(0, 0, 512, 512);
    const blot = (n, r0, r1, col) => { for (let i = 0; i < n; i++) { const px = rnd(0, 512), py = rnd(0, 512), r = rnd(r0, r1), gr = c.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(128,126,118,0)'); c.fillStyle = gr; c.fillRect(px - r, py - r, r * 2, r * 2); } };
    blot(46, 30, 110, 'rgba(70,66,56,.2)'); blot(34, 20, 80, 'rgba(215,212,200,.28)'); blot(10, 10, 40, 'rgba(122,96,60,.22)');      // むらと汚れ
    for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < .62 ? `rgba(40,38,32,${rnd(.12, .5)})` : `rgba(235,232,222,${rnd(.15, .5)})`; const s = rnd(.8, 2.6); c.fillRect(rnd(0, 512), rnd(0, 512), s, s); }   // 砂利と気泡の穴
    for (let i = 0; i < 40; i++) { const px = rnd(0, 512), py = rnd(0, 380), L = rnd(60, 220), gr = c.createLinearGradient(0, py, 0, py + L); gr.addColorStop(0, `rgba(55,50,40,${rnd(.1, .3)})`); gr.addColorStop(1, 'rgba(55,50,40,0)'); c.fillStyle = gr; c.fillRect(px, py, rnd(2, 9), L); }   // 雨だれ
    c.strokeStyle = 'rgba(45,42,36,.5)'; c.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) { let px = rnd(0, 512), py = rnd(0, 512); c.beginPath(); c.moveTo(px, py); for (let k = 0; k < 9; k++) { px += rnd(-14, 14); py += rnd(2, 20); c.lineTo(px, py); } c.stroke(); }   // ひび
    for (const [a, b, cw, ch] of [[0, 0, 7, 512], [0, 252, 512, 4]]) { c.fillStyle = 'rgba(40,38,32,.6)'; c.fillRect(a, b, cw, ch); c.fillStyle = 'rgba(235,232,222,.45)'; c.fillRect(a + (cw < ch ? cw : 0), b + (cw < ch ? 0 : ch), cw < ch ? 3 : cw, cw < ch ? ch : 2); }   // 目地
    for (const px of [128, 384]) for (const py of [128, 384]) { c.fillStyle = 'rgba(40,38,32,.55)'; c.beginPath(); c.arc(px, py, 7, 0, 7); c.fill(); c.strokeStyle = 'rgba(235,232,222,.5)'; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 8, .3, 2.8); c.stroke(); }   // 型枠の穴
  }) });
  const geo = new THREE.BoxGeometry(w, h, d, 1, Math.max(1, Math.ceil(h / .2)), 1), P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, color = [];
  const base = new THREE.Color(tint || 0xffffff), wet = new THREE.Color(0x77756a), algae = new THREE.Color(0x4d5a34), col = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    const px = P.getX(i) + x, py = P.getY(i) + y, pz = P.getZ(i) + z, side = Math.abs(N.getY(i)) < .5;
    U.setXY(i, (side && Math.abs(N.getX(i)) > .5 ? pz : px) / 4, (side ? py : pz) / 4);
    col.setRGB(1.25, 1.25, 1.22);                                           // 影の面でも模様が見える明るさ
    if (py < .95) col.lerp(wet, clamp((.95 - py) / .4, 0, 1));             // 水際は濡れて暗く、藻の帯
    if (py < .45) col.lerp(algae, clamp((.45 - py) / .25, 0, 1));
    color.push(col.r * base.r, col.g * base.g, col.b * base.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return add(geo, concreteMat, x, y, z, parent);
}
// ---------------- 古びた建物の肌 ----------------
// 色あせた地に、波板の山谷(ribs)か板の継ぎ目(planks)、雨の筋、錆のしみと垂れ、塗装の剥げを描く。rust は錆の量
function weathered(base, o) {
  o = o || {};
  const rust = o.rust === undefined ? 1 : o.rust;
  return canvasTex(256, 256, c => {
    c.fillStyle = base; c.fillRect(0, 0, 256, 256);
    if (o.ribs) for (let i = 0; i < 256; i++) { const v = Math.sin(i / 256 * Math.PI * 2 * o.ribs); c.fillStyle = v > 0 ? `rgba(255,255,255,${v * .2})` : `rgba(0,0,0,${-v * .24})`; c.fillRect(i, 0, 1, 256); }
    if (o.planks) for (let i = 0; i < o.planks; i++) { const x = i * 256 / o.planks, w = 256 / o.planks; c.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '235,230,220'},${rnd(.04, .22)})`; c.fillRect(x, 0, w, 256); c.fillStyle = 'rgba(30,20,12,.6)'; c.fillRect(x, 0, 2.5, 256);
      for (let k = 0; k < 22; k++) { c.fillStyle = `rgba(60,44,30,${rnd(.12, .4)})`; c.fillRect(x + rnd(3, w - 3), rnd(0, 256), rnd(.8, 2), rnd(14, 80)); } }
    const blot = (x, y, r, col) => { for (const dx of [-256, 0, 256]) { const gr = c.createRadialGradient(x + dx, y, 0, x + dx, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(120,110,100,0)'); c.fillStyle = gr; c.fillRect(x + dx - r, y - r, r * 2, r * 2); } };
    for (let i = 0; i < 16; i++) blot(rnd(0, 256), rnd(0, 256), rnd(18, 60), Math.random() < .55 ? 'rgba(45,38,30,.24)' : 'rgba(225,220,205,.2)');        // 色むら
    for (let i = 0; i < 46; i++) { const x = rnd(0, 256), y = rnd(0, 200), L = rnd(30, 130), gr = c.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, `rgba(40,32,24,${rnd(.12, .32)})`); gr.addColorStop(1, 'rgba(40,32,24,0)'); c.fillStyle = gr; c.fillRect(x, y, rnd(1, 5), L); }   // 雨の筋
    for (let i = 0; i < 26 * rust; i++) { const x = rnd(0, 256), y = Math.random() < .5 ? rnd(170, 256) : rnd(0, 230), r = rnd(3, 16); blot(x, y, r, `rgba(128,62,24,${rnd(.55, .9)})`);      // 錆のしみと、下へ垂れる錆汁
      const L = rnd(20, 90), gr = c.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, 'rgba(140,70,28,.6)'); gr.addColorStop(1, 'rgba(140,70,28,0)'); c.fillStyle = gr; c.fillRect(x - r * .3, y, r * .6, L);
      for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(${Math.random() < .5 ? '92,42,16' : '170,92,36'},${rnd(.5, .95)})`; c.fillRect(x + rnd(-r, r) * .7, y + rnd(-r, r) * .5, rnd(1, 3.5), rnd(1, 3.5)); } }
    for (let x = 0; x < 256; x += 4) { const h = rnd(6, 30) * rust; c.fillStyle = `rgba(112,58,24,${rnd(.25, .7)})`; c.fillRect(x, 256 - h, 4, h); }          // 裾の錆
    for (let i = 0; i < 1200; i++) { c.fillStyle = `rgba(${Math.random() < .6 ? '35,28,22' : '230,225,212'},${rnd(.1, .45)})`; c.fillRect(rnd(0, 256), rnd(0, 256), rnd(.8, 2.4), rnd(.8, 2.4)); }
  }, o.rx || 1, o.ry || 1);
}
const aged = (base, o, extra) => lam(0xffffff, Object.assign({ map: weathered(base, o) }, extra));

// ---------------- ごつごつの岩 ----------------
function seaRock() {
  const geo = new THREE.IcosahedronGeometry(1, 2), P = geo.attributes.position, ph = [rnd(0, 6), rnd(0, 6), rnd(0, 6)];
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const n = 1 + Math.sin(x * 2.9 + ph[0]) * Math.sin(y * 3.3 + ph[1]) * .34 + Math.sin(z * 5.1 + ph[2] + x * 2.3) * .2 + Math.sin(x * 8.7 + y * 7.3 + ph[1]) * Math.sin(z * 9.1 - x * 4) * .22;
    P.setXYZ(i, x * n, y * n, z * n); }
  geo.computeVertexNormals(); return geo;
}

// ---------------- 灯台 ----------------
// 八角の台座と階段、先細りの塔、扉と小窓、持ち送りのある回廊と手すり、ガラス張りの灯室とドーム。lamp は灯りの高さ
function lighthouse(parent, x, base, z, lamp, r, color) {
  const paint = aged(color, { rust: .25, rx: 3, ry: 2 }), stone = aged('#d8d6cc', { rust: .3, rx: 4 }), metal = phong(0x6d7479, 70), dark = lam(0x1f262b);
  const top = lamp - r * .75, foot = base + r * .9, H = top - foot, V2 = (a, b) => new THREE.Vector2(a, b);
  const put = (geo, m, px, py, pz) => add(geo, m, x + px, py, z + pz, parent);
  const rail = (rad, y, n) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; put(cylg(.035, .035, r * .7, 6), metal, Math.cos(a) * rad, y + r * .35, Math.sin(a) * rad); }
    for (const h of [.38, .7]) put(new THREE.TorusGeometry(rad, .035, 6, 40), metal, 0, y + r * h, 0).rotation.x = Math.PI / 2; };
  // 土台: 海底(y = -4)から立つ丸いコンクリート。階段の先まで載る広さで、裾は広がり、上のふちに段が付く
  const R = r * 2.55, up_ = base + .06;
  put(new THREE.LatheGeometry([V2(R * 1.3, -4.1), V2(R * 1.24, -3), V2(R * 1.05, -.9), V2(R * 1.02, up_ - .42), V2(R * 1.06, up_ - .38), V2(R * 1.06, up_ - .05), V2(R * 1.03, up_), V2(0, up_)], 40), aged('#b9b7ae', { rust: .2, rx: 6 }), 0, 0, 0);
  put(cylg(r * 1.75, r * 1.85, r * .45, 8), stone, 0, base + r * .22, 0); put(cylg(r * 1.4, r * 1.45, r * .45, 8), stone, 0, base + r * .67, 0);
  rail(r * 1.68, base + r * .45, 14);
  for (let i = 0; i < 4; i++) put(box(r * .7, r * .22, r * .3), stone, 0, base + r * (.11 + i * .22), r * (2.2 - i * .28));   // 正面の階段
  put(new THREE.LatheGeometry([V2(r * 1.14, 0), V2(r * 1.02, H * .06), V2(r * .9, H * .35), V2(r * .76, H * .7), V2(r * .68, H * .93), V2(r * .7, H * .95), V2(r * .9, H)], 32), paint, 0, foot, 0);
  put(box(r * .62, r * 1.15, r * .2), paint, 0, foot + r * .57, r * 1.06); put(box(r * .42, r * .95, r * .06), lam(0x8a8f8c), 0, foot + r * .48, r * 1.18); put(box(r * .8, r * .12, r * .42), stone, 0, foot + r * 1.2, r * 1.08);   // 扉
  for (const k of [.36, .56, .76]) { const rad = r * (.9 - (k - .35) * .4); put(box(r * .34, r * .42, r * .1), stone, 0, foot + H * k, rad); put(box(r * .22, r * .3, r * .08), dark, 0, foot + H * k, rad + r * .04); }   // 小窓
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; put(box(r * .12, r * .26, r * .34), paint, Math.cos(a) * r * .9, top - r * .12, Math.sin(a) * r * .9).rotation.y = Math.PI / 2 - a; }   // 持ち送り
  put(cylg(r * 1.18, r * 1.12, r * .16, 32), stone, 0, top + r * .08, 0); rail(r * 1.1, top + r * .16, 18);
  put(cylg(r * .66, r * .7, r * .32, 20), paint, 0, top + r * .32, 0);
  put(cylg(r * .6, r * .6, r * .8, 16), phong(0x9fd8e8, 140), 0, lamp + r * .12, 0);                       // 灯室のガラスと桟
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; put(box(r * .05, r * .8, r * .05), metal, Math.cos(a) * r * .61, lamp + r * .12, Math.sin(a) * r * .61); }
  put(cylg(r * .75, r * .72, r * .1, 24), stone, 0, lamp + r * .57, 0);
  put(new THREE.SphereGeometry(r * .68, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint, 0, lamp + r * .6, 0).scale.y = .8;
  put(new THREE.SphereGeometry(r * .13, 10, 8), metal, 0, lamp + r * 1.22, 0); put(cylg(r * .025, r * .025, r * .6, 6), metal, 0, lamp + r * 1.5, 0);   // 頂の飾りと避雷針
}

// ---------------- 岸壁の道具 ----------------
// 鋳鉄の係船柱: 台座とボルト、くびれた胴、丸く張り出した頭。錆と擦れた艶
let ironMat = null;
const castIron = () => ironMat || (ironMat = new THREE.MeshPhongMaterial({ shininess: 45, specular: 0x55606a, map: canvasTex(128, 128, c => {
  c.fillStyle = '#2a2d31'; c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { c.fillStyle = Math.random() < .6 ? `rgba(120,66,32,${rnd(.15, .7)})` : `rgba(150,160,170,${rnd(.1, .35)})`; const s = rnd(1, 3); c.fillRect(rnd(0, 128), rnd(0, 128), s, s); }
  for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(130,70,30,${rnd(.15, .4)})`; c.fillRect(rnd(0, 128), rnd(40, 100), rnd(2, 6), rnd(10, 40)); }
}) }));
function bollard(x, z, parent, y = DECK, size = 1) {
  const iron = castIron(), V2 = (r, y) => new THREE.Vector2(r, y), g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(size); (parent || harbor.target).add(g);
  add(box(.54, .035, .54), iron, 0, .018, 0, g);
  for (const i of [-1, 1]) for (const k of [-1, 1]) { add(cylg(.032, .032, .05, 6), iron, i * .21, .055, k * .21, g); }
  add(new THREE.LatheGeometry([V2(.001, 0), V2(.21, 0), V2(.205, .05), V2(.15, .09), V2(.135, .14), V2(.135, .36), V2(.16, .39), V2(.23, .43), V2(.245, .47), V2(.225, .52), V2(.16, .555), V2(.07, .575), V2(.001, .58)], 22), iron, 0, .02, 0, g);
  return g;
}
// 防舷材の古タイヤ: 内側の縁と、岸壁の上から吊る鎖
function tyreFender(x) {
  const rubber = phong(0x151618, 12), chain = phong(0x6a6660, 60), link = new THREE.TorusGeometry(.045, .012, 5, 8);
  add(new THREE.TorusGeometry(.42, .15, 12, 28), rubber, x, .55, -.1);
  for (const r of [.33, .42, .5]) add(new THREE.TorusGeometry(r, .022, 6, 28), rubber, x, .55, r === .42 ? -.255 : -.215);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const k = i / 8, m = add(link, chain, x + s * (.3 - k * .04), .93 + k * (DECK - .87), -.14 + k * .1); m.rotation.y = i % 2 ? Math.PI / 2 : 0; }
}
// トロ箱: 中が空いた樹脂の箱。縁、補強のリブ、持ち手の穴。ice なら氷を入れる
function fishCrate(x, y, z, col, ice) {
  const m = phong(col, 35), dark = lam(0x11181c);
  add(box(.76, .03, .51), m, x, y - .155, z);
  for (const s of [-1, 1]) {
    add(box(.78, .3, .03), m, x, y, z + s * .255); add(box(.03, .3, .51), m, x + s * .38, y, z);
    add(box(.84, .045, .06), m, x, y + .155, z + s * .265); add(box(.06, .045, .59), m, x + s * .39, y + .155, z);
    for (let k = -3; k <= 3; k += 1.5) add(box(.028, .26, .022), m, x + k * .105, y - .01, z + s * .278);
    add(box(.012, .055, .2), dark, x + s * .397, y + .07, z);
  }
  if (ice) { const im = phong(0xdfeef5, 120), g = new THREE.DodecahedronGeometry(.055, 0); for (let i = 0; i < 26; i++) add(g, im, x + rnd(-.31, .31), y + rnd(.02, .09), z + rnd(-.19, .19)).rotation.set(rnd(0, 3), rnd(0, 3), 0); add(box(.73, .14, .48), im, x, y - .06, z); }
}
const tubing = (pts, r, mat, n, to, closed) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, !!closed), n, r, 6, !!closed), mat, 0, 0, 0, to);
const roundBlock = (w, h, d, r, mat, x, y, z, to, soft = .012) => {              // 角の丸い箱。x・z は中心、y は底
  const s = new THREE.Shape(), a = w / 2 - soft, b = d / 2 - soft, q = r - soft;
  s.moveTo(-a + q, -b); s.lineTo(a - q, -b); s.quadraticCurveTo(a, -b, a, -b + q); s.lineTo(a, b - q); s.quadraticCurveTo(a, b, a - q, b); s.lineTo(-a + q, b); s.quadraticCurveTo(-a, b, -a, b - q); s.lineTo(-a, -b + q); s.quadraticCurveTo(-a, -b, -a + q, -b);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - soft * 2, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelSegments: 3, curveSegments: 5 }); geo.rotateX(-Math.PI / 2); geo.translate(0, soft, 0); return add(geo, mat, x, y, z, to);
};
// クーラーボックス: 青い胴に白いふた。角は丸く、倒した黒い持ち手と留め具が付く。留め具の側が -x
function iceBox(parent) {
  const ice = new THREE.Group(), dark = phong(0x1c1f22, 50), white = phong(0xeff2f2, 50), teal = phong(0x1f7fb0, 50);
  roundBlock(.24, .17, .36, .03, teal, 0, 0, 0, ice); roundBlock(.25, .014, .37, .032, white, 0, .166, 0, ice, .004); roundBlock(.256, .042, .376, .034, white, 0, .182, 0, ice);   // 本体、合わせ目、ふた
  roundBlock(.17, .008, .28, .03, phong(0xdfe5e6, 50), 0, .222, 0, ice, .003);    // ふたの上の段
  add(box(.014, .07, .07), white, -.126, .165, 0, ice); add(box(.008, .02, .05), dark, -.135, .15, 0, ice);   // 留め具
  for (const s of [-1, 1]) { add(cylg(.014, .014, .02, 10), dark, 0, .15, s * .184, ice).rotation.x = Math.PI / 2; }
  tubing([V(0, .15, -.196), V(.05, .165, -.2), V(.105, .2, -.198), V(.128, .238, -.17), V(.135, .246, 0), V(.128, .238, .17), V(.105, .2, .198), V(.05, .165, .2), V(0, .15, .196)], .008, dark, 48, ice);   // 倒した持ち手
  parent.add(ice); return ice;
}
function cooler(x, z, parent) {                                             // 釣り場に置く物は、ボートの物よりひと回り大きい
  const ice = iceBox(parent || harbor.target); ice.position.set(x, DECK, z); ice.rotation.y = Math.PI / 2; ice.scale.setScalar(1.4);
  const dim = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); c.fillStyle = 'rgba(12,14,16,.11)'; for (let i = 0; i < 11; i++) c.fillRect(2 + i * 1.3, 2 + i * 1.3, 60 - i * 2.6, 60 - i * 2.6); });   // 足元の接地の影。砂浜では、箱を少し砂に沈めてある
  const soil = add(new THREE.PlaneGeometry(.8, .57), new THREE.MeshBasicMaterial({ map: dim, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), x, DECK + (parent ? .037 : .006), z, parent); soil.rotation.x = -Math.PI / 2; soil.castShadow = false; soil.userData.noShadow = true;
}
function bucket(x, z, col, parent) {
  const m = new THREE.MeshPhongMaterial({ color: col, shininess: 50, side: THREE.DoubleSide }), wire = phong(0xb9c1c6, 90);
  add(new THREE.CylinderGeometry(.23, .18, .4, 22, 1, true), m, x, DECK + .2, z, parent);
  add(new THREE.CircleGeometry(.18, 22), m, x, DECK + .012, z, parent).rotation.x = -Math.PI / 2;
  add(new THREE.CircleGeometry(.212, 22), phong(0x2c5560, 160), x, DECK + .29, z, parent).rotation.x = -Math.PI / 2;   // 中の水
  add(new THREE.TorusGeometry(.232, .016, 8, 28), m, x, DECK + .4, z, parent).rotation.x = Math.PI / 2;
  const h = add(new THREE.TorusGeometry(.235, .009, 6, 28, Math.PI), wire, x, DECK + .38, z, parent); h.rotation.x = .9;
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(.024, 8, 6), wire, x + s * .232, DECK + .38, z, parent);
}
function buildHarbor() {
  const concrete = harbor.quayMat = lam(0xffffff, { map: canvasTex(256, 256, speckle('#9d9b94'), 24, 4) });
  harbor.target = harbor.quay;
  harbor.slab = new THREE.Group(); harbor.quay.add(harbor.slab); harbor.target = harbor.slab;   // 岸壁そのもの(河口では橋に替わる)
  add(box(60, .2, 30), concrete, 0, DECK - .1, 15);                                  // 岸壁の上
  concreteBox(60, 7, 30, 0, DECK - 3.71, 15.01);                                     // 岸壁の側面
  add(box(60, .5, 1), lam(0x4c5b3c), 0, -.1, .02);                                  // 水際の藻
  add(box(60, .14, .45), lam(0xc9c4b2), 0, DECK + .06, .2);                         // 縁石
  harbor.target = harbor.quay;
  harbor.target = harbor.decor;
  for (let x = -51; x <= 51; x += 6) { bollard(x, .85); tyreFender(x + 2.4); }       // 係船柱とタイヤ
  for (const s of [-1, 1]) {                                                        // 漁港だけの、左右に続く岸壁(倉庫の敷地)
    add(box(26, .2, 30), concrete, s * 43, DECK - .1, 15); concreteBox(26, 7, 30, s * 43, DECK - 3.71, 15.01);
    add(box(26, .5, 1), lam(0x4c5b3c), s * 43, -.1, .02); add(box(26, .14, .45), lam(0xc9c4b2), s * 43, DECK + .06, .2);
  }
  harbor.target = null;
  add(box(400, .2, 400), lam(0x34463a), 0, -4, -195);                               // 海底
  const reef = lam(0x2b3d30, { flatShading: true }), boulders = [seaRock(), seaRock(), seaRock(), seaRock()];
  const rock = (x, y, z, k, parent = harbor.quay) => { /* 砂浜では出さない */ const r = add(boulders[Math.floor(Math.random() * boulders.length)], reef, x, y, z, parent); r.rotation.set(rnd(-.5, .5), rnd(0, 6.3), rnd(-.5, .5)); r.scale.set(k * rnd(.7, 1.4), k * rnd(.55, 1.1), k * rnd(.7, 1.4)); };
  const size = () => .14 + Math.pow(Math.random(), 3) * 1.25;                        // 小石が多く、ところどころに大岩
  for (let i = 0; i < 90; i++) rock(rnd(-26, 26), -4 + rnd(0, .2), rnd(-35, -1), size());
  for (let i = 0; i < 26; i++) { const x = rnd(-29, 29), z = rnd(-3.6, -.7), k = size(); rock(x, -3.6 + k * .3, z, k); for (let n = 0; n < 4; n++) rock(x + rnd(-1.4, 1.4), -3.9, z + rnd(-1, .5), rnd(.1, .35)); }   // 岸壁の足元
  for (let i = 0; i < 110; i++) rock(rnd(-58, 58), rnd(-1.2, -.3), rnd(-61.5, -57), size() * 1.2, harbor.wall);   // 防波堤の根固め

  // 漁船: 沖を走る船と同じ形を、舳先を岸壁(+z)に向けて置く
  function boat(x, z, rot, stripe) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; harbor.boats.add(g);
    const m = new THREE.Group(); m.rotation.y = -Math.PI / 2; m.scale.setScalar(.72); g.add(m);
    fishingBoat(m, stripe);
    const rail = phong(0xcfd6da, 80);                                        // 舳先の手すり。綱はこの上に結ぶ
    for (const s of [-1, 1]) { for (const [px, pz] of [[3.4, 1.15], [4.4, .75], [5.3, .2]]) add(cylg(.05, .05, 1.25, 8), rail, px, 1.9, s * pz, m); const r = add(box(2.15, .1, .1), rail, 4.35, 2.52, s * .68, m); r.rotation.y = s * .46; }
    bobbing.push({ g, ph: rnd(0, 6) });
  }
  const ropeMat = lam(0xd9ceb0), ropeGeo = cylg(.03, .03, 1, 6);
  for (const [x, rot, col, posts] of [[-17.8, .05, 0x1f5fa8, [-21, -15]], [-21, -.04, 0x23806a, [-27, -21]], [17.8, -.05, 0xc0392b, [15, 21]], [21, .04, 0x1f5fa8, [21, 27]]]) {   // 舳先を岸壁につけて係留（釣り場の外の端）
    boat(x, -5.2, rot, col);
    const b = bobbing[bobbing.length - 1];
    posts.forEach((post, i) => {                                              // 舳先から左右の係船柱(黒い柱)へ、柱に巻いて結ぶ
      const loop = add(new THREE.TorusGeometry(.17, .032, 8, 20), ropeMat, post, DECK + .27 + i * .07, .85, harbor.boats); loop.rotation.x = Math.PI / 2;
      moorings.push({ boat: b.g, from: V((post < x ? -1 : 1) * .35, 1.82, 3.3), to: V(post, DECK + .27 + i * .07, .68), parts: Array.from({ length: 10 }, () => add(ropeGeo, ropeMat, 0, 0, 0, harbor.boats)) });
    });
  }
  moorShips();

  // 防波堤・テトラ・灯台
  concreteBox(120, 5.7, 3, 0, -1.25, -62, harbor.wall);                      // 海底から立つ(上面 y = 1.6)
  const tet = tetraMat(0x9d9b93), leg = cylg(.22, .55, 1.6, 8), up = V(0, 1, 0);
  const dirs = [V(0, 1, 0), V(.943, -.333, 0), V(-.471, -.333, .816), V(-.471, -.333, -.816)];
  for (let i = 0; i < 150; i++) {
    const g = new THREE.Group(); g.position.set(rnd(-58, 58), rnd(-.2, .5), rnd(-59.8, -58.2)); g.rotation.set(rnd(0, 6), rnd(0, 6), 0); harbor.wall.add(g);
    for (const d of dirs) { const m = add(leg, tet, d.x * .7, d.y * .7, d.z * .7, g); m.quaternion.setFromUnitVectors(up, d); }
  }
  lighthouse(harbor.wall, -58, 1.55, -62, 9.65, 1.26, '#bb3d33');           // 赤い灯台は 1.2 倍
  lighthouse(harbor.wall, 58, 1.55, -62, 11.68, 1.575, '#e9e8e0');          // 白い灯台は 1.5 倍で、堤防の端に
  // 倉庫
  harbor.target = harbor.decor;
  for (const [x, z, w, col] of [[-42, 15, 12, 0x8d9ba3], [42, 15, 14, 0xa89c88], [-14, 16, 12, 0x9a6a55]]) {
    add(box(w, 5, 7), aged('#' + new THREE.Color(col).getHexString(), { ribs: 14, rx: w / 5 }), x, DECK + 2.5, z);
    add(box(w + .6, .35, 7.8), aged('#6d6a66', { ribs: 14, rust: 2, rx: w / 4 }), x, DECK + 5.15, z); add(box(w + .7, .1, 7.9), aged('#5c4638', { rust: 2, rx: 6 }), x, DECK + 4.95, z);
    const slats = canvasTex(128, 256, c => { c.fillStyle = '#8b908f'; c.fillRect(0, 0, 128, 256); for (let y = 0; y < 256; y += 18) { c.fillStyle = '#4b5052'; c.fillRect(0, y + 13, 128, 3); c.fillStyle = '#b6bcbd'; c.fillRect(0, y + 1, 128, 2); }
      for (let n = 0; n < 40; n++) { const px = rnd(0, 128), py = Math.random() < .6 ? rnd(170, 256) : rnd(0, 256), r = rnd(3, 14), gr = c.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, `rgba(130,64,24,${rnd(.5, .9)})`); gr.addColorStop(1, 'rgba(130,64,24,0)'); c.fillStyle = gr; c.fillRect(px - r, py - r, r * 2, r * 2); c.fillStyle = 'rgba(110,55,22,.35)'; c.fillRect(px - 1, py, 2, rnd(8, 40)); } }, 1, 1);
    for (let k = -w / 2 + 2; k < w / 2 - 1; k += 3) {
      add(box(1.6, 2.6, .1), lam(0xffffff, { map: slats }), x + k, DECK + 1.3, z - 3.53); add(box(1.8, .2, .2), lam(0x39434b), x + k, DECK + 2.7, z - 3.56);
      for (const s of [-1, 1]) add(box(.09, 2.65, .14), lam(0x39434b), x + k + s * .84, DECK + 1.32, z - 3.55);
      add(box(1, .6, .06), phong(k % 2 ? 0x2b3a3f : 0x4a5552, 60), x + k, DECK + 3.7, z - 3.52); add(box(1.1, .06, .1), lam(0xcfd4d6), x + k, DECK + 3.38, z - 3.53);
    }
  }
  // 足元の道具
  bucket(1.6, 1.1, 0x2f6fb5); cooler(-1.7, 1.3);
  harbor.target = null;
  // 遠くの山: 起伏のある尾根が二重に連なる。手前は濃く、奥は霞んで淡い。尾根筋と谷、森の濃淡をつける
  {
    const hash = (x, y) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q); };
    const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
      return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
    const fbm = (x, y) => vn(x, y) * .55 + vn(x * 2.1, y * 2.1) * .27 + vn(x * 4.3, y * 4.3) * .13 + vn(x * 9, y * 9) * .05;
    const range = (z, depth, base, amp, seed, col, hazeCol, haze) => {
      const X = 760, Y = 14, W = 900, pos = [], color = [], idx = [], green = new THREE.Color(col), far = new THREE.Color(hazeCol), c = new THREE.Color();
      for (let i = 0; i <= X; i++) {
        const x = -W / 2 + W * i / X;
        const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
        const low = .2 + .8 * ease((Math.abs(x + 30) - 50) / 220);                  // 富士山の前は左右とも低くして、裾野を見せる(夕日が沈む方角も低くなる)
        const top = (base + amp * Math.pow(fbm(x * .011 + seed, seed), 1.7) * 2 + (fbm(x * .06, seed + 3) - .5) * 5) * low;
        if (z < -350 && Math.abs(x) < 250) harbor.peaks.push({ x, y: top, z });
        for (let j = 0; j <= Y; j++) {
          const v = j / Y, gully = fbm((x + v * 34 * (fbm(x * .02, seed + 9) - .5) * 3) * .045 + seed, v * 1.6);   // 斜面を下る尾根と谷
          // 稜線は森の梢でぎざぎざに: 1本ずつの木の先と、木立のこんもりした塊
          const tree = j === Y ? (i % 2 ? hash(i, seed) * 1.5 + .4 : hash(seed, i) * .35) + (vn(x * .32, seed + 5) - .5) * 2.4 : 0;
          pos.push(x, -3 + (top + 3) * v + tree * clamp(top / 8, .35, 1), z + depth * (1 - v) + (gully - .5) * 22 * (1 - v * .7));
          c.copy(green).multiplyScalar(.62 + .75 * gully + (vn(x * .35 + seed, v * 22) - .5) * .28);
          c.lerp(far, clamp(haze * .75 + .78 * Math.pow(1 - v, 2.2) + (fbm(x * .018, seed + v * 3) - .5) * .35 * (1 - v), 0, .95));   // ふもとほど霞が濃い(濃さにむらがある)
          color.push(c.r, c.g, c.b);
        }
      }
      for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = i * (Y + 1) + j, b = a + Y + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(idx); g.computeVertexNormals();
      add(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })   /* 霞みは色に入れてある */, 0, 0, 0, harbor.hills);
    };
    // 富士山: 山並みのずっと奥。裾を長く引く反った斜面と、平らで欠けのある頂、沢に沿って筋になる雪
    { const CX = -34, Z = -420, H = 46, R = 300, TOP = 7, X = 440, Y = 60, pos = [], color = [], idx = [];
      const rock = new THREE.Color(0x566b8c), snow = new THREE.Color(0xf3f6fb), far = new THREE.Color(0xb4ccdb), c = new THREE.Color();
      for (let i = 0; i <= X; i++) {
        const x = -R + 2 * R * i / X, r = Math.abs(x);
        const top = r <= TOP ? H - 1.6 + (vn(x * .55, 2.3) - .5) * 3.2 + Math.pow(r / TOP, 4) * 1.6                      // 火口のふち
          : H * (.75 * Math.pow(1 - (r - TOP) / (R - TOP), 5) + .25 * Math.pow(1 - (r - TOP) / (R - TOP), 1.7)) + (fbm(x * .09, 8.1) - .5) * 1.8;
        for (let j = 0; j <= Y; j++) {
          const y = -3 + (top + 3) * j / Y, h = clamp(y / H, 0, 1), a = x / (H - y + 14);                                  // a: 頂から放射する沢の向き
          const streak = fbm(a * 11 + 3, h * 1.3), line = .66 - (streak - .5) * .62 + (vn(x * .5, y * .35) - .5) * .06;
          c.copy(rock).multiplyScalar(.82 + .36 * fbm(a * 7, h * 3));
          c.lerp(snow, clamp((h - line) * 14, 0, 1) * (.9 + .1 * streak));
          c.multiplyScalar(x < 0 ? 1.04 : .94);
          c.lerp(far, clamp(.52 + .3 * Math.pow(1 - h, 2.4), 0, .97));                 // 遠影: 全体に霞む。裾野は水際まで見える濃さを残す
          pos.push(CX + x, y, Z); color.push(c.r, c.g, c.b);
        }
      }
      for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = i * (Y + 1) + j, b = a + Y + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(idx); g.computeVertexNormals();
      harbor.fuji = add(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), 0, 0, 0, harbor.hills);
    }
    harbor.peaks = [];                                                       // 雲がかかる高い峰
    range(-372, 16, 16, 30, 4.7, 0x52707e, 0xb4ccdb, .42);                  // 奥の峰
    range(-335, 22, 8, 17, 1.3, 0x3d5a40, 0xa3bcc8, .2);                   // 手前の山並み
    // 山頂にかかる雲。峰ごとに、かかったり晴れたりをゆっくり繰り返す
    const cloudTex = k => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const c = cv.getContext('2d');
      for (let i = 0; i < 46; i++) {
        const u = hash(i, k) - .5, x = 128 + u * 170, y = 52 + (hash(k, i) - .5) * 30 * (1 - Math.abs(u)), r = 14 + hash(i + 7, k) * 22 * (1 - Math.abs(u));
        const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(240,245,250,.48)'); g.addColorStop(1, 'rgba(240,245,250,0)');
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      return new THREE.CanvasTexture(cv);
    };
    const picked = [];
    for (const p of harbor.peaks.slice().sort((a, b) => b.y - a.y)) if (picked.length < 4 && picked.every(q => Math.abs(q.x - p.x) > 70)) picked.push(p);
    harbor.clouds = picked.map((p, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex(i + 2), transparent: true, depthWrite: false, fog: false }));
      s.position.set(p.x, p.y - 3.5, p.z + 14); s.scale.set(92 + i * 9, 24 + i * 2, 1); harbor.hills.add(s);
      return { s, x: p.x, phase: [1.6, 4.4, .4, 3.2][i], period: 130 + i * 37 };
    });
    // 霞の帯: 二つの山並みの間と、手前のふもとにたなびく
    const mist = cloudTex(11);
    [[-250, 9, -350, 210, 17, .6], [-40, 7, -352, 260, 14, .5], [150, 11, -350, 230, 20, .65], [300, 8, -349, 180, 16, .55],
     [-170, 3.5, -306, 190, 9, .55], [60, 3, -304, 240, 8, .5], [230, 4, -306, 170, 10, .6]].forEach(([x, y, z, w, h, o]) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, transparent: true, opacity: o, depthWrite: false, fog: false }));
      s.position.set(x, y, z); s.scale.set(w, h, 1); harbor.hills.add(s);
    });
  }
}
const bobbing = [], gulls = [];
function makeGull() {
  const a = Animals.gull(); scene.add(a.g); return { g: a.g, wings: a.wings };
}
buildHarbor();
for (let i = 0; i < 7; i++) {
  const { g, wings } = makeGull(); g.scale.setScalar(1.7); gulls.push({ g, wings, r: rnd(12, 40), h: rnd(9, 20), a: rnd(0, 6), sp: rnd(.08, .18), cz: rnd(-45, -15) });
}

// ---------------- ボラ ----------------
const FT = [0, .04, .11, .22, .38, .54, .72, .87, 1];
const F_TOP = [.008, .034, .056, .078, .094, .09, .066, .038, .042];   // 頭が平たく、背は低め
const F_BOT = [.012, .03, .052, .082, .102, .094, .064, .037, .041];
const F_WID = [.3, .72, .95, 1, .97, .84, .55, .28, .16];
function at(A, t) {
  let i = 0; while (i < FT.length - 2 && t > FT[i + 1]) i++;
  const k = clamp((t - FT[i]) / (FT[i + 1] - FT[i]), 0, 1);
  return A[i] + (A[i + 1] - A[i]) * k;
}
const SPECIES = {
  bora: { top: F_TOP, bot: F_BOT, wid: .08 },
  konoshiro: { top: [.008, .045, .075, .11, .135, .128, .085, .034, .042], bot: [.012, .04, .072, .115, .15, .135, .082, .033, .041], wid: .058 },   // 平たく体高がある
  seigo: { top: [.008, .036, .062, .092, .116, .108, .072, .038, .044], bot: [.024, .048, .066, .09, .106, .096, .064, .037, .043], wid: .072 }       // 下あごが出る
};
function fishSkin(sp) {                                                    // ボラ: 縦じま / コノシロ: 黒い斑と点の列 / セイゴ: 銀に黒い背
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), im = c.createImageData(W, H);
  const sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  const hs = (x, y) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q); };
  for (let py = 0; py < H; py++) {
    const v = 1 - (py + .5) / H, s = Math.sin(v * 6.2832);                  // s: 背+1 → 腹-1
    for (let px = 0; px < W; px++) {
      const t = (px + .5) / W;
      const back = sp === 'konoshiro' ? [[.24, .42, .44], [.08, .18, .24]] : sp === 'seigo' ? [[.27, .31, .3], [.08, .11, .11]] : [[.3, .37, .38], [.11, .15, .17]];
      let k = mix([.93, .94, .93], sp === 'bora' ? [.66, .71, .72] : [.8, .83, .84], sm(-.55, .05, s));
      k = mix(k, back[0], sm(.2, .55, s)); k = mix(k, back[1], sm(.6, .92, s));
      if (t > .22) {
        const col = Math.floor(t * 40), q = v * 56 + (col & 1) * .5, fx = t * 40 - col, fy = q - Math.floor(q) - .5;
        const edge = Math.max(0, 1 - Math.abs(Math.hypot(fx - .15, fy * 1.5) - .82) / .2);
        k = k.map(x => x * (1 - edge * .24) * (.93 + .14 * hs(col, Math.floor(q))));
        if (sp === 'bora' && s > -.35 && s < .62 && Math.abs((s * 6.5) % 1) < .22) k = k.map(x => x * .68);   // 縦じま
        if (sp === 'konoshiro' && s > .05 && s < .7 && Math.abs(((s * 7) % 1) - .5) < .17 && Math.abs(((t * 38) % 1) - .5) < .22) k = k.map(x => x * .5);   // 点の列
      } else {
        k = k.map(x => x * (.95 + .1 * hs(Math.floor(t * 180), Math.floor(v * 180))));
        if (Math.abs(t - (.215 - .045 * s * s)) < .006) k = k.map(x => x * .55);             // えらぶた
        if (t < (sp === 'seigo' ? .11 : .06) && Math.abs(s + .05 + t * (sp === 'seigo' ? 2 : 3)) < .07) k = k.map(x => x * .35);   // 口
      }
      if (sp === 'bora' && t > .23 && t < .27 && s > -.02 && s < .14) k = mix(k, [.25, .34, .42], .6);   // 胸びれ付け根の青い斑
      if (sp === 'konoshiro' && Math.hypot((t - .265) * 2, (s - .28) * .28) < .06) k = mix(k, [.04, .06, .08], .92);   // えらの後ろの黒い斑
      const i = (py * W + px) * 4; im.data[i] = k[0] * 255; im.data[i + 1] = k[1] * 255; im.data[i + 2] = k[2] * 255; im.data[i + 3] = 255;
    }
  }
  c.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(cv); map.anisotropy = 4;
  return new THREE.MeshPhongMaterial({ map, shininess: 90, specular: 0x9fb0b8, side: THREE.DoubleSide });
}
const skinMats = { bora: fishSkin('bora'), konoshiro: fishSkin('konoshiro'), seigo: fishSkin('seigo') };
// ひれ: 薄い膜に、付け根から先へ広がる筋(鰭条)。横(u)が筋の並び、縦(v)が付け根→先
const finMat = (() => {
  const W = 256, H = 128, N = 11, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), grad = c.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, 'rgba(96,110,104,.95)'); grad.addColorStop(1, 'rgba(132,148,138,.55)');
  c.fillStyle = grad; c.fillRect(0, 0, W, H);
  const ray = (x0, x1, y0, y1, w, color) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  for (let i = 0; i <= N; i++) {
    const x = 3 + i * (W - 6) / N, half = (W - 6) / N * .22;
    ray(x, x, H, 0, 5, 'rgba(38,48,46,.95)'); ray(x + 4, x + 4, H, 0, 2.5, 'rgba(196,208,196,.9)');
    ray(x, x - half, H * .45, 0, 2, 'rgba(48,60,56,.85)'); ray(x, x + half + 4, H * .45, 0, 2, 'rgba(48,60,56,.85)');   // 先で枝分かれする
  }
  c.globalCompositeOperation = 'destination-out';                          // 筋と筋の間の先を少し切り込む
  for (let i = 0; i < N; i++) { const x = 3 + (i + .5) * (W - 6) / N; c.beginPath(); c.moveTo(x - 8, 0); c.lineTo(x, 15); c.lineTo(x + 8, 0); c.fill(); }
  const map = new THREE.CanvasTexture(cv); map.anisotropy = 4;
  return new THREE.MeshPhongMaterial({ map, transparent: true, alphaTest: .05, side: THREE.DoubleSide, shininess: 50, specular: 0x556066 });
})();
const eyeW = phong(0xd8cf9a, 90), eyeB = phong(0x07070a, 160), eyeGeo = new THREE.SphereGeometry(1, 10, 8);

function fishModel(sp, L, far) {                                                // 頭が +z
  const S = SPECIES[sp], g = new THREE.Group(), zOf = t => L * (.5 - t * .8);
  const geo = (pos, idx, uv) => {
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx); q.computeVertexNormals(); q.userData.base = Float32Array.from(pos); return q;
  };
  { const pos = [], uv = [], idx = [], N = far ? 20 : 30, R = far ? 12 : 18;   // far: 水中を泳ぐ群れ用の、頂点の少ない形
    for (let i = 0; i <= N; i++) {
      const t = i / N, hi = at(S.top, t) * L, lo = at(S.bot, t) * L, w = at(F_WID, t) * S.wid * L;
      for (let j = 0; j <= R; j++) {
        const a = j / R * 6.2832, cs = Math.cos(a), sn = Math.sin(a);
        pos.push(Math.sign(cs) * Math.pow(Math.abs(cs), .85) * w, sn >= 0 ? sn * hi : sn * lo, zOf(t)); uv.push(t, j / R);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.add(new THREE.Mesh(geo(pos, idx, uv), skinMats[sp])); }
  { const pos = [], uv = [], idx = [];
    const along = (pts, u) => { const x = u * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)), k = x - i; return pts[i].map((v, n) => v + (pts[i + 1][n] - v) * k); };
    const sheet = (base, edgeLine) => {                                     // 付け根の線から外ふちの線まで膜を張る
      const o = pos.length / 3, U = far ? 6 : 12, R = far ? 2 : 4;
      for (let j = 0; j <= R; j++) for (let i = 0; i <= U; i++) {
        const a = along(base, i / U), b = along(edgeLine, i / U), v = j / R;
        pos.push(...a.map((x, n) => (x + (b[n] - x) * v) * L)); uv.push(i / U, v);
      }
      for (let j = 0; j < R; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, b = a + U + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    };
    const notch = sp === 'seigo' ? -.445 : -.415;                           // 尾びれ: 上下が丸く張った二叉
    sheet([[0, .032, -.285], [0, -.032, -.285]], [[0, .11, -.45], [0, .132, -.505], [0, .085, -.475], [0, .035, notch - .008], [0, 0, notch], [0, -.035, notch - .008], [0, -.085, -.475], [0, -.132, -.505], [0, -.11, -.45]]);
    // 背びれ(上)・尻びれ(下)は、付け根を体の輪郭に少し埋めて浮かないようにする
    const edge = (side, z) => side * at(side > 0 ? S.top : S.bot, (.5 - z) / .8) * .86;
    const fin = (side, z0, ay, az, z1) => {
      const zm = (z0 + z1) / 2, y0 = edge(side, z0), y1 = edge(side, z1), lerp = (p, q, k) => p.map((v, n) => v + (q[n] - v) * k);
      const front = [0, y0, z0], tip = [0, ay, az], back = [0, y1, z1];
      sheet([front, [0, edge(side, zm), zm], back], [front, lerp(front, tip, .72), tip, lerp(tip, back, .45), lerp(tip, back, .8)]);
    };
    if (sp === 'bora') {
      fin(1, .2, .165, .12, .07);                                                          // 第一背びれ
      fin(1, -.06, .115, -.13, -.2);                                                       // 第二背びれ
      fin(-1, -.06, -.12, -.15, -.2);                                                      // 尻びれ
    } else if (sp === 'konoshiro') {
      fin(1, .08, .215, .01, -.06);                                                        // 背びれ
      fin(1, -.02, .09, -.34, -.06);                                                       // 後ろへ長く伸びる糸状の軟条
      fin(-1, -.08, -.15, -.2, -.27);
    } else {
      for (let k = 0; k < 5; k++) { const z = .17 - k * .04; fin(1, z, .2 - k * .012, z - .025, z - .04); }   // とげのある背びれ
      fin(1, -.03, .155, -.1, -.22);
      fin(-1, -.07, -.14, -.14, -.22);
    }
    const paddle = (root0, tip, root1) => sheet([root0, root1], [root0.map((v, n) => v + (tip[n] - v) * .75), tip, root1.map((v, n) => v + (tip[n] - v) * .6)]);
    const belly = (x, z) => { const t = (.5 - z) / .8, w = at(F_WID, t) * S.wid; return -at(S.bot, t) * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) * .9; };
    for (const s of [-1, 1]) {
      paddle([s * at(F_WID, .29) * S.wid * .92, .02, .27], [s * .135, -.005, .14], [s * at(F_WID, .33) * S.wid * .9, -.022, .24]);   // 胸びれ
      paddle([s * .035, belly(.035, .1), .1], [s * .072, -.133, -.005], [s * .02, belly(.02, .03), .03]);   // 腹びれ
    }
    g.add(new THREE.Mesh(geo(pos, idx, uv), finMat)); }
  for (const s of [-1, 1]) {
    const x = s * at(F_WID, .09) * S.wid * L * .9, r = L * (sp === 'seigo' ? .028 : .022);
    for (const [m, k, ox] of [[eyeW, 1, 0], [eyeB, .6, .6]]) { const e = add(eyeGeo, m, x + s * ox * r, L * .012, zOf(.09), g); e.scale.set(r * k * .6, r * k, r * k); }
  }
  g.traverse(o => { o.frustumCulled = false; });
  return g;
}
// ---- 群れの描画: 同じ種類の魚はまとめて1回で描き、尾の振りは GPU で計算する ----
// 掛かった魚・釣った魚だけは、曲げたりかじられたりするので1匹ずつの形(fishModel)に替える
const shoal = (() => {
  const MAX = 700, kinds = {}, m = new THREE.Matrix4(), size = new THREE.Vector3();
  const wavy = mat => {
    const c = mat.clone();
    c.onBeforeCompile = s => { s.vertexShader = 'attribute vec2 wag;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n float q = max(0.0, 0.35 - position.z); transformed.x += sin(wag.x - q * 4.0) * q * q * wag.y;'); };
    return c;
  };
  const shade = wavy(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
  const make = sp => {
    const model = fishModel(sp, 1, true), [body, fins, ...eyes] = model.children, wag = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
    const pos = [], nor = [], col = [], idx = [], ball = new THREE.SphereGeometry(1, 6, 5), P = ball.attributes.position;   // 目は4つの球を1つの形に
    for (const e of eyes) { const o = pos.length / 3, c = e.material.color;
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) * e.scale.x + e.position.x, P.getY(i) * e.scale.y + e.position.y, P.getZ(i) * e.scale.z + e.position.z); nor.push(P.getX(i), P.getY(i), P.getZ(i)); col.push(c.r, c.g, c.b); }
      idx.push(...Array.from(ball.index.array, k => k + o)); }
    const eyeAll = new THREE.BufferGeometry(); eyeAll.setIndex(idx);
    for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) eyeAll.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    const eyeMat = phong(0xffffff, 120); eyeMat.vertexColors = true;
    const parts = [[body.geometry, wavy(body.material)], [fins.geometry, wavy(fins.material)], [eyeAll, eyeMat]].map(([geo, mat], i) => {
      const mesh = new THREE.InstancedMesh(geo, mat, MAX); geo.setAttribute('wag', wag);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = i === 0; mesh.receiveShadow = true; mesh.userData.shadowSet = true; mesh.customDepthMaterial = shade; mesh.matrixAutoUpdate = false;
      if (i) mesh.instanceMatrix = scene.userData.shoalMatrix; else { mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.userData.shoalMatrix = mesh.instanceMatrix; }   // 位置は3つで共有
      scene.add(mesh); return mesh;
    });
    delete scene.userData.shoalMatrix;
    return { parts, wag, at: parts[0].instanceMatrix, n: 0 };
  };
  return () => {                                                           // 毎コマ、全部の魚の位置と尾の振りを渡す
    for (const sp in kinds) kinds[sp].n = 0;
    for (const f of fish) {
      if (f.solid) continue;
      const K = kinds[f.sp] || (kinds[f.sp] = make(f.sp)); if (K.n >= MAX) continue;
      m.compose(f.m.position, f.m.quaternion, size.setScalar(f.len)).toArray(K.at.array, K.n * 16);
      K.wag.array[K.n * 2] = f.ph % 6.2831853; K.wag.array[K.n * 2 + 1] = f.wag; K.n++;
    }
    for (const sp in kinds) { const K = kinds[sp];
      for (const p of K.parts) { p.count = K.n; p.visible = K.n > 0 && !(trail && !trail.near); }
      K.at.updateRange.count = K.n * 16; K.wag.updateRange.count = K.n * 2; K.at.needsUpdate = K.wag.needsUpdate = true; }
  };
})();
function solidFish(f) {                                                    // 1匹ずつの形に替える
  if (f.solid) return;
  const m = fishModel(f.sp, f.len); m.position.copy(f.m.position); m.quaternion.copy(f.m.quaternion); f.m = m; f.solid = true; scene.add(m);
}
const freeShapes = o => { scene.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); }); };   // 使い終わった物を場面から外し、形のメモリも返す
function freeFish(m) { scene.remove(m); if (!m.children.length) return; m.children[0].geometry.dispose(); m.children[1].geometry.dispose(); }
function looseFish(f) {                                                    // 逃げた魚は群れの描画に戻す
  const m = new THREE.Object3D(); m.position.copy(f.m.position); m.quaternion.copy(f.m.quaternion); freeFish(f.m); f.m = m; f.solid = false;
}
function wiggle(f, amp) {                                                  // 尾ほど大きく左右に振る
  if (!f.solid) { f.wag = amp; return; }
  for (let n = 0; n < 2; n++) {
    const g = f.m.children[n].geometry, P = g.attributes.position, B = g.userData.base;
    for (let k = 0; k < P.count; k++) { const z = B[k * 3 + 2], q = Math.max(0, .35 - z / f.len); P.setX(k, B[k * 3] + Math.sin(f.ph - q * 4) * q * q * f.len * amp); }
    P.needsUpdate = true;
  }
}

const AREA = { x: 15, z0: -21, z1: -2 };
const JUMPS = 6;                                                             // 同時に跳ねる数の上限
const BOTTOM = -3.8;                                                       // 仕掛けが着く海底
const fish = [], schools = [];
const COUNT = { bora: 72, konoshiro: 14, seigo: 3 };                        // 外道は少なめ
function rollLen(sp) {                                                     // 小ぶりが中心。大きいボラはまれ
  if (sp === 'konoshiro') return rnd(.15, .25);
  if (sp === 'seigo') return rnd(.2, .34);
  const [a, b, c, d] = cond.size;
  if (point.max) return rnd(.15, point.max - .001);                        // 小型しかいない場所
  if (point.min) {                                                        // 35cm以上しかいない場所
    const q = Math.random() * (b + c + d);
    return q < b ? rnd(point.min, .45) : q < b + c ? rnd(.5, .65) : rnd(.8, .9);
  }
  const r = Math.random();
  return r < a ? rnd(.17, .29) : r < a + b ? rnd(.3, .45) : r < a + b + c ? rnd(.5, .65) : rnd(.8, .9);
}
function newFish(school, len) {
  const sp = school.sp; len = len || rollLen(sp);
  const f = { sp, len, school, m: new THREE.Object3D(), solid: false, wag: .12, x: school.x + rnd(-1.5, 1.5), z: clamp(school.z + rnd(-1.5, 1.5), AREA.z0, AREA.z1), y: school.y,
    h: school.h, v: .5, ph: rnd(0, 6), ox: rnd(-1.4, 1.4), oz: rnd(-1.8, 1.2), dy: rnd(-.25, .2), flee: 0, fx: 0, fz: 0, jump: 0 };
  fish.push(f); return f;
}
const schoolDepth = sp => sp === 'bora' ? -rnd(.3, Math.random() < .75 ? 1.1 : 2.2) : sp === 'konoshiro' ? -rnd(1, 2.4) : -rnd(1.6, 3.3);
function dropFish(f) { freeFish(f.m); fish.splice(fish.indexOf(f), 1); }
const fishName = (sp, len) => sp === 'konoshiro' ? 'コノシロ' : sp === 'seigo' ? 'セイゴ' : len < .3 ? 'イナ' : len < .8 ? 'ボラ' : 'トド';
const cm = len => (len * 100).toFixed(1);

function updateFish(dt) {
  for (const L of schools) {
    L.tt -= dt;
    if (L.tt <= 0 || Math.hypot(L.tx - L.x, L.tz - L.z) < 1) { L.tt = rnd(4, 9); L.tx = rnd(-AREA.x, AREA.x) * .8; L.tz = AREA.z1 < -10 ? rnd(AREA.z0, AREA.z1) : Math.random() < .5 ? rnd(-5.5, -2.5) : rnd(AREA.z0, -5.5); L.ty = schoolDepth(L.sp); if (L.fever) { L.tz = feverZ(); L.ty = -rnd(.3, .6); } }
    L.y += clamp(L.ty - L.y, -.15 * dt, .15 * dt);
    let d = Math.atan2(L.tx - L.x, L.tz - L.z) - L.h; d = Math.atan2(Math.sin(d), Math.cos(d)); L.h += clamp(d, -dt * 1.2, dt * 1.2);
    L.x = clamp(L.x + Math.sin(L.h) * .55 * dt, -AREA.x, AREA.x); L.z = clamp(L.z + Math.cos(L.h) * .55 * dt, AREA.z0, AREA.z1);
  }
  for (const f of fish.slice()) {
    if (rig && rig.fish === f) continue;
    if (f.solid) looseFish(f);
    if (f.school.over && f.flee <= 0) { splash(f.x, f.z, 4, 1); dropFish(f); continue; }   // フィーバーが終わると沖へ消える
    f.ph += dt * (5 + f.v * 7);
    if (f.jump > 0) {                                                     // ボラのジャンプ
      f.jump -= dt; const k = 1 - f.jump / .9;
      f.x += Math.sin(f.h) * 1.6 * dt; f.z = clamp(f.z + Math.cos(f.h) * 1.6 * dt, AREA.z0, AREA.z1);
      f.m.position.set(f.x, f.y + Math.sin(k * Math.PI) * (.6 + f.len) * (f.boost || 1), f.z); f.m.rotation.set(-Math.cos(k * Math.PI) * .9, f.h, Math.sin(k * 7) * .5, 'YXZ');
      if (f.jump <= 0) { splash(f.x, f.z, f.boost ? 34 : 18, f.boost ? 3.6 : 2.2); f.boost = 0; }   // 跳ねる音は鳴らさない(数が多く、パンパンとうるさい)
      wiggle(f, .2); continue;
    }
    if (f.sp === 'bora' && f.y > -1.2 && Math.random() < dt * (f.school.fever ? .09 : .028) && fish.filter(x => x.jump > 0).length < JUMPS) { f.jump = .9; splash(f.x, f.z, 12, 1.8); continue; }
    f.flee -= dt;
    const L = f.school, c = Math.cos(L.h), s = Math.sin(L.h);
    const gx = L.x + c * f.ox + s * f.oz, gz = L.z - s * f.ox + c * f.oz;
    let vx = gx - f.x, vz = gz - f.z; const gap = Math.hypot(vx, vz);
    vx += s * 1.2; vz += c * 1.2;
    if (f.flee > 0) { vx = f.x - f.fx; vz = f.z - f.fz; }
    let d = Math.atan2(vx, vz) - f.h; d = Math.atan2(Math.sin(d), Math.cos(d)); f.h += clamp(d, -dt * 3.5, dt * 3.5);
    f.v += ((f.flee > 0 ? 2.4 : Math.min(1.3, .35 + gap * .4)) - f.v) * Math.min(1, dt * 2);
    const nx = f.x + Math.sin(f.h) * f.v * dt, nz = f.z + Math.cos(f.h) * f.v * dt;
    if ((nz < AREA.z1 + .6 || nz < f.z) && (nz > AREA.z0 - 2 || nz > f.z) && Math.abs(nx) < AREA.x + 2) { f.x = nx; f.z = nz; } else f.h += 2.4 * dt * 4;
    f.y += (clamp(L.y + f.dy, BOTTOM + .2, -.18) - f.y) * Math.min(1, dt * 1.5);
    f.m.position.set(f.x, f.y, f.z); f.m.rotation.set(0, f.h, 0, 'YXZ');
    wiggle(f, .12);
  }
  for (const sp in COUNT) if (fish.filter(f => f.sp === sp && !f.school.fever && !f.school.over).length < COUNT[sp] && Math.random() < dt * (sp === 'bora' ? .3 : .05)) {
    const list = schools.filter(s => s.sp === sp && !s.fever), f = newFish(list[Math.floor(Math.random() * list.length)]); f.z = AREA.z0 - 2;
  }
}
function scare(x, z, r) { for (const f of fish) if (Math.hypot(f.x - x, f.z - z) < r) { f.flee = 1.4; f.fx = x; f.fz = z; } }

// ---------------- 鳥の横取り（カモメ・ウ・トビ） ----------------
const gullRisk = len => clamp(.55 - len * 1.1, .03, .4);                   // 小さいほど狙われる（18cmで35%、45cm以上はまれ）
const DIVE = 2.2;                                                         // 掛かった瞬間から取り込みまでの猶予
// 水の中で薄くする。k: 1 はそのまま、0 で見えない。材料は他の動物と共用なので、初めて薄くする時に写しに替える
function fadeOut(m, k) {
  const own = m.userData.fades || (m.userData.fades = new Map());
  m.traverse(o => {
    if (!o.isMesh) return;
    if (!o.userData.fades) { const s = o.material; o.userData.fades = true; if (!own.has(s)) { const c = s.clone(); c.onBeforeCompile = s.onBeforeCompile; c.customProgramCacheKey = s.customProgramCacheKey; own.set(s, c); } o.material = own.get(s); }
    o.renderOrder = k < 1 ? -1 : 0;                                         // 水面より先に描いて、水ごしに見せる
  });
  own.forEach(c => { if (c.transparent !== k < 1) { c.transparent = k < 1; c.needsUpdate = true; } c.opacity = k; });
  m.visible = k > 0;
}
const dropFades = m => { if (m.userData.fades) m.userData.fades.forEach(c => c.dispose()); };
let thief = null;
// 鳥がつかむ所: 魚の背中の、重さの釣り合う辺り(魚の中での位置)。足の位置と必ず重ねて、離れて見えないようにする
function fishBack(m, L) {
  const P = m.children[0].geometry.attributes.position, z = L * .17; let y = 0;
  for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i) - z) < L * .06) y = Math.max(y, P.getY(i));
  return V(0, y * .93, z);
}
const beakTip = (bird, out) => bird.head.localToWorld(out.set(0, -.012, .1));
const KITE_IDLE = 15;                                                     // 吊るしたままこの秒数を過ぎると、トビがときどき狙いに来る
const KITE_HAND = .12;                                                    // 釣り上げた魚を、トビがさらう確率（カモメ・ウとは別）
const thiefCry = vol => thief.name === 'トビ' ? Snd.kite(vol * .9) : Snd.gull(0, vol);
function startThief(f, mode, delay, type) {                                 // mode: fight=寄せている魚 / hand=釣り上げた直後
  const r = Math.random(), bird = type === 'kite' || r < .25 ? Animals.kite() : r < .55 ? Animals.cormorant() : Animals.gull(), { g, name } = bird, wings = bird.wings || [];
  scene.add(g); bird.legs && name === 'ウ' && bird.pose('fly', 0, 0); g.scale.setScalar(name === 'トビ' ? 1.45 : 1.3); g.visible = false;
  thief = { g, bird, wings, name, f, mode, t: -delay, from: V(camera.position.x + (Math.random() < .5 ? -1 : 1) * rnd(3, 5), rnd(3.4, 3.9), rnd(-10, -8)) };
}
function shooThief() {
  if (thief.name === 'ウ') { toast('ウには追い払いが効かない！', '#ff9d8a'); return; }
  thief.mode = 'leave'; thief.t = 0; thiefCry(.16); toast(`${thief.name}を追い払った！`, '#bff5c0');
}
function eaten() {
  const T = thief, f = T.f;
  if (T.mode === 'fight') { fish.splice(fish.indexOf(f), 1); clearRig(); }
  else {                                                                  // 魚籠に入れた分を取り消す
    const c = trophy.catch; inv.bag.splice(inv.bag.indexOf(c.entry), 1); inv.total--; inv.gold = Math.max(0, inv.gold - c.gold); inv.best = c.best; trophy = null; save(); renderUI();
  }
  const dive = T.name === 'ウ' && T.mode === 'fight';                        // 水面の魚を捕ったウは、飛び去らずにそのまま潜る
  T.mode = dive ? 'dive' : 'carry'; T.t = 0; if (dive) { splash(f.m.position.x, f.m.position.z, 30, 2.4); Snd.splash(.5, 4); }
  if (T.name !== 'トビ') thiefCry(.2); toast(T.name === 'トビ' ? 'トビにとられた！' : `${T.name}に${fishName(f.sp, f.len)}を食われた…`, '#ff9d8a');
}
const gripAt = T => { T.g.updateMatrixWorld(true); return T.name === 'ウ' ? beakTip(T.bird, V(0, 0, 0)) : T.bird.grip(V(0, 0, 0)); };   // 今、魚をつかむ所
const ease3 = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
function updateThief(dt) {
  const T = thief; if (!T) return;
  T.t += dt;
  if (T.mode === 'fight' && !(rig && rig.fish === T.f)) { thief.mode = 'leave'; T.t = 0; }   // 逃げられた・取り込んだ
  if (T.mode === 'hand' && !(trophy && trophy.f === T.f)) { T.mode = 'leave'; T.t = 0; }
  if (T.mode === 'leave' && !T.g.visible) { freeShapes(T.g); thief = null; return; }
  if (T.t < 0) return;
  T.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(performance.now() * .018) * .6; });
  if (T.mode === 'fight' || T.mode === 'hand') {
    if (!T.g.visible) { T.g.visible = true; thiefCry(.18); toast(T.mode !== 'hand' ? `${rig.part}に掛かった！${T.name}が狙っている！` : T.name === 'ウ' ? 'ウだ！追い払いは効かないぞ！' : `${T.name}だ！クリックで追い払え！`, '#ffb36b'); }
    const k = Math.min(1, T.t / (T.mode === 'hand' ? 1.6 : DIVE)), to = T.f.m.updateWorldMatrix(true, false) || T.f.m.localToWorld((T.back || (T.back = fishBack(T.f.m, T.f.len))).clone());   // 手元は演出が終わる前に届く
    T.g.position.lerpVectors(T.from, to, k * k); T.g.position.y += Math.sin(k * Math.PI) * .3;
    T.g.rotation.set(k * .5 - .6 * ease3((k - .75) / .25), Math.atan2(to.x - T.from.x, to.z - T.from.z), 0, 'YXZ');   // つかむ直前に体を起こして、足を前へ出す
    T.g.position.addScaledVector(gripAt(T).sub(T.g.position), -k);              // 胴体ではなく、足(ウはくちばし)が魚に届くように
    if (k >= 1) { eaten(); T.turn = T.g.quaternion.clone(); T.fish = T.f.m.quaternion.clone(); }
  } else if (T.mode === 'dive') {                                           // くわえたまま前の斜め下へ泳ぎ続け、だんだん薄れて消える
    const g = T.g, k = Math.min(1, T.t / 1.1), h = g.rotation.y, v = 1.4 - .5 * k, a = Math.max(0, 1 - Math.max(0, T.t - .8) / 2);
    T.bird.pose('hold', T.t, 0, { up: 0, bulge: 0, at: 0, gape: .18, tip: 0, shake: 0, reach: 1 });
    g.position.x += Math.sin(h) * v * dt; g.position.z += Math.cos(h) * v * dt; g.position.y -= v * .68 * dt;
    g.rotation.set(.95 - .2 * k, h, Math.sin(T.t * 3) * .06, 'YXZ'); g.updateMatrixWorld(true);
    T.f.m.position.copy(beakTip(T.bird, V(0, 0, 0))); T.f.m.rotation.set(0, h + Math.PI / 2, 0, 'YXZ');
    fadeOut(g, a); fadeOut(T.f.m, a);
    if (!a) { freeShapes(g); dropFades(g); dropFades(T.f.m); freeFish(T.f.m); thief = null; }
  } else {
    T.g.position.x += (T.from.x < camera.position.x ? -2 : 2) * dt; T.g.position.y += 2.4 * dt; T.g.position.z -= 4.5 * dt;
    T.g.rotation.set(-.35, Math.PI, 0, 'YXZ'); if (T.turn && T.t < .5) { const q = T.g.quaternion.clone(); T.g.quaternion.copy(T.turn).slerp(q, ease3(T.t / .5)); }
    if (T.mode === 'carry') {
      T.f.m.scale.setScalar(1 + (T.f.m.scale.x - 1) * Math.exp(-dt * 9));     // 吊るして見せていた時の大きさから、実寸へ戻す
      // 足でつかむ鳥は魚の頭を前に向け、ウは横にくわえる。つかんだ所は動かさず、尾だけ振る
      const way = T.g.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(T.name === 'ウ' ? 0 : .12, (T.name === 'ウ' ? Math.PI / 2 : 0) + Math.sin(T.t * 20) * .1, 0)));
      T.f.m.quaternion.copy(T.fish).slerp(way, ease3(T.t / .4));
      T.f.m.position.copy(gripAt(T)).sub(T.back.clone().multiply(T.f.m.scale).applyQuaternion(T.f.m.quaternion));
    }
    if (T.t > 2.8) {
      freeShapes(T.g);
      if (T.mode === 'carry') freeFish(T.f.m);
      thief = null;
    }
  }
}

// ---------------- 大型フィーバー ----------------
const FEVER_TIME = 40, FEVER_FISH = 9;
const feverZ = () => AREA.z1 < -10 ? rnd(AREA.z0 + 3, AREA.z1 - 2) : rnd(-6, -3.5);
let fever = null, feverWait = rnd(120, 300);                               // まれに（2〜6分おき）大型の群れが回ってくる
function startFever() {
  if (fever) return;
  const x = rnd(-4, 4), z = feverZ(), s = { sp: 'bora', fever: true, x, z, y: -.4, ty: -.4, h: rnd(0, 6.3), tx: x, tz: z, tt: 3 };
  schools.push(s);
  for (let i = 0; i < FEVER_FISH; i++) { const f = newFish(s, i ? rnd(.52, .72) : rnd(.8, .92)); f.dy = rnd(-.15, .1); f.y = s.y; splash(f.x, f.z, 8, 1.8); }
  fever = { s, t: FEVER_TIME };
  toast('大型フィーバー！', '#ff9a3c'); Snd.splash(1); [784, 988, 1175, 1568].forEach((n, i) => Snd.tone(n, i * .12, .18));
}
const strolling = () => !!(walking || ride || trail);                       // 散策・船・セグウェイの間は、釣りのお知らせを出さない
function updateFever(dt) {
  if (strolling()) { $('fever').style.display = 'none'; return; }           // 大型の群れも時間を止めて待ち、釣りに戻ったら続きから
  if (!fever) { if ((feverWait -= dt) <= 0) startFever(); }
  else if ((fever.t -= dt) <= 0) { fever.s.over = true; schools.splice(schools.indexOf(fever.s), 1); fever = null; feverWait = rnd(120, 360); toast('大型の群れは去った…', '#cfe0ff'); }
  $('fever').style.display = fever ? 'block' : 'none';
  if (fever) $('fever').textContent = `大型フィーバー！ 残り${Math.ceil(fever.t)}秒`;
}

// ---------------- しぶき ----------------
const drops = [], dropGeo = new THREE.SphereGeometry(.025, 5, 4), dropMat = new THREE.MeshBasicMaterial({ color: 0xe8f6ff });
const rings = [], ringGeo = new THREE.RingGeometry(.85, 1, 32);
function splash(x, z, n, power) {
  for (let i = 0; i < n; i++) {
    const m = add(dropGeo, dropMat, x, WATER + .03, z);
    drops.push({ m, vx: rnd(-.4, .4) * power, vy: rnd(.6, 1.4) * power, vz: rnd(-.4, .4) * power });
  }
  const r = add(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, depthWrite: false, side: THREE.DoubleSide }), x, .012, z);
  r.rotation.x = -Math.PI / 2; r.renderOrder = 2; r.scale.setScalar(.1); rings.push({ m: r, t: 0 });
}
function updateSplash(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i]; d.vy -= 9.8 * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
    if (d.m.position.y < 0) { scene.remove(d.m); drops.splice(i, 1); }
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += dt; r.m.scale.setScalar(.1 + r.t * 1.1); r.m.material.opacity = .6 * (1 - r.t / 1.2);
    if (r.t > 1.2) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); }
  }
}

// ---------------- 音 ----------------
const Snd = {
  ctx: null,
  init(ctx) {
    if (this.ctx) { if (this.ctx.resume) this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!ctx && !C) return;
    this.ctx = ctx || new C();
    const n = this.ctx.sampleRate * 3; this.buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = this.buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const g = this.noise(420, .09, 0, true);                              // 沖の海鳴り（ゆっくり強弱）
    const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain(); lfo.frequency.value = .13; depth.gain.value = .04; lfo.connect(depth).connect(g.gain); lfo.start();
  },
  noise(freq, vol, dur, loop) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; s.loop = !!loop; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f).connect(g).connect(c.destination); s.start(0, Math.random() * 2);
    if (!loop) { g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur); s.stop(c.currentTime + dur); }
    return g;
  },
  wave() {                                                                // 寄せて砕けて引く波
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    const rise = rnd(1, 1.8), fall = rnd(2, 3.2), peak = rnd(.1, .2);
    s.buffer = this.buf; s.loop = true; f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(rnd(1400, 2400), t + rise); f.frequency.linearRampToValueAtTime(350, t + rise + fall);
    g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(peak, t + rise); g.gain.exponentialRampToValueAtTime(.001, t + rise + fall);
    s.connect(f).connect(g).connect(c.destination); s.start(t, Math.random() * 2); s.stop(t + rise + fall);
  },
  gull(pan, vol) {                                                        // ウミネコ風の「ミャーオ、ミャーオ」
    if (!this.ctx) return;
    const c = this.ctx, out = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    if (out.pan) out.pan.value = pan; out.connect(c.destination);
    const n = 2 + Math.floor(Math.random() * 3), base = rnd(850, 1050);
    let t = c.currentTime + .02;
    for (let i = 0; i < n; i++) {
      const dur = rnd(.28, .5), o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(base * .8, t); o.frequency.exponentialRampToValueAtTime(base * 1.45, t + dur * .25); o.frequency.exponentialRampToValueAtTime(base * .85, t + dur);
      f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 2.2;
      g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.setValueAtTime(vol, t + dur * .6); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + dur);
      t += dur + rnd(.06, .2);
    }
  },
  splash(vol, dist) { if (this.ctx) this.noise(1800, vol * .5 / (1 + (dist || 0) * .12), .45); },
  swing() { if (this.ctx) this.noise(900, .12, .18); },
  tone(freq, delay, vol) {
    if (!this.ctx) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay;
    o.type = 'triangle'; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .3);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + .3);
  },
  coin() { this.tone(988, 0, .15); this.tone(1319, .09, .15); }
};

// スマホの振動(対応していない端末では何もしない)
const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 使えなくても遊べる */ } };

// ---------------- 持ち物（金貨・竿・魚籠） ----------------
const SAVE = 'bora-hikkake-v1';
const inv = { gold: 0, bag: [], best: 0, total: 0 };
try { Object.assign(inv, JSON.parse(localStorage.getItem(SAVE)) || {}); } catch (e) { /* 保存できない環境ではそのまま遊ぶ */ }
inv.bag = inv.bag.map(e => typeof e === 'number' ? { sp: 'bora', len: e } : e);   // 前の版の記録も読めるように
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(inv)); } catch (e) { /* 同上 */ } };
const REACH = 36;                                                          // fsReach のリール竿の2倍
function renderUI() {
  $('hud').innerHTML = `<b class="head">${window.pointName || ''}<i></i></b><div class="rest"><div>${window.clockHtml || ''}<br>金貨 <b>${inv.gold}</b><br>リール竿（${REACH}m）<br>釣った数 ${inv.total}　最大ボラ ${inv.best ? cm(inv.best) + 'cm' : '—'}</div></div>`;
  if (walking) {
    const P = nearestPet(), rows = inv.bag.map((e, n) => ({ e, n })).slice(-8).reverse();
    $('side').innerHTML = `<b>魚籠（${inv.bag.length}匹）</b><br>${P ? `目の前：<b>${P.name}</b>` : '生き物に近づこう'}<br>` +
      (rows.map(r => `<div class="row"><span>${fishName(r.e.sp, r.e.len)} ${cm(r.e.len)}cm</span><button data-i="${r.n}" ${P ? '' : 'disabled'}>あげる</button></div>`).join('') || 'まだ空っぽ');
    for (const b of $('side').querySelectorAll('button[data-i]')) b.onclick = () => feed(+b.dataset.i);
    return;
  }
  const list = inv.bag.slice(-6).map(e => `${fishName(e.sp, e.len)} ${cm(e.len)}cm`).reverse().join('<br>');
  $('side').innerHTML = `<b>魚籠（${inv.bag.length}匹）</b><br>${list || 'まだ空っぽ'}<br>
    <button id="release" ${inv.bag.length ? '' : 'disabled'}>1匹 放流する</button>`;
  $('release').onclick = () => {
    const e = inv.bag.pop(); if (!e) return;
    if (trophy && trophy.catch.entry === e) endTrophy();                   // 吊るしている魚を放流した
    if (!(point.min && e.len < point.min)) { const f = newFish(schools.find(s => s.sp === e.sp && !s.fever), e.len); f.x = camera.position.x; f.z = -2; f.y = -.3; }
    splash(camera.position.x, -2.5, 18, 2.4); Snd.splash(1);
    save(); renderUI();
  };
}
let toastT = 0;
function toast(text, color) { const e = $('msg'); e.textContent = text; e.style.color = color || '#ffe27a'; e.style.opacity = 1; toastT = 2.2; }

// ---------------- 竿（fsRodObj のリール竿を引き継ぎ、ひと回り大きく） ----------------
const ROD_SCALE = 1.3;
function rodObj() {
  const g = new THREE.Group(), L = 1.7;
  const mat = (c, s) => phong(c, s === undefined ? 70 : s);
  const part = (geo, m, x, y, z) => add(geo, m, x, y, z, g);
  const cyl = (r0, r1, h, y, m, x, z) => part(cylg(r1, r0, h, 10), m, x || 0, y, z || 0);
  const blank = mat(0x1d2b45, 90), cork = mat(0xc8985c, 6), metal = mat(0xc9ccd2, 110), black = mat(0x202228, 50);
  const tipPaint = new THREE.MeshPhongMaterial({ color: 0xe4ff14, emissive: 0x6a7600, shininess: 60 }), BUTT = 1.08;   // 穂先は細く絞った蛍光の黄色。しなるので縦に細かく分ける
  add(new THREE.CylinderGeometry(.0075, .018, BUTT, 10, 26), blank, 0, BUTT / 2, 0, g);
  add(new THREE.CylinderGeometry(.0018, .0075, L - BUTT, 8, 24), tipPaint, 0, (BUTT + L) / 2, 0, g);
  cyl(.03, .028, .2, .1, cork); cyl(.033, .033, .02, .01, black); cyl(.022, .022, .16, .28, black); cyl(.028, .027, .12, .42, cork); cyl(.026, .02, .03, .5, metal);
  cyl(.009, .009, .11, .28, metal, 0, -.055).rotation.x = Math.PI / 2;
  cyl(.045, .03, .09, .275, black, 0, -.125);
  cyl(.052, .052, .018, .33, metal, 0, -.125); cyl(.038, .038, .05, .36, mat(0xf2f2ec, 30), 0, -.125); cyl(.048, .048, .014, .392, metal, 0, -.125);
  // ガイド: 穂先に向かって小さく、間隔も詰まる。足と黒い糸巻きで竿に留め、先端はトップガイド
  const GUIDES = [[.7, .024], [.93, .018], [1.12, .0135], [1.27, .0105], [1.39, .0088], [1.49, .0076], [1.575, .0066], [1.645, .0058], [L, .0055]];
  const radiusAt = y => y < BUTT ? .018 - (.018 - .0075) * y / BUTT : .0075 - (.0075 - .0018) * (y - BUTT) / (L - BUTT);
  const eye = ([y, r]) => -(radiusAt(y) + r * 1.25);                        // 輪の中心
  for (const G of GUIDES) { const [y, r] = G, z = eye(G), R = radiusAt(y);
    part(new THREE.TorusGeometry(r, Math.max(.0014, r * .16), 6, 16), black, 0, y, z).rotation.x = Math.PI / 2;
    if (y < L) { part(box(.0025, .0025, -z - r - R + .004), metal, 0, y, -(R + -z - r) / 2); cyl(R + .0012, R + .0012, .02, y, black); } }
  const tip = new THREE.Object3D(); tip.position.set(0, L, eye(GUIDES[GUIDES.length - 1])); g.add(tip); g.userData.tip = tip;
  // 部品の位置を頂点に焼き込んで、まとめて曲げられるようにする
  g.userData.parts = g.children.filter(m => m.isMesh).map(m => {
    m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.frustumCulled = false;
    const P = m.geometry.attributes.position, N = m.geometry.attributes.normal;
    return { P, N, p: P.array.slice(), n: N.array.slice() };
  });
  g.userData.tip0 = tip.position.clone();
  // 白い糸: リールのスプールから、ガイドの輪の中を順に通って穂先へ(竿と一緒に曲がる)
  const path = [[0, .355, -.087], [0, .4, -.108], ...GUIDES.slice(0, -1).map(G => [0, G[0], eye(G)]), [tip.position.x, tip.position.y, tip.position.z]];
  const thread = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: .85 }));
  thread.geometry.setAttribute('position', new THREE.Float32BufferAttribute(path.flat(), 3)); thread.frustumCulled = false; g.add(thread); g.userData.thread = { line: thread, path };
  g.scale.setScalar(ROD_SCALE);
  return g;
}
const hand = new THREE.Group(); hand.position.set(.34, -.42, -.55); camera.add(hand);
let rod = null, swing = 0;                                                  // swing: 投げる動きの残り時間
// ---- シャクりの角度と、竿のしなり ----
const JERK_ANGLE = Math.PI / 3, JERK_RISE = .2, JERK_HOLD = .09, JERK_BACK = .38;   // 60度。速く立てて、止めて、ゆっくり戻す
const JERK_MOVE = .34, JERK_DIST = 1.7, JERK_LIFT = .31;                    // 1回で針が手前へ進む距離と、浮き上がる高さ
const ease = k => { k = clamp(k, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10); };   // 出だしと終わりがゆるやか
let jerkT = 9, jerkFrom = 0, rodA = 0, bend = 0, bendV = 0, carry = 0, reachOut = 0;   // reachOut: 魚が岸壁や手すりに重ならないように、竿を海側へ差し出す距離
function jerkRod() { jerkT = 0; jerkFrom = rodA; swing = 0; }
const fishKg = len => 12 * len * len * len;                                 // 体長(m)からのおおよその重さ
const heavy = len => fishKg(len) / (fishKg(len) + 1.5);                     // 重いほど 1 に近づく
function moveRod(dt) {
  const fight = rig && rig.mode === 'fight';
  jerkT += dt / (fight ? 1 + 1.6 * heavy(rig.fish.len) : 1);                // 重い魚ほど、竿はゆっくりしか上がらない
  swing = Math.max(0, swing - dt);
  const rest = fight ? .2 + Math.sin(T * 14) * .03 : trophy ? .25 + .5 * heavy(trophy.f.len) + Math.sin(T * 30) * .012 : 0;   // 大物は重さに耐えて高く構える
  if (jerkT < JERK_RISE) rodA = jerkFrom + (JERK_ANGLE - jerkFrom) * ease(jerkT / JERK_RISE);
  else if (jerkT < JERK_RISE + JERK_HOLD) rodA = JERK_ANGLE;
  else rodA = JERK_ANGLE + (rest - JERK_ANGLE) * ease((jerkT - JERK_RISE - JERK_HOLD) / JERK_BACK);
  if (jerkT >= JERK_RISE + JERK_HOLD + JERK_BACK) rodA += (rest - rodA) * Math.min(1, dt * 8);
  const up = clamp(rodA / JERK_ANGLE, 0, 1);
  hand.rotation.x = rodA - Math.sin(swing / .42 * Math.PI) * .5;
  carry += ((trophy ? 1 : 0) - carry) * (1 - Math.exp(-dt * 4));
  const lean = (camera.aspect < 1 ? .2 - .14 * ease((-camera.rotation.x - .5) / .5) + .31 * up : .33 + .33 * up) * carry;   // 縦長の画面では、魚がはみ出さないように控えめに
  hand.rotation.z = -.4 * up * (1 - carry) + lean;                                               // 少し右へ寝かせて、しなりが横から見えるようにする。魚を吊るしている間は、竿先を左へ寄せる
  hand.position.set(.34, -.42 - .68 * up, -.55 - .9 * up);                  // 立てた時も穂先が画面に入るように、手元を下げて前へ出す
  if (!trophy) reachOut += -reachOut * (1 - Math.exp(-dt * 6));
  if (reachOut > .001) hand.position.add(V(0, 0, -reachOut).applyQuaternion(camera.quaternion.clone().invert()));
  rod.quaternion.copy(rod.userData.grip).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), lean));   // 傾けても、リールとガイドは下を向いたまま
  hand.updateMatrixWorld(true);
}
// 糸が張るほど穂先が糸の方へ曲がる。少し行き過ぎてから落ち着く
function bendRod(dt) {
  let want = 0;
  if (rig && rig.mode === 'fight') {
    const w = heavy(rig.fish.len), lift = clamp(rodA / JERK_ANGLE, 0, 1);  // 立てるほど深く曲がる
    want = .45 + 1.15 * w + lift * (.4 + .5 * w) + Math.sin(T * 11) * Math.sin(T * 4.3) * (.04 + .12 * w);
  } else if (!rig && trophy) { const m = thrash(trophy); want = .2 + 1.3 * m.w + (m.a * .04 + m.b * .08) * m.power; }   // あばれるたびに竿が叩かれる
  else if (rig && rig.mode === 'wait' && jerkT < JERK_MOVE) want = .3 + .85 * Math.sin(Math.PI * jerkT / JERK_MOVE);
  for (let left = dt; left > 0; left -= 1 / 120) {
    const h = Math.min(left, 1 / 120);
    bendV += ((want - bend) * 260 - bendV * 20) * h; bend += bendV * h;
  }
  shapeRod();
}
const ROD_Y0 = .45, ROD_Y1 = 1.7, BEND_N = 32;                              // 握りより先がしなる
function shapeRod() {
  const U = rod.userData, Y = V(0, 1, 0), dir = V(0, -1, 0);
  let a = 0;
  const load = rig ? (rig.mode !== 'fly' ? rig.hooks.position : null) : trophy ? trophy.eye : null;   // 糸が引いている先
  if (load) {
    rod.updateWorldMatrix(true, false);
    const to = rod.worldToLocal(load.clone()).sub(U.tip0);
    const side = V(to.x, 0, to.z);
    if (side.lengthSq() > 1e-6) { dir.copy(side).normalize(); a = clamp(bend, -.2, Math.min(2.4, Y.angleTo(to) * .95)); }
  }
  if (a === 0 && U.straight) return;                                        // 真っすぐのままなら、作り直さない
  U.straight = a === 0;
  const axis = Y.clone().cross(dir).normalize(); if (!axis.lengthSq()) axis.set(1, 0, 0);
  const ds = (ROD_Y1 - ROD_Y0) / BEND_N, C = [V(0, ROD_Y0, 0)], angle = t => a * Math.pow(t, 1.5);
  for (let i = 0; i < BEND_N; i++) { const q = angle((i + .5) / BEND_N); C.push(C[i].clone().addScaledVector(Y, Math.cos(q) * ds).addScaledVector(dir, Math.sin(q) * ds)); }
  const Q = new THREE.Quaternion(), p = V(0, 0, 0), c = V(0, 0, 0);
  const at = (x, y, z) => {                                                 // 真っすぐな竿の点を、曲がった竿の点へ
    const t = clamp((y - ROD_Y0) / (ROD_Y1 - ROD_Y0), 0, 1), k = t * BEND_N, i = Math.min(BEND_N - 1, Math.floor(k));
    c.lerpVectors(C[i], C[i + 1], k - i); Q.setFromAxisAngle(axis, angle(t));
    return p.set(x, y > ROD_Y1 ? y - ROD_Y1 : 0, z).applyQuaternion(Q).add(c);
  };
  for (const part of U.parts) {
    const P = part.P.array, N = part.N.array, b = part.p, n = part.n;
    for (let i = 0; i < b.length; i += 3) {
      if (b[i + 1] <= ROD_Y0) { P[i] = b[i]; P[i + 1] = b[i + 1]; P[i + 2] = b[i + 2]; N[i] = n[i]; N[i + 1] = n[i + 1]; N[i + 2] = n[i + 2]; continue; }
      at(b[i], b[i + 1], b[i + 2]); P[i] = p.x; P[i + 1] = p.y; P[i + 2] = p.z;
      p.set(n[i], n[i + 1], n[i + 2]).applyQuaternion(Q); N[i] = p.x; N[i + 1] = p.y; N[i + 2] = p.z;
    }
    part.P.needsUpdate = part.N.needsUpdate = true;
  }
  U.tip.position.copy(at(U.tip0.x, U.tip0.y, U.tip0.z));
  const T3 = U.thread.line.geometry.attributes.position;
  U.thread.path.forEach(([x, y, z], i) => { const q = y <= ROD_Y0 ? V(x, y, z) : at(x, y, z); T3.setXYZ(i, q.x, q.y, q.z); });
  T3.needsUpdate = true;
}
function holdRod() {
  rod = rodObj();
  const d = V(-.14, .55, -1).normalize();
  rod.quaternion.setFromUnitVectors(V(0, 1, 0), d); rod.userData.grip = rod.quaternion.clone(); rod.position.addScaledVector(d, -.12); hand.add(rod);
}

// ---------------- 仕掛け ----------------
// rig: fly(投げ) → wait(シャクって狙う) → fight(合わせメーター。fsBite/fsClick を引き継ぎ)
let rig = null;
const HOOKS = 3, HOOK_GAP = .3, SINK = .44;                                          // シャクらないと毎秒44cm沈む
const REFRACT = .14, LOOK_DEPTH = .45;                     // 水に入る所の折れ / 水中は浅く見える
function hookModel() {                                                     // 3本の掛け針をつけた仕掛け
  const g = new THREE.Group(), steel = phong(0xdfe6ea, 160);
  for (let i = 0; i < HOOKS; i++) {
    const h = new THREE.Group(); h.position.set(0, -.075, -i * HOOK_GAP / 1.3); g.add(h);   // 玉の所を糸が通る(仕掛けは1.3倍で出す)
    add(cylg(.005, .005, .07, 6), steel, 0, .03, 0, h);
    for (let k = 0; k < 3; k++) { const a = new THREE.Group(); a.rotation.y = k * 2.094; h.add(a); add(new THREE.TorusGeometry(.028, .005, 6, 12, Math.PI), steel, .028, 0, 0, a).rotation.z = Math.PI; }
    add(new THREE.SphereGeometry(.013, 8, 6), phong(i ? 0xff5a3c : 0xffd23c, 90), 0, .075, 0, h);
  }
  return g;
}
function makeLine(n, color, opacity) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity })); l.frustumCulled = false; l.renderOrder = 3; scene.add(l); return l;
}
function clearRig() {
  if (!rig) return;
  for (const o of [rig.hooks, rig.line]) freeShapes(o);
  if (rig.mode === 'fight') buzz(0);
  $('meter').style.display = 'none'; showFlash(false); rig = null;
}
function cast(x, z) {
  endTrophy();                                                             // 見せている魚は、投げたらしまう
  const hooks = hookModel(); hooks.scale.setScalar(1.3); hooks.position.copy(camera.position); scene.add(hooks);
  rig = { mode: 'fly', t: 0, x, z, dist: Math.hypot(x - camera.position.x, z - .6), from: camera.position.clone(), hooks, line: makeLine(14, 0xf4f4f4, .75), end: camera.position.clone(), fish: null, jerk: 0, cool: 0, ripple: 0, y: -.1 };
  Snd.swing(); swing = .42; jerkT = 9;
}
function pullDir() { const dx = camera.position.x - rig.x, dz = .6 - rig.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d, d }; }
function hookPoints() {                                                    // 針は浮きの下、沖へ向かって並ぶ
  const u = pullDir();
  return Array.from({ length: HOOKS }, (_, i) => ({ x: rig.x - u.x * i * HOOK_GAP, z: rig.z - u.z * i * HOOK_GAP }));
}
function findSnag() {                                                      // 針が魚の体（頭〜尾の線）に触れたか
  for (const p of hookPoints()) for (const f of fish) {
    if (f.jump > 0 || Math.abs(f.y - rig.y) > .48 * cond.hit * scareMul) continue;
    const ax = Math.sin(f.h), az = Math.cos(f.h), dx = p.x - f.x, dz = p.z - f.z;
    const along = dx * ax + dz * az, side = Math.abs(dx * az - dz * ax);
    if (along < f.len * .5 + .12 && along > -f.len * .45 - .12 && side < (.27 + f.len * .15) * cond.hit * scareMul) {
      const t = (f.len * .5 - along) / f.len;
      return { f, part: t < .27 ? '頭' : t < .72 ? '胴' : '尾' };
    }
  }
  return null;
}
function hookUp(hit) {                                                     // fsBite と同じ計算式
  const f = hit.f, len = f.len; solidFish(f);
  rig.mode = 'fight'; rig.fish = f; rig.part = hit.part; rig.t = 0; rig.u = 0; rig.dir = 1; rig.hits = 0;
  rig.need = (len < .55 ? 1 : len < .9 ? 2 : 3) + (hit.part === '尾' ? 1 : 0) + Math.floor(rig.dist / 12);   // 尾に掛かると手ごわく、遠投ほど回数が増える（12mごとに+1）
  rig.zw = clamp(.34 - len * .2, .09, .27); rig.speed = .6 + len * .65; rig.zc = .2 + Math.random() * .6;
  rig.trip = 0; rig.flash = 0; rig.rest = false;
  f.x = rig.x; f.z = rig.z; rig.sx = rig.x; rig.sz = rig.z; rollFlash();
  Snd.splash(1); splash(f.x, f.z, 16, 2.2); scare(f.x, f.z, 2.5); toast(`${hit.part}に掛かった！`);
  if (!thief && Math.random() < gullRisk(f.len)) startThief(f, 'fight', 0);
  $('meter').style.display = 'block'; drawMeter();
}
const redRate = len => clamp((len - .15) * .6, .1, .4);                    // 赤い光: レイメイと同じ（大きい魚ほど起きやすい・10〜40%）
const FLASH = .6;                                                           // 画面が赤く光る長さ(秒)。この間に押すとアウト
const showFlash = on => { $('redflash').style.display = on ? 'block' : 'none'; };
function rollFlash() {                                                      // 針の一往復ごとに抽選し、光る瞬間はその往復の中でばらばら
  rig.flashAt = Math.random() < redRate(rig.fish.len) ? .3 + Math.random() * 1.7 : -1;
}
function drawMeter() {
  $('pips').textContent = '●'.repeat(rig.hits) + '○'.repeat(rig.need - rig.hits);
  $('zone').style.left = ((rig.zc - rig.zw / 2) * 100) + '%'; $('zone').style.width = (rig.zw * 100) + '%'; $('needle').style.left = (rig.u * 100) + '%';
}
function fail() { const f = rig.fish; if (f) { f.flee = 3; f.fx = camera.position.x; f.fz = 0; toast('バレた… 逃げられた', '#cfe0ff'); } clearRig(); }
function land() {
  const f = rig.fish;
  const gold = 3 + Math.floor(Math.random() * 8);                          // おまけの金貨（fsCatch のリール竿と同じ）
  Snd.splash(1); Snd.coin(); splash(rig.x, rig.z, 30, 3.2);
  const bora = f.sp === 'bora', record = bora && f.len > inv.best;
  const caught = { entry: { sp: f.sp, len: f.len }, gold, best: inv.best };
  inv.gold += gold; inv.total++; if (bora) inv.best = Math.max(inv.best, f.len); inv.bag.push(caught.entry); if (inv.bag.length > 50) inv.bag.shift();
  toast(`${bora ? '' : '外道！ '}${fishName(f.sp, f.len)} ${cm(f.len)}cm を釣った！ 金貨+${gold}${record ? '　自己新！' : ''}`);
  const part = rig.part;
  trophy = { f, t: 0, part, from: f.m.position.clone(), turn: f.m.quaternion.clone(), eye: f.m.position.clone(), catch: caught };
  if (!thief && Math.random() < gullRisk(f.len) * .5) startThief(f, 'hand', .5);
  else if (!thief && Math.random() < KITE_HAND) startThief(f, 'hand', .7, 'kite');
  fish.splice(fish.indexOf(f), 1);
  clearRig(); save(); renderUI();
  buzz([150, 60, 150, 60, 300]);
}
let trophy = null;
// 大きい魚ほど大きくあばれる。ときどき勢いよく跳ねるように身をよじる(-1〜1 の揺れと、その強さ)
function thrash(R) {
  const w = heavy(R.f.len), rate = 1 - .45 * w;                             // 大きいほど、ゆっくり大きく
  const burst = Math.pow(Math.max(0, Math.sin(R.t * 4.6 + 1)), 3);          // 勢いづく間
  return { w, power: (.35 + 1.9 * w) * (1 + 1.1 * burst), a: Math.sin(R.t * 24 * rate), b: Math.sin(R.t * 9 * rate) };
}
// 釣った魚は、掛かった所に針が刺さったまま、竿先から糸で吊るして見せる。頭=頭が上、尾=尾が上、胴=横向き
const HANG = {                                                              // at: 針が刺さる所(体長に対する割合) / nose: 頭の向き / back: 背の向き
  '頭': { at: [0, .012, .47], nose: [0, 1, 0], back: [-1, 0, 0] },
  '尾': { at: [0, 0, -.34], nose: [0, -1, 0], back: [1, 0, 0] },
  '胴': { at: [0, .088, .02], nose: [1, 0, 0], back: [0, 1, 0] }
};
const catchHook = (() => {                                                  // 3本針。目(原点)が上、針先は下で上へ返る。大きさ 1
  const g = new THREE.Group(), steel = phong(0xe6edf2, 160);
  add(new THREE.TorusGeometry(.13, .035, 8, 18), steel, 0, 0, 0, g);
  add(cylg(.045, .045, .55, 8), steel, 0, -.4, 0, g);
  for (let k = 0; k < 3; k++) {
    const a = new THREE.Group(); a.rotation.y = k * 2.094 + .5; g.add(a);
    const path = new THREE.CatmullRomCurve3([V(0, -.55, 0), V(.03, -.88, 0), V(.2, -1.02, 0), V(.38, -.92, 0), V(.42, -.66, 0)]);
    add(new THREE.TubeGeometry(path, 20, .04, 7), steel, 0, 0, 0, a);
    add(new THREE.ConeGeometry(.055, .18, 7), steel, .422, -.58, 0, a);
  }
  g.visible = false; scene.add(g); return g;
})();
const catchLine = makeLine(16, 0xffffff, .95); catchLine.visible = false;
function endTrophy() {
  if (!trophy) return;
  freeFish(trophy.f.m); trophy = null;
}
function updateTrophy(dt) {
  catchHook.visible = catchLine.visible = !!trophy && !walking;
  if (trophy) trophy.f.m.visible = !walking;                               // 散策中は竿ごとしまう
  if (!trophy) return;
  const R = trophy, f = R.f, h = HANG[R.part] || HANG['胴']; R.t += dt;
  const k = ease(R.t / .7), d = Math.max(.72, f.len * (camera.aspect < 1 && R.part === '胴' ? 2.9 : 2.3)), size = clamp(f.len * .17, .042, .082);
  // 吊るす位置(画面に対して)と、ぶるぶる震える分
  const m = thrash(R);
  const shake = (Math.sin(R.t * 47) * .006 + Math.sin(R.t * 31) * .004) * m.power, swayX = Math.sin(R.t * 2.2) * .012 + m.b * .01 * m.power;
  // 重みで、竿先の真下へまっすぐ下がる(画面の上でも真下に見えるように、画面の向きに合わせる)
  const level = camera.quaternion;
  const tip = rod.userData.tip.getWorldPosition(V(0, 0, 0)), up = V(0, 1, 0).applyQuaternion(level), side = V(1, 0, 0).applyQuaternion(level);
  R.tip = R.tip ? R.tip.lerp(tip, 1 - Math.exp(-dt * 16)) : tip.clone();      // 竿先の細かな揺れは、少し遅れて伝わる
  const face = V(0, 0, -1).applyQuaternion(camera.quaternion), far = R.tip.clone().sub(camera.position).dot(face);
  // 魚は竿先と同じ奥行き。遠くなる分だけ(zoom)大きくして、よく見えるようにする
  let zoom = Math.max(1, far / d);
  const drop = (R.part === '胴' ? .24 : .13) * far + size * zoom * .8;       // 竿先から、針の刺さった所まで
  // 横向きに掛かった魚は、横を向いても岸と平行に近い向きのまま
  const along = new THREE.Quaternion().setFromAxisAngle(up, R.part === '胴' ? -camera.rotation.y * .8 : 0);
  const hang = R.tip.clone().addScaledVector(up, -drop + (Math.sin(R.t * 39) * .005 + m.a * .006) * m.power * zoom).addScaledVector(side, (swayX * d + shake) * zoom);
  // 真下や真横を向くと、その先は岸壁。中へ入らない所まで、見える位置は変えずに近づける
  // 魚のいちばん下が、目から見て岸壁のふちと手すりより海側になる所まで、竿を差し出す
  const long = f.len * zoom, wide = R.part === '胴' ? Math.abs(V(1, 0, 0).applyQuaternion(level).applyQuaternion(along).z) * .5 : .1;
  const low = hang.clone().addScaledVector(up, -long * (R.part === '胴' ? .22 : .92));
  const edge = Math.min(-.12, camera.position.z - .62 * (camera.position.y - low.y) - (camera.aspect < 1 ? .12 : .28)) - wide * long;
  reachOut += (clamp(reachOut + Math.max(low.z, hang.z) - edge, 0, 2) - reachOut) * (1 - Math.exp(-dt * 7));
  const ray = hang.clone().sub(camera.position), body = f.len * zoom * (R.part === '胴' ? .4 : .9);
  const near = camera.position.z + ray.z > -.12 - f.len * .2 * zoom ? clamp((camera.position.y - DECK - .2) / (body - ray.y), .25, 1) : 1;
  R.near = R.near ? R.near + (near - R.near) * Math.min(1, dt * 12) : near;
  zoom *= R.near; hang.copy(camera.position).addScaledVector(ray, R.near);
  const at = V(...h.at).multiplyScalar(f.len * zoom), Z = V(...h.nose), Y = V(...h.back), X = Y.clone().cross(Z);
  const pose = level.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)));
  const rock = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1).applyQuaternion(level), (m.a * .07 + m.b * .08) * m.power);
  const twist = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0).applyQuaternion(level), m.b * .22 * m.power);   // 身をひねる
  pose.premultiply(twist).premultiply(rock).premultiply(along);                                                  // 針を支点にして揺れる
  f.m.quaternion.copy(R.turn).slerp(pose, k); f.m.scale.setScalar(1 + (zoom - 1) * k);
  const to = hang.sub(at.clone().applyQuaternion(pose));
  f.m.position.lerpVectors(R.from, to, k); f.m.position.y += Math.sin(k * Math.PI) * .8;
  f.ph += dt * (34 - 16 * m.w); wiggle(f, Math.min(.2, .09 + .04 * m.power));                    // 曲げすぎると尾が折れて見える
  // 針は刺さった所に付いたまま。糸はその目から竿先へ
  const spot = at.multiplyScalar(f.m.scale.x / zoom).applyQuaternion(f.m.quaternion).add(f.m.position);
  catchHook.scale.setScalar(size * f.m.scale.x); catchHook.quaternion.copy(level).premultiply(rock);
  catchHook.position.copy(spot).addScaledVector(up.clone().applyQuaternion(rock), size * f.m.scale.x * .8);
  R.eye.copy(catchHook.position);
  const P = catchLine.geometry.attributes.position;
  for (let i = 0; i < 16; i++) {
    const q = i / 15, p = tip.clone().lerp(R.eye, q).addScaledVector(side, Math.sin(q * Math.PI) * Math.sin(R.t * 55) * .006);   // 張った糸が細かく震える
    P.setXYZ(i, p.x, p.y, p.z);
  }
  P.needsUpdate = true;
  if (R.t > KITE_IDLE && !thief && Math.random() < dt / 30) startThief(f, 'hand', 0, 'kite');   // 吊るしたまま油断していると、トビに狙われる(クリックで追い払える)
}

function updateRig(dt, t) {
  if (!rig) return;
  const s = rig; s.t += dt; s.cool -= dt;
  if (s.mode === 'fly') {
    const k = Math.min(1, s.t / .5);
    s.hooks.position.set(s.from.x + (s.x - s.from.x) * k, s.from.y * (1 - k) + Math.sin(k * Math.PI) * 1.4, s.from.z + (s.z - s.from.z) * k);
    s.end.copy(s.hooks.position);
    if (k >= 1) { s.mode = 'wait'; s.t = 0; Snd.splash(.6); splash(s.x, s.z, 8, 1.4); scare(s.x, s.z, .35); }
  } else if (s.mode === 'wait') {
    if (s.jerk > 0) {                                                     // シャクり: 針を手前へすばやく引く
      const k0 = ease(1 - s.jerk / JERK_MOVE); s.jerk -= dt; const step = ease(1 - s.jerk / JERK_MOVE) - k0;   // 加速してから減速する
      const u = pullDir(); s.x += u.x * JERK_DIST * step; s.z += u.z * JERK_DIST * step;
      s.y = Math.min(-.1, s.y + JERK_LIFT * step);                        // シャクると浮き上がる
      const hit = findSnag();
      if (hit) { s.jerk = 0; hookUp(hit); return; }
      if (s.jerk <= 0) scare(s.x, s.z, .35);
      if (pullDir().d < 2.2) { clearRig(); toast('仕掛けを回収した', '#cfe0ff'); return; }
    }
    else s.y = Math.max(BOTTOM, s.y - SINK * dt);
    const h = s.hooks;
    h.position.set(s.x, s.y, s.z);
    s.end.set(s.x, 0, s.z);                                               // 糸が水に入る点
    if ((s.ripple -= dt) <= 0) { s.ripple = s.jerk > 0 ? .1 : .9; const e = s.entry || s; splash(e.x, e.z, 0, 0); }   // ウキの代わりの目印になる波紋
  } else {                                                                // ファイト中
    const p = Math.min(1, s.hits / s.need * .75 + s.t * .05), k = Math.min(1, dt * 2);   // 合わせるたび、時間がたつほど手前に寄る
    s.x += (s.sx + (camera.position.x - s.sx) * p - s.x) * k;
    if (s.sz < -3) s.z += (s.sz + (-3 - s.sz) * p - s.z) * k;
    const f = s.fish, run = Math.sin(t * 2.1) * .7 + Math.sin(t * 5.3) * .25, u = pullDir();
    f.x = s.x; f.z = s.z;                                                 // 逃げられたときは、その場から逃げる
    const x = s.x + u.z * run, z = s.z - u.x * run;
    f.ph += dt * 24; f.m.position.set(x, -.16 + Math.sin(t * 9) * .1, z);
    f.m.rotation.set(Math.sin(t * 7) * .25, Math.atan2(-u.x, -u.z) + Math.sin(t * 6) * .6, Math.sin(t * 11) * .5, 'YXZ'); wiggle(f, .22);
    if (Math.random() < dt * 5) splash(x, z, 5, 1.6);
    if ((s.buzzT = (s.buzzT || 0) - dt) <= 0) { s.buzzT = .28; const ms = Math.round(30 + 90 * heavy(f.len)); buzz([ms, 40, ms]); }   // 引いている間のぶるぶる
    s.hooks.position.copy(f.m.position); s.end.set(x, 0, z);
    s.u += s.dir * s.speed * dt; if (s.u > 1) { s.u = 2 - s.u; s.dir = -1; } else if (s.u < 0) { s.u = -s.u; s.dir = 1; }
    if (s.flash > 0) s.flash -= dt;
    s.trip += s.speed * dt;
    if (s.flashAt >= 0 && s.trip >= s.flashAt) { s.flash = FLASH; s.flashAt = -1; s.rest = true; }
    if (s.trip >= 2) { s.trip -= 2; if (s.rest) { s.rest = false; s.flashAt = -1; } else rollFlash(); }     // 光った次の一往復は休む
    showFlash(s.flash > 0);
    if (s.t > 6 + s.need * 2) { fail(); return; }
    drawMeter();
  }
  // 糸: 竿の先 → 水面 → 針。どちらもまっすぐで、水に入る所だけ屈折で少し折れて見える
  bendRod(dt);                                                             // 針の位置が決まってから曲げる
  const a = rod.userData.tip.getWorldPosition(V(0, 0, 0)), h = s.hooks.position;
  const P = s.line.geometry.attributes.position, wait = s.mode === 'wait';
  const aim = wait ? (p => V(p.x, s.y * LOOK_DEPTH, p.z))(hookPoints()[1]) : h.clone();   // 水中の糸が向かう所(待ちは、まん中の針)
  let entry = null;
  if (aim.y < 0) {                                                        // まっすぐ結んだ場合より少し手前で水に入る → 水中は少し浅い角度になる
    const k = a.y / (a.y - aim.y) * (1 - REFRACT);
    entry = V(a.x + (aim.x - a.x) * k, 0, a.z + (aim.z - a.z) * k);
  }
  let end = h;
  if (wait && entry) {                                                    // 針は水中の糸の直線上に並べる
    const dir = aim.clone().sub(entry).normalize();
    const gap = clamp(s.dist * .13, .7, 2);                                  // 見た目の針の間隔。遠いほど広げて3本を見分けられるようにする
    s.hooks.children.forEach((c, i) => { c.position.z = -i * gap / 1.3; });     // 掛かりの判定は HOOK_GAP のまま
    s.hooks.position.copy(entry).addScaledVector(dir, Math.max(.1, aim.distanceTo(entry) - gap));
    s.hooks.quaternion.setFromUnitVectors(V(0, 0, -1), dir);
    end = s.hooks.position.clone().addScaledVector(dir, gap * (HOOKS - 1));
  }
  const bend1 = entry || a.clone().lerp(end, .5), buzzing = s.mode === 'fight' ? Math.sin(t * 55) * .014 : 0;
  // たわみ: 長いほど大きい。シャクる時・竿が曲がる時・ファイト中は張る
  const taut = s.mode === 'fight' ? .9 : s.jerk > 0 ? .85 : clamp(bend / .25, 0, .8);
  const sag = Math.min(a.y * .2, a.distanceTo(bend1) * .025) * (1 - taut);
  for (let i = 0; i < 14; i++) {                                            // 0〜7: 水面まで / 7〜13: 水面から針まで
    const p = i <= 7 ? a.clone().lerp(bend1, i / 7) : bend1.clone().lerp(end, (i - 7) / 6);
    const w = i <= 7 ? Math.sin(i / 7 * Math.PI) * buzzing : 0, k = i / 7;
    P.setXYZ(i, p.x + w, p.y - w * .4 - (i <= 7 ? 4 * k * (1 - k) * sag : 0), p.z);   // 水面より上は自重で少し垂れる(懸垂線に近い放物線)
  }
  s.entry = entry && { x: entry.x, z: entry.z };                             // 糸が水に入る所
  P.needsUpdate = true;
}

// ---------------- 層（タナ）の表示 ----------------
const layerName = d => d < 1 ? '表層' : d < 2.5 ? '中層' : '底層';
const shown = {};
const put1 = (key, v, set) => { if (shown[key] !== v) { shown[key] = v; set(v); } };   // 画面の文字や位置は、変わった時だけ書き換える
function drawLayers() {                                                    // 仕掛けの深さと、まわり2mの魚影
  const pct = y => clamp(-y / -BOTTOM, 0, 1) * 100;
  const on = rig && rig.mode === 'wait';
  put1('hook', on ? pct(rig.y).toFixed(1) + '%' : '', v => { $('hookmark').style.display = v ? 'block' : 'none'; if (v) $('hookmark').style.top = v; });
  put1('depth', on ? `${layerName(-rig.y)} ${(-rig.y).toFixed(1)}m${rig.y <= BOTTOM ? '（着底）' : ''}` : '—', v => { $('depth').textContent = v; });
  put1('marks', !on ? '' : fish.filter(f => Math.hypot(f.x - rig.x, f.z - rig.z) < 2).map(f =>
    `<i style="top:${pct(f.y).toFixed(0)}%;left:${clamp(50 + (f.x - rig.x) * 22, 6, 94).toFixed(0)}%"></i>`).join(''), v => { $('marks').innerHTML = v; });
}

// 左上のステータス: タップ(クリック)で場所の名前だけに折りたたみ、もう一度で開く。次に遊ぶ時も同じ形にする
{
  const KEY = 'snag-hud', fold = on => document.body.classList.toggle('hudfold', on);
  try { fold(localStorage.getItem(KEY) === 'fold'); } catch (e) { /* 保存できない環境では開いた形から始める */ }
  $('hud').addEventListener('click', () => { const on = fold(!document.body.classList.contains('hudfold')); try { localStorage.setItem(KEY, on ? 'fold' : 'open'); } catch (e) { /* 同上 */ } });
}
// 画面が低い時も、タナと下の説明が重ならないようにする(スマホは index.html の body.touch の配置)
function fitHud() {
  if (document.body.classList.contains('touch')) return;
  const hud = $('hud'), layers = $('layers'), help = $('help'), col = $('column');
  help.style.left = '12px'; help.style.maxWidth = Math.max(220, innerWidth - 250) + 'px';   // 右下のボタンも避ける
  if (layers.style.display === 'none') return;
  const top = hud.offsetTop + hud.offsetHeight + 6; layers.style.top = top + 'px';
  const extra = layers.offsetHeight - col.offsetHeight + 24;              // 見出し・深さの文字(2行になる分も)
  let room = help.offsetTop - top - extra;
  if (room < 90) {                                                        // 縦に入らなければ、説明をタナの右へ
    const x = layers.offsetLeft + layers.offsetWidth + 8;
    help.style.left = x + 'px'; help.style.maxWidth = Math.max(180, innerWidth - x - 230) + 'px';
    room = innerHeight - 12 - top - extra;
  }
  col.style.height = clamp(room, 40, 190) + 'px';
}
addEventListener('resize', fitHud);
if (window.ResizeObserver) { const o = new ResizeObserver(() => requestAnimationFrame(fitHud)); o.observe($('hud')); o.observe($('help')); }

// ---------------- 操作 ----------------
let walking = false, scareMul = 1;
let playing = false, yaw = 0, pitch = -.38, px = 0, drag = null;
const keys = {}, ray = new THREE.Raycaster();
const CHARGE = 1.4, MIN_CAST = 3;                                          // 長押し CHARGE 秒で最大の飛距離
let charge = null;
function aim(cx, cy, power) {                                              // 方向はカーソル、距離は長押しの長さ
  camera.updateMatrixWorld();
  ray.setFromCamera({ x: cx / innerWidth * 2 - 1, y: 1 - cy / innerHeight * 2 }, camera);
  const r = ray.ray.direction, h = Math.hypot(r.x, r.z); if (h < .05) return null;
  const dz = r.z / h; if (dz > -.25) return null;                          // 真横や陸側には投げない
  const d = MIN_CAST + (REACH - MIN_CAST) * clamp(power, 0, 1);
  return { x: camera.position.x + r.x / h * d, z: .6 + dz * d };
}
const power = () => charge ? clamp((T - charge.t) / CHARGE, 0, 1) : 0;
function drawPower() {
  put1('power', !!charge, v => { $('power').style.display = v ? 'block' : 'none'; });
  if (!charge) return;
  const p = power(); $('fill').style.width = (p * 100) + '%'; $('dist').textContent = `${Math.round(MIN_CAST + (REACH - MIN_CAST) * p)}m`;
}
function startCharge(cx, cy) { if (playing && !walking && !rig && !(trophy && trophy.t < .7)) charge = { x: cx, y: cy, t: T }; }
function endCharge() {
  if (!charge) return;
  const p = aim(charge.x, charge.y, power()); charge = null; drawPower();
  if (p && !rig) cast(p.x, p.z);
}
function click() {
  if (!playing || !rig || trophy && trophy.t < .7) return;
  if (rig.mode === 'fight') {
    if (rig.t < .5) return;                                                 // 掛かった直後の押しすぎはアウトにしない
    if (rig.flash > 0) { fail(); return; }                                  // 赤く光っている間に押すとアウト
    if (Math.abs(rig.u - rig.zc) > rig.zw / 2 + .008) { fail(); return; }
    rig.hits++; jerkRod();
    if (rig.hits >= rig.need) land(); else { Snd.splash(.6); rig.zc = .15 + Math.random() * .7; drawMeter(); }
  } else if (rig.mode === 'wait' && rig.cool <= 0) { rig.jerk = JERK_MOVE; rig.cool = .6; jerkRod(); Snd.swing(); }
}
function retrieve() { if (rig && rig.mode === 'wait') clearRig(); }
const el = renderer.domElement;
el.addEventListener('contextmenu', e => { e.preventDefault(); retrieve(); });
el.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  if (thief && thief.mode === 'hand' && thief.t >= 0) { shooThief(); return; }
  drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  el.setPointerCapture(e.pointerId);
  if (rig && rig.mode === 'fight' && e.pointerType !== 'mouse') { click(); drag = null; }   // 指の合わせは押した瞬間(PCはスペースキー)
  else startCharge(e.clientX, e.clientY);
});
el.addEventListener('pointermove', e => {
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (e.pointerType === 'touch' ? 14 : 6)) drag.moved = true;   // 指は少し揺れる
  if (drag.moved) { charge = null; drawPower(); yaw += (e.clientX - drag.x) * .004; if (!walking) yaw = clamp(yaw, -1.35, 1.35); pitch = clamp(pitch + (e.clientY - drag.y) * .004, walking ? -1.35 : -1.1, walking ? 1.35 : .7); }
  drag.x = e.clientX; drag.y = e.clientY;
});
el.addEventListener('pointerup', e => {
  if (drag && !drag.moved) { if (charge) endCharge(); else if (e.pointerType !== 'mouse') click(); }   // マウスのシャクりはスペースキー
  drag = null;
});
el.addEventListener('pointercancel', () => { drag = null; charge = null; drawPower(); });
addEventListener('keydown', e => {
  keys[e.code] = true; if (e.code === 'KeyE') retrieve();
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && rig && (rig.mode === 'wait' || rig.mode === 'fight')) click(); }   // シャクる・引き上げる
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });   // 押したまま別の窓へ移ると keyup が届かず、戻った時に歩き続けるので
// 操作の説明(PC): 出してから少したつと下に隠れる。クリックで出し入れする
const HELP_SHOW = 12000;
let helpTimer = 0;
function showHelp(open) {
  const h = $('help'); clearTimeout(helpTimer);
  h.dataset.tab = window.gameLang === 'en' ? '▲ Controls' : '▲ 操作の説明';
  h.classList.toggle('folded', !open);
  if (open) helpTimer = setTimeout(() => showHelp(false), HELP_SHOW);
}
$('help').addEventListener('click', () => showHelp($('help').classList.contains('folded')));
new MutationObserver(() => { if (playing) showHelp(true); }).observe($('help'), { childList: true });   // 散策などで中身が変わったら、もう一度見せる
$('start').onclick = () => { $('title').style.display = 'none'; playing = true; Snd.init(); showHelp(true); };

// ---------------- 毎コマ ----------------
let last = performance.now(), T = 0, waveT = 0, gullT = 2;
function step(dt) {
  T += dt;
  const move = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  if (walking) walkStep(dt);
  else {
    if (move && !(rig && rig.mode === 'fight')) px = clamp(px + move * 2.4 * dt, -12, 12);
    if (trophy && camera.aspect < 1) yaw += (clamp(yaw, -1.1, 1.1) - yaw) * Math.min(1, dt * 8);   // 縦長の画面では、吊るした魚が画面から出ない所まで
    camera.position.set(px, EYE, .9); camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld();
  }
  if (!trail || trail.near) updatePets(dt); walkUI(); updateClock(dt); updateEvents(dt);                 // 道を走る間は、釣り場の鳥や猫は動かさない(林道で鳴き声もしない)
  moveRod(dt);
  updateFish(dt); updateRig(dt, T); if (!rig) bendRod(dt); updateTrophy(dt); updateThief(dt); updateSplash(dt); shoal(); drawPower(); drawLayers();
  if (playing) updateFever(dt);
  if (playing && !inWoods() && (waveT -= dt) <= 0) { waveT = rnd(2.5, 4.5); Snd.wave(); }
  if (playing && !inWoods() && (gullT -= dt) <= 0) {                                     // 鳴いた向き（左右）は飛んでいるカモメに合わせる
    gullT = rnd(4, 10);
    const b = gulls[Math.floor(Math.random() * gulls.length)].g.position, dx = b.x - px, dz = b.z - .9, d = Math.hypot(dx, dz) || 1;
    Snd.gull(clamp((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, -1, 1), clamp(2.5 / d, .05, .16));
  }
  waterMat.uniforms.time.value = sky.material.uniforms.time.value = T;
  for (const b of bobbing) { const k = b.calm || 1; b.g.position.y = Math.sin(T * 1.25 + b.ph) * .15 * k; b.g.rotation.z = Math.sin(T * .95 + b.ph) * .09 * k; b.g.rotation.x = Math.sin(T * 1.45 + b.ph * 1.7) * .045 * k; }
  moorShips();                                                             // 船の揺れに合わせて綱も動く
  for (const g of gulls) {
    g.a += g.sp * dt; g.g.position.set(Math.cos(g.a) * g.r, g.h, g.cz + Math.sin(g.a) * g.r * .6);
    g.g.rotation.y = Math.atan2(-Math.sin(g.a), Math.cos(g.a) * .6);
    g.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(T * 5 + g.r) * .35; });
  }
  if (toastT > 0 && (toastT -= dt) <= 0) $('msg').style.opacity = 0;
}
function loop(now) {
  const dt = clamp((now - last) / 1000, 0, .05); last = now;               // 最初のコマは時刻が前後することがある
  requestAnimationFrame(loop);                                             // 途中で失敗しても次のコマは続ける
  step(dt); drawWorld(); tuneQuality(now);
}
holdRod(); renderUI();                                                     // 毎コマの開始は、全部の部品を読み込んだ後（events.js の最後）
