// 單元測試：「備註細分」統計（處罰問題 → 鑽商）
// 不需要網路、不需要 Chrome，用合成資料驗證邏輯
import { computeInsights } from '../lib/pipeline.mjs';
import { NOTE_INSIGHTS, belongsToRule, matchesKeywords } from '../lib/insights.mjs';

let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  console.log(`  ${ok ? '✅' : '❌'} ${name}${detail ? '  → ' + detail : ''}`);
  ok ? pass++ : fail++;
};

const GID = 25637;

// ── 合成資料 ──
const raw = {
  ticketDetails: {
    [GID]: {
      items: [
        { ticketId: 't1', tags: ['處罰問題'] },
        { ticketId: 't2', tags: ['工作室处罚申诉（属实）'] },
        { ticketId: 't3', tags: ['工作室处罚申诉（不属实）'] },
        { ticketId: 't4', tags: ['處罰問題'] },
        { ticketId: 't5', tags: ['登錄問題'] }, // 不屬於處罰問題
      ],
    },
  },
  notes: {
    t1: ['鑽商不處理'],
    t2: ['核實為鑽商不處理'],
    t3: ['無儲值 有發言'], // 沒提到鑽商
    t4: ['钻商'], // 簡體寫法也要算
    t5: ['鑽商'], // 不在處罰問題底下，不該算
  },
};

console.log('=== 1) 規則本身 ===');
check('有王國W 處罰問題 的規則', NOTE_INSIGHTS.some((r) => String(r.gameId) === String(GID) && r.l1 === '處罰問題'));
check('belongsToRule 認得 L1/L2 標籤', belongsToRule(['處罰問題'], NOTE_INSIGHTS[0]) && belongsToRule(['工作室处罚申诉（属实）'], NOTE_INSIGHTS[0]));
check('belongsToRule 不認得其他標籤', !belongsToRule(['登錄問題'], NOTE_INSIGHTS[0]));
check('matchesKeywords 簡繁都算', matchesKeywords(['核實鑽商'], ['鑽商', '钻商']) && matchesKeywords(['钻商'], ['鑽商', '钻商']));
check('matchesKeywords 去空白', matchesKeywords(['鑽 商'], ['鑽商', '钻商']));
check('matchesKeywords 沒中就 false', !matchesKeywords(['無儲值 有發言'], ['鑽商', '钻商']));

console.log('\n=== 2) computeInsights ===');
const ins = computeInsights(raw, GID);
console.log('  ' + JSON.stringify(ins));
check('回傳一筆（處罰問題→鑽商）', ins.length === 1);
check('count = 3（t1, t2, t4）', ins[0] && ins[0].count === 3, String(ins[0] && ins[0].count));
check('total = 4（處罰問題底下 4 筆）', ins[0] && ins[0].total === 4, String(ins[0] && ins[0].total));
check('label = 鑽商', ins[0] && ins[0].label === '鑽商');
check('l1 = 處罰問題', ins[0] && ins[0].l1 === '處罰問題');

console.log('\n=== 3) 邊界情況 ===');
check('沒有 notes 時 count=0', computeInsights({ ticketDetails: { [GID]: { items: [{ ticketId: 'x', tags: ['處罰問題'] }] } } }, GID)[0].count === 0);
check('沒有這個 gameId → 空陣列', computeInsights(raw, 99999).length === 0);
check('沒有 ticketDetails → 空陣列不炸', computeInsights({}, GID).length === 0);

console.log(`\n=== ${pass}/${pass + fail} 項通過 ===`);
process.exit(fail ? 1 : 0);
