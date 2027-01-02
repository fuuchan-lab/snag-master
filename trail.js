// 森の道: 陸続きの場所どうしの間は、電動の立ち乗り二輪(セグウェイ型)で森の林道を走って行く。考え方は渡しのボートと同じで、速さは 停止〜全速、後進で戻れる。
// ニホンジカの親子や群れ、キツネ、ウサギ、イノシシの親子が現れ、道を横切る。クマが道をふさぐ時は、魚籠の魚を投げると、くわえて森へ帰る
'use strict';
const TRAIL_LEN = 640, TRAIL_SPEED = [12, 7.5, 3.5, 0, -3], CHUNK = 40;
let trail = null, trailTrips = 0;
const woodland = new THREE.Scene();
woodland.fog = new THREE.Fog(0xb7cbb0, 22, 165);
const wHemi = new THREE.HemisphereLight(0xe4f2ff, 0x46562f, .8), wSun = new THREE.DirectionalLight(0xfff1d8, .8), wLamp = new THREE.SpotLight(0xfff3d6, 0, 66, .52, .75, .8), wNear = new THREE.PointLight(0xfff0cf, 0, 9, 1.6);   // 前照灯と、足元へこぼれる光
wSun.position.set(-40, 80, 30); woodland.add(wHemi, wSun, wLamp, wLamp.target, wNear);
// 釣り場と道は、別々に作った景色をぴったり並べて、同じ画面に重ねて描く(暗転なしで走り続けられる)。空と海と釣り場が先、道が後
const woodCam = new THREE.PerspectiveCamera();
const inWoods = () => !!(trail && trail.road && !trail.road.coast && trail.s > -5 && trail.s < TRAIL_LEN + 5);
let frameNo = 0, tended = null;
function drawWorld() {
  const roam = trail || ride; sky.position.set(roam ? camera.position.x : 0, 0, roam ? camera.position.z : 0); if (trail || water.userData.moved) { water.position.x = sky.position.x; water.userData.moved = !!trail; }   // 空と海は、どこまで走っても続く
  renderer.render(scene, camera);
  const deep = trail ? Math.min(trail.s, TRAIL_LEN - trail.s) : 0; scenery[inv.point].visible = !(inWoods() && deep > 130);   // 森の奥からは、釣り場の景色は見えない
  if (frameNo++ % 6 === 0 || tended !== scenery[inv.point]) { tended = scenery[inv.point]; harbor.tend(tended, camera.position); if (trail) harbor.tend(trail.road.G, woodCam.position); }
  if (trail && trail.road) { renderer.autoClear = false; renderer.render(woodland, woodCam); renderer.autoClear = true; }
}
const easeRoad = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, rim = (s, d) => easeRoad(Math.min(s, TRAIL_LEN - s) / d);   // rim: 道の両端で 0、d m 入ると 1。端の地形をなだらかに釣り場へつなぐ
const LIFT = .3;                                                            // 林道の地面を、釣り場の地面より少し高くして重ねる

