// 게시판 목록의 검색·필터·정렬·페이지 조건.
// 화면 상태가 아니라 URL 쿼리(q, category, sort, page, page_size)로 주고받는다.
// 서버(목록 조회)와 브라우저(조건 바꾸기) 양쪽에서 함께 쓴다.

export const CATEGORIES = [
  { value: "notice", label: "공지" },
  { value: "free", label: "자유" },
  { value: "question", label: "질문" },
  { value: "tip", label: "팁" },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];

export const SORTS = [
  { value: "latest", label: "최신순" },
  { value: "oldest", label: "오래된순" },
  { value: "comments", label: "댓글 많은순" },
  { value: "likes", label: "좋아요 많은순" },
  { value: "title", label: "제목순" },
] as const;

export type Sort = (typeof SORTS)[number]["value"];

export const DEFAULT_SORT: Sort = "latest";
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 50;
export const PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const;
export const Q_MAX = 50;

export type ListQuery = {
  q: string;
  category: Category | "";
  sort: Sort;
  page: number;
  pageSize: number;
};

type RawParams = Record<string, string | string[] | undefined>;

export function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function positiveInt(value: string, fallback: number) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

export function isCategory(value: string): value is Category {
  return CATEGORIES.some((c) => c.value === value);
}

export function categoryLabel(value: string) {
  return CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

// URL 쿼리를 안전한 값으로 바꾼다. 잘못된 값은 기본값으로 되돌린다.
export function parseListQuery(params: RawParams): ListQuery {
  const category = first(params.category);
  const sort = first(params.sort);
  return {
    q: first(params.q).trim().slice(0, Q_MAX),
    category: isCategory(category) ? category : "",
    sort: SORTS.some((s) => s.value === sort) ? (sort as Sort) : DEFAULT_SORT,
    page: positiveInt(first(params.page), 1),
    pageSize: Math.min(positiveInt(first(params.page_size), DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  };
}

export function hasConditions(query: ListQuery) {
  return query.q !== "" || query.category !== "" || query.sort !== DEFAULT_SORT;
}

// 조건으로 목록 주소를 만든다. 빈 검색어·전체 분류·기본 정렬은 주소에서 뺀다.
// 예: /posts?q=공지&category=notice&sort=oldest&page=1&page_size=10
export function buildListHref(basePath: string, query: ListQuery) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.sort !== DEFAULT_SORT) params.set("sort", query.sort);
  params.set("page", String(query.page));
  params.set("page_size", String(query.pageSize));
  return `${basePath}?${params.toString()}`;
}
