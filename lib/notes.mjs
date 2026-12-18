// 抓取客訴的「備註」（客服/主管寫的內部備註）
//
// 為什麼需要：
//   甲方要在王國W 的「處罰問題」裡統計有多少筆是「鑽商」。
//   這個資訊不在客訴標題、也不在對話裡 —— 只在客服寫的備註裡，
//   例如「鑽商不處理」「核實為鑽商不處理」「熊威說確定是鑽商」。
//
// API：$api.chat.getNotes({ ticketId, requestGameId })
//   回應：{ data: [ { note_content, note_time, note_user, ... } ] }
//   （沒有的話 data 是空陣列）
//
// 跟 queryMessagePagination 一樣：必須呼叫頁面元件的 API，
// 讓 axios 攔截器自己簽章。不能自己組請求。

/** 從 getNotes 的回應取出純文字備註 */
function noteTexts(list) {
  const out = [];
  for (const n of list || []) {
    // 頁面內已經先轉成字串了；但直接拿原始物件（{note_content}）也要能處理。
    // 曾經這裡只讀 n.note_content，對「已經是字串」的項目就全部讀成 undefined → 整批 0 筆備註。
    const text = typeof n === 'string' ? n : (n && n.note_content) || '';
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
  }
  return out;
}

/**
 * 批次取得客訴備註。
 *
 * @param {object}   opts
 * @param {Function} opts.ev          頁面 evaluate 函式
 * @param {Array}    opts.tickets     [{ ticketId, gameId }]
 * @param {number}   opts.batchSize   每批同時抓幾筆（預設 5）
 * @param {Function} opts.onProgress  (done, total) => void
 * @param {Function} opts.shouldStop  () => Promise<boolean>
 * @returns {Promise<Object>} ticketId -> string[]  （備註文字，沒有備註就是 []）
 */
export async function fetchNotes({ ev, tickets, batchSize = 5, onProgress = () => {}, shouldStop = async () => false, log = () => {} } = {}) {
  const out = {};
  const list = (tickets || []).filter((t) => t && t.ticketId);
  if (!list.length) return out;

  let done = 0;
  let failed = 0;

  for (let i = 0; i < list.length; i += batchSize) {
    if (await shouldStop()) break;
    const batch = list.slice(i, i + batchSize);

    let res;
    try {
      const raw = await ev(
        `
(async () => {
  let nc = null;
  for (const el of document.querySelectorAll('*')) {
    const v = el.__vue__;
    if (v && v.$options && v.$options.name === 'NewChats' && v.$api && v.$api.chat) { nc = v; break; }
  }
  if (!nc) return JSON.stringify({ ok: false, why: '找不到 NewChats 组件（请确认在客诉列表页）' });

  const items = ${JSON.stringify(batch)};
  const results = await Promise.all(items.map(async (t) => {
    try {
      const r = await nc.$api.chat.getNotes({ ticketId: t.ticketId, requestGameId: t.gameId || nc.ticketGameId });
      if (!r || r.flag === false) {
        return { ticketId: t.ticketId, error: 'API ' + (r && r.code) + ' ' + String((r && r.desc) || '').slice(0, 80) };
      }
      const list = (r.data || []).map((n) => String((n && n.note_content) || ''));
      return { ticketId: t.ticketId, notes: list };
    } catch (e) {
      return { ticketId: t.ticketId, error: String((e && e.message) || e).slice(0, 120) };
    }
  }));
  return JSON.stringify({ ok: true, results });
})()
`,
        { timeout: 90000 },
      );
      res = JSON.parse(raw);
    } catch (e) {
      failed += batch.length;
      log(`  [!] 取備註失败（批次 ${Math.floor(i / batchSize) + 1}）：${e.message}`);
      continue;
    }

    if (!res.ok) throw new Error(res.why || '无法取得備註');

    for (const r of res.results || []) {
      if (r.error) {
        failed++;
        out[r.ticketId] = [];
      } else {
        out[r.ticketId] = noteTexts(r.notes);
      }
    }

    done += batch.length;
    onProgress(done, list.length);
  }

  if (failed) log(`  [!] 有 ${failed} 笔客诉取不到備註`);

  const withNote = Object.values(out).filter((a) => a.length).length;
  log(`  完成：${withNote}/${list.length} 笔有備註`);
  return out;
}
