import fs from "node:fs";
import * as XLSX from "xlsx";
const dir="data";
const file=fs.readdirSync(dir).find(f=>f.toLowerCase().endsWith(".xlsx")&&!f.includes(".orig"));
const full=dir+"/"+file;
// 1) 백업(.orig)
const bak=full.replace(/\.xlsx$/i,".orig.xlsx");
if(!fs.existsSync(bak)){ fs.copyFileSync(full,bak); console.log("BACKUP:",bak); } else console.log("backup exists:",bak);
// 2) 읽기(스타일·서식 최대 보존)
const wb=XLSX.read(fs.readFileSync(full),{cellStyles:true,cellNF:true,cellDates:true,bookVBA:true});
// 3) 체계에서 A10 확인
const sc=wb.Sheets["체계(참조)"];
for(let r=4;r<=37;r++){ const c=sc[XLSX.utils.encode_cell({c:2,r:r-1})]; if(c&&String(c.v).trim()==="A10"){ const nm=sc[XLSX.utils.encode_cell({c:3,r:r-1})]; console.log("A10 name:", nm?nm.v:"(none)"); } }
// 4) 생산_입력 F8 현재값 → A10
const ps=wb.Sheets["생산_입력"];
const f8=XLSX.utils.encode_cell({c:5,r:7}); // F8
console.log("F8 before:", ps[f8]?ps[f8].v:undefined, "| E8:", ps[XLSX.utils.encode_cell({c:4,r:7})]?.v, "| S8:", ps[XLSX.utils.encode_cell({c:18,r:7})]?.v);
ps[f8]={t:"s",v:"A10"};
// 5) 쓰기
const outBuf=XLSX.write(wb,{type:"buffer",bookType:"xlsx",cellStyles:true,bookVBA:true}); fs.writeFileSync(full,outBuf);
// 6) 재검증
const wb2=XLSX.read(fs.readFileSync(full),{cellDates:true});
const ps2=wb2.Sheets["생산_입력"];
console.log("F8 after :", ps2[f8]?.v, "| sheets:", wb2.SheetNames.length);
