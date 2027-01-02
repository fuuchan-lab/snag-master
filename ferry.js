// 渡船: 乗り場から乗り場まで、船外機つきのボートで景色を見ながら行く。速さは 停止〜全速、後進で元の乗り場へ戻ることもできる
'use strict';
// 乗り場から沖までの航路(その場所の座標)。[場所][出口の名前]。出発地・途中の海・行き先を一つの海に並べて置き、切れ目なく走る
const ROUTES = {
  2: { ferry: [[-23.4, -8], [-22.6, -16], [-15, -36], [-2, -68], [22, -98], [66, -122]] },
  3: { ferryEast: [[12, 31.35], [24, 32.4], [37, 42], [40, 62], [22, 100], [-10, 145], [-45, 190]], ferryWest: [[-12, 31.35], [-24, 33], [-44, 46], [-85, 68], [-130, 88], [-180, 104]] },
  4: { ferry: [[-27.4, -2.55], [-34, -3.4], [-46, -9], [-66, -26], [-84, -52], [-98, -86], [-104, -116]] }
};
const GEARS = [['全速', 24], ['中速', 14], ['微速', 6], ['停止', 0], ['後進', -6]], TOP = 24;
// 沖の航路: 沖の消波ブロック側の端から、行き先側の端までの隔たりと、途中で通る点 [進んだ割合, 横へのずれ]。航路は全体で約 1km
const OPEN = { 2: { x: -610, z: 250, via: [[.16, 4], [.34, -26], [.52, -12], [.7, 24], [.86, 14]] }, 4: { x: -215, z: 615, via: [[.07, -14], [.2, -14], [.36, 16], [.52, 14], [.7, -24], [.86, -14]] } };
// 沖の消波ブロックから行き先まで、一本につないだ航路。座標は沖の消波ブロックのもので、off は行き先の場所の原点
const SEAWAY = {};
for (const to of [2, 4]) {
  const a = ROUTES[3][to === 2 ? 'ferryWest' : 'ferryEast'], b = ROUTES[to].ferry, A = a[a.length - 1], B = b[b.length - 1], { x, z, via } = OPEN[to], d = Math.hypot(x, z), off = V(A[0] + x - B[0], 0, A[1] + z - B[1]);
  const pts = [...a.map(p => V(p[0], 0, p[1])), ...via.map(([k, w]) => V(A[0] + x * k - z / d * w, 0, A[1] + z * k + x / d * w)), ...b.slice().reverse().map(p => V(p[0] + off.x, 0, p[1] + off.z))];
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 1500; SEAWAY[to] = { pts, c, off, len: c.getLength() };
}
// 航路を m メートル進んだ所から、横へ w メートル離れた場所(正は、行き先へ向かって右)
const beside = (to, m, w) => { const { c, len } = SEAWAY[to], p = c.getPointAt(m / len), t = c.getTangentAt(m / len); return [p.x - t.z * w, p.z + t.x * w]; };
function joinRoute(ends) {                                                   // 座標は出発した場所のもので、off は行き先の場所の原点
  const out = ends[0].at === 3, w = SEAWAY[ends[out ? 1 : 0].at]; if (out) return w;
  const c = new THREE.CatmullRomCurve3(w.pts.slice().reverse().map(p => p.clone().sub(w.off)), false, 'centripetal'); c.arcLengthDivisions = 1500; return { c, off: w.off.clone().negate(), len: c.getLength() };
}
let ride = null;
const boatG = new THREE.Group(); boatG.visible = false; skiff(boatG); scene.add(boatG);
// 航海灯: 日没から日の出まで。12m 未満の小型の船なので、マスト灯と船尾灯の代わりに、どの向きからも見える白い灯りを1つ、左に赤、右に緑。白は舷灯より 1m 以上高くする
const skiffNav = (() => {
  harbor.lens = [];
  const dark = phong(0x23282c, 60), lens = [], put = (geo, m, x, y, z) => { const o = add(geo, m, x, y, z, boatG); o.castShadow = false; return o; };
  const lamp = (rgb, x, y, z) => { const m = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x000000, shininess: 90 }); m.color.set(rgb).lerp(new THREE.Color(0xffffff), .25); harbor.lens.push(put(new THREE.SphereGeometry(.026, 12, 8), m, x, y, z)); lens.push([m, new THREE.Color(rgb)]); };
  const SIDE = { x: 1.15, y: .66, z: .6 }, MAST = { x: 1.72, y: 1.68 };
  put(cylg(.006, .008, MAST.y - .5, 8), phong(0xb9c0c4, 90), MAST.x, (MAST.y + .5) / 2, 0); put(cylg(.026, .026, .015, 12), dark, MAST.x, MAST.y - .04, 0); lamp(0xfff3dc, MAST.x + .01, MAST.y, 0);
  for (const [k, rgb] of [[-1, 0xff3a2c], [1, 0x2cf07a]]) { put(box(.1, .07, .01), dark, SIDE.x - .02, SIDE.y, k * (SIDE.z - .035)); put(box(.01, .07, .06), dark, SIDE.x - .065, SIDE.y, k * SIDE.z); lamp(rgb, SIDE.x, SIDE.y, k * SIDE.z); }   // 内側と後ろは遮る板
  const lights = [['white', MAST.x, MAST.y, 0, -190, 190], ['red', SIDE.x, SIDE.y, -SIDE.z, -112.5, 0], ['green', SIDE.x, SIDE.y, SIDE.z, 0, 112.5]].map(def => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: navTex[def[0]], transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); sp.position.set(def[1], def[2], def[3]); sp.visible = false; boatG.add(sp); return { s: sp, def }; });
  // 舷灯が水面に落とす、ほのかな色
  const pools = [[-1, '255,60,45'], [1, '45,240,125']].map(([k, rgb]) => {
    const t = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, `rgba(${rgb},.9)`); q.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = q; c.fillRect(0, 0, 64, 64); }, 1, 1);
    const m = add(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 1.9, .1, k * 1.6, boatG); m.rotation.x = -Math.PI / 2; m.renderOrder = 4; return m; });
  const me = { g: boatG, lights };
  return () => {
    const on = clamp(.5 - along(SUN_PATH, skyT ?? clock.t), 0, 1);
    updateNavLights(me); for (const l of lights) l.s.scale.multiplyScalar(1.5);
    for (const [m, c] of lens) m.emissive.copy(c).multiplyScalar(on);
    for (const p of pools) { p.visible = on > .01; p.material.opacity = on * .15; }
  };
})();

