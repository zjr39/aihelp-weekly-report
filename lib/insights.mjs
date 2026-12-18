// 「備註細分」規則
//
// 用途：在週報上，替指定的「一級標籤」再往下細分一層 ——
//       統計「客服備註裡提到某個關鍵字」的客訴有多少筆。
//
// 甲方需求（2026-12）：
//   王國W 的「處罰問題」裡，要識別有多少筆是「鑽商」。
//   鑽商＝遊戲裡賣鑽/幣的商人；客服會在客訴備註寫
//   「鑽商不處理」「核實為鑽商不處理」「熊威說確定是鑽商」。
//
// 這份資訊**不在**客訴標題、也不在玩家對話裡，只存在「備註」，
// 所以採集時要另外呼叫 $api.chat.getNotes（見 lib/notes.mjs）。
//
// 要加新的細分：在 NOTE_INSIGHTS 加一筆即可。
//   gameId   該遊戲的 AIHelp gameId（在 raw 的 appList 裡查得到）
//   l1       要掛在哪個一級標籤底下
//   tags     這個一級標籤底下可能出現的標籤名（L1 本身 + 它的 L2 子標籤）
//   keywords 備註裡要出現的字（比對時 remove 空白、含簡繁都算）
//   label    報表上顯示的名稱

export const NOTE_INSIGHTS = [
  {
    gameId: 25637,
    l1: '處罰問題',
    tags: ['處罰問題', '工作室处罚申诉（不属实）', '工作室处罚申诉（属实）'],
    keywords: ['鑽商', '钻商'],
    label: '鑽商',
  },
];

/** 某個 gameId 的細分規則 */
export function insightsForGame(gameId) {
  return NOTE_INSIGHTS.filter((r) => String(r.gameId) === String(gameId));
}

/** 這筆客訴（依 tagList）屬不屬於這條規則的一級標籤 */
export function belongsToRule(tagList, rule) {
  return (tagList || []).some((t) => rule.tags.includes(t));
}

/** 備註文字是否命中關鍵字（去掉空白、簡繁都算） */
export function matchesKeywords(noteTexts, keywords) {
  const joined = (noteTexts || []).join(' ').replace(/\s+/g, '');
  return keywords.some((k) => joined.includes(String(k).replace(/\s+/g, '')));
}
