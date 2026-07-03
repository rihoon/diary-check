// Node 테스트: PDF → 토큰 → checker 실행 (웹앱과 동일 엔진)
// 사용: node test_node.js "<pdf경로>" [연도]
const fs = require("fs");
const path = require("path");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
const Checker = require("./checker.js");

// cal 데이터 로드 (window 시뮬레이션)
global.window = global;
const calDir = path.join(__dirname, "calendars");
for (const f of fs.readdirSync(calDir)) {
  if (f.endsWith(".js")) eval(fs.readFileSync(path.join(calDir, f), "utf8"));
}

async function main() {
  const pdfPath = process.argv[2];
  const year = parseInt(process.argv[3] || "2027", 10);
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  console.log("PDF 로드:", doc.numPages, "페이지");
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const tokens = tc.items.map(it => ({
      t: it.str,
      x: it.transform[4],
      y: vp.height - it.transform[5], // top-down
      size: Math.hypot(it.transform[2], it.transform[3]) || Math.abs(it.transform[3]) || 8,
      w: it.width
    }));
    pages.push({ num: p, w: vp.width, h: vp.height, tokens });
    if (p % 40 === 0) console.log("추출", p, "/", doc.numPages);
  }
  const res = Checker.runCheck(pages, global.MOOGYUL, year);
  console.log("\n===== 요약 =====");
  console.log("페이지:", res.summary.pages, "/ 트리플 검사:", res.summary.triples, "/ 그리드 검사:", res.summary.grids);
  console.log("월 시퀀스:", res.summary.monthSeq.join(" → "));
  console.log("오류:", res.summary.errors, "/ 의심:", res.summary.warns);
  console.log("\n===== 이슈 =====");
  for (const it of res.issues) console.log(`[${it.sev}] p${it.page} | ${it.msg}`);
  fs.writeFileSync(path.join(__dirname, "test_result.txt"),
    res.issues.map(it => `[${it.sev}] p${it.page} | ${it.msg}`).join("\n"), "utf8");
}
main().catch(e => { console.error("실패:", e); process.exit(1); });