// ---------------- イルカ ----------------
// 沖を走っていると、群れが船の横に並んで、かわるがわる跳ねる。しばらくすると潜って見えなくなる
const dolphins = (() => {
  // 体の断面: [前後, 太さ, 高さの中心]。頭は +x
  const S = [[1.135, .001, -.03], [1.122, .018, -.03], [1.05, .035, -.03], [.96, .045, -.025], [.9, .09, .0], [.78, .145, .015], [.6, .185, .01], [.35, .215, 0], [.05, .215, 0], [-.25, .182, .005], [-.55, .127, .015], [-.8, .078, .02], [-1, .04, .02], [-1.09, .012, .02]];
  const pos = [], col = [], idx = [], back = new THREE.Color(0x3f4b57), side = new THREE.Color(0x75828d), belly = new THREE.Color(0xd9dedf), c = new THREE.Color(), bend = [], face = [], seams = [];
  const cr = (a, b, d, e, t) => .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t), N = (S.length - 1) * 4;
  const cut = n => { const i = Math.min(S.length - 2, Math.floor(n)), t = n - i, q = k => S[clamp(k, 0, S.length - 1)]; return [0, 1, 2].map(k => { const v = cr(q(i - 1)[k], q(i)[k], q(i + 1)[k], q(i + 2)[k], t); return k === 1 ? Math.max(.001, v) : v; }); };
  const near = x => { let a = 0, b = S.length - 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (cut(m)[0] > x) a = m; else b = m; } return cut(b); };                               // x の所の断面
  const skin = (x, a, out) => { const [, r, y] = near(x), q = r + out; return new THREE.Vector3(x, y + Math.cos(a) * q, Math.sin(a) * q * .92); };   // 体の表面の点。a は真上から測る
  const GAPE = .79, lip = x => 1.72 - .34 * Math.pow(clamp((1 - x) / (1 - GAPE), 0, 1), 2);                                             // 口の線: くちばしの先から、口角で少し上がる
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // 体: 口の線を境に、上の面と下の面に分けて張る。くちばしの所は切れていて、下の面だけが開く。bend は下あごと一緒に動く割合
  const UP = 22, LOW = 14, rows = Array.from({ length: N + 1 }, (_, i) => cut(i / 4)), open = x => ease(GAPE, GAPE + .13, x);
  const sheet = (n, point) => { const o = pos.length / 3; rows.forEach((w, i) => { for (let j = 0; j <= n; j++) point(w, j / n, i); }); for (let i = 0; i < N; i++) for (let j = 0; j < n; j++) { const p = o + i * (n + 1) + j, q = p + n + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); } return o; };
  const tint = (x, a, low) => {                                              // 体の色。口角より後ろと、尾の付け根は、ぼかしてつなぐ
    const L = lip(x), h = Math.cos(a), m = Math.min(Math.abs(a), 6.2832 - Math.abs(a)), jaw = ease(GAPE - .16, GAPE + .1, x), t = ease(.95, -.55, h);
    c.copy(back).lerp(side, ease(0, .5, t)).lerp(belly, ease(.38, .95, t));
    if (jaw) c.lerp(low ? side.clone().lerp(belly, Math.max(ease(GAPE - .02, GAPE + .14, x), ease(0, .6, m - L))) : back.clone().lerp(side, ease(L - .9, L, m)), jaw);   // 上あごは濃く、下あごは白く
    return c.lerp(back, ease(-.4, -1.02, x));
  };
  const hide = low => ([x, r, y], k) => {
    const L = lip(x), a = low ? L + (6.2832 - 2 * L) * k : L * (2 * k - 1), flat = .92 - .2 * ease(-.1, -.95, x);
    pos.push(x, y + Math.cos(a) * r, Math.sin(a) * r * flat); bend.push(low ? open(x) : 0); tint(x, a, low); col.push(c.r, c.g, c.b);
  };
  const top = sheet(UP, hide(false)), low = sheet(LOW, hide(true)), gum = new THREE.Color(0xa8646b), deep = new THREE.Color(0x5a2c33);
  const inside = lower => {                                                  // 口の中: 上あごの天井と、舌のある床
    const list = rows.filter(w => w[0] >= GAPE), W = 8, o = pos.length / 3;
    for (const [x, r, y] of list) for (let j = 0; j <= W; j++) { const L = lip(x), k = j / W * 2 - 1, hollow = (1 - k * k) * .022 * open(x) * Math.min(1, r / .04); pos.push(x, y + Math.cos(L) * r + (lower ? -hollow + Math.max(0, 1 - k * k * 5) * hollow * .6 : hollow), Math.sin(L) * r * .92 * k); bend.push(lower ? open(x) : 0); c.copy(deep).lerp(gum, ease(GAPE, GAPE + .16, x)); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < list.length - 1; i++) for (let j = 0; j < W; j++) { const p = o + i * (W + 1) + j, q = p + W + 1; lower ? idx.push(p, p + 1, q, p + 1, q + 1, q) : idx.push(p, q, p + 1, p + 1, q, q + 1); }
  };
  inside(false); inside(true);
  const part = (g, at, hex, k = [1, 1, 1], b = 0) => { const o = pos.length / 3, P = g.attributes.position; c.set(hex); for (let i = 0; i < P.count; i++) { pos.push(at.x + P.getX(i) * k[0], at.y + P.getY(i) * k[1], at.z + P.getZ(i) * k[2]); bend.push(b); col.push(c.r, c.g, c.b); } for (const n of g.index.array) idx.push(o + n); };
  // 目: 体の表面に沿った薄い面に描くので、出っ張らない。中心から [半径の割合, 色]
  const mix = new THREE.Color(), up = (x, a) => { const p = skin(x, a, 0), u = skin(x + .004, a, 0).sub(p), v = skin(x, a + .02, 0).sub(p), n = v.cross(u).normalize(); return n.dot(skin(x, a, .01).sub(p)) < 0 ? n.negate() : n; };
  const decal = (x0, a0, w, h, lift, s, bands) => { const o = pos.length / 3, R = 24; bands.forEach(([q, hex, k = 1]) => { for (let j = 0; j <= R; j++) { const f = j / R * 6.2832, x = x0 + Math.cos(f) * w * q, a = a0 + Math.sin(f) * h * q, v = skin(x, a, lift * (1 - q * q * .7)); tint(x, a, false).lerp(mix.set(hex), k); face.push([pos.length / 3, up(x, a), s]); pos.push(v.x, v.y, v.z * s); bend.push(0); col.push(c.r, c.g, c.b); } });
    for (let i = 0; i < bands.length - 1; i++) for (let j = 0; j < R; j++) { const p = o + i * (R + 1) + j, q = p + R + 1; s > 0 ? idx.push(p, p + 1, q, p + 1, q + 1, q) : idx.push(p, q, p + 1, p + 1, q, q + 1); } };
  const tooth = new THREE.ConeGeometry(.003, .009, 5), fang = tooth.clone().rotateX(Math.PI);
  for (const s of [-1, 1]) {
    const line = Array.from({ length: 14 }, (_, i) => { const x = 1.131 - (1.131 - GAPE) * i / 13, v = skin(x, lip(x), .001); v.z *= s; return v; });
    const curve = new THREE.CatmullRomCurve3(line), tube = new THREE.TubeGeometry(curve, 34, .0019, 6), T = tube.attributes.position;
    for (let i = 0; i <= 34; i++) { const m = curve.getPointAt(i / 34), k = 1 - .9 * ease(.7, 1, i / 34); for (let j = i * 7; j < i * 7 + 7; j++) T.setXYZ(j, m.x + (T.getX(j) - m.x) * k, m.y + (T.getY(j) - m.y) * k, m.z + (T.getZ(j) - m.z) * k); }
    part(tube, V(0, 0, 0), 0x3a454f);                                                                                                    // 口の境目(上あごのふち)。口角へ向けて細く消える
    decal(.715, 1.27, .034, .165, .0022, s, [[0, 0x07090b], [.52, 0x07090b], [.6, 0x1b2126], [.7, 0x39444e, .55], [.84, 0x39444e, .2], [1, 0, 0]]);   // 黒い目。ふちは体の色へぼかす
    decal(.722, 1.225, .0045, .026, .0034, s, [[0, 0xffffff], [1, 0xe8f0f4]]);                                                           // 目の光
    for (let i = 0; i < 12; i++) { const x = .955 + i * .0125, v = skin(x, lip(x), -.013); v.z *= s; part(fang, V(v.x, v.y - .001, v.z), 0xf3efe2); part(tooth, V(v.x + .006, v.y + .001, v.z), 0xf3efe2, [1, 1, 1], open(x)); }   // 小さな歯。閉じると中に隠れる
  }
  part(new THREE.SphereGeometry(1, 12, 8), skin(.62, 0, -.003), 0x1d242b, [.014, .006, .024]);                                           // 噴気孔
  const fin = (lead, trail, thick, map, base, soft, U = 12) => {                                  // 前のふちと後ろのふちの間を、ふくらみのある断面でつなぐ(根元から先へ薄く)
    const o = pos.length / 3, R = 16, A = new THREE.SplineCurve(lead.map(p => new THREE.Vector2(...p))), B = new THREE.SplineCurve(trail.map(p => new THREE.Vector2(...p)));
    for (let i = 0; i <= U; i++) { const f = A.getPoint(i / U), b = B.getPoint(i / U); for (let j = 0; j <= R; j++) { const q = j / R * 6.2832, k = .5 - Math.cos(q) * .5, e = Math.sin(q) * (1.25 - .75 * k) * thick * (1 - .8 * i / U), m = map(f.x + (b.x - f.x) * k, f.y + (b.y - f.y) * k, e), [, r, y] = near(m[0]), a = Math.atan2(m[2] / .92, m[1] - y), out = Math.hypot(m[1] - y, m[2] / .92) - r;
      tint(m[0], a, false).lerp(back, base + (1 - base) * ease(-.01, .11, out)); if (soft && out < .07) face.push([pos.length / 3, up(m[0], a), 1, 1 - ease(-.005, .07, out)]); pos.push(...m); bend.push(0); col.push(c.r, c.g, c.b); } seams.push([o + i * (R + 1), o + i * (R + 1) + R]); }   // 付け根は体の色からぼかす
    for (let i = 0; i < U; i++) for (let j = 0; j < R; j++) { const p = o + i * (R + 1) + j, q = p + R + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  };
  fin([[.2, .14], [.05, .31], [-.09, .4], [-.22, .425]], [[-.22, .12], [-.15, .24], [-.155, .34], [-.22, .425]], .02, (x, y, e) => [x, y, e], 0, true);   // 背びれ
  for (const s of [-1, 1]) {
    fin([[.5, .06], [.43, .22], [.29, .36], [.13, .43]], [[.22, .06], [.25, .2], [.21, .32], [.13, .43]], .018, (x, w, e) => [x, -.1 - w * .32 + e, s * w], .8, true);   // 胸びれ
    fin([[-0.94, 0], [-1.0, 0.07], [-1.075, 0.15], [-1.165, 0.225], [-1.285, 0.29]], [[-1.125, 0], [-1.192, 0.014], [-1.216, 0.05], [-1.222, 0.105], [-1.222, 0.165], [-1.238, 0.228], [-1.285, 0.29]], .021, (x, w, e) => [x, .02 + e, s * w], 0, false, 30);   // 尾びれ。幅は体長の約4分の1、後ろのふちはほぼまっすぐで、真ん中に深い切れ込み
  }
  const shape = P => {                                                       // 面の向き。上下の面の継ぎ目は、口が切れている所のほかはなめらかにつなぐ
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal;
    rows.forEach(([x], i) => { if (x > GAPE) return; for (const [p, q] of [[top + i * (UP + 1) + UP, low + i * (LOW + 1)], [top + i * (UP + 1), low + i * (LOW + 1) + LOW]]) { const v = V(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); } });
    for (const [p, q] of seams) { const v = V(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); }   // ひれの前のふち
    for (const [i, v, s, k = 1] of face) { const w = V(n.getX(i), n.getY(i), n.getZ(i)).multiplyScalar(1 - k).add(V(v.x, v.y, v.z * s).multiplyScalar(k)).normalize(); n.setXYZ(i, w.x, w.y, w.z); }   // 目と、ひれの付け根は体の面の向きに合わせる
    return g;
  };
  const geo = shape(pos); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  { const wide = pos.slice(), [, r, y] = near(GAPE), hy = y + Math.cos(lip(GAPE)) * r;                                                    // 口を開けた形: 口角を軸に、下あごを下げる
    bend.forEach((b, i) => { if (!b) return; const a = -.42 * b, x = pos[i * 3] - GAPE, h = pos[i * 3 + 1] - hy; wide[i * 3] = GAPE + x * Math.cos(a) - h * Math.sin(a); wide[i * 3 + 1] = hy + x * Math.sin(a) + h * Math.cos(a); });
    const g = shape(wide); g.attributes.position.name = 'gape'; geo.morphAttributes.position = [g.attributes.position]; geo.morphAttributes.normal = [g.attributes.normal];
    const wave = pos.slice(); for (let i = 0; i < wave.length; i += 3) if (pos[i] < 0) wave[i + 1] += pos[i] * pos[i] * .14;             // 尾を振り上げた形: 後ろほど大きくしなる。マイナスにすると振り下ろす
    const f = shape(wave); f.attributes.position.name = 'tail'; geo.morphAttributes.position.push(f.attributes.position); geo.morphAttributes.normal.push(f.attributes.normal); }
  const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x667788, side: THREE.DoubleSide, morphTargets: true, morphNormals: true });
  const pod = new THREE.Group(); pod.visible = false; scene.add(pod);
  const list = Array.from({ length: 5 }, (_, i) => { const m = new THREE.Mesh(geo, mat); m.rotation.order = 'YZX'; m.scale.setScalar(rnd(1.05, 1.3) * (i === 3 ? .72 : 1)); pod.add(m); return { m, ph: i * .31 + rnd(0, .08), lead: [5, 1.5, 9, 2.6, 12][i], w: [0, 2.6, 1.5, 3.4, 4.2][i], up: false }; });
  return { pod, list, t: 0, s: 0, v: 0, side: 1, life: 0, seen: 0 };
})();
const SHOW = [.3, .56, .76];                                                 // 出てくる所(航路を進んだ割合)
function moveDolphins(dt) {
  const D = dolphins, c = ride.c, L = ride.total, u = ride.s / L;
  if (D.life <= 0) {
    D.pod.visible = false; const i = SHOW.findIndex((q, k) => k >= D.seen && u > q && u < q + .05);
    if (i < 0 || ride.v < 3) return;
    D.seen = i + 1; D.life = 15; D.side = i % 2 ? -1 : 1; D.s = ride.s - 4; D.v = Math.max(8, ride.v); D.pod.visible = true;
  }
  D.life -= dt; D.t += dt; const want = ride.v + (ride.s + 3 - D.s) * .5; D.v += (clamp(want, 6, 28) - D.v) * Math.min(1, dt * 1.5); D.s += D.v * dt;
  for (const d of D.list) {
    const s = D.s + d.lead; if (s > L - 130 || s < 130) { d.m.visible = false; continue; }
    const p = c.getPointAt(s / L), t = c.getTangentAt(s / L), w = D.side * (7.5 + d.w), k = (D.t * .36 + d.ph) % 1, AIR = .42, air = k < AIR, a = k / AIR;   // k: 0〜AIR の間は水の上
    const y = air ? Math.sin(Math.PI * a) * 1.55 - .25 : -.9 - Math.sin(Math.PI * (k - AIR) / (1 - AIR)) * .5;
    d.m.visible = air || D.life > 0 && k > .93; d.m.position.set(p.x - t.z * w, y, p.z + t.x * w); d.m.rotation.set(0, Math.atan2(-t.z, t.x), air ? (.5 - a) * 1.5 : .6);
    d.m.morphTargetInfluences[0] = air ? Math.pow(Math.sin(Math.PI * a * (d.w > 2 ? 2 : 1)), 2) : 0;                                      // 跳ねている間に、口を1〜2回開け閉めする
    d.m.morphTargetInfluences[1] = Math.sin(D.t * 11 + d.ph * 9) * (air ? .7 : 1) - (air ? .5 * Math.sin(Math.PI * a) : 0);               // 尾を上下に振る。空中では体を弓なりにする
    if (air !== d.up) { d.up = air; if (Math.abs(s - ride.s) < 60) spurt(d.m.position.x, d.m.position.z, t, D.v, air ? .5 : 1); }
  }
}
function spurt(x, z, t, v, k) {                                              // 飛び出す・飛び込む時の小さな水しぶき
  const S = splashes, P = S.pos.array;
  for (let i = 0; i < 46 * k; i++) { const j = S.next = (S.next + 1) % DROPS, a = rnd(0, 6.283), o = rnd(.2, 1.5) * k; P[j * 3] = x + Math.cos(a) * .25; P[j * 3 + 1] = .08; P[j * 3 + 2] = z + Math.sin(a) * .25; S.v[j * 3] = t.x * v * .35 + Math.cos(a) * o; S.v[j * 3 + 1] = rnd(1, 3.4) * (.5 + .5 * k); S.v[j * 3 + 2] = t.z * v * .35 + Math.sin(a) * o; }
  const F = S.foams[S.turn = (S.turn + 1) % FOAMS]; F.t = 0; F.k = .8 * k; F.size = 1.3; F.m.position.set(x, .09, z); F.m.rotation.y = rnd(0, 6); F.vx = t.x * v * .15; F.vz = t.z * v * .15; F.m.visible = true;
  S.busy = Math.max(S.busy, 1.6);
}

