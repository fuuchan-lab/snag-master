// 描画の節約: 動かない物をまとめて描く回数を減らし、画面の細かさと影を端末の速さに合わせる
'use strict';

// ---------------- 動かない物をまとめる ----------------
// 同じ見え方の材料を使う、動かない物を一つの形につなぐ。色だけ違う材料は、色を頂点に移して一緒にする。
// 動く物・点滅する物・透ける物・まとめ描き済みの物は、そのまま残す
{
  const live = new Set([harbor.slab, ...harbor.hills.children, ...harbor.isles, ...harbor.lens, ...surf.map(s => s.mesh), ...plantNight.waves, ...plantNight.pools]);
  for (const b of bobbing) live.add(b.g);
  for (const m of moorings) { live.add(m.boat); m.parts.forEach(p => live.add(p)); }
  for (const g of gulls) { live.add(g.g); g.wings.forEach(w => live.add(w)); }
  for (const g of [...harbor.docked, ...Object.values(harbor.beyond)]) live.add(g);                       // 貸し出しの乗り物は、出たり戻ったりする
  for (const s of [...ships, ...traffic]) live.add(s.g);
  for (const l of lamps) { live.add(l.bulb); live.add(l.glow); live.add(l.pool); }
  const painted = new Set([harbor.quayMat, ...plantNight.mats.map(e => e.m)]);   // 後から色が変わる材料は、他の材料と混ぜない

  const SKIP = new Set(['uuid', 'id', 'name', 'color', 'version', 'userData', 'vertexColors', '_listeners']), keys = new Map();
  const say = v => v && v.isColor ? v.getHex() : v && v.isTexture ? v.uuid : v && v.toArray ? v.toArray().join() : typeof v === 'function' ? v.toString() : v === null || typeof v !== 'object' ? String(v) : JSON.stringify(v);
  const keyOf = m => {
    if (!keys.has(m)) keys.set(m, painted.has(m) ? m.uuid : m.type + '|' + Object.keys(m).filter(k => !SKIP.has(k)).map(k => k + '=' + say(m[k])).join('|') + '|' + m.onBeforeCompile.toString());
    return keys.get(m);
  };
  const ok = o => {
    const m = o.material, g = o.geometry;
    return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(m) && (m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial) && !m.transparent && o.renderOrder === 0 &&
      g.attributes.position && g.attributes.normal && !Object.keys(g.morphAttributes).length && g.drawRange.start === 0 && g.drawRange.count === Infinity && !(m.vertexColors && !g.attributes.color);
  };

  const CELL = 64;                                                           // 広い場所は区画に分けて、見えていない所を描かずに済ませる
  function merge(root) {
    const groups = new Map(), at = new THREE.Matrix4(), mid = new THREE.Vector3();
    const visit = (o, mat, soft) => {
      if (o !== root && (live.has(o) || !o.visible)) return;
      if (o !== root) { o.updateMatrix(); mat = new THREE.Matrix4().multiplyMatrices(mat, o.matrix); }
      soft = soft || !!o.userData.soft;
      if (ok(o)) {
        const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
        g.boundingBox.getCenter(mid).applyMatrix4(mat);
        const key = [keyOf(o.material), soft, !!g.attributes.uv, Math.floor(mid.x / CELL + .5), Math.floor(mid.z / CELL + .5)].join('#');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ o, mat, soft });
      }
      for (const c of o.children) visit(c, mat, soft);
    };
    visit(root, at, false);
    const n3 = new THREE.Matrix3();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const first = list[0].o.material, own = painted.has(first), tinted = !own || first.vertexColors;
      let verts = 0, count = 0;
      for (const { o } of list) { const g = o.geometry; verts += g.attributes.position.count; count += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = list[0].o.geometry.attributes.uv ? new Float32Array(verts * 2) : null, col = tinted ? new Float32Array(verts * 3) : null, idx = new Uint32Array(count), parts = [];
      let v = 0, i = 0;
      for (const { o, mat } of list) {
        const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = o.material.vertexColors ? g.attributes.color : null, c = o.material.color, e = mat.elements;
        const k = n3.getNormalMatrix(mat).elements;
        for (let j = 0; j < P.count; j++) {
          const a = v + j, x = P.getX(j), y = P.getY(j), z = P.getZ(j), nx = N.getX(j), ny = N.getY(j), nz = N.getZ(j);
          pos[a * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[a * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[a * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          const X = k[0] * nx + k[3] * ny + k[6] * nz, Y = k[1] * nx + k[4] * ny + k[7] * nz, Z = k[2] * nx + k[5] * ny + k[8] * nz, d = Math.hypot(X, Y, Z) || 1;
          nor[a * 3] = X / d; nor[a * 3 + 1] = Y / d; nor[a * 3 + 2] = Z / d;
          if (uv) { uv[a * 2] = U.getX(j); uv[a * 2 + 1] = U.getY(j); }
          if (col) { const r = C ? C.getX(j) : 1, gr = C ? C.getY(j) : 1, b = C ? C.getZ(j) : 1; col[a * 3] = own ? r : r * c.r; col[a * 3 + 1] = own ? gr : gr * c.g; col[a * 3 + 2] = own ? b : b * c.b; }
        }
        const I = g.index, m = I ? I.count : P.count, flip = mat.determinant() < 0;   // 裏返しの物は面の向きを直す
        for (let j = 0; j < m; j++) { const q = flip ? j - j % 3 + (2 - j % 3) : j; idx[i++] = v + (I ? I.getX(q) : q); }
        v += P.count;
        parts.push(g.boundingBox.clone().applyMatrix4(mat));                  // 通り抜けの判定(walk.js)は、元の形ごとに行う
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      let mat = first;
      if (!own) { mat = first.clone(); mat.color.set(0xffffff); mat.vertexColors = true; mat.onBeforeCompile = first.onBeforeCompile; }
      for (const { o } of list) o.parent.remove(o);
      const mesh = new THREE.Mesh(geo, mat); mesh.userData.parts = parts; mesh.userData.soft = list[0].soft; mesh.matrixAutoUpdate = false; root.add(mesh);
    }
    const prune = o => { for (const c of o.children.slice()) if (!live.has(c)) prune(c); if (o !== root && o.type === 'Group' && !o.children.length && o.parent) o.parent.remove(o); };
    prune(root);
  }
  for (const r of [...harbor.docked, ...Object.values(harbor.beyond), harbor.boats, harbor.wall, harbor.slab, harbor.quay, harbor.decor, ...bobbing.map(b => b.g), ...gulls.flatMap(g => [g.g, ...g.wings]), ...ships.map(s => s.g), ...traffic.map(s => s.g), boatG]) merge(r);
  // 生き物は、一緒に動く部品どうし(同じ親にじかに付いた形)だけをつなぐ。自分だけで動く形には userData.own を付けておく
  harbor.mergeBody = root => {
    const joints = []; root.traverse(o => { if (!o.isMesh) joints.push(o); if (!o.isMesh || o.userData.own) live.add(o); });
    joints.forEach(merge);
  };
  pets.forEach(P => harbor.mergeBody(P.a.g));
  // 竿の部品もつなぎ、曲げる頂点(shapeRod)を覚え直す
  merge(rod); rod.userData.parts = rod.children.filter(m => m.isMesh).map(m => { const P = m.geometry.attributes.position, N = m.geometry.attributes.normal; m.frustumCulled = false; return { P, N, p: P.array.slice(), n: N.array.slice() }; });
  // たくさん並べた草木は、区画に分けて、見えている区画だけを描く。遠い区画は葉を間引き、小さな物は省く
  //   元の形の userData: lod = [[この距離から, 描く割合], …]、reach = 見える距離
  const near3 = new THREE.Vector3(), tmpM = new THREE.Matrix4(), ball = new THREE.Sphere();
  harbor.slice = (root, cell) => {
    const list = [], cells = root.userData.cells || (root.userData.cells = []);
    root.traverse(o => { if (o.isInstancedMesh && !o.userData.cell && o.instanceMatrix.usage === THREE.StaticDrawUsage && !live.has(o)) list.push(o); });
    for (const o of list) {
      const g = o.geometry, A = o.instanceMatrix.array, C = o.instanceColor && o.instanceColor.array, bins = new Map();
      if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
      for (let i = 0; i < o.count; i++) { const k = cell ? Math.floor(A[i * 16 + 12] / cell) + '/' + Math.floor(A[i * 16 + 14] / cell) : 0; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(i); }
      for (const ids of bins.values()) {
        const view = new THREE.BufferGeometry(); for (const k in g.attributes) view.setAttribute(k, g.attributes[k]);   // 形のデータは共有する
        view.setIndex(g.index); view.boundingBox = g.boundingBox;
        let m = o;
        if (bins.size > 1) {
          m = new THREE.InstancedMesh(view, o.material, ids.length); ids.forEach((i, n) => m.instanceMatrix.array.set(A.subarray(i * 16, i * 16 + 16), n * 16));
          if (C) { const c = new Float32Array(ids.length * 3); ids.forEach((i, n) => c.set(C.subarray(i * 3, i * 3 + 3), n * 3)); m.instanceColor = new THREE.InstancedBufferAttribute(c, 3); }
          m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; Object.assign(m.userData, o.userData); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m);
        } else m.geometry = view;
        const box3 = new THREE.Box3(); let r = 0;
        for (let i = 0; i < m.count; i++) { tmpM.fromArray(m.instanceMatrix.array, i * 16); ball.copy(g.boundingSphere).applyMatrix4(tmpM); box3.expandByPoint(ball.center); r = Math.max(r, ball.radius); }
        view.boundingSphere = new THREE.Sphere(); box3.getBoundingSphere(view.boundingSphere); view.boundingSphere.radius += r + .5;
        m.frustumCulled = true; m.userData.cell = true;
        const q = g.userData; if (q.lod || q.reach) cells.push({ m, full: g.index ? g.index.count : g.attributes.position.count, lod: q.lod || [], reach: q.reach || 1e9, now: 1 });
      }
      if (bins.size > 1) o.parent.remove(o);
    }
  };
  harbor.tend = (root, eye) => {                                             // 目からの距離に合わせて、描く量を決める
    for (const c of root.userData.cells || []) {
      const s = c.m.geometry.boundingSphere, d = near3.copy(s.center).applyMatrix4(c.m.matrixWorld).distanceTo(eye) - s.radius; let k = 1;
      for (const [far, part] of c.lod) if (d > far) k = part;
      c.m.visible = d < c.reach; if (k !== c.now) { c.now = k; c.m.geometry.setDrawRange(0, Math.ceil(c.full * k / 3) * 3); }
    }
  };
  // 場所ごとの景色は、初めて行く時に仕上げる(起動を速くするため)
  const done = new Set();
  harbor.ready = (i, also) => {                                              // also: 船で行く間は、行き先も一緒に出しておく
    scenery.forEach((g, k) => { if (k === i || k === also) scene.add(g); else scene.remove(g); });   // いない場所は外して、位置の計算も省く
    scene.userData.fresh = true;                                             // 影の設定を見直す合図(shadows.js)
    if (also !== undefined) finish(also);
    finish(i);
  };
  const finish = i => {
    if (done.has(i)) return; done.add(i);
    if (i === 1) { if (!harbor.upstream) harbor.buildUpstream(); harbor.upstream.forEach(m => { live.add(m); scenery[1].add(m); }); }
    merge(scenery[i]); harbor.slice(scenery[i], 36);
  };
  harbor.prepare = finish;                                                   // 乗り場で乗った時に、行き先を先に仕上げておく(trail.js)
  harbor.ready(inv.point);
}

// ---------------- 端末の速さに合わせる ----------------
// 1コマが遅い時は、画面の細かさと影の更新を少しずつ下げる。下げても速くならなければ(端末側で30コマに抑えている時など)元に戻してやめる
const quality = { level: 0, shadowEvery: 2, shadowSize: 0 };
const tuneQuality = (() => {
  const LEVELS = [[1, 2, 1], [.85, 2, 1], [.7, 3, .5], [.55, 4, .5]], FRAMES = 80, SLOW = 21, full = Math.min(frail ? 1.25 : 2, window.devicePixelRatio || 1);   // [細かさ, 影を描き直す間隔, 影の細かさ]
  let prev = 0, sum = 0, n = -60, before = 0, slow = 0, done = false;
  const set = k => {
    const [scale, every, size] = LEVELS[quality.level = k];
    renderer.setPixelRatio(Math.max(Math.min(full, .8), full * scale)); quality.shadowEvery = every; quality.shadowSize = size;
  };
  if (frail) { set(1); quality.shadowSize = .5; quality.shadowEvery = 3; }   // 前回落ちた時は、影も粗くして始める
  return now => {
    const d = now - prev; prev = now;
    if (done || d > 250 || d <= 0) return;                                   // 裏に回っていた間は数えない
    if (n++ < 0) return;
    sum += d; if (n < FRAMES) return;
    const mean = sum / n; sum = 0; n = -10;
    if (before && mean > before * .94) { set(quality.level - 1); done = true; return; }
    before = 0;
    if (mean < SLOW) { slow = 0; return; }
    if (++slow < 2) return;                                                  // 続けて遅い時だけ(一瞬の引っかかりでは変えない)
    if (quality.level === LEVELS.length - 1) { done = true; return; }
    before = mean; set(quality.level + 1);
  };
})();

// ---------------- 最初の画面に戻る ----------------
function goTitle() {
  if (!playing) return;
  if (walking) setWalking(false);
  clearRig(); charge = null; drawPower(); showPoints(false); endTrophy();
  if (thief) { if (thief.mode === 'carry') freeFish(thief.f.m); scene.remove(thief.g); thief = null; }
  playing = false; save(); document.body.classList.remove('showhelp'); $('title').style.display = '';
}
$('home').onclick = () => { $('home').blur(); goTitle(); };
