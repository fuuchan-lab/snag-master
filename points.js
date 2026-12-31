// 釣りポイント。場所ごとに魚の数・掛かりやすさ・多いサイズが変わる
'use strict';
// size: [30cm未満, 30〜45cm, 50〜65cm, 80cm以上] の割合
const POINTS = [
  { name: '漁港の岸壁', ease: 3, many: 'イナ（30cm未満）', note: 'くせのない基本の場所', count: { bora: 143, konoshiro: 14, seigo: 3 }, hit: 1, size: [.7, .265, .03, .005], water: [.045, .17, .17] },
  { name: '河口の水門', ease: 5, many: '小型のイナ', note: '群れが濃くてよく掛かる。大物はほぼ出ない', count: { bora: 187, konoshiro: 10, seigo: 2 }, hit: 1.45, size: [.92, .077, .003, 0], water: [.2, .2, .08] },
  { name: '砂浜', ease: 2, many: '35cm以上', note: '沖まで遠投が必要。35cmより小さい魚はいない', count: { bora: 86, konoshiro: 0, seigo: 0 }, hit: 1, size: [0, .6, .35, .05], water: [.06, .24, .23], min: .35, zone: [-35, -23] },
  { name: '沖の消波ブロック', ease: 2, many: '50cm以上', note: '大型ねらい。魚は少なく掛けにくい。セイゴも多い', count: { bora: 60, konoshiro: 6, seigo: 8 }, hit: .5, size: [.12, .38, .45, .05], water: [.01, .14, .34] },
  { name: '火力発電所', ease: 5, many: '25cmまでのイナ', note: '温排水で群れが非常に濃い。ふだんは25cmまで。大型の群れは回ってくる', count: { bora: 260, konoshiro: 10, seigo: 0 }, hit: 1.3, size: [1, 0, 0, 0], water: [.08, .2, .19], max: .25, zone: [-15, -2] }
];
let point = POINTS[0];

