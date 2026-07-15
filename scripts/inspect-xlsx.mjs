// scripts/inspect-xlsx.mjs — v7 엑셀 구조 실측 확인용(1회성, 커밋 제외). 파서(excel.ts) 근거 검증.
import * as XLSX from "xlsx";
import fs from "node:fs";
const dir = "data";
const file = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith(".xlsx"));
if (!file) { console.error("no xlsx in data/"); process.exit(1); }
console.log("FILE:", file);
const buf = fs.readFileSync(dir + "/" + file);
const wb = XLSX.read(buf, { cellDates: true });
console.log("=== SHEETS ===");
for (const n of wb.SheetNames) {
  const ws = wb.Sheets[n];
  const ref = ws["!ref"] || "(empty)";
  console.log(`- "${n}"  ref=${ref}`);
}
function dump(name, maxR = 8, maxC = 20) {
  const ws = wb.Sheets[name];
  if (!ws) { console.log(`\n### "${name}" NOT FOUND`); return; }
  console.log(`\n### "${name}" (ref=${ws["!ref"]})`);
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const rEnd = Math.min(range.e.r, maxR - 1);
  const cEnd = Math.min(range.e.c, maxC - 1);
  for (let r = range.s.r; r <= rEnd; r++) {
    const cells = [];
    for (let c = range.s.c; c <= cEnd; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (cell !== undefined) {
        let v = cell.v;
        if (v instanceof Date) v = v.toISOString().slice(0, 10);
        if (typeof v === "string") v = v.replace(/\s+/g, " ").trim().slice(0, 14);
        cells.push(`${XLSX.utils.encode_col(c)}${r + 1}=${v}`);
      }
    }
    if (cells.length) console.log(cells.join(" | "));
  }
}
const targets = process.argv.slice(3);
for (const t of targets) dump(t);

// index-based dump (Korean argv 회피): 품질_입력=3, DASHBOARD=0, 월별추이=1
if (process.argv.includes("--byindex")) {
  dump(wb.SheetNames[3], 14, 20); // 품질_입력
  dump(wb.SheetNames[0], 34, 10); // DASHBOARD
  dump(wb.SheetNames[1], 15, 8);  // 월별추이
}
