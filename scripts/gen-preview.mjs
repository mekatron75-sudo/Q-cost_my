/**
 * scripts/gen-preview.mjs — 현재 앱 상태(Phase 8) 다운로드용 미리보기 HTML 생성(1회성)
 * 입력: 스크래치패드의 실 API 응답 JSON(entries·dash·deptcum·sales·targets·codes)
 * 출력: preview_phase8_앱.html (자체 완결형 — 실데이터 스냅샷 + Chart.js 드릴다운). 앱 코드 아님(뷰어).
 */
import fs from "node:fs";

const SC = process.env.SC ?? ".";
const rd = (f) => JSON.parse(fs.readFileSync(`${SC}/${f}.json`, "utf8")).data;
const DATA = {
  entries: rd("entries").rows,
  dash: rd("dash"),
  deptcum: rd("deptcum").rows,
  sales: rd("sales"),
  targets: rd("targets"),
  codes: rd("codes").codes,
};

const html = String.raw`<!DOCTYPE html>
<html lang="ko" data-theme="spay-dark"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Q-cost 관리 SaaS — 앱 미리보기 (Phase 8: 대시보드 + 입력군)</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
<style>
:root,[data-theme=spay-dark]{--bg:#0B0E14;--surface:#161B26;--surface2:#1D2432;--surface3:#242D3E;--border:#232A38;--text:#E6EAF2;--dim:#8A93A6;--faint:#5E6678;--accent:#1E6FFF;--accent-strong:#4C8DFF;--accent-soft:rgba(30,111,255,.16);--amber:#FFC542;--amber-soft:rgba(255,197,66,.14);--danger:#FF5A5F;--danger-soft:rgba(255,90,95,.14);--ok:#2DD4A7;--btn-txt:#FFF;--radius:14px;--card-shadow:0 6px 18px rgba(0,0,0,.28)}
[data-theme=spay-light]{--bg:#F4F6FA;--surface:#FFF;--surface2:#EDF1F8;--surface3:#E2E9F5;--border:#D8DFEC;--text:#1A2233;--dim:#66708A;--faint:#98A1B5;--accent:#1E6FFF;--accent-strong:#0F5BE0;--accent-soft:rgba(30,111,255,.1);--amber:#D98E06;--amber-soft:rgba(217,142,6,.12);--danger:#E5484D;--danger-soft:rgba(229,72,77,.1);--ok:#0FA97F;--btn-txt:#FFF;--radius:14px;--card-shadow:0 6px 16px rgba(23,43,99,.08)}
[data-theme=spay-mint]{--bg:#0A1210;--surface:#131D1A;--surface2:#1A2823;--surface3:#22332C;--border:#24352F;--text:#E4F2EC;--dim:#8FA69C;--faint:#5E7269;--accent:#2DD4A7;--accent-strong:#5CE7C1;--accent-soft:rgba(45,212,167,.16);--amber:#FFC542;--amber-soft:rgba(255,197,66,.14);--danger:#FF5A5F;--danger-soft:rgba(255,90,95,.14);--ok:#2DD4A7;--btn-txt:#06231C;--radius:14px;--card-shadow:0 6px 18px rgba(0,0,0,.3)}
:root{--cat-a:#1E6FFF;--cat-p:#2DD4A7;--cat-if:#FFC542;--cat-ef:#FF5A5F}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;overflow:hidden;background:var(--bg);color:var(--text);font-family:"Pretendard",system-ui,sans-serif;font-size:13px}
.app-frame{display:grid;grid-template-rows:44px 1fr;grid-template-columns:200px 1fr;grid-template-areas:"topbar topbar" "sidebar main";height:100vh}
.app-topbar{grid-area:topbar;background:var(--surface);border-bottom:1px solid var(--border);display:flex;align-items:center;gap:12px;padding:0 14px}
.logo{font-weight:800;font-size:14px;color:var(--accent-strong)}
.pick{background:var(--surface2);border:1px solid var(--border);color:var(--text);border-radius:6px;height:26px;padding:0 8px;font-size:12px}
.ab-right{margin-left:auto;display:flex;gap:8px;align-items:center}
.app-sidebar{grid-area:sidebar;background:var(--surface);border-right:1px solid var(--border);overflow-y:auto;padding-bottom:12px}
.side-group{font-size:10px;font-weight:800;color:var(--faint);letter-spacing:.08em;padding:10px 14px 4px;text-transform:uppercase}
.side-item{display:flex;align-items:center;gap:8px;padding:7px 14px;font-size:13px;color:var(--dim);cursor:pointer;border-right:2px solid transparent}
.side-item:hover{background:var(--surface3);color:var(--text)}
.side-item.active{background:var(--accent-soft);color:var(--accent-strong);border-right-color:var(--accent);font-weight:700}
.app-main{grid-area:main;overflow-y:auto;padding-bottom:40px}
.actionbar{height:42px;background:var(--surface);border-bottom:1px solid var(--border);display:flex;align-items:center;gap:8px;padding:0 12px;position:sticky;top:0;z-index:30}
.crumb{font-size:15px;font-weight:800}.crumb small{font-weight:400;color:var(--faint);font-size:11px;margin-left:8px}
.btn{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 12px;border-radius:9px;border:1px solid var(--border);background:var(--surface2);color:var(--text);font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--surface3)}.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--btn-txt)}.btn.export{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,transparent);background:color-mix(in srgb,var(--ok) 14%,transparent)}
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--card-shadow)}
.badge{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:9px;font-size:11px;font-weight:700}
.b-a{color:var(--cat-a);background:rgba(30,111,255,.16)}.b-p{color:var(--cat-p);background:rgba(45,212,167,.16)}.b-if{color:var(--cat-if);background:rgba(255,197,66,.15)}.b-ef{color:var(--cat-ef);background:rgba(255,90,95,.15)}
.b-ok{color:var(--ok);background:rgba(63,217,154,.14)}.b-warn{color:var(--amber);background:var(--amber-soft)}.b-dg{color:var(--danger);background:var(--danger-soft)}
.dim{color:var(--dim)}.note{color:var(--faint);font-size:11px;padding:8px 14px}
.previewbar{background:var(--amber-soft);color:var(--amber);border-bottom:1px solid var(--amber);font-size:11.5px;font-weight:700;padding:5px 14px;text-align:center}
.screen{display:none}.screen.on{display:block}
.import-zone{border:1px dashed var(--border);border-radius:var(--radius);margin:12px 14px 0;padding:10px 14px;color:var(--faint);font-size:12px}
.ct{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap}
.ct th{position:sticky;top:0;background:var(--surface2);color:var(--dim);font-size:11px;font-weight:700;padding:4px 7px;border:1px solid var(--border);text-align:left}
.ct td{padding:3px 7px;border:1px solid var(--border)}
.ct td.num{text-align:right;font-variant-numeric:tabular-nums}
.ct td.calc{color:var(--dim);background:var(--surface2)}
.ct tr.total td{font-weight:800;background:var(--surface2)}
.kpi{border-left:3px solid var(--accent);border-radius:10px;padding:11px 13px}
.kpi.g{border-left-color:var(--ok)}.kpi.r{border-left-color:var(--danger)}.kpi.y{border-left-color:var(--amber)}
.kpi .l{font-size:11px;color:var(--dim);font-weight:700}.kpi .v{font-size:23px;font-weight:800;margin-top:3px;font-variant-numeric:tabular-nums}.kpi .s{font-size:10.5px;color:var(--faint);margin-top:3px}
.ch-t{font-size:13.5px;font-weight:800}.ch-s{font-size:11px;color:var(--dim);margin:2px 0 10px}
.coming{margin:14px;padding:28px 22px;border:1px dashed var(--border);border-radius:var(--radius);background:var(--surface)}
.banner{background:var(--danger-soft);border:1px solid var(--danger);color:var(--danger);padding:8px 14px;border-radius:var(--radius);font-size:12px;font-weight:700;margin:12px 14px 0}
@media(max-width:900px){.app-frame{grid-template-columns:0 1fr}.app-sidebar{display:none}}
</style></head><body>
<div class="app-frame">
  <header class="app-topbar">
    <span class="logo">◼ Q-cost 관리</span>
    <select class="pick"><option>MEGC · 당진공장</option></select>
    <div class="ab-right">
      <button class="btn">❓</button>
      <select class="pick" onchange="document.documentElement.dataset.theme=this.value">
        <option value="spay-dark">🎨 삼성페이 Dark</option><option value="spay-light">🎨 삼성페이 Light</option><option value="spay-mint">🎨 삼성페이 Mint</option></select>
      <span class="dim" style="font-size:12px">고정세션 · ADMIN</span>
    </div>
  </header>
  <nav class="app-sidebar" id="nav"></nav>
  <main class="app-main">
    <div class="previewbar">📎 Phase 8 미리보기 — 실 DB 스냅샷 49건(총 26,236.435천원). home·cost·sales·target 동작 / 분석·운영군은 다음 단계</div>
    <div id="screen"></div>
  </main>
</div>
<script>
const DATA = ${JSON.stringify(DATA)};
const CAT=["A","P","IF","EF"], CATL={A:"평가(A)",P:"예방(P)",IF:"내부실패(IF)",EF:"외부실패(EF)"}, CATC={A:"#1E6FFF",P:"#2DD4A7",IF:"#FFC542",EF:"#FF5A5F"};
const PAL=["#1E6FFF","#2DD4A7","#FFC542","#FF5A5F","#8B5CF6","#38BDF8"];
const NAV=[["대시보드",[["home","📊 대시보드"]]],["입력",[["cost","✏️ 품질비용 입력"],["sales","💰 매출 입력"]]],["분석",[["trend","📈 월별 추이"],["dept","🏢 부서별 분석"],["paf","🧭 PAF 구조 분석"],["report","📄 월간 리포트"]]],["마스터",[["code","📚 Q-cost 체계"],["rate","🔒 임률·단가"],["target","🎯 연간 목표"]]],["운영",[["close","🗓 월마감"],["org","🏭 조직 관리"],["user","👥 사용자·권한"]]]];
const fmt=(n)=>((n==null)?"-":Number(n).toLocaleString("ko-KR",{maximumFractionDigits:3}));
const pct=(n,d=4)=>Number(n).toFixed(d)+"%";
const cv=(v)=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
let charts=[], filter={dept:"",cat:""}, search="";

let nav="";for(const[g,items]of NAV){nav+='<div class="side-group">'+g+'</div>';for(const[id,label]of items)nav+='<div class="side-item" data-s="'+id+'" onclick="go(\''+id+'\')">'+label+'</div>';}
document.getElementById("nav").innerHTML=nav;

function go(id){document.querySelectorAll(".side-item").forEach(e=>e.classList.toggle("active",e.dataset.s===id));charts.forEach(c=>c.destroy());charts=[];
  const el=document.getElementById("screen");
  if(id==="home")renderHome(el);else if(id==="cost")renderCost(el);else if(id==="sales")renderSales(el);else if(id==="target")renderTarget(el);else if(id==="code")renderCode(el);else if(id==="rate")renderRate(el);else renderSoon(el,id);}

function ab(title,sub,right){return '<div class="actionbar"><span class="crumb">'+title+'<small>'+sub+'</small></span><div class="ab-right">'+(right||"")+'<button class="btn">❓</button></div></div>';}

// ── home ──
function renderHome(el){const d=DATA.dash;
  el.innerHTML=ab("대시보드","홈 › 인터랙티브 · 드릴다운",'<button class="btn export">⬇ Export</button>')+
  '<div style="padding:12px 14px">'+
   '<div class="card" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px;margin-bottom:12px">'+
     '<span class="badge b-ok" style="height:24px">● 실 DB · 49건</span>'+
     '<span class="badge b-warn" style="height:24px">목표매출 '+fmt(d.target.targetSales)+'천원 · 1%</span>'+
     '<span id="drillInfo" class="dim" style="font-size:12px"></span>'+
     '<button class="btn" style="margin-left:auto" onclick="filter={dept:\'\',cat:\'\'};search=\'\';go(\'home\')">필터 초기화</button>'+
   '</div>'+
   '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:12px;margin-bottom:12px">'+
     kpi("누적 Q-cost (~2026-06)",fmt(d.cumulative.total),"천원","")+
     kpi("금월 Q-cost",fmt(d.month.total),"천원","a")+
     kpi("실패비용 비율",pct(d.kpi.failureRatio),"","r")+
     kpi("총품질비용 비율",pct(d.kpi.totalRatio),"","y")+
     kpi("목표 달성률",d.kpi.achievement,"%","g")+
   '</div>'+
   card("월별 Q-cost 추이 · 실패비용 비중","막대=분류별 월간 비용 · 선=실패비중 %",'<div style="height:260px"><canvas id="cTrend"></canvas></div>')+
   '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">'+
     card("분류별 구성비 (누적)","조각 클릭 → 분류 드릴다운(재클릭 해제)",'<div style="height:230px;cursor:pointer"><canvas id="cCat"></canvas></div>')+
     card("부서별 구성비 (누적)","조각 클릭 → 부서 드릴다운",'<div style="height:230px;cursor:pointer"><canvas id="cDept"></canvas></div>')+
   '</div>'+
   '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:12px">'+
     card("부서 × 분류 비용 (누적)","부서별 비용 구조(스택)",'<div style="height:225px"><canvas id="cStack"></canvas></div>')+
     card("Code별 TOP 10","비용 집중 항목(필터 반영)",'<div style="height:225px"><canvas id="cTop"></canvas></div>')+
     card("건별 분포 (월 × 금액)","고액 건 탐지 — 크기=금액(필터 반영)",'<div style="height:225px"><canvas id="cBubble"></canvas></div>')+
   '</div>'+
   '<div class="card" style="margin-top:12px;padding:13px 15px">'+
     '<div class="ch-t">상세 비용 내역</div>'+
     '<div style="display:flex;gap:10px;align-items:center;margin:8px 0">'+
       '<input id="q" class="pick" style="flex:0 0 320px;height:30px;border-radius:15px" placeholder="🔍 부서, Code, 항목, 상세 검색…" oninput="search=this.value;drawTable()">'+
       '<span id="cnt" class="dim" style="margin-left:auto;font-size:12px"></span></div>'+
     '<div style="max-height:340px;overflow:auto;border:1px solid var(--border);border-radius:8px"><table class="ct"><thead><tr><th>발생일</th><th>부서</th><th>분류</th><th>Code</th><th>항목</th><th>상세내용</th><th style="text-align:right">인건비</th><th style="text-align:right">합계</th></tr></thead><tbody id="tb"></tbody></table></div>'+
   '</div>'+
   '<div class="note">※ 모든 수치는 서버 계산 API 스냅샷. 도넛 조각을 클릭하면 분류·부서로 드릴다운됩니다.</div>'+
  '</div>';
  drawTrend();drawCat();drawDept();drawStack();drawTop();drawBubble();drawTable();
}
function kpi(l,v,u,t){return '<div class="card kpi '+(t||"")+'"><div class="l">'+l+'</div><div class="v">'+v+(u?'<span class="dim" style="font-size:11px;margin-left:3px">'+u+'</span>':"")+'</div></div>';}
function card(t,s,body){return '<div class="card" style="padding:13px 15px 9px"><div class="ch-t">'+t+'</div><div class="ch-s">'+s+'</div>'+body+'</div>';}

function cumRows(){return DATA.entries;} // 스냅샷 전체 = 1~6월 누적
function filtered(){return cumRows().filter(r=>(!filter.dept||r.deptName===filter.dept)&&(!filter.cat||r.category===filter.cat)&&(!search||(r.deptName+" "+r.code+" "+r.codeName+" "+r.detail).includes(search)));}
function drillInfo(){const el=document.getElementById("drillInfo");if(!el)return;const p=[];if(filter.cat)p.push("분류="+filter.cat);if(filter.dept)p.push("부서="+filter.dept);el.textContent=p.length?("드릴다운: "+p.join(" · ")):"";}

function drawTrend(){const t=DATA.dash.trend;const ax={ticks:{color:cv("--dim")},grid:{color:cv("--border")}};
  charts.push(new Chart(cTrend,{type:"bar",data:{labels:t.map(x=>x.yearMonth.slice(5)),datasets:[...CAT.map(c=>({label:CATL[c],data:t.map(x=>x[c]),backgroundColor:CATC[c],stack:"s",yAxisID:"y",borderRadius:2})),{type:"line",label:"실패비중 %",data:t.map(x=>x.total?((x.IF+x.EF)/x.total*100):0),borderColor:cv("--danger"),backgroundColor:cv("--danger"),yAxisID:"y1",tension:.3,pointRadius:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:cv("--dim"),font:{size:11}}}},scales:{x:{stacked:true,...ax},y:{stacked:true,...ax},y1:{position:"right",ticks:{color:cv("--danger"),callback:v=>v+"%"},grid:{drawOnChartArea:false}}}}}));}
function drawCat(){const d=DATA.dash.cumulative;const ai=filter.cat?CAT.indexOf(filter.cat):-1;
  charts.push(new Chart(cCat,{type:"doughnut",data:{labels:CAT.map(c=>CATL[c]),datasets:[{data:CAT.map(c=>d[c]),backgroundColor:CAT.map(c=>CATC[c]),borderColor:cv("--surface"),borderWidth:2,offset:CAT.map((_,i)=>i===ai?12:0)}]},options:{responsive:true,maintainAspectRatio:false,cutout:"62%",onClick:(e,els)=>{if(els.length){const c=CAT[els[0].index];filter.cat=filter.cat===c?"":c;go("home");}},plugins:{legend:{position:"bottom",labels:{color:cv("--dim"),font:{size:11},boxWidth:10}}}}}));}
function drawDept(){const rows=DATA.deptcum;const ai=filter.dept?rows.findIndex(r=>r.dept===filter.dept):-1;
  charts.push(new Chart(cDept,{type:"doughnut",data:{labels:rows.map(r=>r.dept),datasets:[{data:rows.map(r=>r.total),backgroundColor:rows.map((_,i)=>PAL[i%PAL.length]),borderColor:cv("--surface"),borderWidth:2,offset:rows.map((_,i)=>i===ai?12:0)}]},options:{responsive:true,maintainAspectRatio:false,cutout:"62%",onClick:(e,els)=>{if(els.length){const dep=rows[els[0].index].dept;filter.dept=filter.dept===dep?"":dep;go("home");}},plugins:{legend:{position:"bottom",labels:{color:cv("--dim"),font:{size:11},boxWidth:10}}}}}));}
function drawStack(){const rows=DATA.deptcum;const ax={ticks:{color:cv("--dim")},grid:{color:cv("--border")}};
  charts.push(new Chart(cStack,{type:"bar",data:{labels:rows.map(r=>r.dept),datasets:CAT.map(c=>({label:CATL[c],data:rows.map(r=>r[c]),backgroundColor:CATC[c],stack:"s",borderRadius:2}))},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:cv("--dim"),font:{size:10},boxWidth:10}}},scales:{x:{stacked:true,...ax},y:{stacked:true,...ax}}}}));}
function drawTop(){const by=new Map();for(const r of filtered()){const e=by.get(r.code)||{label:(r.code+" "+r.codeName).slice(0,22),sum:0};e.sum+=r.total;by.set(r.code,e);}const top=[...by.values()].sort((a,b)=>b.sum-a.sum).slice(0,10);
  charts.push(new Chart(cTop,{type:"bar",data:{labels:top.map(t=>t.label),datasets:[{label:"합계(천원)",data:top.map(t=>t.sum),backgroundColor:cv("--accent"),borderRadius:3}]},options:{indexAxis:"y",responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{color:cv("--dim")},grid:{color:cv("--border")}},y:{ticks:{color:cv("--dim"),font:{size:10}},grid:{display:false}}}}}));}
function drawBubble(){const rows=filtered();const maxT=Math.max(1,...rows.map(r=>r.total));const data=rows.map(r=>({x:parseInt(r.yearMonth.slice(5,7),10),y:r.total,r:4+(r.total/maxT)*18,_c:r.category}));
  charts.push(new Chart(cBubble,{type:"bubble",data:{datasets:[{label:"건별",data,backgroundColor:data.map(d=>CATC[d._c]+"bb")}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:(c)=>c.raw.x+"월 · "+fmt(c.raw.y)+"천원"}}},scales:{x:{title:{display:true,text:"월",color:cv("--dim")},min:0,max:13,ticks:{stepSize:1,color:cv("--dim")},grid:{color:cv("--border")}},y:{title:{display:true,text:"금액(천원)",color:cv("--dim")},ticks:{color:cv("--dim")},grid:{color:cv("--border")}}}}}));}
function drawTable(){const rows=filtered();drillInfo();const tb=document.getElementById("tb");if(!tb)return;
  document.getElementById("cnt").textContent=rows.length+"건 · 합계 "+fmt(rows.reduce((a,r)=>a+r.total,0))+"천원";
  tb.innerHTML=rows.length?rows.map(r=>'<tr><td>'+r.occurredOn+'</td><td>'+r.deptName+'</td><td><span class="badge b-'+r.category.toLowerCase()+'">'+r.category+'</span></td><td>'+r.code+'</td><td>'+r.codeName+'</td><td style="max-width:240px;overflow:hidden;text-overflow:ellipsis">'+r.detail+'</td><td class="num">'+fmt(r.laborCost)+'</td><td class="num" style="font-weight:700">'+fmt(r.total)+'</td></tr>').join(""):'<tr><td colspan="8" class="dim" style="text-align:center;padding:14px">데이터 없음</td></tr>';
  // TOP10·버블도 필터 반영해 갱신
  for(const id of ["cTop","cBubble"]){const c=charts.find(x=>x.canvas&&x.canvas.id===id);if(c){c.destroy();charts=charts.filter(x=>x!==c);}}
  drawTop();drawBubble();
}

// ── cost ──
function renderCost(el){const rows=DATA.entries.filter(r=>r.yearMonth==="2026-06");
  el.innerHTML=ab("품질비용 입력","입력 › cost · EDITOR",'<select class="pick"><option>2026-06</option></select><button class="btn">⬆ Import</button><button class="btn export">⬇ Export</button><button class="btn primary">💾 저장</button>')+
   '<div style="padding:12px 14px"><div class="import-zone" style="margin-top:0">⬆ v7 엑셀 Import — 미리보기 후 저장(멱등: 파일에 있는 월만 교체)</div>'+
   '<div style="display:flex;gap:10px;margin:10px 0 8px"><button class="btn">＋ 행 추가</button><span class="dim" style="margin-left:auto;font-size:12px">2026-06 · '+rows.length+'건 · 합계 '+fmt(rows.reduce((a,r)=>a+r.total,0))+'천원</span></div>'+
   '<div style="overflow:auto;border:1px solid var(--border);border-radius:8px"><table class="ct"><thead><tr><th>발생일</th><th>부서</th><th>Code</th><th>분류</th><th>항목</th><th>상세내용</th><th style="text-align:right">시간</th><th style="text-align:right">인원</th><th style="text-align:right">임률</th><th style="text-align:right">인건비</th><th style="text-align:right">자재</th><th style="text-align:right">외주</th><th style="text-align:right">출장</th><th style="text-align:right">수수료</th><th style="text-align:right">폐기</th><th style="text-align:right">기타</th><th style="text-align:right">합계</th></tr></thead><tbody>'+
   rows.map(r=>'<tr><td>'+r.occurredOn+'</td><td>'+r.deptName+'</td><td>'+r.code+'</td><td><span class="badge b-'+r.category.toLowerCase()+'">'+r.category+'</span></td><td style="color:var(--dim)">'+r.codeName+'</td><td>'+r.detail+'</td><td class="num">'+fmt(r.hours)+'</td><td class="num">'+fmt(r.headcount)+'</td><td class="num">'+fmt(r.rate)+'</td><td class="num calc">'+fmt(r.laborCost)+'</td><td class="num">'+fmt(r.materialCost)+'</td><td class="num">'+fmt(r.outsourceCost)+'</td><td class="num">'+fmt(r.travelCost)+'</td><td class="num">'+fmt(r.feeCost)+'</td><td class="num">'+fmt(r.disposalCost)+'</td><td class="num">'+fmt(r.etcCost)+'</td><td class="num calc" style="font-weight:700">'+fmt(r.total)+'</td></tr>').join("")+
   '</tbody></table></div><div class="note">※ 인건비·합계는 계산열(저장 안 함) — 서버 GET 재계산. 실제 앱은 셀 편집·저장·삭제·Import 미리보기 모달 동작.</div></div>';
}

// ── sales ──
function renderSales(el){const m=DATA.sales.months;
  el.innerHTML=ab("매출 입력","입력 › sales · MANAGER",'<select class="pick"><option>2026년</option></select><button class="btn">⬆ Import</button><button class="btn export">⬇ Export</button><button class="btn primary">💾 저장</button>')+
   '<div style="padding:12px 14px;max-width:720px"><div style="border:1px solid var(--border);border-radius:8px;overflow:hidden"><table class="ct"><thead><tr><th>월</th><th style="text-align:right">매출액(천원) — 입력</th><th style="text-align:right">누적매출액(천원) — 계산</th><th style="text-align:right">전월대비(%) — 계산</th></tr></thead><tbody>'+
   m.map(x=>'<tr><td>'+x.month+'월</td><td class="num">'+fmt(x.amount)+'</td><td class="num calc">'+fmt(x.cumulative)+'</td><td class="num calc">'+(x.momPercent==null?"-":x.momPercent.toFixed(1)+"%")+'</td></tr>').join("")+
   '<tr class="total"><td>연간</td><td class="num">'+fmt(m.reduce((a,x)=>a+x.amount,0))+'</td><td class="num">'+fmt(DATA.sales.totalCumulative)+'</td><td></td></tr>'+
   '</tbody></table></div><div class="note">※ 누적매출액·전월대비는 계산열 — DB엔 매출액만 저장. 6월 누적 8,210,600천원.</div></div>';
}

// ── target ──
function renderTarget(el){const t=DATA.targets.target;const rp={A:t.ratios.ratioA,P:t.ratios.ratioP,IF:t.ratios.ratioIF,EF:t.ratios.ratioEF};
  el.innerHTML=ab("연간 목표","마스터 › target · ADMIN",'<select class="pick"><option>2026년</option></select><button class="btn primary">💾 저장</button>')+
   '<div style="padding:12px 14px;max-width:680px"><div class="card" style="padding:12px 14px;margin-bottom:12px;display:flex;gap:10px;align-items:center"><label style="font-size:12.5px;font-weight:700">목표 누적매출액(천원)</label><b>'+fmt(t.targetSales)+'</b></div>'+
   '<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden"><table class="ct"><thead><tr><th>분류</th><th style="text-align:right">목표 비율(%) — 입력</th><th style="text-align:right">환산 목표금액(천원) — 계산</th></tr></thead><tbody>'+
   CAT.map(c=>'<tr><td><span class="badge b-'+c.toLowerCase()+'">'+CATL[c]+'</span></td><td class="num">'+(rp[c]*100).toFixed(2)+'%</td><td class="num calc">'+fmt(t.amounts[c])+'</td></tr>').join("")+
   '<tr class="total"><td>합계</td><td class="num" style="color:var(--ok)">'+t.totalRatioPct.toFixed(2)+'% ✓</td><td class="num">'+fmt(t.amounts.total)+'</td></tr>'+
   '</tbody></table></div><div class="note">※ 비율합이 1%가 아니면 경고(저장은 허용). 환산금액=목표매출×비율.</div></div>';
}

// ── code ──
function renderCode(el){const cs=DATA.codes;
  el.innerHTML=ab("Q-cost 체계","마스터 › code · 쓰기 ADMIN",'<button class="btn">⬆ Import</button><button class="btn primary">💾 저장</button>')+
   '<div style="padding:12px 14px"><div style="max-height:70vh;overflow:auto;border:1px solid var(--border);border-radius:8px"><table class="ct"><thead><tr><th>분류</th><th>Code</th><th>항목</th><th>정의</th><th>주기</th></tr></thead><tbody>'+
   cs.map(c=>'<tr><td><span class="badge b-'+c.category.toLowerCase()+'">'+c.category+'</span></td><td>'+c.code+'</td><td>'+c.name+'</td><td style="color:var(--dim);max-width:360px;overflow:hidden;text-overflow:ellipsis">'+(c.definition||"")+'</td><td>'+c.cycle+'</td></tr>').join("")+
   '</tbody></table></div><div class="note">※ 표준 34코드 — 체계(참조) Import 시 명칭·정의 갱신됨.</div></div>';
}
function renderRate(el){el.innerHTML=ab("임률·단가 마스터","마스터 › rate · 조회 MANAGER / 쓰기 ADMIN",'<button class="btn">⬆ Import</button><button class="btn primary">💾 저장</button>')+'<div class="banner">🔒 기밀 정보 — 임률·단가·인건비는 MANAGER 이상만 열람 가능하며 외부 유출을 금합니다.</div><div class="coming"><h2 style="font-size:15px;font-weight:800">임률·단가 마스터 (기밀)</h2><p class="dim">기준 임률(S1~S13)·공정별 용기단가(37건 Import 완료) · VIEWER/EDITOR 접근 403. 화면 표는 Phase 10.</p></div>';}
function renderSoon(el,id){const M={trend:["월별 추이","Phase 9","/api/trend"],dept:["부서별 분석","Phase 9","/api/analytics/dept"],paf:["PAF 구조 분석","Phase 9","/api/analytics/paf"],report:["월간 리포트","Phase 9","/api/report/monthly"],close:["월마감","Phase 10","/api/close"],org:["조직 관리","Phase 10","/api/plants·departments"],user:["사용자·권한","Phase 10","/api/users"]}[id]||[id,"",""];
  el.innerHTML=ab(M[0],"",'')+'<div class="coming"><h2 style="font-size:15px;font-weight:800">'+M[0]+' — '+M[1]+' 예정</h2><p class="dim">계산 API는 완료(Phase 6). 화면은 '+M[1]+'에서 이식됩니다. 주 API: <code>'+M[2]+'</code></p><div style="margin-top:12px"><span class="badge b-ok">'+M[1]+'</span></div></div>';}

go("home");
</script>
</body></html>`;

fs.writeFileSync("preview_phase8_앱.html", html, "utf8");
console.log("wrote preview_phase8_앱.html", (html.length / 1024).toFixed(0) + "KB");