// ---------------- 砂浜の波 ----------------
// 沖から寄せる白い波頭と、砂を駆け上がっては引いていく薄い水
const sandY = z => z < -1.87 ? (z + 1.87) * .28 : Math.min(DECK, (z + 1.87) * .37);
const surf = [0, 1, 2].map(n => {
  const X = 180, pos = new Float32Array((X + 1) * 3 * 3), color = new Float32Array((X + 1) * 3 * 4), idx = [];
  for (let i = 0; i < X; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(color, 4)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  return { mesh, n, X };
});
// ---------------- 時間帯と日ごとの状況 ----------------
const HOUR_SEC = 25;                                                       // ゲーム内の1時間 = 25秒（1日は10分）
// big: 大型の割合の倍率 / hit: 掛かりやすさの倍率 / bora, konoshiro, seigo: 魚の数の倍率
const PERIODS = [
  { from: 5, name: '朝まづめ', note: '活性が高く、大型も寄る', hit: 1.2, big: 1.8, bora: 1.15, konoshiro: 1, seigo: 1, light: 1, tint: [1.06, .93, .82] },
  { from: 8, name: '日中', note: '小型が中心', hit: 1, big: .6, bora: 1, konoshiro: 1, seigo: .7, light: 1, tint: [1, 1, 1] },
  { from: 16, name: '夕まづめ', note: '中型・大型とセイゴが動く', hit: 1.15, big: 1.6, bora: 1.1, konoshiro: 1.3, seigo: 1.6, light: .85, tint: [1.08, .74, .55] },
  { from: 19, name: '夜', note: 'ボラは少なく掛けにくい。セイゴが増える', hit: .85, big: 1.2, bora: .6, konoshiro: .7, seigo: 2.4, light: .55, tint: [.32, .4, .6] }
];
const DAYS = [
  { name: '凪の日', note: 'いつも通り', hit: 1, big: 1, bora: 1, konoshiro: 1, seigo: 1 },
  { name: 'イナの湧く日', note: '小型が大量で掛かりやすい', hit: 1.2, big: .4, bora: 1.35, konoshiro: 1, seigo: 1 },
  { name: '大型日和', note: '大きいボラが多い', hit: .95, big: 3, bora: .85, konoshiro: 1, seigo: 1 },
  { name: 'コノシロ回遊', note: 'コノシロの群れが濃い', hit: 1, big: 1, bora: .8, konoshiro: 2.6, seigo: 1 },
  { name: '濁りの日', note: 'セイゴが多く、ボラは掛けにくい', hit: .8, big: 1.3, bora: .9, konoshiro: 1, seigo: 2 }
];
const clock = { day: 1, t: 6 };
const periodNow = () => [...PERIODS].reverse().find(p => clock.t >= p.from) || PERIODS[3];
const dayNow = () => DAYS[clock.day === 1 ? 0 : Math.floor(Math.abs(Math.sin(clock.day * 12.9898) * 43758.5453)) % DAYS.length];
let cond = null;                                                           // 場所 × 時間帯 × 日
function computeCond() {
  const p = periodNow(), d = dayNow(), big = p.big * d.big, [, b0, c0, d0] = point.size;
  let b = b0 * Math.sqrt(big), c = c0 * big, e = d0 * big; const over = Math.max(1, (b + c + e) / .97); b /= over; c /= over; e /= over;
  const count = {}; for (const sp in point.count) count[sp] = Math.round(point.count[sp] * p[sp] * d[sp]);
  cond = { period: p, day: d, size: [1 - b - c - e, b, c, e], hit: point.hit * p.hit * d.hit, count };
}

waterMat.uniforms.deep = { value: V(...point.water) };
waterMat.fragmentShader = 'uniform vec3 deep;\n' + waterMat.fragmentShader.replace('vec3 deep = vec3(0.045,0.17,0.17);', '');
waterMat.needsUpdate = true;

// 場所ごとの景色
const scenery = POINTS.map(() => { const g = new THREE.Group(); g.visible = false; scene.add(g); return g; });
const floaters = (x, z, parent) => { const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g); bobbing.push({ g, ph: rnd(0, 6) }); return g; };
// ---------------- 砂浜の道具 ----------------
// 板の木目
const plankTex = (rx, ry) => canvasTex(128, 128, c => {
  for (let i = 0; i < 4; i++) { const v = Math.round(rnd(205, 240)); c.fillStyle = `rgb(${v},${v - 6},${v - 14})`; c.fillRect(i * 32, 0, 32, 128); c.fillStyle = 'rgba(40,28,16,.55)'; c.fillRect(i * 32, 0, 2, 128);
    for (let k = 0; k < 16; k++) { c.fillStyle = `rgba(90,62,36,${rnd(.12, .35)})`; c.fillRect(i * 32 + rnd(3, 29), rnd(0, 128), rnd(.8, 2), rnd(14, 60)); }
    c.fillStyle = 'rgba(40,28,16,.6)'; c.fillRect(i * 32, rnd(10, 118), 32, 1.5); }
}, rx, ry);
function umiHouse(parent) {                                                  // 海の家(x8.5〜15.5, z12.3〜16.7)
  const y = DECK, floor = aged('#87807a', { planks: 6, rust: .5, rx: 4 }), wall = aged('#857a6c', { planks: 8, rust: 1.5, rx: 3 }), post = aged('#5d5148', { planks: 2, rust: 1 }), dark = aged('#453a30', { planks: 3, rust: 1 });
  const put = (w, h, d, m, x, yy, z) => add(box(w, h, d), m, x, y + yy, z, parent);
  put(7, .14, 4.4, floor, 12, .12, 14.5);
  for (const x of [8.8, 12, 15.2]) for (const z of [12.7, 16.3]) if (x !== 12 || z > 14) { put(.16, 2.6, .16, post, x, 1.4, z).rotation.z = rnd(-.035, .035); put(.24, .1, .24, dark, x, .24, z); }
  put(6.5, .14, .12, dark, 12, 2.62, 12.7); put(6.5, .14, .12, dark, 12, 2.62, 16.3);
  for (let i = 0; i < 6; i++) put(rnd(.5, 1.3), .03, .22, dark, rnd(9.4, 14.6), .2, rnd(12.6, 14.6)).rotation.set(rnd(-.04, .04), rnd(-.3, .3), rnd(-.05, .05));   // 浮いた床板
  const tin = aged('#77716a', { ribs: 9, rust: 3.2 });                        // 傷んだ壁を錆びたトタンで継ぎ当て
  for (const [px, py, w, h, r] of [[9.6, .9, 1.1, 1.3, .06], [14.3, 1.3, .9, 1.5, -.08], [12.4, .55, 1.4, .7, .03]]) put(w, h, .03, tin, px, py, 16.35).rotation.z = r;
  put(6.6, .06, 1.3, tin, 12, 2.98, 16).rotation.x = -.09;
  put(.12, 1.7, .08, dark, 15.35, 1.0, 16.1).rotation.z = .42;                // 傾きを支える筋かい
  put(6.4, 1.9, .1, wall, 12, 1.15, 16.42);                                  // 奥の板壁と棚
  for (const h of [1.25, 1.7]) { put(4.4, .05, .24, dark, 11.6, h, 16.24); for (let i = 0; i < 12; i++) add(new THREE.CylinderGeometry(.055, .055, .24, 10), phong([0x44684f, 0x9c8740, 0x46617d, 0x8a5548][i % 4], 50), 9.7 + i * .34, y + h + .15, 16.24, parent); }
  put(4.6, .08, .7, floor, 11.4, 1.08, 15.2); put(4.5, .86, .1, wall, 11.4, .62, 15.5);                                       // カウンター
  for (let i = 0; i < 10; i++) {                                             // 色あせて破れた紅白の日よけ
    const col = aged(i % 2 ? '#c2baa8' : '#96685c', { rust: 1.1 }, { side: THREE.DoubleSide }), x = 8.63 + i * .75, L = i === 3 ? 4.3 : 5.1;
    const r = add(box(.75, .05, L), col, x, y + 2.86 + (5.1 - L) * .035, 14.45 + (5.1 - L) / 2, parent); r.rotation.set(-.07, 0, rnd(-.025, .025));
    if (i === 3 || i === 7) { if (i === 7) put(.3, .42, .02, col, x + .12, 2.45, 11.9).rotation.z = .25; continue; }   // ちぎれた垂れ
    put(.75, rnd(.14, .22), .03, col, x, 2.58, 11.9); add(new THREE.CircleGeometry(.375, 16, Math.PI, Math.PI), col, x, y + 2.49, 11.885, parent).scale.y = rnd(.2, .48);
  }
  const sign = (w, h, x, yy, z, cw, ch, draw) => { const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: canvasTex(cw, ch, draw, 1, 1), side: THREE.DoubleSide }), x, y + yy, z, parent); m.rotation.y = Math.PI; return m; };
  sign(2, .5, 12, 2.3, 12.55, 256, 64, c => { c.fillStyle = '#cdc5ae'; c.fillRect(0, 0, 256, 64); c.strokeStyle = '#6a4d33'; c.lineWidth = 6; c.strokeRect(3, 3, 250, 58); c.fillStyle = '#1d4a78'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('海の家', 128, 34); for (let i = 0; i < 320; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '120,62,26' : '205,197,174'},${rnd(.35, .9)})`; c.fillRect(rnd(0, 256), rnd(0, 64), rnd(1, 9), rnd(1, 5)); } for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(122,66,30,.45)'; c.fillRect(rnd(0, 256), rnd(0, 30), rnd(1, 3), rnd(12, 40)); } }).rotation.z = -.05;   // 看板は少し傾いて
  add(cylg(.025, .025, 1.9, 8), aged('#8c8a86', { rust: 2 }), 8.2, y + .95, 12.2, parent);                                              // 氷の旗
  sign(.55, .7, 8.5, 1.5, 12.2, 64, 80, c => { c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, 64, 80); c.fillStyle = '#2f79c0'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(8 + i * 16, 70, 10, 0, 7); c.fill(); } c.fillRect(0, 70, 64, 10); c.fillStyle = '#c4322a'; c.font = 'bold 46px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('氷', 32, 34); for (let i = 0; i < 170; i++) { c.fillStyle = `rgba(${Math.random() < .35 ? '130,84,40' : '222,214,196'},${rnd(.3, .75)})`; c.fillRect(rnd(0, 64), rnd(0, 80), rnd(1, 5), rnd(1, 4)); } });
  for (const x of [9.6, 13.9]) { put(1.5, .08, .4, floor, x, .62, 13.3); for (const s of [-1, 1]) put(.08, .4, .34, dark, x + s * .62, .4, 13.3); }   // 縁台
}
function parasol(parent, x, z) {                                             // 紅白のビーチパラソル: 張った布、骨、石突き
  const g = new THREE.Group(); g.position.set(x, DECK, z); g.rotation.z = .08; parent.add(g);
  const steel = phong(0xc8ced2, 90), R = 1.25, H = 2.2, at = (a, t, drop) => V(Math.cos(a) * R * t, H - .5 * t * t - drop, Math.sin(a) * R * t);
  add(cylg(.025, .028, H, 10), steel, 0, H / 2, 0, g); add(new THREE.SphereGeometry(.05, 10, 8), steel, 0, H + .05, 0, g);
  for (let k = 0; k < 8; k++) {
    const pos = [], idx = [], S = 4, T = 5;
    for (let j = 0; j <= T; j++) for (let i = 0; i <= S; i++) { const u = i / S, a = (k + u) / 8 * Math.PI * 2, t = j / T, p = at(a, t, Math.sin(Math.PI * u) * .07 * t * t); pos.push(p.x, p.y, p.z); }
    for (let j = 0; j < T; j++) for (let i = 0; i < S; i++) { const o = j * (S + 1) + i, n = o + S + 1; idx.push(o, o + 1, n, o + 1, n + 1, n); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    add(geo, lam(k % 2 ? 0xf3f1ea : 0xc4392b, { side: THREE.DoubleSide }), 0, 0, 0, g);
    const a = k / 8 * Math.PI * 2;
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(a, 0, .02), at(a, .5, .02), at(a, 1, .02)]), 8, .008, 5), steel, 0, 0, 0, g);
  }
}
function rowBoat(parent, x, z) {                                             // 引き上げた木の舟: 中が空いた船体、ふなべり、腰かけ、櫂
  const g = new THREE.Group(); g.position.set(x, DECK, z); parent.add(g);
  const N = 20, M = 10, half = u => .66 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), u > 0 ? 2.2 : 4)), .6) * (u < -.9 ? .8 : 1), sheer = u => .48 + .16 * u * u * (u > 0 ? 1.4 : .5);
  const shell = (inset, col, flip) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, w = Math.max(0, half(u) - inset), s = sheer(u);
      for (let j = 0; j <= M; j++) { const a = j / M * Math.PI - Math.PI / 2; pos.push(u * (1.65 - inset), s - (s - .03 - inset) * Math.pow(Math.cos(a), .7), Math.sin(a) * w); uv.push(j / M * 2, u); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const o = i * (M + 1) + j, n = o + M + 1; flip ? idx.push(o, o + 1, n, o + 1, n + 1, n) : idx.push(o, n, o + 1, o + 1, n, n + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    add(geo, lam(col, { map: plankTex(1, 2), side: THREE.DoubleSide }), 0, 0, 0, g);
  };
  shell(0, 0x3a7894); shell(.06, 0xb89770, true);
  const rail = lam(0xe8e4d8);
  for (const s of [-1, 1]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => { const u = i / 8 - 1; return V(u * 1.62, sheer(u), s * (half(u) - .02)); })), 48, .038, 8), rail, 0, 0, 0, g);
  const wood = lam(0x9a7a55, { map: plankTex(1, 1) });
  for (const u of [-.5, .12, .62]) add(box(.26, .045, half(u) * 1.9), wood, u * 1.65, .38, 0, g);
  for (const s of [-1, 1]) { const oar = new THREE.Group(); oar.position.set(-.15, .5 + s * .01, s * .2); oar.rotation.y = s * .09; g.add(oar); add(cylg(.022, .022, 2.3, 8), wood, 0, 0, 0, oar).rotation.z = Math.PI / 2; add(box(.55, .025, .15), wood, 1.3, 0, 0, oar); }
}
{ const [, river, beach, offshore] = scenery, stone = lam(0x8d8a80), steel = phong(0x555a60, 60), red = phong(0xb03a2a, 35), wood = lam(0x6a4d33), white = phong(0xeceff1, 50);
  // 河口: 大きな水門、草の堤、木立、葦、流木
  for (let x = -24; x <= 24; x += 8) { add(box(1.6, 7, 3), stone, x, 2.4, -44, river); add(box(2.2, .5, 3.4), stone, x, 6.1, -44, river); }
  for (let x = -20; x <= 20; x += 8) { add(box(6.4, 3.2, .5), red, x, 1.3, -44, river); for (const y of [.6, 1.5, 2.4]) add(box(6.4, .12, .2), steel, x, y, -43.7, river); for (const s of [-2, 2]) add(cylg(.08, .08, 3, 8), steel, x + s, 4.3, -44, river); }
  add(box(50, .35, 2.6), stone, 0, 5.2, -44, river); for (let x = -25; x <= 25; x += 1.6) add(box(.08, 1, .08), steel, x, 5.85, -42.8, river); add(box(50, .08, .08), steel, 0, 6.35, -42.8, river);
  for (const side of [-1, 1]) {
    const bank = add(cylg(5, 5, 54, 20), lam(0x58733a), side * 25, -2.4, -28, river); bank.rotation.x = Math.PI / 2;
    const bankY = x => -2.4 + Math.sqrt(Math.max(0, 25 - (Math.abs(x) - 25) ** 2)) - .15;
    const spot = (x, z, h) => ({ x, y: bankY(x), z, h });
    Foliage.scatter(river, 'rock', Array.from({ length: 40 }, () => ({ x: side * rnd(20.3, 21.6), y: rnd(-.1, .25), z: rnd(-50, -1), s: rnd(.25, .75) })));
    Foliage.plant(river, 'oak', Array.from({ length: 24 }, () => spot(side * rnd(22.5, 28), rnd(-50, -2.5), rnd(2.8, 5))));
    const groves = side < 0 ? [[24, -20], [26, -7]] : [[25, -33], [24.5, -12]];                   // 竹林はかたまって生える
    Foliage.plant(river, 'bamboo', groves.flatMap(([gx, gz]) => Array.from({ length: 28 }, () => spot(side * clamp(gx + rnd(-2.4, 2.4), 22.2, 28.5), gz + rnd(-4, 4), rnd(4.5, 7.5)))));
    for (let i = 0; i < 420; i++) { const r = add(cylg(.006, .018, rnd(.7, 1.9), 4), lam(Math.random() < .5 ? 0x9a9248 : 0x6f8a3a), side * rnd(13.5, 20), rnd(.2, .6), rnd(-28, -2), river); r.rotation.z = rnd(-.22, .22); }
  }
  for (let i = 0; i < 7; i++) { const g = floaters(rnd(-12, 12), rnd(-28, -16), river); const l = add(cylg(.09, .13, rnd(1, 2.4), 7), wood, 0, .02, 0, g); l.rotation.set(Math.PI / 2, 0, rnd(0, 3)); }
  const colors = [0xd8b21c, 0x23806a, 0xc0392b, 0x1f5fa8, 0xe8772a];
  // 砂浜: 波打ち際へ下る砂、寄せる白波、松の岬、流木と貝、パラソル
  {
    // 砂と草の境目: 波打ち際の近くは砂、両脇と奥へ行くほど草。境目はまだらに、ゆるやかに混ぜる
    const sandMap = canvasTex(256, 256, c => {
      c.fillStyle = '#d9c598'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 26; i++) { const x = rnd(0, 256), y = rnd(0, 256), r = rnd(14, 48), col = Math.random() < .5 ? '150,122,82' : '242,228,190';
        for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { const gr = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, `rgba(${col},.13)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } }
      for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < .5 ? `rgba(90,70,45,${rnd(.08, .28)})` : `rgba(255,248,225,${rnd(.1, .35)})`; const s = rnd(.8, 2); c.fillRect(rnd(0, 256), rnd(0, 256), s, s); }
    }, .22, .22), SAND = new THREE.Color(0xd9c598), GRASS = new THREE.Color(0x7f9255);
    const patch = (x, z) => Math.sin(x * .53 + z * .31) * Math.sin(x * .17 - z * .47) * 3 + Math.sin(x * 1.3 - z * .9) * Math.sin(x * .7 + z * 1.6) * 1.4;
    const inland = (x, z) => { const n = patch(x, z), t = clamp(Math.max((Math.abs(x) - 31 + n) / 12, (z - 22 + n) / 11), 0, 1); return t * t * (3 - 2 * t); };
    const tintOf = c => [c.r / SAND.r, c.g / SAND.g, c.b / SAND.b];           // 地面の色 → 砂の絵に掛ける倍率
    const groundColor = (x, z) => SAND.clone().lerp(GRASS, inland(x, z));
    { // 砂: 陸から波打ち際、水の中へと一続き。水の中は深くなるほど透けて消える
      const prof = [[30, DECK], [28, DECK], [26, DECK], [24, DECK], [22, DECK], [20, DECK], [18, DECK], [8, DECK], [3.4, DECK], [2.2, DECK - .06], [1.2, 1.09], [0, .69], [-1.1, .29], [-1.87, 0]];
      const X = 90, pos = [], color = [], uv = [], idx = [];
      for (let i = 0; i <= X; i++) for (const [z, y] of prof) {
        const x = -45 + i, wet = clamp((.42 - y) / .42, 0, 1), k = 1 - wet * .3, alpha = y >= 0 ? 1 : clamp(1 + y / 1.3, 0, 1);
        pos.push(x, y, z); uv.push(x, z); const g = z > -1 ? tintOf(groundColor(x, z)) : [1, 1, 1];
        color.push(k * g[0], k * (1 - wet * .04) * g[1], k * (1 - wet * .12) * g[2], y >= 0 ? 1 : alpha * clamp((45 - Math.abs(x)) / 5, 0, 1));
      }
      const M = prof.length;
      for (let i = 0; i < X; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      add(g, new THREE.MeshLambertMaterial({ map: sandMap, vertexColors: true, transparent: true, side: THREE.DoubleSide }), 0, 0, 0, beach).renderOrder = 1;
    }
    beach.add(...surf.map(w => w.mesh));
    // 両脇の浜: 波打ち際から陸へ向かって、濡れた砂 → 乾いた砂 → 砂丘の草 → 松林 と高くなる
    const shoreX = z => 30 + 6 * clamp(-z / 70, 0, 1) + Math.sin(z * .11) * 2.6 + Math.sin(z * .29) * 1.1;   // 波打ち際の線(沖へ行くほど少し開く)
    const headY = (d, z) => (d < 0 ? d * .3 : d < 13 ? d * .075 : .975 + (Math.min(d - 13, 34) * .15 + Math.sin(d * .35 + z * .13) * .5 + Math.sin(z * .21) * .4) * clamp(-z / 16, 0, 1)) * clamp((z + 96) / 26, 0, 1)
      + DECK * clamp((z + 9) / 8, 0, 1) * clamp((d - 6) / 8, 0, 1) - .05;           // 手前の浜へはなだらかにつなぐ
    // 浜の左右の端は、手前の浜と同じ高さの平らな陸にして、浜の奥の陸(z = 30)まで続ける
    const landY = (d, z) => { const h = headY(d, z), k = clamp((z + 12) / 11, 0, 1); return h + (Math.min(h, DECK - .03 + clamp((z - 8) / 20, 0, 1) * .03) - h) * k; };
    const col = { wet: new THREE.Color(0x9a845c), dry: new THREE.Color(0xdcc897), grass: new THREE.Color(0x8c9a58), deep: new THREE.Color(0x4c6a3a) };
    { // 水の中の海底: 手前の浜からの深さと、左右の浜からの深さの浅い方。境目のない1枚の面にする
      const bed = [[-1.87, 0], [-2.8, -.26], [-4, -.55], [-5.5, -.9], [-7.5, -1.4], [-10, -1.9]];
      const beachY = z => { for (let i = 1; i < bed.length; i++) if (z >= bed[i][0]) { const [z0, y0] = bed[i - 1], [z1, y1] = bed[i]; return y0 + (y1 - y0) * (z - z0) / (z1 - z0); } return -1.9; };
      const zs = [-1.87, -2.3, -2.8, -3.4, -4, -4.7, -5.5, -6.5, -7.5, -8.7, -10]; for (let z = -11.5; z > -80; z -= 1.5) zs.push(z);
      const X = 110, pos = [], color = [], uv = [], idx = [];
      for (let i = 0; i <= X; i++) for (const z of zs) {
        const x = -55 + i, d = Math.abs(x) - shoreX(z), side = d * .17 - .03 - clamp((-70 - z) / 8, 0, 1) * 2;
        const y = Math.min(Math.max(beachY(z), side), d > 0 ? -.09 : 0), wet = clamp((.42 - y) / .42, 0, 1), k = 1 - wet * .3;
        pos.push(x, y, z); uv.push(x, z); color.push(k, k * (1 - wet * .04), k * (1 - wet * .12), clamp(1 + y / 1.3, 0, 1));
      }
      const M = zs.length;
      for (let i = 0; i < X; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      add(g, new THREE.MeshLambertMaterial({ map: sandMap, vertexColors: true, transparent: true, side: THREE.DoubleSide }), 0, 0, 0, beach).renderOrder = 1;
    }
    for (const side of [-1, 1]) {
      const X = 60, Z = 94, pos = [], color = [], uv = [], idx = [], c = new THREE.Color();
      for (let i = 0; i <= X; i++) for (let j = 0; j <= Z; j++) {
        const d = Math.pow(i / X, 1.7) * 167, z = -96 + j / Z * 126, n = Math.sin(d * 1.7 + z * .9) * Math.sin(d * .6 - z * 1.3);
        pos.push(side * (shoreX(z) + d), landY(d, z), z);
        if (d < 2.2) c.copy(col.wet).lerp(col.dry, clamp((d - .8) / 1.4, 0, 1));
        else c.copy(col.dry).lerp(col.grass, clamp((d - 8 + n * 4 + patch(side * d, z)) / 10, 0, 1)).lerp(col.deep, clamp((d - 19 + n * 4) / 6, 0, 1));
        c.multiplyScalar(1 + n * .06);
        const x = side * (shoreX(z) + d); c.lerp(groundColor(x, z), clamp((z + 14) / 13, 0, 1));   // 手前は、砂浜と同じ混ぜ方にして境目を消す
        color.push(...tintOf(c)); uv.push(x, z);
      }
      for (let i = 0; i < X; i++) for (let j = 0; j < Z; j++) { const a = i * (Z + 1) + j, b = a + Z + 1; if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals(); add(g, new THREE.MeshLambertMaterial({ map: sandMap, vertexColors: true }), 0, 0, 0, beach);
      Foliage.plant(beach, 'pine', Array.from({ length: 62 }, () => { const d = rnd(16, 46), z = rnd(-72, -3); return { x: side * (shoreX(z) + d), y: landY(d, z) - .15, z, h: rnd(2.6, 5) }; }));   // 松は波打ち際から 16m 以上、陸の奥に
      const onSide = (d0, d1, z0, z1, size, lift) => () => { const d = rnd(d0, d1), z = rnd(z0, z1); return { x: side * (shoreX(z) + d), y: landY(d, z) + (lift || 0), z, s: size() }; };
      const many = (n, f) => Array.from({ length: n }, f);
      Foliage.scatter(beach, 'grass', many(110, onSide(9, 20, -70, -2, () => rnd(.8, 1.4))));
      Foliage.scatter(beach, 'rock', many(14, onSide(-.6, 1.6, -60, -6, () => rnd(.3, .9))));
      Foliage.plant(beach, 'pine', many(34, () => { const d = rnd(22, 52), z = rnd(-2, 29); return { x: side * (shoreX(z) + d), y: landY(d, z) - .15, z, h: rnd(2.8, 5) }; }));   // 左右の端の松林
      Foliage.scatter(beach, 'drift', many(9, onSide(2, 8, -55, -3, () => rnd(.9, 1.5))));                      // 打ち上げられた流木
      for (let z = -68; z < -1; z += 2.4) {                                 // 波打ち際の白波
        const foam = add(new THREE.SphereGeometry(1, 8, 5), new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: .55, depthWrite: false }), side * (shoreX(z) - .1 + rnd(-.3, .3)), .02, z, beach);
        foam.scale.set(rnd(.12, .3), .02, rnd(1, 1.8));
      }
    }
    const backY = z => DECK + Math.max(0, z - 34) * .16;                    // 浜の奥は陸が続き、少しずつ高くなる
    { const g = new THREE.PlaneGeometry(2, 1, 200, 70), P = g.attributes.position, U = g.attributes.uv, color = [];   // 手前ほど細かく割る
      for (let i = 0; i < P.count; i++) {
        const u = P.getX(i), x = Math.sign(u) * Math.pow(Math.abs(u), 1.5) * 260, z = 29.5 + Math.pow(.5 - P.getY(i), 1.8) * 260;
        P.setXYZ(i, x, backY(z) - (z < 30 ? .05 : -.01), z); U.setXY(i, x, z); color.push(...tintOf(groundColor(x, z)));
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.computeVertexNormals();
      add(g, new THREE.MeshLambertMaterial({ map: sandMap, vertexColors: true, side: THREE.DoubleSide }), 0, 0, 0, beach); }
    { // 草の株: 草の色の所ほど密に。境目はまばらにして、砂になじませる
      const groundH = (x, z) => Math.max(z >= 29.5 ? backY(z) : -9, Math.abs(x) <= 45 && z > -1 ? DECK : -9, landY(Math.abs(x) - shoreX(Math.min(z, 30)), z));
      const list = [], sow = (count, x0, x1, z0, z1, s0, s1, mirror) => { for (let n = 0, tries = 0; n < count && tries < count * 8; tries++) {
        const x = rnd(x0, x1) * (mirror && Math.random() < .5 ? -1 : 1), z = rnd(z0, z1), d = Math.abs(x) - shoreX(z);
        const t = z > -12 ? inland(x, z) : clamp((d - 9) / 8, 0, 1);
        if (Math.random() > t * t + (t > .05 ? .06 : 0)) continue;
        list.push({ x, y: groundH(x, z), z, s: rnd(s0, s1) * (.6 + .4 * t) }); n++;
      } };
      sow(1600, -45, 45, 19, 36, .35, .75); sow(1200, 27, 58, -12, 26, .4, .8, true);
      sow(700, -60, 60, 36, 55, .55, 1); sow(600, 38, 62, -65, -10, .6, 1, true);
      Foliage.grass(beach, list);
    }
    Foliage.plant(beach, 'pine', Array.from({ length: 190 }, () => { const x = rnd(-60, 60), z = rnd(33, 66); return { x, y: backY(z) - .15, z, h: rnd(3.2, 5.6) }; }));   // 浜の奥(陸側)の松林
    Foliage.scatter(beach, 'drift', Array.from({ length: 4 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(3.5, 11), y: DECK - .02, z: rnd(2.3, 4), s: rnd(.6, .95) })));
    const groundAt = z => z < 2.2 ? -.6 + (z + 3.5) / 5.7 * 2.1 : DECK;
    Foliage.scatter(beach, 'shell', Array.from({ length: 70 }, () => { const z = rnd(-.2, 2.1); return { x: rnd(-9, 9), y: groundAt(z) + .004, z, s: rnd(.7, 1.3) }; }));
    Foliage.scatter(beach, 'star', Array.from({ length: 5 }, () => { const z = rnd(-.4, 1.8); return { x: (Math.random() < .5 ? -1 : 1) * rnd(2.5, 10), y: groundAt(z) + .004, z, s: rnd(.8, 1.2) }; }));
    parasol(beach, -4.6, 1.2);
    cooler(1.9, 1.3, beach); bucket(-1.6, 1.3, 0x2f6fb5, beach);
  }
  // 沖の消波ブロック: 積み上がったテトラ、大きな灯台と島（陸は見えない）
  const leg = cylg(.2, .5, 1.5, 8), up = V(0, 1, 0), dirs = [V(0, 1, 0), V(.943, -.333, 0), V(-.471, -.333, .816), V(-.471, -.333, -.816)];
  const tetSkinb8b5a9 = tetraMat(0xb8b5a9);
  const tetra = (x, y, z, k) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rnd(0, 6), rnd(0, 6), 0); g.scale.setScalar(k); offshore.add(g); for (const d of dirs) { const m = add(leg, tetSkinb8b5a9, d.x * .65, d.y * .65, d.z * .65, g); m.quaternion.setFromUnitVectors(up, d); } };
  for (const side of [-1, 1]) for (let i = 0; i < 90; i++) { const u = Math.random(); tetra(side * (12.5 + u * 8 + rnd(0, 1.5)), -.6 + u * rnd(1.5, 4), rnd(-30, -1), rnd(.9, 1.6)); }
  { // 大きな灯台の下の堤防: 海底から立つコンクリートの堤体を沖の右手へ延ばし、外海側に胸壁、両側と先端に消波ブロック
    const cap = lam(0xaaa89e);
    concreteBox(152, 5.6, 5, 84, -1, -44, offshore);                             // 上面は y = 1.8(x: 8〜160)
    concreteBox(142, .7, .8, 89, 2.15, -46.1, offshore);                         // 胸壁
    add(cylg(2.6, 2.9, .4, 24), cap, 15, 1.9, -44, offshore);                   // 灯台の土台(上面 y = 2.1)
    for (let x = 8; x < 66; x += 1.6) for (const s of [-1, 1]) tetra(x + rnd(-.5, .5), rnd(-.3, .7), -44 + s * rnd(3, 4), rnd(1, 1.35));
    for (let i = 0; i < 14; i++) tetra(rnd(5.5, 8), rnd(-.3, .8), rnd(-47, -41), rnd(1, 1.35));
  }
  lighthouse(offshore, 15, 2.05, -44, 15.2, 1.75, '#ecebe4');
  for (const [x, z, r] of [[-130, -300, 34], [-92, -320, 20], [190, -360, 46]]) { const m = add(new THREE.SphereGeometry(r, 20, 10), lam(0x42604a), x, -r * .45, z, offshore); m.scale.y = .8; }
}
// 散策できる陸地（河口・砂浜・消波ブロック）
{ const [, river, beach, offshore] = scenery, wood = lam(0x6a4d33), dark = lam(0x4a3524), white = phong(0xeceff1, 40), red = phong(0xb03a2a, 30), stone = lam(0x8d8a80);
  // 河口: 草の土手、土の道、木立、葦の株、漁小屋、ベンチ
  add(box(60, .03, 29), lam(0xffffff, { map: canvasTex(256, 256, speckle('#62813c'), 22, 11) }), 0, DECK + .01, 15.2, river);
  add(box(60, .02, 2.4), lam(0xffffff, { map: canvasTex(256, 256, speckle('#9c8257'), 24, 1) }), 0, DECK + .035, 3.6, river);
  { // 草の株(道と小屋・ベンチはよける)
    const list = [], sow = (count, x0, x1, z0, z1, s0, s1) => { for (let n = 0; n < count;) { const x = rnd(x0, x1), z = rnd(z0, z1);
      if ((z > 2.2 && z < 5) || (Math.abs(x - 12) < 3 && Math.abs(z - 15.5) < 2.6) || (Math.abs(x + 11.8) < 1.4 && Math.abs(z - 7) < .8)) continue;
      list.push({ x, y: DECK + .02, z, s: rnd(s0, s1) }); n++; } };
    sow(1500, -29, 29, .9, 27, .18, .42); sow(900, -30, 30, 26, 40, .45, .85); sow(400, -55, 55, 38, 58, .6, 1);
    Foliage.grass(river, list);
  }
  for (let i = 0; i < 60; i++) add(new THREE.SphereGeometry(.035, 6, 4), lam(Math.random() < .5 ? 0xf2d94a : 0xf4f4f0), rnd(-26, 26), DECK + .09, rnd(5, 24), river);
  Foliage.plant(river, 'oak', Array.from({ length: 11 }, (_, i) => ({ x: -26 + i * 5.2, y: DECK, z: rnd(24.5, 28.5), h: rnd(3.6, 5.4) })));
  add(box(520, .1, 240), lam(0x66843f), 0, DECK - .07, 149, river);             // 土手の奥も陸が続く
  for (const s of [-1, 1]) add(box(230, 4, 91), lam(0x58733a), s * 144, DECK - 2.05, -16, river);   // 土手の外側も陸(z: -61〜29.5)
  Foliage.plant(river, 'bamboo', Array.from({ length: 110 }, () => ({ x: (Math.random() < .5 ? -1 : 1) * rnd(3, 28), y: DECK - .02, z: rnd(28.6, 37), h: rnd(5.5, 8.5) })));
  Foliage.plant(river, 'oak', Array.from({ length: 34 }, () => ({ x: rnd(-48, 48), y: DECK - .02, z: rnd(40, 66), h: rnd(5, 8) })));
  add(box(5, 2.4, 4), aged('#80684e', { planks: 9, rust: .5, rx: 2 }), 12, DECK + 1.2, 15.5, river); const roof = add(new THREE.ConeGeometry(4.1, 1.5, 4), aged('#5c6062', { ribs: 24, rust: 2.2, rx: 2 }), 12, DECK + 3.15, 15.5, river); roof.rotation.y = Math.PI / 4; add(box(1.1, 1.7, .08), aged('#4d3a2a', { planks: 5, rust: .6 }), 12, DECK + .85, 13.47, river);
  add(box(2.2, .1, .6), wood, -11.8, DECK + .5, 7, river); add(box(2.2, .5, .08), wood, -11.8, DECK + .85, 7.34, river); for (const s of [-1, 1]) add(box(.12, .5, .5), dark, -11.8 + s * .95, DECK + .25, 7, river);
  // 砂浜: 海の家、引き上げた舟、流木、浜の草、足あと
  umiHouse(beach); rowBoat(beach, -10.7, 6);
  Foliage.scatter(beach, 'drift', Array.from({ length: 10 }, () => ({ x: rnd(-21, 21), y: DECK - .01, z: rnd(3.5, 22), s: rnd(.6, 1) })));
  Foliage.scatter(beach, 'grass', Array.from({ length: 130 }, () => ({ x: rnd(-28, 28), y: DECK, z: rnd(17, 30), s: rnd(.7, 1.1) })));
  // 足あと: かかと、土踏まず、指の跡
  { const c = canvasTex(64, 128, g => { g.clearRect(0, 0, 64, 128); g.fillStyle = 'rgba(140,108,62,.42)'; const oval = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
      oval(32, 100, 15, 19); oval(38, 74, 8, 16); oval(32, 46, 21, 17); [[14, 21, 8], [28, 14, 6], [39, 15, 5], [48, 20, 4.5], [55, 27, 4]].forEach(([x, y, r]) => oval(x, y, r, r * 1.15)); }, 1, 1);
    const m = new THREE.MeshLambertMaterial({ map: c, transparent: true, depthWrite: false });
    for (let i = 0; i < 34; i++) { const f = add(new THREE.PlaneGeometry(.17, .34), m, -2 + (i % 2) * .28 + Math.sin(i * .2) * 1.5, DECK + .012, 2.6 + i * .5, beach); f.rotation.set(-Math.PI / 2, 0, -Math.cos(i * .2) * .6); f.scale.x = i % 2 ? -1 : 1; } }
  // 沖の消波ブロック: コンクリートの上面を囲むテトラ、手すり、灯標
  const leg = cylg(.2, .5, 1.5, 8), up = V(0, 1, 0), dirs = [V(0, 1, 0), V(.943, -.333, 0), V(-.471, -.333, .816), V(-.471, -.333, -.816)];
  const tetSkinc0bdb1 = tetraMat(0xc0bdb1);
  const tetra = (x, y, z, k) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rnd(0, 6), rnd(0, 6), 0); g.scale.setScalar(k); offshore.add(g); for (const d of dirs) { const m = add(leg, tetSkinc0bdb1, d.x * .65, d.y * .65, d.z * .65, g); m.quaternion.setFromUnitVectors(up, d); } };
  for (const s of [-1, 1]) for (let i = 0; i < 60; i++) tetra(s * rnd(20.8, 28.5), DECK + rnd(.1, 1.3), rnd(1.5, 26), rnd(.8, 1.3));
  for (let i = 0; i < 110; i++) tetra(rnd(-22, 22), DECK + rnd(.1, 1.6), rnd(15.8, 24), rnd(.8, 1.3));
  for (let x = -18; x <= 18; x += 3) { if (Math.abs(x) < 4) continue; add(cylg(.04, .04, .9, 8), phong(0xaab2b8, 80), x, DECK + .45, .55, offshore); }
  for (const s of [-1, 1]) add(box(14, .06, .06), phong(0xaab2b8, 80), s * 11, DECK + .9, .55, offshore);
  add(cylg(.7, .9, 4, 16), white, 11.3, DECK + 2, 10.3, offshore); add(cylg(.75, .75, .5, 16), red, 11.3, DECK + 2.6, 10.3, offshore); add(new THREE.ConeGeometry(.75, .8, 16), red, 11.3, DECK + 4.4, 10.3, offshore);
  for (let x = -18; x <= 18; x += 6) add(box(.08, .01, 13), lam(0x6f6e68), x, DECK + .006, 7.5, offshore);
  for (let i = 0; i < 9; i++) add(cylg(rnd(.2, .7), rnd(.2, .7), .008, 12), phong(0x2c4652, 120), rnd(-16, 16), DECK + .007, rnd(1.5, 12), offshore);
}
// 火力発電所: 対岸のボイラー建屋と紅白の煙突、燃料タンク、鉄塔、温排水の吐き口。手前は構内の舗装と配管
const smoke = [];
let smokeT = 0;
const puffTex = [0, 1, 2, 3].map(() => { const t = canvasTex(128, 128, c => {       // 煙のひと固まり: ふちのぼやけた小さな玉を寄せ集める
  for (let i = 0; i < 60; i++) { const a = rnd(0, 6.3), R = Math.pow(Math.random(), .7) * 38, x = 64 + Math.cos(a) * R, y = 64 + Math.sin(a) * R, r = rnd(9, 24), v = Math.round(clamp(236 - (y - 64) * .7 + rnd(-10, 10), 180, 255)), g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v + 3},.46)`); g.addColorStop(1, `rgba(${v},${v},${v + 3},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
}); return t; });
// ---------------- 火力発電所 ----------------
// 海沿いの発電所: ボイラー建屋と長いタービン建屋、鉄骨に支えられた煙突、燃料タンク、配管の架台、荷揚げの桟橋、送電鉄塔
function thermalPlant(plant) {
  const Y = 1.7, white = aged('#dfe1dc', { rust: .25, ribs: 24, rx: 4 }), blue = aged('#4f86b0', { rust: .25, ribs: 16, rx: 2 }), grey = aged('#a9b0b2', { rust: .5, ribs: 12, rx: 3 }),
    red = aged('#b4483a', { rust: .5 }), tank = aged('#e6e5de', { rust: .35, rx: 4 }), glass = phong(0x2c4356, 130), dark = lam(0x2e3438), steel = phong(0x9aa3a8, 60), pipe = phong(0xc8ccc8, 70), ochre = phong(0xc9a227, 40);
  const put = (w, h, d, m, x, y, z) => add(box(w, h, d), m, x, y, z, plant);
  // 鉄骨はまとめて描く: [始点, 終点, 太さ]
  const struts = (list, mat) => { const mesh = new THREE.InstancedMesh(box(1, 1, 1), mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
    list.forEach(([a, b, t], i) => { const d = b.clone().sub(a), L = d.length(); q.setFromUnitVectors(up, d.normalize()); mesh.setMatrixAt(i, m.compose(a.clone().add(b).multiplyScalar(.5), q, V(t, L, t))); });
    mesh.frustumCulled = false; plant.add(mesh); };
  const tower = (x, z, h, w0, w1, n, t, mat, mat2) => {                       // 先細りの四角いトラス。段ごとに紅白を塗り分けられる
    const sets = [[], []], at = (k, i) => { const w = w0 + (w1 - w0) * k / n; return V(x + (i === 1 || i === 2 ? w : -w), Y + h * k / n, z + (i > 1 ? w : -w)); };
    for (let k = 0; k < n; k++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, L = sets[mat2 ? k % 2 : 0]; L.push([at(k, i), at(k + 1, i), t], [at(k, i), at(k + 1, j), t * .5], [at(k, j), at(k + 1, i), t * .5], [at(k + 1, i), at(k + 1, j), t * .6]); }
    struts(sets[0], mat); if (mat2) struts(sets[1], mat2);
  };
  for (const x of [-20, 6]) {                                                 // ボイラー建屋: 白い壁に青い帯、鉄骨の外枠、屋上の機器
    put(15, 15, 9, white, x, Y + 7.5, -61); put(15.2, 2.2, 9.2, blue, x, Y + 13.4, -61); put(6, 12, .3, blue, x - 2.5, Y + 6, -56.4); put(12, 2.4, 7, grey, x, Y + 16.2, -61);
    for (let k = -6; k <= 6; k += 2) put(.14, 2.3, .2, white, x + k, Y + 13.4, -56.35);
    for (let k = 0; k < 4; k++) put(3.6, .5, .1, glass, x + 3.4, Y + 2.4 + k * 2.7, -56.45);
    const frame = []; for (const fx of [x - 9, x + 9]) { for (let k = 0; k <= 5; k++) { frame.push([V(fx, Y + k * 3, -58), V(fx, Y + k * 3, -64), .14]); if (k < 5) frame.push([V(fx, Y + k * 3, -58), V(fx, Y + k * 3 + 3, -64), .1]); frame.push([V(fx, Y + k * 3, -58), V(x + Math.sign(fx - x) * 7.5, Y + k * 3, -58), .12]); } for (const fz of [-58, -64]) frame.push([V(fx, Y, fz), V(fx, Y + 15, fz), .24]); } struts(frame, steel);
    for (let i = 0; i < 4; i++) add(cylg(.5, .5, 1.3, 12), steel, x - 4 + i * 2.6, Y + 18, -61, plant);
  }
  put(52, 6, 6, white, -7, Y + 3, -53); put(52.4, .5, 6.4, grey, -7, Y + 6.2, -53); put(52.1, .8, 6.1, blue, -7, Y + 4.7, -53);       // タービン建屋
  for (let x = -31; x <= 17; x += 2.4) { put(1.5, .9, .08, glass, x, Y + 2.9, -49.98); put(.3, 6, .12, grey, x + 1.2, Y + 3, -49.97); }
  for (let x = -29; x <= 17; x += 6.5) add(cylg(.55, .65, .8, 12), grey, x, Y + 6.8, -53, plant);
  for (const [x, h, from] of [[-35, 33, -20], [21, 37, 6]]) {                  // 煙突: 二本の筒を紅白の鉄塔が支える
    for (const s of [-1, 1]) { add(cylg(.75, .8, h, 18), grey, x + s * .95, Y + h / 2, -62, plant); add(cylg(.9, .9, 1.4, 18), red, x + s * .95, Y + h - .7, -62, plant); add(cylg(.6, .6, .1, 18), dark, x + s * .95, Y + h + .03, -62, plant); }
    tower(x, -62, h - 3, 4.4, 2, 7, .26, phong(0xb8463a, 40), phong(0xeceee9, 40));
    for (const k of [.36, .64, .86]) put(5.6 - k * 2, .18, 5.6 - k * 2, steel, x, Y + h * k, -62);
    const dir = Math.sign(x - from), len = Math.abs(x - from) - 8; put(len, 2.2, 2.2, grey, from + dir * (7 + len / 2), Y + 8, -62.5); put(.4, 7, .4, steel, from + dir * (7 + len / 2), Y + 3.5, -62.5);   // 煙道
    for (let i = 0; i < 46; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex[i % 4], transparent: true, depthWrite: false, rotation: rnd(0, 6.3) })); plant.add(m);
      smoke.push({ m, x, y: Y + h, k: (i + rnd(-.4, .4)) / 46, ph: rnd(0, 6.3), spin: rnd(-.25, .25), size: rnd(.7, 1.35), side: rnd(-1, 1) }); }
  }
  for (const [x, z, r, h] of [[34, -60, 4.6, 6.5], [45, -59, 4.6, 6.5], [56, -62, 3.6, 5], [-49, -60, 4.2, 6], [-58, -55, 2.4, 4]]) {   // 燃料タンク: 丸屋根、帯、らせん階段、屋上の手すり
    add(cylg(r, r, h, 36), tank, x, Y + h / 2, z, plant); add(new THREE.SphereGeometry(r, 36, 8, 0, Math.PI * 2, 0, Math.PI / 2), tank, x, Y + h, z, plant).scale.y = .32;
    for (const k of [.33, .66, 1]) add(new THREE.TorusGeometry(r + .03, .06, 5, 40), steel, x, Y + h * k, z, plant).rotation.x = Math.PI / 2;
    const stair = []; for (let i = 0; i < 18; i++) { const a = .5 + i / 18 * 2.2, b = .5 + (i + 1) / 18 * 2.2, P = (t, k) => V(x + Math.cos(t) * (r + .3), Y + h * k / 18, z + Math.sin(t) * (r + .3)); stair.push([P(a, i), P(b, i + 1), .22], [P(a, i).add(V(0, .8, 0)), P(b, i + 1).add(V(0, .8, 0)), .07], [P(a, i), P(a, i).add(V(0, .8, 0)), .06]); } struts(stair, dark);
  }
  const rack = [];                                                            // 配管の架台
  for (let x = -56; x <= 56; x += 4) rack.push([V(x, Y, -48.4), V(x, Y + 2.3, -48.4), .18], [V(x, Y, -49.4), V(x, Y + 2.3, -49.4), .18], [V(x, Y + 2.3, -48.4), V(x, Y + 2.3, -49.4), .14]);
  struts(rack, steel);
  for (const [y, z, r, m] of [[2.45, -48.5, .22, pipe], [2.45, -49.2, .3, ochre], [1.5, -48.6, .16, red], [1.5, -49.1, .16, pipe]]) add(cylg(r, r, 113, 10), m, 0, Y + y, z, plant).rotation.z = Math.PI / 2;
  for (const x of [26, 30, 50]) { put(3.4, 2.6, 2.6, grey, x, Y + 1.3, -52); add(cylg(.5, .5, 3.6, 12), steel, x + 1, Y + 3.6, -53, plant); }
  put(26, .5, 3, grey, 40, Y - .2, -44);                                      // 荷揚げ桟橋と荷役アーム
  for (let x = 28; x <= 52; x += 4) for (const z of [-43, -45]) add(cylg(.22, .22, 3.4, 8), dark, x, .1, z, plant);
  for (const x of [34, 38, 42]) { add(cylg(.3, .4, 2.4, 10), ochre, x, Y + 1.2, -44.2, plant); struts([[V(x, Y + 2.4, -44.2), V(x, Y + 4.6, -43.2), .24], [V(x, Y + 4.6, -43.2), V(x, Y + 2.8, -40.6), .18]], ochre); }
  for (const x of [-56, 62]) { tower(x, -68, 24, 2.6, .5, 8, .16, steel); for (const k of [15, 19, 23]) put(k > 20 ? 5 : 7, .14, .14, steel, x, Y + k, -68); }   // 送電の鉄塔
}
{ const plant = scenery[4], concrete = lam(0x9ea3a6), wall = aged('#b9bdb8', { ribs: 20, rust: .9, rx: 3, ry: 2 }), blue = aged('#5b7385', { ribs: 20, rust: 1.4, rx: 3 }), red = aged('#a8493a', { rust: .8, rx: 3 }), white = aged('#d9d8ce', { rust: .7, rx: 3 }), steel = phong(0x7d858c, 60), dark = lam(0x2e3438), yellow = phong(0xe0b020, 40);
  concreteBox(124, 3, 26, 0, .2, -60, plant);                                // 埋立地(上面 y = 1.7)
  thermalPlant(plant);
  for (const x of [-12, -7, 22]) {                                           // 温排水の吐き口と白い泡
    add(box(3.4, 1.8, .6), dark, x, .8, -46.8, plant); add(box(4, .4, 1.4), concrete, x, 1.9, -46.6, plant);
    for (let i = 0; i < 16; i++) { const g = floaters(x + rnd(-1.6, 1.6), rnd(-46, -38), plant); add(new THREE.SphereGeometry(1, 8, 5), new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: .55, depthWrite: false }), 0, .02, 0, g).scale.set(rnd(.3, .9), .02, rnd(.15, .5)); }
  }
  // 構内: 舗装、黄色い線、手すり、配管、変圧器、照明
  add(box(50, .03, 23), lam(0xffffff, { map: canvasTex(256, 256, speckle('#8d9092'), 20, 9) }), 0, DECK + .01, 12, plant);
  add(box(44, .012, .18), yellow, 0, DECK + .035, 2.2, plant);
  for (let x = -22; x <= 22; x += 2.5) add(cylg(.04, .04, .9, 8), yellow, x, DECK + .45, 23, plant);
  add(box(45, .07, .07), yellow, 0, DECK + .9, 23, plant);
  for (const [z, r, m] of [[20.5, .35, steel], [21.4, .22, blue]]) { const pipe = add(cylg(r, r, 46, 14), m, 0, DECK + .7, z, plant); pipe.rotation.z = Math.PI / 2; for (let x = -20; x <= 20; x += 8) add(box(.3, .7, .9), dark, x, DECK + .35, z, plant); }
  add(box(8, 2.6, 6), blue, 13, DECK + 1.3, 15, plant); for (const x of [10.5, 13, 15.5]) add(cylg(.1, .16, 1.1, 10), white, x, DECK + 3.1, 15, plant);
  add(box(7, 1.8, 5), lam(0x8f979c), -12.5, DECK + .9, 16.5, plant); for (let x = -15.5; x <= -9.5; x += .6) add(box(.12, 1.4, .12), dark, x, DECK + .9, 13.9, plant);
  for (const x of [-20, -4, 20]) { add(cylg(.07, .1, 4.6, 10), steel, x, DECK + 2.3, 11, plant); add(box(.6, .16, .3), white, x, DECK + 4.65, 10.9, plant); }
}
function updateSmoke(dt) {                                                   // 煙は昇りながら風に流れて薄くなる
  if (!scenery[4].visible) return;
  smokeT += dt;
  for (const s of smoke) {                                                   // 勢いよく出て、風に倒れ、渦を巻きながら広がって消える
    s.k = (s.k + dt * .055 + 1) % 1;
    const k = s.k, sway = Math.sin(smokeT * .7 + s.ph + k * 9), roll = Math.cos(smokeT * .9 + s.ph * 2 + k * 13), wind = 1 + Math.sin(smokeT * .13 + k * 3) * .25;
    s.m.position.set(s.x + k * k * 26 * wind + sway * k * 1.6, s.y + (1 - Math.pow(1 - k, 2.4)) * 9 + k * 2 + roll * k * 1.4 + s.side * k, -62 + s.side * k * 2.5);
    s.m.scale.setScalar((2.3 + Math.pow(k, .8) * 9) * s.size);
    s.m.material.rotation += s.spin * dt;
    s.m.material.opacity = .95 * Math.min(1, k * 20) * Math.pow(1 - k, 1.15);
    s.m.material.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z).multiplyScalar(.3 + .7 * sun.light);
  }
}

