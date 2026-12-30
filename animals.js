// 漁港の猫とウミネコ（カモメ）の体。どちらも頭が +z、足元が y=0
'use strict';
const Animals = (() => {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const hash = (x, y, z) => { const q = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return q - Math.floor(q); };
  const rgb = hex => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
  const fur = (() => {                                                     // 毛並み・羽並みの細かい凹凸
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) { const v = Math.random() < .5 ? 30 : 225; g.strokeStyle = `rgba(${v},${v},${v},.5)`; const x = Math.random() * 128, y = Math.random() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 2 - 1, y + 3 + Math.random() * 5); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
  })();
  const coatMat = new THREE.MeshPhongMaterial({ vertexColors: true, bumpMap: fur, bumpScale: .004, shininess: 8, specular: 0x222222, side: THREE.DoubleSide });
  const solid = (color, shininess) => new THREE.MeshPhongMaterial({ color, shininess: shininess === undefined ? 30 : shininess, side: THREE.DoubleSide });
  function add(parent, geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; }
  const ball = new THREE.SphereGeometry(1, 16, 12);
  function orb(parent, mat, x, y, z, sx, sy, sz) { const m = add(parent, ball, mat, x, y, z); m.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz); return m; }

  // 断面 [z, y, 横半径, 縦半径] をなめらかにつないだ胴体。色は paint(x,y,z) で決める
  function loft(parent, rings, paint, origin) {
    const o = origin || [0, 0, 0], pos = [], col = [], uv = [], idx = [], N = (rings.length - 1) * 5, R = 20;
    const cr = (i, k, t) => { const p = j => rings[Math.max(0, Math.min(rings.length - 1, j))][k]; const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
    for (let n = 0; n <= N; n++) {
      const i = Math.min(rings.length - 2, Math.floor(n / 5)), t = n / 5 - i;
      const z = cr(i, 0, t), y = cr(i, 1, t), rx = Math.max(.001, cr(i, 2, t)), ry = Math.max(.001, cr(i, 3, t));
      for (let j = 0; j <= R; j++) {
        const a = j / R * Math.PI * 2, x = Math.cos(a) * rx, yy = y + Math.sin(a) * ry;
        pos.push(x, yy, z); uv.push(n / N, j / R);
        const c = paint(x + o[0], yy + o[1], z + o[2]), k = .92 + .16 * hash(n, j % R, 1); col.push(c[0] * k, c[1] * k, c[2] * k);
      }
    }
    for (let n = 0; n < N; n++) for (let j = 0; j < R; j++) { const a = n * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return add(parent, g, coatMat);
  }

  // ---------------- 猫 ----------------
  const COATS = {
    kiji: { name: 'キジトラ', paint: (x, y, z) => y < .16 && z > -.14 ? rgb(0xd9ccb4) : Math.sin(z * 95 + Math.sin(y * 40 + x * 30) * 1.6) > .35 ? rgb(0x2f251a) : rgb(0x87704e), eye: 0xa8b23c },
    cha: { name: '茶トラ', paint: (x, y, z) => y < .16 && z > -.14 ? rgb(0xf4ead8) : Math.sin(z * 90 + Math.sin(y * 45 + x * 25) * 1.4) > .4 ? rgb(0xb4641f) : rgb(0xe39a47), eye: 0xd9a320 },
    hachi: { name: 'ハチワレ', paint: (x, y, z) => y < .19 || (z > .27 && Math.abs(x) < .014 + Math.max(0, .37 - y) * .45) ? rgb(0xf3f1ec) : rgb(0x1d1d22), eye: 0x8fbf4a },
    mike: { name: '三毛', paint: (x, y, z) => { if (y < .17 && z > -.14) return rgb(0xf4f0e8); const a = Math.sin(x * 34 + z * 17) + Math.sin(z * 26 - y * 31); return a > .7 ? rgb(0xd8822e) : a < -.6 ? rgb(0x26211e) : rgb(0xf4f0e8); }, eye: 0xc6a52a }
  };
  function cat(kind) {
    const C = COATS[kind], p = C.paint, root = new THREE.Group();
    const upper = new THREE.Group(); upper.position.set(0, .2, -.16); root.add(upper);
    const U = [0, .2, -.16];                                                // upper の原点
    const body = new THREE.Group(); body.position.set(0, -U[1], -U[2]); upper.add(body);
    loft(body, [[-.25, .22, .012, .012], [-.22, .225, .062, .066], [-.14, .225, .086, .092], [-.03, .212, .08, .086], [.08, .22, .084, .096], [.17, .235, .07, .086], [.22, .27, .046, .052]], p);
    loft(body, [[.14, .23, .056, .064], [.2, .275, .048, .054], [.26, .315, .044, .046], [.29, .33, .04, .04]], p);
    const head = new THREE.Group(); head.position.set(0, .335, .285); body.add(head);
    const H = [0, .335, .285];
    loft(head, [[-.052, .012, .008, .008], [-.04, .014, .05, .048], [-.005, .012, .074, .062], [.03, .004, .07, .056], [.052, -.008, .048, .038], [.062, -.014, .02, .018]], p, H);
    const muzzleMat = solid(kind === 'kiji' || kind === 'cha' ? 0xeee3d0 : 0xf4f1ea, 6);
    for (const s of [-1, 1]) orb(head, muzzleMat, s * .014, -.021, .056, .019, .015, .016);
    orb(head, muzzleMat, 0, -.036, .046, .019, .011, .018);
    orb(head, solid(0xd98b8b, 40), 0, -.008, .071, .008, .0055, .005);        // 鼻
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(s * .044, .05, -.006); ear.rotation.set(-.08, s * .25, -s * .28); head.add(ear);
      const ec = p(H[0] + s * .05, H[1] + .08, H[2]);
      add(ear, new THREE.ConeGeometry(.031, .062, 4), solid(new THREE.Color(ec[0], ec[1], ec[2]).getHex(), 6), 0, .022, 0).scale.z = .45;
      add(ear, new THREE.ConeGeometry(.02, .043, 4), solid(0xd99a98, 6), 0, .017, .008).scale.z = .3;
      const eye = new THREE.Group(); eye.position.set(s * .029, .012, .056); eye.rotation.y = s * .3; head.add(eye);
      orb(eye, solid(0x1a1510, 20), 0, 0, -.001, .0165, .0135, .007);
      orb(eye, solid(C.eye, 130), 0, 0, .002, .0138, .0115, .007);
      orb(eye, solid(0x050505, 160), 0, 0, .0085, .0042, .0105, .002);        // 縦長の瞳
      orb(eye, new THREE.MeshBasicMaterial({ color: 0xffffff }), .004, .004, .0105, .0024);
    }
    const wp = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) wp.push(V3(s * .022, -.018 - i * .004, .064), V3(s * (.095 + i * .006), -.006 - i * .014, .045));
    head.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wp), new THREE.LineBasicMaterial({ color: 0xf5f5f0, transparent: true, opacity: .7 })));

    function leg(x, z, rear) {                                              // 太もも→すね→足先
      const g = new THREE.Group(); g.position.set(x, .2, z); root.add(g);
      const w = new THREE.Group(); w.rotation.x = Math.PI / 2; g.add(w);      // loft の z 軸を下向きにする
      const paint = (px, py, pz) => p(x + px, .2 - pz, z + py);
      loft(w, rear ? [[-.035, .0, .012, .012], [0, .0, .04, .056], [.07, -.012, .027, .034], [.13, .022, .018, .02], [.185, .006, .017, .018]]
                   : [[-.03, .0, .012, .012], [0, .0, .032, .04], [.08, .0, .022, .025], [.14, -.002, .018, .019], [.185, -.004, .017, .018]], paint);
      const c = paint(0, 0, .19);
      orb(g, solid(new THREE.Color(c[0], c[1], c[2]).getHex(), 6), 0, -.187, .012, .023, .015, .032);
      return g;
    }
    const legs = [leg(.052, .13), leg(-.052, .13), leg(.06, -.17, true), leg(-.06, -.17, true)];

    const tail = []; let parent = body, at = [0, .25, -.23];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group(); g.position.set(at[0], at[1], at[2]); parent.add(g); tail.push(g); parent = g; at = [0, 0, -.036];
      const r = .022 - i * .0013, c = p(0, .25 + i * .02, -.25 - i * .03), m = solid(new THREE.Color(c[0], c[1], c[2]).getHex(), 6);
      const seg = add(g, new THREE.CylinderGeometry(r, r * .93, .04, 10), m, 0, 0, -.018); seg.rotation.x = Math.PI / 2;
      orb(g, m, 0, 0, -.036, r * .95);
    }

    function pose(mode, t, phase) {                                         // mode: walk / stand / sit / eat
      const sit = mode === 'sit', eat = mode === 'eat', walk = mode === 'walk';
      upper.position.y = sit ? .1 : .2; upper.rotation.x = sit ? -.62 : eat ? .2 : 0;
      head.rotation.set(sit ? .6 : eat ? .55 + Math.sin(t * 9) * .12 : Math.sin(t * .7) * .06, eat ? Math.sin(t * 4) * .15 : walk ? 0 : Math.sin(t * .45 + phase) * .45, 0);
      head.position.y = eat ? .265 : .335; head.position.z = eat ? .3 : .285;
      legs.forEach((g, i) => {
        const front = i < 2, s = i % 2 ? -1 : 1;
        g.rotation.x = walk ? Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * .45 : 0;
        g.position.set(s * (front ? .052 : .06), .2, front ? .13 : -.17); g.scale.y = 1;
        if (sit) { if (front) { g.position.set(s * .045, .27, .1); g.scale.y = 1.34; } else { g.position.set(s * .075, .065, -.17); g.rotation.x = -1.45; } }
      });
      tail.forEach((g, i) => {
        if (sit) g.rotation.set(i === 0 ? -.05 : 0, i < 2 ? .15 : .34, 0);
        else g.rotation.set(i === 0 ? .75 : i < 5 ? .12 : -.12, Math.sin(t * 2 + i * .55 + phase) * .09, 0);
      });
      if (sit) tail[0].position.set(0, .2, -.22); else tail[0].position.set(0, .25, -.23);
    }
    pose('stand', 0, 0);
    return { g: root, pose, name: C.name };
  }

  // ---------------- ウミネコ ----------------
  const WHITE = rgb(0xf5f5f1), GREY = rgb(0x5d6670), BLACK = rgb(0x17181b);
  const gullPaint = (x, y, z) => y > .222 && z < .07 && z > -.17 ? GREY : z < -.245 && z > -.29 ? BLACK : WHITE;
  function wingShape(side) {                                                // 広げた翼: 肩から先端へ。先は黒く白い斑
    const pos = [], col = [], idx = [], N = 16;
    for (let i = 0; i <= N; i++) {
      const u = i / N, x = side * u * .6;
      const lead = .075 + Math.sin(Math.min(1, u * 2) * Math.PI / 2) * .03 - Math.max(0, u - .45) * .3;
      const trail = -.1 + Math.max(0, u - .5) * .02 - Math.pow(u, 3) * .03;
      const y = Math.sin(u * Math.PI) * .03;
      const back = u > .96 ? WHITE : u > .72 ? BLACK : GREY;
      pos.push(x, y, lead, x, y + .006, (lead + trail) / 2, x, y - .004, Math.min(trail, lead - .006));
      for (const c of [back, back, u < .7 ? WHITE : BLACK]) col.push(c[0], c[1], c[2]);
    }
    for (let i = 0; i < N; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const wingMat = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 12 });
  function gull() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    loft(body, [[-.2, .2, .008, .006], [-.14, .198, .042, .035], [-.06, .196, .068, .066], [.03, .202, .072, .074], [.095, .218, .054, .058], [.13, .246, .032, .038]], gullPaint);
    const head = new THREE.Group(); head.position.set(0, .292, .142); body.add(head);
    loft(body, [[.07, .22, .044, .048], [.11, .255, .032, .034], [.138, .29, .028, .028]], () => WHITE);
    loft(head, [[-.042, .0, .006, .006], [-.028, .002, .033, .033], [0, .004, .042, .04], [.028, .0, .033, .03], [.046, -.004, .016, .015]], () => WHITE);
    const yellow = solid(0xf0c01c, 60);
    const bill = add(head, new THREE.CylinderGeometry(.006, .014, .06, 10), yellow, 0, -.008, .068); bill.rotation.x = Math.PI / 2;
    add(head, new THREE.CylinderGeometry(.0075, .008, .01, 10), solid(0x151515, 40), 0, -.008, .092).rotation.x = Math.PI / 2;   // くちばし先の黒帯
    add(head, new THREE.CylinderGeometry(.003, .0072, .014, 10), solid(0xd8362a, 60), 0, -.009, .103).rotation.x = Math.PI / 2;  // 赤い先端
    for (const s of [-1, 1]) {
      orb(head, solid(0xc8342c, 60), s * .0345, .011, .016, .006, .0095, .0095);
      orb(head, solid(0xf2dc6a, 100), s * .037, .011, .016, .006, .0076, .0076);
      orb(head, solid(0x060606, 160), s * .041, .011, .017, .0034, .0042, .0042);
    }
    // たたんだ翼
    const folded = new THREE.Group(); body.add(folded);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * .058; g.rotation.y = s * .06; folded.add(g);
      loft(g, [[-.3, .222, .002, .004], [-.22, .222, .007, .016], [-.13, .22, .016, .032], [-.04, .216, .022, .048], [.04, .222, .018, .044], [.085, .23, .004, .012]], (x, y, z) => z < -.215 ? (z < -.285 ? WHITE : BLACK) : GREY);
    }
    // 尾羽
    loft(body, [[-.29, .198, .046, .004], [-.24, .2, .038, .007], [-.17, .2, .03, .018]], gullPaint);
    const wings = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * .05, .235, .01); add(w, wingShape(s), wingMat); body.add(w); return w; });
    const legs = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .032, .14, -.01); root.add(g);
      add(g, new THREE.CylinderGeometry(.006, .0055, .14, 8), yellow, 0, -.07, 0);
      const f = new THREE.BufferGeometry(); f.setFromPoints([V3(0, 0, -.008), V3(-.03, 0, .052), V3(0, 0, .042), V3(0, 0, -.008), V3(0, 0, .042), V3(.03, 0, .052)]); f.computeVertexNormals();
      add(g, f, yellow, 0, -.137, 0);
      return g;
    });
    function setFlying(on) { wings.forEach(w => { w.visible = on; }); folded.visible = !on; legs.forEach(l => { l.rotation.x = on ? 1.35 : 0; }); }
    function pose(mode, t, phase) {                                         // mode: stand / walk / eat / fly
      setFlying(mode === 'fly');
      const eat = mode === 'eat', walk = mode === 'walk';
      body.rotation.x = eat ? .42 : 0; body.position.y = eat ? -.008 : walk ? Math.abs(Math.sin(phase)) * .008 : 0; body.position.z = 0;
      head.rotation.set(eat ? .35 + Math.max(0, Math.sin(t * 11)) * .5 : 0, mode === 'stand' ? Math.sin(t * .8 + phase) * .7 : 0, 0);
      head.position.y = eat ? .265 : .292; head.position.z = .142 + (walk ? Math.sin(phase * 2) * .012 : 0) + (eat ? .025 : 0);
      if (walk) legs.forEach((l, i) => { l.rotation.x = Math.sin(phase + i * Math.PI) * .5; });
      if (mode === 'fly') wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(t * 9 + phase) * .55; });
    }
    setFlying(true);
    return { g: root, wings, pose, name: 'カモメ' };
  }
  // ---------------- ウ（鵜） ----------------
  function cormorant() {
    const INK = rgb(0x14171b), SHEEN = rgb(0x222b30), FACE = rgb(0xe4b62a), CHEEK = rgb(0xdcdcd4);
    const coat = (x, y, z) => y > .24 && z < .06 ? SHEEN : INK;
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    loft(body, [[-.23, .17, .008, .008], [-.17, .18, .045, .042], [-.08, .2, .072, .074], [.02, .22, .074, .082], [.09, .245, .052, .062], [.12, .28, .03, .036]], coat);
    const neck = new THREE.CatmullRomCurve3([V3(0, .235, .07), V3(0, .31, .128), V3(0, .375, .118), V3(0, .43, .143)]);   // S字の長い首
    add(body, new THREE.TubeGeometry(neck, 24, .026, 12), solid(0x14171b, 14));
    const head = new THREE.Group(); head.position.set(0, .43, .145); body.add(head);
    loft(head, [[-.034, .0, .006, .006], [-.018, .004, .025, .025], [.008, .004, .029, .028], [.032, -.001, .02, .019], [.048, -.004, .01, .01]],
      (x, y, z) => z > .004 && y < .428 ? (y < .414 ? CHEEK : FACE) : INK, [0, .43, .145]);
    const horn = solid(0x8d8a72, 60);
    add(head, new THREE.CylinderGeometry(.0055, .0085, .085, 10), horn, 0, -.006, .085).rotation.x = Math.PI / 2;
    const hook = add(head, new THREE.ConeGeometry(.0062, .022, 8), horn, 0, -.012, .13); hook.rotation.x = Math.PI * .72;   // 先がかぎ形
    add(head, new THREE.CylinderGeometry(.004, .007, .075, 8), solid(0xd9b13a, 40), 0, -.015, .078).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { orb(head, solid(0x2fae86, 120), s * .0255, .008, .012, .005, .0062, .0062); orb(head, solid(0x050505, 160), s * .029, .008, .013, .003, .0036, .0036); }
    const folded = new THREE.Group(); body.add(folded);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * .06; g.rotation.y = s * .07; folded.add(g);
      loft(g, [[-.26, .19, .002, .004], [-.18, .2, .008, .02], [-.09, .21, .016, .04], [0, .225, .02, .052], [.07, .245, .012, .026], [.095, .255, .004, .01]], () => SHEEN);
    }
    loft(body, [[-.34, .13, .034, .004], [-.26, .158, .03, .007], [-.19, .175, .026, .018]], () => INK);                  // 長いくさび形の尾
    const wings = [-1, 1].map(s => {
      const w = new THREE.Group(); w.position.set(s * .05, .26, .01); body.add(w);
      const geo = wingShape(s), C = geo.attributes.color;
      for (let i = 0; i < C.count; i++) { const c = i % 3 === 0 ? SHEEN : INK; C.setXYZ(i, c[0], c[1], c[2]); }
      add(w, geo, wingMat); return w;
    });
    const skin = solid(0x1c1c1c, 40);
    const legs = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .034, .13, -.005); root.add(g);
      add(g, new THREE.CylinderGeometry(.014, .008, .17, 8), skin, 0, -.045, 0);             // 上の端は腹の中まで
      const f = new THREE.BufferGeometry(); f.setFromPoints([V3(0, 0, -.01), V3(-.042, 0, .066), V3(0, 0, .072), V3(0, 0, -.01), V3(0, 0, .072), V3(.042, 0, .066)]); f.computeVertexNormals();
      add(g, f, skin, 0, -.127, 0);
      return g;
    });
    function pose(mode, t, phase) {                                         // mode: stand / walk / eat / fly
      const fly = mode === 'fly', eat = mode === 'eat', walk = mode === 'walk';
      const dry = mode === 'stand' && Math.sin(t * .25 + phase) > .55;        // 羽を広げて乾かす
      wings.forEach((w, i) => {
        const s = i ? 1 : -1; w.visible = fly || dry;
        w.rotation.set(0, 0, fly ? s * Math.sin(t * 9 + phase) * .55 : s * (-.12 + Math.sin(t * 2) * .05));
        w.scale.set(dry ? .8 : 1, 1, 1);
      });
      folded.visible = !fly && !dry; legs.forEach(l => { l.rotation.x = fly ? 1.35 : 0; });
      body.rotation.x = eat ? .3 : fly ? 0 : -.3; body.position.y = fly ? 0 : eat ? -.02 : -.004; body.position.z = 0;
      head.rotation.set(eat ? -.5 + Math.max(0, Math.sin(t * 8)) * .4 : fly ? 0 : .3, mode === 'stand' ? Math.sin(t * .6 + phase) * .6 : 0, 0);
      if (walk) legs.forEach((l, i) => { l.rotation.x = Math.sin(phase + i * Math.PI) * .5; });
    }
    pose('fly', 0, 0);
    return { g: root, wings, pose, name: 'ウ' };
  }
  return { cat, gull, cormorant };
})();
