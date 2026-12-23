/* 出題引擎測試：node test.js */
const assert = require('assert');
const K = require('./engine.js');
const { ITEMS, WORDS, SPECIAL, ORIGIN, Engine, romanize, tokenize, heard, MODES } = K;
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

// 每種模式大量出題：恰一正解、選項不重複、同音字不並列
for (const mode of Object.keys(MODES)) for (const scope of [all, ['h_base'], ['k_base'], ['h_yoon'], ['k_ext']]) {
  const e = mk({}, { scope });
  for (let i = 0; i < 1500; i++) {
    const q = e.next(mode);
    if (q.type === 'spell') {
      const left = q.tiles.slice(); q.word.t.forEach(t => { const j = left.indexOf(t); assert(j >= 0); left.splice(j, 1); });
      left.forEach(x => assert(!q.word.t.some(t => ITEMS[t] && ITEMS[t].sound === ITEMS[x].sound)));
      e.grade(q, { tokens: rand() < .7 ? q.word.t : [...q.word.t].reverse() }, 3000);
    } else {
      assert.equal(q.options.length, 4, `${mode} ${scope} ${q.type} ${q.key || q.word.w} 只有 ${q.options.length} 個選項`);
      assert.equal(q.options.filter(o => o.ok).length, 1);
      assert.equal(new Set(q.options.map(o => o.label)).size, 4);
      if (q.key) assert.equal(new Set(q.options.map(o => ITEMS[o.key].sound)).size, 4);
      e.grade(q, { option: rand() < .7 ? q.options.find(o => o.ok) : q.options[0] }, 1500);
    }
  }
}

// 權重：一直答錯的字要明顯更常出現
{
  const e = mk({}, { scope: ['h_base', 'k_base'] }), bad = new Set(['シ', 'ツ', 'ぬ']); const seen = {};
  for (let i = 0; i < 3000; i++) {
    const q = e.next('read'); if (i > 500) seen[q.key] = (seen[q.key] || 0) + 1;
    e.grade(q, { option: q.options.find(o => o.ok !== bad.has(q.key)) }, 900);
  }
  const avg = l => l.reduce((a, k) => a + (seen[k] || 0), 0) / l.length;
  const hard = avg([...bad]), easy = avg(e.keys().filter(k => !bad.has(k)));
  console.log(`弱點字平均出現 ${hard.toFixed(0)} 次，熟字 ${easy.toFixed(0)} 次（${(hard / easy).toFixed(1)} 倍）`);
  assert(hard > easy * 4); assert(e.keys().every(k => seen[k]), '熟字完全沒出現');
}
// 答錯的題目第 3 題後回來；答對再於 8 題後複查
{
  const e = mk(), q = e.next('read'); e.grade(q, { option: q.options.find(o => !o.ok) }, 900);
  const at = []; for (let i = 1; i <= 14; i++) { const n = e.next('read'); if (n.retry) { at.push([i, n.key]); } e.grade(n, { option: n.options.find(o => o.ok) }, 900); }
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
  const e = mk(); let q, o;
  do { q = e.make('wread', WORDS.find(w => w.w === 'シャツ')); o = q.options.find(o => o.to); } while (!o);
  e.grade(q, { option: o }, 2000);
  assert.deepEqual(Object.keys(e.stats), [o.from]); assert.equal(e.stats[o.from].x[o.to], 1);
}
// 檢定
for (const audio of [true, false]) {
  const e = mk({}, { audio, scope: ['h_base', 'k_base', 'h_daku', 'k_daku'] }), p = e.exam();
  assert.equal(p.length, 30); if (!audio) assert(!p.some(x => K.TYPES[x[0]].audio));
  const log = ms => p.map(([type, t]) => ({ type, ok: true, ms, len: t.t ? t.t.length : 1 }));
  assert.equal(e.examReport(log(900)).level, 'pass'); assert.equal(e.examReport(log(9000)).level, 'slow');
  assert.equal(e.examReport(log(900).map(x => ({ ...x, ok: false }))).level, 'retry');
}
console.log(`全部通過：${Object.keys(ITEMS).length} 個假名、${WORDS.length} 個單字`);