// 港の部品と岸壁の色
const LOOK = [
  { boats: true, wall: true, hills: true, quay: 0xffffff, fog: 0xb9cfdc },
  { boats: false, wall: false, hills: true, quay: 0xc2b48c, fog: 0xc3cdb4 },
  { boats: false, wall: false, hills: true, quay: 0xffffff, fog: 0xc9dbe4, beach: true },
  { boats: false, wall: false, hills: false, quay: 0x9a9a96, fog: 0x9fc3e0 },
  { boats: false, wall: false, hills: true, quay: 0xc4c7c9, fog: 0xb4c2cc }
];

// 足元と生き物を場所に合わせる（散策もその場所を歩く）。砂浜は岸壁がなく、猫もいない
function updateLand() {
  const look = LOOK[inv.point];
  area = AREAS[inv.point];
  scenery.forEach((g, i) => { g.visible = i === inv.point; });
  harbor.quay.visible = !look.beach; harbor.decor.visible = inv.point === 0;
  harbor.boats.visible = look.boats; harbor.wall.visible = look.wall;
  for (const P of pets) {
    P.a.g.visible = !(look.beach && P.type === 'cat');
    for (let n = 0; blocked(P.x, P.z) && n < 40; n++) { P.x = rnd(-14, 14); P.z = rnd(1.4, 10); P.state = 'idle'; }
    P.kick = null;
  }
  collidePets(false);
  for (const P of pets) P.a.g.position.set(P.x, groundY(P.z), P.z);
  if (walking && blocked(spot.x, spot.z)) { spot.x = 0; spot.z = 1.6; }
}
const freeFish = m => { scene.remove(m); m.children[0].geometry.dispose(); m.children[1].geometry.dispose(); };
function populate() {
  computeCond(); Object.assign(COUNT, cond.count);
  const spread = (sp, total, spots) => spots.forEach(([x, z0], i) => {
    const [n0, n1] = point.zone || [-21, -2], z = n1 + (z0 + 2) / 19 * (n1 - n0);
    const s = { sp, x, z, y: schoolDepth(sp), ty: 0, h: rnd(0, 6.3), tx: x, tz: z, tt: 0 }; s.ty = s.y; schools.push(s);
    for (let n = Math.floor((total + i) / spots.length); n > 0; n--) newFish(s);
  });
  [AREA.z0, AREA.z1] = point.zone || [-21, -2];
  spread('bora', COUNT.bora, [[0, -5], [-8, -10], [7, -13], [-11, -4], [11, -6], [2, -17], [-4, -6], [5, -3], [-12, -15], [12, -17], [-3, -11], [9, -8], [-13, -8], [6, -19]]);
  spread('konoshiro', COUNT.konoshiro, [[3, -7], [-6, -13]]);
  spread('seigo', COUNT.seigo, [[-4, -5], [6, -8], [-9, -14]]);
}
function setPoint(index, quiet) {
  clearRig(); charge = null;
  if (trophy) { freeFish(trophy.f.m); trophy = null; }
  if (thief) { if (thief.mode === 'carry') freeFish(thief.f.m); scene.remove(thief.g); thief = null; }
  if (fever) { fever = null; feverWait = rnd(120, 360); $('fever').style.display = 'none'; }
  while (fish.length) dropFish(fish[0]);
  schools.length = 0;
  point = POINTS[index] || POINTS[0]; inv.point = POINTS.indexOf(point);
  waterMat.uniforms.deep.value.set(...point.water);
  const look = LOOK[inv.point];
  harbor.hills.visible = look.hills; updateLand();
  harbor.quayMat.color.set(look.quay); fogBase.set(look.fog);
  if (window.endSuna) endSuna();
  window.pointName = point.name; stale = []; populate(); applySky(); clockText(); save(); renderUI();
  if (!quiet) { Snd.swing(); toast(`${point.name}に移動した`); }
}
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
function showPoints(on) {
  $('points').style.display = on ? 'flex' : 'none';
  if (!on) return;
  charge = null; drawPower();
  $('points').innerHTML = `<div><h2>ポイントと時間</h2><p>${window.clockHtml}<br><small>時間帯：${cond.period.note}／今日：${cond.day.note}</small></p><div class="times">` + PERIODS.map((p, i) =>
    `<button data-t="${i}" ${p === cond.period ? 'class="now"' : ''}><b>${p.name}</b><br><small>${p.from}時〜</small></button>`).join('') + '</div>' + POINTS.map((p, i) =>
    `<button data-i="${i}" ${p === point ? 'class="now"' : ''}><b>${p.name}</b>${p === point ? '（今ここ）' : ''}<br>釣れやすさ ${stars(p.ease)}　多いサイズ：${p.many}<br><small>${p.note}</small></button>`).join('') +
    '<button data-i="close">閉じる</button></div>';
  for (const b of $('points').querySelectorAll('button')) b.onclick = () => {
    const i = b.dataset.i;
    if (b.dataset.t !== undefined) { setTime(+b.dataset.t); showPoints(true); return; }
    showPoints(false); if (i !== 'close' && POINTS[+i] !== point) setPoint(+i);
  };
}
$('move').onclick = () => { $('move').blur(); if (playing && !walking) showPoints(true); };
// 空と光を時間帯に合わせる
const tint = { value: V(1, 1, 1) };
for (const m of [sky.material, waterMat]) {
  m.uniforms.tint = tint;
  m.fragmentShader = 'uniform vec3 tint;\n' + m.fragmentShader.replace(/\}\s*$/, '  gl_FragColor.rgb *= tint;\n}');
  m.needsUpdate = true;
}
// 月が出ている時は、水面の月の道がきらきら光る(時間帯の色を掛けた後に足すので、暗くならない)
const moonShine = { value: 0 };
waterMat.uniforms.moonShine = moonShine;
waterMat.fragmentShader = 'uniform float moonShine;\n' + waterMat.fragmentShader.replace(/\}\s*$/, `  if (moonShine > 0.0) {
    float m = max(dot(r, sun), 0.0);
    float tw = smoothstep(0.60, 0.86, noise(wp.xz*5.0 + vec2(time*1.6, -time*1.1))) * smoothstep(0.40, 0.75, noise(wp.xz*8.0 - vec2(time*1.3, time*1.9)));
    float g = moonShine * (pow(m, 90.0)*0.45 + pow(m, 14.0)*tw*3.0);
    gl_FragColor.rgb += vec3(0.82, 0.9, 1.0) * g; gl_FragColor.a = max(gl_FragColor.a, min(g, 1.0));
  }
}`);
const lights = scene.children.filter(o => o.isLight).map(l => ({ l, base: l.intensity })), fogBase = scene.fog.color.clone();
// ---------------- 太陽と月 ----------------
// [時刻, 高さ(度)]。画面は少し下を向いているので、朝夕と月は水平線の近くを通る
const SUN_PATH = [[0, -30], [4.5, -5], [5, 1], [6, 5], [8, 33], [14.5, 30], [16, 9], [17, 6.5], [18, 4], [19, -1], [19.6, -6], [24, -30]];
const MOON_PATH = [[0, 9], [4, 7], [5.5, 1], [6.5, -6], [18, -6], [19, 4.5], [21, 7.5], [24, 9]];
const along = (path, t) => { let i = 0; while (i < path.length - 2 && t > path[i + 1][0]) i++; const [a, x] = path[i], [b, y] = path[i + 1]; return x + (y - x) * clamp((t - a) / (b - a), 0, 1); };
const dirOf = (elev, azim) => { const e = elev * Math.PI / 180, a = azim * Math.PI / 180; return V(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
function skyDisc(size, draw) {                                              // 山や海より奥に置く丸い絵
  const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d'));
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(size); scene.add(s); return s;
}
const glow = (g, inner, stops) => { const r = g.createRadialGradient(128, 128, inner, 128, 128, 128); stops.forEach(([k, c]) => r.addColorStop(k, c)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); };
const disc = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
const sunDisc = skyDisc(70, g => { glow(g, 40, [[0, 'rgba(255,240,200,.75)'], [.35, 'rgba(255,200,120,.25)'], [1, 'rgba(255,180,100,0)']]); disc(g, 128, 128, 48, '#fffdf2'); });
const moonDisc = skyDisc(56, g => {
  glow(g, 50, [[0, 'rgba(200,220,255,.45)'], [1, 'rgba(200,220,255,0)']]); disc(g, 128, 128, 58, '#f4f2e4');
  for (const [x, y, r] of [[108, 108, 15], [146, 132, 19], [118, 154, 10], [152, 100, 8], [96, 138, 7]]) disc(g, x, y, r, 'rgba(150,152,150,.35)');
});
// 星。低い空ほど多く、ひとつずつまたたく
const stars3d = (() => {
  const N = 900, pos = [], seed = [];
  for (let i = 0; i < N; i++) { const d = dirOf(1.5 + 75 * Math.pow(Math.random(), 1.8), Math.random() * 360).multiplyScalar(530); pos.push(d.x, d.y, d.z); seed.push(Math.random()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { night: { value: 0 }, time: sky.material.uniforms.time, px: { value: Math.min(2, window.devicePixelRatio || 1) } },
    vertexShader: 'attribute float seed; uniform float night, time, px; varying float a; void main(){ a = night*(0.45+0.55*seed)*(0.72+0.28*sin(time*(1.2+seed*3.0)+seed*40.0)); gl_PointSize = px*(1.6+2.2*seed*seed*seed); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.92, 0.95, 1.0, a*(1.0 - smoothstep(0.25, 0.5, d))); }' });
  const s = new THREE.Points(g, m); s.frustumCulled = false; scene.add(s); return s;
})();
let skyT = null;                                                            // 画面の太陽と月が指している時刻
function moveSunMoon(dt) {
  if (skyT === null) skyT = clock.t;
  let gap = clock.t - skyT; gap -= Math.round(gap / 24) * 24;               // 時間帯を選んで飛んだ時も、すーっと動かす
  skyT = (skyT + gap * Math.min(1, dt * 1.2) + 24) % 24;
  const t = skyT, se = along(SUN_PATH, t), me = along(MOON_PATH, t), night = clamp((.85 - sun.light) / .3, 0, 1);
  const wide = clamp(camera.aspect / 1.6, .3, 1);                           // 縦長の画面では中央に寄せる
  const sd = dirOf(se, wide * (t > 12 ? -33 + 19 * clamp((t - 15) / 2, 0, 1) : -14 - 19 * clamp((t - 6) / 2, 0, 1)));
  const md = dirOf(me, wide * (24 - 22 * (((t - 18 + 24) % 24) / 12)));              // 月は夜のあいだに少しずつ横へ動く
  sunDisc.position.copy(camera.position).addScaledVector(sd, 520); sunDisc.visible = se > -4;
  moonDisc.position.copy(camera.position).addScaledVector(md, 520); moonDisc.visible = me > -3;
  const low = clamp(1 - (se - 2) / 22, 0, 1);                               // 低いほど赤い
  sunDisc.material.color.setRGB(1, 1 - .45 * low, 1 - .72 * low);
  SUN.copy(se > -3 ? sd : md);                                              // 水面の照り返しと空の明るみは、出ている方に合わせる
  moonShine.value = se > -3 ? 0 : night * clamp((me + 1) / 5, 0, 1);
  stars3d.position.copy(camera.position); stars3d.rotation.y = skyT * .012; stars3d.visible = night > 0;
  stars3d.material.uniforms.night.value = night;
}

let surfT = 0;
function updateSurf(dt) {
  if (inv.point !== 2) return;
  surfT += dt;
  for (const { mesh, n, X } of surf) {
    const P = mesh.geometry.attributes.position, C = mesh.geometry.attributes.color;
    for (let i = 0; i <= X; i++) {
      const x = -45 + i * .5, wob = Math.sin(x * .23 + n * 2) * .5 + Math.sin(x * .71 + surfT * .6) * .25, ragged = Math.sin(x * 2.3 + n + surfT * 1.7) * .06 + Math.sin(x * 5.1 - surfT) * .03;
      let rows, alpha;
      if (n === 0) {                                                        // 駆け上がって引く水。先のふちが泡
        const s = Math.pow(.5 + .5 * Math.sin(surfT * 1.15 + wob), 1.6), top = -1.95 + 1.35 * s + ragged;
        rows = [-2.7, top - .22, top]; alpha = [0, .22, .85];
      } else {                                                              // 沖から寄せて、浜の手前で崩れる
        const u = (surfT / 5.2 + (n - 1) * .5 + wob * .025) % 1, z = -8.5 + 6.4 * u + ragged, a = Math.sin(Math.PI * u) * (.35 + .5 * u);
        rows = [z - .55, z - .12, z + .06]; alpha = [0, a * .55, a];
      }
      for (let j = 0; j < 3; j++) {
        const k = i * 3 + j, z = rows[j];
        P.setXYZ(k, x, Math.max(sandY(z), 0) + .018 + (n && j ? .035 : 0), z);
        C.setXYZW(k, .95, .98, 1, alpha[j] * clamp((45 - Math.abs(x)) / 6, 0, 1));
      }
    }
    P.needsUpdate = C.needsUpdate = true;
  }
}

// ---------------- 沖を行く船 ----------------
// 大きな船はゆっくり、小型の漁船は少し速く。端まで行ったら反対側からまた現れる
const SEA = 430;                                                            // 船が折り返す左右の端
const ships = [];
function addShip(type, x, z, dir, speed, size) {
  const g = new THREE.Group(), paint = {}, c = col => paint[col] || (paint[col] = phong(col, 25));
  const put = (w, h, d, col, px, py, pz) => add(box(w, h, d), c(col), px, py, pz || 0, g);
  const rod = (r, h, col, px, py, pz) => add(cylg(r, r, h, 10), c(col), px, py, pz || 0, g);
  const rails = (x0, x1, y, w) => { for (const s of [-1, 1]) { put(x1 - x0, .08, .08, 0xcfd6da, (x0 + x1) / 2, y + .9, s * w); for (let x = x0; x <= x1; x += 2.5) put(.08, .9, .08, 0xcfd6da, x, y + .45, s * w); } };
  const house = (px, y, floors, w, d) => {                                  // 船橋: 段になった白い居住区と窓の列、左右に張り出した操舵室
    for (let i = 0; i < floors; i++) { const k = 1 - i * .05; put(w * k, 1.7, d * k, 0xeceff1, px, y + .85 + i * 1.8); put(w * k + .06, .5, d * k + .06, 0x35434f, px, y + 1.05 + i * 1.8); }
    const top = y + floors * 1.8;
    put(w * .7, 1.5, d * 1.35, 0xeceff1, px + .4, top + .75); put(w * .7 + .08, .65, d * 1.35 + .08, 0x22303c, px + .4, top + .9);
    rod(.09, 4, 0x3a4046, px, top + 3.5); put(.12, .12, 3, 0x3a4046, px, top + 4.3); put(1.6, .25, .25, 0xeceff1, px, top + 5.4);
  };
  const funnel = (px, y, col) => { put(2.6, 4, 2.8, col, px, y + 2); put(2.66, .9, 2.86, 0xeceff1, px, y + 2.6); put(2.66, .7, 2.86, 0x1d2126, px, y + 4.2); };
  if (type === 'container') {
    hull(g, 70, 10, 1.6, 0x8a2f26, 0, 1); hull(g, 70, 10, 3.2, 0x1f3348, 1.6, 2.6); put(58, .25, 10.05, 0xeceff1, -4, 1.7);
    put(9, 1.6, 9, 0x1f3348, 27, 5.6); rails(23, 31, 6.4, 4); rod(.12, 5, 0xeceff1, 30, 9);
    house(-24, 4.8, 5, 6, 8); funnel(-30, 4.8, 0x2563a8);
    const cols = [0xb8452f, 0x2f6a9e, 0x3f8a5a, 0xc99a2e, 0x8d9aa3, 0x9a3f6a, 0xd9d4c4, 0x2b4a7a];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) { const tall = 2 + (i * 7 + j * 5) % 3 - (i > 7 ? 1 : 0); for (let k = 0; k < tall; k++) put(4.1, 1.55, 2.9, cols[(i * 3 + j * 5 + k * 7) % 8], -18.4 + i * 4.35, 5.6 + k * 1.62, (j - 1) * 3.05); }
  } else if (type === 'tanker') {
    hull(g, 76, 12, 2, 0x8a2f26, 0, 1); hull(g, 76, 12, 2.2, 0x23282d, 2, 2); put(64, .2, 12.05, 0xeceff1, -4, 2.05);
    put(62, .25, 10.6, 0x8c4a35, -1, 4.3); rails(-22, 30, 4.4, 5.6);
    put(46, .35, .35, 0xc3cbd0, 4, 5.6); for (const s of [-1.2, 1.2]) put(46, .25, .25, 0x9aa4aa, 4, 5.2, s);
    for (let i = 0; i < 9; i++) { put(.3, 1.3, 3.4, 0x9aa4aa, -17 + i * 5.5, 5); rod(1.2, .5, 0x6f3a2a, -14.5 + i * 5.5, 4.6, 3); rod(1.2, .5, 0x6f3a2a, -14.5 + i * 5.5, 4.6, -3); }
    put(2.5, 1, 9, 0xc3cbd0, 4, 5); for (const s of [-3.6, 3.6]) { rod(.22, 3.6, 0xeceff1, 3, 6.4, s); put(6, .25, .25, 0xeceff1, 5.8, 8, s); }
    put(7, 1.4, 10, 0x23282d, 31, 5); rod(.14, 5.5, 0xeceff1, 32, 8.4);
    house(-28, 4.3, 4, 7, 9.5); funnel(-34, 4.3, 0xb8452f);
  } else {
    fishingBoat(g, 0x2563a8);
    const wake = new THREE.Shape(); wake.moveTo(-5, -.9); wake.lineTo(-24, -3.2); wake.lineTo(-20, 0); wake.lineTo(-24, 3.2); wake.lineTo(-5, .9);
    add(new THREE.ShapeGeometry(wake), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide }), 0, .05, 0, g).rotation.x = -Math.PI / 2;   // 引き波
    add(box(1.6, .5, 3.4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false }), 4.9, .15, 0, g);   // 舳先の波しぶき
  }
  g.position.set(x, 0, z); g.rotation.y = dir > 0 ? 0 : Math.PI; g.scale.setScalar(size || 1); scene.add(g); ships.push({ g, type, dir, speed });
}
addShip('container', -70, -235, 1, .55, .6);                                // 大きな船は遠くを、ごくゆっくり
addShip('tanker', 120, -255, -1, .4, .6);
addShip('fishing', 25, -105, -1, 4.2);
addShip('fishing', -190, -140, 1, 3.4);
let cloudT = 0;
function updateShips(dt) {
  cloudT += dt;
  for (const c of harbor.clouds) {                                          // 山頂の雲: ゆっくり流れ、出たり消えたり
    const w = cloudT / c.period * 6.2832 + c.phase;
    c.s.material.opacity = clamp(Math.sin(w) * 1.4 + .25, 0, .92); c.s.position.x = c.x + Math.sin(w * .5) * 9;
  }
  for (const s of ships) {
    s.g.visible = inv.point !== 1;                                          // 河口は水門の先なので船は見えない
    let x = s.g.position.x + s.dir * s.speed * dt;
    if (x * s.dir > SEA) x = -SEA * s.dir;
    s.g.position.x = x; s.g.position.y = s.type === 'fishing' ? Math.sin(x * .9 + s.speed) * .08 : 0;
  }
}

