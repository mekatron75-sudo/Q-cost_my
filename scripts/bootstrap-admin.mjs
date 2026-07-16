/**
 * scripts/bootstrap-admin.mjs — 1회성 초기 ADMIN 부트스트랩 (Phase 11a)
 * 역할: 인증 도입 후 최초 ADMIN 계정을 환경변수 입력으로 1회 생성. seed에 계정 하드코딩 없이 부트스트랩.
 * 실행(로컬, 승인 후):
 *   BOOTSTRAP_ADMIN_EMAIL=admin@example.com BOOTSTRAP_ADMIN_PASSWORD='<12자 이상>' \
 *   BOOTSTRAP_ADMIN_NAME='관리자' node --env-file=.env scripts/bootstrap-admin.mjs
 *   (검토용 예행연습은 끝에 --dry-run)
 * 안전장치: 활성 ADMIN 존재 시 거부 · 이메일 중복 거부 · 비밀번호 12자 미만 거부 · org 없으면 거부
 *          · bcrypt 해시만 저장 · mustChangePassword=true(최초 변경 강제) · 비밀번호는 절대 출력 안 함
 * ⛔ 기존 데이터 삭제·초기화 금지. 실제 생성은 별도 승인 전 실행 금지.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LEN = 12;
const DRY_RUN = process.argv.includes("--dry-run") || process.env.DRY_RUN === "1";

function die(msg) {
  console.error("✗ 부트스트랩 거부:", msg);
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
  const name = (process.env.BOOTSTRAP_ADMIN_NAME ?? "관리자").trim();

  // 1) 입력 검증 (비밀번호 값은 출력하지 않음)
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) die("BOOTSTRAP_ADMIN_EMAIL 형식 오류 또는 누락");
  if (!password) die("BOOTSTRAP_ADMIN_PASSWORD 누락");
  if (password.length < MIN_PASSWORD_LEN) die(`비밀번호는 최소 ${MIN_PASSWORD_LEN}자 이상`);
  if (!name) die("BOOTSTRAP_ADMIN_NAME 비어있음");

  // 2) 대상 조직 — 시드된 첫 org
  const org = await prisma.organization.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (!org) die("조직(Organization)이 없습니다. 먼저 `npm run db:seed` 실행");

  // 3) 활성 ADMIN 존재 시 거부 (1회성 보장)
  const activeAdmins = await prisma.user.count({
    where: { orgId: org.id, role: "ADMIN", active: true },
  });
  if (activeAdmins > 0) die(`이미 활성 ADMIN이 ${activeAdmins}명 존재 — 부트스트랩 불필요`);

  // 4) 이메일 중복 거부
  const dup = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (dup) die(`이메일 중복: ${email}`);

  if (DRY_RUN) {
    console.log("✓ [dry-run] 모든 안전장치 통과 — 실제 생성은 --dry-run 없이 실행");
    console.log(`  대상 org: ${org.name} (${org.id}) · email: ${email} · role: ADMIN · mustChangePassword: true`);
    return;
  }

  // 5) 생성 — bcrypt 해시만 저장, 최초 변경 강제
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const created = await prisma.user.create({
    data: {
      orgId: org.id,
      email,
      name,
      password: hash,
      role: "ADMIN",
      active: true,
      mustChangePassword: true,
      passwordChangedAt: null,
    },
    select: { id: true, email: true, role: true },
  });

  await prisma.auditLog.create({
    data: {
      orgId: org.id,
      userId: created.id,
      action: "CREATE",
      table_: "User",
      targetId: created.id,
      diff: { bootstrap: true, role: "ADMIN", email: created.email },
    },
  });

  console.log("✓ 초기 ADMIN 생성 완료");
  console.log(`  id: ${created.id} · email: ${created.email} · role: ${created.role}`);
  console.log("  ⚠ 최초 로그인 후 비밀번호 변경이 강제됩니다(mustChangePassword=true).");
  // 비밀번호는 어떤 경우에도 출력하지 않는다.
}

main()
  .catch((e) => {
    console.error("✗ 오류:", e?.message ?? e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
