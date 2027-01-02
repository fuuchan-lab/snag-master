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
// 砂浜の海岸線: 手前の浜(z = -1.87)と左右の岬をひと続きにし、角は緩やかな入り江のカーブにする
const shoreX = z => 30 + 6 * clamp(-z / 70, 0, 1) + Math.sin(z * .11) * 2.6 + Math.sin(z * .29) * 1.1;   // 左右の波打ち際(沖へ行くほど少し開く)
const CURVE = 12;                                                        // 角を丸める大きさ(m)
const coastS = (x, z) => { const a = z + 1.87, b = Math.abs(x) - shoreX(z), h = Math.max(CURVE - Math.abs(a - b), 0); return Math.max(a, b) + h * h / (4 * CURVE); };   // 海岸線から陸側へ何mか(沖はマイナス)
const lerpTable = (t, v) => { for (let i = 1; i < t.length; i++) if (v <= t[i][0]) { const [a, p] = t[i - 1], [b, q] = t[i]; return p + (q - p) * (v - a) / (b - a); } return t[t.length - 1][1]; };
const BED = [[0, 0], [.93, -.26], [2.13, -.55], [3.63, -.9], [5.63, -1.4], [8.13, -1.9], [30, -2.3]];
const RISE = [[0, 0], [.77, .29], [1.87, .69], [3.07, 1.09], [4.07, DECK - .06], [5.27, DECK]];
const headY = (d, z) => (d < 13 ? d * .075 : .975 + (Math.min(d - 13, 34) * .15 + Math.sin(d * .35 + z * .13) * .5 + Math.sin(z * .21) * .4) * clamp(-z / 16, 0, 1)) * clamp((z + 96) / 26, 0, 1)
  + DECK * clamp((z + 9) / 8, 0, 1) * clamp((d - 6) / 8, 0, 1) - .05;           // 手前の浜へはなだらかにつなぐ
// 浜の左右の端は、手前の浜と同じ高さの平らな陸にして、浜の奥の陸(z = 30)まで続ける
const landY = (d, z) => { const h = headY(d, z), k = clamp((z + 12) / 11, 0, 1); return h + (Math.min(h, DECK - .03 + clamp((z - 8) / 20, 0, 1) * .03) - h) * k; };
const coastH = (x, z) => {                                                // 地面と海底の高さ
  const s = coastS(x, z), sink = clamp((-80 - z) / 16, 0, 1) * 1.2;
  if (s <= 0) return lerpTable(BED, -s) - sink;
  const side = Math.max(landY(s, z), Math.min(s * .075, .3) * clamp((z + 96) / 26, 0, 1)), front = lerpTable(RISE, s);
  return side + (front - side) * clamp((z + 14) / 13, 0, 1) - sink;
};
// 海岸線を等間隔の点にしたもの(左の沖 → 手前 → 右の沖)。n は陸の向き
const COAST = (() => {
  const O = -45, fine = [];
  for (let i = 0; i <= 900; i++) {
    const th = -2.17 + 4.34 * i / 900, dx = Math.sin(th), dz = Math.cos(th);        // 沖の一点から見回して、海岸線を探す
    let lo = 0, hi = 90; for (let k = 0; k < 24; k++) { const r = (lo + hi) / 2; coastS(dx * r, O + dz * r) < 0 ? lo = r : hi = r; }
    fine.push([dx * lo, O + dz * lo]);
  }
  const pts = []; let L = 0, next = 0;
  for (let i = 1; i < fine.length; i++) {
    const [ax, az] = fine[i - 1], [bx, bz] = fine[i], len = Math.hypot(bx - ax, bz - az);
    for (; next <= L + len; next += .6) { const k = (next - L) / len, x = ax + (bx - ax) * k, z = az + (bz - az) * k,
      gx = coastS(x + .1, z) - coastS(x - .1, z), gz = coastS(x, z + .1) - coastS(x, z - .1), g = Math.hypot(gx, gz) || 1;
      pts.push({ x, z, nx: gx / g, nz: gz / g, L: next }); }
    L += len;
  }
  return pts;
})();
const surf = [0, 1, 2].map(n => {
  const X = COAST.length - 1, pos = new Float32Array((X + 1) * 3 * 3), color = new Float32Array((X + 1) * 3 * 4), idx = [];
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
// 河口の上流の山: 里山・中ほどの山並み・奥の高い峰の三重。川の正面は谷にして開ける
function upstreamRange(parent) {
  const hash = (x, y) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
  const fbm = (x, y) => vn(x, y) * .53 + vn(x * 2.03, y * 2.03) * .27 + vn(x * 4.1, y * 4.1) * .13 + vn(x * 8.3, y * 8.3) * .07;
  const ridged = (x, y) => { let sum = 0, amp = .55, k = 1; for (let o = 0; o < 4; o++) { const n = 1 - Math.abs(vn(x * k + o * 7.3, y * k) * 2 - 1); sum += n * n * amp; amp *= .5; k *= 2.1; } return sum; };   // 尖った尾根と深い沢
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  // z: 尾根の位置, front / back: 裾の長さ, h: 高さ, valley: 谷の開き
  const LAYERS = [
    { z: 275, front: 62, back: 45, h: 30, valley: 75, seed: 2.7, col: 0x2c4a26, haze: .06 },
    { z: 365, front: 100, back: 60, h: 58, valley: 105, seed: 8.9, col: 0x2b4a30, haze: .14 },
    { z: 485, front: 135, back: 80, h: 88, valley: 130, seed: 14.2, col: 0x2e4c3e, haze: .26 }
  ];
  const at = (x, z) => {                                                      // その地点の高さと、どの山並みか
    let y = 0, L = LAYERS[0], rel = 0;
    for (const l of LAYERS) {
      if (z < l.z - 28 - l.front || z > l.z + 28 + l.back) continue;          // 届かない山並みは計算しない
      const zc = l.z + (fbm(x * .011 + l.seed, l.seed) - .5) * 55, d = z - zc, t = 1 - Math.abs(d) / (d < 0 ? l.front : l.back);
      if (t <= 0) continue;
      const peak = l.h * (.45 + 1.1 * Math.pow(fbm(x * .0105 + l.seed * 3, 1.7), 1.6)) * (.16 + .84 * ease((Math.abs(x) - 12) / l.valley));
      const cut = ridged(x * .032 + l.seed + (z - zc) * .006, z * .017);      // 斜面を下る尾根筋
      const v = peak * Math.pow(t, 1.45) * (1 - (.6 - cut) * .62 * Math.min(1, (1 - t) * 3 + .18)) + (fbm(x * .09, z * .09) - .5) * 4 * t;
      if (v > y) { y = v; L = l; rel = v / l.h; }
    }
    return { y, L, rel };
  };
  const X = 360, Z = 180, x0 = -520, x1 = 520, z0 = 208, z1 = 565, base = DECK - 1.2;
  const pos = [], color = [], uv = [], idx = [], c = new THREE.Color(), haze = new THREE.Color(0xa9c1d0), light = new THREE.Color(0x5d7a35);
  const dx = (x1 - x0) / X, dz = (z1 - z0) / Z, grid = [];                    // 高さは一度だけ計算し、傾きは隣の点から出す
  for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) grid.push(at(x0 + dx * i, z0 + dz * j));
  for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) {
    const k = j * (X + 1) + i, x = x0 + dx * i, z = z0 + dz * j, p = grid[k], y = p.y;
    const grove = fbm(x * .055, z * .055);
    pos.push(x, base + y, z); uv.push(x / 34, z / 34);
    c.set(p.L.col).lerp(light, clamp((grove - .52) * 3, 0, .55) * (1 - p.L.haze)).multiplyScalar(.72 + .6 * fbm(x * .16, z * .16));   // 森の濃淡
    c.multiplyScalar(.78 + .44 * vn(x * .42, z * .55));                                                               // こずえの粒
    c.lerp(haze, clamp(p.L.haze + .62 * Math.pow(1 - clamp(y / (p.L.h * .6), 0, 1), 2.2), 0, .92));                                 // 谷と麓は霞む
    color.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const a = j * (X + 1) + i, b = a + X + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const keep = harbor.upstream = [];                                          // 霧を使わないので、時間帯の色は paintSky で掛ける
  keep.push(add(g, lam(0xffffff, { vertexColors: true, map: canvasTex(256, 256, speckle('#dcdcdc'), 1, 1) }), 0, 0, 0, parent));
  // 山全体を木で覆う。こちらを向いた斜面に、針葉樹と丸い広葉樹を混ぜて植える
  const ground = (x, z) => {                                                  // 格子の点から高さを読む(at を呼び直さない)
    const u = (x - x0) / dx, v = (z - z0) / dz, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (X + 1) + i;
    const y = (grid[k].y * (1 - a) + grid[k + 1].y * a) * (1 - b) + (grid[k + X + 1].y * (1 - a) + grid[k + X + 2].y * a) * b;
    return { y, L: grid[k].L, front: grid[k + X + 1].y >= grid[k].y - .6 };
  };
  const MAX = 7000, o = new THREE.Object3D(), tc = new THREE.Color();
  for (const [geo, tall, cols] of [[new THREE.ConeGeometry(1, 3.2, 5), 1.25, [0x24432a, 0x2f5030]], [new THREE.IcosahedronGeometry(1.25, 0), .55, [0x3a5a2b, 0x4f7034]]]) {
    const trees = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), MAX);
    let n = 0;
    for (let k = 0; k < 60000 && n < MAX; k++) {
      const x = (Math.random() - .5) * 820, z = rnd(218, 545), p = ground(x, z);
      if (p.y < 2.5 || !p.front) continue;
      const size = rnd(.8, 1.5) * (p.L === LAYERS[2] ? 1.45 : p.L === LAYERS[1] ? 1.15 : 1);   // 遠い山ほど、まとまりで大きく
      o.position.set(x, base + p.y + size * tall * .7, z); o.rotation.set(0, rnd(0, 6.3), 0); o.scale.setScalar(size); o.updateMatrix(); trees.setMatrixAt(n, o.matrix);
      tc.set(cols[fbm(x * .04, z * .04) < .5 ? 0 : 1]).multiplyScalar(rnd(.7, 1)).lerp(haze, clamp(p.L.haze * .75 + .4 * Math.pow(1 - clamp(p.y / (p.L.h * .6), 0, 1), 2.2), 0, .85));
      trees.setColorAt(n++, tc);
    }
    trees.count = n; trees.frustumCulled = false; parent.add(trees); keep.push(trees);
  }
  // 山あいにたなびく霞
  const mist = canvasTex(256, 64, m => { for (let i = 0; i < 26; i++) { const x = 40 + Math.random() * 176, y = 24 + Math.random() * 16, r = 12 + Math.random() * 14, q = m.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(235,242,246,.3)'); q.addColorStop(1, 'rgba(235,242,246,0)'); m.fillStyle = q; m.fillRect(x - r, y - r, r * 2, r * 2); } }, 1, 1);
  for (const [x, y, z, w, h] of [[-20, 9, 305, 170, 15], [110, 14, 318, 150, 17], [-150, 16, 322, 180, 18], [15, 24, 420, 250, 26], [-230, 34, 425, 230, 28], [220, 30, 415, 220, 26]]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, transparent: true, opacity: .8, depthWrite: false, fog: false }));
    sp.position.set(x, y, z); sp.scale.set(w, h, 1); parent.add(sp); keep.push(sp);
  }
}