// ---------------- 灯台の明かり ----------------
// 夜は定期的に点滅する。港の入口は日本の決まりどおり赤い灯台が赤、白い灯台が緑
const beacons = [];
function addBeacon(x, y, z, parent, rgb, period, shift) {                   // period 秒に一度、ぼわっと明るくなって消える
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#fff'); r.addColorStop(.12, `rgba(${rgb},1)`); r.addColorStop(.4, `rgba(${rgb},.35)`); r.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  s.position.set(x, y, z); s.visible = false; parent.add(s); beacons.push({ s, period, shift });
}
addBeacon(-58, 8.3, -61, harbor.wall, '255,60,45', 4, 0);
addBeacon(40, 8.3, -61, harbor.wall, '70,255,150', 4, 2);
addBeacon(15, 15.2, -42.8, scenery[3], '255,240,200', 6, 1);                // 沖の大きな灯台
// 漁港の水銀灯: 高い柱から腕が張り出し、夜は青白く灯って足元を照らす
const lamps = [];
{ const pole = phong(0x8d959b, 50), dark = phong(0x3a4248, 40), V2 = (r, y) => new THREE.Vector2(r, y);
  const radial = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [k, col] of stops) r.addColorStop(k, col); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
  const glowTex = radial([[0, '#fff'], [.14, 'rgba(225,245,255,.95)'], [.4, 'rgba(170,220,235,.28)'], [1, 'rgba(150,210,230,0)']]), poolTex = radial([[0, 'rgba(190,230,240,.9)'], [.55, 'rgba(170,215,230,.35)'], [1, 'rgba(160,210,230,0)']]);
  for (const [x, z] of [[-24, 11.6], [-13, 2.3], [-2, 11.6], [13, 2.3], [24, 11.6]]) {
    const g = new THREE.Group(), in_ = Math.sign(-x) || 1; g.position.set(x, DECK, z); harbor.decor.add(g);   // 腕は岸壁の中ほどへ向ける
    add(cylg(.17, .21, .16, 14), dark, 0, .08, 0, g); add(cylg(.075, .12, 5.4, 14), pole, 0, 2.78, 0, g); add(box(.16, .36, .06), dark, 0, .75, -.11, g);
    const curve = new THREE.CatmullRomCurve3([V(0, 5.4, 0), V(0, 6.05, 0), V(in_ * .32, 6.42, 0), V(in_ * .95, 6.46, 0)]);
    add(new THREE.TubeGeometry(curve, 24, .06, 10), pole, 0, 0, 0, g);
    add(new THREE.LatheGeometry([V2(.001, .2), V2(.1, .19), V2(.2, .12), V2(.3, 0), V2(.31, -.03)], 24), new THREE.MeshPhongMaterial({ color: 0x9aa3a9, shininess: 70, side: THREE.DoubleSide }), in_ * 1.12, 6.4, 0, g);   // 笠
    const bulb = add(new THREE.SphereGeometry(.17, 18, 12), new THREE.MeshPhongMaterial({ color: 0xdfeaec, shininess: 100, emissive: 0x000000 }), in_ * 1.12, 6.32, 0, g); bulb.scale.y = .8;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); glow.position.set(in_ * 1.12, 6.26, 0); glow.scale.setScalar(2.6); g.add(glow);
    const pool = add(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), in_ * 1.1, .025, 0, g); pool.rotation.x = -Math.PI / 2;
    lamps.push({ bulb, glow, pool });
  }
}
let beaconT = 0;
function updateBeacons(dt) {
  beaconT += dt;
  const night = clamp((.85 - sun.light) / .3, 0, 1);
  for (const l of lamps) { l.glow.visible = l.pool.visible = night > .01; l.glow.material.opacity = night; l.pool.material.opacity = .32 * night; l.bulb.material.emissive.setRGB(night * .75, night * .9, night * .95); }
  for (const b of beacons) {
    const k = ((beaconT + b.shift) % b.period) / (b.period * .65), on = k < 1 ? Math.sin(Math.PI * k) ** 2 : 0;
    b.s.visible = night > 0 && on > .02; b.s.material.opacity = on * night; b.s.scale.setScalar(3 + 5 * on);
  }
}

