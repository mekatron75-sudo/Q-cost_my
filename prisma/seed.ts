/**
 * prisma/seed.ts
 * 역할: 초기 시드 — Company(1) / Department 7건(SALES만 active) / Setting(theme=blue)
 * 연결: DB구성.md §4 / npm run db:seed / prisma migrate dev 후 자동 실행
 * ✅할것: upsert로 멱등 실행(재실행해도 중복 생성 없음)
 * ⛔말것: SalesRecord 목업데이터 시드 금지(모든 매출 데이터는 엑셀 Import로만)
 * 최근변경: 2026-07-11 최초 작성
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEPARTMENTS = [
  { code: "SALES", name: "영업·매출", isActive: true, sortOrder: 1 },
  { code: "DEV", name: "개발", isActive: false, sortOrder: 2 },
  { code: "PROD", name: "생산", isActive: false, sortOrder: 3 },
  { code: "QUALITY", name: "품질", isActive: false, sortOrder: 4 },
  { code: "PURCHASE", name: "구매", isActive: false, sortOrder: 5 },
  { code: "MATERIAL", name: "자재", isActive: false, sortOrder: 6 },
  { code: "EQUIPMENT", name: "설비", isActive: false, sortOrder: 7 },
];

async function main() {
  const company = await prisma.company.upsert({
    where: { id: 1 },
    update: { name: "(주)데모전자" },
    create: { id: 1, name: "(주)데모전자" },
  });

  for (const d of DEPARTMENTS) {
    await prisma.department.upsert({
      where: { companyId_code: { companyId: company.id, code: d.code } },
      update: { name: d.name, isActive: d.isActive, sortOrder: d.sortOrder },
      create: { companyId: company.id, ...d },
    });
  }

  const SETTINGS = [
    { key: "theme", value: "blue" },
    { key: "companyDisplayName", value: "(주)데모전자" },
  ];
  for (const s of SETTINGS) {
    await prisma.setting.upsert({
      where: { companyId_key: { companyId: company.id, key: s.key } },
      update: { value: s.value },
      create: { companyId: company.id, ...s },
    });
  }

  console.log("Seed 완료: Company 1건 / Department 7건 / Setting 2건");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
