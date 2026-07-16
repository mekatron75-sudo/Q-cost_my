/**
 * scripts/verify-phase11a.mjs — Phase 11a(인증 기반) DB/무결성 검증 (서버 불필요)
 * 실행: node --env-file=.env scripts/verify-phase11a.mjs
 * 검증: additive 컬럼(mustChangePassword·passwordChangedAt)·기본값 · bcrypt 해시 저장/검증 · 비활성 플래그
 *       · 부트스트랩 활성ADMIN 가드 count · 이메일 unique 거부 · users 라우트 password 미노출(소스) · 기존데이터 불변
 * ⛔ 스키마·기존데이터 불변. 테스트 계정(__phase11a__*)은 finally에서 전량 삭제.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";

const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, m) => (c ? (pass++, console.log("  ✓", m)) : (fail++, console.error("  ✗", m)));
const TAG = "__phase11a__";

async function main() {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!org) throw new Error("org 없음 — db:seed 먼저");
  const orgId = org.id;

  const baseline = {
    org: await prisma.organization.count(),
    plant: await prisma.plant.count(),
    qcostCode: await prisma.qcostCode.count(),
    user: await prisma.user.count(),
  };
  ok(baseline.org === 1 && baseline.plant === 1 && baseline.qcostCode === 34, `기존 데이터 기준선(org=1·plant=1·code=34, user=${baseline.user})`);

  const created = [];
  try {
    // A. additive 컬럼 + 기본값 (mustChangePassword=true, passwordChangedAt=null)
    const hash = await bcrypt.hash("S3cure-Temp-Pass!", 10);
    const u1 = await prisma.user.create({
      data: { orgId, email: `${TAG}a@test.local`, name: "테스트A", password: hash, role: "EDITOR", active: true },
      select: { id: true, mustChangePassword: true, passwordChangedAt: true, password: true },
    });
    created.push(u1.id);
    ok(u1.mustChangePassword === true && u1.passwordChangedAt === null, "신규 사용자 기본값 mustChangePassword=true·passwordChangedAt=null");

    // B. bcrypt 해시 저장/검증
    ok(/^\$2[aby]\$\d{2}\$/.test(u1.password) && u1.password !== "S3cure-Temp-Pass!", "비밀번호는 bcrypt 해시로만 저장(평문 아님)");
    ok((await bcrypt.compare("S3cure-Temp-Pass!", u1.password)) === true, "올바른 비밀번호 compare=true");
    ok((await bcrypt.compare("wrong", u1.password)) === false, "틀린 비밀번호 compare=false");

    // C. 비활성 플래그 저장(로그인 차단 근거)
    const u2 = await prisma.user.create({
      data: { orgId, email: `${TAG}off@test.local`, name: "비활성", password: hash, role: "VIEWER", active: false },
      select: { id: true, active: true },
    });
    created.push(u2.id);
    ok(u2.active === false, "비활성 사용자 active=false 저장");

    // D. 부트스트랩 활성 ADMIN 가드 — count 쿼리가 활성 ADMIN 존재를 감지
    const admin = await prisma.user.create({
      data: { orgId, email: `${TAG}admin@test.local`, name: "임시관리자", password: hash, role: "ADMIN", active: true },
      select: { id: true },
    });
    created.push(admin.id);
    const activeAdmins = await prisma.user.count({ where: { orgId, role: "ADMIN", active: true } });
    ok(activeAdmins >= 1, `부트스트랩 가드: 활성 ADMIN ${activeAdmins}명 감지 → 재부트스트랩 거부 근거`);

    // E. 이메일 unique 거부
    let dupRejected = false;
    try {
      await prisma.user.create({ data: { orgId, email: `${TAG}a@test.local`, name: "중복", password: hash, role: "VIEWER", active: true } });
    } catch { dupRejected = true; }
    ok(dupRejected, "이메일 중복 생성 거부(unique)");

    // F. users 라우트 소스가 password를 select/응답에 포함하지 않음
    const routeSrc = readFileSync(new URL("../app/api/users/route.ts", import.meta.url), "utf8");
    ok(!/password:\s*true/.test(routeSrc) && !/\bpassword\b/.test(routeSrc.replace(/⛔.*|password는[^\n]*/g, "")), "users GET 라우트: password 미선택·미노출");

    // G. 부트스트랩 스크립트가 비밀번호 '값'을 출력하지 않음(소스 가드)
    //    플래그명 mustChangePassword 등은 오탐이므로 제거 후, 비밀번호 변수/env를 로그하는지만 검사.
    const bootSrc = readFileSync(new URL("./bootstrap-admin.mjs", import.meta.url), "utf8");
    const logLines = bootSrc.split("\n").filter((l) => /console\.(log|error)/.test(l));
    const leaks = logLines.filter((l) =>
      /\$\{?\s*password\b/.test(l) || /\bBOOTSTRAP_ADMIN_PASSWORD\b/.test(l) || /\bhash\b/.test(l),
    );
    ok(/출력하지 않는다|출력 안 함/.test(bootSrc) && leaks.length === 0, "부트스트랩: 비밀번호 값·해시 콘솔 출력 없음");
  } finally {
    if (created.length) await prisma.user.deleteMany({ where: { id: { in: created } } });
    await prisma.auditLog.deleteMany({ where: { targetId: { in: created } } });
  }

  // 정리 후 기준선 복귀 확인
  const after = await prisma.user.count();
  ok(after === baseline.user, `테스트 계정 정리 완료(user ${after} = 기준선 ${baseline.user})`);

  console.log(`\nPhase 11a 검증: ${pass} pass / ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main()
  .catch((e) => { console.error("✗ 오류:", e?.message ?? e); process.exit(1); })
  .finally(() => prisma.$disconnect());
