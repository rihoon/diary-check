// 특정 페이지의 그리드 조립 결과 덤프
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
  const targetPages = process.argv[3].split(",").map(Number);
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  for (const p of targetPages) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    let tokens = tc.items.map(it => ({
      t: it.str, x: it.transform[4], y: vp.height - it.transform[5],
      size: Math.hypot(it.transform[2], it.transform[3]) || 8, w: it.width
    }));
    tokens = Checker.mergeTokens(tokens);
    const runs = Checker._internal.extractRuns({ num: p, tokens });
    const grids = Checker._internal.assembleGrids(runs);
    console.log(`\n===== p${p} 그리드 ${grids.length}개 =====`);
    for (const g of grids) {
      if (g.total < 28) continue;
      console.log(`grid total=${g.total} rows=${g.rows.length} x[${g.minX.toFixed(0)}~${g.maxX.toFixed(0)}]`);
      for (const r of g.rows) console.log(`  y=${r.y.toFixed(1)} days=[${r.days.join(",")}] xs=[${r.xs.map(x=>x.toFixed(0)).join(",")}]`);
    }
  }
}
main().catch(e => { console.error(e); process.exit(1); });
