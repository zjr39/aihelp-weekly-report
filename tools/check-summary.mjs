// 檢查「具體內容」摘要是否符合目前和甲方談定的規則
//
// 規則來源：lib/summarize.mjs 的 SYSTEM_PROMPT（也記在 docs/技术笔记.md #21~#29）
//   1. 異常類不准寫「玩家反饋／玩家反映」
//   2. 諮詢類要有「玩家咨询」主語
//   3. 建議類要有「玩家建议」主語
//   4. 不准寫「不明确／未公布／未知／不清楚」
//   5. 不准寫玩家情緒
//   6. 不准出現繁體字
//   7. 句末盡量補後續（（已解答）（已反馈记录）…）
//
// 用法:
//   node tools/check-summary.mjs                          # 檢查 data/ 裡全部期間
//   node tools/check-summary.mjs 202611_2026-11-06         # 只檢查某個期間（前綴比對）
import fs from 'node:fs/promises';
import path from 'node:path';

const prefix = process.argv[2] || '';

// 繁體專用字（只放「簡體不會用到」的字，避免誤判）
const TRAD = new Set(
  '遊戲問題儲賬帳號議禮碼詢評無來訪內異饋補統綁刪級誤請啟動閃優養圖資訊連線務應該為與這個們時實現發過還將從對經歷續讓於麼樣聯繫電話層寵數辦轉職業獎勵領購買賣價錢鑽賽機進選擇裝備壞顯傳戰鬥勝敗輸贏氣場區隊組頻幫會團敵軍陣營牆擊殺傷藥費額滿夠沒種類項條書單張鐘間週曆歲齡嗎喲囉說喚馬貝'.split(''),
);

const RULES = [
  {
    name: '異常類寫了「玩家反饋／玩家反映」',
    test: (s) => /玩家(反馈|反饋|反映)/.test(s),
  },
  {
    name: '把玩家的疑問寫成「XX 不明确／未公布」',
    // 只抓「…不明确」「…未公布」這種把疑問寫成客觀陳述的用法。
    // 不抓「不清楚」——「因不清楚規則而誤買」是合理描述，會誤判。
    test: (s) => /(不明确|不明確|未公布|未公佈|未知(?!情))/.test(s),
  },
  {
    name: '寫了玩家情緒',
    // 不含「感谢」——「（已感谢支持）」是客服的处理动作，属合法的后续补充
    test: (s) => /(退游|退遊|不满|不滿|生气|生氣|投诉|投訴|催促)/.test(s),
  },
  {
    name: '出現繁體字',
    test: (s) => [...s].some((c) => TRAD.has(c)),
  },
];

const rows = [];
for (const f of await fs.readdir('data').catch(() => [])) {
  if (prefix && !f.startsWith(prefix)) continue;
  if (!/_tag_\d+\.json$/.test(f)) continue;
  const j = JSON.parse(await fs.readFile(path.join('data', f), 'utf8'));
  for (const [tag, s] of Object.entries(j.summaries || {})) {
    rows.push({ period: f.replace(/_tag_\d+\.json$/, ''), game: j.app, tag, s });
  }
}

if (!rows.length) {
  console.log('data/ 裡找不到摘要。先跑一次 tools/make-report.mjs。');
  process.exit(1);
}

console.log(`檢查 ${rows.length} 則摘要${prefix ? `（期間前綴 ${prefix}）` : ''}\n`);

let bad = 0;
for (const rule of RULES) {
  const hits = rows.filter((r) => rule.test(r.s));
  console.log(`${hits.length === 0 ? '✅' : '❌'} ${rule.name}：${hits.length} 則`);
  for (const h of hits.slice(0, 5)) console.log(`      [${h.game}] ${h.tag}：${h.s}`);
  bad += hits.length;
}

// 主語檢查（只針對諮詢／建議類標籤）
const consult = rows.filter((r) => /咨詢|咨询/.test(r.tag));
const suggest = rows.filter((r) => /建議|建议/.test(r.tag));
const consultOk = consult.filter((r) => /玩家咨询/.test(r.s)).length;
const suggestOk = suggest.filter((r) => /玩家建议/.test(r.s)).length;

console.log('');
console.log(`📌 諮詢類標籤帶「玩家咨询」主語：${consultOk}/${consult.length}`);
console.log(`📌 建議類標籤帶「玩家建议」主語：${suggestOk}/${suggest.length}`);

// 後續補充的比例（僅供參考，不是硬性要求）
const withTail = rows.filter((r) => /（[^（）]{2,24}）$/.test(r.s));
console.log(`📌 句末有補充後續處理結果：${withTail.length}/${rows.length}（${Math.round((withTail.length / rows.length) * 100)}%）`);

console.log(`\n${bad === 0 ? '✅ 沒有違規項目' : `❌ 共 ${bad} 處違規`}`);
process.exit(bad === 0 ? 0 : 1);