// ---------------- 途中の海の景色 ----------------
// 航路の左右に、島・鳥居の岩・いけす・すれ違う漁船を置く。座標は沖の消波ブロックのもの
const seaside = { 2: new THREE.Group(), 4: new THREE.Group() };                 // 砂浜へ向かう海と、発電所へ向かう海
for (const g of Object.values(seaside)) { g.visible = false; scene.add(g); }
// 航路に近い側の両端は [x, z] で、反対側への幅は両端の向きに対して右が正
const LANES = [
  [2, 'container', 6, .6, [-145, -12], [-340, -28], 34], [2, 'fishing', 4.5, 1, [-62, 16], [-126, 46], 20],
  [4, 'tanker', 5, .6, [120, 178], [126, 50], 34], [4, 'fishing', 5, 1, [-12, 78], [-58, 150], 20],
  [2, 'tanker', 5, .6, beside(2, 590, -108), beside(2, 455, -112), 30], [2, 'fishing', 5, 1, beside(2, 690, 36), beside(2, 610, 38), -18],
  [4, 'container', 6, .6, beside(4, 640, 138), beside(4, 470, 142), -34], [4, 'fishing', 4.5, 1, beside(4, 640, -34), beside(4, 560, -36), 20]
];
const isle = (to, ...o) => { const m = island(seaside[to], ...o, true); m.userData.to = to; seaIsles.push(m); return m; };
function pines(to, isles) {                                                  // 島の緑の所に松を植える
  const list = [];
  for (const m of isles) {
    const P = m.geometry.attributes.position, C = m.geometry.attributes.color, green = [];
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 2.6 && C.getY(i) > C.getX(i) * 1.25) green.push(i);
    for (let n = Math.min(46, green.length / 9); n > 0; n--) { const i = green[Math.floor(Math.random() * green.length)]; list.push({ x: P.getX(i) + rnd(-.3, .3), y: P.getY(i) - .25, z: P.getZ(i) + rnd(-.2, .2), h: rnd(2.2, 3.8) }); }
  }
  if (list.length) Foliage.plant(seaside[to], 'pine', list);
}
// 沖の真ん中の島は、初めてその航路を行く時に作る(起動を遅くしないため)。[航路を進んだ距離, 横の距離(右が正), 長さ, 奥行き, 峰, 離れ岩, 砂浜, 形の種]
const OPEN_ISLES = {
  2: [[352, 92, 30, 14, [[-.4, 12, .28], [.15, 8, .26]], [[1.15, 4, 1.6]], [[.3, .2]], 21.4], [395, -66, 15, 9, [[.05, 8, .34]], [[-1.22, 4.2, 1.5], [1.25, 2.4, 1.1]], [], 8.9],
    [508, 88, 38, 16, [[-.5, 8, .22], [-.05, 16, .26], [.45, 10, .24]], [[-1.14, 5, 1.9]], [[.2, .18]], 33.1], [700, -74, 24, 12, [[-.25, 7, .28], [.3, 12, .28]], [[1.18, 3.4, 1.5]], [[-.3, .22]], 17.6],
    [765, 74, 14, 8, [[0, 7, .36]], [[1.25, 4.6, 1.7]], [], 41.2]],
  4: [[310, -92, 26, 13, [[-.35, 8, .26], [.2, 13, .28]], [[-1.17, 4.2, 1.7]], [[.35, .2]], 27.3], [400, 78, 16, 10, [[-.1, 9, .32]], [[1.22, 3.2, 1.4]], [[.25, .24]], 12.8],
    [505, -104, 36, 15, [[-.45, 10, .24], [.1, 15, .26], [.55, 7, .2]], [[1.14, 5.2, 1.9], [-1.2, 2.6, 1.2]], [[-.15, .2]], 38.5], [715, 84, 26, 13, [[-.3, 12, .28], [.35, 8, .24]], [[-1.18, 3.8, 1.6]], [[.1, .22]], 5.9],
    [770, -72, 13, 8, [[.1, 7, .36]], [[-1.28, 4.4, 1.6]], [], 45.7]]
};
const opened = new Set();
function openSea(to) {
  if (opened.has(to)) return; opened.add(to);
  pines(to, OPEN_ISLES[to].map(([m, w, ...o]) => isle(to, ...beside(to, m, w), ...o)));
  if (to === 2) seaArch(to, 455, 27); else lightRock(to, 600, 44);
}
// 岩肌の形: 点ごとに [x, y, z, 緑の割合] を返す関数から、格子の面を作る。色と霧の扱いは島と同じ
function rockSkin(to, x, z, turn, X, Y, at) {
  const pos = [], color = [], idx = [], c = new THREE.Color(), rock = new THREE.Color(0xa89c88), dark = new THREE.Color(0x5b5548), wood = new THREE.Color(0x2f5230);
  for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
    const [px, py, pz, green] = at(i / X, j / Y); pos.push(px, py, pz);
    c.copy(rock).multiplyScalar(.74 + .2 * Math.sin(py * 5.2 + Math.sin(px * .9) * 1.4) * Math.sin(py * 1.7 + 1) + rnd(-.05, .05)).lerp(dark, clamp(.9 - py * .9, 0, .75)).lerp(wood, green);   // 地層の縞と、潮で黒くなった裾
    color.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const p = j * (X + 1) + i, q = p + X + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, C = g.attributes.color, L = V(-.45, .75, .5).normalize(), n = V(0, 0, 0);
  for (let i = 0; i < N.count; i++) { n.fromBufferAttribute(N, i); const k = .6 + .55 * Math.abs(n.dot(L)); C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); }   // 光の当たり方も色に入れる
  const m = add(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), x, 0, z, seaside[to]); m.rotation.y = turn; m.castShadow = false; seaIsles.push(m); return m;
}
const bump = (a, b, k) => Math.sin(a * 2.3 + k) * .4 + Math.sin(b * 3.1 + a * 1.3 + k * 2) * .35 + Math.sin(a * 5.7 - b * 4.3 + k) * .2;
function seaArch(to, m, w) {                                                 // 海に立つ岩のアーチ。船から穴の向こうの海が見える
  const [x, z] = beside(to, m, w), t = SEAWAY[to].c.getTangentAt(m / SEAWAY[to].len), turn = Math.atan2(-t.z, t.x) + .25;
  const body = rockSkin(to, x, z, turn, 72, 26, (u, v) => {
    const a = -.25 + u * (Math.PI + .5), q = v * 6.2832, thick = 2.1 + 1.5 * Math.abs(Math.cos(a)) ** 2 + .5 * Math.sin(a), k = 1 + .2 * bump(a * 2.2, q, 1), R = 6.6;
    const out = Math.cos(q) * thick * k * (Math.cos(q) > 0 ? 1.15 : .85), y = Math.sin(a) * (R * 1.12 + out) - .2, top = clamp((y - 8.4) * .7, 0, .9) * (Math.cos(q) > .35 ? 1 : 0);
    return [Math.cos(a) * (R + out) * (Math.cos(a) < 0 ? 1.12 : 1), y, Math.sin(q) * thick * 1.25 * k, top];
  });
  const P = body.geometry.attributes.position, list = [], p = V(0, 0, 0); body.updateMatrix();
  for (let i = 0; i < P.count; i += 3) if (P.getY(i) > 9.3 && Math.random() < .22 && list.length < 9) { p.fromBufferAttribute(P, i).applyMatrix4(body.matrix); list.push({ x: p.x, y: p.y - .25, z: p.z, h: rnd(1.5, 2.6) }); }
  Foliage.plant(seaside[to], 'pine', list);
  for (const [dx, dz, h, d] of [[14, 2, 3.4, 1.9], [-15.5, -1, 5.2, 2.2], [17.5, -1.5, 1.6, 1.2]]) rockSkin(to, x + Math.cos(turn) * dx + Math.sin(turn) * dz, z - Math.sin(turn) * dx + Math.cos(turn) * dz, turn, 24, 12, (u, v) => { const q = u * 6.2832, k = Math.sqrt(1 - v ** 2.4) * d * (1.1 + .22 * bump(Math.cos(q) * 2, v * 3 + Math.sin(q), h)); return [Math.cos(q) * k, v * h * 1.15 - .6, Math.sin(q) * k, 0]; });
}
function lightRock(to, m, w) {                                               // 灯台の立つ岩
  const [x, z] = beside(to, m, w);
  rockSkin(to, x, z, .4, 48, 18, (u, v) => { const q = u * 6.2832, c = Math.cos(q), s = Math.sin(q), R = 8.5 * (1 + .16 * bump(c * 2, s * 2, 4)), e = v < .72 ? 1 - .42 * (v / .72) ** 1.4 : .58 * (1 - (v - .72) / .28); return [c * R * e, v < .72 ? -.7 + v / .72 * 4.2 + .25 * bump(c * 3, v * 6 + s, 2) : 3.5, s * R * .8 * e, v > .6 && v < .9 ? .55 * (bump(c * 4, s * 4, 1) > 0 ? 1 : .2) : 0]; });
  lighthouse(seaside[to], x, 3.3, z, 12.6, 1.25, '#ecebe4'); addBeacon(x, 12.6, z + 1.1, seaside[to], '255,240,200', 5, 2.2);
}
// 船の時刻表: 輪のどこを何秒に通るか。曲がる速さ(1秒の角度)に上限を設け、手前からゆっくり減速し、回り終えてから元の速さへ戻る
function timetable(c, speed, [turn, brake]) {
  const N = 1200, step = c.getLength() / N, v = new Float32Array(N), dirs = Array.from({ length: N }, (_, i) => c.getTangentAt(i / N)), time = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) { const a = dirs[(i + N - 2) % N], b = dirs[(i + 2) % N], w = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / (4 * step); v[i] = Math.min(speed, turn / Math.max(w, 1e-5)); }
  for (let i = 0; i < N * 2; i++) { const q = i % N, n = (q + 1) % N; v[n] = Math.min(v[n], Math.sqrt(v[q] * v[q] + 2 * brake * step)); }
  for (let i = N * 2; i > 0; i--) { const q = i % N, n = (q + N - 1) % N; v[n] = Math.min(v[n], Math.sqrt(v[q] * v[q] + 2 * brake * step)); }
  for (let i = 0; i < N; i++) time[i + 1] = time[i] + 2 * step / (v[i] + v[(i + 1) % N]);
  return { time, lap: time[N] };
}
const traffic = [], seaIsles = [], cape = new THREE.Group(); seaside[2].add(cape); cape.position.copy(SEAWAY[2].off);   // cape: 砂浜の岬の木。砂浜の陸が出ている、船の上からだけ見せる
{
  isle(2, -245, 58, 34, 15, [[-.4, 9, .28], [.1, 15, .24], [.52, 8, .2]], [[1.14, 3.4, 1.6], [-1.16, 4.4, 1.8]], [[.2, .22]], 5.3);
  isle(2, -22, 98, 16, 9, [[.1, 8, .34]], [[-1.2, 3.6, 1.5]], [[.34, .24]], 2.4);
  isle(4, -118, 226, 30, 14, [[-.45, 7, .26], [.05, 13, .26], [.5, 9, .22]], [[1.15, 4.6, 1.9], [1.3, 2.2, 1.1]], [[-.2, .2]], 11.7);
  isle(4, 58, 176, 26, 13, [[-.3, 11, .28], [.4, 7, .26]], [[-1.17, 3.8, 1.6]], [[.1, .2]], 6.6);
  isle(4, -108, 108, 18, 10, [[-.1, 9, .32]], [[1.2, 3, 1.4], [-1.22, 4.4, 1.5]], [[.3, .22]], 14.9);
  // 鳥居の立つ岩
  isle(2, -72, 106, 9, 7, [[.45, 3.4, .5]], [[1.3, 1.8, 1]], [[-.35, .4]], 3.7);
  { const g = new THREE.Group(), red = phong(0xc8402c, 30), black = lam(0x24211f); g.position.set(-75, 1.2, 100); g.rotation.y = .25; seaside[2].add(g);
    for (const s of [-1, 1]) { const p = add(cylg(.17, .21, 5.2, 14), red, s * 1.7, 1.4, 0, g); p.rotation.z = s * .035; add(cylg(.27, .27, .5, 14), black, s * 1.78, -.6, 0, g); }
    add(box(4.1, .26, .22), red, 0, 3.15, 0, g); add(box(4.9, .3, .34), red, 0, 4.02, 0, g); add(box(5.3, .16, .5), black, 0, 4.24, 0, g); add(box(.4, .62, .12), black, 0, 3.58, .04, g); }
  // 木: 島の緑の所に松、砂浜の岬には松と広葉樹
  for (const to of [2, 4]) pines(to, seaIsles.filter(m => m.userData.to === to));
  const shore = (n, h0, h1) => Array.from({ length: n }, () => { const x = rnd(78, 196), z = rnd(-86, -52); return { x, y: coastH(x, z) - .2, z, h: rnd(h0, h1) }; }).filter(t => t.y > .5);
  Foliage.plant(cape, 'pine', shore(80, 3.2, 5.6)); Foliage.plant(cape, 'oak', shore(56, 4, 7));
  // いけす: 丸い枠に浮き玉が並ぶ
  const orange = phong(0xe07a2c, 40), blackF = phong(0x22282c, 40), pipe = new THREE.TorusGeometry(5, .16, 8, 40), rail = new THREE.TorusGeometry(4.8, .05, 6, 40), ball = new THREE.SphereGeometry(.26, 12, 8);
  for (const [to, x, z] of [[2, -178, 60], [2, -165, 54], [2, -180, 47], [4, -6, 200], [4, 6, 196], [4, 0, 210]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z); seaside[to].add(g); bobbing.push({ g, ph: rnd(0, 6), calm: .25 });
    add(pipe, blackF, 0, .1, 0, g).rotation.x = Math.PI / 2; add(rail, blackF, 0, .95, 0, g).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, c = Math.cos(a) * 4.9, q = Math.sin(a) * 4.9; add(cylg(.04, .04, .9, 6), blackF, c, .5, q, g); if (i % 2) add(ball, orange, c * 1.09, .14, q * 1.09, g); }
  }
  // すれ違う船: 細長い輪の上をゆっくり回る。航路・島・いけす・ほかの船とは十分に離してある
  for (const [to, type, speed, size, [x0, z0], [x1, z1], wide] of LANES) {
    addShip(type, 0, 0, 1, speed, size); const s = ships.pop(); seaside[to].add(s.g);
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), nx = -dz / d * wide, nz = dx / d * wide, at = (u, w) => V(x0 + dx * u + nx * w, 0, z0 + dz * u + nz * w);
    const r = Math.abs(wide) / d * .5, bend = (u, out) => [0, .25, .5, .75, 1].map(k => at(u + out * r * Math.sin(Math.PI * k), .5 - .5 * out * Math.cos(Math.PI * k)));   // 端は半円で回る
    const c = new THREE.CatmullRomCurve3([at(.33, 0), at(.67, 0), ...bend(1, 1), at(.67, 1), at(.33, 1), ...bend(0, -1)], true, 'centripetal'); c.arcLengthDivisions = 800;
    traffic.push(Object.assign(s, { to, c, t: 0, len: c.getLength(), near: at(.5, 0) }, timetable(c, speed, type === 'fishing' ? [.2, .5] : [.032, .22])));
    const q = V(0, 0, 0); let best = 1e9; for (let i = 0; i <= 200; i++) { const e = c.getPointAt(i / 200, q).distanceTo(s.near); if (e < best) { best = e; s.mid = s.time[i * s.time.length / 201 | 0]; } }
  }
}
function sailTraffic(dt) {                                                   // 島の明るさも時間帯に合わせる
  const l = sun.light * (1 - .45 * nightDeep.value); for (const m of seaIsles) m.material.color.setRGB(sun.tint.x * l, sun.tint.y * l, sun.tint.z * l);
  for (const s of traffic) {
    s.t = (s.t + dt) % s.lap; const n = s.time.length - 1; let a = 0, b = n; while (b - a > 1) { const m = a + b >> 1; if (s.time[m] <= s.t) a = m; else b = m; }
    const k = (a + (s.t - s.time[a]) / (s.time[b] - s.time[a])) / n, p = s.c.getPointAt(k), t = s.c.getTangentAt(k);
    s.g.position.set(p.x, s.type === 'fishing' ? Math.sin(T * 1.6 + s.len) * .1 : 0, p.z); s.g.rotation.y = Math.atan2(-t.z, t.x);
    updateNavLights(s);
  }
}
// 汽笛: 沖を行く貨物船やタンカーが、まれに「ボーーッ」と鳴らす。遠いほど小さく、こもって聞こえる
Snd.horn = function (low, near, pan) {                                      // near: 1=すぐそば 0=はるか沖
  if (!this.ctx) return;
  const c = this.ctx, t = c.currentTime + .05, dur = rnd(3, 4.4), f = c.createBiquadFilter(), g = c.createGain(), out = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
  if (out.pan) out.pan.value = pan; f.type = 'lowpass'; f.Q.value = .6; f.frequency.value = 260 + 620 * near;
  const vol = .06 + .12 * near; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .45); g.gain.setValueAtTime(vol, t + dur - .5); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .7);
  for (const [k, v] of [[1, .5], [1.006, .4], [1.5, .22], [2.01, .16]]) { const o = c.createOscillator(), a = c.createGain(); a.gain.value = v; o.type = 'sawtooth'; o.frequency.setValueAtTime(low * k * .93, t); o.frequency.linearRampToValueAtTime(low * k, t + .4); o.frequency.setValueAtTime(low * k, t + dur - .3); o.frequency.linearRampToValueAtTime(low * k * .95, t + dur + .6); o.connect(a).connect(f); o.start(t); o.stop(t + dur + .8); }
  f.connect(g).connect(out).connect(c.destination);
  const echo = c.createDelay(1), back = c.createGain(); echo.delayTime.value = .55; back.gain.value = .22; g.connect(echo).connect(back).connect(out);      // 陸からのこだま
};
let hornT = rnd(40, 110);
function updateHorn(dt) {
  if (!playing || (hornT -= dt) > 0) return;
  hornT = 5; if (inv.point === 1 && !ride || inWoods()) return;             // 川や林道では、船は近くにいない
  const big = (ride ? traffic : ships).filter(s => s.type !== 'fishing' && s.g.visible && s.g.parent.visible), at = V(0, 0, 0); let best = null, d = ride ? 260 : 1e9;
  for (const s of big) { const k = s.g.getWorldPosition(at).distanceTo(camera.position); if (k < d) { d = k; best = s; } }
  if (!best) return;
  best.g.getWorldPosition(at).sub(camera.position); const side = V(1, 0, 0).applyQuaternion(camera.quaternion);
  Snd.horn(best.type === 'tanker' ? 98 : 84, clamp(1 - d / 320, 0, 1), clamp(side.dot(at) / d, -1, 1) * .7); hornT = rnd(110, 260);
}
// とても遠い物(山並み・カモメの群れ)は、船と一緒に付いて来させる。沖には山が無いので、近づくにつれて霞ませる。水平線を行く船は、乗っている間は出さない(すれ違う船にまかせる)
const far = new THREE.Group(); scene.add(far); const horizon = new THREE.Group(); scene.add(horizon); for (const s of ships) horizon.add(s.g); for (const g of gulls) far.add(g.g);
function haze(list, k) {                                                     // k: 1 はっきり 〜 0 見えない
  for (const o of list) {
    const m = o.material; if (!m.userData.solid) m.userData.solid = { o: m.opacity, t: m.transparent };
    m.transparent = m.userData.solid.t || k < 1; m.opacity = m.userData.solid.o * k; o.visible = k > .004;
  }
}
let ghostQuay = null;
function layOut() {                                                          // 出発地と行き先と途中の海を、一つの海に並べる
  const [A, B] = ride.ends.map(e => e.at), off = ride.off;
  harbor.ready(A, B); scenery[B].visible = true; scenery[B].position.copy(off);
  if (!LOOK[B].beach) {                                                       // 岸壁は場所どうしで共用なので、行き先の分は写しを置く
    const paint = harbor.quayMat.clone(); paint.color.set(LOOK[B].quay);
    ghostQuay = harbor.quay.clone(); ghostQuay.visible = true; ghostQuay.position.copy(off); ghostQuay.traverse(o => { o.userData = {}; if (o.material === harbor.quayMat) o.material = paint; }); scene.add(ghostQuay);
  }
  if (A === 4 || B === 4) harbor.southRange(4);
  thinLand(true);
  harbor.seaside(); const sea = seaside[A === 3 ? B : A]; if (B === 3) sea.position.copy(off); else sea.position.set(0, 0, 0);
  const to = A === 3 ? B : A, spots = ride.c.getSpacedPoints(100), q = V(0, 0, 0); openSea(to);
  for (const s of traffic) if (s.to === to) {                                // すれ違う所に、船が着くころ一緒に来るように
    q.copy(s.near).add(sea.position); let best = 0; spots.forEach((p, i) => { if (p.distanceToSquared(q) < spots[best].distanceToSquared(q)) best = i; });
    s.t = ((s.mid - best / 100 * ride.total / 18) % s.lap + s.lap) % s.lap;
  }
  horizon.visible = false; harbor.hills.visible = true; scene.userData.fresh = true;
}
function tidyUp() {                                                          // 元の並べ方に戻す
  for (const g of scenery) g.position.set(0, 0, 0);
  if (ghostQuay) { scene.remove(ghostQuay); ghostQuay = null; }
  for (const o of [far, harbor.hills, water, sky, wideBed]) { o.position.x = o.position.z = 0; }
  thinLand(false); horizon.visible = true; harbor.clear = 1; haze(harbor.hills.children, 1); haze(harbor.isles, 1); if (harbor.upstream) haze(harbor.upstream, 1);
  camera.rotation.z = 0;
}
// 砂浜の奥の広い陸地: 遠い所は平らな板のように見えてしまうので、船に乗っている間は、遠くを透かす
let landMat = null;
function thinLand(on) {
  if (!landMat) {
    landMat = scenery[2].children.filter(o => { if (!o.isMesh || o.isInstancedMesh || o.material.transparent) return false; const b = new THREE.Box3().setFromObject(o); return b.max.x - b.min.x > 300 && b.max.y > 15; }).map(o => {
      const m = o.material.clone(); m.transparent = true;
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\n gl_FragColor.a *= 1.0 - smoothstep(230.0, 400.0, fogDepth);\n#endif'); };
      return { o, solid: o.material, thin: m };
    });
  }
  for (const e of landMat) e.o.material = on ? e.thin : e.solid;
}
const ease01 = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
function blendSea(p) {                                                       // 船の進みに合わせて、海と霞みの色、遠くの物を少しずつ移す
  const [A, B] = ride.ends.map(e => e.at), u = ride.s / ride.total, k = ease01(u), a = ride.c.points[0], z = ride.c.points[ride.c.points.length - 1];
  const sx = p.x - (a.x + (z.x - ride.off.x - a.x) * k), sz = p.z - (a.z + (z.z - ride.off.z - a.z) * k);
  for (const o of [far, harbor.hills]) { o.position.x = sx; o.position.z = sz; }
  for (const o of [water, sky, wideBed]) { o.position.x = p.x; o.position.z = p.z; }
  waterMat.uniforms.deep.value.set(...POINTS[A].water).lerp(V(...POINTS[B].water), k);
  fogBase.set(LOOK[A].fog).lerp(new THREE.Color(LOOK[B].fog), k);
  const out = B === 3 ? u : 1 - u, hills = 1 - ease01((out - .35) / .4);      // out: 沖の消波ブロックに近いほど 1
  harbor.clear = hills; haze(harbor.hills.children.filter(o => !harbor.clouds.some(c => c.s === o)), hills); haze(harbor.isles, ease01((out - .7) / .28)); if (harbor.upstream) haze(harbor.upstream, hills);
}
harbor.seaside = () => { cape.visible = !!ride; for (const k in seaside) { const g = seaside[k]; g.visible = ride ? ride.ends.some(e => e.at === +k) : walking && inv.point === 3; if (!ride) g.position.set(0, 0, 0); } };   // 沖の船着き場からも見える

