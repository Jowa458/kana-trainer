/* 出題引擎測試：node test.js */
const assert = require('assert');
const K = require('./engine.js');
const { ITEMS, WORDS, SPECIAL, ORIGIN, Engine, romanize, tokenize, checkGlyph, checkWord, byRomaji, MODES } = K;
const all = Object.keys(K.GROUPS);
let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let clock = 1.8e12; const now = () => clock;
const mk = (stats = {}, o = {}) => new Engine(stats, { rand, now, scope: all, ...o });

// 資料
assert.equal(Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'base').length, 92);
Object.keys(ITEMS).filter(k => ITEMS[k].kind === 'base').forEach(k => assert(ORIGIN[k], k));
assert.equal(new Set(WORDS.map(w => w.w)).size, WORDS.length, '單字重複');
WORDS.forEach(w => { assert(w.m, w.w); w.t.forEach(t => assert(ITEMS[t] || SPECIAL[t], w.w + ' 含未知假名 ' + t)); });
const R = w => romanize(tokenize(w));
assert.deepEqual(['コーヒー', 'きっぷ', 'でんしゃ', 'きんえん', 'パーティー', 'とうきょう', 'マッチ'].map(R),
  ['koohii', 'kippu', 'densha', "kin'en", 'paatii', 'toukyou', 'matchi']);

// 打字判定：每個假名、每個單字的標準拼法都要算對
Object.keys(ITEMS).forEach(k => assert(checkGlyph(k, ITEMS[k].romaji).ok, k));
const W = w => ({ w, t: tokenize(w) }), T = (w, s) => checkWord(W(w), s);
WORDS.forEach(w => assert(checkWord(w, romanize(w.t)).ok, w.w + ' ' + romanize(w.t)));
for (const [w, s] of [['コーヒー', 'ko-hi-'], ['コーヒー', 'kōhī'], ['しゃしん', 'syasin'], ['マッチ', 'macchi'], ['きんえん', 'kinnenn'], ['きんえん', "kin'en"],
  ['とけい', 'tokee'], ['きょう', 'kyoo'], ['こんばんは', 'konbanwa'], ['てんぷら', 'tempura'], ['チケット', 'TIKETTO'], ['パーティー', 'paatii'], ['おおきい', 'ookii']]) assert(T(w, s).ok, w + ' ' + s);
for (const [w, s, at, typed] of [['シャツ', 'shashi', 1, 'shi'], ['きって', 'kite', 1, ''], ['コーヒー', 'kohii', 1, ''], ['おばあさん', 'obasan', 2, ''], ['さかな', 'chikana', 0, 'chi'],
  ['パーティー', 'paachii', 2, 'chi'], ['ねこ', 'reko', 0, 're']]) { const r = T(w, s); assert(!r.ok); assert.equal(r.at, at, w + s + JSON.stringify(r)); assert.equal(r.typed, typed); }
assert.equal(checkGlyph('シ', 'tsu').picked, 'ツ'); assert(checkGlyph('ち', 'ti').ok && !checkGlyph('ティ', 'chi').ok && checkGlyph('ん', 'nn').ok && !checkGlyph('ぬ', '').ok);

// 聽寫打假名：對、換錯字、漏促音、漏長音、大小字打錯，都要指到正確的那一拍
WORDS.forEach(w => assert(K.checkKana(w.t, w.w).ok, w.w));
for (const [w, s, at, typed, picked] of [['シャツ', 'シャシ', 1, null, 'シ'], ['きっぷ', 'きぷ', 1, '', null], ['コーヒー', 'コーヒ', 3, '', null], ['コーヒー', 'コヒー', 1, '', null],
  ['きっぷ', 'きつぷ', 1, null, 'つ'], ['おばあさん', 'おばさん', 2, '', null], ['ねこ', 'ぬこ', 0, null, 'ぬ'], ['ねこ', 'ねこね', 1, null, 'こ']]) {
  const r = K.checkKana(tokenize(w), s); assert(!r.ok); assert.deepEqual([r.at, r.typed, r.picked], [at, typed, picked], w + s + JSON.stringify(r));
}

