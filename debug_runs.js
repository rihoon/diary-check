// 페이지의 모든 run + 토큰 라인 덤프
const fs = require("fs");
const path = require("path");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
const Checker = require("./checker.js");
global.window = global;
for (const f of fs.readdirSync(path.join(__dirname, "calendars"))) {
  if (f.endsWith(".js")) eval(fs.readFileSync(path.join(__dirname, "calendars", f), "utf8"));
}
async function main() {
  const pdfPath = process.argv[2];
  const p = parseInt(process.argv[3], 10);
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const page = await doc.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  let tokens = tc.items.map(it => ({
    t: it.str, x: it.transform[4], y: vp.height - it.transform[5],
    size: Math.hypot(it.transform[2], it.transform[3]) || 8, w: it.width
  }));
  tokens = Checker.mergeTokens(tokens);
  console.log(`p${p} 페이지 크기 ${vp.width.toFixed(0)}x${vp.height.toFixed(0)}, 토큰 ${tokens.length}개`);
  const runs = Checker._internal.extractRuns({ num: p, tokens });
  console.log("--- runs (2개 이상) ---");
  for (const r of runs) {
    if (r.days.length < 2) continue;
    console.log(`y=${r.y.toFixed(1)} size=${r.sizes[0].toFixed(1)} days=[${r.days.join(",")}] x=[${r.xs[0].toFixed(0)}~${r.xs[r.xs.length-1].toFixed(0)}] avgGap=${r.avgGap.toFixed(1)}`);
  }
  console.log("--- 그리드 ---");
  const grids = Checker._internal.assembleGrids(runs);
  for (const g of grids) console.log(`total=${g.total} rows=${g.rows.length} 시작y=${g.y0.toFixed(0)} x[${g.minX.toFixed(0)}~${g.maxX.toFixed(0)}]`);
}
main().catch(e => { console.error(e); process.exit(1); });