// 沖の島: 高さの違う峰が連なり、波に削られた崖が海に落ちる。岩肌と松林がまだらに混じり、入り江には砂浜、まわりに離れ岩
function island(parent, x0, z0, A, B, peaks, stacks, beaches, seed, near) {   // near: 船で近くを通る島。色に霞みを入れず、霧にまかせる
  const hash = (x, y) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
  const fbm = (x, y) => vn(x, y) * .53 + vn(x * 2.1, y * 2.1) * .27 + vn(x * 4.3, y * 4.3) * .13 + vn(x * 8.7, y * 8.7) * .07;
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const pos = [], color = [], idx = [], c = new THREE.Color(), wood = new THREE.Color(0x2f5230), rock = new THREE.Color(0xa89c88), beach = new THREE.Color(0xf0e2bd), foam = new THREE.Color(0xffffff), haze = new THREE.Color(0xa9bfcd);
  // 地形の格子。at(x, z) は [高さ, 木の生えた割合, 砂の割合]
  const field = (cx, cz, a, b, X, Z, at) => {
    const o = pos.length / 3, H = [], L = V(-.5, .7, .5).normalize(), n = V(0, 0, 0), dx = 2 * a / X, dz = 2 * b / Z, grid = [];
    for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) { const q = at(-a + dx * i, -b + dz * j); grid.push(q); H.push(q[0]); }
    for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) {
      const k = j * (X + 1) + i, x = -a + dx * i, z = -b + dz * j, [y, tree, sand] = grid[k];
      pos.push(cx + x, y, cz + z);
      n.set((H[i ? k - 1 : k] - H[i < X ? k + 1 : k]) / (2 * dx), 1, (H[j ? k - X - 1 : k] - H[j < Z ? k + X + 1 : k]) / (2 * dz)).normalize();
      const layer = .78 + .4 * vn(x * .25 + seed, y * 1.9), grain = .82 + .36 * fbm(x * .3 + seed, z * .3 + y * .2);   // 崖の地層と、森の濃淡
      c.copy(rock).multiplyScalar(layer).lerp(wood, tree).multiplyScalar(grain).lerp(beach, sand).multiplyScalar(.62 + .5 * Math.max(0, n.dot(L)));   // 光の当たり方も色に入れる
      if (y < .35) c.lerp(foam, .55);                                         // 波打ち際の白い波
      if (!near) c.lerp(haze, .3 + .2 * Math.pow(1 - clamp(y / 9, 0, 1), 2) * (1 - sand)); color.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const p = o + j * (X + 1) + i, q = p + X + 1; if (Math.max(H[p - o], H[p - o + 1], H[q - o], H[q - o + 1]) > -1) idx.push(p, q, p + 1, p + 1, q, q + 1); }
  };
  field(x0, z0, A * 1.1, B * 1.2, 150, 34, (x, z) => {
    const u = x / A, bay = .8 + .36 * fbm(u * 3.2 + seed, z * .12 + seed), m = 1 - Math.hypot(u, z / B) / bay;   // 入り江と岬のある海岸線
    if (m <= 0) return [-3, 0, 0];
    let top = 2.2; for (const [pu, h, w] of peaks) { const d = Math.abs(u - pu + (fbm(z * .16, seed + pu) - .5) * .25) / w; top = Math.max(top, h * (d < 1 ? 1 - .75 * Math.pow(d, 1.25) : .25 * Math.max(0, 2 - d))); }   // とがり気味の峰
    const rib = 1 - Math.abs(vn(x * .22 + seed * 2, z * .1) * 2 - 1), cliff = 1.6 + 2.6 * fbm(u * 5 + seed, 4.2);
    let sand = 0; if (z > 0) for (const [bu, bw] of beaches) sand = Math.max(sand, ease((1 - Math.abs(u - bu) / bw) * 2.5));   // 手前の入り江は、崖のかわりになだらかな砂浜
    const low = Math.min(2.4, m * 7) + Math.max(0, m - .3) * 14;
    const land = cliff * ease(m / .07) + Math.max(0, top - cliff) * Math.pow(ease(m / .62), .8) * (.72 + .34 * rib) + (fbm(x * .5, z * .5 + seed) - .5) * 1.6, y = land + (Math.min(land, low) - land) * sand;
    sand *= 1 - ease((m - .24) / .1);
    const tree = ease((y - cliff * .8) / 1.4) * ease((fbm(x * .15 + seed, z * .15 + y * .06) - .38) * 7) * (1 - sand);
    return [y + tree * (hash(Math.round(x * 9), Math.round(z * 9)) * 1.1 - .1), tree, sand];
  });
  for (const [u, h, w] of stacks) field(x0 + u * A, z0 + 3, w * 1.5, w * 1.5, 14, 14, (x, z) => {   // 離れ岩
    const r = Math.hypot(x, z) / w * (.8 + .5 * vn(x * 1.3 + seed, z * 1.3)); return [r > 1.15 ? -3 : h * (1 - Math.pow(r, 2.6)) + (vn(x * 2.3 + seed, z * 2.3) - .5) * h * .45, r < .4 && h > 4 ? .7 : 0, 0];
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setIndex(idx);
  return add(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: !!near, side: THREE.DoubleSide }), 0, 0, 0, parent);   // 霞みは色に入れてある。時間帯の色は paintSky で掛ける
}
// 芝生と草原の地面: 近くは葉の一枚ずつ、遠くは濃淡と枯れ草のまだらが見えるように、場所(世界の座標)で模様を重ねる
const turf = (() => {
  const S = 256, blot = (() => {                                            // なめらかなまだら(つなぎ目なし)
    const n = 8, g = Array.from({ length: n * n }, () => Math.random()), at = (x, y, k) => { const q = n * k, X = x * q, Y = y * q, i = Math.floor(X), j = Math.floor(Y), s = t => t * t * (3 - 2 * t), u = s(X - i), v = s(Y - j), G = (a, b) => g[((a % q + k * 3) % n) + ((b % q + k) % n) * n]; return (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v; };
    return (x, y) => at(x, y, 1) * .6 + at(x, y, 2) * .28 + at(x, y, 4) * .12;
  })();
  const map = canvasTex(S, S, c => {
    c.fillStyle = 'rgb(128,96,0)'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const x = rnd(0, S), y = rnd(0, S), a = rnd(-1.1, 1.1), l = rnd(3, 9), g = i < 3500 ? rnd(40, 100) : rnd(90, 215); c.strokeStyle = `rgba(128,${g | 0},0,.8)`; c.lineWidth = rnd(.7, 1.6); for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox < -9 || x + ox > S + 9 || y + oy < -9 || y + oy > S + 9) continue; c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.sin(a) * l, y + oy - Math.cos(a) * l); c.stroke(); } }
    const d = c.getImageData(0, 0, S, S); for (let i = 0; i < S * S; i++) d.data[i * 4] = 255 * blot((i % S) / S, Math.floor(i / S) / S); c.putImageData(d, 0, 0);   // 赤: まだら、緑: 葉
  }, 1, 1);
  return color => {
    const m = new THREE.MeshLambertMaterial({ color, map });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTurf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTurf = (modelMatrix*vec4(transformed, 1.0)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTurf;').replace('#include <map_fragment>', `
        float blade = texture2D(map, vTurf/2.6).g*0.62 + texture2D(map, vTurf.yx/6.7).g*0.38;
        float patchA = texture2D(map, vTurf/21.0).r, patchB = texture2D(map, vTurf.yx/67.0 + 0.3).r, patchC = texture2D(map, vTurf/260.0 + 0.7).r;
        float big = patchA*0.4 + patchB*0.35 + patchC*0.25;
        vec3 tint = mix(vec3(0.74, 0.84, 0.70), vec3(1.36, 1.20, 1.02), smoothstep(0.28, 0.72, big));
        diffuseColor.rgb *= tint*(0.42 + blade*1.28);`);
    };
    return m;
  };
})();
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
{ const [, river, beach, offshore] = scenery, stone = lam(0x8d8a80), steel = phong(0x555a60, 60), red = phong(0xb03a2a, 35), wood = lam(0x6a4d33);
  // 河口: 大きな水門、草の堤、木立、葦、流木
  for (let x = -24; x <= 24; x += 8) { add(box(1.6, 7, 3), stone, x, 2.4, -44, river); add(box(2.2, .5, 3.4), stone, x, 6.1, -44, river); }
  for (let x = -20; x <= 20; x += 8) { add(box(6.4, 3.2, .5), red, x, 1.3, -44, river); for (const y of [.6, 1.5, 2.4]) add(box(6.4, .12, .2), steel, x, y, -43.7, river); for (const s of [-2, 2]) add(cylg(.08, .08, 3, 8), steel, x + s, 4.3, -44, river); }
  add(box(50, .35, 2.6), stone, 0, 5.2, -44, river); for (let x = -25; x <= 25; x += 1.6) add(box(.08, 1, .08), steel, x, 5.85, -42.8, river); add(box(50, .08, .08), steel, 0, 6.35, -42.8, river);
  // 岸の起伏: 水ぎわからゆるく上がり、低い高まりがうねりながら続いて、草地へなだらかに消える。道路(z 0〜5)に近づくほど平らになる
  const ease = q => { q = clamp(q, 0, 1); return q * q * (3 - 2 * q); };
  const bankH = (side, a, z) => {                                            // a: 川の真ん中からの距離
    const k = side * 1.7, front = z < 2.5, toe = 17.6 + .5 * Math.sin(z * .13 + k) + .35 * Math.sin(z * .31 + k * 2), rim = (front ? 38 : 31.5) + 1.2 * Math.sin(z * .19 + k);
    const ridge = 25.8 + 1.5 * Math.sin(z * .083 + k) + .8 * Math.sin(z * .21 - k), wide = a < ridge ? 3.4 : front ? 5.6 : 2.7;
    const tall = Math.max(.12, .95 + .62 * Math.sin(z * .15 + k * .8) + .34 * Math.sin(z * .37 + a * .22 + k)) + .14 * Math.sin(a * .9 + z * .5) + .08 * Math.sin(a * 1.7 - z * .9);
    const shore = ease((a - toe) / 5.6), road = ease((front ? -z - .2 : z - 5.2) / 11), sea = ease((z + 60) / 9);
    return -2.2 + (DECK - .03 + 2.2) * shore * sea + Math.max(0, tall) * Math.exp(-(((a - ridge) / wide) ** 2)) * shore * road * sea * ease((rim - a) / 4) - (a > rim ? .5 * ease((a - rim) / 1.5) : 0) - 2.3 * ease((toe - a) / 6);
  };
  const bankSkin = turf(0x607c3e); bankSkin.vertexColors = true;               // 水の中は、川底の色へ溶け込む
  for (const side of [-1, 1]) {
    { const zs = [], as = [], pos = [], nor = [], col = [], idx = [], n = new THREE.Vector3();
      for (let z = -60; z < -.5; z += 1.1) zs.push(z); zs.push(-.05, .06, 4.94, 5.05); for (let z = 6; z < 60; z += 1.1) zs.push(z); for (let z = 60; z <= 226; z += 3) zs.push(z);
      for (let a = 10.5; a < 40.6; a += .65) as.push(a);
      zs.forEach((z, i) => as.forEach((a, j) => {
        const h = bankH(side, a, z), e = .25; pos.push(side * a, z > 0 && z < 5 ? Math.min(h, DECK - .36) : h, z);              // 道路の下は、橋台の下にかくす
        n.set(-side * (bankH(side, a + e, z) - bankH(side, a - e, z)) / (2 * e), 1, -(bankH(side, a, z + e) - bankH(side, a, z - e)) / (2 * e)).normalize(); nor.push(n.x, n.y, n.z);
        const wet = ease((.15 - h) / 1.5); col.push(1 - .5 * wet, 1 - .48 * wet, 1 - .1 * wet);
        if (i && j) { const q = i * as.length + j, b = q - 1, c = q - as.length, d = c - 1; side > 0 ? idx.push(d, b, c, c, b, q) : idx.push(d, c, b, c, q, b); }
      }));
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); add(g, bankSkin, 0, 0, 0, river); }
    concreteBox(9, 3, 6.2, side * 26, DECK - 1.81, 2.5, river);               // 橋台(上面は道路のすぐ下)
    const spot = (x, z, h) => ({ x, y: bankH(side, Math.abs(x), z) - .06, z, h });
    Foliage.grass(river, Array.from({ length: 1100 }, (_, i) => { const front = i < 650, a = rnd(21.6, front ? 37 : 30), z = front ? rnd(-50, -.5) : rnd(5.6, 60); return { x: side * a, y: bankH(side, a, z) - .01, z, s: rnd(.3, .75) }; }));
    Foliage.scatter(river, 'rock', Array.from({ length: 40 }, () => ({ x: side * rnd(20.3, 21.6), y: rnd(-.1, .25), z: rnd(-50, -1), s: rnd(.25, .75) })));
    Foliage.plant(river, 'oak', Array.from({ length: 24 }, (_, i) => spot(side * (i % 3 ? rnd(23, 28.5) : rnd(28.5, 36)), rnd(-50, -4), rnd(2.8, 5))));
    const groves = side < 0 ? [[24, -20], [26, -7]] : [[25, -33], [24.5, -12]];                   // 竹林はかたまって生える
    Foliage.plant(river, 'bamboo', groves.flatMap(([gx, gz]) => Array.from({ length: 28 }, () => spot(side * clamp(gx + rnd(-2.4, 2.4), 22.2, 28.5), gz + rnd(-4, 4), rnd(4.5, 7.5)))));
    for (let i = 0; i < 420; i++) { const r = add(cylg(.006, .018, rnd(.7, 1.9), 4), lam(Math.random() < .5 ? 0x9a9248 : 0x6f8a3a), side * rnd(13.5, 20), rnd(.2, .6), rnd(-28, -2), river); r.rotation.z = rnd(-.22, .22); }
  }
  for (let i = 0; i < 7; i++) { const g = floaters(rnd(-12, 12), rnd(-28, -16), river); const l = add(cylg(.09, .13, rnd(1, 2.4), 7), wood, 0, .02, 0, g); l.rotation.set(Math.PI / 2, 0, rnd(0, 3)); }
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
    const col = { dry: new THREE.Color(0xdcc897), grass: new THREE.Color(0x8c9a58), deep: new THREE.Color(0x4c6a3a) };
    { // 浜・左右の岬・海底をまとめた1枚の地形。水の中は深くなるほど透けて消える
      const span = (stops, from) => { const out = [from]; let v = from; for (const [to, step] of stops) { while (v < to - 1e-6) { v = Math.min(to, v + step); out.push(v); } } return out; };
      const xs = span([[-90, 12], [-55, 3.5], [55, .9], [90, 3.5], [215, 12]], -215), zs = span([[-72, 2.4], [-14, 1.2], [8, .6], [30, 1.4]], -96);
      const pos = [], color = [], uv = [], idx = [], c = new THREE.Color();
      for (const x of xs) for (const z of zs) {
        const y = coastH(x, z), s = coastS(x, z), d = Math.max(s, 0), n = Math.sin(d * 1.7 + z * .9) * Math.sin(d * .6 - z * 1.3), u = clamp((z + 14) / 13, 0, 1);
        c.copy(col.dry).lerp(col.grass, clamp((d - 8 + n * 4 + patch(x, z)) / 10, 0, 1)).lerp(col.deep, clamp((d - 19 + n * 4) / 6, 0, 1)).multiplyScalar(1 + n * .06 * clamp(d / 3, 0, 1));
        c.lerp(groundColor(x, z), u);                                        // 手前は、砂浜と同じ混ぜ方
        const wet = clamp((1.15 - s) / 1.15, 0, 1), k = 1 - wet * .3, [r, g, b] = tintOf(c);
        pos.push(x, y, z); uv.push(x, z); color.push(k * r, k * (1 - wet * .04) * g, k * (1 - wet * .12) * b, y >= 0 ? 1 : clamp(1 + y / 1.3, 0, 1));
      }
      const M = zs.length;
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      add(g, new THREE.MeshLambertMaterial({ map: sandMap, vertexColors: true, transparent: true, side: THREE.DoubleSide }), 0, 0, 0, beach).renderOrder = 1;
    }
    beach.add(...surf.map(w => w.mesh));
    for (const side of [-1, 1]) {
      Foliage.plant(beach, 'pine', Array.from({ length: 62 }, () => { const d = rnd(16, 46), z = rnd(-72, -3); const x = side * (shoreX(z) + d); return { x, y: coastH(x, z) - .15, z, h: rnd(2.6, 5) }; }));   // 松は波打ち際から 16m 以上、陸の奥に
      const onSide = (d0, d1, z0, z1, size, lift) => () => { const d = rnd(d0, d1), z = rnd(z0, z1); const x = side * (shoreX(z) + d); return { x, y: coastH(x, z) + (lift || 0), z, s: size() }; };
      const many = (n, f) => Array.from({ length: n }, f);
      Foliage.scatter(beach, 'grass', many(110, onSide(9, 20, -70, -2, () => rnd(.8, 1.4))));
      Foliage.scatter(beach, 'rock', many(14, onSide(-.6, 1.6, -60, -6, () => rnd(.3, .9))));
      Foliage.plant(beach, 'pine', many(34, () => { const d = rnd(22, 52), z = rnd(-2, 29); const x = side * (shoreX(z) + d); return { x, y: coastH(x, z) - .15, z, h: rnd(2.8, 5) }; }).filter(p => side < 0 || Math.abs(p.z - 23) > 3.6));   // 左右の端の松林(東は、河口へ抜ける小道をあける)
      Foliage.scatter(beach, 'drift', many(9, onSide(2, 8, -55, -3, () => rnd(.9, 1.5))));                      // 打ち上げられた流木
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
      const groundH = (x, z) => z >= 29.5 ? backY(z) : coastH(x, z);
      const list = [], sow = (count, x0, x1, z0, z1, s0, s1, mirror) => { for (let n = 0, tries = 0; n < count && tries < count * 8; tries++) {
        const x = rnd(x0, x1) * (mirror && Math.random() < .5 ? -1 : 1), z = rnd(z0, z1), d = Math.abs(x) - shoreX(z);
        const t = z > -12 ? inland(x, z) : clamp((d - 9) / 8, 0, 1);
        if (Math.random() > t * t + (t > .05 ? .06 : 0) || (Math.abs(x - 36.5) < 2.7 && Math.abs(z - 19.6) < 1.3)) continue;   // セグウェイのポートの床には生やさない
        list.push({ x, y: groundH(x, z), z, s: rnd(s0, s1) * (.6 + .4 * t) }); n++;
      } };
      sow(1600, -45, 45, 19, 36, .35, .75); sow(1200, 27, 58, -12, 26, .4, .8, true);
      sow(700, -60, 60, 36, 55, .55, 1); sow(600, 38, 62, -65, -10, .6, 1, true);
      Foliage.grass(beach, list.filter(p => p.x < 36 || Math.abs(p.z - 23) > 1.7));   // 東の小道には生やさない
    }
    Foliage.plant(beach, 'pine', Array.from({ length: 190 }, () => { const x = rnd(-60, 60), z = rnd(33, 66); return { x, y: backY(z) - .15, z, h: rnd(3.2, 5.6) }; }));   // 浜の奥(陸側)の松林
    Foliage.scatter(beach, 'drift', Array.from({ length: 4 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * rnd(3.5, 11), y: 0, z: rnd(2.3, 4), s: rnd(.6, .95) })).map(t => Object.assign(t, { y: coastH(t.x, t.z) - .02 })));
    const groundAt = coastH;                                                // 物は地面の高さに置く(z は浜の手前)
    Foliage.scatter(beach, 'shell', Array.from({ length: 70 }, () => { const z = rnd(-.2, 2.1); const x = rnd(-9, 9); return { x, y: groundAt(x, z) + .004, z, s: rnd(.7, 1.3) }; }));
    Foliage.scatter(beach, 'star', Array.from({ length: 5 }, () => { const z = rnd(-.4, 1.8); const x = (Math.random() < .5 ? -1 : 1) * rnd(2.5, 10); return { x, y: groundAt(x, z) + .004, z, s: rnd(.8, 1.2) }; }));
    const onGround = (x, z) => { const g = new THREE.Group(); g.position.y = coastH(x, z) - DECK - .03; beach.add(g); return g; };   // 道具は少し砂に沈める
    parasol(onGround(-6.4, 6), -6.4, 6);                                     // 釣り座(z = .9 を左右に動く)をふさがない、浜の奥に立てる
    cooler(1.9, 1.3, onGround(1.9, 1.3)); bucket(-1.6, 1.3, 0x2f6fb5, onGround(-1.6, 1.3));
  }
  // 沖の消波ブロック: 積み上がったテトラ、大きな灯台と島（陸は見えない）
  const leg = cylg(.2, .5, 1.5, 8), up = V(0, 1, 0), dirs = [V(0, 1, 0), V(.943, -.333, 0), V(-.471, -.333, .816), V(-.471, -.333, -.816)];
  const tetSkinb8b5a9 = tetraMat(0xb8b5a9);
  const tetra = (x, y, z, k) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(rnd(0, 6), rnd(0, 6), 0); g.scale.setScalar(k); offshore.add(g); for (const d of dirs) { const m = add(leg, tetSkinb8b5a9, d.x * .65, d.y * .65, d.z * .65, g); m.quaternion.setFromUnitVectors(up, d); } };
  for (const side of [-1, 1]) for (let i = 0; i < 90; i++) { const u = Math.random(); tetra(side * (12.5 + u * 8 + rnd(0, 1.5)), -.6 + u * rnd(1.5, 4), rnd(-30, -2.6), rnd(.9, 1.6)); }   // 海の中だけ。岸壁の上には出ない
  { // 大きな灯台の下の堤防: 海底から立つコンクリートの堤体を沖の右手へ延ばし、外海側に胸壁、両側と先端に消波ブロック
    concreteBox(152, 5.6, 5, 84, -1, -44, offshore);                             // 上面は y = 1.8(x: 8〜160)
    concreteBox(142, .7, .8, 89, 2.15, -46.1, offshore);                         // 胸壁
    for (let x = 8; x < 66; x += 1.6) for (const s of [-1, 1]) tetra(x + rnd(-.5, .5), rnd(-.3, .7), -44 + s * (rnd(3, 4) + 2.4 * Math.sqrt(Math.max(0, 1 - ((x - 15) / 5.5) ** 2))), rnd(1, 1.35));   // 灯台の丸い土台はよけて積む
    for (let i = 0; i < 14; i++) tetra(rnd(5.5, 8), rnd(-.3, .8), rnd(-47, -41), rnd(1, 1.35));
  }
  lighthouse(offshore, 15, 2.05, -44, 15.2, 1.75, '#ecebe4');
  // [x, z, 横の半分, 奥行きの半分, 峰[横の位置, 高さ, 幅], 離れ岩[横の位置, 高さ, 幅], 浜辺[横の位置, 幅], 模様の種]
  harbor.isles = [
    [-132, -300, 31, 13, [[-.42, 7.5, .3], [.12, 14.5, .26], [.5, 8.5, .2]], [[1.1, 3.6, 1.5], [1.2, 1.7, 1.1]], [[-.14, .2]], 3.1],
    [-84, -322, 17, 9, [[-.3, 9.5, .22], [.28, 5.5, .3]], [[-1.18, 4.6, 1.3], [-1.33, 2.2, .9], [1.15, 1.6, 1.2]], [[.04, .24]], 7.7],
    [190, -360, 46, 17, [[-.6, 8, .22], [-.18, 18, .24], [.24, 12.5, .2], [.66, 6.5, .24]], [[-1.07, 5.5, 2], [-1.17, 2.6, 1.4], [1.1, 3.2, 1.8]], [[-.42, .12], [.46, .17]], 12.4]
  ].map(o => island(offshore, ...o));
}
// 散策できる陸地（河口・砂浜・消波ブロック）
{ const [, river, beach, offshore] = scenery, wood = lam(0x6a4d33), dark = lam(0x4a3524);
  // 河口: 足元は川に架かる橋。橋の上から釣る
  { const deck = lam(0xffffff, { map: canvasTex(256, 256, speckle('#8f8d85'), 20, 2) }), girder = phong(0x7a3f30, 30), rail = phong(0x9a4a36, 60), pier = lam(0x9d9b94), joint = lam(0x55544f);
    const put = (w, h, d, m, x, y, z) => add(box(w, h, d), m, x, y, z, river);
    put(64, .3, 5, deck, 0, DECK - .15, 2.5);
    for (let x = -28; x <= 28; x += 7) put(.07, .012, 5, joint, x, DECK + .006, 2.5);
    const road = lam(0xffffff, { map: canvasTex(256, 256, speckle('#8f8d85'), 71, 2) });   // 橋の両側は、陸の上をまっすぐ伸びる道路
    for (const s of [-1, 1]) { put(227, .3, 5, road, s * 145.5, DECK - .145, 2.5); for (let x = 35; x <= 252; x += 7) put(.07, .012, 5, joint, s * x, DECK + .011, 2.5); }
    for (const z of [.55, 2.5, 4.45]) put(64, .55, .28, girder, 0, DECK - .57, z);
    for (const x of [-15, -5, 5, 15]) { concreteBox(1.3, 4.6, 3.6, x, DECK - 3.15, 2.5, river); put(1.7, .3, 4.4, pier, x, DECK - 1, 2.5); }
    for (const z of [.12, 4.88]) { const h = z < 1 ? .74 : .95;                  // 釣る側の欄干は低くして、水面をふさがない
      put(64, .14, .2, pier, 0, DECK + .06, z); for (let x = -30; x <= 30; x += 2) put(.055, h, .055, rail, x, DECK + h / 2, z);
      put(64, .05, .08, rail, 0, DECK + h, z); if (h > .8) put(64, .05, .05, rail, 0, DECK + .55, z); }
  }
  // 橋の後ろは上流へ川が続く。両岸は土手、その外は草地と木立、漁小屋とベンチ
  { const earth = turf(0x5d793d), meadow = turf(0x66843f);
    add(box(70, .2, 300), lam(0x34463a), 0, -4, 154, river);                     // 川底
    add(box(70, 4, 90), earth, 0, DECK - 2.05, 265, river);                      // ずっと上流は山すその陸
    for (const s of [-1, 1]) add(box(230, 4, 371), earth, s * 144, DECK - 2.05, 124.5, river);   // 土手の外側の陸
    for (const s of [-1, 1]) add(box(30, .03, 130), meadow, s * 44.5, DECK - .02, 69, river);
    harbor.buildUpstream = () => upstreamRange(river);                                                       // 上流の山
    const many = (n, f) => Array.from({ length: n }, () => f(Math.random() < .5 ? -1 : 1));
    const offRoad = (z, m) => z < -m || z > 5 + m;                              // 道路(z 0〜5)にかからない所
    Foliage.scatter(river, 'rock', many(90, s => ({ x: s * rnd(20.2, 21.8), y: rnd(-.1, .25), z: rnd(6, 130), s: rnd(.25, .8) })));
    Foliage.plant(river, 'oak', many(80, s => ({ x: s * rnd(31, 52), y: DECK - .02, z: rnd(-2, 190), h: rnd(3.6, 6.5) })).filter(p => offRoad(p.z, 2.5)));
    for (const [gx, gz] of [[-33, 20], [34, 42], [-35, 66], [33, 92], [-34, 120]]) Foliage.plant(river, 'bamboo', Array.from({ length: 34 }, () => ({ x: gx + rnd(-3, 3), y: DECK - .02, z: gz + rnd(-6, 6), h: rnd(5, 8) })));
    for (const s of [-1, 1]) for (let i = 0; i < 520; i++) { const r = add(cylg(.006, .018, rnd(.7, 1.9), 4), lam(Math.random() < .5 ? 0x9a9248 : 0x6f8a3a), s * rnd(17, 21), rnd(.2, .6), rnd(6, 80), river); r.rotation.z = rnd(-.22, .22); }
    const grass = many(1800, s => ({ x: s * rnd(31, 52), y: DECK, z: rnd(-4, 90), s: rnd(.3, .7) })).filter(p => offRoad(p.z, .3) && (Math.abs(p.x - 35) > 3 || Math.abs(p.z - 14) > 2.6) && (Math.abs(Math.abs(p.x) - 36.8) > 2.7 || Math.abs(p.z - 5.6) > 1.3));
    Foliage.grass(river, grass);
    for (let i = 0; i < 60; i++) add(new THREE.SphereGeometry(.035, 6, 4), lam(Math.random() < .5 ? 0xf2d94a : 0xf4f4f0), (i % 2 ? 1 : -1) * rnd(31, 42), DECK + .09, rnd(5.5, 40), river);
  }
  add(box(5, 2.4, 4), aged('#80684e', { planks: 9, rust: .5, rx: 2 }), 35, DECK + 1.2, 14, river); const roof = add(new THREE.ConeGeometry(4.1, 1.5, 4), aged('#5c6062', { ribs: 24, rust: 2.2, rx: 2 }), 35, DECK + 3.15, 14, river); roof.rotation.y = Math.PI / 4; add(box(1.1, 1.7, .08), aged('#4d3a2a', { planks: 5, rust: .6 }), 35, DECK + .85, 11.97, river);
  add(box(2.2, .1, .6), wood, -33, DECK + .5, 8, river); add(box(2.2, .5, .08), wood, -33, DECK + .85, 8.34, river); for (const s of [-1, 1]) add(box(.12, .5, .5), dark, -33 + s * .95, DECK + .25, 8, river);
  // 砂浜: 海の家、引き上げた舟、流木、浜の草、足あと
  umiHouse(beach); rowBoat(beach, -10.7, 6);
  Foliage.scatter(beach, 'drift', Array.from({ length: 10 }, () => ({ x: rnd(-21, 21), y: DECK - .01, z: rnd(3.5, 22), s: rnd(.6, 1) })));
  Foliage.scatter(beach, 'grass', Array.from({ length: 130 }, () => ({ x: rnd(-28, 28), y: DECK, z: rnd(17, 30), s: rnd(.7, 1.1) })));
  // 足あと: かかと、土踏まず、指の跡
  { const c = canvasTex(64, 128, g => { g.clearRect(0, 0, 64, 128); g.fillStyle = 'rgba(140,108,62,.42)'; const oval = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
      oval(32, 100, 15, 19); oval(38, 74, 8, 16); oval(32, 46, 21, 17); [[14, 21, 8], [28, 14, 6], [39, 15, 5], [48, 20, 4.5], [55, 27, 4]].forEach(([x, y, r]) => oval(x, y, r, r * 1.15)); }, 1, 1);
    const m = new THREE.MeshLambertMaterial({ map: c, transparent: true, depthWrite: false });
    for (let i = 0; i < 34; i++) { const f = add(new THREE.PlaneGeometry(.17, .34), m, -2 + (i % 2) * .28 + Math.sin(i * .2) * 1.5, DECK + .012, 2.6 + i * .5, beach); f.position.y = coastH(f.position.x, f.position.z) + .012; f.rotation.set(-Math.PI / 2, 0, -Math.cos(i * .2) * .6); f.scale.x = i % 2 ? -1 : 1; } }
  // 沖の消波ブロック: コンクリートの上面を囲むテトラ、手すり
  const leg = cylg(.2, .5, 1.5, 8), up = V(0, 1, 0), dirs = [V(0, 1, 0), V(.943, -.333, 0), V(-.471, -.333, .816), V(-.471, -.333, -.816)];
  const tetSkinc0bdb1 = tetraMat(0xc0bdb1);
  // 陸のテトラは、海へ入れる前の置き場。3本足で床に立て、向きをそろえて並べ、2段目は下の段の足の間に載せる(足が宙へ突き出す、端の列には載せない)
  // 間隔と高さは、同じ形どうしが触れるだけでめり込まない値(大きさ 1 の時)
  const K = 1.15, ALONG = 2.56 * K, ACROSS = 1.9 * K, FOOT = .656 * K, UP = [.82 * 1.9 * K, .572 * K, .5 * 2.56 * K];
  // 足の先は少しだけ床に沈め、足元と真ん中の下に接地の影を敷く(足の縁だけで触れていると、浮いて見えるため)
  const SINK = .07 * K, soils = [];
  const yard = (x, z, turn, rows, n) => {                                     // rows: 奥行きの列数、n: 1列の数
    const lot = new THREE.Group(); lot.position.set(x, DECK - SINK, z); lot.rotation.y = turn; offshore.add(lot);
    const soil = (px, pz, r) => soils.push([x + px * Math.cos(turn) + pz * Math.sin(turn), z - px * Math.sin(turn) + pz * Math.cos(turn), r]);
    const put = (px, py, pz) => { for (const d of dirs) { const m = add(leg, tetSkinc0bdb1, px + d.x * .65 * K, py + d.y * .65 * K, pz + d.z * .65 * K, lot); m.scale.setScalar(K); m.quaternion.setFromUnitVectors(up, d); } };
    for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const u = (i - (rows - 1) / 2) * ACROSS, v = (j - (n - 1) / 2) * ALONG; put(u, FOOT, v); soil(u, v, 1.25 * K); for (const d of dirs) if (d.y < 0) soil(u + d.x * 1.32 * K, v + d.z * 1.32 * K, .46 * K); if (i < rows - 2 && j < n - 1) put(u + UP[0], FOOT + UP[1], v + UP[2]); }
  };
  for (const x of [-16.6, 16.6]) yard(x, 19.6, Math.PI / 2, 3, 5); for (const s of [-1, 1]) yard(s * 5.1, 19.6, Math.PI / 2, 3, 2);   // 奥。中央は、船着き場への通り道
  for (const s of [-1, 1]) yard(s * 23.6, 7.9, s > 0 ? 0 : Math.PI, 3, 5);     // 左右
  { const dim = canvasTex(64, 64, g => { g.clearRect(0, 0, 64, 64); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(14,16,18,.78)'); r.addColorStop(.45, 'rgba(14,16,18,.5)'); r.addColorStop(1, 'rgba(14,16,18,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, 1, 1);
    const flat = new THREE.PlaneGeometry(2, 2); flat.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ map: dim, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), soils.length), M = new THREE.Matrix4();
    soils.forEach(([x, z, r], i) => m.setMatrixAt(i, M.makeScale(r, 1, r).setPosition(x, DECK + .012, z))); m.castShadow = false; offshore.add(m); }
  for (let x = -18; x <= 18; x += 3) { if (Math.abs(x) < 4) continue; add(cylg(.04, .04, .9, 8), phong(0xaab2b8, 80), x, DECK + .45, .55, offshore); }
  for (const s of [-1, 1]) add(box(14, .06, .06), phong(0xaab2b8, 80), s * 11, DECK + .9, .55, offshore);
  for (let x = -18; x <= 18; x += 6) add(box(.08, .01, 13), lam(0x6f6e68), x, DECK + .006, 7.5, offshore);
  for (let i = 0; i < 9; i++) add(cylg(rnd(.2, .7), rnd(.2, .7), .008, 12), phong(0x2c4652, 120), rnd(-16, 16), DECK + .007, rnd(1.5, 12), offshore);
}
// 火力発電所: 対岸のボイラー建屋と紅白の煙突、燃料タンク、鉄塔、温排水の吐き口。手前は構内の舗装と配管
const smoke = [];
const plantNight = { mats: [], lamps: [], reds: [], waves: [], pools: [] };            // 夜景: 照らされる壁、構内の灯り、煙突の赤い灯、水面の映り込み
const glowTexOf = (() => { const made = {}; return rgb => made[rgb] || (made[rgb] = canvasTex(64, 64, c => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(.14, `rgba(${rgb},1)`); r.addColorStop(.42, `rgba(${rgb},.3)`); r.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = r; c.fillRect(0, 0, 64, 64); })); })();
function nightGlow(parent, x, y, z, rgb, size) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexOf(rgb), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  m.position.set(x, y, z); m.scale.setScalar(size); m.visible = false; parent.add(m); return m;
}
let smokeT = 0;
const puffTex = [0, 1, 2, 3].map(() => { const t = canvasTex(128, 128, c => {       // 煙のひと固まり: ふちのぼやけた小さな玉を寄せ集める
  for (let i = 0; i < 60; i++) { const a = rnd(0, 6.3), R = Math.pow(Math.random(), .7) * 38, x = 64 + Math.cos(a) * R, y = 64 + Math.sin(a) * R, r = rnd(9, 24), v = Math.round(clamp(236 - (y - 64) * .7 + rnd(-10, 10), 180, 255)), g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v + 3},.46)`); g.addColorStop(1, `rgba(${v},${v},${v + 3},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
}); return t; });
// 温排水: 水面の吐き口からわき出る水(落ちはしない)、口もとのしぶき、沖へ広がる流れ
const outfalls = { time: { value: 0 }, light: { value: 1 }, sprays: [] };
const flowMat = (speed, sx, sy, alpha) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { time: outfalls.time, light: outfalls.light, flow: { value: new THREE.Vector4(speed, sx, sy, alpha) } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform float time, light; uniform vec4 flow; varying vec2 u;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec2 p = vec2(u.x*flow.y, u.y*flow.z - time*flow.x);
      float k = n(p)*0.6 + n(p*vec2(2.3,2.0) - vec2(0.0, time*flow.x*0.7))*0.4;
      float edge = smoothstep(0.0, 0.16, u.x) * smoothstep(0.0, 0.16, 1.0 - u.x);
      float a = flow.w * edge * smoothstep(0.3, 0.72, k) * (1.0 - smoothstep(0.55, 1.0, u.y)*0.92);
      gl_FragColor = vec4(mix(vec3(0.62,0.8,0.84), vec3(1.0), smoothstep(0.45,0.75,k)) * light, a);
    }` });
