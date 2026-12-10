// 관리자 글 목록 조건. URL 쿼리(q, status, page, page_size)로 주고받는다.
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, Q_MAX, first, positiveInt } from "./list-query";

export const STATUSES = [
  { value: "all", label: "전체" },
  { value: "visible", label: "게시 중" },
  { value: "hidden", label: "숨김(삭제됨)" },
] as const;

export type Status = (typeof STATUSES)[number]["value"];

export type AdminQuery = {
  q: string;
  status: Status;
  page: number;
  pageSize: number;
};

type RawParams = Record<string, string | string[] | undefined>;

export function parseAdminQuery(params: RawParams): AdminQuery {
  const status = first(params.status);
  return {
    q: first(params.q).trim().slice(0, Q_MAX),
    status: STATUSES.some((s) => s.value === status) ? (status as Status) : "all",
    page: positiveInt(first(params.page), 1),
    pageSize: Math.min(positiveInt(first(params.page_size), DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  };
}

// 예: /admin?q=공지&status=hidden&page=1&page_size=10
export function buildAdminHref(query: AdminQuery) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.status !== "all") params.set("status", query.status);
  params.set("page", String(query.page));
  params.set("page_size", String(query.pageSize));
  return `/admin?${params.toString()}`;
}
