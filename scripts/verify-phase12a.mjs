/**
 * scripts/verify-phase12a.mjs — Phase 12a(rate/codes Export) 통합 검증 (실로그인 기반)
 * 실행: NEXTAUTH_URL=http://localhost:3111 next dev -p 3111 기동 후 → node --env-file=.env scripts/verify-phase12a.mjs
 * 검증: rates export ADMIN 200(xlsx·CONFIDENTIAL·2시트)·MANAGER/EDITOR/VIEWER 403 · codes export VIEWER 200(CONFIDENTIAL 없음)
 *       · AuditLog EXPORT/RateItem(파일명·건수만) · rates Export→개명→재Import 왕복(S6=23 보존)
 * ⛔ 상주 데이터 변경 금지(재Import는 동일값 멱등 upsert). 테스트 계정·감사(__phase12a__)는 finally 정리.
 */
import { PrismaClient } from "@prisma/client";
import * as XLSX from "xlsx";
import { login, jarJson, jarFetch, seedUser } from "./_authHelper.mjs";

const BASE = process.env.BASE ?? "http://localhost:3111";
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const TAG = "__phase12a__";
const PW = "ExportFixture!2026x";

async function cleanup() {
  const us = await prisma.user.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = us.map((u) => u.id);
  if (ids.length) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ userId: { in: ids } }, { targetId: { in: ids } }] } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  }
}

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  const orgId = org.id;
  const plant = await prisma.plant.findFirst({ where: { orgId }, select: { id: true } });
  const plantId = plant.id;
  const dept = await prisma.department.findFirst({ where: { orgId }, select: { id: true } });

  await cleanup();

  try {
    // 역할 픽스처 + 로그인
    await seedUser(prisma, { orgId, email: `${TAG}admin@t.local`, name: "관리자", role: "ADMIN", password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}mgr@t.local`, name: "매니저", role: "MANAGER", password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}ed@t.local`, name: "에디터", role: "EDITOR", deptId: dept.id, password: PW });
    await seedUser(prisma, { orgId, email: `${TAG}viewer@t.local`, name: "뷰어", role: "VIEWER", password: PW });
    const J = {};
    for (const r of ["admin", "mgr", "ed", "viewer"]) {
      const s = await login(BASE, `${TAG}${r}@t.local`, PW);
      J[r] = s.jar; ok(!!s.session?.user?.id, `실로그인: ${r}`);
    }

    const RX = `/api/rates/export?plantId=${plantId}`;

    // ── rates export 역할 게이팅 ──
    ok((await jarJson(BASE, J.viewer, RX)).status === 403, "rates export 403: VIEWER");
    ok((await jarJson(BASE, J.ed, RX)).status === 403, "rates export 403: EDITOR");
    ok((await jarJson(BASE, J.mgr, RX)).status === 403, "rates export 403: MANAGER");

    // ── ADMIN rates export 200 + 파일 검증 ──
    const res = await jarFetch(BASE, J.admin, RX);
    ok(res.status === 200, `rates export 200: ADMIN (실제 ${res.status})`);
    const ct = res.headers.get("content-type") || "";
    ok(ct.includes("spreadsheetml"), `Content-Type xlsx (실제 ${ct.slice(0, 40)})`);
    const buf = Buffer.from(await res.arrayBuffer());
    ok(buf[0] === 0x50 && buf[1] === 0x4b, "xlsx 파일 서명(PK) 확인");
    const wb = XLSX.read(buf);
    ok(wb.SheetNames.length === 2 && wb.SheetNames[0] === "기준표" && wb.SheetNames[1] === "공정별 용기단가", `시트 2개(기준표·공정별 용기단가) (실제 ${wb.SheetNames.join(",")})`);
    ok(wb.Sheets["기준표"]["B1"]?.v === "CONFIDENTIAL", "기준표 B1 CONFIDENTIAL 셀");

    // ── codes export: VIEWER 허용·CONFIDENTIAL 없음 ──
    const cres = await jarFetch(BASE, J.viewer, "/api/codes/export");
    ok(cres.status === 200, `codes export 200: VIEWER (실제 ${cres.status})`);
    const cbuf = Buffer.from(await cres.arrayBuffer());
    const cwb = XLSX.read(cbuf);
    ok(cwb.SheetNames.length === 1 && cwb.SheetNames[0] === "체계(참조)", `codes 단일 시트 체계(참조) (실제 ${cwb.SheetNames.join(",")})`);
    ok(cwb.Sheets["체계(참조)"]["B1"]?.v !== "CONFIDENTIAL", "codes CONFIDENTIAL 없음");

    // ── AuditLog EXPORT/RateItem (파일명·건수만, 값 미저장) ──
    const adminUser = await prisma.user.findUnique({ where: { email: `${TAG}admin@t.local` }, select: { id: true } });
    const ex = await prisma.auditLog.findFirst({ where: { action: "EXPORT", table_: "RateItem", userId: adminUser.id }, orderBy: { createdAt: "desc" }, select: { diff: true } });
    const diffStr = JSON.stringify(ex?.diff ?? {});
    ok(!!ex && ex.diff?.filename?.includes("임률단가_") && typeof ex.diff?.count === "number", `AuditLog EXPORT/RateItem 기록(파일명·건수)`);
    ok(!/"value"|"unit"|"note"/.test(diffStr) && !diffStr.includes("23"), "AuditLog diff에 값 미저장(파일명·건수만)");

    // ── 왕복: 기준표 시트를 임률_단가표(참조)로 개명 → 재Import(동일값 멱등) → S6=23 보존 ──
    const imp = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(imp, wb.Sheets["기준표"], "임률_단가표(참조)");
    const impBytes = XLSX.write(imp, { type: "array", bookType: "xlsx" });
    const fd = new FormData();
    fd.append("file", new File([Buffer.from(impBytes)], "reimport.xlsx"));
    fd.append("plantId", plantId);
    const impRes = await fetch(`${BASE}/api/rates/import`, { method: "POST", headers: { Cookie: J.admin.header() }, body: fd });
    const impJson = await impRes.json();
    ok(impRes.status === 200 && impJson.data?.upserted > 0, `Export→재Import 왕복 200·upserted ${impJson.data?.upserted}`);
    const s6 = await prisma.rateItem.findFirst({ where: { orgId, plantId, code: "S6" }, select: { value: true } });
    ok(Number(s6?.value) === 23, `재Import 후 S6=23 보존 (실제 ${s6?.value})`);
  } finally {
    await cleanup();
  }

  console.log(`\nPhase 12a 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main()
  .catch((e) => { console.error("✗ 오류:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