function outfall(x, parent) {
  const sheet = (W, fn, mat, order) => {                                     // fn(u, v) → [x, y, z]
    const g = new THREE.PlaneGeometry(1, 1, 10, 18), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { const u = U.getX(i), v = 1 - U.getY(i); U.setY(i, v); P.setXYZ(i, ...fn(u, v)); }
    const m = new THREE.Mesh(g, mat); m.renderOrder = order; parent.add(m); return m;
  };
  const gush = (lift, wide) => (u, v) => [x + (u - .5) * (wide + v * 1.3),                 // 口の中から水面を盛り上げて押し出す
    .045 + lift * Math.sin(Math.PI * u) * Math.exp(-2.6 * v), -46.5 + 2.6 * v];
  sheet(3, gush(.62, 3.1), flowMat(1.9, 9, 4, 1.0), 4);
  sheet(3, gush(.85, 2.4), flowMat(2.8, 16, 6, .85), 5);
  sheet(3, (u, v) => [x + (u - .5) * (3.6 + v * 5), .03, -44.4 + 11 * v], flowMat(1.8, 8, 7, 1.0), 3);   // 沖へ広がる流れ
  const N = 320, pos = new Float32Array(N * 3), vel = [];
  for (let i = 0; i < N; i++) vel.push({ t: rnd(0, .6) });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dot = canvasTex(32, 32, c => { const r = c.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.55, 'rgba(235,248,255,.8)'); r.addColorStop(1, 'rgba(235,248,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32); }, 1, 1);
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: .14, transparent: true, depthWrite: false, opacity: .9 }));
  pts.frustumCulled = false; pts.renderOrder = 6; parent.add(pts);
  const mist = [];                                                           // 口もとの白い泡立ち
  for (let i = 0; i < 6; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex[i % 4], transparent: true, depthWrite: false })); m.position.set(x - 1.4 + i * .56, .2, -46.1 + rnd(-.1, .3)); m.renderOrder = 6; parent.add(m); mist.push(m); }
  outfalls.sprays.push({ x, pts, vel, mist });
}
function updateOutfalls(dt) {
  if (!scenery[4].visible) return;                                          // 発電所にいない間は動かさない
  if (!outfalls.ran) { outfalls.ran = true; for (let k = 0; k < 20; k++) updateOutfalls(.05); }   // 初めて見える時に、もう流れ出ているように
  outfalls.time.value += dt; outfalls.light.value = .5 + .5 * clamp((sun.light - .55) / .45, 0, 1);
  const T = outfalls.time.value, L = outfalls.light.value;
  for (const s of outfalls.sprays) {
    const P = s.pts.geometry.attributes.position;
    s.vel.forEach((p, i) => {
      p.t -= dt;
      if (p.t <= 0) { p.t = rnd(.25, .65); p.x = s.x + rnd(-1.5, 1.5); p.y = rnd(.1, .45); p.z = -46.4 + rnd(0, 1.2); p.vx = rnd(-.4, .4); p.vy = rnd(.5, 2.2); p.vz = rnd(1, 3.4); }
      if (p.x === undefined) { P.setXYZ(i, s.x, -5, -46); return; }
      p.vy -= 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P.setXYZ(i, p.x, Math.max(-.2, p.y), p.z);
    });
    P.needsUpdate = true; s.pts.material.color.setScalar(L);
    s.mist.forEach((m, i) => { const w = Math.sin(T * 7 + i * 2.1); m.scale.set(1.35 + w * .25, .7 + w * .18, 1); m.material.opacity = .55 + w * .15; m.material.color.setScalar(L); });
  }
}
// 面の向きと高さで明暗を焼き込む。左手前の上から光が当たった見え方(丸い物は左が明るく右が暗い)
function bakeShade(group) {
  const L = V(-.72, .5, .48).normalize(), n = V(0, 0, 0), nm = new THREE.Matrix3();
  group.children.forEach(o => {
    if (!o.isMesh || !(o.material.isMeshLambertMaterial || o.material.isMeshPhongMaterial)) return;
    if (o.isInstancedMesh) o.geometry = o.geometry.clone();
    o.updateMatrix(); nm.getNormalMatrix(o.matrix);
    const N = o.geometry.attributes.normal, P = o.geometry.attributes.position, col = [];
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, H = Math.max(1e-3, bb.max.y - bb.min.y);
    for (let i = 0; i < N.count; i++) {
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      const d = n.dot(L), up = (P.getY(i) - bb.min.y) / H;
      const k = (d > 0 ? .84 + .66 * d : .84 + .4 * d) * (o.isInstancedMesh ? 1 : .9 + .17 * up);
      col.push(k, k, k * (d > .3 ? .97 : 1.04));                              // 日なたは暖かく、陰は青み
    }
    o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    o.material.vertexColors = true; o.material.needsUpdate = true;
  });
}
// ---------------- 火力発電所 ----------------
// 海沿いの発電所: ボイラー建屋と長いタービン建屋、鉄骨に支えられた煙突、燃料タンク、配管の架台、荷揚げの桟橋、送電鉄塔
function thermalPlant(plant) {
  const Y = 1.7, white = aged('#dfe1dc', { rust: .25, ribs: 24, rx: 4 }), blue = aged('#4f86b0', { rust: .25, ribs: 16, rx: 2 }), grey = aged('#a9b0b2', { rust: .5, ribs: 12, rx: 3 }),
    red = aged('#b4483a', { rust: .5 }), cream = aged('#d8cdb0', { rust: .2, ribs: 20, rx: 6 }), concrete = aged('#8f8e86', { rust: .15, rx: 8 }), tank = aged('#e6e5de', { rust: .35, rx: 4 }), glass = phong(0x2c4356, 130), dark = lam(0x2e3438), steel = phong(0x9aa3a8, 60), pipe = phong(0xc8ccc8, 70), ochre = phong(0xc9a227, 40);
  const put = (w, h, d, m, x, y, z) => add(box(w, h, d), m, x, y, z, plant);
  const steelRed = phong(0xb8463a, 40), steelWhite = phong(0xeceee9, 40);
  // 夜に照らす材料: [材料, 光の色, 絵をそのまま光らせるか]
  for (const [m, col] of [[white, 0x4c5250], [blue, 0x3a4850], [grey, 0x3c4240], [red, 0x6a3a34], [tank, 0x42483f], [steelRed, 0x8a2a20], [steelWhite, 0x9a9c98], [steel, 0x30363a], [pipe, 0x3c4440], [ochre, 0x4a3c14], [cream, 0x4a4636], [concrete, 0x2a2c2a]]) plantNight.mats.push({ m, col: new THREE.Color(col) });
  plantNight.mats.push({ m: glass, col: new THREE.Color(0xd8e2c8) });       // 窓の明かり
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
  put(52, 6, 6, cream, -7, Y + 3, -53); put(52.4, .5, 6.4, grey, -7, Y + 6.2, -53); put(52.1, .8, 6.1, blue, -7, Y + 4.7, -53);       // タービン建屋
  for (let x = -31; x <= 17; x += 2.4) { put(1.5, .9, .08, glass, x, Y + 2.9, -49.98); put(.3, 6, .12, grey, x + 1.2, Y + 3, -49.97); }
  for (let x = -29; x <= 17; x += 6.5) add(cylg(.55, .65, .8, 12), grey, x, Y + 6.8, -53, plant);
  for (const [x, h, from] of [[-35, 33, -20], [21, 37, 6]]) {                  // 煙突: 二本の筒を紅白の鉄塔が支える
    for (const s of [-1, 1]) { add(cylg(.75, .8, h, 18), grey, x + s * .95, Y + h / 2, -62, plant); add(cylg(.9, .9, 1.4, 18), red, x + s * .95, Y + h - .7, -62, plant); add(cylg(.6, .6, .1, 18), dark, x + s * .95, Y + h + .03, -62, plant); }
    tower(x, -62, h - 3, 4.4, 2, 7, .26, steelRed, steelWhite);
    for (const [k, w, size] of [[1.02, 1.7, 4.2], [.64, 2.7, 2.8], [.36, 3.6, 2.5]]) for (const sx of [-1, 1]) { const r = nightGlow(plant, x + sx * w, Y + h * k + .3, -60.8, '255,20,20', size); r.material.blending = THREE.NormalBlending; r.renderOrder = 5; plantNight.reds.push(r); }
    for (const k of [.36, .64, .86]) put(5.6 - k * 2, .18, 5.6 - k * 2, steel, x, Y + h * k, -62);
    const dir = Math.sign(x - from), len = Math.abs(x - from) - 8; put(len, 2.2, 2.2, grey, from + dir * (7 + len / 2), Y + 8, -62.5); put(.4, 7, .4, steel, from + dir * (7 + len / 2), Y + 3.5, -62.5);   // 煙道
    for (let i = 0; i < 46; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex[i % 4], transparent: true, depthWrite: false, rotation: rnd(0, 6.3) })); plant.add(m);
      smoke.push({ m, x, y: Y + h, k: (i + rnd(-.4, .4)) / 46, ph: rnd(0, 6.3), spin: rnd(-.25, .25), size: rnd(.7, 1.35), side: rnd(-1, 1) }); }
  }
  for (const [x, z, r, h] of [[34, -60, 4.6, 6.5], [45, -59, 4.6, 6.5], [56, -62, 3.6, 5], [-49, -60, 4.2, 6], [-58, -55, 2.4, 4]]) {   // 燃料タンク: 丸屋根、帯、らせん階段、屋上の手すり
    add(cylg(r + .03, r + .03, .7, 36), blue, x, Y + h * .8, z, plant); add(cylg(r + .15, r + .2, .7, 36), concrete, x, Y + .35, z, plant);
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
  // 凹凸: 軒、柱、ひさし、張り出した棟、ダクト。影は面に直接描いて、逆光でも立体に見えるようにする
  const shade = a => new THREE.MeshBasicMaterial({ color: 0x0c141c, transparent: true, opacity: a, depthWrite: false });
  const soft = shade(.22), deepShade = shade(.38);
  const cast = (w, h, x, y, z, m) => add(new THREE.PlaneGeometry(w, h), m || soft, x, y, z, plant);
  for (const x of [-20, 6]) {
    put(15.7, .5, 9.7, concrete, x, Y + 15.1, -61); cast(15, .9, x, Y + 14.4, -56.38, deepShade);       // 屋上の軒
    cast(15, .5, x, Y + 12.0, -56.44);
    for (const dx of [-7.2, .9, 7.2]) { put(.55, 12.2, .55, white, x + dx, Y + 6.1, -56.3); cast(.55, 12.2, x + dx + .55, Y + 5.8, -56.46); }   // 柱
    for (const y of [3.6, 6.3, 9]) { put(14.9, .16, .75, concrete, x, Y + y, -56.2); cast(14.9, .42, x + .3, Y + y - .32, -56.4); }              // 各階のひさしと歩廊
    for (const y of [3.6, 6.3, 9]) for (let dx = -7; dx <= 7; dx += 1.4) put(.05, .7, .05, steel, x + dx, Y + y + .42, -55.85);
    for (const y of [3.6, 6.3, 9]) put(14.9, .06, .06, steel, x, Y + y + .78, -55.85);
    cast(1.4, 12, x + .2 - 2.5 + 3.4, Y + 6, -56.33);
    add(cylg(.85, .85, 11, 20), grey, x - 4.6, Y + 6.5, -55.4, plant); cast(1.1, 10, x - 3.4, Y + 6, -56.32);   // 丸いダクト
    add(new THREE.SphereGeometry(.85, 20, 10), grey, x - 4.6, Y + 12, -55.4, plant);
    for (const y of [2, 5, 8, 11]) add(new THREE.TorusGeometry(.9, .09, 6, 24), steel, x - 4.6, Y + y, -55.4, plant).rotation.x = Math.PI / 2;
  }
  put(52.8, .35, 6.9, concrete, -7, Y + 6.1, -53); cast(52, .55, -7, Y + 5.55, -49.9, deepShade);           // タービン建屋の軒
  cast(52, .35, -7, Y + 4.2, -49.9);
  put(52.3, .9, 6.3, concrete, -7, Y + .45, -53);                                                           // 腰のコンクリート
  for (let x = -31; x <= 17; x += 2.4) { put(1.7, .14, .34, white, x, Y + 2.37, -49.9); put(1.7, .14, .28, concrete, x, Y + 3.45, -49.92); cast(1.6, .3, x + .1, Y + 2.14, -49.88); cast(1.5, .22, x, Y + 3.24, -49.9, deepShade); cast(.3, 4.4, x + 1.5, Y + 3, -49.9); }
  for (const [x, w, h] of [[-29, 4.4, 4.2], [-9.5, 6, 4.8], [12, 4.4, 3.8]]) {                              // 手前に張り出した棟
    put(w, h, 1.7, white, x, Y + h / 2, -49.2); put(w + .35, .3, 2.05, concrete, x, Y + h + .12, -49.2);
    cast(w, .4, x, Y + h - .2, -48.33, deepShade); cast(1, h, x + w / 2 + .5, Y + h / 2 - .2, -49.86, deepShade);
    put(w * .3, h * .55, .1, dark, x - w * .18, Y + h * .275, -48.32); for (let k = 0; k < 6; k++) put(w * .28, .07, .14, steel, x + w * .24, Y + h * .35 + k * .24, -48.3);   // 扉と換気口
  }

  // 構内の灯り: 白と緑がかった水銀灯、ところどころ橙
  const lampCol = () => { const r = Math.random(); return r < .62 ? '225,250,240' : r < .82 ? '150,255,190' : '255,196,110'; };
  const lamp = (x, y, z, size, rgb) => plantNight.lamps.push(nightGlow(plant, x, y, z, rgb || lampCol(), size || rnd(.9, 1.9)));
  for (let x = -54; x <= 56; x += 2.6) lamp(x + rnd(-.8, .8), Y + rnd(.5, 3), -47.8);                    // 配管と岸の列
  for (let x = -30; x <= 17; x += 3.6) { lamp(x, Y + 6.6, -49.8, rnd(.7, 1.2)); }                        // タービン建屋の屋上
  for (const bx of [-20, 6]) for (let i = 0; i < 26; i++) lamp(bx + rnd(-9, 9), Y + 3 * Math.ceil(rnd(0, 5)) + rnd(-.2, .2), -56.2, rnd(.6, 1.4));   // ボイラーの各階の足場
  for (const [tx, tz, r, h] of [[34, -60, 4.6, 6.5], [45, -59, 4.6, 6.5], [56, -62, 3.6, 5], [-49, -60, 4.2, 6]]) for (let i = 0; i < 4; i++) lamp(tx - r + i * r * .66, Y + h + .4, tz + r + .2, rnd(.7, 1.1));
  for (let x = 28; x <= 52; x += 6) lamp(x, Y + 2.2, -42.6, 1.6);                                          // 桟橋
  // 水面に伸びる灯りの帯(波で切れ切れに揺れる)
  const streak = canvasTex(16, 128, c => { for (let y = 0; y < 128; y += 3) { c.fillStyle = `rgba(255,255,255,${(1 - y / 128) * rnd(.25, 1)})`; c.fillRect(rnd(0, 6), y, rnd(5, 12), rnd(1, 2.4)); } });
  for (const [x, rgb, w] of [[-52, 0xd8fff0, .8], [-44, 0xffc474, .7], [-35, 0xff4038, 1.3], [-27, 0xd8fff0, 1], [-20, 0xeafff4, 1.6], [-12, 0xffc474, .8], [-4, 0x9affc0, 1], [4, 0xeafff4, 1.5], [13, 0xd8fff0, .8], [21, 0xff4038, 1.3], [30, 0xffc474, .9], [38, 0xeafff4, 1.1], [46, 0x9affc0, .8], [54, 0xd8fff0, .9]]) {
    const m = add(new THREE.PlaneGeometry(w, 17), new THREE.MeshBasicMaterial({ map: streak, color: rgb, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), x, .2, -37.5, plant);
    m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.visible = false; plantNight.waves.push(m);
  }
  // 送電の鉄塔と高圧線: 発電所から右手の岸を通って内陸へ、6本(3段の腕の左右)を懸垂線で張る
  const pylons = [[58, -68], [55, 11], [56, 70]], ARMS = [[15, 3.5], [19, 3.5], [23, 2.5]], cable = new THREE.MeshBasicMaterial({ color: 0x22272b }), ceramic = phong(0x8a4a34, 80);
  for (const [x, z] of pylons) { tower(x, z, 24, 2.6, .5, 8, .16, steel); for (const [k, hw] of ARMS) { put(hw * 2, .14, .14, steel, x, Y + k, z); for (const e of [-1, 1]) add(cylg(.09, .09, .7, 8), ceramic, x + e * hw, Y + k - .4, z, plant); } }
  const catenary = (a, b, sag) => new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const t = i / 20, k = 2.4; const p = a.clone().lerp(b, t); p.y -= sag * (Math.cosh(k / 2) - Math.cosh(k * (t - .5))) / (Math.cosh(k / 2) - 1); return p; }));
  for (const [i, j] of [[0, 1], [1, 2]]) for (const [k, hw] of ARMS) for (const e of [-1, 1]) {
    const a = V(pylons[i][0] + e * hw, Y + k - .75, pylons[i][1]), b = V(pylons[j][0] + e * hw, Y + k - .75, pylons[j][1]);
    add(new THREE.TubeGeometry(catenary(a, b, 3), 40, .07, 4), cable, 0, 0, 0, plant);
  }
  bakeShade(plant);
}
// 右手は陸続き: 岸壁から発電所へ渡る道路。白線、ガードレール、街灯
function plantRoad(plant) {
  const X = 40, ground = lam(0xffffff, { map: canvasTex(256, 256, speckle('#8d9092'), 8, 8) }), asphalt = lam(0xffffff, { map: canvasTex(256, 256, speckle('#55585c'), 2, 16) }),
    white = lam(0xe8e8e2), yellow = lam(0xd9b23a), steel = phong(0x9aa3a8, 60), pole = phong(0x8d959b, 50), rope = phong(0xc9ced2, 70);
  const put = (w, h, d, m, x, y, z) => add(box(w, h, d), m, x, y, z, plant);
  put(36, .2, 30, ground, 48, DECK - .1, 15); concreteBox(36, 7, 30, 48, DECK - 3.71, 15.01, plant); put(36, .14, .45, lam(0xc9c4b2), 48, DECK + .06, .2);   // 右手の岸
  concreteBox(10, 3, 47, X, -.02, -23.5, plant);                              // 渡りの盛り土(上面 y = 1.48)
  put(7, .05, 76, asphalt, X, DECK + .005, -9);                               // 車道
  for (const s of [-1, 1]) put(.14, .012, 76, white, X + s * 3.2, DECK + .035, -9);
  for (let z = -45; z < 28; z += 5) put(.14, .012, 2.6, yellow, X, DECK + .035, z);
  for (const s of [-1, 1]) { for (let z = -46; z <= -.5; z += 3.2) put(.1, .75, .1, steel, X + s * 4.5, DECK + .37, z); put(.07, .24, 46, rope, X + s * 4.45, DECK + .62, -23.3); }   // ガードレール
  // 警備ゲート(道路の岸側の入口): 守衛所、黄と黒の遮断機、フェンス、立入禁止の看板、カラーコーン
  { const gz = 1.4, stripe = canvasTex(128, 8, c => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#1b1d20' : '#e8b51c'; c.fillRect(i * 16, 0, 16, 8); } });
    const bar = lam(0xffffff, { map: stripe }), wall = lam(0xd9d8d0), roof = lam(0x4a5862), glass = phong(0x2c4356, 130), dark = lam(0x2e3438), cone = lam(0xe8601f);
    const bx = X - 5.6;
    put(2, 2.4, 2.2, wall, bx, DECK + 1.2, gz); put(2.4, .18, 2.6, roof, bx, DECK + 2.49, gz);
    for (const s of [-1, 1]) put(1.5, .8, .06, glass, bx, DECK + 1.6, gz + s * 1.12); put(.06, .8, 1.5, glass, bx + 1.02, DECK + 1.6, gz);
    plantNight.mats.push({ m: glass, col: new THREE.Color(0xc8c09a) });
    for (const s of [-1, 1]) { const px = X + s * 3.9; put(.45, 1.1, .45, dark, px, DECK + .55, gz); const arm = put(3.7, .14, .09, bar, px - s * 1.85, DECK + 1.02, gz); arm.name = 'gateArm';
      put(.14, .2, .14, lam(0xc0392b), px, DECK + 1.2, gz); plantNight.reds.push(nightGlow(plant, px, DECK + 1.36, gz, '255,60,40', .9)); }
    for (const [x0, x1] of [[30, bx - 1], [X + 4.3, 66]]) { const n = Math.ceil((x1 - x0) / 2.4); for (let i = 0; i <= n; i++) put(.09, 1.8, .09, steel, x0 + (x1 - x0) * i / n, DECK + .9, gz);
      for (const h of [.5, 1.1, 1.7]) put(x1 - x0, .05, .05, rope, (x0 + x1) / 2, DECK + h, gz); for (let x = x0 + .3; x < x1; x += .3) put(.02, 1.5, .02, rope, x, DECK + .95, gz); }
    const sign = add(new THREE.PlaneGeometry(1.5, .75), new THREE.MeshLambertMaterial({ map: canvasTex(256, 128, c => { c.fillStyle = '#f2f1ea'; c.fillRect(0, 0, 256, 128); c.strokeStyle = '#c4322a'; c.lineWidth = 10; c.strokeRect(5, 5, 246, 118); c.fillStyle = '#c4322a'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('関係者以外', 128, 56); c.fillText('立入禁止', 128, 100); }, 1, 1) }), X - 3.6, DECK + 1.7, gz + .66, plant); sign.name = 'gateSign';
    put(.08, 1.4, .08, steel, X - 3.6, DECK + .7, gz + .62);
    for (const x of [-2.6, -1.3, 1.3, 2.6]) { add(new THREE.ConeGeometry(.2, .6, 12), cone, X + x, DECK + .32, gz + 1.4, plant); add(cylg(.11, .13, .09, 12), lam(0xf2f1ea), X + x, DECK + .34, gz + 1.4, plant); put(.42, .04, .42, dark, X + x, DECK + .04, gz + 1.4); }
  }
  const pool = canvasTex(128, 128, c => { const r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,150,.95)'); r.addColorStop(.6, 'rgba(255,196,120,.35)'); r.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); });
  for (let i = 0, z = -42; z <= 24; z += 9.4, i++) {                          // 街灯: 左右交互に、腕を車道へ
    const s = i % 2 ? 1 : -1, x = X + s * 4;
    add(cylg(.16, .2, .3, 10), pole, x, DECK + .15, z, plant); add(cylg(.07, .11, 6.4, 10), pole, x, DECK + 3.2, z, plant);
    put(1.5, .09, .09, pole, x - s * .7, DECK + 6.35, z); put(.7, .16, .34, pole, x - s * 1.55, DECK + 6.33, z); put(.5, .05, .26, phong(0xf4ead0, 120), x - s * 1.55, DECK + 6.23, z);
    plantNight.lamps.push(nightGlow(plant, x - s * 1.55, DECK + 6.15, z, '255,208,135', 3));
    const m = add(new THREE.CircleGeometry(3.6, 28), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), x - s * 2.6, DECK + .05, z, plant);
    m.rotation.x = -Math.PI / 2; m.visible = false; plantNight.pools.push(m);
  }
}
{ const plant = scenery[4], concrete = lam(0x9ea3a6), blue = aged('#5b7385', { ribs: 20, rust: 1.4, rx: 3 }), white = aged('#d9d8ce', { rust: .7, rx: 3 }), steel = phong(0x7d858c, 60), dark = lam(0x2e3438), yellow = phong(0xe0b020, 40);
  const works = new THREE.Group(); works.position.x = 16; plant.add(works);   // 発電所は右寄りに
  concreteBox(124, 3, 26, 0, .2, -60, works);                                // 埋立地(上面 y = 1.7)
  thermalPlant(works);
  plantRoad(plant);
  for (const x of [4, 9, 27]) {                                              // 温排水の吐き口と白い泡
    outfall(x, plant);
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
  const night = clamp((.85 - sun.light) / .3, 0, 1), blink = clamp(Math.sin(smokeT * Math.PI * 1.1) * 2.2 + .5, 0, 1);   // 赤い灯は 2秒弱で1回ずつ点滅
  for (const { m, col } of plantNight.mats) m.emissive.copy(col).multiplyScalar(night);
  for (const l of plantNight.lamps) { l.visible = night > .01; l.material.opacity = night; }
  for (const r of plantNight.reds) { r.visible = night * blink > .02; r.material.opacity = night * blink; }
  for (const m of plantNight.pools) { m.visible = night > .01; m.material.opacity = .5 * night; }
  plantNight.waves.forEach((w, i) => { w.visible = night > .01; w.material.opacity = night * (.75 + .2 * Math.sin(smokeT * 2.3 + i * 1.7)) * (i % 7 === 2 ? .4 + .6 * blink : 1); w.position.x += Math.sin(smokeT * 1.7 + i) * .004; });
  const lit = new THREE.Color(0xd8cfcb);
  for (const s of smoke) {                                                   // 勢いよく出て、風に倒れ、渦を巻きながら広がって消える
    s.k = (s.k + dt * .055 + 1) % 1;
    const k = s.k, sway = Math.sin(smokeT * .7 + s.ph + k * 9), roll = Math.cos(smokeT * .9 + s.ph * 2 + k * 13), wind = 1 + Math.sin(smokeT * .13 + k * 3) * .25;
    s.m.position.set(s.x + k * k * 26 * wind + sway * k * 1.6, s.y + (1 - Math.pow(1 - k, 2.4)) * 9 + k * 2 + roll * k * 1.4 + s.side * k, -62 + s.side * k * 2.5);
    s.m.scale.setScalar((2.3 + Math.pow(k, .8) * 9) * s.size);
    s.m.material.rotation += s.spin * dt;
    s.m.material.opacity = .95 * Math.min(1, k * 20) * Math.pow(1 - k, 1.15);
    s.m.material.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z).multiplyScalar(.3 + .7 * sun.light).lerp(lit, night * (1 - k * .5));   // 夜は下からの照明で白く浮かぶ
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
  if (harbor.ready) harbor.ready(inv.point);                                // 初めて行く場所の仕上げ(optimize.js)
  area = AREAS[inv.point];
  scenery.forEach((g, i) => { g.visible = i === inv.point; });
  harbor.quay.visible = !look.beach; harbor.decor.visible = inv.point === 0; harbor.slab.visible = inv.point !== 1;
  harbor.boats.visible = look.boats; harbor.wall.visible = look.wall;
  if (harbor.southRange) { harbor.southRange(); seaBed(); }
  findThings(area, [scenery[inv.point], harbor.quay, harbor.decor]);
  for (const P of pets) {
    P.a.g.visible = !(look.beach && P.type === 'cat');
    for (let n = 0; blocked(P.x, P.z, PET_R) && n < 80; n++) { P.x = rnd(-14, 14); P.z = rnd(1.4, 10); P.state = 'idle'; }
    P.kick = null;
  }
  collidePets(false);
  for (const P of pets) P.a.g.position.set(P.x, groundY(P.z), P.z);
  if (walking && blocked(spot.x, spot.z)) { spot.x = 0; spot.z = 1.6; }
}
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
  if (thief) { if (thief.mode === 'carry' || thief.mode === 'dive') freeFish(thief.f.m); freeShapes(thief.g); thief = null; }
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
    `<button data-t="${i}" ${p === cond.period ? 'class="now"' : ''}><b>${p.name}</b><br><small>${p.from}時〜</small></button>`).join('') + '</div>' + mapSvg() + POINTS.map((p, i) =>
    `<button data-i="${i}" ${p === point ? 'class="now"' : ''}><b>${p.name}</b>${p === point ? '（今ここ）' : ''}<br>釣れやすさ ${stars(p.ease)}　多いサイズ：${p.many}<br><small>${p.note}</small></button>`).join('') +
    '<button data-i="close">閉じる</button></div>';
  bindMap($('points'), i => { showPoints(false); if (POINTS[i] !== point) setPoint(i); });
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
// 夜の天球: 月は星と一緒に、右(東)から昇って左(西)へ沈む。回る軸は正面の地平線の下(tilt 度)にあり、月は軸から tilt + 8 度の所に乗っている
const MOON_MID = 23.85, MOON_HALF = 4.15;                                   // 月がいちばん高い時刻と、そこから沈むまでの時間。太陽が沈みきってから出て、昇る前に沈む
function nightSphere(t, wide) {                                             // wide: 縦長の画面では月の道を中央に寄せる
  const D = Math.PI / 180, tilt = (10 + (wide - .5) * 40) * D, far = tilt + 8 * D, half = Math.acos(Math.tan(tilt) / Math.tan(far));
  return { tilt, far, turn: half / MOON_HALF * ((t - MOON_MID + 36) % 24 - 12) };   // turn: いちばん高い時からの回転(ラジアン)
}
const along = (path, t) => { let i = 0; while (i < path.length - 2 && t > path[i + 1][0]) i++; const [a, x] = path[i], [b, y] = path[i + 1]; return x + (y - x) * clamp((t - a) / (b - a), 0, 1); };
const dirOf = (elev, azim) => { const e = elev * Math.PI / 180, a = azim * Math.PI / 180; return V(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
function skyDisc(size, draw, px) {                                          // 山や海より奥に置く丸い絵。px: 絵の細かさ(座標は 256 のまま描く)
  const c = document.createElement('canvas'); c.width = c.height = px || 256; const g = c.getContext('2d'); g.scale(c.width / 256, c.width / 256); draw(g);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(size); scene.add(s); return s;
}
const glow = (g, inner, stops) => { const r = g.createRadialGradient(128, 128, inner, 128, 128, 128); stops.forEach(([k, c]) => r.addColorStop(k, c)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); };
const disc = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
const sunDisc = skyDisc(70, g => { glow(g, 40, [[0, 'rgba(255,240,200,.75)'], [.35, 'rgba(255,200,120,.25)'], [1, 'rgba(255,180,100,0)']]); disc(g, 128, 128, 48, '#fffdf2'); });
const moonDisc = skyDisc(56, g => {
  glow(g, 50, [[0, 'rgba(255,232,190,.4)'], [1, 'rgba(255,225,180,0)']]); disc(g, 128, 128, 58, '#f2dcae');
  g.save(); g.beginPath(); g.arc(128, 128, 58, 0, 6.2832); g.clip();
  // 位置は満月の見かけ(中心 0, 0、半径 100、右と下が正)
  const K = 58 / 100, X = x => 128 + x * K, Y_ = y => 128 + y * K;
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // いつも同じ模様
  const soft = (x, y, r, col, a) => { const q = g.createRadialGradient(X(x), Y_(y), 0, X(x), Y_(y), r * K); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.6, `rgba(${col},${a * .7})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(X(x) - r * K, Y_(y) - r * K, r * 2 * K, r * 2 * K); };
  const m = document.createElement('canvas'); m.width = m.height = g.canvas.width; const mg = m.getContext('2d'); mg.scale(m.width / 256, m.width / 256); mg.fillStyle = '#a9895c';
  const sea = (cx, cy, rx, ry, tilt) => {                                     // 海: ふちがぎざぎざの暗い平原。重なりは一続きになる
    const t0 = (tilt || 0) * Math.PI / 180, blob = (x, y, a, b) => { mg.beginPath(); for (let i = 0; i <= 36; i++) { const t = i / 36 * 6.2832, k = .84 + rand() * .3, u = Math.cos(t) * a * k, v = Math.sin(t) * b * k; mg.lineTo(X(x + u * Math.cos(t0) - v * Math.sin(t0)), Y_(y + u * Math.sin(t0) + v * Math.cos(t0))); } mg.fill(); };
    blob(cx, cy, rx, ry); for (let i = 0; i < 7; i++) { const t = rand() * 6.2832; blob(cx + Math.cos(t) * rx * .85, cy + Math.sin(t) * ry * .85, rx * .22, ry * .22); }
  };
  sea(-60, -26, 22, 30, 25); sea(-70, 2, 19, 30); sea(-66, 34, 22, 22); sea(-47, 46, 20, 15, 30);   // 嵐の大洋
  sea(-13, -53, 21, 14); sea(-27, -48, 10, 9);                                // 雨の海
  sea(21, -44, 18, 17); sea(14, -55, 10, 10);                                 // 晴れの海
  sea(32, -28, 18, 14, 30); sea(20, -32, 9, 8);                               // 静かの海
  sea(52, -48, 16, 13, 25); sea(62, -36, 10, 14);                             // 豊かの海(右上)
  sea(52, -20, 10, 9);                                                        // 神酒の海
  sea(40, -79, 12, 8, 12);                                                    // 危機の海
  sea(-13, -28, 9, 10); sea(-22, -12, 7, 8); sea(-31, -3, 8, 7); sea(-13, -4, 7, 5);   // 蒸気の海と島の海
  sea(-30, 14, 9, 7); sea(-35, 28, 12, 10);                                   // 既知の海
  sea(-8, 28, 16, 12, 20); sea(5, 36, 12, 11); sea(-20, 40, 15, 11);          // 雲の海
  sea(-22, 62, 10, 8);                                                        // 湿りの海
  sea(-8, -76, 26, 4, 6); sea(-34, -70, 14, 4, -22);                          // 氷の海
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .7; if ('filter' in g) g.filter = `blur(${m.width / 340}px)`; g.drawImage(m, 0, 0); g.restore();
  g.save(); g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 420; i++) { const t = rand() * 6.2832, r = Math.sqrt(rand()) * 98; soft(Math.cos(t) * r, Math.sin(t) * r, 2 + rand() * 7, i % 2 ? '150,118,76' : '255,240,208', .16); }   // まだらな濃淡
  for (const [x, y, r] of [[25, 5, 38], [45, 30, 36], [5, -5, 22], [62, 5, 30]]) soft(x, y, r, '255,238,204', .34);   // 明るい高地
  // クレーターの光条: ティコ(右下の大きな放射)、コペルニクス、ケプラー、アリスタルコス
  const rays = (x, y, len, n, a) => { g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const t = rand() * 6.2832, L = len * (.3 + rand() * .7), q = g.createLinearGradient(X(x), Y_(y), X(x + Math.cos(t) * L), Y_(y + Math.sin(t) * L)); q.addColorStop(0, `rgba(255,242,214,${a})`); q.addColorStop(1, 'rgba(255,242,214,0)'); g.strokeStyle = q; g.lineWidth = .3 + rand() * .9; g.beginPath(); g.moveTo(X(x), Y_(y)); g.lineTo(X(x + Math.cos(t) * L), Y_(y + Math.sin(t) * L)); g.stroke(); } };
  soft(30, 56, 27, '255,243,216', .75); rays(30, 56, 105, 46, .6); soft(-45, 4, 20, '255,240,208', .65); rays(-45, 4, 36, 46, .5); soft(-60, 26, 12, '255,240,208', .55); rays(-60, 26, 24, 28, .5); soft(-83, 9, 7, '255,246,224', .7);
  for (const [x, y, r] of [[30, 56, 2.8], [-45, 4, 2.6], [-60, 26, 1.8], [-83, 8, 2]]) disc(g, X(x), Y_(y), r * K, '#fff4da');
  disc(g, X(-16), Y_(-69), 2.3 * K, 'rgba(140,112,74,.7)');                   // プラトー
  for (let i = 0; i < 520; i++) { const t = rand() * 6.2832, r = Math.sqrt(rand()) * 98, x = Math.cos(t) * r, y = Math.sin(t) * r, c = .4 + rand() * rand() * 1.8; disc(g, X(x), Y_(y), c * K, 'rgba(255,244,218,.34)'); disc(g, X(x + c * .7), Y_(y + c * .5), c * .7 * K, 'rgba(128,98,62,.2)'); }   // 小さなクレーター
  g.restore();
  const limb = g.createRadialGradient(128, 128, 40, 128, 128, 58); limb.addColorStop(0, 'rgba(170,110,50,0)'); limb.addColorStop(1, 'rgba(170,110,50,.28)'); g.fillStyle = limb; g.fillRect(60, 60, 136, 136);
  g.restore();
}, 512);

// 星空は天球。実在の星の並びを、月と同じ軸・同じ速さで回す(nightSphere)
const stars3d = (() => {
  const R = 530, D = Math.PI / 180, S = window.SKY_DATA;
  const POLE = V(0, 0, -1), MER = V(0, 1, 0), RIGHT = V(1, 0, 0), spin = new THREE.Quaternion(), EAST = V(1, 0, 0);
  const at = (ra, dec) => POLE.clone().multiplyScalar(Math.sin(dec * D)).addScaledVector(MER, Math.cos(dec * D) * Math.cos(ra * D)).addScaledVector(EAST, Math.cos(dec * D) * Math.sin(ra * D)).multiplyScalar(R);
  const night = { value: 0 }, px = { value: Math.min(2, window.devicePixelRatio || 1) };
  const fade = 'smoothstep(0.004, 0.045, (mat3(modelMatrix)*position).y/530.0)';   // 地平線より下は消す
  const group = new THREE.Group(); scene.add(group);
  const add_ = o => { o.frustumCulled = false; group.add(o); return o; };
  { const pos = [], size = [], col = [], c = new THREE.Color(), blue = new THREE.Color(0xbfd2ff), white = new THREE.Color(0xffffff), warm = new THREE.Color(0xffd2a0);
    for (let i = 0; i < S.stars.length; i += 4) {
      const [ra, dec, mag, bv] = S.stars.slice(i, i + 4), d = at(ra, dec), b = clamp((5.6 - mag) / 5.6, 0, 1.25);
      pos.push(d.x, d.y, d.z); size.push(2.2 + 6.5 * Math.pow(b, 2), .5 + .5 * Math.min(1, b * 1.6));
      if (bv < .5) c.copy(blue).lerp(white, clamp((bv + .1) / .6, 0, 1)); else c.copy(white).lerp(warm, clamp((bv - .5) / 1.1, 0, 1));
      col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.Float32BufferAttribute(size, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(col, 3));
    add_(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { night, px },
      vertexShader: `attribute vec2 look; attribute vec3 tint; uniform float night, px; varying float a; varying vec3 c; void main(){ a = night*look.y*${fade}; c = tint; gl_PointSize = px*look.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: 'varying float a; varying vec3 c; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(c, a*(0.75*(1.0 - smoothstep(0.14, 0.34, d)) + 0.35*(1.0 - smoothstep(0.1, 0.5, d)))); }' })));
  }
  const now = new Date(), start = (6.68 + .06571 * Math.floor((now - new Date(now.getFullYear(), 0, 1)) / 864e5)) * 15 * D;   // 今日の日付で、真夜中に高く来る星が変わる
  const turn = (sphere, n) => {
    group.quaternion.setFromAxisAngle(RIGHT, -sphere.tilt).multiply(spin.setFromAxisAngle(POLE, -(start + sphere.turn)));
    night.value = n;
  };
  const moon = s => V(-Math.sin(s.far) * Math.sin(s.turn), Math.sin(s.far) * Math.cos(s.turn), -Math.cos(s.far)).applyAxisAngle(RIGHT, -s.tilt);   // 天球に乗った月の向き
  return { group, turn, moon };
})();
// 流れ星: 夜、ときどき尾を引いて流れる
const meteor = (() => {
  const tex = canvasTex(256, 8, c => { const g = c.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(170,200,255,0)'); g.addColorStop(.85, 'rgba(225,235,255,.85)'); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(0, 2, 256, 4); }, 1, 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  m.visible = false; m.frustumCulled = false; scene.add(m);
  return { m, wait: rnd(5, 14), t: 0, sec: 1, from: V(0, 0, 0), move: V(0, 0, 0), tail: 60 };
})();
function updateMeteor(dt, night) {
  const M = meteor;
  if (!M.m.visible) {
    if (night < .8 || (M.wait -= dt) > 0) return;
    // 見ている方角の空に出して、斜め下へ流す
    const f = camera.getWorldDirection(V(0, 0, 0)), az = Math.atan2(f.x, -f.z) * 180 / Math.PI + rnd(-30, 30), el = rnd(14, 30), side = Math.random() < .5 ? -1 : 1;
    M.from.copy(dirOf(el, az)).multiplyScalar(500);
    M.move.copy(dirOf(el - rnd(5, 12), az + side * rnd(14, 26))).multiplyScalar(500).sub(M.from);
    M.t = 0; M.sec = rnd(.6, 1.1); M.tail = rnd(45, 90); M.m.visible = true; M.wait = rnd(8, 30);
  }
  M.t += dt; const k = M.t / M.sec;
  if (k >= 1) { M.m.visible = false; return; }
  const along_ = M.move.clone().normalize(), len = M.tail * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 1, head = M.from.clone().addScaledVector(M.move, k);
  const out = head.clone().normalize().negate(), up = out.clone().cross(along_).normalize();
  M.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along_, up, along_.clone().cross(up)));
  M.m.position.copy(camera.position).add(head).addScaledVector(along_, -len / 2);
  M.m.scale.set(len, 1.6, 1); M.m.material.opacity = night * Math.sin(Math.PI * k);
}
let skyT = null;                                                            // 画面の太陽と月が指している時刻
function moveSunMoon(dt) {
  if (skyT === null) skyT = clock.t;
  let gap = clock.t - skyT; gap -= Math.round(gap / 24) * 24;               // 時間帯を選んで飛んだ時も、すーっと動かす
  skyT = (skyT + gap * Math.min(1, dt * 1.2) + 24) % 24;
  const t = skyT, se = along(SUN_PATH, t), night = clamp((.85 - sun.light) / .3, 0, 1);
  const wide = clamp(camera.aspect / 1.6, .5, 1);                           // 縦長の画面では中央に寄せる
  // 正面が北なので、太陽も月も右(東)から昇って左(西)へ沈む。出る側と沈む側は必ず反対
  const sd = dirOf(se, wide * (28 - 56 * clamp((t - 4.8) / 14.6, 0, 1)));              // 5時ごろ右から、19時ごろ左へ
  const sphere = nightSphere(t, wide), md = stars3d.moon(sphere), me = Math.asin(md.y) * 180 / Math.PI;   // 月は星と一緒に動く
  sunDisc.position.copy(camera.position).addScaledVector(sd, 520); sunDisc.visible = se > -4;
  moonDisc.position.copy(camera.position).addScaledVector(md, 520); moonDisc.visible = me > -3 && !sunDisc.visible;
  const low = clamp(1 - (se - 2) / 22, 0, 1);                               // 低いほど赤い
  sunDisc.material.color.setRGB(1, 1 - .45 * low, 1 - .72 * low);
  SUN.copy(se > -3 ? sd : md);                                              // 水面の照り返しと空の明るみは、出ている方に合わせる
  moonShine.value = se > -3 ? 0 : night * clamp((me + 1) / 5, 0, 1);
  stars3d.group.position.copy(camera.position); stars3d.group.visible = night > 0;
  if (night > 0) stars3d.turn(sphere, night);
  updateMeteor(dt, night);
}

