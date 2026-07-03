// 페이지 원시 토큰 덤프 (y범위 지정)
const fs = require("fs");
const path = require("path");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
const Checker = require("./checker.js");
async function main() {
  const pdfPath = process.argv[2];
  const p = parseInt(process.argv[3], 10);
  const y0 = parseFloat(process.argv[4] || "0"), y1 = parseFloat(process.argv[5] || "9999");
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const page = await doc.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  let tokens = tc.items.map(it => ({
    t: it.str, x: it.transform[4], y: vp.height - it.transform[5],
    size: Math.hypot(it.transform[2], it.transform[3]) || 8, w: it.width
  })).filter(t => t.y >= y0 && t.y <= y1 && t.t.trim());
  console.log("--- 원시 토큰 ---");
  tokens.sort((a,b)=>(a.y-b.y)||(a.x-b.x));
  for (const t of tokens) console.log(`y=${t.y.toFixed(1)} x=${t.x.toFixed(1)} size=${t.size.toFixed(1)} '${t.t}'`);
  console.log("--- merge 후 ---");
  const merged = Checker.mergeTokens(tokens);
  for (const t of merged) console.log(`y=${t.y.toFixed(1)} x=${t.x.toFixed(1)} size=${t.size.toFixed(1)} '${t.t}'`);
}
main().catch(e => { console.error(e); process.exit(1); });