// 道のでこぼこ: わだちはへこみ、中央は盛り上がり、全体が波打つ。わだちは左右に少しくねる。揺れや、生き物の足元の高さにも使う
const roadWander = s => Math.sin(s * .31) * .11 + Math.sin(s * .87 + 1) * .06;
const roadBump = (s, w) => {
  const e = clamp((2.5 - Math.abs(w)) / .7, 0, 1); if (!e) return -(LIFT - .05) * (1 - rim(s, 9)); const v = w + roadWander(s), a = (Math.abs(v) - .9) / .3, b = v / .42;
  return e * rim(s, 9) * (.045 * Math.exp(-b * b) - .06 * Math.exp(-a * a) + .024 * Math.sin(s * .63 + v * 1.1) + .02 * Math.sin(s * 1.9 + v * 2.3 + 1) * Math.sin(s * .17) + .013 * Math.sin(s * 3.7 - v * 3.1)) - (LIFT - .05) * (1 - rim(s, 9));
};
// 「動物が飛び出すおそれあり」の黄色い標識。走って来る人に見えるように、左の路肩に道の両側から立てる
function deerSigns(G, at, ground, list, w) {
  const face = lam(0xffffff, { map: canvasTex(256, 256, c => {
    const INK = '#15171a', frame = (q, r) => { c.beginPath(); c.moveTo(q + r, q); c.arcTo(256 - q, q, 256 - q, 256 - q, r); c.arcTo(256 - q, 256 - q, q, 256 - q, r); c.arcTo(q, 256 - q, q, q, r); c.arcTo(q, q, 256 - q, q, r); c.closePath(); };
    c.fillStyle = '#f5c013'; c.fillRect(0, 0, 256, 256); c.strokeStyle = INK; c.lineWidth = 8; frame(17, 16); c.stroke();
    c.translate(128, 128); c.rotate(Math.PI / 4); c.scale(1.03, 1.03); c.translate(-5, 9); c.fillStyle = INK;   // 板は45度回して付けるので、絵は逆に回しておく
    const blob = p => { const n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; c.beginPath(); c.moveTo(...mid(p[n - 1], p[0])); for (let i = 0; i < n; i++) c.quadraticCurveTo(...p[i], ...mid(p[i], p[(i + 1) % n])); c.closePath(); c.fill(); };
    const limb = (p, w) => { for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], l = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / l, ny = (x1 - x0) / l, a = w[i - 1] / 2, b = w[i] / 2;
      c.beginPath(); c.moveTo(x0 + nx * a, y0 + ny * a); c.lineTo(x1 + nx * b, y1 + ny * b); c.lineTo(x1 - nx * b, y1 - ny * b); c.lineTo(x0 - nx * a, y0 - ny * a); c.fill(); for (const [x, y, r] of [[x0, y0, a], [x1, y1, b]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } } };
    blob([[-43, 8], [-46, 24], [-34, 34], [-14, 24], [8, 16], [30, 12], [42, -6], [38, -24], [20, -20], [2, -8], [-22, 0]]);              // 右上へ伸び上がる胴
    blob([[14, -14], [20, -34], [23, -62], [32, -70], [42, -58], [42, -36], [44, -10], [28, 2]]);                                          // 首
    blob([[22, -70], [32, -78], [42, -72], [56, -68], [58, -61], [46, -56], [32, -54]]); blob([[28, -68], [14, -74], [13, -80], [30, -76]]);   // 頭と耳
    limb([[32, -6], [56, -16], [62, -10], [55, 14]], [18, 9, 8, 5]); limb([[30, 0], [50, -5], [54, 2], [45, 20]], [16, 9, 8, 5]);          // 折りたたんだ前あし
    limb([[-32, 20], [-38, 44], [-50, 62], [-52, 86]], [28, 15, 9, 6]); limb([[-24, 18], [-28, 44], [-42, 62], [-43, 82]], [26, 13, 8, 5]);   // 後ろへ伸びきった後ろあし
    limb([[-41, 8], [-52, 4], [-54, -5]], [9, 7, 4]);                                                                                      // 尾
    limb([[32, -74], [27, -90], [34, -112]], [6, 5, 3]); limb([[27, -90], [16, -102]], [4, 3]); limb([[30, -98], [22, -112]], [4, 3]);       // 角
    limb([[36, -74], [42, -92], [48, -110]], [6, 5, 3]); limb([[42, -92], [54, -99]], [4, 3]); limb([[40, -88], [42, -114]], [4, 2]);
  }, 1, 1) }), back = lam(0x9a9fa2), pipe = lam(0xd9dad6);
  const words = lam(0xffffff, { map: canvasTex(512, 300, c => { c.fillStyle = '#f6f6f2'; c.fillRect(0, 0, 512, 300); c.strokeStyle = '#c9cbc8'; c.lineWidth = 6; c.strokeRect(5, 5, 502, 290); c.textAlign = 'center'; c.textBaseline = 'middle';
    const font = s => `900 ${s}px "Hiragino Maru Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif`; c.fillStyle = '#1f4fae'; c.font = font(76); c.fillText('鹿の飛び出し', 256, 92, 470); c.fillStyle = '#cf2b28'; c.font = font(118); c.fillText('注 意', 256, 210, 400); }, 1, 1) });
  words.emissive = new THREE.Color(0x404040); words.emissiveMap = words.map;
  face.emissive = new THREE.Color(0x4a4a4a); face.emissiveMap = face.map;                                         // 反射材なので、暗くても見える
  for (const [s, way] of list) {                                            // way: 1 なら s が増える向きに走る人、-1 なら逆向きの人に見せる
    const u = way * -w, p = at(s, u, ground(s, u)), g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = Math.atan2(-p.tx, -p.tz) + (way < 0 ? Math.PI : 0) + .06;
    const pole = new THREE.Mesh(cylg(.032, .032, 2.9, 12), pipe); pole.position.y = 1.3; const cap = new THREE.Mesh(new THREE.SphereGeometry(.034, 10, 6), pipe); cap.position.y = 2.76;
    const plate = new THREE.Mesh(box(.62, .62, .018), [back, back, back, back, face, back]); plate.position.set(0, 2.28, .045); plate.rotation.z = Math.PI / 4;
    const note = new THREE.Mesh(box(.62, .364, .018), [back, back, back, back, words, back]); note.position.set(0, 1.63, .045); g.add(pole, cap, plate, note); G.add(g);
  }
}
const roads = {}, trailKit = (() => {
  const leafTex = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(3, 32); c.quadraticCurveTo(24, 4, 61, 32); c.quadraticCurveTo(24, 60, 3, 32); c.fill(); c.strokeStyle = '#c9d6b0'; c.lineWidth = 2; c.beginPath(); c.moveTo(3, 32); c.lineTo(58, 32); for (let x = 14; x < 50; x += 9) { c.moveTo(x, 32); c.lineTo(x + 8, 19); c.moveTo(x, 32); c.lineTo(x + 8, 45); } c.stroke(); }, 1, 1);
  const quads = list => {                                                    // list: [中心, 横の半分, 縦の半分, 法線] の板を一つの形に
    const pos = [], nor = [], uv = [], idx = [];
    for (const [c, a, b, n] of list) { const o = pos.length / 3; for (const [i, j, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { pos.push(c.x + a.x * i + b.x * j, c.y + a.y * i + b.y * j, c.z + a.z * i + b.z * j); nor.push(n.x, n.y, n.z); uv.push(u, v); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  };
  const dirv = () => V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
  // 葉の茂み: 半径1の球の中に、小さな葉を散らしたもの
  const puff = quads(Array.from({ length: 90 }, () => { const p = dirv().multiplyScalar(Math.pow(Math.random(), .4)), a = dirv(), b = dirv().cross(a).normalize(), n = p.clone().normalize().add(V(0, .9, 0)).normalize(); return [p, a.multiplyScalar(.19), b.multiplyScalar(.12), n]; }));
  // シダ: 根元から弓なりに開く葉
  const fern = (() => {
    const list = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + rnd(-.3, .3), dx = Math.cos(a), dz = Math.sin(a), L = rnd(.7, 1.1); for (let i = 1; i < 10; i++) { const t = i / 10, c = V(dx * t * L, Math.sin(t * 2.3) * .6, dz * t * L), w = .17 * (1 - t * .8); for (const s of [-1, 1]) list.push([c.clone().add(V(-dz * s * w * .8, 0, dx * s * w * .8)), V(-dz * s, -.15, dx * s).normalize().multiplyScalar(w), V(dx, .2, dz).normalize().multiplyScalar(.045), V(dx * .3, 1, dz * .3).normalize()]); } }
    return quads(list);
  })();
  // フキ: 長い茎の先の大きな丸い葉
  const fukiTex = canvasTex(128, 128, c => { c.clearRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 5.9 + .19, r = 60 + Math.sin(i * 2.7) * 3; c.lineTo(64 + Math.sin(a) * r, 64 + Math.cos(a) * r); } c.lineTo(64, 66); c.fill(); c.strokeStyle = '#d3e0bd'; c.lineWidth = 2.5; for (let i = 0; i < 11; i++) { const a = .5 + i * .52; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * 55, 64 + Math.cos(a) * 55); c.stroke(); } }, 1, 1);
  const fuki = quads(Array.from({ length: 6 }, (_, i) => { const a = i * 2.4, r = .12 + i * .07, y = rnd(.35, .75), s = rnd(.18, .34), n = V(Math.cos(a) * .25, 1, Math.sin(a) * .25).normalize(), u = V(1, 0, 0).cross(n).normalize(); return [V(Math.cos(a) * r, y, Math.sin(a) * r), u.clone().multiplyScalar(s), u.clone().cross(n).multiplyScalar(s), n]; }));
  const lamb = (map, color) => {                                             // 葉は裏から見ても、表と同じ明るさにする
    const m = new THREE.MeshLambertMaterial({ map, color, side: THREE.DoubleSide, alphaTest: .5, emissive: 0x0d1807 });
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace(/gl_FrontFacing/g, 'true'); }; m.customProgramCacheKey = () => 'leafboth'; return m;
  };
  const birchBark = canvasTex(64, 256, c => { c.fillStyle = '#e7e5dc'; c.fillRect(0, 0, 64, 256); for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(40,38,34,${rnd(.25, .85)})`; c.fillRect(rnd(0, 64), rnd(0, 256), rnd(4, 22), rnd(.8, 3.5)); } }, 1, 2);
  // 奥の森の壁: 重なる梢を描いた絵(上の縁は透ける)
  const wall = canvasTex(1024, 256, c => {
    c.clearRect(0, 0, 1024, 256); c.fillStyle = '#1d3318'; c.fillRect(0, 110, 1024, 146);
    for (let i = 0; i < 5200; i++) { const x = rnd(0, 1024), top = 55 + Math.sin(x * .031) * 22 + Math.sin(x * .093) * 16, y = rnd(top, 256), k = (y - 40) / 216, g = rnd(-14, 14); c.fillStyle = `rgb(${82 - 52 * k + g},${122 - 68 * k + g},${55 - 30 * k + g})`; for (const o of [-1024, 0, 1024]) { c.beginPath(); c.ellipse(x + o, y, rnd(4, 12), rnd(3, 8), rnd(0, 3), 0, 7); c.fill(); } }
    for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(190,180,160,.5)'; c.fillRect(rnd(0, 1024), rnd(150, 200), rnd(1.5, 3.5), 90); }
  }, 1, 1);
  const mountain = canvasTex(2048, 384, c => {
    c.clearRect(0, 0, 2048, 384);
    for (const [base, amp, R, G, B, size] of [[120, 78, 128, 158, 158, 5], [205, 62, 92, 132, 104, 7], [285, 40, 66, 108, 62, 10]]) {
      const top = x => base - amp * (.55 * Math.sin(x * 6.2832 / 2048 * 2 + base) + .3 * Math.sin(x * 6.2832 / 2048 * 5 + base * 2) + .15 * Math.sin(x * 6.2832 / 2048 * 9 + base));
      c.fillStyle = `rgb(${R * .8 | 0},${G * .8 | 0},${B * .8 | 0})`; c.beginPath(); c.moveTo(0, 384); for (let x = 0; x <= 2048; x += 8) c.lineTo(x, top(x)); c.lineTo(2048, 384); c.fill();
      for (let d = 0; d < 110; d += size * .75) for (let x = rnd(0, size); x < 2048; x += size * rnd(.8, 1.3)) { const k = rnd(.78, 1.12), y = top(x) + d + rnd(-2, 2); for (const [q, s] of [[.78, 1], [1.05, .62]]) { c.fillStyle = `rgb(${R * k * q | 0},${G * k * q | 0},${B * k * q | 0})`; c.beginPath(); c.arc(x - (s < 1 ? size * .2 : 0), y - (s < 1 ? size * .25 : 0), size * s * .8, 0, 7); c.fill(); } }
    }
  }, 1, 1);
  const ground = canvasTex(256, 256, c => { c.fillStyle = '#42552a'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 5000; i++) { c.fillStyle = ['#50692f', '#35461f', '#5d7638', '#5a4e30', '#473d27'][i % 5]; c.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 4), rnd(1, 5)); } }, 1, 1);
  // 道: 2本の砂利のわだちと、中央と路肩の草。横 = 道幅 4.6m
  const road = canvasTex(256, 512, c => {
    c.fillStyle = '#566d33'; c.fillRect(0, 0, 256, 512);
    const dots = (n, x0, x1, cols, s0, s1) => { for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; const x = rnd(x0, x1), y = rnd(0, 512), s = rnd(s0, s1); for (const o of [-512, 0, 512]) c.fillRect(x, y + o, s, s * rnd(.6, 1.5)); } };
    dots(2600, 0, 256, ['#657f3b', '#455a28', '#728a46'], 1, 3);
    for (const x of [78, 178]) { const g = c.createLinearGradient(x - 36, 0, x + 36, 0); g.addColorStop(0, 'rgba(146,130,100,0)'); g.addColorStop(.28, '#948466'); g.addColorStop(.72, '#948466'); g.addColorStop(1, 'rgba(146,130,100,0)'); c.fillStyle = g; c.fillRect(x - 36, 0, 72, 512); dots(3200, x - 24, x + 22, ['#9d927a', '#7a6f5a', '#8f8369', '#aea48d', '#6d6350'], .8, 2.6); }
    for (let i = 0; i < 60; i++) { const x = rnd(46, 210), y = rnd(0, 512), a = rnd(8, 30); for (const o of [-512, 0, 512]) { const q = c.createRadialGradient(x, y + o, 1, x, y + o, a), k = i % 3 ? '60,48,30' : '190,180,150'; q.addColorStop(0, `rgba(${k},.26)`); q.addColorStop(1, `rgba(${k},0)`); c.fillStyle = q; c.fillRect(x - a, y + o - a, a * 2, a * 2); } }   // 湿った所と、乾いた所のむら
    for (let i = 0; i < 260; i++) { const x = (i % 2 ? 78 : 178) + rnd(-34, 34), y = rnd(6, 506), a = rnd(1.5, 4.2); c.fillStyle = 'rgba(50,42,30,.55)'; c.beginPath(); c.ellipse(x + .8, y + 1.2, a, a * .8, 0, 0, 7); c.fill(); c.fillStyle = ['#a59c87', '#87806f', '#b8b09c'][i % 3]; c.beginPath(); c.ellipse(x, y, a, a * .75, 0, 0, 7); c.fill(); }   // 石
    dots(380, 108, 148, ['#6c8740', '#536c2e'], 1.5, 3.5);
  }, 1, 1);
  // 茂みの絵: 草の葉、シダ、広い葉が重なった一株(上の縁は透ける)。道の両わきに何枚も重ねて立てる
  const brush = canvasTex(512, 256, c => {
    c.clearRect(0, 0, 512, 256); const top = x => 256 - Math.pow(Math.sin(clamp(x / 512, .01, .99) * Math.PI), .55) * (150 + Math.sin(x * .05) * 26 + Math.sin(x * .021) * 30);
    for (let i = 0; i < 1500; i++) { const x = rnd(6, 506), h = 256 - top(x), d = Math.pow(Math.random(), .7), y = 256 - h * d, k = .42 + .58 * d, g = rnd(-16, 16); c.fillStyle = `rgb(${(104 + g) * k},${(142 + g) * k},${(56 + g * .6) * k})`; c.save(); c.translate(x, y); c.rotate(rnd(-1.2, 1.2)); c.beginPath(); c.moveTo(0, 12); c.quadraticCurveTo(-9, 0, 0, -13); c.quadraticCurveTo(9, 0, 0, 12); c.fill(); c.restore(); }
    for (let i = 0; i < 190; i++) { const x = rnd(20, 492), h = (256 - top(x)) * rnd(.6, 1.18), b = rnd(-26, 26), k = rnd(.7, 1.05); c.strokeStyle = `rgb(${126 * k},${160 * k},${70 * k})`; c.lineWidth = rnd(1.6, 3.6); c.beginPath(); c.moveTo(x, 256); c.quadraticCurveTo(x, 256 - h * .7, x + b, 256 - h); c.stroke(); }
    for (let i = 0; i < 9; i++) { const x = rnd(70, 440), y = rnd(top(x) + 25, 225), a = rnd(-.9, .9); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = `rgb(${rnd(84, 110)},${rnd(132, 156)},52)`; for (let j = 0; j < 15; j++) for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * (15 - j) * .9, -j * 5, (15 - j) * 1.1 + 1, 2.3, s * -.35, 0, 7); c.fill(); } c.restore(); }
  }, 1, 1);
  const card = quads([[V(0, .5, 0), V(.5, 0, 0), V(0, .5, 0), V(0, 1, .25).normalize()]]);
  // 山をおおう木の樹冠: 丸いかたまりに、葉の束を貼り重ねる。上は明るく、下は暗く
  const crown = (() => {
    const pos = [], nor = [], uv = [], col = [], idx = [], ico = new THREE.IcosahedronGeometry(1.12, 0).attributes.position, tone = y => clamp(.5 + .42 * y, .16, .95);
    const put = (q, n, u, v) => { pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(u, v); const k = tone(q.y); col.push(k, k, k * .94); };
    for (let i = 0; i < ico.count; i++) { const q = V(ico.getX(i), ico.getY(i), ico.getZ(i)).multiplyScalar(.66); idx.push(i); put(q, V(q.x, q.y + .5, q.z).normalize(), .5 + (q.x + q.z * .6) * .3, .3 + (q.y + q.z * .4) * .24); const e = col.length; for (let j = 1; j < 4; j++) col[e - j] *= .5; }
    for (let j0 = 0; j0 < 40; j0++) { const i = j0 * 11 % 40;                                           // 葉の束(黄金角でむらなく)
      const y = 1 - 1.35 * (i + .5) / 40, a = i * 2.4, h = Math.sqrt(1 - y * y), n = V(Math.cos(a) * h, y, Math.sin(a) * h), side = V(-n.z, rnd(-.3, .3), n.x).normalize(), up = n.clone().multiplyScalar(.75).add(V(0, .65, 0)).normalize(), c = n.clone().multiplyScalar(.62), o = pos.length / 3, w = rnd(.36, .52), l = rnd(.5, .72);
      for (const [i2, j, u, v] of [[-1, 0, 0, 0], [1, 0, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) put(c.clone().addScaledVector(side, i2 * w).addScaledVector(up, j * l), V(n.x, n.y + .5, n.z).normalize(), u, v);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.userData.lod = [[50, .68], [110, .45]]; return g;
  })();
  puff.userData = { lod: [[30, .6], [75, .34]], reach: 190 }; fern.userData.reach = fuki.userData.reach = 110;
  const crownM = lamb(brush, 0xa8b492); crownM.vertexColors = true;
  const shadow = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); const q = c.createRadialGradient(32, 32, 4, 32, 32, 31); q.addColorStop(0, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }, 1, 1);
  return { crown, crownM, brush: lamb(brush, 0xa9b494), card, puff, fern, fuki, leaf: lamb(leafTex, 0x5b8030), fernM: lamb(leafTex, 0x4c7a2b), fukiM: lamb(fukiTex, 0x658f3b), trunk: new THREE.MeshLambertMaterial({ map: birchBark }), bark: lam(0x6f6455), stone: lam(0x958c7a), wall, mountain, ground, road, shadow };
})();

// 道すじから、位置を求める関数と、道に沿った帯や物を作る道具
const m4 = new THREE.Matrix4(), turnQ = new THREE.Quaternion(), tintC = new THREE.Color();
function pathKit(points) {
  const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'); c.arcLengthDivisions = 800;
  const total = c.getLength(), lead = (total - TRAIL_LEN) / 2;               // 両端に、走り出す前と着いた後に見える分を足す
  const at = (s, w, y) => { const u = clamp((s + lead) / total, 0, 1), p = c.getPointAt(u), t = c.getTangentAt(u); return { x: p.x - t.z * w, y: y || 0, z: p.z + t.x * w, tx: t.x, tz: t.z }; };
  const ribbon = (s0, s1, ws, yOf, uvOf, mat, order, slide, gap = 4) => {
    const pos = [], uv = [], idx = [], n = Math.ceil((s1 - s0) / gap), m = ws.length;
    for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; ws.forEach((w, j) => { const p = at(s, slide ? w + slide(s) : w); pos.push(p.x, yOf(s, w, j), p.z); uv.push(...uvOf(s, w, j)); }); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const o = new THREE.Mesh(g, mat); o.renderOrder = order || 0; o.frustumCulled = false; return o;
  };
  const inst = (parent, geo, mat, list, hue) => {                            // list: [x, y, z, 横の大きさ, 縦の大きさ, 傾き]
    if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, sx, sy, lean], i) => { turnQ.setFromEuler(new THREE.Euler(rnd(-1, 1) * (lean || 0), rnd(0, 6.28), rnd(-1, 1) * (lean || 0))); m.setMatrixAt(i, m4.compose(V(x, y, z), turnQ, V(sx, sy, sx))); m.setColorAt(i, tintC.setHSL(rnd(.2, .34), hue === 0 ? 0 : rnd(.1, .35), hue === 0 ? rnd(.9, 1) : rnd(.74, 1))); });
    m.frustumCulled = false; parent.add(m);
  };
  return { total, lead, at, ribbon, inst };
}

// 道のつなぎ目。釣り場の道の端に少し重ねる: 林道は、舗装の上に土がだんだん載ってくる。海岸の道は、舗装の幅が広がる
function seams(G, at, coast, K) {
  for (const end of [0, 1]) {
    const S = end ? TRAIL_LEN : 0, d = end ? 1 : -1, c = at(S, 0), reach = coast ? 26 : 13, n = 14, W = coast ? [-2.95, 0, 2.95] : [-3.4, -2.3, -1.2, 0, 1.2, 2.3, 3.4], m = W.length, pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) { const k = i / n, q = easeRoad(1 - k), o = -reach * k * -d; W.forEach((w, j) => {
      const u = coast ? w * (.72 + .3 * q) : w, edge = !coast && (j === 0 || j === m - 1), y = coast ? .012 : -LIFT + .06; pos.push(c.x + c.tx * o - c.tz * u, y, c.z + c.tz * o + c.tx * u);
      uv.push(coast ? (w + 3.1) / 6.2 : clamp((w + 2.3) / 4.6, .01, .99), (S + o) / (coast ? 12.4 : 9)); const a = coast ? clamp((1 - k) * 3, 0, 1) : clamp((1 - k) * 1.5 + (i && i < n ? rnd(-.25, .25) : 0), 0, 1) * (i === n || edge ? 0 : 1); col.push(.95, .94, .9, a); }); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; end ? idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m) : idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
    const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: coast ? coast.map : K.road, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); o.renderOrder = -2; G.add(o);
  }
}

// つなぎ目の両わきの草地。道の側の草が、釣り場の草へだんだん薄れていく
function verge(parent, at, end, w0, w1, y, map) {
  const S = end ? TRAIL_LEN : 0, d = end ? 1 : -1, c = at(S, 0), n = 9, m = 13, pos = [], uv = [], col = [], nor = [], idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const o = d * 20 * i / n, w = w0 + (w1 - w0) * j / (m - 1), a = i ? i === n ? 0 : clamp(1 - i / n + (Math.abs(w1 - w0) < 2 ? 0 : rnd(-.3, .3)), 0, 1) : 1; pos.push(c.x + c.tx * o - c.tz * w, y, c.z + c.tz * o + c.tx * w); uv.push(w / 5, (S + o) / 5); col.push(1, 1, 1, a); nor.push(0, 1, 0); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; end ? idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m) : idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); o.renderOrder = -3; parent.add(o);
}

// 道の形。場所の組ごとに一度だけ作る
function buildRoad(key) {
  if (roads[key]) return roads[key];
  const K = trailKit, G = new THREE.Group(); G.visible = false; woodland.add(G);
  const bend = key === '1-2' ? [0, 0, -14, -26, 4, 26, 10, 0, 0] : [0, 0, -8, 20, 26, -4, -20, 0, 0];
  const lead = 0, { at, ribbon, inst } = pathKit(bend.map((x, i) => V(x, 0, -i * (TRAIL_LEN + 160) / 8 + 80)));
  const meadow = s => s > TRAIL_LEN * .58 && s < TRAIL_LEN * .74;            // 途中で右手が開けて、草原と山が見える
  const wide = s => { const e = (a, b) => { const q = clamp((s / TRAIL_LEN - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); }; return e(.55, .6) * (1 - e(.73, .79)); };   // 開け具合 0〜1
  const rise = (s, w) => rim(s, 60) * Math.pow(clamp(Math.abs(w) - 6, 0, 30), 1.25) * .09 * (w > 0 ? 1 - wide(s) : 1);
  const groundM = new THREE.MeshLambertMaterial({ map: K.ground, side: THREE.DoubleSide }), roadM = new THREE.MeshLambertMaterial({ map: K.road, side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false });
  const wallM = new THREE.MeshBasicMaterial({ map: K.wall, side: THREE.DoubleSide, alphaTest: .5 }), mountM = new THREE.MeshBasicMaterial({ map: K.mountain, side: THREE.DoubleSide, alphaTest: .8, fog: false });
  G.add(ribbon(-lead, TRAIL_LEN + lead, [-60, -34, -18, -10, -6, -2.9, -2.2, 0, 2.2, 2.9, 6, 10, 18, 34, 60, 125], (s, w) => rise(s, w) - (Math.abs(w) < 2.5 ? .02 + .14 * rim(s, 9) : .02) - (LIFT - .04) * (1 - rim(s, 9)) - 3 * clamp((Math.abs(w) - 18) / 16, 0, 1) * (1 - rim(s, 60)) - 16 * clamp((Math.abs(w) - 40) / 20, 0, 1) * (1 - (w > 0 ? Math.min(1, wide(s) * 8) : 0)), (s, w) => [w / 5, s / 5], groundM));
  seams(G, at, false, K);
  { const W = [-2.6, -2.25, -1.7, -1.25, -.95, -.65, -.3, 0, .3, .65, .95, 1.25, 1.7, 2.25, 2.6], o = ribbon(-lead, TRAIL_LEN + lead, W, (s, w) => roadBump(s, w) + .012, (s, w) => [clamp((w + roadWander(s) + 2.3) / 4.6, .01, .99), s / 9], roadM, -1, 0, .5), P = o.geometry.attributes.position, C = [];
    for (let i = 0; i < P.count; i++) { const s = Math.floor(i / 15) * .5, w = W[i % 15], k = .86 + .1 * Math.sin(s * .43 + w) + .08 * Math.sin(s * 1.3 - w * 2) + rnd(-.07, .07) + (roadBump(s, w) + (LIFT - .05) * (1 - rim(s, 9))) * 1.6, edge = Math.abs(w) > 2.5 ? 0 : Math.abs(w) > 2 ? clamp(.55 + Math.sin(s * 1.1 + w) * .35 + rnd(-.35, .35), 0, 1) : 1; C.push(k, k * .985, k * .95, edge); }   // 明るさのむらと、草にまぎれる縁
    o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); G.add(o); }
  for (const [w, y0, h] of [[-27, 0, 13], [-38, 3, 17], [27, 0, 13], [38, 3, 17]]) {
    G.add(ribbon(-lead, TRAIL_LEN + lead, [w, w + .01], (s, q, j) => rise(s, w) + y0 * rim(s, 60) * (w > 0 ? 1 - wide(s) : 1) + j * h * (w > 0 ? 1 - .35 * wide(s) : 1) * (.1 + .9 * rim(s, 70)) - 1, (s, q, j) => [s / 46 + w * .13, .005 + j * .97], wallM, 0, w > 0 ? s => 72 * wide(s) : 0));   // 開けた所では、森の縁が遠くへ下がる
  }
  // 森の入口: 道の左右に続く木立の面。海のある側は低くして、岸に岩を並べる(sea: 海のある側 -1 / 0 / 1。場所に合わせて出すものを選ぶ)
  const caps = [], boulder = new THREE.DodecahedronGeometry(1, 0);
  for (const end of [0, 1]) for (const sea of key === '0-1' ? [-1, 0, 1] : [0]) {
    const g0 = new THREE.Group(), s = end ? TRAIL_LEN - 11 : 11; g0.visible = false; G.add(g0); caps.push({ end, sea, g: g0 });
    for (const side of [-1, 1]) { const wet = side === sea, w1 = wet ? 46 : 75, pos = [], uv = [], idx = []; for (let i = 0; i <= 12; i++) { const w = side * (11 + (w1 - 11) * i / 12), p = at(s + (end ? -1 : 1) * i * (wet ? 1.6 : .5), w), h = (11 + 2 * Math.sin(i * 1.7)) * (wet ? Math.sqrt(1 - i / 12.4) : 1); pos.push(p.x, -.6, p.z, p.x, h, p.z); uv.push(w / 46, .005, w / 46, .97); if (i < 12) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g0.add(new THREE.Mesh(g, wallM));
      verge(g0, at, end, side * 2.2, side * (wet ? 9 : 62), -LIFT + .03, K.ground);
      const out = (n, w0, w2, make) => Array.from({ length: n }, () => { const w = side * rnd(w0, w2), q = at(end ? TRAIL_LEN - .1 : .1, w), o = (end ? 1 : -1) * rnd(-3, wet ? 1.5 : 7); return make(q.x + q.tx * o, q.z + q.tz * o); });
      if (wet) inst(g0, boulder, K.stone, out(90, 9.5, 58, (x, z) => { const k = rnd(.6, 1.7); return [x, rnd(-1.5, -.3), z, k, k * rnd(.6, 1), .8]; }), .06);
      inst(g0, K.puff, K.leaf, out(wet ? 46 : 34, wet ? 10 : 6, wet ? 50 : 60, (x, z) => { const k = rnd(.7, 1.8); return [x, k * .25 - .2, z, k, k * .75, .3]; }), .08);
    }
  }
  const canopy = list => inst(G, K.crown, K.crownM, list, .05), tree = (s, w, k) => { const p = at(s, w); return [p.x, rise(s, w) + k * .55, p.z, k, k * rnd(.85, 1.15), .12]; };
  canopy(Array.from({ length: 210 }, () => { const s = rnd(TRAIL_LEN * .53, TRAIL_LEN * .82); return tree(s, 25 + 72 * wide(s) + rnd(-5, 7), rnd(2.4, 4.2)); }));      // 草原の奥の森の縁
  canopy(Array.from({ length: 130 }, () => { const s = rnd(TRAIL_LEN * .54, TRAIL_LEN * .8); return tree(s, 20 + 72 * wide(s) - rnd(0, 26) * wide(s), rnd(.8, 1.8)); }));
  for (const end of [0, 1]) canopy(Array.from({ length: 190 }, () => { const s = rnd(14, 120), side = Math.random() < .5 ? -1 : 1, w = rnd(15, 20 + s * .5), [x, y, z, a, h, c] = tree(end ? TRAIL_LEN - s : s, side * w, rnd(2.2, 3.8)); return [x, y - .3 - 3 * clamp((w - 18) / 16, 0, 1) * (1 - rim(s, 60)), z, a, h, c]; }));   // 森の入口の左右
  G.add(ribbon(TRAIL_LEN * .45, TRAIL_LEN * .87, [150, 150.01], (s, q, j) => j * 46 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp((s / TRAIL_LEN - .45) / .42, 0, 1))), .6) - 3, (s, q, j) => [s / 300, .005 + j * .97], mountM));
  // 木と下草。区切りごとにまとめて、近くの区切りだけ描く
  const clear = [[.2, -1], [.2, 1], [.34, -1], [.34, 1], [.46, -1], [.72, -1], [.72, 1], [.86, -1]];   // 生き物が出る所は、手前をあける
  const open = (s, w) => Math.abs(w) < 9 && clear.some(([k, side]) => Math.sign(w) === side && Math.abs(s - TRAIL_LEN * k) < 11);
  const chunks = [];
  const pebble = new THREE.DodecahedronGeometry(1, 0); pebble.userData.reach = 45; const post = cylg(1, 1.25, 1, 9); post.translate(0, .5, 0);
  for (let s0 = -lead; s0 < TRAIL_LEN + lead; s0 += CHUNK) {
    const g = new THREE.Group(); G.add(g); chunks.push({ g, s: s0 });
    const spots = (n, w0, w1, sides, keep, field) => { const out = []; for (let i = 0; i < n * 2; i++) { const side = sides || (i % 2 ? 1 : -1), s = s0 + rnd(0, CHUNK), w = side * rnd(w0, w1); if ((keep || !open(s, w)) && (field ? meadow(s) : !(meadow(s) && w > 5.5))) { const p = at(s, w, rise(s, w)); p.s = s; p.w = w; out.push(p); } } return out; };
    Foliage.plant(g, 'oak', spots(6, 9, 26).map(p => ({ x: p.x, y: p.y - .2, z: p.z, h: rnd(6, 9.5) })));
    Foliage.plant(g, 'pine', spots(5, 11, 30).map(p => ({ x: p.x, y: p.y - .2, z: p.z, h: rnd(6, 13) })));
    const birch = spots(5, 5.5, 15);
    const slim = spots(13, 5, 20);                                           // すらりとした広葉樹
    inst(g, post, K.bark, slim.map(p => [p.x, p.y - .2, p.z, rnd(.08, .19), rnd(6, 10), .07]), 0);
    inst(g, post, K.trunk, birch.map(p => [p.x, p.y - .2, p.z, rnd(.09, .17), rnd(5, 8), .05]), 0);
    const leaves = [];
    for (const p of birch) for (let i = 0; i < 3; i++) leaves.push([p.x + rnd(-1, 1), p.y + rnd(3.6, 7), p.z + rnd(-1, 1), rnd(.8, 1.5), rnd(.7, 1.2), .3]);
    for (const p of slim) for (let i = 0; i < 4; i++) leaves.push([p.x + rnd(-1.5, 1.5), p.y + rnd(4.2, 9.5), p.z + rnd(-1.5, 1.5), rnd(1.1, 2), rnd(.9, 1.5), .3]);
    for (const p of spots(16, 4.2, 9)) leaves.push([p.x, p.y + rnd(.3, 1), p.z, rnd(.6, 1.3), rnd(.5, 1.1), .2]);          // 低い茂み
    for (const p of spots(16, 9, 22)) leaves.push([p.x, p.y + rnd(.8, 3), p.z, rnd(1.3, 2.4), rnd(1.2, 2.2), .2]);         // 奥の枝葉
    for (const p of spots(9, 3.2, 6.5)) leaves.push([p.x, rnd(3.8, 6.5), p.z, rnd(.9, 1.8), rnd(.5, .9), .25]);            // 道の上に張り出す枝
    inst(g, K.puff, K.leaf, leaves);
    const grow = (n, w0, w1, h0, h1) => spots(n, w0, w1).map(p => ({ ...p, h: rnd(h0, h1), q: rnd(1.7, 2.6) })), bush = [...grow(46, 2.9, 4.4, .45, .95), ...grow(70, 4.2, 8, .8, 1.6), ...grow(60, 8, 18, 1.2, 2.4), ...spots(90, 4, 34, 1, true, true).map(p => ({ ...p, h: rnd(.4, .85), q: rnd(2.2, 3.4) }))];
    { const m = new THREE.InstancedMesh(K.card, K.brush, bush.length); m.frustumCulled = false; g.add(m);                          // 道を走る向きに対して、だいたい正面を向く板
      bush.forEach((p, i) => { turnQ.setFromEuler(new THREE.Euler(0, Math.atan2(-p.tx, -p.tz) + rnd(-.75, .75), 0)); m.setMatrixAt(i, m4.compose(V(p.x, p.y - .06, p.z), turnQ, V(p.h * p.q * (i % 2 ? 1 : -1), p.h, 1))); m.setColorAt(i, tintC.setHSL(rnd(.18, .33), rnd(.08, .3), rnd(.72, .98))); }); }
    inst(g, K.fern, K.fernM, spots(34, 2.6, 8).map(p => { const k = rnd(.45, .95); return [p.x, p.y, p.z, k, k, .1]; }));
    const fuki = []; for (const p of spots(5, 2.8, 7)) for (let i = 0; i < 6; i++) { const k = rnd(.7, 1.15); fuki.push([p.x + rnd(-1.4, 1.4), p.y, p.z + rnd(-1.4, 1.4), k, k, .05]); }
    inst(g, K.fuki, K.fukiM, fuki);
    inst(g, pebble, K.stone, Array.from({ length: 60 }, (_, i) => { const s = s0 + rnd(0, CHUNK), w = i % 3 ? (i % 2 ? 1 : -1) * rnd(.5, 1.35) - roadWander(s) : rnd(-2.4, 2.4), p = at(s, w, roadBump(s, w)), k = rnd(.015, i % 9 ? .04 : .075); return [p.x, p.y + k * .3, p.z, k * 1.2, k * .8, .6]; }), 0);   // ころがる石
    const tuft = (n, w0, w1, a, b, keep) => spots(n, w0, w1, 0, keep).map(p => ({ x: p.x, y: p.y + .02, z: p.z, s: rnd(a, b) }));
    Foliage.grass(g, [...tuft(210, 2.15, 6.5, .22, .5, true), ...tuft(40, 6, 12, .6, 1.1), ...tuft(70, 0, .35, .07, .13, true)]);
    if (meadow(s0 + CHUNK / 2)) Foliage.grass(g, Array.from({ length: 420 }, () => { const p = at(s0 + rnd(0, CHUNK), rnd(3, 30)); return { x: p.x, y: 0, z: p.z, s: rnd(.4, 1) }; }));
  }
  // 道端の物: 矢羽根のポール、カーブミラー、電柱、水たまり
  const box2 = (w, h, d, m, p, y, parent) => { const o = new THREE.Mesh(box(w, h, d), m); o.position.set(p.x, y, p.z); o.rotation.y = Math.atan2(-p.tx, -p.tz); (parent || G).add(o); return o; };
  const orange = lam(0xe8641e), white = lam(0xf2f0ea), wood = lam(0x6a5844);
  for (let s = 30; s < TRAIL_LEN; s += 55) { const p = at(s, 2.75); for (let i = 0; i < 4; i++) box2(.09, .3, .09, i % 2 ? white : orange, p, .15 + i * .3); }
  { const p = at(TRAIL_LEN * .27, -3.2); box2(.1, 2.6, .1, orange, p, 1.3); const m = new THREE.Mesh(new THREE.SphereGeometry(.45, 24, 12, 0, 6.283, 0, .9), new THREE.MeshPhongMaterial({ color: 0xbfd4de, shininess: 200, specular: 0xffffff, side: THREE.DoubleSide })); m.position.set(p.x, 2.75, p.z); m.rotation.x = Math.PI / 2; G.add(m);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.355, .035, 8, 32), orange); rim.position.set(p.x, 2.75, p.z + .28); G.add(rim); }
  let last = null;
  for (let s = TRAIL_LEN * .56; s < TRAIL_LEN * .78; s += 22) { const p = at(s, 5.2); box2(.22, 8, .22, wood, p, 4); box2(1.3, .1, .1, wood, p, 7.6);
    if (last) for (const k of [-.55, .55]) { const a = V(last.x + k, 7.65, last.z), b = V(p.x + k, 7.65, p.z), mid = a.clone().add(b).multiplyScalar(.5); mid.y -= .35; G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(14)), new THREE.LineBasicMaterial({ color: 0x2b2b2b }))); }
    last = p; }
  deerSigns(G, at, (s, w) => roadBump(s, w), [[72, 1], [250, 1], [438, 1], [572, -1], [392, -1], [206, -1]], 3.15);
  const puddle = new THREE.MeshPhongMaterial({ color: 0x2f3a3c, shininess: 160, specular: 0x556066, transparent: true, opacity: .6 });
  for (let s = 50; s < TRAIL_LEN; s += rnd(45, 90)) { const pw = (Math.random() < .5 ? -1 : 1) * .9 - roadWander(s), p = at(s, pw), o = new THREE.Mesh(new THREE.CircleGeometry(1, 20), puddle); o.position.set(p.x, roadBump(s, pw) + .035, p.z); o.rotation.set(-Math.PI / 2, 0, Math.atan2(-p.tx, -p.tz)); o.scale.set(rnd(.22, .38), rnd(.6, 1.4), 1); G.add(o); }
  // 梢の上を輪を描いて舞うトンビ
  const hawk = { a: Animals.kite(), s: 90, ph: 0, cry: 6 }; hawk.a.g.scale.setScalar(1.5); hawk.a.g.rotation.order = 'YXZ'; G.add(hawk.a.g);
  const live = dt => {
    hawk.ph += dt * .32; if (hawk.s < trail.s - 5 || hawk.s > trail.s + 130) hawk.s = trail.s + rnd(60, 95);
    const p = at(hawk.s, 0), g = hawk.a.g; g.position.set(p.x + Math.cos(hawk.ph) * 13, 17 + Math.sin(T * .3) * 1.5, p.z + Math.sin(hawk.ph) * 13); g.rotation.set(0, Math.atan2(-Math.sin(hawk.ph), Math.cos(hawk.ph)), .32); hawk.a.pose(T, Math.sin(T * .37) > .93 ? 1 : 0);
    if (playing && (hawk.cry -= dt) <= 0) { hawk.cry = rnd(14, 30); if (g.visible) Snd.kite(.05); } g.visible = sun.light > .66;
  };
  return roads[key] = { G, at, chunks, caps, live, lane: 0, far: 170, mid: TRAIL_LEN / 2, lift: LIFT, tint: [wallM, mountM], bump: roadBump, ground: (s, w) => Math.abs(w) > 6 ? Math.pow(Math.abs(w) - 6, 1.25) * .09 : roadBump(s, w) };
}

// ---------------- 海岸の道 ----------------
// 漁港と火力発電所の間は、舗装した海岸の道。片側は草の土手の下に砂浜と寄せ波、もう片側は低木の茂る山ぎわ。east: 東(発電所)へ向かう時は、海が左手
function buildCoast(east) {
  const key = east ? '0-4' : '4-0'; if (roads[key]) return roads[key];
  const K = trailKit, G = new THREE.Group(); G.visible = false; woodland.add(G);
  const lead = 0, pts = [0, 0, 20, 38, -4, -38, -14, 0, 0].map((z, i) => V(i * (TRAIL_LEN + 160) / 8 - 80, 0, z)), { at, ribbon, inst } = pathKit(east ? pts : pts.reverse());
  const m = east ? 1 : -1, SEA = -1.53, L = TRAIL_LEN, TUN = [396, 436], inTun = (s, d = 0) => s > TUN[0] - d && s < TUN[1] + d, by = (s, u, y) => at(s, u * m, y);      // u: 道の真ん中から山の方へ何mか。海の方は負
  const strip = (us, yOf, uvOf, mat, order, gap, slide) => { const o = ribbon(-lead, L + lead, us.map(u => u * m), (s, w, j) => yOf(s, w * m, j), (s, w, j) => uvOf(s, w * m, j), mat, order, slide && (s => slide(s) * m), gap); mat.side = THREE.DoubleSide; G.add(o); return o; };
  const shade = (o, us, gap, f) => { const P = o.geometry.attributes.position, n = us.length, rows = P.count / n, C = []; for (let k = 0; k < rows; k++) for (const u of us) C.push(...f(-lead + (L + 2 * lead) * k / (rows - 1), u)); o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); o.material.vertexColors = true; };
  // 土地の形
  const shore = s => 9.6 + (11.4 + 4.5 * Math.sin(s * .017 + 1) + 2.5 * Math.sin(s * .043)) * rim(s, 70);              // 道から波打ち際まで
  const beachY = (s, v) => v < 3.7 ? 0 : v < 7.5 ? -.72 * (v - 3.7) / 3.8 : v < shore(s) ? -.72 + (SEA + .72) * (v - 7.5) / (shore(s) - 7.5) : SEA - (v - shore(s)) * .075;
  const PROFILE = [[4.2, 0], [6, .9], [9, 3], [14, 7], [24, 15], [40, 25], [70, 34], [95, 36]];
  const slope = (s, u) => { let y = 36; for (let i = 1; i < PROFILE.length; i++) if (u <= PROFILE[i][0]) { const [a, p] = PROFILE[i - 1], [b, q] = PROFILE[i]; y = p + (q - p) * clamp((u - a) / (b - a), 0, 1); break; } return y * (.84 + .2 * Math.sin(s * .021 + 1) + .1 * Math.sin(s * .057 + u * .1)) * rim(s, 80); };
  const CAPE = [[-25, -3], [-20, -.6], [-16, 3.2], [-11.5, 6.6], [-7, 8.7], [-2, 9.9], [3, 10.8], [9, 12], [15, 13.5], [24, 16], [40, 24]], capeY = (s, u) => { let y = -9; for (let i = 1; i < CAPE.length; i++) if (u >= CAPE[i - 1][0] && u <= CAPE[i][0]) { const [a, p] = CAPE[i - 1], [b, q] = CAPE[i]; y = p + (q - p) * (u - a) / (b - a); } return y + .5 * Math.sin(s * .4 + u * .6); };   // トンネルの上の岬
  const top = (s, u) => inTun(s) && u < 40 ? Math.max(slope(s, u), capeY(s, u)) : slope(s, u);
  const bump = (s, w) => Math.abs(w) > 3.1 ? 0 : .01 * Math.sin(s * .9 + w) + .007 * Math.sin(s * 2.7 - w * 2) * Math.sin(s * .13);
  const ground = (s, w) => { const u = w * m; return u > 4.2 ? slope(s, u) : u < -3.7 ? beachY(s, -u) : bump(s, w); };
  // 舗装: 濃い色のアスファルト、真ん中の二重線と、両端の線
  const paveM = lam(0xffffff, { map: canvasTex(512, 1024, c => {
    c.fillStyle = '#55595e'; c.fillRect(0, 0, 512, 1024); for (let i = 0; i < 26000; i++) { const g = Math.floor(rnd(52, 122)); c.fillStyle = `rgba(${g},${g + 2},${g + 5},.55)`; c.fillRect(rnd(0, 512), rnd(0, 1024), rnd(1, 2.6), rnd(1, 2.6)); }
    for (const x of [110, 190, 322, 402]) { const q = c.createLinearGradient(x - 34, 0, x + 34, 0); q.addColorStop(0, 'rgba(24,26,28,0)'); q.addColorStop(.5, 'rgba(24,26,28,.22)'); q.addColorStop(1, 'rgba(24,26,28,0)'); c.fillStyle = q; c.fillRect(x - 34, 0, 68, 1024); }   // 車輪の通る所は黒ずむ
    c.strokeStyle = 'rgba(28,29,31,.6)'; for (let k = 0; k < 6; k++) { c.lineWidth = rnd(1, 2.2); c.beginPath(); let x = rnd(60, 450), y = rnd(40, 980); c.moveTo(x, y); for (let i = 0; i < 9; i++) c.lineTo(x = clamp(x + rnd(-22, 22), 50, 460), y = clamp(y + rnd(-8, 26), 6, 1016)); c.stroke(); }
    const paint = (x, w) => { c.fillStyle = '#e9e9e2'; c.fillRect(x, 0, w, 1024); for (let i = 0; i < 700; i++) { c.fillStyle = 'rgba(92,96,100,.7)'; c.fillRect(x + rnd(-1, w), rnd(0, 1024), rnd(1, 3.5), rnd(1, 4)); } };
    paint(28, 11); paint(473, 11); paint(243, 9); paint(260, 9); }, 1, 1) });
  const grit = c => { c.fillStyle = '#9a8e76'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 6000; i++) { c.fillStyle = ['#b3a78d', '#7c715b', '#8d8168', '#a69a7f', '#6a6a44'][i % 5]; c.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 4), rnd(1, 4)); } };
  const sandT = c => { c.fillStyle = '#e6d3a8'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { c.fillStyle = ['#f0dfb8', '#d8c292', '#e2cda0', '#cdb585'][i % 4]; c.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 2.5), rnd(1, 2.5)); } };
  strip([-3.1, -1.5, 0, 1.5, 3.1], (s, u) => bump(s, u * m), (s, u) => [(u * m + 3.1) / 6.2, s / 12.4], paveM, 0, 1);
  seams(G, at, paveM, K); for (const end of [0, 1]) { verge(G, at, end, m * 2.9, m * 62, .006, K.ground); verge(G, at, end, -m * 2.9, -m * 9.3, .006, K.ground);
    inst(G, K.puff, K.leaf, Array.from({ length: 40 }, () => { const p = by(end ? L - .1 : .1, rnd(4.6, 46)), o = (end ? 1 : -1) * rnd(-5, 5), k = rnd(.35, 1.3); return [p.x + p.tx * o, k * .2, p.z + p.tz * o, k, k * .7, .3]; }), .08); }
  const gritM = lam(0xffffff, { map: canvasTex(256, 256, grit, 1, 1) }); for (const end of [0, 1]) for (const k of [-1, 1]) verge(G, at, end, k * 2.95, k * 3.9, .009, gritM.map);
  strip([-3.9, -3.05], () => -.02, (s, u) => [u / 3, s / 3], gritM); strip([3.05, 4.3], () => -.02, (s, u) => [u / 3, s / 3], gritM.clone());
  { const us = [-8.6, -7.2, -5.8, -4.6, -3.7], o = strip(us, (s, u) => beachY(s, -u) - .01, (s, u) => [u / 4, s / 4], lam(0xffffff, { map: K.ground }), 0, 2);                       // 草の土手。枯れ草の色がまじる
    shade(o, us, 2, (s, u) => { const k = .5 + .5 * Math.sin(s * .19 + u * .8) * Math.sin(s * .047); const f = rim(s, 60); return [1 + (.25 + k * .75) * f, 1.1 + (.2 + k * .25) * f, 1 - (.05 - k * .1) * f]; }); }
  { const us = [-95, -60, -42, -34, -30, -27.5, -25, -23, -21, -19, -17, -15, -12.5, -10, -7.9], o = strip(us, (s, u) => beachY(s, -u) + .02, (s, u) => [u / 4, s / 4], lam(0xc9c0ac, { map: canvasTex(256, 256, sandT, 1, 1) }), 0, 2);   // 砂浜と、浅い海の底
    shade(o, us, 2, (s, u) => { const d = shore(s) + u, wet = clamp(1 - d / 3.2, 0, 1), deep = clamp(-d / 30, 0, 1), k = (1 - wet * .34) * (1 - deep * .6) * (1 + .05 * Math.sin(s * .3 + u)); return [k, k * (1 - wet * .02), k * (1 - wet * .06)]; }); }
  { const us = [4.15, 5, 6, 7.5, 9, 11.5, 14, 19, 24, 32, 40, 55, 70, 95], o = strip(us, (s, u) => slope(s, u) - .01, (s, u) => [u / 5, s / 5], lam(0xffffff, { map: K.ground }), 0, 3); shade(o, us, 3, (s, u) => { const k = .5 + .5 * Math.sin(s * .11 + u * .5) * Math.sin(s * .031 + u * .2), f = rim(s, 60), d = clamp((u - 6) / 7, 0, 1); return [(1 + (.1 + k * .3) * f) * (1 - .55 * d), (1.1 + (.12 + k * .2) * f) * (1 - .5 * d), 1 - .6 * d]; }); }
  // 寄せ波: 波打ち際を行き来する薄い水と、沖に並ぶ白い波頭
  const foamT = dense => canvasTex(512, 128, c => { c.clearRect(0, 0, 512, 128); for (let i = 0; i < (dense ? 3600 : 2300); i++) { const x = rnd(0, 512), q = Math.pow(Math.random(), dense ? 2.2 : 1), y = 34 + Math.sin(x / 512 * 12.57) * 9 + Math.sin(x / 512 * 31.4) * 5 + q * 62, a = rnd(.8, 4.5) * (1 - q * .5); c.fillStyle = `rgba(255,255,255,${rnd(.25, .8) * (1 - q * .6)})`; for (const o of [-512, 0, 512]) { c.beginPath(); c.arc(x + o, y, a, 0, 7); c.fill(); } } }, 1, 1);
  const foams = [[-1.6, 2.8, 1], [6.5, 9.5, .95], [13, 17, .8], [22, 27, .55]].map(([a, b, k], i) => {
    const M = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: foamT(i) }), o = strip([-20 - a, -20 - b], (s, u, j) => SEA + (i ? (j ? .15 + .24 * (4 - i) * (.7 + .3 * Math.sin(s * .07 + i * 2)) : .06) : j ? .05 : .13), (s, u, j) => [s / 22 + i * .37, j ? 0 : 1], M, 3, 2, s => 20 - shore(s)); { const P = o.geometry.attributes.position, C = [], rows = P.count / 2; for (let q = 0; q < rows; q++) { const f = rim(L * q / (rows - 1), 40); C.push(1, 1, 1, f, 1, 1, 1, f); } o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); M.vertexColors = true; } return { o, k, ph: i * 1.9 }; });
  const shoalM = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true });                                // 浅瀬の明るい青緑
  { const us = [-19.5, -23, -30, -44, -62, -90], o = strip(us, () => SEA + .03, () => [0, 0], shoalM, 3, 4, s => 20 - shore(s)), C = [], A = [.12, .42, .6, .5, .28, 0]; o.renderOrder = 2.5; const cnt = o.geometry.attributes.position.count; for (let i = 0; i < cnt; i++) { const j = i % 6; C.push(.12 - j * .016, .66 - j * .05, .64 - j * .02, A[j] * rim(L * Math.floor(i / 6) / (cnt / 6 - 1), 60)); } o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); }
  const seaM = new THREE.Mesh(water.geometry, water.material); seaM.rotation.x = -Math.PI / 2; seaM.scale.set(1.06, 1, 1); seaM.position.set(L / 2, SEA, -600 - 8); seaM.renderOrder = 2; G.add(seaM); seaM.visible = true;
  { const sea = new THREE.Group(); sea.position.y = SEA; G.add(sea);                          // 沖の島
    island(sea, 130, -250, 40, 16, [[-.42, 9, .3], [.12, 17, .26], [.5, 10, .2]], [[1.1, 4.5, 1.5], [1.2, 2.2, 1.1]], [[-.14, .2]], 4.1, true); island(sea, 540, -330, 52, 19, [[-.6, 9, .22], [-.18, 21, .24], [.24, 14, .2]], [[-1.07, 6.5, 2], [1.1, 4, 1.8]], [[-.42, .12]], 15.7, true); }
  // 岩、低木、草
  const rocky = s => Math.max(0, Math.sin(s * .031 + .6)), chunks = [], tube = cylg(1, 1, 1, 8), deer = s => [.2, .5, .78].some(k => s > k * L - 9 && s < k * L + (k > .7 ? 42 : 9)); tube.translate(0, .5, 0);
  for (let s0 = -lead; s0 < L + lead; s0 += CHUNK) {
    const g = new THREE.Group(); G.add(g); chunks.push({ g, s: s0 });
    const hills = (n, a, b) => Array.from({ length: n }, () => { const s = s0 + rnd(0, CHUNK), u = rnd(a, b), p = by(s, u, slope(s, u)); p.s = s; p.u = u; return p; }).filter(p => (p.u > 11 || !deer(p.s)) && (p.u > 10 || !inTun(p.s, 3)));
    const shoreside = (n, a, b) => Array.from({ length: n }, () => { const s = s0 + rnd(0, CHUNK), v = rnd(a, b), p = by(s, -v, beachY(s, v)); p.s = s; p.v = v; return p; }).filter(p => p.v > 10 || !inTun(p.s, 3));
    const k = rocky(s0 + 20), stone = (p, y, s) => ({ x: p.x, y: p.y + y, z: p.z, s });
    Foliage.scatter(g, 'rock', [
      ...shoreside(Math.round(5 + 26 * k), 9, 27).map(p => stone(p, .05, rnd(.25, Math.random() < .25 ? 2.3 : .9))),            // 浜と浅瀬の岩
      ...hills(Math.round(3 + 11 * k), 4.9, 8.5).map(p => stone(p, .1, Math.min(rnd(.6, 2.2), .25 + (p.u - 4.5) * .45))),                                         // 山肌の岩
      ...(k > .55 ? Array.from({ length: 36 }, (_, i) => s0 + i * 1.11 + rnd(-.2, .2)).filter(s => !inTun(s, 2) && rim(s, 40) > .8).map(s => { const p = by(s, -3.75 - rnd(0, .2), -.02); return stone(p, .05, rnd(.34, .52)); }) : [])   // 曲がりの縁に並べた石
    ]);
    Foliage.plant(g, 'pine', hills(5, 8.5, 13).map(p => ({ x: p.x, y: p.y - .3, z: p.z, h: rnd(4, 7.5) }))); Foliage.plant(g, 'oak', hills(6, 8.5, 13).map(p => ({ x: p.x, y: p.y - .3, z: p.z, h: rnd(3.5, 6.5) })));
    // 山をおおう森
    const wood = []; for (const [n, a, b, k0, k1] of [[95, 10.5, 27, 2, 3.3], [70, 26, 50, 2.8, 4.4], [62, 48, 97, 3.8, 5.8]]) for (let i = 0; i < n; i++) { const s = s0 + CHUNK * (i + Math.random()) / n, u = a + (b - a) * ((i * .618 + Math.random() * .2) % 1); if (u < 15 && deer(s)) continue; const p = by(s, u), q = rnd(k0, k1) * (.55 + .45 * rim(s, 50)); wood.push([p.x, top(s, u) + q * .6, p.z, q, q * rnd(.9, 1.25), .14]); }
    inst(g, K.crown, K.crownM, wood, .05);
    const leaves = []; for (const p of hills(70, 5.2, 13)) leaves.push([p.x, p.y + rnd(.1, .6), p.z, rnd(.9, 2.2), rnd(.6, 1.4), .15]);
    for (const p of shoreside(5, 5.2, 8.5)) if (Math.sin(p.s * .09) > -.1) for (let i = 0; i < 3; i++) leaves.push([p.x + rnd(-.8, .8), p.y + rnd(.1, .6), p.z + rnd(-.8, .8), rnd(.6, 1.2), rnd(.5, .9), .15]);   // 土手の低木
    inst(g, K.puff, K.leaf, leaves);
    const bush = [...hills(90, 4.6, 8), ...hills(70, 7, 13), ...shoreside(70, 4.1, 8.6)], M = new THREE.InstancedMesh(K.card, K.brush, bush.length); M.frustumCulled = false; g.add(M);
    bush.forEach((p, i) => { const h = p.v ? rnd(.28, .6) : p.u < 6 ? rnd(.5, 1) : rnd(.9, 1.9); turnQ.setFromEuler(new THREE.Euler(0, Math.atan2(-p.tx, -p.tz) + rnd(-.9, .9), 0)); M.setMatrixAt(i, m4.compose(V(p.x, p.y - .12, p.z), turnQ, V(h * rnd(1.8, 2.9), h, 1))); M.setColorAt(i, p.v && i % 3 ? tintC.setRGB(1.5, rnd(1.02, 1.2), .78) : tintC.setHSL(rnd(.18, .33), rnd(.08, .3), rnd(.72, .98))); });
    Foliage.grass(g, [...shoreside(150, 3.75, 8.4), ...hills(50, 4.25, 8)].map(p => ({ x: p.x, y: p.y, z: p.z, s: rnd(.22, .6) })));
  }
  // 急な曲がりの矢印の板と、路肩の反射ポール
  const solid = (w, h, d, mat, p, y, yaw) => { const o = new THREE.Mesh(box(w, h, d), mat); o.position.set(p.x, y, p.z); o.rotation.y = Math.atan2(-p.tx, -p.tz) + (yaw || 0); G.add(o); return o; };
  const glow = new THREE.MeshBasicMaterial({ color: 0xff9a3a }), white = lam(0xeeeee8), grey = lam(0x8c9296);
  for (let s = 12; s < L; s += 26) for (const u of [-3.5, 3.6]) { if (u < 0 && rocky(s) > .4 || inTun(s, 2)) continue; const p = by(s, u); solid(.09, .95, .05, white, p, .45); solid(.07, .11, .06, glow, p, .8); }
  deerSigns(G, at, ground, [[90, 1], [284, 1], [462, 1], [556, -1], [360, -1], [168, -1]], 4.3);
  const arrow = dir => lam(0xffffff, { map: canvasTex(128, 128, c => { c.fillStyle = '#f2c21a'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#17181a'; c.lineWidth = 24; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(64 - dir * 22, 18); c.lineTo(64 + dir * 24, 64); c.lineTo(64 - dir * 22, 110); c.stroke(); }, 1, 1) }), arrows = { 1: arrow(1), '-1': arrow(-1) };
  for (let s = 40; s < L - 20; s += 20) { const a = at(s - 12, 0), b = at(s + 12, 0), turn = a.tx * b.tz - a.tz * b.tx, side = turn > 0 ? -1 : 1; if (Math.abs(turn) < .2 || side * m > 0 && deer(s) || inTun(s, 14)) continue; const w = side * (side * m > 0 ? 4.05 : 4.9), p = at(s, w, ground(s, w)); solid(.07, 1.3, .07, grey, p, p.y + .6); solid(.62, .62, .03, arrows[-side], p, p.y + 1.4, 0); }   // 曲がりの外側に立て、曲がる向きをさす
  // 山すそのトンネル。中で、遠くの景色を行き先の側のものに入れ替える
  {
    const [T0, T1] = TUN, arch = [[-3.95, -.1], [-3.95, 2.9], [-3.5, 4.1], [-2.5, 5], [-1.2, 5.5], [0, 5.65], [1.2, 5.5], [2.5, 5], [3.5, 4.1], [3.95, 2.9], [3.95, -.1]];
    const wallT = canvasTex(256, 256, c => { c.fillStyle = '#8b8a84'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 3500; i++) { c.fillStyle = i % 2 ? 'rgba(50,48,44,.1)' : 'rgba(210,208,200,.1)'; c.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 4), rnd(1, 14)); } c.fillStyle = 'rgba(40,38,35,.45)'; c.fillRect(0, 0, 256, 3); for (let i = 0; i < 9; i++) { const x = rnd(0, 256); c.fillStyle = 'rgba(45,42,36,.2)'; c.fillRect(x, 0, rnd(3, 9), rnd(80, 256)); } }, 1, 1);
    const tube = (P, mat, uvOf) => { const o = ribbon(T0, T1, P.map(p => p[0] * m), (s, w, j) => P[j][1], uvOf, mat, 0, 0, 2); mat.side = THREE.DoubleSide; G.add(o); return o; };
    const inner = lam(0x7f7d76, { map: wallT }); tube(arch, inner, (s, w, j) => [j / 3, s / 5]);
    const capeUs = [], faceM = lam(0xffffff, { map: K.ground, side: THREE.DoubleSide, vertexColors: true }), dark = (g, n) => g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [.5, .58, .4]).flat(), 3)); for (let u = -25; u <= 40; u += 2.5) capeUs.push(u);
    { const o = ribbon(T0, T1, capeUs.map(u => u * m), (s, w) => capeY(s, w * m), (s, w) => [w / 5, s / 5], faceM, 0, 0, 2); dark(o.geometry, o.geometry.attributes.position.count); G.add(o); }
    for (const u of [-1.5, 1.5]) for (let s = T0 + 3; s < T1; s += 6) { const p = by(s, u); const o = new THREE.Mesh(box(.28, .08, 1.5), new THREE.MeshBasicMaterial({ color: 0xffdf9e })); o.position.set(p.x, 5.28, p.z); o.rotation.y = Math.atan2(-p.tx, -p.tz); G.add(o); }   // 天井の灯り
    const cover = [], bushes = [];
    for (let i = 0; i < 120; i++) { const s = T0 + 1.6 + (T1 - T0 - 3.2) * Math.random(), u = -17 + 31 * ((i * .618 + Math.random() * .1) % 1), p = by(s, u), q = rnd(1.5, 2.6); cover.push([p.x, capeY(s, u) + q * .45, p.z, q, q * rnd(.8, 1.1), .15]); }   // 岬の上の森
    for (const [s, d] of [[T0, -1], [T1, 1]]) {                               // 坑口: 岬の斜面に、コンクリートの門がはまっている
      const p = at(s, 0), yaw0 = Math.atan2(-p.tx, -p.tz), hole = S => { const H = new THREE.Path(); arch.forEach(([x, y], i) => i ? H.lineTo(x, y) : H.moveTo(x, -.1)); S.holes.push(H); return S; };
      const face = new THREE.Shape(); capeUs.forEach((u, i) => i ? face.lineTo(u * m, capeY(s, u)) : face.moveTo(u * m, capeY(s, u))); face.lineTo(40 * m, -3.5); face.lineTo(-25 * m, -3.5);
      const f = new THREE.ShapeGeometry(hole(face)), U = f.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 5, U.getY(i) / 5); dark(f, U.count); const fo = new THREE.Mesh(f, faceM); fo.position.set(p.x, 0, p.z); fo.rotation.y = yaw0; G.add(fo);
      const S = new THREE.Shape(); [[-5.5, -1], [-5.5, 6.9], [5.5, 6.9], [5.5, -1]].forEach(([x, y], i) => i ? S.lineTo(x, y) : S.moveTo(x, y)); const g = new THREE.ExtrudeGeometry(hole(S), { depth: 1.1, bevelEnabled: false }); { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 4, U.getY(i) / 7); }
      const o = new THREE.Mesh(g, lam(0xd6d4ca, { map: wallT, side: THREE.DoubleSide })); g.translate(0, 0, d < 0 ? -.2 : -.9); o.position.set(p.x, 0, p.z); o.rotation.y = yaw0; G.add(o);
      const cap = new THREE.Mesh(box(11.6, .4, 1.5), lam(0xb9b6ab)); cap.position.set(p.x + p.tx * d * .35, 7.05, p.z + p.tz * d * .35); cap.rotation.y = yaw0; G.add(cap);
      for (let i = 0; i < 260; i++) { const u = rnd(-21, 24), lo = Math.abs(u) < 7.2 ? 7.8 : u < 0 ? beachY(s, Math.min(-u, 24)) : slope(s, Math.max(u, 4.2)), hi = capeY(s, u); if (hi < lo) continue; const y = lo + (hi - lo) * Math.random(), q = at(s + d * rnd(.1, 1.1), u * m); (i % 3 ? cover : bushes).push([q.x, y, q.z, ...(i % 3 ? [rnd(1, Math.abs(u) < 8 ? 1.3 : 2.1), rnd(.9, 1.6)] : [rnd(.8, 1.5), rnd(.6, 1.1)]), .3]); }   // 坑口のまわりの茂み
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .62), lam(0xffffff, { map: canvasTex(512, 90, c => { c.fillStyle = '#3a4a4c'; c.fillRect(0, 0, 512, 90); c.strokeStyle = '#d8d4c4'; c.lineWidth = 4; c.strokeRect(5, 5, 502, 80); c.fillStyle = '#efe9d6'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 48px serif'; c.fillText('磯 浜 隧 道', 256, 48); }, 1, 1) }));
      const q = at(s + d * .93, 0); plate.position.set(q.x, 6.28, q.z); plate.rotation.y = Math.atan2(-p.tx, -p.tz) + (d > 0 ? Math.PI : 0); G.add(plate);
    }
    inst(G, K.crown, K.crownM, cover, .05); inst(G, K.puff, K.leaf, bushes, .06);
    Foliage.scatter(G, 'rock', Array.from({ length: 34 }, () => { const s = rnd(T0 - 4, T1 + 4), u = -rnd(17, 24), p = by(s, u); return { x: p.x, y: SEA + rnd(-.3, .5), z: p.z, s: rnd(.7, 2.3) }; }));   // 岬の足元の岩
  }
  // 海の上を舞うカモメ
  const birds = Array.from({ length: 6 }, (_, i) => { const a = Animals.gull(); a.g.scale.setScalar(1.5); G.add(a.g); return { a, off: rnd(20, 90), u: -rnd(12, 36), h: rnd(2.5, 9), r: rnd(5, 12), sp: rnd(.25, .5) * (i % 2 ? 1 : -1), ph: rnd(0, 6) }; });
  const live = dt => {
    for (const { o, k, ph } of foams) { const q = Math.sin(T * .8 - ph); o.material.opacity = k * (.68 + .32 * q) * (.3 + .7 * sun.light); o.material.map.offset.y = q * .13; }
    for (const b of birds) { b.ph += b.sp * dt; if (b.off < trail.s - 25 || b.off > trail.s + 190) b.off = trail.s + rnd(50, 130); const p = by(b.off, b.u), d = Math.sign(b.sp); b.a.g.position.set(p.x + Math.cos(b.ph) * b.r, b.h + Math.sin(T * .7 + b.r) * .5, p.z + Math.sin(b.ph) * b.r); b.a.g.rotation.set(0, Math.atan2(-Math.sin(b.ph) * d, Math.cos(b.ph) * d), d * .3, 'YXZ'); b.a.g.visible = sun.light > .66;
      const glide = Math.sin(T * .6 + b.r) > .2; b.a.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (glide ? .08 : Math.sin(T * 7 + b.r) * .4); }); }
  };
  return roads[key] = { G, at, chunks, lane: -1.55, far: 300, mid: 416, lift: .02, tint: [shoalM], bump, ground, flip: -m, coast: true, live };
}

// ---------------- 乗り物 ----------------
// 足元の台と2つの車輪、前に伸びる軸とハンドル。乗っている人は描かない。前は -z
const makeSegway = (() => {
  const black = phong(0x1d2024, 25), body = phong(0x2f6f8f, 80), metal = phong(0xc3cbd0, 110), tyre = phong(0x17181a, 8);
  const panel = new THREE.MeshBasicMaterial({ map: canvasTex(128, 64, c => { c.fillStyle = '#123038'; c.fillRect(0, 0, 128, 64); c.strokeStyle = c.fillStyle = '#7fe6c4'; c.lineWidth = 4; c.strokeRect(14, 18, 58, 28); c.fillRect(73, 26, 6, 12); for (let i = 0; i < 4; i++) c.fillRect(20 + i * 12.5, 24, 9, 16); c.beginPath(); c.arc(103, 32, 9, 0, 7); c.fill(); }, 1, 1) });
  const glass = new THREE.MeshPhongMaterial({ color: 0xdfe8ea, shininess: 200, specular: 0xffffff, emissive: 0x2a2c2c });
  return parent => {
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; parent.add(g);
  const add2 = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const wheels = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * .34, .24, -.06); g.add(w); const t = new THREE.Mesh(new THREE.TorusGeometry(.18, .062, 14, 30), tyre); t.rotation.y = Math.PI / 2; w.add(t);
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(box(.035, .32, .045), metal); b.rotation.x = k * 1.047; w.add(b); } const h = new THREE.Mesh(cylg(.05, .05, .07, 14), body); h.rotation.z = Math.PI / 2; w.add(h);
    add2(new THREE.TorusGeometry(.27, .028, 8, 20, 2.3), body, s * .34, .24, -.06).rotation.set(0, Math.PI / 2, .42); return w; });
  add2(box(.5, .08, .36), body, 0, .22, -.04); add2(box(.46, .015, .32), black, 0, .268, -.04);
  add2(cylg(.032, .04, .96, 12), metal, 0, .72, -.43).rotation.x = -.34; add2(box(.12, .1, .14), body, 0, .3, -.27);
  add2(cylg(.022, .022, .62, 10), metal, 0, 1.17, -.59).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) add2(cylg(.032, .032, .15, 12), black, s * .27, 1.17, -.59).rotation.z = Math.PI / 2;
  add2(box(.15, .09, .05), black, 0, 1.2, -.61).rotation.x = -.6; add2(box(.12, .062, .005), panel, 0, 1.2225, -.593).rotation.x = -.6;
  add2(cylg(.045, .06, .09, 18), black, 0, 1.06, -.65).rotation.x = -Math.PI / 2; add2(new THREE.TorusGeometry(.058, .007, 8, 24), metal, 0, 1.06, -.696);   // 前照灯
  const lens = add2(new THREE.CircleGeometry(.055, 22), glass, 0, 1.06, -.697); lens.rotation.y = Math.PI;
  return { g, wheels, lens };
  };
})();
const segway = makeSegway(woodland); segway.g.visible = false; segway.lens.material = segway.lens.material.clone();
{ const shade = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .9), new THREE.MeshBasicMaterial({ map: trailKit.shadow, transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.set(0, .02, -.1); segway.g.add(shade); }

// ---------------- 貸し出しのポート ----------------
// 陸続きの道の、それぞれの入口にある乗り場。塗り分けた床に、充電台へ前輪を向けて並べてある
{
  const floor = lam(0xffffff, { map: canvasTex(1024, 400, c => {
    c.fillStyle = '#2f6d78'; c.fillRect(0, 0, 1024, 400); for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; c.fillRect(rnd(0, 1024), rnd(0, 400), 3, 3); }
    c.strokeStyle = '#eef2f0'; c.lineWidth = 12; c.strokeRect(16, 16, 992, 368); c.lineWidth = 8; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(20 + i * 197, 22); c.lineTo(20 + i * 197, 262); c.stroke(); }
    c.fillStyle = '#eef2f0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 64px sans-serif'; c.fillText('SEGWAY PORT', 512, 326, 900); }, 1, 1) });
  const logo = canvasTex(384, 560, c => {
    c.fillStyle = '#1f6673'; c.fillRect(0, 0, 384, 560); c.strokeStyle = '#f4f6f4'; c.lineWidth = 8; c.strokeRect(14, 14, 356, 532);
    c.lineCap = 'round'; c.lineWidth = 18; c.beginPath(); c.arc(176, 250, 50, 0, 7); c.stroke(); c.beginPath(); c.moveTo(128, 196); c.lineTo(236, 196); c.moveTo(228, 196); c.lineTo(254, 74); c.moveTo(222, 78); c.lineTo(282, 66); c.stroke();   // 乗り物の絵
    c.fillStyle = '#f4f6f4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 50px sans-serif'; c.fillText('セグウェイ', 192, 372, 330); c.fillText('のりば', 192, 430, 330); c.font = '600 46px sans-serif'; c.fillText('Segway Port', 192, 498, 330); }, 1, 1);
  const face = new THREE.MeshLambertMaterial({ map: logo, emissive: 0x3a3a3a, emissiveMap: logo }), pale = lam(0xd6dad7), metal = phong(0x99a2a6, 70), dark = lam(0x2b3236), lamp = new THREE.MeshBasicMaterial({ color: 0x74e08a });
  const only = lam(0xffffff, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: canvasTex(1024, 256, c => { c.clearRect(0, 0, 1024, 256); c.fillStyle = 'rgba(240,242,236,.92)'; c.fillRect(0, 0, 1024, 22); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 92px sans-serif'; c.fillText('セグウェイ専用', 512, 96, 980); c.font = '700 74px sans-serif'; c.fillText('SEGWAY ONLY', 512, 194, 980); }, 1, 1) });   // 歩いて行けるのは、ここまで
  harbor.docked = []; harbor.ports = {};
  const port = (i, x, z, yaw, gap, y = DECK) => {                            // yaw: 0 で、道は南側。gap: 貸し出し中で空いている所
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; scenery[i].add(g);
    const turn = yaw ? -1 : 1, name = x < 0 ? 'west' : 'east', e = EXITS[i][name], slots = []; harbor.ports[i + name] = { x, z, yaw, back: turn, y: y + .06, slots };
    if (i !== 2) { const d = x < 0 ? -1 : 1, mark = add(new THREE.PlaneGeometry(3.4, .95), only, x + d * (i === 0 ? 4.3 : 4), DECK + .055, e.road, scenery[i]); mark.rotation.set(-Math.PI / 2, 0, d > 0 ? -Math.PI / 2 : Math.PI / 2); mark.renderOrder = 3; }
    const put = (w, h, d, m, a, b, c) => add(box(w, h, d), m, a, b, c, g);
    put(4.9, .5, 1.95, pale, 0, -.2, 0); const top = add(new THREE.PlaneGeometry(4.8, 1.87), floor, 0, .056, 0, g); top.rotation.x = -Math.PI / 2;
    put(4.5, .09, .13, metal, 0, .42, -.72); for (const s of [-2.15, 0, 2.15]) put(.08, .4, .08, metal, s, .22, -.72);
    for (let k = 0; k < 5; k++) { const a = (k - 2) * .923; put(.17, .3, .17, dark, a, .56, -.72); put(.05, .03, .006, lamp, a, .65, -.632); const S = makeSegway(g); S.g.position.set(a, .06, -.13); S.g.visible = k !== gap; harbor.docked.push(S.g); slots.push({ x: x + turn * a, z: z - turn * .13, S: S.g }); }
    const px = 2.72; add(cylg(.045, .045, 2.75, 10), metal, px, 1.3, -.6, g); put(.72, 1.05, .11, dark, px, 2.15, -.6);
    for (const s of [0, 1]) { const f = add(new THREE.PlaneGeometry(.68, .99), face, px, 2.15, s ? -.658 : -.542, g); f.rotation.y = s * Math.PI; }
  };
  port(0, -59.4, 23.15, 0, 1); port(0, 59.4, 23.15, 0, 3);
  port(1, -36.8, 5.6, Math.PI, 3); port(1, 36.8, 5.6, Math.PI, 0);
  port(2, 36.5, 19.6, 0, 2, Math.max(...[-2.4, 0, 2.4].flatMap(a => [18.7, 20.5].map(z => coastH(36.5 + a, z)))));
  port(4, -36, 11.7, Math.PI, 1);
}

// ---------------- 生き物 ----------------
// 道の上の位置は [進んだ距離 s, 横のずれ w]。役ごとに一度だけ作る
const wildlife = {};
// 夜、前照灯が当たった獣の目は、奥で光をはね返して光る。色は獣によって違う
const EYE_GLOW = { bear: 0xffb258, fox: 0xd9ff8a, hare: 0xff7a5c, boar: 0xffc27a, uri1: 0xffc27a, uri2: 0xffc27a, uri3: 0xffc27a }, glowTex = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); const q = c.createRadialGradient(32, 32, 1, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.22, 'rgba(255,255,255,.9)'); q.addColorStop(.4, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }, 1, 1);
function shineEyes(night) {
  const eye = V(0, 0, 0), to = V(0, 0, 0), out = V(0, 0, 0), ahead = wLamp.target.position.clone().sub(wLamp.position).setY(0).normalize();
  for (const k in wildlife) for (const E of wildlife[k].eyes) {
    const S = E.glow; S.visible = false; if (night < .05 || !wildlife[k].g.visible) continue;
    E.m.updateWorldMatrix(true, false); eye.setFromMatrixPosition(E.m.matrixWorld); to.subVectors(wLamp.position, eye); const d = to.length(); to.divideScalar(d);
    out.set(.55, .1, E.side).transformDirection(E.m.parent.matrixWorld);                                                        // 目の向き。こちらを向いているほど明るい
    const seen = clamp((out.dot(to) - .15) * 2.6, 0, 1), beam = clamp((-to.x * ahead.x - to.z * ahead.z - .84) * 9, 0, 1), a = 1.5 * night * seen * beam * clamp((75 - d) / 30, 0, 1);
    if (a < .03) continue; S.visible = true; S.material.opacity = Math.min(1, a); S.position.copy(eye).addScaledVector(out, .03).addScaledVector(to, .09); S.scale.setScalar(Math.max(.13, d * .0125));
  }
}
function actor(id, make) {
  if (!wildlife[id]) {
    const A = wildlife[id] = make(), sh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .75), new THREE.MeshBasicMaterial({ map: trailKit.shadow, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = .03 / (A.o.size || 1); sh.scale.setScalar(.9); A.g.add(sh); A.g.rotation.order = 'YZX'; woodland.add(A.g); A.eyes = [];
    A.g.traverse(o => { if (o.material === Beasts.eyeM) A.eyes.push({ m: o, side: Math.sign(o.position.z) * .83 }); });
    for (const E of A.eyes) { E.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: EYE_GLOW[id] || 0xc9ffb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); E.glow.visible = false; woodland.add(E.glow); }
  }
  return wildlife[id];
}
function put3(a, road, ds, dw) {                                             // 位置と向き(進む向き、止まっている時は今の向き)
  const k = road.flip || 1, p = road.at(a.s, a.w * k, road.ground(a.s, a.w * k)); a.A.g.position.set(p.x, p.y, p.z);
  if (ds || dw) a.face = [ds, dw];
  const fs = a.face[0], fw = a.face[1] * k, dx = p.tx * fs - p.tz * fw, dz = p.tz * fs + p.tx * fw, want = Math.atan2(-dz, dx), h = a.A.g.rotation.y;
  a.A.g.rotation.y = a.turned ? h + Math.atan2(Math.sin(want - h), Math.cos(want - h)) * .16 : want; a.turned = true;
}
function go(a, road, dt, s, w, speed) {                                      // (s, w) へ向かって動く。着いたら true
  const ds = s - a.s, dw = w - a.w, d = Math.hypot(ds, dw), step = speed * dt;
  if (d <= step) { a.s = s; a.w = w; put3(a, road, 0, 0); return true; }
  a.s += ds / d * step; a.w += dw / d * step; put3(a, road, ds, dw); return false;
}
// 出し物: at は走る距離に対する割合。beasts: [役, 作り方]
function makeShows(bearToo, coast) {
  const L = TRAIL_LEN, show = (at, kind, list) => ({ at: at * L, kind, t: 0, on: false, done: false, list: list.map(([id, make, s, w, face]) => ({ A: actor(id, make), s: at * L + s, w, face, turned: false, go: 0 })) });
  const doe = () => Beasts.deer('doe'), fawn = () => Beasts.deer('fawn'), stag = () => Beasts.deer('stag');
  if (coast) return [                                                          // 海岸の道: 山から下りてきたシカだけ。海とは反対の、山へ帰る
    show(.2, 'family', [['doe', doe, 0, -4.1, [-.5, 1]], ['fawn', fawn, -1.3, -3.1, [-.8, .7]]]),
    show(.5, 'cross', [['stag', stag, 0, 2.5, [0, -1]]]),
    show(.78, 'herd', [['h1', doe, 0, -.9, [-1, .25]], ['h2', stag, 4, 1.1, [-1, -.3]], ['h3', fawn, 2, .3, [1, .2]]])
  ];
  const out = [
    show(.09, 'dash', [['hare', Beasts.hare, 0, -8, [0, 1]]]),
    show(.2, 'family', [['doe', doe, 0, -4.2, [-.5, 1]], ['fawn', fawn, -1.3, -2.9, [-.8, .7]]]),
    show(.34, 'cross', [['stag', stag, 0, 9, [0, -1]]]),
    show(.62, 'dash', [['fox', Beasts.fox, 0, -7, [0, 1]]]),
    show(.72, 'herd', [['h1', doe, 0, -.9, [-1, .25]], ['h2', stag, 4, 1.1, [-1, -.3]], ['h3', fawn, 2, .3, [1, .2]]]),
    show(.86, 'family2', [['boar', () => Beasts.boar(), 0, -9, [0, 1]], ['uri1', () => Beasts.boar(true), 0, -10.4, [0, 1]], ['uri2', () => Beasts.boar(true), -.5, -11.5, [0, 1]], ['uri3', () => Beasts.boar(true), .3, -12.7, [0, 1]]])
  ];
  if (bearToo) out.push(show(.47, 'bear', [['bear', Beasts.bear, 0, -10, [0, 1]]]));
  return out;
}
const TRIGGER = { dash: 30, family: 75, cross: 42, herd: 48, family2: 36, bear: 46 };
function stageShows(dt) {
  const R = trail, road = R.road; R.block = 1e9;
  for (const S of R.shows) {
    const gap = S.at - R.s;
    if (!S.on) {
      if (S.done || gap > (S.kind === 'family' || S.kind === 'herd' ? 150 : TRIGGER[S.kind]) || gap < 12) continue;
      S.on = true; for (const a of S.list) { a.A.g.visible = true; a.A.rear = false; a.A.look = 0; put3(a, road, 0, 0); }
    }
    S.t += dt; let away = true;
    for (const [i, a] of S.list.entries()) {
      let mode = 'stand', rate = 0;
      if (S.kind === 'dash') { const fox = a === wildlife.fox || a.A === wildlife.fox, v = fox ? 2.6 : 5.5; mode = fox ? 'walk' : 'run'; rate = fox ? 1.7 : 2.6; if (fox && a.w > -1 && a.w < 1.5 && S.t < 5) { mode = 'stand'; rate = 0; a.A.look = 1.1; } else { a.A.look = 0; go(a, road, dt, a.s + (fox ? .2 : 2), 14, v); } if (a.w >= 13.5) a.A.g.visible = false; }
      else if (S.kind === 'family') {
        if (!S.said && gap < 45) { S.said = true; toast('ニホンジカの親子だ', '#bff5c0'); }
        if (gap < 11 + i || a.go) { a.go += dt; if (a.go > i * .5) { mode = 'run'; rate = 2; go(a, road, dt, a.s + 2.5, -17, 7); } if (a.w <= -16) a.A.g.visible = false; }
        else { mode = gap > 40 && i === 0 && Math.sin(S.t * .5) > -.2 ? 'graze' : 'stand'; a.A.look = mode === 'stand' ? clamp(-gap * .01, -.6, 0) + .5 * (i ? 1 : .6) : 0; put3(a, road, 0, 0); }
      } else if (S.kind === 'cross') {                                       // 雄ジカがゆっくり横切り、途中でこちらを見る
        const stare = a.w < .6 && a.w > -.6 && !a.stared;
        if (stare) { a.go += dt; a.A.look = 1.25; if (a.go > 2.6) a.stared = true; put3(a, road, 0, 0); }
        else { a.A.look = 0; mode = 'walk'; rate = 1.1; go(a, road, dt, a.s, -15, 1.7); }
        if (a.w <= -14) a.A.g.visible = false;
      } else if (S.kind === 'herd') {                                        // 道の上にいた群れが、先へ駆けてから森へ
        if (gap < 27 || S.run) { S.run = true; mode = 'run'; rate = 2.1; a.go += dt; go(a, road, dt, a.s + 8, a.go > 2.2 + i * .4 ? (i % 2 && !road.coast ? 16 : -16) : a.w, 8.5 - i * .3); if (Math.abs(a.w) > 15) a.A.g.visible = false; }
        else { mode = i === 2 ? 'graze' : 'stand'; put3(a, road, 0, 0); }
      } else if (S.kind === 'family2') { mode = 'walk'; rate = i ? 3 : 1.5; go(a, road, dt, a.s, 16, 1.6); if (a.w >= 15) a.A.g.visible = false; }
      else if (S.kind === 'bear') ({ mode, rate } = bearAct(S, a, dt, gap));
      if (a.A.g.visible) { a.A.pose(mode, dt, rate); away = false; const g2 = a.s - R.s; if ((Math.abs(a.w) < 2.6 || S.kind === 'bear' && S.state === 'out') && g2 > 0 && g2 < R.block) { R.block = g2; R.blocker = S.kind; } }
    }
    if (away) { S.on = false; S.done = true; }
    if (R.s - S.at > 60) { S.on = false; S.done = true; for (const a of S.list) a.A.g.visible = false; }
  }
}
// クマ: 森から出て来て道をふさぐ。魚を投げると、拾ってくわえ、森へ帰る。魚を投げなくても、しばらくすると帰る
const bearBtn = document.body.appendChild(document.createElement('button')); bearBtn.id = 'bearbtn';
function bearAct(S, a, dt, gap) {
  const R = trail, road = R.road; let mode = 'stand', rate = 0; a.A.rear = false; a.A.nod = 0;
  S.state = S.state || 'out';
  if (S.state === 'out') { mode = 'walk'; rate = 1; if (go(a, road, dt, S.at, 0, 2.1)) { S.state = 'block'; S.wait = 0; toast('クマが道をふさいでいる！', '#ffb27a'); bearSound(); } }
  else if (S.state === 'block') {
    put3(a, road, -1, 0); S.wait += dt; if (gap < 30) S.seen = true;
    a.A.rear = S.wait % 9 > 5 && S.wait % 9 < 7.4; if (a.A.rear && !S.roar) { S.roar = true; bearSound(); } if (!a.A.rear) S.roar = false;
    a.A.look = Math.sin(T * .8) * .25;
    if (S.fish && S.fish.t >= 1) S.state = 'take';
    else if (S.wait > (inv.bag.length ? 60 : 16)) { S.state = 'home'; toast('クマは森へ戻っていった', '#bff5c0'); }
  } else if (S.state === 'take') {                                           // 落ちた魚の所へ行き、頭を下げてくわえる
    const F = S.fish, reach = 1.05;
    if (!F.held) {
      if (Math.hypot(F.s + reach - a.s, F.w - a.w) > .06) { mode = 'walk'; rate = .9; go(a, road, dt, F.s + reach, F.w, 1.2); }
      else { mode = 'graze'; put3(a, road, -1, 0); F.bite = (F.bite || 0) + dt; if (F.bite > 1.4) { F.held = true; const k = 1 / (a.A.o.size || 1); a.A.head.add(F.m); F.m.position.set(.36, -.085, 0); F.m.rotation.set(0, .5, Math.PI / 2); F.m.scale.multiplyScalar(k); Snd.swing(); } }
    } else { F.bite += dt; if (F.bite > 2.2) { S.state = 'home'; toast('クマは魚をくわえて、森へ帰っていった', '#bff5c0'); } put3(a, road, -1, 0); }
  } else { mode = 'walk'; rate = 1.05; a.A.look = 0; go(a, road, dt, a.s + .6, -17, 2); if (a.w <= -16) { a.A.g.visible = false; if (S.fish) { S.fish.m.parent.remove(S.fish.m); freeFish(S.fish.m); S.fish = null; } } }
  return { mode, rate };
}
const bearShow = () => trail && trail.shows.find(S => S.kind === 'bear' && S.on);
function throwFish() {
  const S = bearShow(); if (!S || S.state !== 'block' || S.fish || !inv.bag.length || S.at - trail.s > 30) return;
  let i = 0; inv.bag.forEach((e, k) => { if (e.len < inv.bag[i].len) i = k; });        // いちばん小さい魚から投げる
  const e = inv.bag.splice(i, 1)[0]; if (trophy && trophy.catch.entry === e) endTrophy();
  const m = fishModel(e.sp, e.len); woodland.add(m); const a = S.list[0];
  S.fish = { m, t: 0, s: a.s - 2.3, w: rnd(-.5, .5), from: woodCam.position.clone(), held: false };
  Snd.swing(); save(); renderUI(); showGears(false);
}
bearBtn.onclick = () => { bearBtn.blur(); throwFish(); };
addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat && trail) throwFish(); });
function flyFish(dt) {
  const S = bearShow(), F = S && S.fish; if (!F || F.held || F.t >= 1) return;
  F.t = Math.min(1, F.t + dt / .85); const p = trail.road.at(F.s, F.w, .06);
  F.m.position.set(F.from.x + (p.x - F.from.x) * F.t, F.from.y + (p.y - F.from.y) * F.t + Math.sin(F.t * Math.PI) * 1.6, F.from.z + (p.z - F.from.z) * F.t); F.m.rotation.set(F.t * 7, 0, Math.PI / 2);
  if (F.t >= 1) F.m.rotation.set(0, Math.atan2(-p.tx, -p.tz), Math.PI / 2);
}
function askFish() {
  const S = bearShow(), on = !!(S && S.state === 'block' && !S.fish && S.at - trail.s <= 30);
  if (on && bearBtn.style.display !== 'block') showGears(false);              // 操作盤と重ならないように
  bearBtn.style.display = on ? 'block' : 'none';
  if (on) { const t = inv.bag.length ? `魚を投げる（のこり${inv.bag.length}匹）` : '魚がない…クマが去るのを待とう'; if (t !== bearBtn.said) { bearBtn.textContent = bearBtn.said = t; bearBtn.classList.toggle('none', !inv.bag.length); } }
}

// ---------------- 音 ----------------
const trailAudio = { on: false };
function bearSound() {
  const c = Snd.ctx; if (!c) return; const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(140, t + .25); o.frequency.exponentialRampToValueAtTime(70, t + 1);
  f.type = 'lowpass'; f.frequency.value = 520; g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.22, t + .12); g.gain.exponentialRampToValueAtTime(.001, t + 1.1);
  o.connect(f).connect(g).connect(c.destination); o.start(t); o.stop(t + 1.15); Snd.noise(300, .16, .8);
}
function chirp() {                                                           // 小鳥のさえずり
  const c = Snd.ctx; if (!c) return; let t = c.currentTime + .05; const base = rnd(2600, 4200), n = 2 + Math.floor(rnd(0, 5));
  for (let i = 0; i < n; i++) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(base * rnd(.9, 1.15), t); o.frequency.exponentialRampToValueAtTime(base * rnd(.75, 1.35), t + .09); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.022, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .11); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .12); t += rnd(.1, .2); }
}
function trailSound(v) {                                                     // モーターの音と、砂利を踏む音。v が null なら止める
  const c = Snd.ctx, E = trailAudio; if (!c) return;
  if (v === null || document.hidden) { if (E.on) { E.on = false; const t = c.currentTime; for (const g of [E.hum, E.grit]) g.gain.setTargetAtTime(0, t, .08); E.osc.stop(t + .5); } return; }
  if (!E.on) { E.on = true; E.osc = c.createOscillator(); E.osc.type = 'triangle'; E.hum = c.createGain(); E.hum.gain.value = 0; E.osc.connect(E.hum).connect(c.destination); E.osc.start(); E.grit = E.grit || Snd.noise(1500, 0, 0, true); }
  const t = c.currentTime, k = Math.abs(v);
  E.osc.frequency.setTargetAtTime(90 + k * 34, t, .08); E.hum.gain.setTargetAtTime(.008 + Math.min(k, 12) * .004, t, .08); E.grit.gain.setTargetAtTime(Math.min(k, 12) * (trail && trail.road && trail.road.coast ? .0025 : .006) * rnd(.7, 1.3), t, .05);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) trailSound(null); });

// ---------------- 乗る・走る・降りる ----------------
// 位置 s は、林道(海岸の道)の入口が 0、出口が TRAIL_LEN。その前後の、乗り場までの道は、負の値と TRAIL_LEN より先で表す。
// 道の座標と、釣り場の座標の対応は frame に入れておく(k: 0 出発した場所 / 1 行き先)。画面を暗くせず、途中の見通せない所で釣り場を入れ替える
const groundAt = (i, x, z) => i === 2 ? coastH(x, z) + .03 : i === 1 ? DECK : DECK + .03;
const near0 = a => Math.atan2(Math.sin(a), Math.cos(a));
function frameOf(road, k, at, exit) {
  const e = EXITS[at][exit], p = road.at(k ? TRAIL_LEN : 0, 0), dir = Math.sign(e.seam) * (k ? -1 : 1), turn = near0(-dir * Math.PI / 2 - Math.atan2(-p.tx, -p.tz));
  return { at, e, p, turn, cos: Math.cos(turn), sin: Math.sin(turn), x: e.seam, y: groundAt(at, e.seam, e.road) + road.lift, z: e.road, dir, port: harbor.ports[at + exit] };
}
const toWorld = (F, x, y, z) => { const a = x - F.p.x, b = z - F.p.z; return { x: F.x + a * F.cos + b * F.sin, y: y + F.y, z: F.z - a * F.sin + b * F.cos }; };
const toRoad = (F, x, y, z) => { const a = x - F.x, b = z - F.z; return { x: F.p.x + a * F.cos - b * F.sin, y: y - F.y, z: F.p.z + a * F.sin + b * F.cos }; };
// 道の上の一点(道の座標)
function spotOn(R, s, side = 0) {
  const L = TRAIL_LEN, road = R.road, out = s < 0 ? 0 : s > L ? 1 : -1, o = out < 0 ? 0 : out ? s - L : s, c = road.at(clamp(s, 0, L), 0), end = s < L / 2 ? R.frames[0] : R.frames[1], k = s < L / 2 ? easeRoad((s + 22) / 22) : easeRoad((L + 22 - s) / 22);
  const w = -end.e.lat * (1 - k) + road.lane * k + side, x = c.x + c.tx * o - c.tz * w, z = c.z + c.tz * o + c.tx * w; let y;
  if (out < 0) y = road.bump(s, w);
  else { const q = toWorld(end, x, 0, z), g = groundAt(end.at, q.x, q.z) - end.y; y = g + (road.bump(out ? L : 0, w) - g) * easeRoad(1 - Math.abs(o) / 12); }
  return { x, y, z, head: Math.atan2(-c.tx, -c.tz) };
}
const rideBtn = document.body.appendChild(document.createElement('button')); rideBtn.id = 'ridebtn'; rideBtn.textContent = 'セグウェイに乗る';
// 乗り場の正面に立っている時の、目の前の一台
function portAhead() {
  if (!walking || trail || ride || voyage || !playing) return null;
  for (const name of ['west', 'east']) {
    const P = harbor.ports[inv.point + name]; if (!P || !EXITS[inv.point][name]) continue;
    const d = (spot.z - P.z) * P.back; if (Math.abs(spot.x - P.x) > 2.7 || d < .6 || d > 4.2 || Math.abs(near0(yaw - P.yaw)) > .85) continue;
    const list = P.slots.filter(q => q.S.visible), ahead = spot.x - Math.tan(near0(yaw - P.yaw)) * d * P.back; if (!list.length) continue;
    return { name, d, slot: list.reduce((a, b) => Math.abs(b.x - ahead) < Math.abs(a.x - ahead) ? b : a) };
  }
  return null;
}
let rideHold = false;                                                       // 降りた直後に、押したままの前進で乗り直さないように
function askRide(push) {
  const A = mapBox.style.display === 'flex' ? null : portAhead(), on = !!A; if (!push) rideHold = false;
  if (on !== (rideBtn.style.display === 'block')) rideBtn.style.display = on ? 'block' : 'none';
  if (A && push && !rideHold && A.d < 2.1) hike(inv.point, A.name, A.slot);
}
const rideNow = () => { const A = portAhead(); if (A) hike(inv.point, A.name, A.slot); };
rideBtn.onclick = () => { rideBtn.blur(); rideNow(); };
addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && walking && !trail) rideNow(); });
let portSaid = -1e9;
function pushPort(x, z) {                                                    // 乗り場より先へ、歩いて行こうとした時
  if (T - portSaid < 6) return;
  for (const name of ['west', 'east']) { const P = harbor.ports[inv.point + name]; if (P && Math.abs(z - EXITS[inv.point][name].road) < 2.6 && (x - P.x) * Math.sign(P.x) > 2.9) { portSaid = T; toast('この先は、セグウェイに乗って行こう', '#bfe9ff'); } }
}
function hike(from, exit, slot) {                                            // 乗り場の一台に乗る
  if (trail || ride || voyage || !playing) return;
  const e = EXITS[from][exit], ends = [{ at: from, exit }, { at: e.to, exit: e.out }], coast = from + e.to === 4 && from * e.to === 0, road = coast ? buildCoast(from === 0) : buildRoad([from, e.to].sort().join('-'));
  const frames = ends.map((q, k) => frameOf(road, k, q.at, q.exit)), A = frames[0].port, B = frames[1].port, L = TRAIL_LEN;
  slot = slot || A.slots.find(q => q.S.visible) || A.slots[2];
  const free = B.slots.filter(q => !q.S.visible), goal = free[0] || B.slots[3]; goal.S.visible = false; slot.S.visible = false;      // 行き先に空きがなければ、一台ゆずってもらう
  const s0 = -Math.abs(e.seam - slot.x), s1 = L + Math.abs(frames[1].e.seam - goal.x);
  trail = { ends, frames, slots: [slot, goal], road, k: 0, s: s0, s0, s1, v: 0, gear: 1, look: null, h: null, t: 0, chirp: 1, phase: 'on', pt: 0, near: true, fade: null, eye: { x: camera.position.x, y: camera.position.y, z: camera.position.z } };
  if (!road.G.userData.cells) harbor.slice(road.G, 0);
  harbor.prepare(e.to); tended = null;
  for (const k in roads) roads[k].G.visible = roads[k] === road;
  for (const k in wildlife) wildlife[k].g.visible = false;
  trail.shows = coast ? makeShows(false, true) : makeShows(trailTrips++ % 2 === 0);          // クマは、はじめの回と、その後は2回に1回
  for (const c of road.caps || []) c.g.visible = c.sea === (frames[c.end].at === 0 ? -frames[c.end].dir : 0);
  for (const k in harbor.beyond) harbor.beyond[k].visible = !coast;
  document.body.classList.add('sailing'); rideBtn.style.display = 'none'; segway.g.visible = true; setGear(1); showGears(false); Snd.swing(); trailStepView(0);
}
function swapPlace(k) {                                                      // 林の中やトンネルの中で、釣り場の側の景色を入れ替える
  const R = trail; if (R.k === k) return;
  const d = R.frames[k].turn - R.frames[R.k].turn; R.k = k; yaw += d; if (R.h !== null) R.h += d;
  const to = R.frames[k].at; clearPets(); [spot.x, spot.z] = EXITS[to][R.ends[k].exit].start; setPoint(to, true);
}
function leaveTrail(ahead) { trail.fade = { t: 0, end: ahead ? 1 : 0 }; veil.textContent = `${POINTS[trail.ends[ahead ? 1 : 0].at].name}へ`; veil.classList.add('on'); }   // すぐ着く: 乗り場の手前まで進める
function closeTrail() {
  const R = trail, F = R.frames[R.k];
  for (const S of R.shows || []) if (S.fish) { S.fish.m.parent.remove(S.fish.m); freeFish(S.fish.m); }
  trail = null; camera.rotation.z = 0; segway.g.visible = false; R.road.G.visible = false; for (const k in wildlife) for (const E of wildlife[k].eyes) E.glow.visible = false; bearBtn.style.display = 'none'; document.body.classList.remove('sailing'); trailSound(null);
  for (const k in harbor.beyond) harbor.beyond[k].visible = true;
  waterMat.uniforms.deep.value.set(...point.water);
  const s = R.slots[R.k]; s.S.visible = true; spot.x = s.x; spot.z = s.z + F.port.back * 2; rideHold = true; standClear();
}
function endTrail() {                                                        // 途中でやめた時は、近い方の乗り場へ
  if (!trail) return; const k = trail.s > TRAIL_LEN / 2 ? 1 : 0; swapPlace(k); veil.classList.remove('on'); closeTrail(); yaw = harbor.ports[inv.point + (spot.x < 0 ? 'west' : 'east')].yaw; pitch = -.12;
}
// 夜、釣り場の道を照らす前照灯の光(林道の中は、本物の灯りで照らす)
const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 17), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, map: canvasTex(128, 256, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 128, 256); for (let y = 0; y < 256; y += 2) for (let x = 0; x < 128; x += 2) { const k = 1 - y / 256, half = 12 + 46 * k, u = (x - 64) / half, f = Math.exp(-u * u * 3.2) * clamp(k * 9, 0, 1) * Math.pow(clamp((1 - k) * 1.15, 0, 1), 1.3) * clamp(1.15 - Math.abs(x - 64) / 58, 0, 1); c.fillStyle = `rgb(${255 * f | 0},${240 * f | 0},${205 * f | 0})`; c.fillRect(x, y, 2, 2); } }, 1, 1) }));
beam.rotation.x = -Math.PI / 2; beam.position.set(0, .06, -9.6); beam.renderOrder = 4; segway.g.add(beam);

const PHASE = { on: .8, back: 1.5, turn: .9, face: .9, park: 1.6, off: .8 };    // 乗りこむ、後ろへ出る、道の方を向く / 乗り場を向く、枠に入れる、降りる
function trailStepView(dt) {                                                 // 乗り物・目・景色を、今の位置に合わせる
  const R = trail, road = R.road, F = R.frames[R.k], L = TRAIL_LEN, p = spotOn(R, R.s); let head = p.head, roll = 0, nod = 0, x = p.x, y = p.y, z = p.z, seat = 1;
  const speed = Math.abs(R.v) / 12, inside = R.s > 0 && R.s < L;
  const shake = (Math.sin(T * 51) * .5 + Math.sin(T * 83) * .5) * (road.coast || !inside ? .003 : .006) * speed;        // 路面の細かい振動
  if (R.phase === 'ride') {                                                  // 道のでこぼこを拾って揺れる
    const l = spotOn(R, R.s, -.34).y, m = spotOn(R, R.s, .34).y; y = (l + m) / 2; roll = Math.atan2(m - l, .68); nod = (spotOn(R, R.s + .3).y - spotOn(R, R.s - .3).y) / .6;
  } else {                                                                   // 乗り場での出し入れ
    const q = easeRoad(R.pt / PHASE[R.phase]), slot = R.slots[R.k], P = F.port, dock = P.yaw - F.turn, S = toRoad(F, slot.x, P.y, slot.z), to = f => { x = S.x + (p.x - S.x) * f; z = S.z + (p.z - S.z) * f; y = f > .38 ? p.y : S.y + (p.y - S.y) * easeRoad((f - .2) / .18); };
    const swing = near0(p.head - dock);
    if (R.phase === 'on') { to(0); head = dock; seat = q; } else if (R.phase === 'back') { to(q); head = dock; } else if (R.phase === 'turn') head = dock + swing * q;
    else if (R.phase === 'face') head = dock + swing * (1 - q); else if (R.phase === 'park') { to(1 - q); head = dock; } else { to(0); head = dock; seat = 1 - q; }
  }
  const wh = head + F.turn, turn = R.h === null ? 0 : near0(wh - R.h); R.h = wh;
  if (R.phase === 'on' || R.phase === 'face' || R.phase === 'park') { const k = Math.min(1, dt * 5); yaw += near0(wh - yaw) * k; pitch += ((R.phase === 'on' ? -.2 : -.16) - pitch) * k; } else yaw += turn;
  segway.g.position.set(x, y + shake, z); segway.g.rotation.set(nod * .5 + shake * .8, head, roll); const roll2 = R.phase === 'back' ? .9 : R.phase === 'park' ? -.9 : -R.v; segway.wheels.forEach(w => { w.rotation.x += roll2 * dt / .24; });
  const fx = -Math.sin(head), fz = -Math.cos(head), e = toWorld(F, x - fx * .05, y + 1.64 + shake * .6, z - fz * .05);
  if (seat < 1) { const s = R.slots[R.k], f = R.phase === 'on' ? R.eye : { x: s.x, y: EYE, z: s.z + F.port.back * 2 }; for (const a of ['x', 'y', 'z']) e[a] = f[a] + (e[a] - f[a]) * seat; }   // 立っている所と、足元の台の間
  camera.position.set(e.x, e.y, e.z); camera.rotation.set(pitch + nod * .12 * speed + shake * .25, yaw, roll * .3 * Math.cos(yaw - wh)); camera.updateMatrixWorld();
  const c = toRoad(F, e.x, e.y, e.z); woodCam.copy(camera, false); woodCam.position.set(c.x, c.y, c.z); woodCam.rotation.set(camera.rotation.x, yaw - F.turn, camera.rotation.z); woodCam.updateMatrixWorld();
  const from = Math.min(R.s, L - 50), till = Math.max(R.s, 20); for (const C of road.chunks) C.g.visible = C.s + CHUNK > from - 60 && C.s < (R.s < 0 ? Math.max(70, R.s + road.far) : till + road.far);
  if (road.live) road.live(dt);
  // 時間帯の明るさ。霧は、釣り場の側では釣り場と同じにして、入口からだんだん森の霧に変える
  const dim = 1 - .45 * nightDeep.value, night = clamp((.82 - sun.light) * 4, 0, 1), deep = clamp(Math.min(R.s, L - R.s) / 70, 0, 1), fog = woodland.fog;
  wHemi.intensity = .85 * sun.light * (1 - .38 * night); wSun.intensity = .8 * sun.light; wSun.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z);
  fog.color.setRGB(.72 * sun.tint.x * dim, .8 * sun.tint.y * dim, (road.coast ? .85 : .69) * sun.tint.z * dim).multiplyScalar(.35 + .65 * sun.light).lerp(scene.fog.color, 1 - deep);
  fog.near = scene.fog.near + ((road.coast ? 50 : 22) - scene.fog.near) * deep; fog.far = scene.fog.far + ((road.coast ? 700 : 190) - scene.fog.far) * deep;
  if (road.coast) waterMat.uniforms.deep.value.set(...point.water.map((v, i) => v + ([.02, .3, .33][i] - v) * deep));
  const bright = dim * (.25 + .75 * sun.light); for (const m of road.tint) m.color.setRGB(sun.tint.x * bright, sun.tint.y * bright, sun.tint.z * bright);
  wLamp.intensity = night * 2.3; wLamp.position.set(x + fx * .65, 1.1 + y, z + fz * .65); wLamp.target.position.set(x + fx * 15, y + .15 + shake * 12, z + fz * 15); wLamp.target.updateMatrixWorld();   // 日が沈むと前照灯をともす
  wNear.intensity = night * .85; wNear.position.set(x + fx * 2.5, y + 1.3, z + fz * 2.5); segway.lens.material.emissive.setRGB(.16 + night * .84, .17 + night * .8, .17 + night * .62); shineEyes(night);
  const plain = clamp(Math.max(-R.s, R.s - L) / 14, 0, 1) * (R.phase === 'ride' || R.phase === 'turn' ? 1 : 0); beam.visible = night * plain > .02; beam.material.opacity = night * plain * .5;
  spot.x = e.x; spot.z = e.z; R.near = R.s < R.s0 + 50 && R.k === 0 || R.s > R.s1 - 50 && R.k === 1;
}
function trailStep(dt) {                                                     // 道にいる間は true
  if (!trail) return false;
  const R = trail, F = R.fade;
  if (F) {
    F.t += dt;
    if (!F.done && F.t > .5) { F.done = true; swapPlace(F.end); R.phase = 'ride'; R.h = null; R.s = F.end ? R.s1 - 16 : R.s0 + 16; R.v = F.end ? 4 : -4; R.look = null; for (const S of R.shows) { S.done = true; S.on = false; for (const a of S.list) a.A.g.visible = false; if (S.fish) { S.fish.m.parent.remove(S.fish.m); freeFish(S.fish.m); S.fish = null; } } setGear(F.end ? 1 : GEARS.length - 1); yaw = spotOn(R, R.s).head + R.frames[R.k].turn; pitch = -.2; }
    if (F.t > .85) { veil.classList.remove('on'); R.fade = null; }
    if (!F.done) { R.v *= 1 - Math.min(1, dt * 4); trailSound(R.v); return true; }
  }
  if (R.phase !== 'ride') {
    R.pt += dt; trailStepView(dt); trailSound(R.phase === 'back' || R.phase === 'park' ? 1.2 : 0);
    if (R.pt >= PHASE[R.phase]) {
      R.pt = 0; const next = { on: 'back', back: 'turn', turn: 'ride', face: 'park', park: 'off' }[R.phase];
      if (!next) { const name = POINTS[R.frames[R.k].at].name; closeTrail(); if (R.k) toast(`${name}に着いた`); renderUI(); return true; }
      R.phase = next; if (next === 'ride') { setGear(1); showGears(true); }
    }
    return true;
  }
  const key = k => keys[k] ? 1 : 0;
  yaw += (key('KeyQ') + key('KeyA') + key('ArrowLeft') - key('KeyE') - key('KeyD') - key('ArrowRight')) * 1.5 * dt;
  if (drag && drag.moved || key('KeyQ') + key('KeyA') + key('ArrowLeft') + key('KeyE') + key('KeyD') + key('ArrowRight')) R.look = null;
  if (R.look !== null) { const e = near0(R.h + R.look - yaw); yaw += e * Math.min(1, dt * 4); if (Math.abs(e) < .01) R.look = null; }
  stageShows(dt); flyFish(dt);
  let want = TRAIL_SPEED[R.gear];
  const left = want >= 0 ? R.s1 - R.s : R.s - R.s0; want = clamp(want, -.7 - left * .5, .7 + left * .5);
  if (want > 0) {                                                            // 生き物が道にいる時は、手前で止まる
    const room = R.block - (R.blocker === 'bear' ? 6.5 : 7), limit = Math.max(0, room * .7);
    if (limit < want) { if (limit < .3 && R.blocker !== 'bear' && !R.waiting) { R.waiting = true; toast('道を横切るので、待とう', '#ffe27a'); } want = limit; } else R.waiting = false;
  }
  R.v += clamp(want - R.v, -9 * dt, 4.5 * dt); R.s = clamp(R.s + R.v * dt, R.s0, R.s1);
  if (R.k === 0 && R.s > R.road.mid + 4) swapPlace(1); else if (R.k === 1 && R.s < R.road.mid - 4) swapPlace(0);
  trailStepView(dt); askFish(); trailSound(R.v);
  if ((R.chirp -= dt) <= 0) { R.chirp = rnd(1.5, 6); if (sun.light > .6 && inWoods() || sun.light > .6 && Math.random() < .4) chirp(); }
  if (R.s >= R.s1 - .02 && R.v > 0 || R.s <= R.s0 + .02 && R.v < 0) { R.v = 0; R.phase = 'face'; R.pt = 0; R.look = null; showGears(false); bearBtn.style.display = 'none'; }
  if ((R.t -= dt) <= 0) { R.t = .4; const back = R.v < -.1, m = Math.ceil((back ? R.s - R.s0 : R.s1 - R.s) / 10) * 10, text = `${POINTS[R.ends[back ? 0 : 1].at].name}まで ${m}m`; if (text !== R.text) $('ridegoal').textContent = R.text = text; }
  return true;
}
