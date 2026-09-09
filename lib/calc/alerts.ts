/**
 * lib/calc/alerts.ts
 * 역할: 대시보드 "Q-cost 경고 알림" 패널의 규칙기반 경고 생성(순수 함수) — 이미 계산된 KPI·비율만 사용
 * 연결: /api/dashboard/alerts(GET) / lib/calc/formulas·agg(DashboardResult 일부) — 재계산 없이 판정만
 * ✅할것: 판정은 이미 계산된 값(ratio·kpi)만 사용, 임계값은 여기 상수로 고정(1차 하드코딩, 설정화는 후속 과제)
 * ⛔말것: 여기서 집계·DB 접근 금지, 신규 계산 로직 추가 금지(formulas.ts만 정본)
 * 최근변경: 2026-08-24 대시보드 확장 Phase D 최초 작성
 */
import type { CategorySums, Kpi } from "@/lib/calc/formulas";

export interface Alert {
  severity: "warn" | "danger";
  message: string;
}

const EF_RATIO_THRESHOLD_PCT = 30; // 외부실패비용 비중(누적 총Q-cost 대비) 경고 임계값

export interface AlertInput {
  cumulative: CategorySums & { ratio: CategorySums };
  kpi: Kpi;
  target: { ratioPct: CategorySums };
}

/** 이미 계산된 누적 비율·KPI만 보고 경고 목록을 만든다. 새 계산 없음. */
export function buildAlerts(input: AlertInput): Alert[] {
  const alerts: Alert[] = [];
  const efRatio = input.cumulative.ratio.EF;

  if (efRatio > EF_RATIO_THRESHOLD_PCT) {
    alerts.push({
      severity: "danger",
      message: `외부실패비용 비중이 ${EF_RATIO_THRESHOLD_PCT}%를 초과했습니다. (현재 ${efRatio.toFixed(1)}%)`,
    });
  }

  const targetFailurePct = input.target.ratioPct.IF + input.target.ratioPct.EF;
  if (targetFailurePct > 0 && input.kpi.failureRatio > targetFailurePct) {
    alerts.push({
      severity: "warn",
      message: `매출 대비 실패비용 비율이 목표(${targetFailurePct.toFixed(2)}%)를 초과했습니다. (현재 ${input.kpi.failureRatio.toFixed(2)}%)`,
    });
  }

  if (input.kpi.achievement < 100) {
    alerts.push({
      severity: "warn",
      message: `목표 달성률이 100% 미만입니다. (현재 ${input.kpi.achievement.toFixed(1)}%)`,
    });
  }

  return alerts;
}