let surfT = 0;
function updateSurf(dt) {
  if (!scenery[2].visible) return;
  surfT += dt;
  for (const { mesh, n, X } of surf) {
    const P = mesh.geometry.attributes.position, C = mesh.geometry.attributes.color;
    const total = COAST[X].L;
    for (let i = 0; i <= X; i++) {
      const p = COAST[i], x = p.L - total / 2, wob = Math.sin(x * .23 + n * 2) * .5 + Math.sin(x * .71 + surfT * .6) * .25, ragged = Math.sin(x * 2.3 + n + surfT * 1.7) * .06 + Math.sin(x * 5.1 - surfT) * .03;
      let rows, alpha;
      if (n === 0) {                                                        // 駆け上がって引く水。先のふちが泡
        const s = Math.pow(.5 + .5 * Math.sin(surfT * 1.15 + wob), 1.6), top = -1.95 + 1.35 * s + ragged;
        rows = [-2.7, top - .22, top]; alpha = [0, .22, .85];
      } else {                                                              // 沖から寄せて、浜の手前で崩れる
        const u = (surfT / 5.2 + (n - 1) * .5 + wob * .025) % 1, z = -8.5 + 6.4 * u + ragged, a = Math.sin(Math.PI * u) * (.35 + .5 * u);
        rows = [z - .55, z - .12, z + .06]; alpha = [0, a * .55, a];
      }
      for (let j = 0; j < 3; j++) {
        const k = i * 3 + j, o = rows[j] + 1.87, px = p.x + p.nx * o, pz = p.z + p.nz * o;   // o: 波打ち際から陸側への距離
        P.setXYZ(k, px, Math.max(coastH(px, pz), 0) + .018 + (n && j ? .035 : 0), pz);
        C.setXYZW(k, .95, .98, 1, alpha[j] * clamp(Math.min(p.L, total - p.L) / 8, 0, 1));
      }
    }
    P.needsUpdate = C.needsUpdate = true;
  }
}

