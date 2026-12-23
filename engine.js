/* 50 音出題引擎：資料、權重、出題、計分。不碰畫面，可用 node 直接測試。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Kana = factory();
})(this, function () {
  'use strict';

  /* ================= 假名資料 ================= */
  const toKata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

  const ROWS = {
    base: [
      ['あいうえお', 'a i u e o'], ['かきくけこ', 'ka ki ku ke ko'], ['さしすせそ', 'sa shi su se so'],
      ['たちつてと', 'ta chi tsu te to'], ['なにぬねの', 'na ni nu ne no'], ['はひふへほ', 'ha hi fu he ho'],
      ['まみむめも', 'ma mi mu me mo'], ['やゆよ', 'ya yu yo'], ['らりるれろ', 'ra ri ru re ro'],
      ['わをん', 'wa wo n'],
    ],
    daku: [
      ['がぎぐげご', 'ga gi gu ge go'], ['ざじずぜぞ', 'za ji zu ze zo'], ['だぢづでど', 'da ji zu de do'],
      ['ばびぶべぼ', 'ba bi bu be bo'], ['ぱぴぷぺぽ', 'pa pi pu pe po'],
    ],
    yoon: [
      ['きゃ きゅ きょ', 'kya kyu kyo'], ['しゃ しゅ しょ', 'sha shu sho'], ['ちゃ ちゅ ちょ', 'cha chu cho'],
      ['にゃ にゅ にょ', 'nya nyu nyo'], ['ひゃ ひゅ ひょ', 'hya hyu hyo'], ['みゃ みゅ みょ', 'mya myu myo'],
      ['りゃ りゅ りょ', 'rya ryu ryo'], ['ぎゃ ぎゅ ぎょ', 'gya gyu gyo'], ['じゃ じゅ じょ', 'ja ju jo'],
      ['びゃ びゅ びょ', 'bya byu byo'], ['ぴゃ ぴゅ ぴょ', 'pya pyu pyo'],
    ],
    ext: [
      ['ファ フィ フェ フォ', 'fa fi fe fo'], ['ティ ディ', 'ti di'], ['シェ ジェ チェ', 'she je che'],
      ['ウィ ウェ ウォ', 'wi we wo'],
    ],
  };
  const GROUPS = {
    h_base: '平假名 清音', k_base: '片假名 清音', h_daku: '平假名 濁音', k_daku: '片假名 濁音',
    h_yoon: '平假名 拗音', k_yoon: '片假名 拗音', k_ext: '片假名 外來語音',
  };

  const ITEMS = {};
  const TABLE = {};
  const vowelOf = r => (/[aiueo]$/.exec(r) || [''])[0];
  function addRows(kind, script) {
    const group = script + '_' + kind;
    TABLE[group] = ROWS[kind].map(([k, r], rowIdx) => {
      const ks = k.includes(' ') ? k.split(' ') : [...k];
      const rs = r.split(' ');
      return ks.map((h, i) => {
        const key = script === 'k' ? toKata(h) : h;
        const romaji = rs[i];
        ITEMS[key] = {
          key, romaji, script, kind, group, row: kind + rowIdx, vowel: vowelOf(romaji),
          sound: romaji === 'wo' ? 'o' : romaji,           // を 與 お 同音
        };
        return key;
      });
    });
  }
  ['base', 'daku', 'yoon'].forEach(k => { addRows(k, 'h'); addRows(k, 'k'); });
  addRows('ext', 'k');
  ITEMS['ウォ'].sound = 'uo';                          // 拼法同 ヲ，但讀音不同

  // 特殊拍：不單獨出題，只在單字題中追蹤
  const SPECIAL = { 'っ': '促音（平）', 'ッ': '促音（片）', 'ー': '長音符號' };

  /* ================= 字源（中文母語者的記憶掛勾） ================= */
  const ORIGIN = {};
  const zip = (a, b) => [...a].forEach((k, i) => { ORIGIN[k] = [...b][i]; });
  zip('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
      '安以宇衣於加幾久計己左之寸世曽太知川天止奈仁奴祢乃波比不部保末美武女毛也由与良利留礼呂和遠无');
  zip('アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン',
      '阿伊宇江於加幾久介己散之須世曽多千川天止奈仁奴祢乃八比不部保末三牟女毛也由與良利流礼呂和乎尓');

  /* ================= 易混淆字 ================= */
  const CONF_PAIRS = [
    'あお', 'いり', 'うつ', 'えん', 'おむ', 'きさ', 'さち', 'きち', 'くへ', 'けは', 'こに', 'しつ', 'しも', 'すむ', 'せや',
    'たな', 'てそ', 'とを', 'ぬめ', 'ねれ', 'ねわ', 'れわ', 'のめ', 'はほ', 'ほま', 'はま', 'まよ', 'るろ', 'らろ', 'うら', 'たに', 'ゆわ',
    'シツ', 'ソン', 'シン', 'ツソ', 'ソノ', 'ンノ', 'ツン', 'シソ', 'アマ', 'マム', 'アヤ', 'カヤ', 'ウワ', 'ウフ', 'フワ', 'クワ', 'クケ', 'クタ', 'タケ',
    'フヲ', 'フラ', 'ラヲ', 'コユ', 'ユヨ', 'コロ', 'エニ', 'ニミ', 'チテ', 'チナ', 'スヌ', 'フヌ', 'ヌメ', 'メナ', 'メノ', 'ルレ', 'レノ',
    'オホ', 'オナ', 'セヤ', 'セヒ', 'モヒ', 'モキ', 'サセ', 'リソ', 'テラ', 'ネホ', 'イト', 'ハソ',
  ];
  const CONF = {};
  const link = (a, b) => { if (a !== b && ITEMS[a] && ITEMS[b]) { (CONF[a] = CONF[a] || new Set()).add(b); (CONF[b] = CONF[b] || new Set()).add(a); } };
  CONF_PAIRS.forEach(p => { const [a, b] = [...p]; link(a, b); });
  // 濁點／半濁點：同一個字形加不加點
  const strip = k => k.normalize('NFD').replace(/[\u3099\u309A]/g, '');
  const singles = Object.keys(ITEMS).filter(k => k.length === 1);
  singles.forEach(a => singles.forEach(b => {
    if (a < b && strip(a) === strip(b)) link(a, b);
    // 清音易混 → 濁音版也易混（例：ジ／ヅ）
    else if (a < b && ITEMS[a].kind === 'daku' && ITEMS[b].kind === 'daku' && ITEMS[a].script === ITEMS[b].script
      && CONF[strip(a)] && CONF[strip(a)].has(strip(b))) link(a, b);
  }));
  // 拗音：同子音不同小字
  const pairs2 = Object.keys(ITEMS).filter(k => k.length === 2);
  pairs2.forEach(a => pairs2.forEach(b => {
    if (a < b && ITEMS[a].script === ITEMS[b].script && ITEMS[a].kind === ITEMS[b].kind
      && (a[0] === b[0] || (a[1] === b[1] && CONF[a[0]] && CONF[a[0]].has(b[0])))) link(a, b);
  }));
  // 真正「長得像」的核心字，供易混字特訓使用
  const TRICKY = new Set([...'シツソンノクケタワウフヲラコユヨチテナスヌメアマムルレぬめねれわるろきさちはほまあおいりこにくへ']);

  const TIPS = {
    'シツ': 'シ 的短筆靠左、由上往下排，長筆往上挑；ツ 的短筆靠上、由左往右排，長筆往下撇。',
    'ソン': 'ソ 的短筆較直、長筆由上往下撇；ン 的短筆較平、長筆由下往上挑。',
    'シン': '差在短筆數量：シ 兩筆，ン 一筆。', 'ツソ': '差在短筆數量：ツ 兩筆，ソ 一筆。',
    'ソノ': 'ノ 只有一撇，ソ 左上多一筆。', 'ンノ': 'ノ 只有一撇，ン 左邊多一筆。',
    'クケ': 'ケ 的橫畫往右凸出去，ク 的橫畫轉折後直接往下。', 'クタ': 'タ 肚子裡多一筆，像「夕」。',
    'クワ': 'ワ 左邊是短直筆、上面平蓋；ク 左邊是斜撇。', 'ウワ': 'ウ 頭上有一點，ワ 沒有。',
    'フワ': 'ワ 左邊多一短直筆，フ 沒有。', 'フヲ': 'ヲ 中間多一橫。', 'フラ': 'ラ 頭上多一橫。',
    'スヌ': 'ス 的捺在下方岔出，ヌ 的那筆會穿過去，像「又」。', 'ヌメ': 'メ 是叉叉，ヌ 上面多一橫折。',
    'コユ': 'ユ 的底線往右凸出，コ 沒有。', 'コロ': 'ロ 是封閉的方框，コ 左邊開口。', 'ユヨ': 'ヨ 有三橫，ユ 只有底線凸出。',
    'チテ': 'チ 的直筆穿過橫線，テ 的撇從橫線下方開始。', 'チナ': 'ナ 只有一橫，チ 頭上多一撇。',
    'アマ': 'ア 的下筆是往左的長撇，マ 的下筆是往右的短點。', 'マム': 'マ 尖端朝下，ム 尖端朝上。',
    'ルレ': 'レ 只有一筆，ル 左邊多一撇。', 'オホ': 'ホ 左右各有一點，オ 只有一撇。',
    'ぬめ': 'ぬ 尾巴有打圈，め 沒有。', 'るろ': 'る 尾巴有打圈，ろ 沒有。',
    'ねれ': 'ね 尾巴打圈，れ 尾巴往外翹。', 'ねわ': 'ね 尾巴打圈，わ 收成圓弧。', 'れわ': 'れ 尾巴往外翹，わ 往內收成圓弧。',
    'きさ': 'き 兩橫，さ 一橫。', 'さち': '左右相反：ち 像數字 5，肚子鼓向右；さ 的肚子鼓向左。',
    'はほ': 'ほ 右上兩橫且直筆不出頭，は 一橫且直筆出頭。', 'ほま': 'ほ 左邊多一直筆，ま 沒有。', 'はま': 'は 左邊多一直筆，ま 沒有。',
    'あお': 'お 右上有一點，あ 沒有，且 あ 中間有交叉的弧線。', 'いり': 'い 左長右短，り 左短右長。',
    'こに': 'に 左邊多一直筆。', 'くへ': 'く 尖端朝左，へ 尖端朝上。',
  };
  /* 平假名和片假名長得像的字。same：單獨看分不出來；h、k：該看哪幾筆（從 0 起算） */
  const LOOK = {
    'へ': { same: true, h: [], k: [], tip: '單獨看分不出來，只能看旁邊的字：「へや」旁邊是平假名，「ヘルメット」旁邊是片假名。べ、ぺ 也一樣。' },
    'り': { h: [0], k: [0], tip: 'り 的左筆尾端往上勾，右筆彎；リ 的左筆是直直一小豎，沒有勾。' },
    'か': { h: [2], k: [], tip: 'か 右上多一點，轉角圓；カ 沒有那一點，轉角尖。' },
    'き': { h: [3], k: [], tip: 'き 下面多一個彎；キ 只有兩橫一斜，下面是空的。' },
    'や': { h: [1], k: [], tip: 'や 上面多一小點，第一筆彎回來；ヤ 只有兩筆，轉角尖。' },
    'せ': { h: [1], k: [0], tip: 'せ 右邊有一豎穿過橫線；セ 右邊沒有豎，橫線到底往內折。' },
    'も': { h: [0], k: [2], tip: 'も 的直筆穿出最上面，尾巴往上勾；モ 的直筆從上橫線開始，沒有穿出去，尾巴是平的。' },
    'こ': { h: [], k: [0], tip: 'こ 兩筆分開，左右都沒封口；コ 右邊有直線連起來。' },
    'に': { h: [0], k: [], tip: 'に 左邊有一豎；ニ 只有兩橫。' },
    'う': { h: [], k: [1], tip: 'う 是一點加一個大彎；ウ 左邊多一小豎，像蓋子，轉角尖。' },
    'け': { h: [0], k: [0], tip: 'け 左邊是獨立的一豎；ケ 左邊是斜撇，橫線從撇上接出去。' },
  };
  const lookOf = k => LOOK[toHira(strip(k)[0])] || null;
  const isSame = k => !!(lookOf(k) || {}).same;
  const scriptTip = k => (lookOf(k) || { tip: '通則：平假名多是圓弧，片假名多是直線和尖角。' }).tip;

  function tipFor(a, b) {
    if (a !== b && toKata(a) === toKata(b)) return scriptTip(a);
    if (TIPS[a + b] || TIPS[b + a]) return TIPS[a + b] || TIPS[b + a];
    if (a.length === 1 && b.length === 1 && strip(a) === strip(b)) return '同一個字形，差別在右上角：沒有點、兩點（濁音）、小圈（半濁音）。';
    if (a.length === 2 && b.length === 2 && a[0] === b[0]) return '前面的字相同，看右下小字決定母音。';
    return '';
  }

  /* ================= 單字庫（以旅遊、生活會看到的字為主） ================= */
  const WORDS = `
トイレ=廁所|ホテル=飯店|タクシー=計程車|バス=公車|コンビニ=便利商店|スーパー=超市|レストラン=餐廳|カフェ=咖啡廳|メニュー=菜單|ビール=啤酒
コーヒー=咖啡|ラーメン=拉麵|カレー=咖哩|パン=麵包|ケーキ=蛋糕|アイス=冰品|チーズ=起司|サラダ=沙拉|ハンバーガー=漢堡|ジュース=果汁
ミルク=牛奶|バター=奶油|トマト=番茄|バナナ=香蕉|レモン=檸檬|メロン=哈密瓜|オレンジ=柳橙|ワイン=葡萄酒|スープ=湯|ソース=醬汁
ナイフ=刀子|フォーク=叉子|スプーン=湯匙|コップ=杯子|テーブル=桌子|ドア=門|エレベーター=電梯|エスカレーター=手扶梯|ロッカー=置物櫃|ホーム=月台
チケット=票|パスポート=護照|カード=卡片|レジ=收銀台|セール=特賣|サイズ=尺寸|シャツ=襯衫|ズボン=褲子|スカート=裙子|コート=大衣
ネクタイ=領帶|カメラ=相機|テレビ=電視|パソコン=電腦|スマホ=智慧型手機|アプリ=應用程式|ゲーム=遊戲|アニメ=動畫|マンガ=漫畫|ニュース=新聞
ニンニク=大蒜|シャンプー=洗髮精|ソファ=沙發|ツアー=旅行團|シーツ=床單|ノート=筆記本|ペン=筆|クリーム=鮮奶油|クーポン=優惠券|ポイント=點數
ワイシャツ=白襯衫|ウイスキー=威士忌|ヨーグルト=優格|マヨネーズ=美乃滋|ヌードル=麵條|ユーロ=歐元|アメリカ=美國|フランス=法國|ドイツ=德國|イギリス=英國
ロンドン=倫敦|スキー=滑雪|テニス=網球|サッカー=足球|プール=泳池|ギター=吉他|ピアノ=鋼琴|マイク=麥克風|イヤホン=耳機|スピーカー=喇叭
パーティー=派對|チェック=檢查|フィルム=底片|ウェブ=網路|シェア=分享|キャンセル=取消|チョコレート=巧克力|キャベツ=高麗菜|ギョーザ=煎餃|リュック=後背包
シャワー=淋浴|ニューヨーク=紐約|ルール=規則|セット=套餐|ベッド=床|マッサージ=按摩|ネット=網路|ムース=慕斯|ヘルメット=安全帽|モデル=模特兒
えき=車站|みなみ=南|きた=北|ひがし=東|にし=西|でぐち=出口|いりぐち=入口|きっぷ=車票|でんしゃ=電車|ちかてつ=地下鐵
くうこう=機場|ひこうき=飛機|みち=道路|はし=橋／筷子|まち=城鎮|みせ=商店|さかな=魚|にく=肉|やさい=蔬菜|たまご=蛋
ごはん=飯|みず=水|おちゃ=茶|さけ=酒／鮭魚|しお=鹽|さとう=砂糖|しょうゆ=醬油|みそ=味噌|わさび=山葵|てんぷら=天婦羅
うどん=烏龍麵|そば=蕎麥麵|すし=壽司|とんかつ=炸豬排|おにぎり=飯糰|からあげ=日式炸雞|やきとり=串燒雞肉|おこのみやき=大阪燒|ぎゅうどん=牛丼|せんべい=仙貝
あめ=雨／糖果|ゆき=雪|くもり=陰天|はれ=晴天|さくら=櫻花|はな=花|やま=山|かわ=河|うみ=海|そら=天空
いぬ=狗|ねこ=貓|とり=鳥|うさぎ=兔子|くるま=車|かさ=雨傘|かばん=包包|くつ=鞋子|ぼうし=帽子|めがね=眼鏡
とけい=時鐘|かぎ=鑰匙|まど=窗戶|へや=房間|ふろ=浴池|おんせん=溫泉|ほん=書|てがみ=信|しゃしん=照片|おみやげ=伴手禮
あさ=早上|ひる=中午|よる=晚上|きょう=今天|あした=明天|きのう=昨天|いま=現在|ひだり=左|みぎ=右|まえ=前面
おとな=大人|こども=小孩|ともだち=朋友|せんせい=老師|かぞく=家人|おばさん=阿姨|おばあさん=奶奶|おじさん=叔叔|おじいさん=爺爺|びょういん=醫院
やすい=便宜|たかい=貴／高|おおきい=大的|ちいさい=小的|あつい=熱|さむい=冷|おいしい=好吃|からい=辣|あまい=甜|むずかしい=困難
ありがとう=謝謝|すみません=不好意思|おはよう=早安|こんばんは=晚安（見面時）|いくら=多少錢|ください=請給我|ゆうびんきょく=郵局|ぎんこう=銀行|りょこう=旅行|りょうり=料理
えいぎょう=營業|きんえん=禁菸|むりょう=免費|わりびき=折扣|ちゅうい=注意|きけん=危險|ひじょうぐち=緊急出口|のりば=乘車處|うけつけ=櫃台|まんせき=客滿
ざっし=雜誌|がっこう=學校|けっこん=結婚|みっつ=三個|にゅうじょう=入場|ひゃくえん=一百日圓|きって=郵票|ぬの=布|れいぞうこ=冰箱|ろうそく=蠟燭
`.trim().split(/[|\n]/).map(s => { const [w, m] = s.split('='); return { w, m, t: tokenize(w) }; });

  function tokenize(w) {
    const out = [];
    for (let i = 0; i < w.length; i++) {
      const two = w.substr(i, 2);
      if (two.length === 2 && ITEMS[two]) { out.push(two); i++; } else out.push(w[i]);
    }
    return out;
  }
  // 逐字拼法：長音照寫（koohii、toukyou），讓每個假名都對得回去
  function romanize(tokens, bySound) {
    let s = '';
    tokens.forEach((t, i) => {
      if (t === 'ー') { s += (/[aiueo]$/.exec(s) || [''])[0]; return; }
      if (t === 'っ' || t === 'ッ') {
        const n = ITEMS[tokens[i + 1]]; s += n ? (n.romaji.startsWith('ch') ? 't' : n.romaji[0]) : ''; return;
      }
      const it = ITEMS[t], next = ITEMS[tokens[i + 1]];
      if (!it) return;
      s += bySound ? it.sound : it.romaji;
      if (it.romaji === 'n' && next && /^[aiueoy]/.test(next.romaji)) s += "'";
    });
    return s;
  }

  /* ================= 打字判定 ================= */
  // 每個音可接受的拼法（標準式、日本式、輸入法打法都算對）
  const ALT = {
    shi: ['si'], chi: ['ti'], tsu: ['tu'], fu: ['hu'], ji: ['zi'], zu: [], wo: ['o'], n: ['nn', 'm'],
    sha: ['sya'], shu: ['syu'], sho: ['syo'], cha: ['tya', 'cya'], chu: ['tyu', 'cyu'], cho: ['tyo', 'cyo'],
    ja: ['jya', 'zya'], ju: ['jyu', 'zyu'], jo: ['jyo', 'zyo'], she: ['sye'], je: ['jye', 'zye'], che: ['tye', 'cye'],
  };
  const ALT_KEY = { 'ぢ': ['ji', 'di', 'zi'], 'ヂ': ['ji', 'di', 'zi'], 'づ': ['zu', 'du', 'dzu'], 'ヅ': ['zu', 'du', 'dzu'],
    'ティ': ['ti', 'thi'], 'ディ': ['di', 'dhi'], 'ウィ': ['wi', 'ui'], 'ウェ': ['we', 'ue'], 'ウォ': ['wo', 'uo', 'who'] };
  const spellings = k => ALT_KEY[k] || [ITEMS[k].romaji, ...(ALT[ITEMS[k].romaji] || [])];
  const normType = s => s.toLowerCase().replace(/[āâ]/g, 'aa').replace(/[īî]/g, 'ii').replace(/[ūû]/g, 'uu').replace(/[ēê]/g, 'ee').replace(/[ōô]/g, 'ou')
    .replace(/[^a-z-]/g, '');
  // 單字每一拍可接受的拼法
  function pieces(tokens) {
    let v = '';
    return tokens.map((t, i) => {
      const prev = v, next = ITEMS[tokens[i + 1]];
      if (t === 'ー') return [prev, '-', ...(prev === 'o' ? ['u'] : prev === 'e' ? ['i'] : [])];
      if (t === 'っ' || t === 'ッ') { const f = new Set(next ? spellings(next.key).map(x => x[0]) : ['']); if (f.has('c')) f.add('t'); return [...f]; }
      const it = ITEMS[t]; v = it.vowel || v;
      const o = spellings(t).slice();
      if (prev === 'o' && it.romaji === 'u') o.push('o', '-'); // とう：tou／too 都算讀出長音
      if (prev === 'e' && it.romaji === 'i') o.push('e', '-');
      if (prev === it.romaji) o.push('-');
      return o;
    });
  }
  /* 回傳 { ok, at, typed }：答錯時 at 是出錯的那一拍，typed 是那一拍實際打的內容 */
  function checkWord(word, text) {
    text = normType(text);
    const P = pieces(word.t), all = [P, ...(word.w === 'こんばんは' ? [[...P.slice(0, -1), ['wa']]] : [])];
    const re = p => p.map(a => '(?:' + a.join('|') + ')').join('');
    if (all.some(p => new RegExp('^' + re(p) + '$').test(text))) return { ok: true };
    const hits = [];
    P.forEach((_, i) => {
      const m = new RegExp('^' + re(P.slice(0, i)) + '([a-z-]*?)' + re(P.slice(i + 1)) + '$').exec(text);
      if (m) hits.push({ ok: false, at: i, typed: m[1], known: !!byRomaji(m[1], scriptOf(word.t)) });
    });
    // 先看是不是漏了促音、長音，再看是不是把某個字認成別的字
    if (hits.length) return hits.find(h => h.typed === '' && !ITEMS[word.t[h.at]]) || hits.find(h => h.known) || hits.find(h => h.typed === '') || hits.find(h => ITEMS[word.t[h.at]]) || hits[0];
    let at = 0; while (at < P.length - 1 && new RegExp('^' + re(P.slice(0, at + 1))).test(text)) at++;
    return { ok: false, at, typed: null };
  }
  const scriptOf = t => (t.map(k => ITEMS[k]).find(Boolean) || {}).script;
  const byRomaji = (text, script) => Object.keys(ITEMS).find(k => ITEMS[k].script === script && spellings(k).includes(text));
  const checkGlyph = (key, text) => {
    text = normType(text);
    return { ok: spellings(key).includes(text), picked: byRomaji(text, ITEMS[key].script) || null };
  };

  /* 聽寫直接打假名時的判定。t 是正解的拍（['シャ','ツ']），指出第一個錯的拍、打成什麼、或漏了哪一拍 */
  const checkKana = (t, text) => {
    const got = tokenize(text);
    if (text === t.join('')) return { ok: true };
    const miss = got.length === t.length - 1 ? t.findIndex((_, i) => t.filter((x, j) => j !== i).join('') === text) : -1;
    if (miss >= 0) return { ok: false, at: miss, typed: '', picked: null };
    let at = 0; while (at < t.length - 1 && got[at] === t[at]) at++;
    return { ok: false, at, typed: null, picked: ITEMS[got[at]] ? got[at] : null };
  };

  /* ================= 題型 ================= */
  // input：type 打字（讀音題打拼音，聽寫題打假名）、draw 手寫
  const TYPES = {
    read:    { name: '認讀', skill: 'r', input: 'type', target: () => 2000 },
    recall:  { name: '默寫', skill: 'c', input: 'draw', target: () => 2500 },
    pair:    { name: '平片互換', skill: 'p', input: 'draw', target: () => 2500 },
    listen:  { name: '單音聽寫', skill: 'l', input: 'draw', audio: true, target: () => 2500 },
    wread:   { name: '單字解碼', skill: 'r', input: 'type', word: true, target: n => 2000 + 800 * n },
    wlisten: { name: '單字聽寫', skill: 'l', input: 'draw', word: true, audio: true, target: n => 2500 + 900 * n },
  };
  const SKILLS = { r: '認讀', c: '默寫', l: '聽辨', p: '平片互換' };
  const MODES = {
    mix:    { name: '智慧混合', types: { read: 3, recall: 2, listen: 2, pair: 1, wread: 3, wlisten: 1 } },
    read:   { name: '認讀', types: { read: 1 } },
    recall: { name: '默寫', types: { recall: 1 } },
    listen: { name: '單音聽寫', types: { listen: 1 } },
    word:   { name: '單字解碼', types: { wread: 1 } },
    dict:   { name: '單字聽寫', types: { wlisten: 1 } },
    pair:   { name: '平片互換', types: { pair: 1 } },
    tricky: { name: '易混字', types: { read: 1, recall: 1 }, tricky: true },
    look:   { name: '平片分辨', types: { read: 1 }, look: true },
  };
  // 同音的 ぢ、づ、を 不考聽寫，聽不出是哪一個
  const DUP = new Set([...'ぢづをヂヅヲ', 'ウォ']);

  /* 出題比例：答得快、答對但慢、答錯的字，各自被抽到的相對機率。最低也有 1，學會的字不會消失 */
  const FOCUS = { even: [1, 2, 4], normal: [1, 4, 12], weak: [1, 6, 30] };
  const FRESH = { few: 0.15, normal: 0.4, many: 0.7 };      // 還有沒考過的字時，新字占幾成

  /* ================= 引擎 ================= */
  const DAY = 86400000;
  class Engine {
    constructor(stats, opts = {}) {
      this.stats = stats || {};
      this.rand = opts.rand || Math.random;
      this.now = opts.now || Date.now;
      this.scope = opts.scope || ['h_base', 'k_base', 'h_daku', 'k_daku'];
      this.audio = opts.audio !== false;
      this.hear = opts.hear || 'draw';                        // 聽寫預設用手寫 draw 或打字 type
      this.draw = opts.draw !== false;                        // 關掉手寫時，默寫類題目不出
      this.both = ['h', 'k'].every(s => this.scope.some(g => g[0] === s));   // 平假名、片假名混著練
      this.types = opts.types || null;                        // 智慧混合只出這些題型；null 為全部
      this.focus = FOCUS[opts.focus] || FOCUS.normal;
      this.fresh = FRESH[opts.fresh] || FRESH.normal;
      this.reset();
    }
    reset() { this.recent = []; this.recentWords = []; this.retry = []; this.count = 0; this.since = 2; }

    keys() { return Object.keys(ITEMS).filter(k => this.scope.includes(ITEMS[k].group)); }
    words() {
      const on = new Set(this.keys());
      return WORDS.filter(w => w.t.every(t => SPECIAL[t] || on.has(t)));
    }

    /* 熟練度：0～1，越久沒碰越會衰退（越熟衰退越慢） */
    strength(key, skill) {
      const st = this.stats[key] && this.stats[key][skill];
      if (!st) return null;
      const days = Math.max(0, this.now() - st.at) / DAY;
      return st.s * Math.exp(-days / (2 + 28 * st.s * st.s));
    }
    overall(key) {
      const v = Object.keys(SKILLS).map(s => this.strength(key, s)).filter(x => x !== null);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    }
    /* 0 答得快（少出）、1 慢或不穩（適中）、2 最近一次答錯（多出）、null 沒考過。
       久沒碰熟練度會衰退，答得快的字過一陣子會自己回到 1 */
    tier(key, skill) {
      const st = this.stats[key] && this.stats[key][skill];
      if (!st) return null;
      return st.miss ? 2 : !st.slow && this.strength(key, skill) >= 0.45 ? 0 : 1;
    }
    weight(key, skill) { return this.focus[this.tier(key, skill) ?? 1]; }
    wordWeight(w, skill) {
      const ws = w.t.map(t => this.weight(t, skill));
      return 0.6 * Math.max(...ws) + 0.4 * ws.reduce((a, b) => a + b, 0) / ws.length;
    }

    pick(list, weightFn) {
      const ws = list.map(weightFn), tot = ws.reduce((a, b) => a + b, 0);
      let r = this.rand() * tot;
      for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
      return list[list.length - 1];
    }
    /* 單字母：先決定出新字還是考過的字，考過的字才不會被大量新字淹沒 */
    pickKey(pool, skill) {
      const fresh = pool.filter(k => this.tier(k, skill) === null), seen = pool.filter(k => this.tier(k, skill) !== null);
      const p = !seen.length ? 1 : !fresh.length ? 0 : Math.max(this.fresh, 1 - seen.length / 10);
      return this.rand() < p ? fresh[Math.floor(this.rand() * fresh.length)] : this.pick(seen, k => this.weight(k, skill));
    }
    shuffle(a) {
      a = a.slice();
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    }

    /* ---- 產生指定題目 ---- */
    make(type, target) {
      const T = TYPES[type], q = { type, skill: T.skill, name: T.name, target, input: T.input };
      if (T.audio) q.input = this.draw && this.hear === 'draw' ? 'draw' : 'type';
      if (T.word) {
        return Object.assign(q, { word: target, write: target.w, limit: T.target(target.t.length), say: target.w, answer: romanize(target.t), prompt: type === 'wread' ? target.w : '' });
      }
      const it = ITEMS[target];
      Object.assign(q, { key: target, limit: T.target(1), say: toKata(target), answer: it.romaji });
      q.write = type === 'pair' ? (it.script === 'h' ? toKata(target) : toHira(target)) : target;   // 手寫題要寫的字
      q.pick = type === 'read' && this.both;                  // 混合時還要答出是平假名還是片假名
      q.prompt = type === 'recall' ? it.romaji : type === 'listen' ? '' : target;
      return q;
    }

    /* ---- 依權重挑下一題 ---- */
    next(modeId) {
      const mode = MODES[modeId];
      this.count++;
      const words = this.words();
      let keys = this.keys();
      if (mode.tricky) {
        const tr = keys.filter(k => TRICKY.has(k));
        if (tr.length) keys = tr;
      }
      if (mode.look) { const l = keys.filter(k => LOOK[toHira(k)] && !isSame(k)); if (l.length) keys = l; }
      const pairable = keys.filter(k => ITEMS[k].kind !== 'ext' && !isSame(k));   // 外來語音沒有平假名寫法
      let types = Object.keys(mode.types).filter(t => (modeId !== 'mix' || !this.types || this.types.includes(t)) && (this.audio || !TYPES[t].audio) && (this.draw || !['recall', 'pair'].includes(t)) && (!TYPES[t].word || words.length >= 4)
        && (t !== 'pair' || (pairable.length && (this.both || modeId !== 'mix'))));
      if (!types.length) types = ['read'];

      // 1) 答錯的題目隔幾題後優先回來；中間至少隔 2 題，留三分之二給其他字
      const ri = this.since < 2 ? -1 : this.retry.findIndex(r => r.due <= this.count && types.includes(r.type));
      if (ri >= 0) {
        const r = this.retry.splice(ri, 1)[0];
        const q = this.make(r.type, r.target); q.retry = r.stage; q.gap = r.gap; this.since = 0;
        this.remember(q); return q;
      }
      this.since++;
      // 2) 題型：弱的能力多出一點
      const type = this.pick(types, t => {
        const sk = TYPES[t].skill;
        const avg = keys.reduce((a, k) => a + this.weight(k, sk), 0) / keys.length;
        return mode.types[t] * (0.35 + avg / this.focus[2]);
      });
      // 3) 字／單字：依熟練度權重抽，避開剛出過的
      const sk = TYPES[type].skill;
      let target;
      if (TYPES[type].word) {
        const pool = words.filter(w => !this.recentWords.includes(w.w));
        target = this.pick(pool.length ? pool : words, w => this.wordWeight(w, sk));
      } else {
        const base = type === 'pair' ? pairable : type === 'listen' ? keys.filter(k => !DUP.has(k)) : keys, pool = base.filter(k => !this.recent.includes(k));
        target = this.pickKey(pool.length ? pool : base, sk);
      }
      const q = this.make(type, target);
      this.remember(q); return q;
    }
    remember(q) {
      if (q.key) { this.recent.push(q.key); if (this.recent.length > 4) this.recent.shift(); }
      else { this.recentWords.push(q.word.w); if (this.recentWords.length > 15) this.recentWords.shift(); }
    }

    /* ---- 計分 ---- */
    bump(key, skill, ok, speed, scale = 1) {
      if (!ITEMS[key] && !SPECIAL[key]) return;
      const e = this.stats[key] = this.stats[key] || {};
      const now = this.now(), prev = this.strength(key, skill);
      const st = e[skill] = e[skill] || { s: 0, n: 0, w: 0, at: now };
      let s = prev === null ? 0.3 : prev;
      if (!ok) { s *= 1 - 0.55 * scale; st.w++; }
      else if (speed === 'fast') s += (1 - s) * 0.35 * scale;
      else if (speed === 'ok') s += (1 - s) * 0.18 * scale;
      else s += Math.max(0, 0.55 - s) * 0.3 * scale;         // 答對但很慢：最多只算半熟
      st.s = s; st.n++; st.at = now; st.miss = ok ? 0 : 1; st.slow = ok && speed === 'slow' ? 1 : 0;
    }
    speedOf(q, ms) {
      if (ms == null) return 'ok';                            // 中途切出 App，時間不計
      return ms <= q.limit ? 'fast' : ms <= q.limit * 2.2 ? 'ok' : 'slow';
    }
    /* a：{ ok, picked } 單一假名；{ ok, at, typed } 單字；{ ok:false, giveUp:true } 不會。
       回傳 { ok, speed, blame:[{key,picked}] } */
    grade(q, a, ms) {
      const speed = a.hint ? 'slow' : this.speedOf(q, ms), ok = a.ok, blame = [];   // 先聽了提示才答對，只算半熟
      if (ok) {
        if (q.key) this.bump(q.key, q.skill, true, speed);
        else new Set(q.word.t).forEach(t => this.bump(t, q.skill, true, speed, 0.5));
      } else if (a.giveUp) {
        if (q.key) blame.push({ key: q.key, picked: null });
        else new Set(q.word.t).forEach(t => blame.push({ key: t, picked: null, scale: 0.4 }));
      } else if (q.key) blame.push({ key: q.key, picked: a.picked || null, scale: a.onlyScript ? 0.5 : 1 });   // 音對、只有平片選錯，扣一半
      else {
        // 只怪出錯的那一拍，並推回看成了哪個字
        const key = q.word.t[a.at];
        blame.push({ key, picked: a.picked || (ITEMS[key] && a.typed && byRomaji(a.typed, ITEMS[key].script)) || null, short: a.typed === '' });
      }
      blame.forEach(b => {
        this.bump(b.key, q.skill, false, speed, b.scale);
        if (ITEMS[b.picked] && ITEMS[b.key] && b.picked !== b.key && ITEMS[b.picked].script === ITEMS[b.key].script) {
          const e = this.stats[b.key]; e.x = e.x || {}; e.x[b.picked] = (e.x[b.picked] || 0) + 1;   // 記住「把誰當成誰」
          if (this.stats[b.picked] && this.stats[b.picked][q.skill]) this.stats[b.picked][q.skill].s *= 0.85;
        }
      });
      const again = (stage, gap) => {
        this.retry = this.retry.filter(r => r.type !== q.type || r.target !== q.target);
        this.retry.push({ type: q.type, target: q.target, stage, gap, due: this.count + gap }); this.last = gap;
      };
      this.last = null;
      if (ok && a.hint) again(1, 5);
      else if (!ok) again(1, q.gap && q.retry === 1 ? Math.min(q.gap * 2, 12) : 3);   // 連錯就把間隔拉長，免得卡在同幾個字
      else if (q.retry === 1) again(2, 8);
      return { ok, speed, blame, again: this.last, tier: q.key ? this.tier(q.key, q.skill) : ok ? (speed === 'slow' ? 1 : 0) : 2 };
    }

    /* ---- 診斷：範圍內每個清音各認一次（沒選清音才測全部） ---- */
    diagnostic() { const all = this.keys(), b = all.filter(k => ITEMS[k].kind === 'base'); return this.shuffle(b.length ? b : all).map(k => ['read', k]); }

    /* ---- 檢定：固定配題、均勻抽樣，不看熟練度，結果才公平 ---- */
    exam() {
      const keys = this.shuffle(this.keys()), tricky = keys.filter(k => TRICKY.has(k));
      const used = new Set();
      const take = (list, n) => { const o = []; for (const k of list) { if (o.length >= n) break; if (!used.has(k)) { used.add(k); o.push(k); } } return o; };
      const words = this.shuffle(this.words());
      const plan = [...take(tricky, 6).map(k => ['read', k]), ...take(keys, this.draw ? 5 : 12).map(k => ['read', k])];
      if (this.draw) plan.push(...take(keys, this.both ? 4 : 7).map(k => ['recall', k]), ...take(keys.filter(k => this.both && ITEMS[k].kind !== 'ext' && !isSame(k)), 3).map(k => ['pair', k]));
      plan.push(...words.splice(0, this.audio ? 7 : 12).map(w => ['wread', w]));
      if (this.audio) plan.push(...take(keys.filter(k => !DUP.has(k)), 3).map(k => ['listen', k]), ...words.splice(0, 2).map(w => ['wlisten', w]));
      return this.shuffle(plan);
    }
    examReport(log) {
      const med = a => { a = a.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
      const dim = (id, name, types, needAcc, needMs) => {
        const l = log.filter(x => types.includes(x.type));
        if (!l.length) return null;
        const acc = l.filter(x => x.ok).length / l.length;
        // 單字題換算成「每個假名」的秒數，才能和單字長度無關
        const ms = med(l.filter(x => x.ok).map(x => x.ms == null ? null : x.ms / (types[0] === 'wread' ? x.len : 1)));
        const okAcc = acc >= needAcc, okMs = !needMs || (ms !== null && ms <= needMs);
        return { id, name, acc, ms, needAcc, needMs, okAcc, okMs, pass: okAcc && okMs, n: l.length };
      };
      const dims = [
        dim('glyph', '認讀假名', ['read'], 0.9, 2000),
        dim('write', '寫得出來', ['recall', 'pair'], 0.8, 0),
        dim('word', '讀出單字', ['wread'], 0.85, 1500),
        dim('ear', '聽得出來', ['listen', 'wlisten'], 0.75, 0),
      ].filter(Boolean);
      const accOk = dims.every(d => d.okAcc), all = dims.every(d => d.pass);
      return { dims, level: all ? 'pass' : accOk ? 'slow' : 'retry' };
    }
  }

  return { ITEMS, TABLE, GROUPS, SPECIAL, ORIGIN, CONF, TRICKY, WORDS, TYPES, SKILLS, MODES, FOCUS, FRESH, Engine,
    LOOK, isSame, scriptTip, tokenize, romanize, tipFor, checkGlyph, checkWord, checkKana, spellings, byRomaji, toKata, toHira };
});