// 沖を走る間と、沖の船着き場では、海底を広く敷く(途切れ目が見えないように)
const wideBed = add(box(1200, .1, 1200), lam(0x34463a), 0, -4.2, 0); wideBed.visible = false;
function seaBed() { harbor.seaside(); wideBed.visible = !!ride || (walking && inv.point === 3); }
// 航跡: 船外機のすぐ後ろで、左右2つの山にわき立つ白い泡。後ろへ行くほど泡は切れ切れになり、暗い筋が長く残る。両側へは引き波が広がる。
// 走ってきた航路の上に帯を敷くので、曲がれば航跡も曲がる。泡は水に残り、引き波は船についてくる
const wake = (() => {
  const LONG = 46, WIDE = 18, FAR = 78, n = (LONG + 1) * (WIDE + 1), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), at = new Float32Array(n * 2), idx = [];
  const back = i => Math.pow(i / LONG, 1.9) * FAR, half = d => 2.2 + d * .5;
  for (let i = 0; i <= LONG; i++) for (let j = 0; j <= WIDE; j++) {
    const k = i * (WIDE + 1) + j, q = j / WIDE * 2 - 1, d = back(i); at[k * 2] = Math.sign(q) * Math.pow(Math.abs(q), 1.4) * half(d); at[k * 2 + 1] = d;
    if (i < LONG && j < WIDE) idx.push(k, k + 1, k + WIDE + 1, k + 1, k + WIDE + 2, k + WIDE + 1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', pos.setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('at', new THREE.BufferAttribute(at, 2)); geo.setIndex(idx);
  const U = { time: { value: 0 }, run: { value: 0 }, power: { value: 0 }, light: { value: 1 }, since: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U,
    vertexShader: 'attribute vec2 at; varying vec2 q; void main(){ q = at; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }',
    fragmentShader: `
    precision highp float; uniform float time, run, power, light, since; varying vec2 q;
    float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*1.7+p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
    float wide1(float x){ return clamp((x-.47)*2.3+.5, 0., 1.); }            // まだらの濃淡をはっきりさせる
    void main(){
      float d = q.y, here = smoothstep(0., 2.5, since - d), go = smoothstep(.0, .5, power), fast = smoothstep(.55, .95, power);
      vec2 w = vec2(q.x, mod(run, 400.) - d);                               // 水に貼りついた位置
      float sway = (vn(w*vec2(.35,.28))-.5)*(.3+1.5*fast)*smoothstep(1., 9., d) + (vn(w*1.3+4.)-.5)*.5*smoothstep(0., 3., d);
      float s = q.x + sway, side = abs(s);
      vec2 warp = vec2(fbm(w*1.2 + time*.3), fbm(w*1.2 + 7.3 - time*.25));
      float big = wide1(fbm(w*1.25 + warp*1.6)), mid = wide1(fbm(w*3.1 + warp*2.4 - time*.12)), fine = fbm(w*9. + warp*3. + time*.3);
      // 泡の広がり: 遅い時は左右2つの山、速い時はつながって幅いっぱいにわく
      float at0 = mix(.42, .5, fast) + (.55+.35*fast)*(1.-exp(-d/7.)), w0 = mix(.42, .62, fast) + mix(.45, .8, fast)*(1.-exp(-d/5.));
      float lane = exp(-pow(abs(side-at0)/w0, 2.2)); lane = max(lane, fast*.8*exp(-side*side/(.5+d*.1))*exp(-d/9.));
      float amount = go*(mix(1.02, 1.05, fast)*exp(-d/mix(6.5, 7., fast)) + mix(.42, .5, fast)*exp(-d/mix(18., 26., fast)));
      float cover = amount*lane*mix(1., smoothstep(.0, .18, side - .22*(1.-d/1.6)), step(d, 1.6)*(1.-.6*fast));
      cover *= 1. - (.35+.4*fast)*smoothstep(.55, .9, vn(w*.55+11.))*smoothstep(.8, 4., d);   // ところどころ、水面がのぞく
      float n = big*.45 + mid*.4 + fine*.3, foam = smoothstep(1.02-cover*.95, 1.24-cover*.8, n);
      float net = 1.-smoothstep(.0, .11, abs(mid-.5)), lace = net*smoothstep(.25,.6,big)*lane*go*exp(-d/mix(14.,24.,fast))*smoothstep(1.,5.,d)*.75;   // 泡が切れた後の、網目の筋
      foam = max(foam, lace);
      // 泡を含んだ水は、少し緑がかって明るい。その外側の、かき回された水は、空を映さず暗い
      float band = 1.1 + fast*.5 + d*.07, track = (1.-smoothstep(band*.5, band*1.1, side))*exp(-d/44.)*go;
      float milk = clamp(cover*1.15, 0., 1.);
      // 引き波: 航跡の外側に、斜めの山と谷が並ぶ
      float arm = 1. + d*.33, env = exp(-pow((side-arm)/(.6+d*.1), 2.))*exp(-d/34.)*smoothstep(1.2,5.,d)*smoothstep(.1,.6,power);
      float ph = (side*.8 - d*.5)*(2.9 - 1.3*smoothstep(0.,40.,d)) + (vn(w*.5)-.5)*2., crest = sin(ph);
      float spill = exp(-pow((side-1.5-d*.24)/(.3+d*.05), 2.))*exp(-d/mix(5.,11.,fast))*smoothstep(.3,1.,power);   // 波頭からこぼれる白
      foam = max(foam, spill*smoothstep(.52, .78, mid*.6+fine*.3+big*.2));
      float night = .25+.75*light;
      vec3 dark = vec3(.035,.085,.115)*night, green = vec3(.2,.34,.33)*night, sky = mix(vec3(.16,.22,.36), vec3(.6,.7,.79), light);
      vec3 c = mix(dark, green, milk); float a = max(track*(.42+.35*fine), milk*.72);
      float wa = env*abs(crest)*(crest > 0. ? .26 : .36); c = mix(c, crest > 0. ? sky : dark, wa/(wa+a+1e-4)); a = max(a, wa);
      float e = .09, lit = clamp(.8 + (fine-.5)*.9 + (mid-.5)*.28 + (fbm((w+vec2(e,e))*9. + warp*3. + time*.3)-fine)*1.1, 0., 1.);   // わき立つ泡の、つぶつぶした明暗
      vec3 white = mix(vec3(.6,.72,.74), vec3(1.,1.,.99), smoothstep(.3, .95, lit))*mix(vec3(.34,.41,.54), vec3(1.), light);
      c = mix(c, white, foam); a = mix(a, .95, foam);
      a *= here*(1.-smoothstep(50., 74., d))*(1.-smoothstep(.72, 1., abs(q.x)/(2.2+d*.5)));
      if (a < .004) discard; gl_FragColor = vec4(c, a);
    }` });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.frustumCulled = false; m.visible = false; scene.add(m);
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  m.userData.lay = (dt, light) => {                                          // 今の船の位置から、来た航路に沿って敷き直す
    const R = ride, k = R.v > 0 ? clamp(R.v / TOP, 0, 1) : 0; U.power.value += (k - U.power.value) * Math.min(1, dt * 1.6);
    U.time.value += dt; U.run.value += R.v * dt; U.light.value = light; U.since.value = k > .02 ? Math.min(FAR + 4, U.since.value + Math.abs(R.v) * dt) : Math.max(0, U.since.value - dt * 6);
    for (let i = 0; i <= LONG; i++) {
      const d = back(i), s = R.s - 1.95 - d, u = clamp(s / R.total, 0, 1); R.c.getPointAt(u, p); R.c.getTangentAt(u, t); if (s < 0) p.addScaledVector(t, s);
      const l = Math.hypot(t.x, t.z) || 1, rx = -t.z / l, rz = t.x / l;       // 進む向きの右
      for (let j = 0; j <= WIDE; j++) {
        const q = i * (WIDE + 1) + j, x = at[q * 2], hump = Math.exp(-d / 2.6) * Math.exp(-(((Math.abs(x) - .42) / .4) ** 2)) * U.power.value * (.1 + .16 * U.power.value + .06 * Math.sin(U.time.value * 9 + d * 4 + x * 5) + .04 * Math.sin(U.time.value * 14 - d * 7 + x * 9));
        pos.setXYZ(q, p.x + rx * x, .06 + hump, p.z + rz * x);
      }
    }
    pos.needsUpdate = true;
  };
  m.userData.still = () => { U.power.value = U.since.value = 0; };
  return m;
})();

