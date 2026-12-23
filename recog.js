/* 手寫假名辨識（離線）：把筆跡與字型骨架都轉成「位置 × 筆畫方向」特徵後比對。
   濁點、半濁點另外判斷；シ/ツ、ソ/ン 靠長筆的書寫方向分辨。 */
(function (root) {
  'use strict';
  const HIRA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
  const KATA = [...HIRA].map(c => String.fromCharCode(c.charCodeAt(0) + 0x60)).join('');
  const N_H = '32223' + '34132' + '31231' + '42112' + '43221' + '31414' + '32323' + '322' + '22121' + '231';
  const N_K = '22333' + '23232' + '33222' + '33332' + '22241' + '22114' + '23223' + '223' + '22213' + '232';
  const COUNT = {};
  [...HIRA].forEach((k, i) => { COUNT[k] = +N_H[i]; });
  [...KATA].forEach((k, i) => { COUNT[k] = +N_K[i]; });
  const BIG = { 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'っ': 'つ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ァ': 'ア', 'ィ': 'イ', 'ェ': 'エ', 'ォ': 'オ' };
  const split = ch => {                                   // ガ → [カ, 2]；パ → [ハ, 1]
    const d = (BIG[ch] || ch).normalize('NFD');
    return [d[0], d[1] === '\u3099' ? 2 : d[1] === '\u309A' ? 1 : 0];
  };
  const strokeCount = ch => {
    if (ch === 'ー') return 1; const [b, m] = split(ch); return COUNT[b] + m; };

  /* ---- 特徵 ---- */
  const G = 8, D = 4;
  // pts: [x, y, 角度, 權重]
  function feature(pts) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0, m = Math.max(w, h, 1e-6);
    // 長寬比保留一半：手寫常偏扁或偏瘦，但 へ、く 這類字又要靠比例分辨
    const sx = 1 / Math.max(Math.sqrt(w * m), m * 0.25), sy = 1 / Math.max(Math.sqrt(h * m), m * 0.25);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, f = new Float32Array(G * G * D);
    for (const [x, y, a, wt] of pts) {
      const gx = (0.5 + (x - cx) * sx) * (G - 1), gy = (0.5 + (y - cy) * sy) * (G - 1);
      const t = (((a / Math.PI) % 1) + 1) % 1 * D, d0 = Math.floor(t) % D, d1 = (d0 + 1) % D, r = t - Math.floor(t);
      for (let i = Math.max(0, Math.ceil(gx - 2)); i <= Math.min(G - 1, gx + 2); i++)
        for (let j = Math.max(0, Math.ceil(gy - 2)); j <= Math.min(G - 1, gy + 2); j++) {
          const k = wt * Math.exp(-((gx - i) ** 2 + (gy - j) ** 2) / 1.3), o = (j * G + i) * D;
          f[o + d0] += k * (1 - r); f[o + d1] += k * r;
        }
    }
    let n = 0; for (let i = 0; i < f.length; i++) { f[i] = Math.sqrt(f[i]); n += f[i] * f[i]; }
    n = Math.sqrt(n) || 1; for (let i = 0; i < f.length; i++) f[i] /= n;
    return f;
  }
  function strokePoints(strokes) {
    const all = strokes.flat(), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const step = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 1) / 50, out = [];
    for (const s of strokes) {
      // 等距重取樣，並用前後兩點求方向，手抖不影響
      const r = [s[0]]; let last = s[0];
      for (const p of s) {
        let d = Math.hypot(p[0] - last[0], p[1] - last[1]);
        while (d >= step) { last = [last[0] + (p[0] - last[0]) * step / d, last[1] + (p[1] - last[1]) * step / d]; r.push(last); d = Math.hypot(p[0] - last[0], p[1] - last[1]); }
      }
      if (r.length < 2) { r.push(s[s.length - 1]); }
      r.forEach((p, i) => { const a = r[Math.max(0, i - 2)], b = r[Math.min(r.length - 1, i + 2)]; out.push([p[0], p[1], Math.atan2(b[1] - a[1], b[0] - a[0]), 1]); });
    }
    return out;
  }
  // 字型 → 細化成骨架 → 點與方向
  function thin(b, S) {
    const at = (x, y) => b[y * S + x];
    for (let changed = true; changed;) {
      changed = false;
      for (let pass = 0; pass < 2; pass++) {
        const del = [];
        for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
          if (!at(x, y)) continue;
          const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
          const n = p.reduce((a, c) => a + c, 0); if (n < 2 || n > 6) continue;
          let t = 0; for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) t++;
          if (t !== 1) continue;
          if (pass ? (p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) : (p[0] * p[2] * p[4] || p[2] * p[4] * p[6])) continue;
          del.push(y * S + x);
        }
        del.forEach(i => { b[i] = 0; }); if (del.length) changed = true;
      }
    }
    return b;
  }
  function glyphPoints(ch, font) {
    const S = 72, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `500 ${S * 0.8}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, S / 2, S / 2);
    const px = g.getImageData(0, 0, S, S).data, b = new Uint8Array(S * S);
    for (let i = 0; i < b.length; i++) b[i] = px[i * 4 + 3] > 110 ? 1 : 0;
    thin(b, S);
    const pts = []; for (let i = 0; i < b.length; i++) if (b[i]) pts.push([i % S, Math.floor(i / S)]);
    return pts.map(([x, y]) => {
      let mx = 0, my = 0, n = 0; const near = pts.filter(q => Math.abs(q[0] - x) <= 3 && Math.abs(q[1] - y) <= 3);
      near.forEach(q => { mx += q[0]; my += q[1]; n++; }); mx /= n; my /= n;
      let xx = 0, yy = 0, xy = 0; near.forEach(q => { xx += (q[0] - mx) ** 2; yy += (q[1] - my) ** 2; xy += (q[0] - mx) * (q[1] - my); });
      return [x, y, Math.atan2(2 * xy, xx - yy) / 2, 1];
    });
  }
  // 每個範本多做幾種傾斜、旋轉，容忍手寫習慣
  const LEAN = [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.2], [0, -0.2]];
  const lean = (pts, [r, sh]) => { const c = Math.cos(r), n = Math.sin(r), mv = (x, y) => { const u = x + sh * y; return [u * c - y * n, u * n + y * c]; };
    return pts.map(([x, y, a, w]) => { const d = mv(Math.cos(a), Math.sin(a)); return [...mv(x, y), Math.atan2(d[1], d[0]), w]; }); };
  let T = null;
  function prepare(fonts) {
    if (T) return;
    T = {};
    for (const k of HIRA + KATA) T[k] = fonts.map(f => glyphPoints(k, f)).filter(p => p.length > 5).flatMap(p => LEAN.map(v => feature(lean(p, v))));
  }

  /* ---- 濁點／半濁點：最後一兩筆、短、在右上角 ---- */
  function box(s) { const xs = s.map(p => p[0]), ys = s.map(p => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { x0, x1, y0, y1, m: Math.max(x1 - x0, y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; }
  const pathLen = s => s.reduce((a, p, i) => i ? a + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0, 0);
  function takeMark(strokes) {
    const B = box(strokes.flat()), n = strokes.length;
    const corner = s => { const b = box(s); return b.m < B.m * 0.36 && b.cx > B.x0 + (B.x1 - B.x0) * 0.58 && b.cy < B.y0 + (B.y1 - B.y0) * 0.45; };
    const loop = s => { const l = pathLen(s); return l > 0 && Math.hypot(s[0][0] - s[s.length - 1][0], s[0][1] - s[s.length - 1][1]) < l * 0.3; };
    if (n >= 2 && corner(strokes[n - 1]) && loop(strokes[n - 1]) && pathLen(strokes[n - 1]) > B.m * 0.12) return [strokes.slice(0, -1), 1];
    if (n >= 3 && corner(strokes[n - 1]) && corner(strokes[n - 2])) return [strokes.slice(0, -2), 2];
    return [strokes, 0];
  }

  const UP = 'シン', DOWN = 'ツソノ';
  // only：候選字
  function rank(strokes, only) {
    const f = feature(strokePoints(strokes)), n = strokes.length;
    const long = strokes.reduce((a, s) => pathLen(s) > pathLen(a) ? s : a), dy = long[long.length - 1][1] - long[0][1];
    return [...(only || HIRA + KATA)].map(k => {
      let s = 0; for (const t of T[k]) { let d = 0; for (let i = 0; i < f.length; i++) d += f[i] * t[i]; s = Math.max(s, d); }
      s -= Math.min(Math.abs(n - COUNT[k]), 3) * 0.025;     // 連筆很常見，筆畫數只當參考
      if (UP.includes(k) && dy > 0 || DOWN.includes(k) && dy < 0) s -= 0.12;
      if ('シンツソノ'.includes(k) && n !== COUNT[k]) s -= 0.1;   // 這幾個字就差在筆畫數，不容許連筆
      return [k, s];
    }).sort((a, b) => b[1] - a[1]);
  }
  const twin = (a, b) => a !== b && Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) === 0x60;
  const MARGIN = 0.035, FLOOR = 0.62;
  /* 回傳 { ok, got }：got 是看起來最像的字（完全不像任何字時為 null） */
  function check(strokes, ch) {
    strokes = strokes.filter(s => s.length);
    if (!strokes.length) return { ok: false, got: null };
    if (ch === 'ー') { const b = box(strokes.flat()), ok = strokes.length === 1 && b.x1 - b.x0 > (b.y1 - b.y0) * 2.5; return { ok, got: ok ? 'ー' : null }; }
    const [want, mark] = split(ch), [body, m] = takeMark(strokes);
    const other = String.fromCharCode(want.charCodeAt(0) + (HIRA.includes(want) ? 0x60 : -0x60));
    // 平假名、片假名一起比：寫成另一種的任何一個字都要抓得到；只有同形的 へヘ、りリ 不互相比
    const r = rank(body, [...HIRA + KATA].filter(k => k !== other || !'へヘりリ'.includes(want))), best = r[0], mine = r.find(x => x[0] === want);
    const near = r.every(x => mine[1] >= x[1] - (twin(want, x[0]) ? MARGIN * 2 : MARGIN));
    const ok = m === mark && near && mine[1] >= FLOOR;
    const base = near ? want : best[0];
    const got = best[1] < FLOOR ? null : m ? (base + (m === 2 ? '\u3099' : '\u309A')).normalize('NFC') : base;
    return { ok, got: got && got.length === 1 ? got : base, score: mine[1], best };
  }
  root.Recog = { prepare, check, rank, strokeCount, split, takeMark, HIRA, KATA, COUNT, _: { glyphPoints, feature, get T() { return T; } } };
})(typeof window === 'undefined' ? globalThis : window);
