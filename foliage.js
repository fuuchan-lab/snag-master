'use strict';
// ===== 草木: 松・広葉樹・竹。幹と枝に、葉を描いた板をたくさん付ける。同じ形はまとめて描く(インスタンス) =====
const Foliage = (() => {
  const R = (a, b) => a + Math.random() * (b - a);
  const canvas = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t; };

  // ---- 絵: 樹皮と葉 ----
  const barkTex = base => canvas(64, 256, c => {
    c.fillStyle = base; c.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 260; i++) { c.strokeStyle = Math.random() < .55 ? `rgba(30,20,12,${R(.2, .6)})` : `rgba(190,165,135,${R(.1, .35)})`; c.lineWidth = R(1, 3.5); const x = R(0, 64), y = R(-20, 256); c.beginPath(); c.moveTo(x, y); c.lineTo(x + R(-4, 4), y + R(8, 40)); c.stroke(); }
  });
  const needles = canvas(256, 256, c => {                                   // 松葉のかたまり
    for (let k = 0; k < 34; k++) {
      const a = R(0, 6.28), d = Math.sqrt(Math.random()) * 86, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
      for (let i = 0; i < 26; i++) { const b = R(0, 6.28), L = R(18, 40); c.strokeStyle = `hsl(${R(105, 140)},${R(28, 45)}%,${R(16, 34)}%)`; c.lineWidth = R(1.6, 3); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * L, y + Math.sin(b) * L); c.stroke(); }
    }
  });
  const leaf = (c, x, y, a, L, W, color) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = color; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .4, -W, L, 0); c.quadraticCurveTo(L * .4, W, 0, 0); c.fill();
    c.strokeStyle = 'rgba(215,232,150,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(1, 0); c.lineTo(L * .85, 0); c.stroke(); c.restore(); };
  const sasa = canvas(256, 256, c => {                                      // 竹の小枝と細長い葉
    c.strokeStyle = '#6f8438'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 128); c.quadraticCurveTo(110, 110, 236, 140); c.stroke();
    for (let i = 0; i < 48; i++) leaf(c, R(20, 210), 126 + R(-10, 14), (Math.random() < .5 ? -1 : 1) * R(.25, 1.25), R(46, 78), R(6, 9.5), `hsl(${R(74, 100)},${R(34, 48)}%,${R(26, 44)}%)`);
  });
  const nodes = (() => { const L = []; for (let i = 0; i < 20; i++) L.push(.42 + .58 * Math.sin(Math.PI * Math.min(1, (i + 1.5) / 17))); const s = L.reduce((a, b) => a + b, 0); let y = 0; return L.map(v => (y += v / s)); })();   // 竹の節の高さ
  const culmTex = canvas(64, 1024, c => {
    c.fillStyle = '#8aab4a'; c.fillRect(0, 0, 64, 1024);
    for (let i = 0; i < 260; i++) { c.strokeStyle = Math.random() < .5 ? `rgba(196,205,104,${R(.08, .3)})` : `rgba(52,84,30,${R(.08, .3)})`; c.lineWidth = R(.6, 2.4); const x = R(0, 64), y = R(0, 1024); c.beginPath(); c.moveTo(x, y); c.lineTo(x + R(-1, 1), y + R(20, 130)); c.stroke(); }
    for (const n of nodes) { const y = 1024 * (1 - n); c.fillStyle = 'rgba(232,236,220,.8)'; c.fillRect(0, y + 3, 64, 7); c.fillStyle = '#35421c'; c.fillRect(0, y - 1, 64, 4); c.fillStyle = '#c9c78a'; c.fillRect(0, y - 4, 64, 3); }
  });

  // ---- 材料: 葉は風でゆれる ----
  const leafMat = (map, glow) => {
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: .4, side: THREE.DoubleSide, emissive: glow });
    m.onBeforeCompile = sh => {
      sh.uniforms.wind = sky.material.uniforms.time;
      sh.vertexShader = 'uniform float wind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * .31 + instanceMatrix[3].z * .23;
        float hh = max(position.y - 1.5, 0.0) / 6.0;
        transformed.x += (sin(wind * 1.3 + ph) * .5 + sin(wind * 2.1 + ph * 1.3) * .25) * .2 * hh;
        transformed += vec3(1.0, .6, -1.0) * sin(wind * 4.5 + position.x * 3.1 + position.y * 2.3 + position.z * 2.7 + ph) * .025;`);
    };
    return m;
  };
  const barkMat = map => new THREE.MeshPhongMaterial({ map, shininess: 8, specular: 0x111111 });

  // ---- 形 ----
  const merge = parts => {
    const pos = [], nor = [], uv = [], idx = [];
    for (const g of parts) { const o = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(o + i); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(idx);
    return out;
  };
  const limb = (list, a, b, r0, r1) => {                                    // a から b への枝
    const d = b.clone().sub(a), len = d.length(), g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true);
    g.translate(0, len / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))); g.translate(a.x, a.y, a.z); list.push(g);
  };
  // 葉の板。向きはまちまちにし、法線はかたまりの外向き(丸く陰がつく)
  const card = (list, center, size, euler, normal) => {
    const g = new THREE.PlaneGeometry(size, size); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler)); g.translate(center.x, center.y, center.z);
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, normal.x, normal.y, normal.z); list.push(g);
  };
  const tuft = (list, at, radius, n, size, flat) => {
    for (let i = 0; i < n; i++) {
      const d = V(R(-1, 1), R(-1, 1) * flat, R(-1, 1)).multiplyScalar(radius), p = at.clone().add(d);
      card(list, p, size * R(.8, 1.2), new THREE.Euler(flat < .5 ? -Math.PI / 2 + R(-.5, .5) : R(-1.2, 1.2), R(0, 6.28), R(-.6, .6)), d.clone().setY(Math.abs(d.y) + radius * .9).normalize());
    }
  };

  function pine() {                                                        // 浜の松: 曲がった幹に、平たい枝の段。高さ約4.6
    const bark = [], leaves = [], lean = R(-.35, .35), lean2 = R(-.25, .25);
    const pts = [V(0, -.2, 0), V(lean * .5, 1.3, lean2 * .4), V(lean * .6, 2.5, lean2), V(lean * 1.2, 3.5, lean2 * .7), V(lean, 4.3, lean2)];
    for (let i = 0; i < 4; i++) limb(bark, pts[i], pts[i + 1], .2 - i * .038, .2 - (i + 1) * .038);
    for (let i = 0; i < 9; i++) {
      const k = i / 9, y = 1.9 + k * 2.3, a = i * 2.4 + R(-.4, .4), len = (1.55 - k * .9) * R(.8, 1.2), j = Math.min(3, Math.floor((y - .0) / 1.15));
      const from = pts[j].clone().lerp(pts[j + 1], .5).setY(y), to = from.clone().add(V(Math.cos(a) * len, R(.05, .35), Math.sin(a) * len));
      limb(bark, from, to, .06, .02); tuft(leaves, to, .42, 7, .8, .25); tuft(leaves, from.clone().lerp(to, .55), .3, 3, .65, .25);
    }
    tuft(leaves, pts[4].clone(), .5, 12, .8, .4);
    return [merge(bark), merge(leaves)];
  }
  function bamboo() {                                                      // 孟宗竹: 節のある稈と、上の方の笹。高さ10
    const rad = y => .085 * (1 - .5 * Math.pow(y, 1.7)), pts = [new THREE.Vector2(rad(0), 0)];
    for (const n of nodes) { if (n >= .994) continue; pts.push(new THREE.Vector2(rad(n), (n - .006) * 10), new THREE.Vector2(rad(n) * 1.2, n * 10)); }
    pts.push(new THREE.Vector2(rad(1), 10));
    const culm = new THREE.LatheGeometry(pts, 5), p = culm.attributes.position, uv = culm.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setY(i, p.getY(i) / 10);
    const leaves = [];
    const spray = (y, yaw, droop, roll, L) => {
      const g = new THREE.PlaneGeometry(L, L * .85); g.rotateX(-Math.PI / 2); g.translate(L / 2, 0, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(roll, yaw, droop, 'YZX'))); g.translate(0, y, 0);
      const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); leaves.push(g);
    };
    for (let i = 0; i < 46; i++) { const k = i / 46; spray(4.3 + 5.7 * k + R(-.2, .2), i * 2.4 + R(-.4, .4), R(-.45, .15), R(-.7, .7), (1.7 - .8 * k) * R(.8, 1.15)); }
    for (let i = 0; i < 8; i++) spray(9.7, i * .8, R(.3, 1.2), R(-.5, .5), R(.6, .9));
    return [culm, merge(leaves)];
  }

  // ---- 樫の木: 『レイメイ』の樫(葉と樹皮の絵、枝ぶり)をそのまま使う ----
  const OAK = (() => {
  const up = new THREE.Vector3(0,1,0), qq = new THREE.Quaternion(), rnd = R;
  let barkParts = [], leafParts = [];
    // 葉のテクスチャ: 縁が波打つ（浅く切れ込んだ）オーク類の葉を多数描く。濃い緑で、葉脈があり、やや光沢がある
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const cx = cv.getContext('2d');
  const oakLeaf = (c, L, W)=>{                                         // 中央が最も幅広で、縁がうねる葉の輪郭
    const N = 30, pts = [];
    for(let i=0;i<=N;i++){ const t = i/N, env = Math.pow(Math.sin(Math.PI*Math.pow(t,.85)), .8), lob = .8 + .2*Math.cos(t*Math.PI*9); pts.push([-L/2 + t*L, W*env*lob]); }
    c.beginPath(); pts.forEach((p,i)=> i ? c.lineTo(p[0],-p[1]) : c.moveTo(p[0],-p[1])); for(let i=N;i>=0;i--) c.lineTo(pts[i][0], pts[i][1]); c.closePath();
  };
  for(let i=0;i<70;i++){
    cx.save();
    cx.translate(rnd(20,492), rnd(20,492)); cx.rotate(rnd(0,6.28));
    const L = rnd(48,74), W = L*rnd(.26,.34), hue = rnd(86,118), sat = rnd(38,62), lit = rnd(21,36);
    const g = cx.createLinearGradient(0,-W,0,W);                         // 片側がやや明るい（つや）
    g.addColorStop(0, `hsl(${hue},${sat}%,${lit+9}%)`); g.addColorStop(.5, `hsl(${hue},${sat}%,${lit}%)`); g.addColorStop(1, `hsl(${hue+4},${sat+4}%,${lit-5}%)`);
    cx.fillStyle = g; oakLeaf(cx, L, W); cx.fill();
    cx.strokeStyle = 'rgba(15,35,8,.55)'; cx.lineWidth = 1.2; cx.stroke();
    cx.strokeStyle = `hsla(${hue+10},35%,${lit+22}%,.65)`; cx.lineWidth = 1.6;           // 主脈
    cx.beginPath(); cx.moveTo(-L/2,0); cx.lineTo(L/2*.92,0); cx.stroke();
    cx.lineWidth = 1; for(let k=-3;k<=3;k++){ if(!k) continue; const x = k*L*.12; cx.beginPath(); cx.moveTo(x,0); cx.lineTo(x+L*.07, -W*.72); cx.moveTo(x,0); cx.lineTo(x+L*.07, W*.72); cx.stroke(); }   // 側脈
    cx.restore();
  }
  const leafTex = new THREE.CanvasTexture(cv);
  leafTex.anisotropy = 4;
  // 樹皮のテクスチャ: 灰褐色で、縦に深く不規則な裂け目が走り、ところどころに苔
  const bk = document.createElement('canvas'); bk.width = bk.height = 256;
  const bc = bk.getContext('2d');
  bc.fillStyle = '#6a5d4f'; bc.fillRect(0,0,256,256);
  for(let i=0;i<260;i++){                                               // 明るい尾根
    const x = rnd(0,256), w = rnd(3,9), y0 = rnd(-40,200), len = rnd(50,170);
    bc.strokeStyle = `rgba(${rnd(120,150)|0},${rnd(105,130)|0},${rnd(88,112)|0},${rnd(.12,.3)})`; bc.lineWidth = w;
    for(const ox of [-256,0,256]){ bc.beginPath(); bc.moveTo(x+ox,y0); bc.bezierCurveTo(x+ox+rnd(-6,6),y0+len*.33,x+ox+rnd(-6,6),y0+len*.66,x+ox+rnd(-4,4),y0+len); bc.stroke(); }
  }
  for(let i=0;i<420;i++){                                               // 深い裂け目
    const x = rnd(0,256), w = rnd(1,3.2), y0 = rnd(-30,230), len = rnd(30,130);
    bc.strokeStyle = `rgba(22,16,11,${rnd(.45,.85)})`; bc.lineWidth = w;
    for(const ox of [-256,0,256]){ bc.beginPath(); bc.moveTo(x+ox,y0); bc.bezierCurveTo(x+ox+rnd(-5,5),y0+len*.3,x+ox+rnd(-5,5),y0+len*.7,x+ox+rnd(-3,3),y0+len); bc.stroke(); }
  }
  for(let i=0;i<26;i++){ bc.fillStyle = `rgba(${rnd(60,90)|0},${rnd(90,115)|0},${rnd(40,60)|0},${rnd(.08,.2)})`; bc.beginPath(); bc.ellipse(rnd(0,256), rnd(0,256), rnd(8,28), rnd(10,40), 0, 0, 6.3); bc.fill(); }   // 苔
  const barkTex = new THREE.CanvasTexture(bk); barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping; barkTex.anisotropy = 4;
    // 枝（先細りの円柱）を追加し、先端の位置を返す
  function limb(p, d, len, r0, r1){
    const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1).toNonIndexed();
    g.translate(0, len/2, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(qq.setFromUnitVectors(up, d)));
    g.translate(p.x, p.y, p.z);
    const n = g.attributes.position.count, col = new Float32Array(n*3);
    for(let i=0;i<n;i++){ const v = rnd(.8,1.1); col[i*3]=.95*v; col[i*3+1]=.9*v; col[i*3+2]=.85*v; }       // 色は樹皮テクスチャに任せる
    const uvA = g.attributes.uv; for(let i=0;i<uvA.count;i++){ uvA.setXY(i, uvA.getX(i)*Math.max(1.2, r0*5), uvA.getY(i)*len*1.6); }   // 太さ・長さに合わせて模様を並べる
    g.setAttribute('color', new THREE.BufferAttribute(col,3));
    barkParts.push(g);
    return p.clone().addScaledVector(d, len);
  }
  // 葉のかたまり（交差するカードを球状に散らす。法線は樹冠の外向きにして柔らかい陰影に）
  const crown = new THREE.Vector3(0, 6.3, 0);
  function cluster(c, rad, n){
    for(let i=0;i<n;i++){
      const g = new THREE.PlaneGeometry(1,1).toNonIndexed();
      const sz = rnd(2.0,3.0);
      g.scale(sz,sz,1);
      g.rotateX(rnd(0,3.14)); g.rotateY(rnd(0,6.28)); g.rotateZ(rnd(0,3.14));
      const o = new THREE.Vector3(rnd(-1,1), rnd(-.6,.8), rnd(-1,1)).multiplyScalar(rad);
      g.translate(c.x+o.x, c.y+o.y, c.z+o.z);
      const nrm = new THREE.Vector3(c.x+o.x, c.y+o.y, c.z+o.z).sub(crown).normalize();
      nrm.y = nrm.y*.6 + .4; nrm.normalize();
      const arr = new Float32Array(g.attributes.position.count*3);
      for(let j=0;j<arr.length;j+=3){ arr[j]=nrm.x; arr[j+1]=nrm.y; arr[j+2]=nrm.z; }
      g.setAttribute('normal', new THREE.BufferAttribute(arr,3));
      leafParts.push(g);
    }
  }
  function merge(parts, attrs){
    const out = new THREE.BufferGeometry();
    for(const a of attrs){
      const size = parts[0].attributes[a].itemSize;
      const total = parts.reduce((s,g)=> s+g.attributes[a].array.length, 0);
      const arr = new Float32Array(total); let off = 0;
      for(const g of parts){ arr.set(g.attributes[a].array, off); off += g.attributes[a].array.length; }
      out.setAttribute(a, new THREE.BufferAttribute(arr, size));
    }
    return out;
  }

  const shape = () => {
  barkParts = []; leafParts = [];
    // 1本の樫を組み立てる
  const base0 = new THREE.Vector3(0,-.15,0);
  limb(base0, up, .9, 1.05, .75);                                       // 根元の広がり
  const lean = new THREE.Vector3(rnd(-.12,.12), 1, rnd(-.12,.12)).normalize();
  const trunkStart = new THREE.Vector3(0,.7,0);
  const trunkTop = limb(trunkStart, lean, 3.0, .72, .45);               // 太い幹
  for(let i=0;i<6;i++){                                                  // 主枝（横に張り出す）
    const a = i/6*6.283 + rnd(-.3,.3), e = rnd(.7,1.2);
    const d = new THREE.Vector3(Math.sin(e)*Math.cos(a), Math.cos(e), Math.sin(e)*Math.sin(a)).normalize();
    const s = trunkStart.clone().addScaledVector(lean, rnd(1.9,3.0));
    const len = rnd(3.0,4.2);
    const end = limb(s, d, len, .3, .13);
    cluster(end, 1.9, 9);
    for(let j=0;j<2;j++){                                                // 小枝
      const s2 = s.clone().addScaledVector(d, len*rnd(.45,.7));
      const d2 = d.clone().add(new THREE.Vector3(rnd(-.8,.8), rnd(-.1,.5), rnd(-.8,.8))).normalize();
      const end2 = limb(s2, d2, rnd(1.6,2.4), .14, .05);
      cluster(end2, 1.7, 8);
    }
  }
  const top = limb(trunkTop, new THREE.Vector3(rnd(-.2,.2),1,rnd(-.2,.2)).normalize(), 2.0, .34, .12);
  cluster(top, 2.3, 10);
  cluster(new THREE.Vector3(0,4.6,0), 1.8, 8);                          // 内側の葉（すき間を埋める）

  return [merge(barkParts, ['position','normal','color','uv']), merge(leafParts, ['position','normal','uv'])];
  };
  return { shapes: [shape(), shape(), shape()], bark: new THREE.MeshPhongMaterial({ vertexColors: true, map: barkTex, bumpMap: barkTex, bumpScale: 2.2, shininess: 6, specular: 0x111111 }), leaf: leafMat(leafTex, 0x0c1405) };
  })();

  const KINDS = {
    pine: { H: 4.6, shapes: [pine(), pine(), pine()], bark: barkMat(barkTex('#5c4433')), leaf: leafMat(needles, 0x0c1a0e) },
    oak: { H: 8.8, shapes: OAK.shapes, bark: OAK.bark, leaf: OAK.leaf },
    bamboo: { H: 10, shapes: [bamboo(), bamboo()], bark: new THREE.MeshPhongMaterial({ map: culmTex, shininess: 38, specular: 0x3a4426, emissive: 0x18220a }), leaf: leafMat(sasa, 0x1a2610) }
  };
  // list: [{ x, y, z, h }] (y は根元の高さ、h は木の高さ)
  function plant(parent, kind, list) {
    const K = KINDS[kind], m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    K.shapes.forEach(([barkGeo, leafGeo], v) => {
      const mine = list.filter((_, i) => i % K.shapes.length === v); if (!mine.length) return;
      const bark = new THREE.InstancedMesh(barkGeo, K.bark, mine.length), leaves = new THREE.InstancedMesh(leafGeo, K.leaf, mine.length);
      mine.forEach((t, i) => {
        const s = t.h / K.H, lean = kind === 'bamboo' ? .09 : .04;
        q.setFromEuler(new THREE.Euler(R(-lean, lean), R(0, 6.28), R(-lean, lean)));
        m.compose(V(t.x, t.y, t.z), q, V(s, s, s)); bark.setMatrixAt(i, m); leaves.setMatrixAt(i, m);
        col.setRGB(R(.85, 1.15), R(.9, 1.08), R(.85, 1.05)); leaves.setColorAt(i, col);
      });
      bark.frustumCulled = leaves.frustumCulled = false; parent.add(bark, leaves);
    });
  }
  // ---- 浜の小物: 『レイメイ』の貝・ヒトデ・流木・砂丘の草 ----
const _GB = ()=>({p:[], c:[], i:[]});
function _gbDone(gb){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gb.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(gb.c, 3)); g.setIndex(gb.i); g.computeVertexNormals(); return g; }
function _tri(gb, A, B, C, ca, cb, cc){ const b = gb.p.length/3; gb.p.push(...A, ...B, ...C); gb.c.push(...ca, ...cb, ...cc); gb.i.push(b, b+1, b+2); }
const _R = (a,b)=> a + Math.random()*(b-a);
function _ribbon(gb, cen, hw, perp, col){                                                             // 中心線に沿った帯
  const b = gb.p.length/3;
  for(let j=0;j<cen.length;j++){ const p = cen[j], q = perp[j], w = hw[j], k = col[j];
    gb.p.push(p[0] + q[0]*w, p[1], p[2] + q[1]*w, p[0] - q[0]*w, p[1], p[2] - q[1]*w); gb.c.push(k[0],k[1],k[2], k[0],k[1],k[2]); }
  for(let j=0;j<cen.length-1;j++){ const a = b + j*2; gb.i.push(a, a+1, a+2, a+1, a+3, a+2); }
}
function makeShell(v){ const gb = _GB();
  if (v === 2) {                                                                                      // 巻貝: 渦を巻いて細くなる
    const N = 64, M = 10, base = gb.p.length/3;
    for(let i=0;i<=N;i++){ const t = i/N, a = t*Math.PI*6, rr = .034*(1 - t*.92), c = rr*.75, x = t*.1 - .04;
      for(let j=0;j<=M;j++){ const b = j/M*6.283, rad = c + Math.cos(b)*rr*.62, k = (i%5 < 2) ? [.86,.68,.52] : [1,.95,.85];
        gb.p.push(x + Math.sin(b)*rr*.55, Math.max(.002, Math.sin(a)*rad + .045*(1 - t*.7)), Math.cos(a)*rad); gb.c.push(...k); } }
    for(let i=0;i<N;i++) for(let j=0;j<M;j++){ const a = base + i*(M+1) + j, b = a + M + 1; gb.i.push(a, b, a+1, a+1, b, b+1); }
    return _gbDone(gb);
  }
  const sc = v ? [[.93,.8,.74],[.74,.45,.38]] : [[.95,.92,.83],[.66,.55,.43]], N = 24, M = 5;           // 二枚貝: 放射状の肋と成長線
  for(let j=0;j<=M;j++){ const t = j/M; for(let i=0;i<=N;i++){ const a = -1.15 + 2.3*i/N, rib = i%2 ? 1 : 0, L = .085*t*(1 - .12*Math.pow(a/1.15, 4)) + rib*.003*t, k = sc[0].map((c, n) => c + (sc[1][n] - c)*((j%2 ? .35 : 0) + (rib ? 0 : .3)));
      gb.p.push(Math.sin(a)*L, .003 + Math.sin(Math.PI*Math.min(1, t*.92))*.024*Math.cos(a*.8) + rib*.006*t, Math.cos(a)*L - .04); gb.c.push(...k); } }
  for(let j=0;j<M;j++) for(let i=0;i<N;i++){ const a = j*(N+1) + i, b = a + N + 1; gb.i.push(a, b, a+1, a+1, b, b+1); }
  for(const s of [-1, 1]) _tri(gb, [0,.004,-.04], [s*.03,.004,-.045], [s*.022,.006,-.018], sc[0], sc[0], sc[0]);   // ちょうつがいの耳
  return _gbDone(gb); }
function makeStarfish(){ const gb = _GB(), N = 60, M = 6;                                               // ふっくらした腕と、背のいぼ
  for(let j=0;j<=M;j++){ const t = j/M; for(let i=0;i<=N;i++){ const a = i/N*6.283, arm = Math.pow(Math.abs(Math.cos(a*2.5)), 5), r = t*(.048 + .125*arm),
      knob = j > 0 && j < M && i%3 === 0 && j%2 === 1, h = .045*(1 - t*t)*(.75 + .25*arm) + .004 + (knob ? .009 : 0), k = knob ? [.98,.72,.42] : [.88 - t*.12, .38 - t*.09, .17];
      gb.p.push(Math.cos(a)*r, h, Math.sin(a)*r); gb.c.push(...k); } }
  for(let j=0;j<M;j++) for(let i=0;i<N;i++){ const a = j*(N+1) + i, b = a + N + 1; gb.i.push(a, a+1, b, a+1, b+1, b); }
  return _gbDone(gb); }
function _limb(gb, pts, r0, r1){ const R = 9, base = gb.p.length/3, S = pts.length - 1;              // ねじれた枝1本(木目の筋、節のこぶ)
  const grain = Array.from({ length: R }, () => _R(.78, 1.12));
  for(let s=0;s<=S;s++){ const t = s/S, p = pts[s], q = pts[Math.min(s+1, S)], o = pts[Math.max(s-1, 0)], T = new THREE.Vector3(q[0]-o[0], q[1]-o[1], q[2]-o[2]).normalize(),
      U = new THREE.Vector3(0,1,0).cross(T).normalize(), W = T.clone().cross(U), rr = (r0 + (r1 - r0)*t)*_R(.82, 1.18)*(s === 0 || s === S ? .75 : 1);
    for(let j=0;j<=R;j++){ const a = j/R*6.283 + t*1.6, g = grain[j%R]*(s === 0 || s === S ? .7 : 1);
      gb.p.push(p[0] + (U.x*Math.cos(a) + W.x*Math.sin(a))*rr, p[1] + (U.y*Math.cos(a) + W.y*Math.sin(a))*rr, p[2] + (U.z*Math.cos(a) + W.z*Math.sin(a))*rr); gb.c.push(.66*g, .6*g, .5*g); } }
  for(let s=0;s<S;s++) for(let j=0;j<R;j++){ const a = base + s*(R+1) + j, b = a + R + 1; gb.i.push(a, a+1, b, a+1, b+1, b); }
  for(const [e, dir] of [[0, -1], [S, 1]]){ const c = gb.p.length/3; gb.p.push(...pts[e]); gb.c.push(.42,.34,.24); const ring = base + e*(R+1);
    for(let j=0;j<R;j++) dir < 0 ? gb.i.push(c, ring+j+1, ring+j) : gb.i.push(c, ring+j, ring+j+1); } }
function makeDrift(){ const gb = _GB(), len = _R(1.0,2.4), r = _R(.065,.11), ph = _R(0,6);              // 流木: 曲がった幹と折れた枝
  const at = t => [t*len - len/2, r*.85 + Math.sin(t*5 + ph)*.015, Math.sin(t*3.4 + ph)*len*.07];
  _limb(gb, Array.from({ length: 11 }, (_, i) => at(i/10)), r, r*.55);
  for(let k=0;k<3;k++){ const p = at(_R(.15,.85)), side = Math.random() < .5 ? -1 : 1, L = _R(.18,.5), up = _R(.03,.2);
    _limb(gb, [0,1,2,3].map(i => { const t = i/3; return [p[0] + t*L*.6, p[1] + t*up + Math.sin(t*3)*.02, p[2] + side*t*L*.7]; }), r*.45, r*.14); }
  return _gbDone(gb); }
function makeRock(){ const g = new THREE.IcosahedronGeometry(1, 3), P = g.attributes.position, ph = [_R(0,6), _R(0,6), _R(0,6)], col = [];   // でこぼこの岩
  for(let i=0;i<P.count;i++){ const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const n = 1 + Math.sin(x*3.1 + ph[0])*Math.sin(y*2.7 + ph[1])*.24 + Math.sin(z*4.3 + ph[2] + x*2)*.13 + Math.sin(x*9 + y*7)*Math.sin(z*8 - x*3)*.055;
    P.setXYZ(i, x*n, Math.max(y*n, -.45), z*n);
    const k = .82 + Math.sin(x*7 + z*5 + ph[0])*.09 + Math.sin(y*13 + x*11)*.06 - (y < -.1 ? .14 : 0); col.push(k*.62, k*.6, k*.55); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; }
function makeDuneGrass(){ const gb = _GB(), n = 9;                                                                         // 砂丘の草（ハマヒルガオなど）
  for(let k=0;k<n;k++){ const a = Math.random()*6.283, h = _R(.4,.85), cen = [], hw = [], pp = [], col = [], lean = _R(.2,.5);
    for(let s=0;s<=4;s++){ const t = s/4; cen.push([Math.cos(a)*lean*h*t*t, h*t, Math.sin(a)*lean*h*t*t]); pp.push([-Math.sin(a), Math.cos(a)]); hw.push(.028*(1 - t*.9)); col.push([.5 + .15*t,.58 + .1*t,.26]); }
    _ribbon(gb, cen, hw, pp, col); }
  return _gbDone(gb); }
  const PROPS = { drift: [makeDrift(), makeDrift(), makeDrift()], grass: [makeDuneGrass(), makeDuneGrass(), makeDuneGrass()], shell: [makeShell(0), makeShell(1), makeShell(2)], star: [makeStarfish()], rock: [makeRock(), makeRock(), makeRock()] };
  const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), rockMat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 8 });
  // list: [{ x, y, z, s }] (s は大きさの倍率。岩は半径)
  function scatter(parent, kind, list) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    PROPS[kind].forEach((geo, v, all) => {
      const mine = list.filter((_, i) => i % all.length === v); if (!mine.length) return;
      const mesh = new THREE.InstancedMesh(geo, kind === 'rock' ? rockMat : propMat, mine.length);
      mine.forEach((t, i) => {
        const rock = kind === 'rock';
        q.setFromEuler(new THREE.Euler(rock ? R(-.4, .4) : 0, R(0, 6.28), rock ? R(-.4, .4) : 0));
        m.compose(V(t.x, t.y, t.z), q, V(t.s, t.s * (rock ? .65 : 1), t.s)); mesh.setMatrixAt(i, m);
      });
      mesh.frustumCulled = false; parent.add(mesh);
    });
  }
  // 草の株(レイメイの草を移したもの): 根元から放射状に広がる葉の束。根元は濃く先は明るい黄緑で、ところどころ先が枯れる。風でそよぐ
  const clump = (() => {
    const BLADES = 11, SEGS = 2, pos = [], colr = [], idx = [];
    const dark = new THREE.Color(0x35601c), midc = new THREE.Color(0x66953a), light = new THREE.Color(0xa9cc62), dry = new THREE.Color(0xc2b65a), tmp = new THREE.Color();
    const T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), O = new THREE.Vector3();
    for (let b = 0; b < BLADES; b++) {
      const a = b / BLADES * Math.PI * 2 + Math.random() * .5, len = .45 + Math.random() * .75, lean = .12 + Math.random() * .8 * (b % 3 === 0 ? .35 : 1), w = .034 + Math.random() * .03;
      const rx = Math.cos(a), rz = Math.sin(a), dryTip = Math.random() < .16, hueJ = (Math.random() - .5) * .025, litJ = (Math.random() - .5) * .07;
      S.set(-rz, 0, rx); O.set(rx, 0, rz);
      const pts = [];
      for (let i = 0; i <= SEGS; i++) { const t = i / SEGS; pts.push(V(rx * (lean * len * t * t + .02), len * t * (1 - .3 * t * lean), rz * (lean * len * t * t + .02))); }
      const base = pos.length / 3;
      for (let i = 0; i <= SEGS; i++) {
        const t = i / SEGS, ww = w * (1 - t * .97) * (i === SEGS ? .02 : 1), p = pts[i], q = pts[Math.min(i + 1, SEGS)], r = pts[Math.max(i - 1, 0)];
        T.set(q.x - r.x, q.y - r.y, q.z - r.z); N.crossVectors(T, S).normalize(); if (N.dot(O) < 0) N.negate();
        tmp.copy(dark).lerp(midc, Math.min(1, t * 1.6)).lerp(light, Math.pow(t, 1.6)); if (dryTip) tmp.lerp(dry, Math.pow(t, 2.2) * .8); tmp.offsetHSL(hueJ, 0, litJ);
        for (const k of [-1, 0, 1]) { const m = k === 0 ? 1.08 : 1, lift = k === 0 ? ww * .5 : 0; pos.push(p.x + S.x * ww * k + N.x * lift, p.y + N.y * lift, p.z + S.z * ww * k + N.z * lift); colr.push(tmp.r * m, tmp.g * m, tmp.b * m); }
      }
      for (let i = 0; i < SEGS; i++) { const o = base + i * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); }
    }
    { const n = SEGS * 12, all = idx.slice(); idx.length = 0; for (let b = 0; b < BLADES; b++) { const k = b * 4 % BLADES; idx.push(...all.slice(k * n, k * n + n)); } }   // 前から順に減らしても、全方向の葉が残る並び(遠くの間引き用)
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    geo.setIndex(idx); geo.computeVertexNormals(); geo.userData = { lod: [[16, .64], [40, .37]], reach: 105 };
    const nor = geo.attributes.normal; for (let i = 0; i < nor.count; i++) { const n = V(nor.getX(i), Math.abs(nor.getY(i)) + 1.2, nor.getZ(i)).normalize(); nor.setXYZ(i, n.x, n.y, n.z); }   // 上向きに寄せて、地面の色となじませる
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x111a08 });
    mat.onBeforeCompile = sh => {
      sh.uniforms.wind = sky.material.uniforms.time;
      sh.vertexShader = 'uniform float wind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .27;
        float sw = sin(wind * 1.6 + ph) * .5 + sin(wind * 2.7 + ph * 1.7) * .25, h2 = position.y * position.y;
        transformed.x += sw * .2 * h2; transformed.z += cos(wind * 1.3 + ph) * .11 * h2;`);
    };
    return { geo, mat };
  })();
  function grass(parent, list) {                                            // list: [{ x, y, z, s }]
    const mesh = new THREE.InstancedMesh(clump.geo, clump.mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    list.forEach((t, i) => {
      q.setFromEuler(new THREE.Euler(R(-.08, .08), R(0, 6.28), R(-.08, .08)));
      mesh.setMatrixAt(i, m.compose(V(t.x, t.y - .03, t.z), q, V(t.s, t.s * R(.8, 1.4), t.s)));
      mesh.setColorAt(i, c.setHSL(R(.22, .3), R(.35, .6), R(.82, 1)));
    });
    mesh.frustumCulled = false; mesh.userData.soft = true; parent.add(mesh);   // 草は踏んで通れる
  }
  return { plant, scatter, grass };
})();