const gearBox = document.body.appendChild(document.createElement('div')); gearBox.id = 'gears';
gearBox.innerHTML = '<div id="gearbody"><div><div id="ridelook"><button data-look="1">◀ 左</button><button data-look="0">前</button><button data-look="-1">右 ▶</button></div><div id="gearlist">' + GEARS.map(([n], i) => `<button data-g="${i}">${n}</button>`).join('') + '</div><button id="rideskip">すぐ着く</button></div></div><button id="geartab" aria-controls="gearbody"><span id="ridegoal"></span><b><i></i><span id="gearnow"></span></b></button>';
// 速さの操作盤: ふだんは下の小さな札だけ。タップすると上に開き、しばらく触らないと自動で隠れる
let gearTimer = 0;
function showGears(open, stay = 5000) {
  clearTimeout(gearTimer); gearBox.classList.toggle('open', open); $('geartab').setAttribute('aria-expanded', open);
  if (open) gearTimer = setTimeout(() => showGears(false), stay);
}
$('geartab').onclick = () => { $('geartab').blur(); showGears(!gearBox.classList.contains('open')); };
gearBox.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && gearBox.classList.contains('open')) showGears(true); });   // マウスが上にある間は開いたまま
addEventListener('pointerdown', e => { if ((ride || trail) && !gearBox.contains(e.target)) showGears(false); }, true);                                 // 景色に触れたら、すぐ隠す
function setGear(i) {
  const M = ride || trail; if (!M) return;
  M.gear = clamp(i, 0, GEARS.length - 1);
  for (const b of gearBox.querySelectorAll('[data-g]')) b.classList.toggle('now', +b.dataset.g === M.gear);
  $('gearnow').textContent = GEARS[M.gear][0];
}
for (const b of gearBox.querySelectorAll('[data-g]')) b.onclick = () => { b.blur(); setGear(+b.dataset.g); showGears(true, 1500); };
for (const b of gearBox.querySelectorAll('[data-look]')) b.onclick = () => { b.blur(); const M = ride || trail; if (M) M.look = +b.dataset.look * 1.45; showGears(true); };   // 左右の景色を見る
$('rideskip').onclick = () => { $('rideskip').blur(); if (ride && !ride.fade) leaveShip(true); else if (trail && !trail.fade) leaveTrail(true); };
addEventListener('keydown', e => {
  const M = ride || trail; if (!M || e.repeat) return;
  if (e.code === 'KeyW' || e.code === 'ArrowUp') setGear(M.gear - 1);
  if (e.code === 'KeyS' || e.code === 'ArrowDown') setGear(M.gear + 1);
});

