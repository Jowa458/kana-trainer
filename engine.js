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
  function tipFor(a, b) {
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
  // 聽起來是否相同：おう＝おお、えい＝ええ
  const heard = tokens => romanize(tokens, true).replace(/ou/g, 'oo').replace(/ei/g, 'ee');

  /* ================= 題型 ================= */
  const TYPES = {
    read:    { name: '認讀', skill: 'r', target: () => 2000 },
    recall:  { name: '回想', skill: 'c', target: () => 2300 },
    listen:  { name: '聽辨', skill: 'l', target: () => 3000, audio: true },
    pair:    { name: '平片互換', skill: 'p', target: () => 2300 },
    wread:   { name: '單字解碼', skill: 'r', target: n => 1500 + 600 * n, word: true },
    wlisten: { name: '單字聽辨', skill: 'l', target: n => 2500 + 500 * n, word: true, audio: true },
    spell:   { name: '拼字', skill: 'c', target: n => 2500 + 1300 * n, word: true },
  };
  const SKILLS = { r: '認讀', c: '回想', l: '聽辨', p: '平片互換' };
  const MODES = {
    mix:    { name: '智慧混合', types: { read: 3, recall: 2, listen: 1.5, pair: 1.2, wread: 3, wlisten: 1, spell: 1.2 } },
    read:   { name: '認讀', types: { read: 1 } },
    recall: { name: '回想', types: { recall: 1 } },
    pair:   { name: '平片互換', types: { pair: 1 } },
    tricky: { name: '易混字', types: { read: 1, recall: 1 }, tricky: true },
    word:   { name: '單字解碼', types: { wread: 1 } },
    spell:  { name: '拼字', types: { spell: 1 } },
    listen: { name: '聽辨', types: { listen: 1, wlisten: 1 } },
  };

  /* ================= 引擎 ================= */
  const DAY = 86400000;
  class Engine {
    constructor(stats, opts = {}) {
      this.stats = stats || {};
      this.rand = opts.rand || Math.random;
      this.now = opts.now || Date.now;
      this.scope = opts.scope || ['h_base', 'k_base', 'h_daku', 'k_daku'];
      this.audio = opts.audio !== false;
      this.reset();
    }
    reset() { this.recent = []; this.recentWords = []; this.retry = []; this.count = 0; this.wasRetry = false; }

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
    /* 出題權重：越弱越高；熟的仍保留少量機會 */
    weight(key, skill) {
      const s = this.strength(key, skill);
      const w = 0.04 + Math.pow(1 - (s === null ? 0.35 : s), 2);
      const st = this.stats[key] && this.stats[key][skill];
      return st && st.miss ? w * 1.6 : w;                 // 最近一次答錯
    }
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
    shuffle(a) {
      a = a.slice();
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    }

    /* 干擾選項：形近字 + 你自己以前搞混過的字優先 */
    distractors(key, n, reject) {
      const it = ITEMS[key], conf = CONF[key] || new Set();
      const mine = (this.stats[key] && this.stats[key].x) || {};
      const on = new Set(this.scope);
      let pool = Object.keys(ITEMS).filter(k => {
        const o = ITEMS[k];
        return k !== key && o.script === it.script && (on.has(o.group) || o.group === it.group)
          && o.sound !== it.sound && o.romaji !== it.romaji && !(reject && reject(k));
      });
      const out = [];
      while (out.length < n && pool.length) {
        const p = this.pick(pool, k => {
          const o = ITEMS[k];
          return 0.08 + (conf.has(k) ? 3 : 0) + Math.min(mine[k] || 0, 4) * 3
            + (o.row === it.row ? 0.5 : 0) + (o.vowel === it.vowel && o.kind === it.kind ? 0.25 : 0);
        });
        out.push(p);
        pool = pool.filter(k => k !== p && ITEMS[k].sound !== ITEMS[p].sound && ITEMS[k].romaji !== ITEMS[p].romaji);
      }
      return out;
    }

    /* 單字的錯誤選項：只改一個地方，記得改了哪個字，答錯才知道該怪誰 */
    mutate(word, skill, used = []) {
      const t = word.t, r = this.rand();
      const kata = /[ァ-ヶ]/.test(word.w), sokuon = kata ? 'ッ' : 'っ';
      if (r < 0.3) {
        const cand = [];
        t.forEach((k, i) => {
          const it = ITEMS[k], prev = t[i - 1], next = t[i + 1];
          if (k === sokuon) cand.push({ t: t.filter((_, j) => j !== i), from: sokuon });
          if (k === 'ー') cand.push({ t: t.filter((_, j) => j !== i), from: 'ー' });
          if (it && i > 0 && ITEMS[prev] && ITEMS[prev].romaji !== 'n' && /^[kstpc]/.test(it.romaji))
            cand.push({ t: [...t.slice(0, i), sokuon, ...t.slice(i)], from: sokuon });
          if (kata && it && it.vowel && next !== 'ー' && next !== sokuon && !(ITEMS[next] && /^[aiueo]$/.test(ITEMS[next].romaji)))
            cand.push({ t: [...t.slice(0, i + 1), 'ー', ...t.slice(i + 1)], from: 'ー' });
        });
        if (cand.length) return cand[Math.floor(this.rand() * cand.length)];
      }
      let idx = t.map((k, i) => i).filter(i => ITEMS[t[i]]);
      const fresh = idx.filter(i => !used.includes(i));        // 錯處分散在不同位置，逼人讀完整個字
      if (fresh.length) idx = fresh;
      const i = this.pick(idx, j => this.weight(t[j], skill));
      const d = this.distractors(t[i], 1)[0];
      return { t: t.map((k, j) => j === i ? d : k), from: t[i], to: d, at: i };
    }

    /* ---- 產生指定題目 ---- */
    make(type, target) {
      const T = TYPES[type], q = { type, skill: T.skill, name: T.name, target };
      if (!T.word) {
        const it = ITEMS[target];
        q.key = target; q.limit = T.target(1); q.say = toKata(target); q.answer = it.romaji;
        if (type === 'pair') {
          const other = it.script === 'h' ? toKata(target) : toHira(target);
          q.prompt = target;
          q.options = [other, ...this.distractors(other, 3)].map(k => ({ label: k, key: k, ok: k === other }));
        } else {
          q.prompt = type === 'read' ? target : it.romaji;
          q.options = [target, ...this.distractors(target, 3)]
            .map(k => ({ label: type === 'read' ? ITEMS[k].romaji : k, key: k, ok: k === target }));
        }
        q.options = this.shuffle(q.options);
        return q;
      }
      const w = target;
      q.word = w; q.limit = T.target(w.t.length); q.say = w.w; q.answer = romanize(w.t);
      if (type === 'spell') {
        q.prompt = w.m; q.hint = q.answer;
        const sounds = new Set(w.t.filter(t => ITEMS[t]).map(t => ITEMS[t].sound));
        const long = w.t.includes('ー');
        const extra = [];
        for (const k of this.shuffle(w.t.filter(t => ITEMS[t]))) {
          if (extra.length >= 3) break;
          const d = this.distractors(k, 1, x => sounds.has(ITEMS[x].sound) || extra.some(e => ITEMS[e].sound === ITEMS[x].sound)
            || (long && /^[aiueo]$/.test(ITEMS[x].sound)))[0];
          if (d) extra.push(d);
        }
        q.tiles = this.shuffle([...w.t, ...extra]);
        return q;
      }
      const label = t => type === 'wread' ? romanize(t) : t.join('');
      const opts = [{ label: label(w.t), ok: true }], seen = new Set([heard(w.t)]);
      for (let g = 0; g < 200 && opts.length < 4; g++) {
        const m = this.mutate(w, T.skill, opts.map(o => o.at)), h = heard(m.t);
        if (seen.has(h) || opts.some(o => o.label === label(m.t))) continue;
        seen.add(h); opts.push({ label: label(m.t), from: m.from, to: m.to, at: m.at, ok: false });
      }
      q.prompt = type === 'wread' ? w.w : ''; q.options = this.shuffle(opts);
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
      const pairable = keys.filter(k => ITEMS[k].kind !== 'ext');   // 外來語音沒有平假名寫法
      let types = Object.keys(mode.types).filter(t => (this.audio || !TYPES[t].audio) && (!TYPES[t].word || words.length >= 4)
        && (t !== 'pair' || pairable.length));
      if (!types.length) types = ['read'];

      // 1) 答錯的題目隔幾題後優先回來；不連續出，至少留一半給其他字
      const ri = this.wasRetry ? -1 : this.retry.findIndex(r => r.due <= this.count && types.includes(r.type));
      if (ri >= 0) {
        const r = this.retry.splice(ri, 1)[0];
        const q = this.make(r.type, r.target); q.retry = r.stage; q.gap = r.gap; this.wasRetry = true;
        this.remember(q); return q;
      }
      this.wasRetry = false;
      // 2) 題型：弱的能力多出一點
      const type = this.pick(types, t => {
        const sk = TYPES[t].skill;
        const avg = keys.reduce((a, k) => a + this.weight(k, sk), 0) / keys.length;
        return mode.types[t] * (0.35 + avg);
      });
      // 3) 字／單字：依熟練度權重抽，避開剛出過的
      const sk = TYPES[type].skill;
      let target;
      if (TYPES[type].word) {
        const pool = words.filter(w => !this.recentWords.includes(w.w));
        target = this.pick(pool.length ? pool : words, w => this.wordWeight(w, sk));
      } else {
        const base = type === 'pair' ? pairable : keys, pool = base.filter(k => !this.recent.includes(k));
        target = this.pick(pool.length ? pool : base, k => this.weight(k, sk));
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
      st.s = s; st.n++; st.at = now; st.miss = ok ? 0 : 1;
    }
    speedOf(q, ms) {
      if (ms == null) return 'ok';                            // 中途切出 App，時間不計
      return ms <= q.limit ? 'fast' : ms <= q.limit * 2.2 ? 'ok' : 'slow';
    }
    /* res: { option } 選擇題；{ tokens } 拼字題。回傳 { ok, speed, blame:[{key,picked}] } */
    grade(q, res, ms) {
      const speed = this.speedOf(q, ms), blame = [];
      let ok;
      if (q.type === 'spell') {
        ok = res.tokens.join('') === q.word.w;
        if (!ok) q.word.t.forEach((t, i) => { if (res.tokens[i] !== t) blame.push({ key: t, picked: res.tokens[i] }); });
      } else {
        ok = res.option.ok;
        if (!ok) {
          if (q.type === 'pair') blame.push({ key: q.key, picked: null });
          else blame.push(q.key ? { key: q.key, picked: res.option.key } : { key: res.option.from, picked: res.option.to });
        }
      }
      if (ok) {
        if (q.key) this.bump(q.key, q.skill, true, speed);
        else new Set(q.word.t).forEach(t => this.bump(t, q.skill, true, speed, 0.5));
      }
      blame.forEach(b => {
        this.bump(b.key, q.skill, false, speed);
        const same = ITEMS[b.picked] && ITEMS[b.key] && b.picked !== b.key;
        if (same && q.type !== 'spell') {                     // 記住「把誰看成誰」，兩個字都拉高權重
          const e = this.stats[b.key]; e.x = e.x || {}; e.x[b.picked] = (e.x[b.picked] || 0) + 1;
          if (this.stats[b.picked] && this.stats[b.picked][q.skill]) this.stats[b.picked][q.skill].s *= 0.85;
        }
      });
      const again = (stage, gap) => {
        this.retry = this.retry.filter(r => r.type !== q.type || r.target !== q.target);
        this.retry.push({ type: q.type, target: q.target, stage, gap, due: this.count + gap });
      };
      if (!ok) again(1, q.gap && q.retry === 1 ? Math.min(q.gap * 2, 12) : 3);   // 連錯就把間隔拉長，免得卡在同幾個字
      else if (q.retry === 1) again(2, 8);
      return { ok, speed, blame };
    }

    /* ---- 診斷：範圍內每個清音各認一次（沒選清音才測全部） ---- */
    diagnostic() { const all = this.keys(), b = all.filter(k => ITEMS[k].kind === 'base'); return this.shuffle(b.length ? b : all).map(k => ['read', k]); }

    /* ---- 檢定：固定配題、均勻抽樣，不看熟練度，結果才公平 ---- */
    exam() {
      const keys = this.shuffle(this.keys()), tricky = keys.filter(k => TRICKY.has(k));
      const used = new Set();
      const take = (list, n) => { const o = []; for (const k of list) { if (o.length >= n) break; if (!used.has(k)) { used.add(k); o.push(k); } } return o; };
      const words = this.shuffle(this.words());
      const plan = [
        ...take(tricky, 6).map(k => ['read', k]), ...take(keys, 6).map(k => ['read', k]),
        ...take(keys, 4).map(k => ['recall', k]), ...take(keys.filter(k => ITEMS[k].kind !== 'ext'), 4).map(k => ['pair', k]),
        ...words.splice(0, this.audio ? 7 : 10).map(w => ['wread', w]),
      ];
      if (this.audio) plan.push(...words.splice(0, 3).map(w => ['wlisten', w]));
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
        dim('glyph', '單一假名', ['read', 'recall', 'pair'], 0.95, 2300),
        dim('word', '整個單字', ['wread'], 0.85, 1000),
        dim('ear', '聽音選字', ['wlisten', 'listen'], 0.66, 0),
      ].filter(Boolean);
      const accOk = dims.every(d => d.okAcc), all = dims.every(d => d.pass);
      return { dims, level: all ? 'pass' : accOk ? 'slow' : 'retry' };
    }
  }

  return { ITEMS, TABLE, GROUPS, SPECIAL, ORIGIN, CONF, TRICKY, WORDS, TYPES, SKILLS, MODES, Engine,
    tokenize, romanize, heard, tipFor, toKata, toHira };
});
