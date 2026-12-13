// 從既有的 raw 檔重新產生「摘要 → 資料 → Excel」
//
// 用途：改完摘要 prompt 之後，不必重新採集（省 7 分鐘），直接重跑這支就能看結果。
//       代價是會呼叫 LLM（一次約 3 分鐘、一點 API 費用）。
//
// 用法:
//   node tools/make-report.mjs raw/202611_2026-11-06_2026-11-12.json "11月6-11月12"
//   node tools/make-report.mjs raw/xxx.json "標題" --skip-summary   # 沿用 data/ 裡既有的摘要
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from '../lib/config.mjs';
import { transform, buildXlsxReport, prepareSummaryGroups } from '../lib/pipeline.mjs';
import { summarizeGroups } from '../lib/summarize.mjs';

const args = process.argv.slice(2);
const rawFile = args[0];
const periodLabel = args[1] || '本期';
const skipSummary = args.includes('--skip-summary');

if (!rawFile) {
  console.error('用法: node tools/make-report.mjs <raw 檔> [期間標題] [--skip-summary]');
  console.error('例:   node tools/make-report.mjs raw/202611_2026-11-06_2026-11-12.json "11月6-11月12"');
  process.exit(1);
}

const outBase = path.join('data', path.basename(rawFile, '.json'));
let summaries = null;

if (skipSummary) {
  // 沿用 data/ 裡已經產生的摘要（不呼叫模型）
  summaries = {};
  let files = 0;
  for (const f of await fs.readdir('data').catch(() => [])) {
    if (!f.startsWith(path.basename(rawFile, '.json')) || !/_tag_\d+\.json$/.test(f)) continue;
    const j = JSON.parse(await fs.readFile(path.join('data', f), 'utf8'));
    if (j.summaries && Object.keys(j.summaries).length) {
      summaries[j.app] = j.summaries;
      files++;
    }
  }
  const n = Object.values(summaries).reduce((a, o) => a + Object.keys(o).length, 0);
  console.log(`沿用既有摘要：${files} 個遊戲、${n} 則`);
  if (!n) {
    console.error('data/ 裡沒有這個期間的摘要，請去掉 --skip-summary 重新產生');
    process.exit(1);
  }
} else {
  const cfg = await loadConfig();
  if (!cfg.llm.enabled) {
    console.error('尚未設定 LLM（API 位址與模型）。請在網頁右上角「AI 設定」填寫。');
    process.exit(1);
  }

  const raw = JSON.parse(await fs.readFile(rawFile, 'utf8'));
  const groups = prepareSummaryGroups(raw);
  const total = groups.reduce((a, g) => a + g.items.length, 0);
  console.log(`模型：${cfg.llm.model}｜${groups.length} 個遊戲、${total} 個標籤\n`);

  const t0 = Date.now();
  summaries = await summarizeGroups({ groups, llm: cfg.llm, log: (m) => console.log(m) });
  console.log(`\n摘要耗時 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

const { appFile, tagFiles } = await transform({ inFile: rawFile, outBase, summaries, onLog: (m) => console.log('  ' + m) });
const xlsx = await buildXlsxReport({
  appFile,
  tagFiles,
  periodLabel,
  outBase: path.join('report', `客诉周报_${periodLabel}`),
});
console.log('\n✅ Excel：' + xlsx.file);
console.log('   想看內容：node tools/dump-xlsx.mjs "' + xlsx.file + '"');
console.log('   想檢查摘要品質：node tools/check-summary.mjs ' + path.basename(outBase));
