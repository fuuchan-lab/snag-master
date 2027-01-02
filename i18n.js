// 英語表示: 画面に出る日本語を、表示のたびに英語へ置き換える。言語は端末の設定で決まり、タイトル画面で切り替えられる
(() => {
  const KEY = 'the-hook-lang';
  let lang = null;
  try { lang = localStorage.getItem(KEY); } catch (e) { /* 保存できない環境では端末の設定に従う */ }
  const q = /[?&]lang=(ja|en)/.exec(location.search);
  lang = q ? q[1] : lang || ((navigator.language || 'ja').startsWith('ja') ? 'ja' : 'en');

  const start = document.getElementById('start');
  const sw = document.createElement('button');
  sw.id = 'lang'; sw.textContent = lang === 'ja' ? 'English' : '日本語';
  sw.onclick = () => {
    try { localStorage.setItem(KEY, lang === 'ja' ? 'en' : 'ja'); } catch (e) { /* 同上 */ }
    location.href = location.pathname + '?lang=' + (lang === 'ja' ? 'en' : 'ja') + (/[?&]touch\b/.test(location.search) ? '&touch' : '');
  };
  start.after(document.createElement('br'), sw);
  window.gameLang = lang;
  if (lang === 'ja') return;
  document.documentElement.lang = 'en';
  document.title = 'SNAG MASTER';
  document.getElementById('about').href = 'info/en/';

  // 上から順に置き換える。文を先に、単語は後に
  const T = [
    ['スナッグ・マスター', 'SNAG MASTER'],
    ['ゲーム紹介・遊び方・更新履歴', 'About, how to play, version history'],
    // タイトルと説明
    ['港に集まるボラの群れへ仕掛けを投げ込み、', 'Cast into the schools of mullet in the harbor.'],
    ['針の上を通った瞬間にシャクってひっかけよう。', 'then jerk the line to snag one as it passes over your hook.'],
    ['はじめる', 'Start'], ['スマホで読み取ると、このゲームが開く', 'Scan with a phone to open this game'],
    ['長押しして離す：仕掛けを投げる（長いほど遠く）', 'Hold and release: cast (hold longer to cast farther)'],
    [/投げたあと(スペースキー|タップ)：シャクる（針を引いてひっかける・浮き上がる）/, (m, a) => `After casting, ${a === 'タップ' ? 'tap' : 'press Space'}: jerk (pulls the hook to snag, and lifts it)`],
    ['シャクらないと沈む。左の「タナ」で深さと魚影を確認', 'The hook sinks if you wait. Check depth and fish on the left'],
    [/掛かったら：白い針が緑の中にある時に(スペースキー|タップ)（画面が赤く光った瞬間は押さない）/, (m, a) => `Hooked: ${a === 'タップ' ? 'tap' : 'press Space'} while the white needle is in the green (never while the screen flashes red)`],
    ['カモメとウに注意（ウは追い払えない）', 'Beware of gulls and cormorants (cormorants cannot be shooed)'],
    ['右クリック / E：仕掛けを回収　ドラッグ：見回す　A / D：移動', 'Right-click / E: reel in   Drag: look   A / D: move'],
    ['回収ボタン：仕掛けを回収　ドラッグ：見回す　◀▶：移動', 'Reel button: reel in   Drag: look   ◀▶: move'],
    ['W A S D / 矢印ボタン：歩く（押し続けると速く、Shiftですぐ走る）　Q E / ドラッグ：向きを変える', 'W A S D / arrows: walk (hold to speed up, Shift: run)   Q E / drag: turn'],
    ['矢印ボタン：歩く　↺ ↻ / ドラッグ：向きを変える', 'Arrows: walk   ↺ ↻ / drag: turn'],
    ['近くの生き物に、魚籠の魚をあげられる（F：新しい1匹）', 'Give fish from your basket to nearby animals (F: newest one)'],
    ['近くの生き物に、魚籠の魚をあげられる', 'Give fish from your basket to nearby animals'],
    ['道の端のポートに正面から向かうと、セグウェイに乗れる（M：地図）', 'Walk up to the front of a Segway port to ride to the next place (M: map)'],
    ['セグウェイとボートで、ぐるりと一周できる。道の端のポートや桟橋で乗ると、となりの場所へ。', 'Segways and boats make a full loop. Board at a port at the end of a road, or at a pier, to reach the next place.'],
    ['道の端のポートに正面から向かうと、セグウェイに乗れる', 'Walk up to the front of a Segway port to ride to the next place'],
    ['この先は、セグウェイに乗って行こう', 'Take a Segway from here'], ['セグウェイに乗る', 'Ride the Segway'],
    ['場所の名前を押すと、そこへ移動する', 'Tap a place name to go there'],
    [/^ボートで(.+?)へ$/, 'Boat to: $1'],
    [/^セグウェイで(.+?)へ$/, 'Segway to: $1'],
    [/^魚を投げる（のこり(\d+)匹）$/, 'Throw a fish ($1 left)'], ['魚がない…クマが去るのを待とう', 'No fish… wait for the bear to leave'],
    ['クマが道をふさいでいる！', 'A bear is blocking the road!'], ['クマは魚をくわえて、森へ帰っていった', 'The bear took the fish in its mouth and went back into the forest'],
    ['クマは森へ戻っていった', 'The bear went back into the forest'], ['ニホンジカの親子だ', 'A sika deer and her fawn'], ['道を横切るので、待とう', 'Something is crossing. Wait a moment'],
    [/^(漁港の岸壁|河口の水門|沖の消波ブロック|砂浜|火力発電所)へ$/, 'To: $1'],
    [/^(.+?)まで (\d+)m$/, '$2m to $1'],
    ['目の前：', 'In front: '], ['全速', 'Full ahead'], ['中速', 'Half ahead'], ['微速', 'Slow ahead'], ['停止', 'Stop'], ['後進', 'Astern (back)'], ['すぐ着く', 'Skip ride'], ['◀ 左', '◀ Left'], ['前', 'Ahead'], ['右 ▶', 'Right ▶'],
    ['地図', 'Map'], ['ボート', 'Boat'], ['富士山', 'Mt. Fuji'], [/^北$/, 'N'],
    ['R / 右下のボタン：釣りに戻る', 'R / button: back to fishing'],
    ['右下のボタン：釣りに戻る', 'Bottom-right button: back to fishing'],
    ['うまく起動できていません。この表示の内容を知らせてください。', 'The game failed to start. Please report this message.'],
    ['読み込めませんでした：', 'Could not load: '],
    // 知らせ
    ['ウには追い払いが効かない！', 'You cannot shoo a cormorant!'],
    ['カモメを追い払った！', 'You shooed the gull away!'],
    [/(.+?)に(.+?)を食われた…/, '$1 ate your $2…'],
    [/(頭|胴|尾)に掛かった！(.+?)が狙っている！/, 'Hooked in the $1! $2 is after it!'],
    ['ウだ！追い払いは効かないぞ！', 'A cormorant! It cannot be shooed!'],
    [/カモメだ！(?:クリック|タップ)で追い払え！/, 'A gull! Tap or click to shoo it!'],
    [/大型フィーバー！ 残り(\d+)秒/, 'Big fish frenzy! $1s left'],
    ['大型フィーバー！', 'Big fish frenzy!'],
    ['大型の群れは去った…', 'The school of big fish has left…'],
    ['バレた… 逃げられた', 'It got away…'],
    [/(外道！ )?(.+?) ([\d.]+)cm を釣った！ 金貨\+(\d+)/, (m, x, n, c, g) => `${x ? 'Bycatch! ' : ''}Caught: ${n} ${c}cm! Gold +${g}`],
    ['自己新！', 'New record!'],
    [/(頭|胴|尾)に掛かった！/, 'Hooked in the $1!'],
    ['仕掛けを回収した', 'Reeled in'],
    [/(.+?)は満足そうだ（ごろごろ）/, '$1 looks content (purr)'],
    [/(.+?)は丸のみにした！/, '$1 swallowed it whole!'],
    [/ウが魚を捕まえた！/, 'A cormorant caught a fish!'],
    [/トビにとられた！/, 'A black kite snatched it!'],
    [/(.+?)は魚をくわえて飛んでいった！/, '$1 flew off with the fish!'],
    [/(.+?)に(.+?) ([\d.]+)cmをあげた/, 'You gave $2 $3cm to $1'],
    [/(.+?)に移動した/, 'Moved to $1'],
    [/(.+?)になった（(.+?)）/, 'It is now $1 ($2)'],
    [/^(.+?)になった$/, 'It is now $1'],
    [/(.+?)にした（(.+?)）/, 'Switched to $1 ($2)'],
    ['スナメリが現れた！', 'A finless porpoise appeared!'],
    ['スナメリは沖へ帰っていった', 'The porpoise swam back offshore'],
    ['スナメリ出現中　ボラが逃げ回って掛かりにくい', 'Porpoise around: mullet are fleeing and hard to snag'],
    // 画面の表示
    [/中止（エリア散策）/, 'Stop (walk around)'],
    ['釣りに戻る', 'Back to fishing'],
    ['ポイントと時間', 'Spot and time'],
    ['ポイント・時間', 'Spot / Time'],
    [/(\d+)日目/, 'Day $1'],
    [/時間帯：(.+?)／今日：(.+)/, 'Time: $1 / Today: $2'],
    ['今日：', 'Today: '],
    [/(\d+)時〜/, 'from $1:00'],
    ['（今ここ）', ' (here)'],
    [/釣れやすさ (★*☆*)　多いサイズ：/, 'Bite $1  Common size: '],
    ['閉じる', 'Close'], ['最初の画面へ', 'Title screen'],
    ['金貨', 'Gold'],
    [/リール竿（(\d+)m）/, 'Reel rod ($1m)'],
    [/釣った数 (\d+)　最大ボラ/, 'Caught $1  Best mullet'],
    [/魚籠（(\d+)匹）/, 'Basket ($1)'],

    ['生き物に近づこう', 'Get close to an animal'],
    ['まだ空っぽ', 'Empty'],
    ['1匹 放流する', 'Release one'],
    ['あげる', 'Give'],
    [/飛距離/, 'Distance '],
    ['（着底）', ' (bottom)'],
    ['回収', 'Reel'],
    ['タナ', 'Depth'], ['表層', 'Top'], ['中層', 'Middle'], ['底層', 'Bottom'],
    // ポイント・時間帯・日
    ['温排水で群れが非常に濃い。ふだんは25cmまで。大型の群れは回ってくる', 'Warm outflow packs the schools. Usually up to 25cm, but big-fish schools still visit'],
    ['25cmまでのイナ', 'young mullet up to 25cm'], ['火力発電所', 'Thermal power plant'],
    ['漁港の岸壁', 'Harbor quay'], ['河口の水門', 'River floodgate'], ['沖の消波ブロック', 'Offshore breakwater'], ['砂浜', 'Sandy beach'],
    ['くせのない基本の場所', 'An easy, basic spot'],
    ['群れが濃くてよく掛かる。大物はほぼ出ない', 'Dense schools, easy to snag. Big ones are rare'],
    ['沖まで遠投が必要。35cmより小さい魚はいない', 'Needs long casts. No fish under 35cm'],
    ['大型ねらい。魚は少なく掛けにくい。セイゴも多い', 'For big fish. Few and hard to snag. Many sea bass'],
    ['イナ（30cm未満）', 'young mullet (under 30cm)'], ['小型のイナ', 'small young mullet'], [/(\d+)cm以上/, '$1cm and up'],
    ['朝まづめ', 'Dawn'], ['夕まづめ', 'Dusk'], ['日中', 'Daytime'], ['夜', 'Night'],
    ['活性が高く、大型も寄る', 'Active fish, big ones come in'], ['小型が中心', 'mostly small fish'], ['中型・大型とセイゴが動く', 'medium, big fish and sea bass move'], ['ボラは少なく掛けにくい。セイゴが増える', 'few mullet, hard to snag; more sea bass'],
    ['凪の日', 'Calm day'], ['イナの湧く日', 'Young mullet day'], ['大型日和', 'Big fish day'], ['コノシロ回遊', 'Gizzard shad run'], ['濁りの日', 'Murky day'],
    ['いつも通り', 'as usual'], ['小型が大量で掛かりやすい', 'lots of small fish, easy to snag'], ['大きいボラが多い', 'many big mullet'], ['コノシロの群れが濃い', 'dense shad schools'], ['セイゴが多く、ボラは掛けにくい', 'many sea bass, mullet hard to snag'],
    // 魚と生き物
    ['コノシロ', 'gizzard shad'], ['セイゴ', 'sea bass'], ['トド', 'giant mullet'], ['ボラ', 'mullet'], ['イナ', 'young mullet'],
    ['キジトラの猫', 'the tabby cat'], ['茶トラの猫', 'the ginger cat'], ['ハチワレの猫', 'the tuxedo cat'], ['三毛の猫', 'the calico cat'], ['アメショーの猫', 'the American shorthair'], ['黒猫', 'the black cat'],
    ['カモメ', 'the gull'], [/ウ(?![ァ-ヿ])/, 'the cormorant'],
    ['頭', 'head'], ['胴', 'body'], ['尾', 'tail'],
    ['／', ' / '], ['（', ' ('], ['）', ')'], ['：', ': '], ['　', '  '], ['！', '!'], ['。', '. '], ['、', ', ']
  ].map(([a, b]) => [typeof a === 'string' ? new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : new RegExp(a.source, 'g'), b]);

  const JA = /[぀-ヿ一-鿿　-〿！-｠]/;
  const tr = s => { if (!JA.test(s)) return s; for (const [a, b] of T) s = s.replace(a, b); return s.replace(/(^|[.!…] )([a-z])/g, (m, p, c) => p + c.toUpperCase()); };
  window.translate = tr;
  const walk = n => {
    if (n.nodeType === 3) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || n.id === 'lang' || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') return;
    for (const c of n.childNodes) walk(c);
  };
  walk(document.body);
  new MutationObserver(list => {
    for (const m of list) if (m.type === 'characterData') { if (m.target.parentNode && m.target.parentNode.id !== 'lang') walk(m.target); } else for (const n of m.addedNodes) walk(n);
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
})();
