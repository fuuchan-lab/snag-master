// スマホ(指で操作する端末)向け: 回収・左右移動のボタン、誤操作の防止、画面に合わせた配置
(() => {
  const touch = matchMedia('(pointer: coarse)').matches || /[?&]touch\b/.test(location.search);
  if (!touch) return;
  document.body.classList.add('touch');

  const help = $('help');
  help.innerHTML = '長押しして離す：仕掛けを投げる（長いほど遠く）<br>投げたあとタップ：シャクる（針を引いてひっかける・浮き上がる）<br>シャクらないと沈む。左の「タナ」で深さと魚影を確認<br>掛かったら：白い針が緑の中にある時にタップ（画面が赤く光った瞬間は押さない）<br>カモメとウに注意（ウは追い払えない）<br>回収ボタン：仕掛けを回収　ドラッグ：見回す　◀▶：移動';
  // 散策に入ると説明がキーボード向けに差し替わるので、指向けに直す
  new MutationObserver(() => {
    if (help.textContent.includes('W A S D')) help.innerHTML = '矢印ボタン：歩く　↺ ↻ / ドラッグ：向きを変える<br>近くの生き物に、魚籠の魚をあげられる<br>道の端のポートから、セグウェイでとなりの場所へ行ける<br>右下のボタン：釣りに戻る';
  }).observe(help, { childList: true });

  const add = (id, text) => { const b = document.body.appendChild(document.createElement('button')); b.id = id; b.textContent = text; return b; };
  const toggle = add('helpbtn', '？'); toggle.onclick = () => document.body.classList.toggle('showhelp');
  const home = $('home'), back = add('retrieve', '回収'); back.onclick = () => retrieve();
  const hold = (id, text, code) => {
    const b = add(id, text);
    b.addEventListener('pointerdown', e => { e.preventDefault(); keys[code] = true; });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { keys[code] = false; });
    return b;
  };
  const sides = [hold('goleft', '◀', 'KeyA'), hold('goright', '▶', 'KeyD')];
  // 指の長押しは「回収」にしない(投げる操作とぶつかる)
  addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); }, true);

  const wide = camera.fov;
  const fit = () => { camera.fov = innerWidth < innerHeight ? 80 : wide; camera.updateProjectionMatrix(); };
  addEventListener('resize', fit); fit();

  const show1 = (b, on) => { if (b.shown !== on) { b.shown = on; b.style.display = on ? 'block' : 'none'; } };   // 変わった時だけ書き換える
  (function show() {
    const fishing = playing && !walking;
    show1(back, !!(fishing && rig && rig.mode === 'wait'));
    for (const b of sides) show1(b, fishing && !rig);
    show1(toggle, playing); show1(home, !rig);                               // 仕掛けを投げている間は、同じ場所に「回収」が出る
    requestAnimationFrame(show);
  })();
})();
