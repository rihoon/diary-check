// 오타 주입 테스트: 일부러 5가지 오류를 심고 검출되는지 확인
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
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const tokens = tc.items.map(it => ({
      t: it.str, x: it.transform[4], y: vp.height - it.transform[5],
      size: Math.hypot(it.transform[2], it.transform[3]) || 8, w: it.width
    }));
    pages.push({ num: p, w: vp.width, h: vp.height, tokens });
  }
  // ===== 오타 주입 =====
  const planted = [];
  function mutate(pageNum, findT, newT, desc) {
    const pg = pages[pageNum - 1];
    for (const t of pg.tokens) {
      if (t.t.trim() === findT) { t.t = newT; planted.push(`p${pageNum}: ${desc} ('${findT}'→'${newT}')`); return true; }
    }
    planted.push(`p${pageNum}: 주입 실패! '${findT}' 못 찾음`);
    return false;
  }
  mutate(9, "대설", "대실", "절기 오타");            // 주간 12/7 대설
  mutate(11, "15", "16", "주간 날짜 틀림(15→16)");   // 12/14주의 15일
  mutate(13, "음11.13", "음11.14", "음력 하루 밀림");  // 12/21 음11.13
  mutate(29, "설날(음1.1)", "설낡(음1.1)", "공휴일명 오타"); // 월간 2월 - 셀엔 붙어있을 수도
  mutate(17, "31", "32", "월간 그리드 불가능 날짜");   // 1월 월간 31→32
  // 요일 오타: p7 (12월 주1) 'W' → 'T'
  {
    const pg = pages[6];
    let done = false;
    for (const t of pg.tokens) { if (t.t.trim() === "W" && t.size > 8) { t.t = "T"; planted.push("p7: 요일 오타 (W→T)"); done = true; break; } }
    if (!done) planted.push("p7: 요일 주입 실패");
  }
  console.log("===== 심은 오타 =====");
  planted.forEach(x => console.log(" -", x));
  const res = Checker.runCheck(pages, global.MOOGYUL, 2027);
  console.log("\n===== 검출 결과: 오류", res.summary.errors, "/ 의심", res.summary.warns, "=====");
  for (const it of res.issues) console.log(`[${it.sev}] p${it.page} | ${it.msg}`);
}
main().catch(e => { console.error(e); process.exit(1); });
