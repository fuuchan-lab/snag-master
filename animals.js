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

  // ときどき、すばやく向きを変える(-1〜1)。period 秒ごとに次の向きを選ぶ
  function glance(t, seed, period) {
    const k = Math.floor(t / period), u = Math.min(1, (t / period - k) * period / .28), e = u * u * (3 - 2 * u);
    const a = hash(k - 1, seed, 7) * 2 - 1, b = hash(k, seed, 7) * 2 - 1; return a + (b - a) * e;
  }
  const during = (t, period, from, len) => { const u = ((t % period) + period) % period; return u > from && u < from + len; };   // period 秒ごとの、ある間だけ

  // 断面 [z, y, 横半径, 縦半径] をなめらかにつないだ胴体。色は paint(x,y,z) で決める
  function loft(parent, rings, paint, origin, mat) {
    const o = origin || [0, 0, 0], pos = [], col = [], uv = [], idx = [], N = (rings.length - 1) * 8, R = 32;
    const cr = (i, k, t) => { const p = j => rings[Math.max(0, Math.min(rings.length - 1, j))][k]; const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
    for (let n = 0; n <= N; n++) {
      const i = Math.min(rings.length - 2, Math.floor(n / 8)), t = n / 8 - i;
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
    return add(parent, g, mat || coatMat);
  }

  // 頭の動きについていく首。胴側の a から頭側の c まで(b は曲がり具合)、毎回形を作り直す
  function neckTube(parent, paint, mat, ra, rc) {
    const N = 12, R = 20, pos = new Float32Array((N + 1) * (R + 1) * 3), idx = [];
    for (let n = 0; n < N; n++) for (let j = 0; j < R; j++) { const a = n * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos, 3), uv = [];
    for (let n = 0; n <= N; n++) for (let j = 0; j <= R; j++) uv.push(n / N * .4, j / R);
    g.setAttribute('position', P); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    add(parent, g, mat).frustumCulled = false;
    let painted = false;
    const X = V3(1, 0, 0), t = V3(0, 0, 0), side = V3(0, 0, 0), up = V3(0, 0, 0), p = V3(0, 0, 0);
    return (a, b, c) => {
      const col = [];
      for (let n = 0; n <= N; n++) {
        const u = n / N, v = 1 - u, r = ra + (rc - ra) * u * u * (3 - 2 * u);
        p.set(0, 0, 0).addScaledVector(a, v * v).addScaledVector(b, 2 * u * v).addScaledVector(c, u * u);
        t.subVectors(b, a).multiplyScalar(v).addScaledVector(side.subVectors(c, b), u).normalize();
        side.copy(X).addScaledVector(t, -t.x).normalize(); up.crossVectors(t, side);
        for (let j = 0; j <= R; j++) {
          const g2 = j / R * Math.PI * 2, x = Math.cos(g2) * r, y = Math.sin(g2) * r, i = (n * (R + 1) + j) * 3;
          pos[i] = p.x + side.x * x + up.x * y; pos[i + 1] = p.y + side.y * x + up.y * y; pos[i + 2] = p.z + side.z * x + up.z * y;
          if (!painted) { const k = paint(pos[i], pos[i + 1], pos[i + 2]), h = .92 + .16 * hash(n, j % R, 1); col.push(k[0] * h, k[1] * h, k[2] * h); }
        }
      }
      if (!painted) { painted = true; g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
      P.needsUpdate = true; g.computeVertexNormals();
    };
  }
  // 鳥の羽は、毛皮より凹凸を弱くしてなめらかに
  const plume = new THREE.MeshPhongMaterial({ vertexColors: true, bumpMap: fur, bumpScale: .0012, shininess: 14, specular: 0x2a2a2a, side: THREE.DoubleSide });

  // ---------------- 猫 ----------------
  const COATS = {
    ame: { name: 'アメショー', round: true, paint: (x, y, z) => {
      const L = rgb(0xd6d3cb), M = rgb(0x9d998f), D = rgb(0x2b2825);
      if (z < -.245) return z < -.43 || Math.sin(z * 150) > .1 ? D : M;                  // しっぽ: 輪模様と黒い先
      if (z > .24 && y > .28) {                                                        // 顔
        if (y > .352) return Math.abs(Math.sin(x * 150 + .2)) > .8 ? D : M;            // ひたいの M
        if (Math.abs(x) > .042 && Math.abs(Math.sin(y * 190 - Math.abs(x) * 60)) > .86) return D;   // ほおの線
        return y < .322 || Math.abs(x) < .03 ? L : M;
      }
      if (y < .19) return y > .025 && Math.sin(y * 135 + z * 20) > .6 ? D : L;           // 足のしま
      if (y < .2 && z > -.14) return L;
      if (z > .17 && y < .3) return Math.sin(y * 120) > .75 ? D : L;                    // 胸
      const w = Math.sin(z * 62 + 2.7 * Math.sin(y * 36 + z * 22) + Math.abs(x) * 10);    // 渦巻き
      return w > .35 || (Math.abs(x) < .012 && y > .29) ? D : y < .225 ? L : M;
    }, eye: 0xd98c1f },
    kiji: { name: 'キジトラ', paint: (x, y, z) => y < .19 ? (y > .025 && Math.sin(y * 135 + z * 20) > .55 ? rgb(0x2a2118) : rgb(0xa08a66)) : y < .2 && z > -.14 ? rgb(0xb9a684)
      : Math.abs(x) < .014 && z < .2 ? rgb(0x241c13) : Math.sin(z * 100 + Math.sin(y * 42 + x * 34) * 1.7) > .3 ? rgb(0x2f251a) : rgb(0x87704e), eye: 0xa8b23c },
    kuro: { name: '黒', black: true, paint: (x, y, z) => hash(Math.round(x * 90), Math.round(y * 90), Math.round(z * 90)) > .7 ? rgb(0x232124) : rgb(0x171619), eye: 0xb9c65a },
    cha: { name: '茶トラ', paint: (x, y, z) => y < .16 && z > -.14 ? rgb(0xf4ead8) : Math.sin(z * 90 + Math.sin(y * 45 + x * 25) * 1.4) > .4 ? rgb(0xb4641f) : rgb(0xe39a47), eye: 0xd9a320 },
    hachi: { name: 'ハチワレ', paint: (x, y, z) => y < .19 || (z > .27 && Math.abs(x) < .014 + Math.max(0, .37 - y) * .45) ? rgb(0xf3f1ec) : rgb(0x1d1d22), eye: 0x8fbf4a },
    mike: { name: '三毛', paint: (x, y, z) => {
      const W = rgb(0xf5f2ea), O = rgb(0xd2843a), B = Math.sin(z * 150 + y * 90 + x * 60) > .2 ? rgb(0x2e2620) : rgb(0x6d5a44);   // 茶黒はしま混じり
      if (z < -.245) return Math.sin(z * 75) > .45 ? O : Math.sin(z * 75) < -.35 || z < -.5 ? B : W;          // しっぽ
      if (z > .24 && y > .28) {                                                        // 顔: 耳と目のまわり
        if (y > .338 + .008 * Math.sin(x * 120) && Math.abs(x) > .006) return x > 0 ? O : (y > .372 ? O : B);
        return W;
      }
      const wy = y + .014 * Math.sin(z * 58 + x * 33), wz = z + .012 * Math.sin(y * 75 + x * 41);
      if (y < .19) return W;
      if (wz < -.035 && wy > .222) return Math.sin(wz * 58 + wy * 34 + x * 30) > .05 ? O : B;       // 腰から背の大きなぶち
      if (Math.abs(wz - .025) < .024 && wy > .2) return wy > .28 ? O : B;
      if (Math.hypot(wz - .13, wy - .295) < .036) return O;
      return W;
    }, eye: 0xc6912a }
  };
  function cat(kind) {
    const C = COATS[kind], p = C.paint, root = new THREE.Group();
    const upper = new THREE.Group(); upper.position.set(0, .2, -.16); root.add(upper);
    const U = [0, .2, -.16];                                                // upper の原点
    const body = new THREE.Group(); body.position.set(0, -U[1], -U[2]); upper.add(body);
    loft(body, [[-.252, .232, .012, .012], [-.222, .228, .06, .066], [-.14, .224, .087, .095], [-.03, .216, .083, .092], [.08, .22, .085, .099], [.17, .236, .073, .09], [.222, .258, .046, .058], [.238, .266, .003, .003]], p);
    const hair = (x, y, z) => { const c = p(x, y, z); return solid(new THREE.Color(c[0], c[1], c[2]).getHex(), 6); };
    for (const s of [-1, 1]) { orb(body, hair(s * .07, .2, -.16), s * .044, .208, -.165, .037, .06, .066); orb(body, hair(s * .06, .21, .11), s * .038, .218, .115, .034, .052, .046); }   // ももと肩
    const neck = neckTube(body, p, coatMat, .074, .055), NA = V3(0, .238, .15), NB = V3(0, 0, 0), NC = V3(0, 0, 0);
    const head = new THREE.Group(); head.position.set(0, .335, .285); head.scale.setScalar(1.18); body.add(head);
    const H = [0, .335, .285];
    loft(head, [[-.052, .012, .008, .008], [-.04, .014, .056, .049], [-.008, .01, .083, .063], [.028, .0, .08, .056], [.05, -.01, .057, .039], [.062, -.014, .02, .018]], p, H);
    const muzzleMat = solid(C.black ? 0x1b1a1d : kind === 'kiji' || kind === 'cha' ? 0xeee3d0 : 0xf4f1ea, 6);
    for (const s of [-1, 1]) orb(head, muzzleMat, s * .014, -.021, .056, .019, .015, .016);
    orb(head, muzzleMat, 0, -.036, .046, .019, .011, .018);
    orb(head, solid(C.black ? 0x2c2326 : 0xd98b8b, 40), 0, -.008, .071, .008, .0055, .005);   // 鼻
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(s * .044, .05, -.006); ear.rotation.set(-.08, s * .25, -s * .28); head.add(ear);
      const ec = p(H[0] + s * .05, H[1] + .08, H[2]);
      add(ear, new THREE.ConeGeometry(.033, .057, 14), solid(new THREE.Color(ec[0], ec[1], ec[2]).getHex(), 6), 0, .022, 0).scale.z = .42;
      add(ear, new THREE.ConeGeometry(.022, .04, 14), solid(C.black ? 0x3a2a2c : 0xc99290, 4), 0, .018, .007).scale.z = .3;
      const eye = new THREE.Group(); eye.position.set(s * .028, .011, .0565); eye.rotation.set(0, s * .34, s * .14); eye.scale.set(.86, .9, .86); head.add(eye);
      orb(eye, solid(0x1a1510, 20), 0, 0, -.001, .0165, .0135, .007);
      orb(eye, solid(C.eye, 130), 0, 0, .002, .0138, .0115, .007);
      orb(eye, solid(0x050505, 160), 0, 0, .0085, C.round ? .0068 : .0042, C.round ? .009 : .0105, .002);   // 瞳
      orb(eye, new THREE.MeshBasicMaterial({ color: 0xffffff }), .004, .004, .0105, .0017);
    }
    const eyes = head.children.filter(o => o.isGroup && o.position.z > .05), ears = head.children.filter(o => o.isGroup && o.position.y > .04);
    for (const s of [-1, 1]) orb(head, muzzleMat, s * .028, -.026, .036, .022, .017, .02);        // ほおのふくらみ
    const wp = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) wp.push(V3(s * .022, -.018 - i * .004, .064), V3(s * (.095 + i * .006), -.006 - i * .014, .045));
    head.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wp), new THREE.LineBasicMaterial({ color: C.black ? 0x9a9a9a : 0xf5f5f0, transparent: true, opacity: .7 })));

    function leg(x, z, rear) {                                              // 太もも → ひざ(かかと) → すね → 指のある足先
      const g = new THREE.Group(); g.position.set(x, .2, z); root.add(g);
      const paint = (ox, oy) => (px, py, pz) => p(x + px + ox, oy - pz, z + py);
      const limbPart = (parent, rings, col) => { const w = new THREE.Group(); w.rotation.x = Math.PI / 2; parent.add(w); loft(w, rings, col); };
      limbPart(g, rear ? [[-.04, 0, .012, .012], [0, 0, .047, .067], [.05, -.008, .036, .049], [.1, .014, .025, .03], [.114, .016, .007, .007]]
                       : [[-.034, 0, .012, .012], [0, 0, .04, .05], [.055, 0, .031, .036], [.1, 0, .025, .027], [.114, 0, .007, .007]], paint(0, .2));
      const knee = new THREE.Group(); knee.position.set(0, -.1, rear ? .014 : 0); g.add(knee);
      limbPart(knee, rear ? [[-.012, 0, .008, .008], [0, 0, .025, .029], [.04, -.012, .022, .024], [.085, -.008, .022, .023], [.092, -.006, .009, .009]]
                          : [[-.012, 0, .008, .008], [0, 0, .025, .026], [.045, -.002, .023, .024], [.085, -.004, .023, .024], [.092, -.004, .009, .009]], paint(0, .1));
      const c = paint(0, .02)(0, 0, 0), m = solid(new THREE.Color(c[0], c[1], c[2]).getHex(), 6);
      orb(knee, m, 0, -.086, .01, .026, .016, .033);
      for (const k of [-1.5, -.5, .5, 1.5]) orb(knee, m, k * .011, -.092, .037 - Math.abs(k) * .004, .0075, .0095, .011);   // 指
      g.userData.knee = knee; return g;
    }
    const legs = [leg(.052, .13), leg(-.052, .13), leg(.06, -.17, true), leg(-.06, -.17, true)];

    const haunch = new THREE.Group(); root.add(haunch);
    for (const s of [-1, 1]) {
      const hp = (x, y, z) => p(x + s * .068, y, z - .15);
      const thigh = new THREE.Group(); thigh.position.set(s * .068, 0, -.15); haunch.add(thigh);
      loft(thigh, [[-.085, .045, .006, .006], [-.055, .06, .036, .052], [0, .072, .047, .07], [.05, .058, .036, .052], [.088, .03, .016, .022]], hp);
      const c = p(s * .08, .02, -.05), m = solid(new THREE.Color(c[0], c[1], c[2]).getHex(), 6);
      orb(haunch, m, s * .085, .017, -.055, .024, .017, .045);
      for (const k of [-1, 0, 1]) orb(haunch, m, s * .085 + k * .012, .011, -.014, .008, .01, .012);
    }
    const tail = []; let parent = body, at = [0, .25, -.23];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group(); g.position.set(at[0], at[1], at[2]); parent.add(g); tail.push(g); parent = g; at = [0, 0, -.036];
      const r = .029 - i * .0011, c = p(0, .25 + i * .02, -.25 - i * .03), m = solid(new THREE.Color(c[0], c[1], c[2]).getHex(), 6);
      const seg = add(g, new THREE.CylinderGeometry(r, r * .93, .04, 10), m, 0, 0, -.018); seg.rotation.x = Math.PI / 2;
      orb(g, m, 0, 0, -.036, r * .95);
    }

    const wrap = new THREE.Group(); root.add(wrap);
    const wrapTail = neckTube(wrap, (x, y, z) => p(0, .3, -.25 - (z + .22) / .39 * .27), coatMat, .032, .021), WA = V3(0, .07, -.22), WB = V3(-.26, .012, -.04), WC = V3(.035, .024, .175);
    const tipFur = p(0, .3, -.52), tipBall = add(wrap, ball, solid(new THREE.Color(tipFur[0], tipFur[1], tipFur[2]).getHex(), 6)); tipBall.scale.setScalar(.022);
    function pose(mode, t, phase) {                                         // mode: walk / stand / sit / eat
      const sit = mode === 'sit', eat = mode === 'eat', walk = mode === 'walk';
      const groom = sit && during(t + phase * 3, 13, 0, 3.4), lick = Math.sin(t * 8);
      const breathe = Math.sin(t * 2.4 + phase) * .008;
      // 座っている猫が、ときどき立って前足を前へ伸ばす(伸び)
      const su = ((t + phase * 7) % 23 + 23) % 23, sk = x => x * x * (3 - 2 * x);
      const st = sit && !groom && su > 5 && su < 8.2 ? sk(Math.min(1, (su - 5) / .7, (8.2 - su) / .7)) : 0;
      upper.position.y = (sit ? .1 : .2) + (walk ? Math.abs(Math.sin(phase)) * .008 : 0); upper.rotation.set(sit ? -.62 : eat ? .2 : 0, walk ? Math.sin(phase) * .05 : 0, walk ? Math.sin(phase) * .025 : 0);
      body.scale.set(1 + breathe, 1 + breathe, 1);
      const look = glance(t, phase, 2.7), tilt = glance(t, phase + 3, 4.1);
      if (groom) head.rotation.set(1.05 + lick * .14, .3, .2);
      else head.rotation.set(sit ? .6 + tilt * .1 : eat ? .55 + Math.sin(t * 9) * .12 : walk ? Math.sin(phase * 2) * .04 : tilt * .12, eat ? Math.sin(t * 4) * .15 : walk ? look * .12 : look * .75, eat || walk ? 0 : tilt * .12);
      haunch.visible = sit && !st;
      if (st) {                                                             // 胸を地面へ近づけ、腰は高く
        const mix = (a, b) => a + (b - a) * st;
        upper.position.y = mix(.1, .2); upper.rotation.x = mix(-.62, .44);
        head.rotation.set(mix(head.rotation.x, -.3), head.rotation.y * (1 - st), head.rotation.z * (1 - st));
      }
      head.position.y = eat ? .228 : .335; head.position.z = eat ? .305 : .285;
      if (walk) { head.position.y = .305; head.position.z = .305; }           // 歩く時は頭を低めに前へ
      if (sit && !groom) { head.position.y = .318; head.position.z = .268; }
      if (st) { head.position.y += (.325 - head.position.y) * st; head.position.z += (.3 - head.position.z) * st; }
      NC.set(0, -.008, -.022).multiplyScalar(head.scale.x).applyEuler(head.rotation).add(head.position);
      NB.set((NA.x + NC.x) / 2, (NA.y + NC.y) / 2 + (eat ? .035 : .006), (NA.z + NC.z) / 2 + (eat ? .012 : -.008)); neck(NA, NB, NC);
      const blink = during(t + phase, 3.7, 0, .13) || (groom && lick > 0) || st > .6;
      eyes.forEach(e => { e.scale.y = blink ? .1 : 1; });
      ears.forEach((e, i) => { const s = i ? 1 : -1, twitch = during(t + phase + i * 1.9, 5.3, 0, .22) ? Math.sin(t * 40) * .28 : 0; e.rotation.set(-.08, s * .25 + twitch, -s * .28); });
      legs.forEach((g, i) => {
        const front = i < 2, s = i % 2 ? -1 : 1, knee = g.userData.knee;
        const u = phase + [Math.PI / 2, Math.PI * 1.5, 0, Math.PI][i];          // 後ろ左 → 前左 → 後ろ右 → 前右 の順に出す
        g.rotation.x = walk ? Math.sin(u) * (front ? .38 : .42) : 0;
        knee.rotation.x = walk ? Math.max(0, -Math.cos(u)) * (front ? .85 : .65) : 0;   // 前へ振り出す時に曲げる
        g.position.set(s * (front ? .052 : .06), .2, front ? .13 : -.17); g.scale.y = 1;
        g.visible = !(sit && !front);
        if (sit && front) { g.position.set(s * .042, .265, .105); g.scale.y = 1.32; }
        if (st) {
          g.visible = true;
          const mix = (a, b) => a + (b - a) * st;
          if (front) { g.position.set(s * .052, mix(.265, .085), mix(.105, .14)); g.rotation.x = mix(0, -1.22); g.scale.y = mix(1.32, 1.05); }
          else { g.position.set(s * .066, .2, -.17); g.rotation.x = 0; }
        }
        if (groom && i === 0) { g.rotation.x = -.95; g.scale.y = 1.15; knee.rotation.x = -1.2 + lick * .1; }   // 前足をなめる
      });
      tail.forEach((g, i) => {
        const tip = i > 5 ? glance(t * 1.6, phase + 9, 1.2) * .28 : 0;
        if (st) g.rotation.set(i === 0 ? .9 : .14, tip, 0);
        else if (sit) g.rotation.set(i === 0 ? -.05 : 0, (i < 2 ? .15 : .34) + tip, 0);
        else if (walk && kind === 'mike') g.rotation.set(i === 0 ? -.6 : i < 6 ? -.07 : .22, Math.sin(t * 3.2 + i * .55 + phase) * .06 + tip, 0);
        else g.rotation.set(i === 0 ? (walk ? 1.15 : .75) : i < 5 ? .12 : -.12, Math.sin(t * (walk ? 3.2 : 1.6) + i * .55 + phase) * (walk ? .07 : .12) + tip, 0);
      });
      const curled = sit && !st;                                            // 座ると、しっぽは地面に沿って前足へ巻く
      wrap.visible = curled; tail[0].visible = !curled;
      if (curled) { wrapTail(WA, WB, WC.set(.035 + Math.max(0, Math.sin(t * .9 + phase)) * glance(t * 1.4, phase + 9, 1.2) * .02, .024, .175)); tipBall.position.copy(WC); }
      if (sit && !st) tail[0].position.set(0, .2, -.22); else tail[0].position.set(0, .25, -.23);
    }
    pose('stand', 0, 0);
    return { g: root, pose, name: C.name };
  }

  // ---------------- ウミネコ ----------------
  const WHITE = rgb(0xf7f7f4), GREY = rgb(0xaab2ba), BLACK = rgb(0x1c1d20), SMUDGE = rgb(0x6d7076);
  const gullPaint = (x, y, z) => y > .234 && z < .065 && z > -.15 ? GREY : WHITE;
  function wingShape(side, from, to, paintOf) {                             // 広げた翼の from〜to の部分(0:肩 1:先端)。原点は from の位置
    const pos = [], col = [], idx = [], N = 22;
    for (let i = 0; i <= N; i++) {
      const u = from + (to - from) * i / N, x = side * (u - from) * .6;
      const lead = .075 + Math.sin(Math.min(1, u * 2) * Math.PI / 2) * .03 - Math.max(0, u - .45) * .3;
      let trail = -.1 + Math.max(0, u - .5) * .02 - Math.pow(u, 3) * .03;
      const notch = Math.abs(Math.sin(u * (u > .6 ? 52 : 90)));
      trail += u > .6 ? -(notch - .55) * .05 * (u - .6) / .4 - (u - .6) * .05 : (notch - .5) * .012;    // 後ろのふちの羽の重なり
      const y = Math.sin(u * Math.PI) * .03 - Math.sin(from * Math.PI) * .03;
      const c = paintOf(u), mid = (lead + trail) / 2;
      pos.push(x, y, lead, x, y + .007, mid, x, y - .004, Math.min(trail, lead - .006));
      col.push(...c[0], ...c[0], ...c[1]);
    }
    for (let i = 0; i < N; i++) { const a = i * 3, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // 肩の向き(w.rotation.z)を外から変えると、手首から先がついて曲がる
  function makeWing(body, side, y, paintOf) {
    const w = new THREE.Group(); w.position.set(side * .05, y, .01); body.add(w);
    const inner = add(w, wingShape(side, 0, .46, paintOf), wingMat);
    const hand = new THREE.Group(); hand.position.set(side * .276, Math.sin(.46 * Math.PI) * .03, 0); w.add(hand);
    add(hand, wingShape(side, .46, 1, paintOf), wingMat);
    inner.onBeforeRender = () => { hand.rotation.z = w.rotation.z * .75; };
    return w;
  }
  const solidVC = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 45, specular: 0x333333 });
  const wingMat = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 12 });
  function gull() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    loft(body, [[-.2, .2, .008, .006], [-.14, .2, .044, .037], [-.06, .197, .071, .067], [.02, .2, .08, .08], [.08, .212, .069, .076], [.122, .232, .046, .052], [.14, .236, .026, .03], [.148, .237, .002, .002]], gullPaint, null, plume);
    const head = new THREE.Group(); head.position.set(0, .292, .142); body.add(head);
    const neck = neckTube(body, () => WHITE, plume, .058, .037), NA = V3(0, .222, .072), NB = V3(0, 0, 0), NC = V3(0, 0, 0);
    // 丸い頭。目の後ろに、冬羽の黒っぽい斑
    loft(head, [[-.044, .0, .006, .006], [-.033, .002, .029, .03], [-.008, .005, .0385, .0395], [.02, .003, .035, .035], [.04, -.003, .023, .023], [.054, -.007, .009, .01]],
      (x, y, z) => Math.hypot((z + .014) * .8, y - .004) < .0105 && Math.abs(x) > .024 ? SMUDGE : Math.hypot(z - .012, (y - .03) * .8) < .009 ? rgb(0xc9cbce) : WHITE, null, plume);
    const red = rgb(0xd24a22), tip = rgb(0x3a1710);
    // くちばしは上下に分け、付け根で開いて魚を挟めるようにする(閉じると1本に見える)
    const [upper, lower] = [1, -1].map(d => {
      const jaw = new THREE.Group(); jaw.position.set(0, -.008, .04); head.add(jaw);
      loft(jaw, d > 0 ? [[0, .0042, .0078, .0078], [.022, .0042, .0056, .0056], [.046, .0036, .0042, .0044], [.063, .0022, .0032, .0036], [.074, -.0012, .0012, .0018], [.076, -.0035, .0005, .0006]]
                      : [[0, -.0042, .0072, .0056], [.03, -.0032, .0048, .0038], [.05, -.0032, .0035, .0036], [.066, -.0018, .0016, .0018], [.07, -.0014, .0005, .0006]],
        (x, y, z) => z > .058 ? tip : red, null, solidVC);
      return jaw;
    });
    const gape = (up, down) => { upper.rotation.x = -up; lower.rotation.x = down; };
    for (const s of [-1, 1]) {
      orb(head, solid(0xe9e9e6, 20), s * .0322, .0105, .0155, .0038, .0075, .0075);     // 目のまわりの白い縁
      orb(head, solid(0x14100e, 140), s * .0344, .0102, .0162, .0034, .0058, .0058);
      orb(head, new THREE.MeshBasicMaterial({ color: 0xffffff }), s * .0378, .012, .018, .001, .0014, .0014);
    }
    // たたんだ翼: 淡い灰色で、黒い先が尾より後ろへ伸びる
    const folded = new THREE.Group(); body.add(folded);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * .062; g.rotation.y = s * .07; folded.add(g);
      loft(g, [[-.315, .214, .001, .002], [-.24, .214, .005, .012], [-.15, .212, .015, .032], [-.055, .212, .023, .05], [.028, .219, .021, .047], [.088, .232, .005, .014]],
        (x, y, z) => z < -.228 ? BLACK : z < -.205 ? WHITE : GREY, null, plume);
    }
    // 尾羽
    loft(body, [[-.285, .2, .042, .003], [-.235, .201, .037, .007], [-.165, .2, .032, .02]], () => WHITE, null, plume);
    const wings = [-1, 1].map(s => makeWing(body, s, .235, u => { const back = u > .96 ? WHITE : u > .72 ? BLACK : GREY; return [back, u < .7 ? WHITE : BLACK]; }));
    const yellow = solid(0xc9431f, 45);                                   // 赤橙色の足
    const legs = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .032, .14, -.01); root.add(g);
      const shank = new THREE.Group(); shank.position.y = -.062; g.add(shank);
      add(g, new THREE.CylinderGeometry(.0105, .0085, .05, 8), yellow, 0, .05 / 2, 0); orb(g, yellow, 0, 0, 0, .0085);   // 腿は胴の中まで
      add(g, new THREE.CylinderGeometry(.0085, .0052, .062, 8), yellow, 0, -.062 / 2, 0);
      orb(shank, yellow, 0, 0, 0, .0052 * 1.25);
      add(shank, new THREE.CylinderGeometry(.0052, .0052 * .85, .14 - .062, 8), yellow, 0, -(.14 - .062) / 2, 0);
      const foot = new THREE.Group(); foot.position.y = -(.14 - .062) + .003; shank.add(foot);
      const f = new THREE.BufferGeometry(); f.setFromPoints([V3(0, 0, -.006), V3(-.055 * .62, 0, .055 * .9), V3(0, 0, .055 * .72), V3(0, 0, -.006), V3(0, 0, .055 * .72), V3(.055 * .62, 0, .055 * .9)]); f.computeVertexNormals();
      add(foot, f, yellow, 0, 0, 0);
      for (const k of [-1, 0, 1]) { const c = add(foot, new THREE.CylinderGeometry(.0024, .0038, .055, 6), yellow, k * .055 * .3, .002, .055 * .48); c.rotation.set(Math.PI / 2, 0, -k * .6); }
      add(foot, new THREE.CylinderGeometry(.0018, .003, .055 * .4, 6), yellow, 0, .004, -.055 * .22).rotation.x = Math.PI / 2;
      g.userData.shank = shank; g.userData.foot = foot; return g;
    });
    function setFlying(on) { wings.forEach(w => { w.visible = on; }); folded.visible = !on; legs.forEach(l => { l.rotation.x = on ? 1.35 : 0; l.userData.shank.rotation.x = l.userData.foot.rotation.x = 0; }); }
    // 歩き: 足を振り出す時にかかとを曲げ、指をすぼめて持ち上げる
    const stride = (phase) => legs.forEach((l, i) => {
      const u = phase + i * Math.PI, lift = Math.max(0, -Math.cos(u));
      l.rotation.x = Math.sin(u) * .45; l.userData.shank.rotation.x = lift * .9; l.userData.foot.rotation.x = -l.rotation.x - l.userData.shank.rotation.x + lift * .5;
    });
    const eyes = head.children.filter(o => o.isMesh && Math.abs(o.position.x) > .03), tailMesh = body.children.filter(o => o.isMesh).pop();
    function pose(mode, t, phase) {                                         // mode: stand / walk / eat / fly
      setFlying(mode === 'fly');
      const eat = mode === 'eat', walk = mode === 'walk', stand = mode === 'stand';
      const preen = stand && during(t + phase * 2, 12, 0, 2.8), peck = Math.sin(t * 14);
      const bob = walk ? Math.sin(phase * 2) : 0;
      body.rotation.set(eat ? .42 : walk ? .04 : 0, 0, walk ? Math.sin(phase) * .07 : 0);
      body.position.set(0, eat ? -.008 : walk ? Math.abs(Math.sin(phase)) * .008 : Math.sin(t * 2.2 + phase) * .0015, 0);
      const look = glance(t, phase, 1.9), tilt = glance(t, phase + 5, 3.3), side = hash(Math.floor((t + phase * 2) / 12), 1, 2) < .5 ? -1 : 1;
      if (preen) head.rotation.set(.8 + peck * .16, side * 1.9, side * .25);          // くびを後ろへ回して羽づくろい
      else head.rotation.set(eat ? .35 + Math.max(0, Math.sin(t * 11)) * .5 : stand ? tilt * .15 : 0, stand ? look * .85 : 0, stand ? tilt * .18 : 0);
      head.position.set(preen ? side * .03 : 0, eat ? .265 : preen ? .278 : .292, .142 + bob * .018 + (eat ? .025 : preen ? -.04 : 0));
      NC.set(0, -.006, -.014).applyEuler(head.rotation).add(head.position);
      NB.set(NC.x * .5, (NA.y + NC.y) / 2 - (eat ? .004 : .002), (NA.z + NC.z) / 2 + (eat ? .016 : .024)); neck(NA, NB, NC);
      eyes.forEach(e => { e.visible = !during(t + phase, 4.3, 0, .1); });
      tailMesh.scale.x = 1 + (stand && during(t + phase, 6.5, 0, .45) ? Math.abs(Math.sin(t * 22)) * .3 : 0);   // 尾を振る
      if (walk) stride(phase);
      if (mode === 'fly') wings.forEach((w, i) => { const u = t * 9 + phase; w.rotation.z = (i ? 1 : -1) * (Math.sin(u) * .55 + Math.sin(u * 2) * .1 + .08); });
    }
    setFlying(true);
    return { g: root, head, wings, pose, gape, name: 'カモメ' };
  }
  // ---------------- ウ（鵜） ----------------
  function cormorant() {
    const INK = rgb(0x14171b), SHEEN = rgb(0x222b30), FACE = rgb(0xe4b62a), CHEEK = rgb(0xdcdcd4);
    const coat = (x, y, z) => y > .24 && z < .06 ? SHEEN : INK;
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    loft(body, [[-.23, .17, .008, .008], [-.17, .18, .045, .042], [-.08, .2, .072, .074], [.02, .22, .074, .082], [.09, .245, .052, .062], [.12, .28, .03, .036]], coat);
    const neck = new THREE.CatmullRomCurve3([V3(0, .235, .07), V3(0, .31, .128), V3(0, .375, .118), V3(0, .43, .143)]);   // S字の長い首
    const throat = add(body, new THREE.TubeGeometry(neck, 24, .026, 12), solid(0x14171b, 14));
    // 首の形を作り直す。up: 首を真上へ伸ばす度合い、bulge: のどの膨らみ、at: 膨らみの位置(0:胴 1:頭)、reach: 泳ぐ時に前へまっすぐ伸ばす度合い
    let neckState = '';
    function shapeNeck(up, bulge, at, reach) {
      const key = up.toFixed(3) + bulge.toFixed(3) + at.toFixed(3) + reach.toFixed(3); if (key === neckState) return; neckState = key;
      const mix = (a, b) => a + (b - a) * up;
      const c = new THREE.CatmullRomCurve3([V3(0, .235, .07), V3(0, mix(.31, .322), mix(.128, .09)), V3(0, mix(.375, .412), mix(.118, .104)), V3(0, mix(.43, .502), mix(.143, .11))]);
      if (reach) [[.235, .07], [.258, .15], [.268, .23], [.272, .3]].forEach(([y, z], i) => c.points[i].lerp(V3(0, y, z), reach));
      const q = new THREE.TubeGeometry(c, 24, .026, 16), P = q.attributes.position, O = V3(0, 0, 0), v = V3(0, 0, 0);
      for (let i = 0; i <= 24; i++) {
        c.getPointAt(i / 24, O); const swell = bulge * Math.exp(-Math.pow((i / 24 - at) / .2, 2));
        for (let j = 0; j <= 16; j++) {                                   // のど(前側)ほど大きく膨らむ
          const n = i * 17 + j; v.fromBufferAttribute(P, n).sub(O); v.multiplyScalar(1 + swell * (.45 + .55 * Math.max(0, v.z / .026))).add(O); P.setXYZ(n, v.x, v.y, v.z);
        }
      }
      q.computeVertexNormals(); throat.geometry.dispose(); throat.geometry = q;
    }
    const head = new THREE.Group(); head.position.set(0, .43, .145); body.add(head);
    loft(head, [[-.034, .0, .006, .006], [-.018, .004, .025, .025], [.008, .004, .029, .028], [.032, -.001, .02, .019], [.048, -.004, .01, .01]],
      (x, y, z) => z > .004 && y < .428 ? (y < .414 ? CHEEK : FACE) : INK, [0, .43, .145]);
    // くちばし: 上は先がかぎ形、下は開く。のどの皮は下くちばしと一緒に伸びる
    const billMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 45 });
    const RIDGE = rgb(0x4a473c), HORN = rgb(0x9b957a), GAPE = rgb(0xe0ad2c), SKIN = rgb(0xe9d27a), PALEST = rgb(0xe6e3d4);
    const smooth = (parent, rings, paint, origin) => { const m = loft(parent, rings, paint, origin); m.material = billMat; return m; };
    smooth(head, [[.026, -.001, .0165, .0125], [.046, -.0025, .0105, .009], [.07, -.004, .0078, .0068], [.098, -.0055, .0066, .0056], [.118, -.007, .0062, .0054], [.129, -.0105, .0048, .0046], [.133, -.0165, .0018, .002]],
      (x, y, z) => z < .05 ? GAPE : y > -.004 || z > .11 ? RIDGE : HORN);
    const jaw = new THREE.Group(); jaw.position.set(0, -.0086, .032); head.add(jaw);
    smooth(jaw, [[-.008, -.003, .0135, .0075], [.018, -.0045, .0095, .0055], [.05, -.005, .0064, .0038], [.08, -.0046, .0046, .003], [.093, -.0042, .0016, .0014]],
      (x, y, z) => z < .03 ? GAPE : HORN);
    // のどの皮: 左の口角 → 底 → 右の口角 の断面を、下くちばしの先からのどまで並べる
    const N = 7, M = 8, skinGeo = new THREE.BufferGeometry(), skinPos = new Float32Array((N + 1) * (M + 1) * 3), skinCol = [], skinIdx = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, c = u < .45 ? GAPE : u < .7 ? SKIN : PALEST; skinCol.push(c[0], c[1], c[2]); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = i * (M + 1) + j, q = p + M + 1; skinIdx.push(p, q, p + 1, p + 1, q, q + 1); }
    skinGeo.setAttribute('position', new THREE.BufferAttribute(skinPos, 3)); skinGeo.setAttribute('color', new THREE.Float32BufferAttribute(skinCol, 3)); skinGeo.setIndex(skinIdx);
    const pouch = add(head, skinGeo, new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 20 })); pouch.frustumCulled = false;
    let gapeNow = -1;
    function gapeTo(a) {
      if (Math.abs(a - gapeNow) < .002) return; gapeNow = a; jaw.rotation.x = a;
      const c = Math.cos(a), sn = Math.sin(a), at = (y, z) => [-.0086 + y * c - z * sn, .032 + y * sn + z * c];   // 下くちばし上の点を頭の座標へ
      for (let i = 0; i <= N; i++) {
        const u = i / N;                                                     // 0: くちばしの中ほど → 1: のどの奥
        const [ey, ez] = u < .55 ? at(-.004, .048 * (1 - u / .55) - .002) : [-.012 - (u - .55) * .03, .03 - (u - .55) * .1];   // 左右のふち
        const half = u < .55 ? .0065 + .0065 * (u / .55) : .013 + .006 * Math.sin((u - .55) / .45 * Math.PI);
        const sag = Math.sin(Math.min(1, u * 1.1) * Math.PI * .8) * (.004 + a * .024) + u * .004;
        for (let j = 0; j <= M; j++) {
          const t = j / M * Math.PI, n = (i * (M + 1) + j) * 3;
          skinPos[n] = -Math.cos(t) * half; skinPos[n + 1] = ey - Math.sin(t) * sag; skinPos[n + 2] = ez;
        }
      }
      skinGeo.attributes.position.needsUpdate = true; skinGeo.computeVertexNormals();
    }
    gapeTo(0);
    for (const s of [-1, 1]) { orb(head, solid(0x2fae86, 120), s * .0255, .008, .012, .005, .0062, .0062); orb(head, solid(0x050505, 160), s * .029, .008, .013, .003, .0036, .0036); }
    const folded = new THREE.Group(); body.add(folded);
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.x = s * .06; g.rotation.y = s * .07; folded.add(g);
      loft(g, [[-.26, .19, .002, .004], [-.18, .2, .008, .02], [-.09, .21, .016, .04], [0, .225, .02, .052], [.07, .245, .012, .026], [.095, .255, .004, .01]], () => SHEEN);
    }
    loft(body, [[-.34, .13, .034, .004], [-.26, .158, .03, .007], [-.19, .175, .026, .018]], () => INK);                  // 長いくさび形の尾
    const wings = [-1, 1].map(s => makeWing(body, s, .26, u => [u < .3 ? SHEEN : INK, INK]));
    // 羽を乾かす時の翼: 胸の後ろで正面を向いて広げ、風切羽を1枚ずつ垂らす
    const dryWings = [-1, 1].map(side => {
      const g = new THREE.Group(); g.position.set(side * .035, .272, -.025); g.visible = false; root.add(g);
      const lead = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(.085, .036, -.004), V3(.17, .05, -.012), V3(.27, .024, -.026), V3(.345, -.03, -.042)].map(p => V3(p.x * side, p.y, p.z)));
      const pos = [], col = [], idx = [];
      const vert = (x, y, z, c) => { pos.push(x, y, z); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
      const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c);
      for (let i = 0; i < 24; i++) {                                         // 風切羽
        const u = i / 23, r = lead.getPoint(u), tilt = side * (.06 + Math.pow(u, 2.2) * 1.25);
        const len = .12 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * .055 + u * .02, w = .0165 - u * .004;
        const dx = Math.sin(tilt), dy = -Math.cos(tilt), nx = -dy, ny = dx, c = i % 2 ? INK : SHEEN, z = r.z - .004 - (i % 2) * .002;
        const at = (s, k) => vert(r.x + dx * len * s + nx * w * k, r.y - .008 + dy * len * s + ny * w * k, z - s * .012, c);
        const a0 = at(0, -.6), a1 = at(0, .6), b0 = at(.6, -1), b1 = at(.6, 1), c0 = at(.9, -.62), c1 = at(.9, .62), t = at(1, 0);
        quad(a0, a1, b0, b1); quad(b0, b1, c0, c1); idx.push(c0, c1, t);
      }
      for (const [drop, c, lift] of [[.062, SHEEN, .002], [.03, INK, .005]]) {   // 上を覆う小さい羽
        const base = pos.length / 3;
        for (let i = 0; i <= 12; i++) { const u = i / 12, r = lead.getPoint(u * .96), d = drop * (1 - u * .6) + Math.abs(Math.sin(i * 2.4)) * .006; vert(r.x, r.y + .006, r.z + lift, c); vert(r.x, r.y - d, r.z + lift, c); }
        for (let i = 0; i < 12; i++) { const a = base + i * 2; quad(a, a + 1, a + 2, a + 3); }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      add(g, geo, wingMat);
      add(g, new THREE.TubeGeometry(lead, 16, .009, 8), solid(0x191d21, 14));   // 翼の骨
      return g;
    });
    const skin = solid(0x1c1c1c, 40);
    const legs = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * .034, .13, -.005); root.add(g);
      const shank = new THREE.Group(); shank.position.y = -.06; g.add(shank);
      add(g, new THREE.CylinderGeometry(.022, .015, .085, 8), skin, 0, .085 / 2, 0); orb(g, skin, 0, 0, 0, .015);   // 腿は胴の中まで
      add(g, new THREE.CylinderGeometry(.015, .0085, .06, 8), skin, 0, -.06 / 2, 0);
      orb(shank, skin, 0, 0, 0, .0085 * 1.25);
      add(shank, new THREE.CylinderGeometry(.0085, .0085 * .85, .13 - .06, 8), skin, 0, -(.13 - .06) / 2, 0);
      const foot = new THREE.Group(); foot.position.y = -(.13 - .06) + .003; shank.add(foot);
      const f = new THREE.BufferGeometry(); f.setFromPoints([V3(0, 0, -.006), V3(-.072 * .62, 0, .072 * .9), V3(0, 0, .072 * .72), V3(0, 0, -.006), V3(0, 0, .072 * .72), V3(.072 * .62, 0, .072 * .9)]); f.computeVertexNormals();
      add(foot, f, skin, 0, 0, 0);
      for (const k of [-1, 0, 1]) { const c = add(foot, new THREE.CylinderGeometry(.0024, .0038, .072, 6), skin, k * .072 * .3, .002, .072 * .48); c.rotation.set(Math.PI / 2, 0, -k * .6); }
      add(foot, new THREE.CylinderGeometry(.0018, .003, .072 * .4, 6), skin, 0, .004, -.072 * .22).rotation.x = Math.PI / 2;
      g.userData.shank = shank; g.userData.foot = foot; return g;
    });
    const stride = phase => legs.forEach((l, i) => {
      const u = phase + i * Math.PI, lift = Math.max(0, -Math.cos(u));
      l.rotation.x = Math.sin(u) * .45; l.userData.shank.rotation.x = lift * .9; l.userData.foot.rotation.x = -l.rotation.x - l.userData.shank.rotation.x + lift * .5;
    });
    function pose(mode, t, phase, act) {                                    // mode: stand / walk / eat / fly / hold。act: 丸のみ中の首の動き
      const fly = mode === 'fly', eat = mode === 'eat', walk = mode === 'walk';
      const dry = mode === 'stand' && Math.sin(t * .25 + phase) > .55;        // 羽を広げて乾かす
      wings.forEach((w, i) => {
        const s = i ? 1 : -1; w.visible = fly;
        w.rotation.set(0, 0, fly ? s * Math.sin(t * 9 + phase) * .55 : 0);
      });
      dryWings.forEach((w, i) => { const s = i ? 1 : -1; w.visible = dry; w.rotation.z = s * Math.sin(t * 1.7 + phase) * .05; w.rotation.y = s * Math.sin(t * 1.7 + phase + 1) * .05; });
      folded.visible = !fly && !dry; legs.forEach(l => { l.rotation.x = fly ? 1.35 : 0; l.userData.shank.rotation.x = l.userData.foot.rotation.x = 0; });
      body.rotation.x = eat ? .3 : fly ? 0 : -.3; body.position.y = fly ? 0 : eat ? -.02 : -.004; body.position.z = 0;
      const stand = mode === 'stand', preen = stand && !dry && during(t + phase * 2, 10, 0, 2.6), side = hash(Math.floor((t + phase * 2) / 10), 4, 2) < .5 ? -1 : 1;
      head.rotation.order = 'XYZ';
      if (preen) head.rotation.set(.8 + Math.sin(t * 13) * .18, side * 1.9, side * .25);
      else head.rotation.set(eat ? -.5 + Math.max(0, Math.sin(t * 8)) * .4 : fly ? 0 : .3 + glance(t, phase + 2, 2.9) * .16, stand ? glance(t, phase, 2.3) * .75 : 0, 0);
      head.position.z = .145 + (walk ? Math.sin(phase * 2) * .02 : preen ? -.04 : 0);
      body.rotation.z = walk ? Math.sin(phase) * .11 : 0;                                // よちよち歩く
      if (walk) stride(phase);
      const up = act ? act.up : 0, bulge = act ? act.bulge : 0, reach = act && act.reach || 0;
      if (dry) { body.rotation.x = -.55; body.position.z = .06; head.rotation.set(.45, 1.15 + glance(t, phase, 2.3) * .35, 0, 'YXZ'); }   // 体を起こして横を向く
      head.position.y = .43 + .072 * up; head.position.z += -.035 * up;
      if (act) { body.rotation.x = -.3 - .18 * up; head.rotation.set(-(.75 + .4 * act.tip) * up, act.shake, 0); }
      if (reach) {                                                          // 水の中: 首と体をまっすぐにして、後ろへ伸ばした両足で一緒に水をける
        const kick = Math.pow(Math.max(0, Math.sin(t * 7)), 2) * .55;
        body.rotation.x *= 1 - reach; head.rotation.x *= 1 - reach; head.position.y += (.272 - head.position.y) * reach; head.position.z += (.302 - head.position.z) * reach;
        legs.forEach(l => { l.rotation.x = (1.75 - kick) * reach; l.userData.foot.rotation.x = (.9 - kick) * reach; });
      }
      gapeTo(act ? act.gape : 0);
      shapeNeck(up, bulge, act ? act.at : 0, reach);
    }
    pose('fly', 0, 0);
    return { g: root, head, wings, legs, pose, name: 'ウ' };
  }
  // ---------------- トビ（とんび） ----------------
  // 原点は足でつかむ所。体はその上
  function kite() {
    const BROWN = rgb(0x5a4030), DARK = rgb(0x2b201a), PALE = rgb(0x9a7a58);
    const coat = (x, y, z) => Math.sin(z * 120 + x * 90) > .45 ? PALE : BROWN;
    const root = new THREE.Group(), body = new THREE.Group(); body.position.y = -.06; root.add(body);
    loft(body, [[-.2, .2, .012, .012], [-.13, .2, .04, .04], [-.04, .2, .066, .066], [.05, .207, .068, .066], [.11, .222, .045, .046], [.145, .235, .03, .032]], coat);
    const head = new THREE.Group(); head.position.set(0, .245, .162); body.add(head);
    loft(head, [[-.035, -.004, .012, .012], [-.012, .0, .033, .033], [.012, .0, .032, .031], [.032, -.004, .018, .018]], () => PALE);
    const horn = solid(0x2a2a2c, 60);
    add(head, new THREE.CylinderGeometry(.006, .012, .026, 8), solid(0xd8b83a, 50), 0, -.006, .04).rotation.x = Math.PI / 2;
    add(head, new THREE.ConeGeometry(.0068, .028, 8), horn, 0, -.013, .056).rotation.x = Math.PI * .78;   // かぎ形のくちばし
    for (const s of [-1, 1]) { orb(head, solid(0x3a2a1a, 90), s * .029, .006, .012, .0055, .0065, .0065); orb(head, solid(0x14100c, 40), s * .025, -.001, -.004, .009, .012, .024); }   // 目と、目の後ろの暗い斑
    loft(body, [[-.36, .198, .082, .004], [-.28, .2, .055, .006], [-.18, .2, .028, .012]], () => DARK);   // 三味線のばちのような尾
    const wings = [-1, 1].map(s => { const w = makeWing(body, s, .235, u => u > .78 ? [DARK, DARK] : u > .42 && u < .62 ? [BROWN, PALE] : [BROWN, DARK]); w.scale.set(1.25, 1, 1.15); return w; });
    const yellow = solid(0xcfae3c, 40);
    for (const s of [-1, 1]) {                                              // つかんでいる足
      add(root, new THREE.CylinderGeometry(.009, .006, .11, 8), yellow, s * .028, .055, .005);
      for (const k of [-1, 0, 1]) add(root, new THREE.ConeGeometry(.0045, .045, 6), horn, s * .028 + k * .013, -.008, .014 - Math.abs(k) * .008).rotation.x = Math.PI * .82;
    }
    function pose(t, flap) {                                                // flap: 0 なら翼を張って滑空
      wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * (.1 + Math.sin(t * 8) * .55 * flap); });
    }
    pose(0, 0);
    return { g: root, pose, name: 'トビ' };
  }
  return { cat, gull, cormorant, kite };
})();
