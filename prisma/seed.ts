/**
 * prisma/seed.ts
 * 역할: 초기 시드 — 테넌트 루트(Organization MEGC / Plant 당진공장 / 부서 6종) + 표준 Q-cost 34코드 + 2026 기본 목표
 * 연결: DB구성 §4 시드정책 / API명세 / lib/session.ts(첫 org·plant를 고정세션이 조회) / npm run db:seed
 * ✅할것: upsert로 멱등 실행(재실행 중복 없음). 34코드는 code+category+cycle만 확정 — name은 placeholder(체계(참조) Import 시 upsert 갱신)
 * ⛔말것: 더미 CostEntry·MonthlySales·RateItem 시드 금지(모든 실데이터는 엑셀 Import). 계산값 저장 금지.
 * 최근변경: 2026-07-15 Phase 1 — kpi-board 시드를 Q-cost 테넌트 루트+34코드로 전면 교체
 */
import { PrismaClient, QcostCategory, Cycle } from "@prisma/client";

const prisma = new PrismaClient();

const ORG_NAME = "MEGC";
const PLANT_NAME = "당진공장";

// 부서 6종 — 부서_입력 6시트 대응 (DB구성 §1). name이 CostEntry Import의 부서 조회 키.
const DEPARTMENTS = ["품질", "생산", "개발", "물류", "구매", "영업"];

// 표준 Q-cost 34코드 — A1~A11(11)·P1~P9(9)·IF1~IF8(8)·EF1~EF6(6).
// name은 placeholder(코드값). 실제 항목명·정의·산출식은 체계(참조) 시트 Import 시 (orgId,code) 기준 upsert로 채움(ERD §4).
function buildCodes(): { category: QcostCategory; code: string }[] {
  const spec: [QcostCategory, number][] = [
    [QcostCategory.A, 11],
    [QcostCategory.P, 9],
    [QcostCategory.IF, 8],
    [QcostCategory.EF, 6],
  ];
  const out: { category: QcostCategory; code: string }[] = [];
  for (const [category, count] of spec) {
    for (let i = 1; i <= count; i++) out.push({ category, code: `${category}${i}` });
  }
  return out; // 총 34
}

async function main() {
  // 1) 테넌트 루트 조직 (고정 id로 멱등)
  const org = await prisma.organization.upsert({
    where: { id: "seed-org-megc" },
    update: { name: ORG_NAME },
    create: { id: "seed-org-megc", name: ORG_NAME },
  });

  // 2) 공장
  const plant = await prisma.plant.upsert({
    where: { orgId_name: { orgId: org.id, name: PLANT_NAME } },
    update: {},
    create: { orgId: org.id, name: PLANT_NAME },
  });

  // 3) 부서 6종
  for (let i = 0; i < DEPARTMENTS.length; i++) {
    const name = DEPARTMENTS[i];
    await prisma.department.upsert({
      where: { orgId_name: { orgId: org.id, name } },
      update: { sortNo: i + 1 },
      create: { orgId: org.id, name, sortNo: i + 1 },
    });
  }

  // 4) 표준 34코드 (name=placeholder, Import 시 갱신. 기존 name/formula는 보존)
  const codes = buildCodes();
  for (const c of codes) {
    await prisma.qcostCode.upsert({
      where: { orgId_code: { orgId: org.id, code: c.code } },
      update: { category: c.category },
      create: {
        orgId: org.id,
        category: c.category,
        code: c.code,
        name: c.code, // placeholder
        cycle: Cycle.MONTHLY,
        active: true,
      },
    });
  }

  // 5) 2026 기본 목표(조직 설정값 — DB구성 §2 예시치). target 화면(Phase 8)에서 편집 가능.
  await prisma.annualTarget.upsert({
    where: { plantId_year: { plantId: plant.id, year: 2026 } },
    update: {},
    create: {
      orgId: org.id,
      plantId: plant.id,
      year: 2026,
      targetSales: 19110000, // 천원 — 목표 누적매출
      ratioA: 0.003,
      ratioP: 0.0045,
      ratioIF: 0.0005,
      ratioEF: 0.002, // 합 1%
    },
  });

  const counts = {
    org: await prisma.organization.count(),
    plant: await prisma.plant.count(),
    department: await prisma.department.count(),
    qcostCode: await prisma.qcostCode.count(),
    annualTarget: await prisma.annualTarget.count(),
  };
  console.log("✅ seed 완료:", counts);
  if (counts.qcostCode !== 34) throw new Error(`QcostCode 34 기대, 실제 ${counts.qcostCode}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