// ---------------- エンジンの音 ----------------
// 実際のボートの録音(engine.js)を、止まっている時・微速・全速の3通りで繰り返し、回転数に合わせて混ぜる。
// 遅い時は低く、一発ずつ聞こえる「ポコポコ」、速い時は録音そのままの「ブーン」になる。水を切る音も速さで変わる
const ENGINE = ENGINE_REC.at, IDLE = 850;
const engine = { on: false, rpm: IDLE, wait: 0 };
const rpmOf = v => Math.abs(v) < .5 ? IDLE : 1200 + Math.abs(v) / TOP * 3600;  // 停止 850・微速 2100・中速 3300・全速 4800
function engineLoad(c) {                                                     // 録音をほどく(初めて乗る時に一度だけ)
  if (engine.made === c) return; engine.made = c; engine.rec = null;
  const s = atob(ENGINE_REC.mp3), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  c.decodeAudioData(b.buffer, rec => { if (engine.made === c) engine.rec = rec; }, () => {});
}
function engineStart() {
  const c = Snd.ctx, t = c.currentTime, E = engine, gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, filter = (type, f, to) => { const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; q.connect(to); return q; };
  E.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); E.pan.connect(c.destination);
  E.out = gain(0, E.pan); E.out.gain.setTargetAtTime(1, t, .12);
  E.tone = filter('lowpass', 1200, E.out); const low = filter('highpass', 55, E.tone);
  E.parts = ENGINE.map(([, from, to]) => { const s = c.createBufferSource(), g = gain(0, low); s.buffer = E.rec; s.loop = true; s.loopStart = from; s.loopEnd = to; s.connect(g); s.start(t, from); return { s, g }; });
  // 波を切る音: 船べりを流れる低い水音と、舳先が割る白波の「シャー」
  const water = (type, f, q, from) => { const g = gain(0, E.pan), b = filter(type, f, g), w = c.createBufferSource(); b.Q.value = q; w.buffer = Snd.buf; w.loop = true; w.connect(b); w.start(t, from); E.parts.push({ s: w }); return { g, f: b }; };
  E.flow = water('bandpass', 420, .6, .4); E.spray = water('bandpass', 2400, .45, 1.7);
  E.on = true; E.rpm = 1700; E.way = 0; E.wait = 0;                           // かけた直後は少し吹け上がってから落ち着く
}
function engineSound(want, v, dt) {                                          // want: レバーの速さ, v: 今の速さ。want が null なら止める
  const c = Snd.ctx, E = engine; if (!c) return;
  if (want === null) { if (E.on) { const t = c.currentTime; for (const g of [E.out, E.flow.g, E.spray.g]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .14); } for (const p of E.parts) p.s.stop(t + .9); E.on = false; } return; }
  if (document.hidden) return;
  engineLoad(c); if (!E.rec) return; if (!E.on) engineStart();
  const way = Math.abs(want) < .5 ? 0 : Math.sign(want);
  if (way !== E.way) { E.way = way; Snd.noise(520, .16, .09); }                // 前進・停止・後進の切り替わりで「ガコン」
  const goal = rpmOf(want); E.rpm += (goal - E.rpm) * (1 - Math.exp(-dt / (goal > E.rpm ? .55 : .38)));
  if ((E.wait -= dt) > 0) return; E.wait = .05;
  const t = c.currentTime, r = E.rpm * (1 + Math.sin(T * 2.7) * .012 * (v / TOP)), set = (p, x, s) => p.setTargetAtTime(x, t, s || .06), power = clamp((r - IDLE) / 3950, 0, 1), fast = clamp(Math.abs(v) / TOP, 0, 1);
  const u = r < 2300 ? clamp((r - 1150) / 900, 0, 1) : 1 + clamp((r - 2500) / 1300, 0, 1), vol = .42 + .2 * power;   // u: 0 停止の音 〜 1 微速の音 〜 2 全速の音
  ENGINE.forEach(([rpm], i) => { set(E.parts[i].s.playbackRate, r / rpm); set(E.parts[i].g.gain, vol * Math.sqrt(clamp(1 - Math.abs(u - i), 0, 1))); });
  set(E.tone.frequency, 1500 + 4500 * power);
  set(E.flow.f.frequency, 320 + 420 * fast); set(E.flow.g.gain, (.035 + .2 * fast) * (1 + .3 * Math.sin(T * 2.7)));
  set(E.spray.f.frequency, 1700 + 1700 * fast); set(E.spray.g.gain, .15 * fast ** 1.5 * (1 - .4 * Math.sin(beat)));
  if (ride.slam) { if (ride.slam > .12) waterSlap(ride.slam * 1.1); ride.slam = 0; }   // 舳先が波に落ちた瞬間の「ザッ」(sway)
  if (E.pan.pan) set(E.pan.pan, -.35 * Math.sin(yaw - ride.h));               // 船尾で鳴っているので、横を向くと片側から聞こえる
}
function waterSlap(k) {
  const c = Snd.ctx, t = c.currentTime;
  for (const [type, f, vol, up, down] of [['bandpass', 260, .3, .02, .1], ['bandpass', 1900, .2, .045, .2]]) {
    const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = Snd.buf; q.type = type; q.frequency.value = f * rnd(.85, 1.2); q.Q.value = .6;
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol * k, t + up); g.gain.setTargetAtTime(0, t + up, down / 2.5); s.connect(q).connect(g).connect(engine.pan); s.start(t, Math.random() * 2); s.stop(t + up + down * 3);
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) engineSound(null); });