// ---------------- 沖を行く船 ----------------
// 大きな船はゆっくり、小型の漁船は少し速く。端まで行ったら反対側からまた現れる
const SEA = 480;                                                            // 船が折り返す左右の端
const ships = [];
// 夜の大型船は、霞も含めて暗い影にする(灯りは別の粒なので明るいまま)
const hullDim = { value: 1 };
const nightShade = g => g.traverse(o => { if (!o.isMesh) return; o.material.onBeforeCompile = sh => { sh.uniforms.hullDim = hullDim;
  sh.fragmentShader = 'uniform float hullDim;\n' + sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n  gl_FragColor.rgb *= hullDim;'); }; });
function addShip(type, x, z, dir, speed, size, rig) {       // rig: 灯火の種類(省略時は航行中の動力船)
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
  g.position.set(x, 0, z); g.rotation.y = dir > 0 ? 0 : Math.PI; g.scale.setScalar(size || 1); scene.add(g); if (type !== 'fishing') nightShade(g);
  const lights = NAVS[rig || type].map(def => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: navTex[def[0]], transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    s.position.set(def[1], def[2], def[3]); s.visible = false; g.add(s); return { s, def }; });
  ships.push({ g, type, dir, speed, lights });
}
// ---------------- 航海灯 ----------------
// 法律の配置どおり: マスト灯(白)は前から左右 112.5° まで(計225°)、左舷灯は赤・右舷灯は緑(各112.5°)、船尾灯は後ろ(135°)の白。
// 見る向きの範囲外の灯りは見えないので、船の向きが分かる。50m 以上の大きな船はマスト灯が前後に2つ
const NAV = { white: '255,246,225', red: '255,50,40', green: '50,255,130' };
const navTex = {};
for (const k in NAV) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(.16, `rgba(${NAV[k]},1)`); r.addColorStop(.45, `rgba(${NAV[k]},.28)`); r.addColorStop(1, `rgba(${NAV[k]},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); navTex[k] = new THREE.CanvasTexture(c); }
// [色, x, y, z, 見え始める角度, 見え終わる角度] 角度は舳先が 0°、右舷が正
const navLights = (fore, aft, side, stern) => [
  ['white', fore[0], fore[1], 0, -112.5, 112.5], ...(aft ? [['white', aft[0], aft[1], 0, -112.5, 112.5]] : []),
  ['red', side[0], side[1], -side[2], -112.5, 0], ['green', side[0], side[1], side[2], 0, 112.5],
  ['white', stern[0], stern[1], 0, 112.5, 247.5]
];
const NAVS = {
  container: navLights([30, 11.8], [-24, 20], [-23.6, 14.6, 5.8], [-35.6, 6]),
  tanker: navLights([32, 11.5], [-28, 17.6], [-27.6, 12.4, 6.8], [-38.6, 6]),
  fishing: navLights([-.4, 5.1], null, [-1.6, 3.2, 1.35], [-5.8, 2]),
  // トロール漁をしながら進む漁船(50m 未満): 緑と白の全周灯を上下に。進んでいるので舷灯と船尾灯もつける
  trawler: [['green', -.4, 5.9, 0, -180, 180], ['white', -.4, 4.9, 0, -180, 180], ...navLights([0, 0], null, [-1.6, 3.2, 1.35], [-5.8, 2]).slice(1)]
};
const eye = V(0, 0, 0);
function updateNavLights(s) {
  const night = clamp(.5 - along(SUN_PATH, skyT ?? clock.t), 0, 1);           // 決まりどおり、日没から日の出まで
  s.g.updateMatrixWorld(); s.g.worldToLocal(eye.copy(camera.position));
  for (const l of s.lights) {
    const [, x, , z, from, to] = l.def;
    let a = Math.atan2(eye.z - z, eye.x - x) * 180 / Math.PI; if (from >= 100 && a < 0) a += 360;
    const seen = clamp(Math.min(a - from, to - a) / 4 + .5, 0, 1);            // 範囲の端は少しだけぼかす
    l.s.visible = night * seen > .01; l.s.material.opacity = night * seen;
    l.s.scale.setScalar(Math.hypot(eye.x - x, eye.z - z) * (l.def[0] === 'white' ? .021 : .019));   // 遠くでも点として見える大きさ(船の縮尺の中で計算)
  }
}
addShip('container', -70, -235, 1, .55, .6);                                // 大きな船は遠くを、ごくゆっくり
addShip('tanker', 120, -255, -1, .4, .6);
addShip('fishing', 25, -105, -1, 4.2);
addShip('fishing', -190, -140, 1, 1.4, 1, 'trawler');               // 網を曳くのでゆっくり
let cloudT = 0;
function updateShips(dt) {
  cloudT += dt;
  { const o = clamp((along(SUN_PATH, skyT ?? clock.t) + 8) / 10, 0, 1); const d = 1 - .5 * nightDeep.value; harbor.fuji.material.color.setRGB((.07 + .93 * o) * d, (.09 + .91 * o) * d, (.15 + .85 * o) * d); }   // 富士山は夜も暗い影で残り、星・流れ星・月はその後ろに隠れる
  hullDim.value = 1 - .48 * clamp((.85 - sun.light) / .3, 0, 1);
  for (const c of harbor.clouds) {                                          // 山頂の雲: ゆっくり流れ、出たり消えたり
    const w = cloudT / c.period * 6.2832 + c.phase;
    c.s.material.opacity = clamp(Math.sin(w) * 1.4 + .25, 0, .92) * (harbor.clear ?? 1); c.s.position.x = c.x + Math.sin(w * .5) * 9;
  }
  for (const s of ships) {
    s.g.visible = inv.point !== 1;                                          // 河口は水門の先なので船は見えない
    let x = s.g.position.x + s.dir * s.speed * dt;
    if (x * s.dir > SEA) x = -SEA * s.dir;
    const show = clamp((SEA - Math.abs(x)) / 80, 0, 1); if (show < 1 || s.faint) { s.faint = show < 1; if (!s.paints) { s.paints = new Set(); s.g.traverse(o => { if (o.isMesh) s.paints.add(o.material); }); } for (const m of s.paints) { m.transparent = show < 1; m.opacity = show; } }   // 端では、霞んで消え、霞んで現れる
    s.g.position.x = x; s.g.position.y = s.type === 'fishing' ? Math.sin(x * .9 + s.speed) * .08 : 0;
    updateNavLights(s);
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
addBeacon(-58, 9.65, -60.7, harbor.wall, '255,60,45', 4, 0);
addBeacon(58, 11.68, -60.4, harbor.wall, '70,255,150', 4, 2);
addBeacon(15, 15.2, -42.8, scenery[3], '255,240,200', 6, 1);                // 沖の大きな灯台
// 漁港の水銀灯: 高い柱から腕が張り出し、夜は青白く灯って足元を照らす
const lamps = [];
{ const pole = phong(0x8d959b, 50), dark = phong(0x3a4248, 40), V2 = (r, y) => new THREE.Vector2(r, y);
  const radial = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [k, col] of stops) r.addColorStop(k, col); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
  const glowTex = radial([[0, '#fff'], [.14, 'rgba(225,245,255,.95)'], [.4, 'rgba(170,220,235,.28)'], [1, 'rgba(150,210,230,0)']]), poolTex = radial([[0, 'rgba(190,230,240,.9)'], [.55, 'rgba(170,215,230,.35)'], [1, 'rgba(160,210,230,0)']]);
  const mercury = (parent, x, y, z, dx, dz, k) => {                          // dx, dz: 腕を向ける方。k: 大きさ
    const g = new THREE.Group(), in_ = 1; g.position.set(x, y, z); g.rotation.y = Math.atan2(-dz, dx); g.scale.setScalar(k || 1); parent.add(g);
    add(cylg(.17, .21, .16, 14), dark, 0, .08, 0, g); add(cylg(.075, .12, 5.4, 14), pole, 0, 2.78, 0, g); add(box(.16, .36, .06), dark, 0, .75, -.11, g);
    const curve = new THREE.CatmullRomCurve3([V(0, 5.4, 0), V(0, 6.05, 0), V(in_ * .32, 6.42, 0), V(in_ * .95, 6.46, 0)]);
    add(new THREE.TubeGeometry(curve, 24, .06, 10), pole, 0, 0, 0, g);
    add(new THREE.LatheGeometry([V2(.001, .2), V2(.1, .19), V2(.2, .12), V2(.3, 0), V2(.31, -.03)], 24), new THREE.MeshPhongMaterial({ color: 0x9aa3a9, shininess: 70, side: THREE.DoubleSide }), in_ * 1.12, 6.4, 0, g);   // 笠
    const bulb = add(new THREE.SphereGeometry(.17, 18, 12), new THREE.MeshPhongMaterial({ color: 0xdfeaec, shininess: 100, emissive: 0x000000 }), in_ * 1.12, 6.32, 0, g); bulb.scale.y = .8;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); glow.position.set(in_ * 1.12, 6.26, 0); glow.scale.setScalar(2.6); g.add(glow);
    const pool = add(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), in_ * 1.1, .025, 0, g); pool.rotation.x = -Math.PI / 2;
    lamps.push({ bulb, glow, pool });
  };
  harbor.mercury = mercury;                                                  // つなぐ道の街灯にも使う(world.js)
  for (const [x, z] of [[-24, 11.6], [-13, 2.3], [-2, 11.6], [13, 2.3], [24, 11.6]]) mercury(harbor.decor, x, DECK, z, Math.sign(-x) || 1, 0);   // 腕は岸壁の中ほどへ
  const [, river, , offshore] = scenery;
  for (let x = -20; x <= 20; x += 8) mercury(river, x, 5.37, -44.6, 0, 1, .6);   // 水門の上の通路
  for (const x of [-18, -9, 9, 18]) mercury(river, x, DECK, 4.6, 0, -1, .75);   // 橋
  for (const x of [-44, -32, -20, -6, 8, 24, 40]) mercury(harbor.wall, x, 1.6, -62.6, 0, 1, .8);   // 漁港の堤防
  mercury(harbor.wall, -53.6, 1.6, -61.2, -1, 0, .7);
  mercury(harbor.wall, 51.5, 1.6, -61.2, 1, 0, .75);   // 漁港の灯台のふもと
  for (const x of [32, 50, 70, 94, 120]) mercury(offshore, x, 1.8, -43, -1, 0, .8);   // 沖の堤防
  for (const s of [-1, 1]) mercury(offshore, 15 + s * 2.3, 2.1, -42.6, s, 0, .55);   // 沖の灯台のふもと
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
  { const h = ((skyT ?? clock.t) - 19 + 24) % 24; nightDeep.value = clamp(h / 4, 0, 1) * clamp((10 - h) / 2, 0, 1); }   // 19時から暗くなり、23時〜3時がいちばん暗い
  const dim = 1 - .45 * nightDeep.value;
  tint.value.copy(sun.tint);
  for (const { l, base } of lights) l.intensity = base * sun.light;
  for (const m of harbor.hills.children) m.material.color.setRGB(sun.tint.x * dim, sun.tint.y * dim, sun.tint.z * dim);   // 霧を使わない山も時間帯の色に
  for (const m of harbor.isles) m.material.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z).multiplyScalar(dim * sun.light);
  for (const m of harbor.upstream || []) m.material.color.setRGB(sun.tint.x, sun.tint.y, sun.tint.z);
  scene.fog.color.copy(fogBase).multiply(new THREE.Color(sun.tint.x * dim, sun.tint.y * dim, sun.tint.z * dim));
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
  if (announce) toast(strolling() ? `${cond.period.name}になった` : `${cond.period.name}になった（${cond.period.note}）`, '#ffd8a0');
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
  updateSmoke(dt); updateOutfalls(dt); updateSky(dt); updateShips(dt); updateHorn(dt); updateSurf(dt); updateBeacons(dt);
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
