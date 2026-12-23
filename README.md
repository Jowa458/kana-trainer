# 五十音通勤練習

給「學過五十音但不熟」的人用的手機測驗。純靜態網頁，可安裝到主畫面、離線使用。

## 出題方式

- 每個假名的**認讀、默寫、聽辨、平片互換**各自記錄熟練度，越弱的越常出現，久沒練會衰退。
- 答對但太慢，熟練度最多只算半熟。
- 答錯的題目隔 3 題重考，答對後隔 8 題再複查一次；連續答錯會拉長間隔。
- 沒有選擇題：讀音用打的，寫假名用手畫。單字答錯時只扣出錯的那個假名，並記住你把它當成哪個字。
- 手寫辨識在手機上執行，不上傳筆跡；判錯時可按「我寫對了」更正。

## 檔案

| 檔案 | 用途 |
|---|---|
| `engine.js` | 假名、單字資料與出題引擎 |
| `recog.js` | 手寫辨識 |
| `strokes.js` | 筆順資料 |
| `audio.bin`、`audio.js` | 發音檔與索引（353 段 mp3） |
| `index.html` | 畫面 |
| `service-worker.js` | 離線快取 |
| `test.js` | 引擎測試，執行 `node test.js` |

更新任何檔案後，要把 `service-worker.js` 的版本號往上加，手機才會抓到新版。
新增單字：在 `engine.js` 的 `WORDS` 加上 `單字=意思`，並且要重新產生發音檔。

紀錄只存在手機瀏覽器內，不會上傳。

## 授權

發音以 [VOICEVOX](https://voicevox.hiroshiba.jp) 產生（VOICEVOX:春日部つむぎ）。再利用時請遵守 VOICEVOX 與該聲線的使用條款，並標示來源。

`strokes.js` 的筆順資料取自 [KanjiVG](https://kanjivg.tagaini.net)，© Ulrich Apel，採用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)；該檔案以相同授權釋出。