// 每種模式大量出題
const wrong = q => q.key ? { ok: false, picked: null } : { ok: false, at: 0, typed: 'x' };
for (const mode of Object.keys(MODES)) for (const scope of [all, ['h_base'], ['k_base'], ['h_yoon'], ['k_ext']]) for (const o of [{}, { draw: false }, { audio: false, draw: false }]) {
  const e = mk({}, { scope, ...o });
  for (let i = 0; i < 300; i++) {
    const q = e.next(mode);
    assert(q.key ? ITEMS[q.write] : q.word.t.length); assert(q.limit > 0 && q.answer);
    if (o.draw === false) assert.equal(q.input, 'type');
    if (o.audio === false) assert(!K.TYPES[q.type].audio);
    if (q.type === 'pair') assert.notEqual(ITEMS[q.write].script, ITEMS[q.key].script);
    e.grade(q, rand() < .7 ? { ok: true } : wrong(q), 1500);
  }
}

// 權重：一直答錯的字要明顯更常出現
{
  const e = mk({}, { scope: ['h_base', 'k_base'] }), bad = new Set(['シ', 'ツ', 'ぬ']); const seen = {};
  for (let i = 0; i < 3000; i++) {
    const q = e.next('read'); if (i > 500) seen[q.key] = (seen[q.key] || 0) + 1;
    e.grade(q, { ok: !bad.has(q.key), picked: null }, 900);
  }
  const avg = l => l.reduce((a, k) => a + (seen[k] || 0), 0) / l.length;
  const hard = avg([...bad]), easy = avg(e.keys().filter(k => !bad.has(k)));
  console.log(`弱點字平均出現 ${hard.toFixed(0)} 次，熟字 ${easy.toFixed(0)} 次（${(hard / easy).toFixed(1)} 倍）`);
  assert(hard > easy * 4); assert(e.keys().every(k => seen[k]), '熟字完全沒出現');
}
// 出題比例：快的少、慢的中、錯的多，而且快的一定還會出現；三種強度都要成立
for (const focus of Object.keys(K.FOCUS)) {
  const e = mk({}, { scope: ['h_base'], focus }), keys = e.keys(), wrongs = new Set(keys.slice(0, 4)), slows = new Set(keys.slice(4, 10)), seen = {}, N = 9000;
  for (let i = 0; i < N; i++) {
    const q = e.next('read'); if (i > 500) seen[q.key] = (seen[q.key] || 0) + 1;
    e.grade(q, { ok: !wrongs.has(q.key), picked: null }, slows.has(q.key) ? 9000 : 900);
  }
  const avg = l => l.reduce((a, k) => a + (seen[k] || 0), 0) / l.length;
  const bad = avg([...wrongs]), slow = avg([...slows]), quick = keys.slice(10), fast = avg(quick);
  console.log(`出題比例 ${focus}：快 1、慢 ${(slow / fast).toFixed(1)}、錯 ${(bad / fast).toFixed(1)}；快的字平均每 ${(N / fast).toFixed(0)} 題出現一次`);
  assert(slow > fast * 1.4 && bad > slow * 1.3); assert(quick.every(k => seen[k]));
}
// 還有很多新字沒考過時，剛答對的字也要會再出現
{
  let back = 0; const rounds = 200;
  for (let n = 0; n < rounds; n++) {
    const e = mk(), done = new Set();
    for (let i = 0; i < 40; i++) { const q = e.next('read'); if (i >= 20 && done.has(q.key)) back++; e.grade(q, { ok: true }, 900); done.add(q.key); }
  }
  console.log(`全部答得快時，第二輪 20 題中平均 ${(back / rounds).toFixed(1)} 題是複習`);
  assert(back / rounds > 6 && back / rounds < 16);
}
// 平片混合時認讀題要選平或片；只練一種就不用選，也不出平片互換
{
  const run = scope => { const e = mk({}, { scope }), o = []; for (let i = 0; i < 400; i++) o.push(e.next('mix')); return o; };
  assert(run(['h_base', 'k_base']).every(q => !!q.pick === (q.type === 'read')));
  for (const s of ['h', 'k']) assert(run([s + '_base', s + '_daku']).every(q => !q.pick && q.type !== 'pair' && (q.word ? q.word.t : [q.key]).every(k => SPECIAL[k] || ITEMS[k].script === s)));
  const e = mk(); for (let i = 0; i < 400; i++) { assert(!K.isSame(e.next('pair').key)); const k = e.next('look').key; assert(K.LOOK[K.toHira(k)] && !K.isSame(k), k); }
  assert(['へ', 'ヘ', 'べ', 'ペ'].every(K.isSame) && !K.isSame('り')); assert(K.tipFor('カ', 'か').includes('右上') && K.tipFor('ギャ', 'ぎゃ').includes('下面'));
  assert.equal(mk({}, { scope: ['h_base'] }).exam().length, 30);
}
// 音對但平片選錯：算錯、會重考，但扣得比完全答錯少
{
  const a = mk(), b = mk(), g = a.grade(a.make('read', 'カ'), { ok: false, onlyScript: true }, 900); b.grade(b.make('read', 'カ'), { ok: false }, 900);
  assert(!g.ok && g.again === 3 && a.strength('カ', 'r') > b.strength('カ', 'r'));
}
// 自選題型只影響智慧混合
{
  const e = mk({}, { types: ['recall', 'wread'] }), got = new Set(); for (let i = 0; i < 200; i++) got.add(e.next('mix').type);
  assert.deepEqual([...got].sort(), ['recall', 'wread']); assert.equal(e.next('listen').type, 'listen');
}
// 答錯的題目第 3 題後回來；答對再於 8 題後複查
{
  const e = mk(), q = e.next('read'); e.grade(q, wrong(q), 900);
  const at = []; for (let i = 1; i <= 14; i++) { const n = e.next('read'); if (n.retry) { at.push([i, n.key]); } e.grade(n, { ok: true }, 900); }
  assert.deepEqual(at, [[3, q.key], [11, q.key]]);
}
// 答對但慢，熟練度封頂；久沒練會衰退；熟的衰退較慢
{
  const e = mk(); for (let i = 0; i < 50; i++) { e.bump('あ', 'r', true, 'slow'); e.bump('い', 'r', true, 'fast'); }
  assert(e.strength('あ', 'r') <= .55); assert(e.strength('い', 'r') > .95);
  clock += 7 * 864e5;
  assert(e.strength('い', 'r') > .75 && e.strength('あ', 'r') < .35);
}
// 單字答錯只怪看錯的那個字，並記住搞混對象
{
  const e = mk(), w = WORDS.find(w => w.w === 'シャツ'), q = e.make('wread', w);
  e.grade(q, checkWord(w, 'shashi'), 2000);
  assert.deepEqual(Object.keys(e.stats), ['ツ']); assert.equal(e.stats['ツ'].x['シ'], 1);
}
// 聽過提示才答對：熟練度封頂，而且會再考
{
  const e = mk(); for (let i = 0; i < 40; i++) { const q = e.make('read', 'あ'); e.grade(q, { ok: true, hint: true }, 100); }
  assert(e.strength('あ', 'r') <= .55); assert.equal(e.retry.length, 1);
}
// 聽寫可切換手寫／打字；關掉手寫就一律打字
assert.deepEqual([['draw', true], ['type', true], ['draw', false]].map(([hear, draw]) => ['listen', 'wlisten'].map(t => mk({}, { hear, draw }).make(t, t === 'listen' ? 'あ' : WORDS[0]).input).join()),
  ['draw,draw', 'type,type', 'type,type']);
// 檢定
for (const audio of [true, false]) for (const draw of [true, false]) {
  const e = mk({}, { audio, draw, scope: ['h_base', 'k_base', 'h_daku', 'k_daku'] }), p = e.exam();
  assert.equal(p.length, 30); if (!audio) assert(!p.some(x => K.TYPES[x[0]].audio));
  const log = ms => p.map(([type, t]) => ({ type, ok: true, ms, len: t.t ? t.t.length : 1 }));
  assert.equal(e.examReport(log(900)).level, 'pass'); assert.equal(e.examReport(log(9000)).level, 'slow');
  assert.equal(e.examReport(log(900).map(x => ({ ...x, ok: false }))).level, 'retry');
}
console.log(`全部通過：${Object.keys(ITEMS).length} 個假名、${WORDS.length} 個單字`);