// 乗り場の船は、乗っている間は消しておく
function hideMoored() { for (const d of harbor.ferries) d.g.visible = !(ride && ride.ends.some(e => e.at === d.at && e.exit === d.exit)); }
function board(from, exit) {                                                 // 乗りこむ(画面を暗くしてから)
  if (ride || voyage) return;
  const e = EXITS[from][exit];
  ride = { ends: [{ at: from, exit }, { at: e.to, exit: e.out }], s: 0, lean: 0, look: null, v: 0, gear: 2, t: 0, h: null, fade: { t: 0, next: 'start' } };
  veil.textContent = `ボートで${POINTS[e.to].name}へ`; veil.classList.add('on'); Snd.swing();
}
function beginRide() {
  const { c, off, len } = joinRoute(ride.ends); Object.assign(ride, { c, off, total: len }); layOut();
  document.body.classList.add('sailing'); boatG.visible = wake.visible = true; wake.userData.still(); hideMoored(); seaBed(); setGear(2); showGears(true); pitch = -.12; placeShip(0); yaw = ride.h;
}
function leaveShip(ahead) { ride.fade = { t: 0, next: 'land', end: ahead ? 1 : 0 }; veil.textContent = `${POINTS[ride.ends[ahead ? 1 : 0].at].name}へ`; veil.classList.add('on'); }
function landShip(k) {                                                       // k: 0 元の乗り場 / 1 行き先
  const { at, exit } = ride.ends[k]; closeRide(); arrive({ to: at, start: EXITS[at][exit].start });
}
function closeRide() { tidyUp(); dolphins.life = dolphins.seen = 0; dolphins.pod.visible = false; splashes.pts.visible = false; splashes.busy = 0; splashes.pos.array.fill(-50); for (const F of splashes.foams) F.m.visible = false; ride = null; boatG.visible = wake.visible = false; document.body.classList.remove('sailing'); engineSound(null); hideMoored(); seaBed(); }
// 船の揺れ。実際のボートの映像で測った動き: 走っている時は約1秒に1度、舳先が上下に4度ほど振れ、ゆっくりした揺れと、わずかな首振りが重なる。
// 舳先が波に落ちるたびに、両側へ白いしぶきが低く広く飛ぶ。大きいのは2〜3秒に一度
let beat = 0;
function sway(dt, speed) {
  const go = Math.min(1, speed * 1.6), before = Math.sin(beat);
  beat += dt * 6.2832 * (.45 + .55 * go) * (1 + .18 * Math.sin(T * .7));
  const wave = Math.sin(beat), big = clamp(.62 + .3 * Math.sin(T * 1.21 + 1) + .22 * Math.sin(T * 2.03), .2, 1.1);           // 波の大きさは一つずつ違う
  const drop = wave > 0 ? wave : -Math.pow(-wave, 1.5);                       // 上がる時はふわりと、落ちた底は短く
  if (before > -.8 && wave <= -.8 && Math.cos(beat) < 0 && ride.v > 5) { const k = big * go * clamp((speed - .2) * 1.7, 0, 1); ride.slam = k; spray(k); }
  return {
    rise: .045 * speed + drop * .046 * big * (.3 + .7 * go) + Math.sin(T * 2.6) * .014,
    roll: Math.sin(T * 1.0) * .034 + Math.sin(T * 3.4 + .7) * .016 * go + ride.lean, swing: (Math.sin(T * 1.7) * .012 + Math.sin(T * 3.9) * .008) * go,
    bob: Math.sin(T * 1.3) * .06 + wave * .035 * big * (.4 + .6 * go)
  };
}
// しぶき: 粒は舳先の両側から飛んで落ち、落ちた所に白い泡が残って後ろへ流れる
const DROPS = 1100, FOAMS = 16;
const splashes = (() => {
  const dot = canvasTex(32, 32, c => { c.clearRect(0, 0, 32, 32); const q = c.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.5, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, 32, 32); }, 1, 1);
  const patch = canvasTex(128, 128, c => { c.clearRect(0, 0, 128, 128); for (let i = 0; i < 3400; i++) { const a = rnd(0, 6.283), d = Math.random() ** .7, e = (1 - d) ** .6; c.fillStyle = `rgba(255,255,255,${rnd(.3, 1) * e})`; c.beginPath(); c.arc(64 + Math.cos(a) * d * 62, 64 + Math.sin(a) * d * 62, rnd(.5, 3.2), 0, 7); c.fill(); } }, 1, 1);
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(DROPS * 3).fill(-50), 3); geo.setAttribute('position', pos);
  const mat = new THREE.PointsMaterial({ map: dot, size: .05, transparent: true, opacity: .9, depthWrite: false, sizeAttenuation: true }), pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  const foams = Array.from({ length: FOAMS }, () => { const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: patch, transparent: true, depthWrite: false, opacity: 0 })); m.renderOrder = 3; m.visible = false; scene.add(m); return { m, t: 9, vx: 0, vz: 0, k: 0 }; });
  return { pts, pos, mat, foams, v: new Float32Array(DROPS * 3), next: 0, turn: 0, busy: 0 };
})();
function spray(k) {
  if (k < .12) return;
  const S = splashes, ax = -Math.sin(ride.h), az = -Math.cos(ride.h), rx = -az, rz = ax, P = S.pos.array;   // a: 進む向き, r: 右
  const n = Math.round(230 * k), carry = ride.v * .8;                          // しぶきは船の勢いを少しもらって、ゆっくり後ろへ流れる
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const j = S.next = (S.next + 1) % DROPS, f = rnd(.6, 1.9), w = (1.95 - f) * .42 + .2, out = rnd(1, 4.2) * (.55 + .5 * k), up = rnd(.5, 2.4) * (.5 + .5 * k), fw = carry + rnd(-2, 1.2), q = side * (w + rnd(0, .25));
      P[j * 3] = boatG.position.x + ax * f + rx * q; P[j * 3 + 1] = rnd(.05, .25); P[j * 3 + 2] = boatG.position.z + az * f + rz * q;
      S.v[j * 3] = ax * fw + rx * side * out; S.v[j * 3 + 1] = up; S.v[j * 3 + 2] = az * fw + rz * side * out;
    }
    for (const [f, q, size] of [[1.5, 1.2, 1.5], [.7, 1.9, 2.1]]) {
      const F = S.foams[S.turn = (S.turn + 1) % FOAMS]; F.t = 0; F.k = k * rnd(.7, 1); F.size = size * (.7 + .5 * k);
      F.m.position.set(boatG.position.x + ax * f + rx * side * q, .09, boatG.position.z + az * f + rz * side * q); F.m.rotation.y = ride.h + rnd(-.5, .5); F.vx = ax * carry + rx * side * 1.3; F.vz = az * carry + rz * side * 1.3; F.m.visible = true;
    }
  }
  S.busy = 1.6;
}
function moveSpray(dt) {
  const S = splashes; if ((S.busy -= dt) < 0) { S.pts.visible = false; return; }
  const P = S.pos.array, bright = .35 + .65 * sun.light; S.pts.visible = true; S.mat.color.setScalar(bright);
  for (let i = 0; i < P.length; i += 3) { if (P[i + 1] < -1) continue; S.v[i + 1] -= 9.8 * dt; P[i] += S.v[i] * dt; P[i + 1] += S.v[i + 1] * dt; P[i + 2] += S.v[i + 2] * dt; if (P[i + 1] < 0) P[i + 1] = -50; }
  S.pos.needsUpdate = true;
  for (const F of S.foams) { if (!F.m.visible) continue; F.t += dt; if (F.t > 1.5) { F.m.visible = false; continue; } const slow = Math.exp(-dt * .5); F.vx *= slow; F.vz *= slow; F.m.position.x += F.vx * dt; F.m.position.z += F.vz * dt; const g = F.size * (.6 + F.t * 1.1); F.m.scale.set(g, 1, g * 1.5); F.m.material.opacity = F.k * .95 * Math.min(1, F.t * 9) * (1 - F.t / 1.5); F.m.material.color.setScalar(bright); }
}
function placeShip(dt) {
  const c = ride.c, u = clamp(ride.s / ride.total, 0, 1), p = c.getPointAt(u), t = c.getTangentAt(u), head = Math.atan2(-t.x, -t.z);   // 後進でも、舳先は行き先を向いたまま
  const turn = ride.h === null ? 0 : Math.atan2(Math.sin(head - ride.h), Math.cos(head - ride.h)); ride.h = head; yaw += turn;            // 向きを変える船と一緒に回る
  const speed = Math.abs(ride.v) / TOP;
  ride.lean += (clamp(dt ? turn / dt * -.16 : 0, -.09, .09) - ride.lean) * Math.min(1, dt * 2.5);                                          // 曲がる時は内側へ傾く
  const { bob, rise, roll, swing } = sway(dt, speed);
  boatG.position.set(p.x, bob, p.z); boatG.rotation.set(roll, head + swing + Math.PI / 2, rise, 'YXZ'); boatG.updateMatrixWorld(true);
  wake.userData.lay(dt, sun.light);
  blendSea(p); sailTraffic(dt); if (ride.s > 70 && !ride.alone) { ride.alone = true; for (const P of pets) P.a.g.visible = false; }   // 出発地に残した生き物は、離れたら描かない
  const eye = boatG.localToWorld(V(-1.15, 1.12, 0)), side = yaw - head; spot.x = eye.x; spot.z = eye.z;
  camera.position.copy(eye); camera.rotation.set(pitch + .2 * (rise * Math.cos(side) - roll * Math.sin(side)), yaw, -.3 * (roll * Math.cos(side) + rise * Math.sin(side))); camera.updateMatrixWorld();   // 目は水平線を追うので、船体ほどは傾かない。見ている向きに応じて、縦揺れと横揺れが入れ替わる
  skiffNav(); moveDolphins(dt); moveSpray(dt);
}
function rideStep(dt) {                                                      // 船の上にいる間は true
  if (!ride) { if (seaside[2].visible) sailTraffic(dt); return false; }
  const F = ride.fade;
  if (F) {                                                                   // 暗くなってから、乗る・場所を切り替える・降りる
    F.t += dt;
    if (!F.done && F.t > .5) {
      F.done = true;
      if (F.next === 'start') beginRide();
      else { landShip(F.end); veil.classList.remove('on'); return true; }
    }
    if (F.t > .85) { veil.classList.remove('on'); ride.fade = null; }
    if (!ride.total) return true;                                            // まだ桟橋の上
  }
  const go = k => keys[k] ? 1 : 0;
  yaw += (go('KeyQ') + go('KeyA') + go('ArrowLeft') - go('KeyE') - go('KeyD') - go('ArrowRight')) * 1.5 * dt;
  if (drag && drag.moved || go('KeyQ') + go('KeyA') + go('ArrowLeft') + go('KeyE') + go('KeyD') + go('ArrowRight')) ride.look = null;   // 自分で見回したら、ボタンの向きはやめる
  if (ride.look !== null) { const d = ride.h + ride.look - yaw, e = Math.atan2(Math.sin(d), Math.cos(d)); yaw += e * Math.min(1, dt * 4); if (Math.abs(e) < .01) ride.look = null; }
  let want = ride.fade ? 0 : GEARS[ride.gear][1];
  const left = want >= 0 ? ride.total - ride.s : ride.s; want = clamp(want, -2 - left * .5, 2 + left * .5);   // 乗り場の手前でゆるめる
  if (!ride.fade) { ride.v += clamp(want - ride.v, -14 * dt, 8 * dt); ride.s = clamp(ride.s + ride.v * dt, 0, ride.total); }
  placeShip(dt); engineSound(want, ride.v, dt);
  if (!ride.fade) {
    if (ride.s >= ride.total - .3 && ride.v > 0) leaveShip(true);
    else if (ride.s <= .3 && ride.v < 0) leaveShip(false);
  }
  if (!ride.goal || (ride.t -= dt) <= 0) {
    ride.t = .5; const back = ride.v < -.1, m = Math.ceil((back ? ride.s : ride.total - ride.s) / 10) * 10; ride.goal = true;
    const text = `${POINTS[ride.ends[back ? 0 : 1].at].name}まで ${m}m`; if (text !== ride.text) $('ridegoal').textContent = ride.text = text;
  }
  return true;
}
function endRide() { if (ride) { const k = ride.total && ride.s > ride.total / 2 ? 1 : 0; if (ride.total) landShip(k); else ride = null; veil.classList.remove('on'); } }   // 途中でやめた時は、近い方の乗り場へ