// 空・水面・光の色。時間帯が変わる時は、ゆっくり移り変わる
const DUSK_FADE = 45;                                                       // 秒(ゲーム内の約2時間)
const sun = { tint: V(1, 1, 1), light: 1 }, fade = { from: V(1, 1, 1), light: 1, t: 0, sec: 0 };
function paintSky() {
  tint.value.copy(sun.tint);
  for (const { l, base } of lights) l.intensity = base * sun.light;
  for (const m of harbor.hills.children) m.material.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z);   // 霧を使わない山も時間帯の色に
  scene.fog.color.copy(fogBase).multiply(new THREE.Color(sun.tint.x, sun.tint.y, sun.tint.z));
}
function updateSky(dt) {
  const p = cond.period;
  fade.t = Math.min(fade.sec, fade.t + dt);
  const k = fade.sec ? fade.t / fade.sec : 1;
  sun.tint.copy(fade.from).lerp(V(...p.tint), k); sun.light = fade.light + (p.light - fade.light) * k;
  paintSky(); moveSunMoon(dt);
}
function applySky(sec) {                                                    // sec 秒かけて今の時間帯の色へ(省略するとすぐ)
  fade.from.copy(sun.tint); fade.light = sun.light; fade.t = 0; fade.sec = sec || 0;
  updateSky(0);
}
function clockText() {
  const hour = Math.floor(clock.t);
  window.clockHtml = `${clock.day}日目 ${hour}:00 ${cond.period.name}<br>今日：${cond.day.name}`;
}
let stale = [], swapT = 0, shownHour = -1;
function changeCond(announce) {                                            // 時間帯か日が変わった: 魚を少しずつ入れ替える
  computeCond(); Object.assign(COUNT, cond.count); applySky(DUSK_FADE);
  stale = fish.filter(f => !f.school.fever && !f.school.over);
  if (announce) toast(`${cond.period.name}になった（${cond.period.note}）`, '#ffd8a0');
}
function advance(hours) {
  const before = periodNow(), day = clock.day;
  clock.t += hours; while (clock.t >= 24) { clock.t -= 24; clock.day++; }
  if (periodNow() !== before || clock.day !== day) changeCond(true);
  const hour = Math.floor(clock.t);
  if (hour !== shownHour) { shownHour = hour; inv.clock = { day: clock.day, t: clock.t }; clockText(); save(); renderUI(); }
}
function setTime(i) {                                                      // 選んだ時間帯の始まりへ。魚もすぐ入れ替わる
  const p = PERIODS[i]; if (!p || p === cond.period) return;
  clock.t = p.from; shownHour = p.from; inv.clock = { day: clock.day, t: clock.t };
  const before = { tint: sun.tint.clone(), light: sun.light };
  setPoint(inv.point, true); toast(`${p.name}にした（${p.note}）`, '#ffd8a0');
  sun.tint.copy(before.tint); sun.light = before.light; applySky(2);          // 選んで変えた時は、短い時間で移る
}
function updateClock(dt) {
  updateSmoke(dt); updateSky(dt); updateShips(dt); updateSurf(dt); updateBeacons(dt);
  if (!playing) return;
  advance(dt / HOUR_SEC);
  if (stale.length && (swapT -= dt) <= 0) {
    swapT = .15; const f = stale.pop();
    if (fish.includes(f) && !(rig && rig.fish === f) && !(thief && thief.f === f)) {
      const s = f.school; dropFish(f);
      if (fish.filter(x => x.sp === s.sp && !x.school.fever && !x.school.over).length < COUNT[s.sp]) newFish(s);
    }
  }
}
Object.assign(clock, inv.clock);
setPoint(inv.point || 0, true);
