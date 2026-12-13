// 신고 사유·상태 목록. 서버와 브라우저에서 함께 쓴다. (DB check 제약과 같은 값)
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, first, positiveInt } from "./list-query";

export const REPORT_REASONS = [
  { value: "spam", label: "스팸·광고" },
  { value: "abuse", label: "욕설·괴롭힘" },
  { value: "adult", label: "음란물" },
  { value: "illegal", label: "불법 정보" },
  { value: "other", label: "기타" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const REPORT_STATUSES = [
  { value: "pending", label: "대기" },
  { value: "resolved", label: "처리 완료" },
  { value: "dismissed", label: "반려" },
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number]["value"];

export const REPORT_DETAIL_MAX = 300;
export const ALREADY_REPORTED = "이미 접수된 신고입니다";

export function isReportReason(value: string): value is ReportReason {
  return REPORT_REASONS.some((r) => r.value === value);
}

export function reasonLabel(value: string) {
  return REPORT_REASONS.find((r) => r.value === value)?.label ?? value;
}

export function reportStatusLabel(value: string) {
  return REPORT_STATUSES.find((s) => s.value === value)?.label ?? value;
}

// /admin/reports 조회 조건 (status=all|pending|resolved|dismissed, page, page_size)
export type ReportQuery = { status: ReportStatus | "all"; page: number; pageSize: number };

export function parseReportQuery(params: Record<string, string | string[] | undefined>): ReportQuery {
  const status = first(params.status);
  return {
    status: status === "all" || REPORT_STATUSES.some((s) => s.value === status) ? (status as ReportQuery["status"]) : "pending",
    page: positiveInt(first(params.page), 1),
    pageSize: Math.min(positiveInt(first(params.page_size), DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  };
}

export function buildReportHref(query: ReportQuery) {
  const params = new URLSearchParams();
  if (query.status !== "pending") params.set("status", query.status);
  params.set("page", String(query.page));
  params.set("page_size", String(query.pageSize));
  return `/admin/reports?${params.toString()}`;
}
