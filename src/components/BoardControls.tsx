"use client";

import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import {
  CATEGORIES,
  PAGE_SIZE_OPTIONS,
  Q_MAX,
  SORTS,
  buildListHref,
  type ListQuery,
} from "@/lib/list-query";
import { clientLog } from "@/lib/logger.client";
import styles from "./board-controls.module.css";

type Props = { basePath: string; query: ListQuery };

// 검색·분류·정렬·개수 선택. 바꾸면 URL만 바꾸고, 목록은 서버가 URL을 보고 다시 그린다.
// 조건이 바뀌면 항상 1페이지부터 보여 준다.
export default function BoardControls({ basePath, query }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function go(changes: Partial<ListQuery>) {
    const next = { ...query, ...changes, page: 1 };
    clientLog.info("post.list.filter", {
      category: next.category || null,
      sort: next.sort,
      qLength: next.q.length,
      page: next.page,
      pageSize: next.pageSize,
    });
    startTransition(() => {
      router.push(buildListHref(basePath, { ...query, ...changes, page: 1 }));
    });
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    go({ q });
  }

  return (
    <div className={styles.controls} aria-busy={pending}>
      <form role="search" className={styles.search} onSubmit={onSearch}>
        <input
          key={query.q}
          name="q"
          type="search"
          defaultValue={query.q}
          maxLength={Q_MAX}
          placeholder="제목이나 내용으로 검색"
          aria-label="검색어"
        />
        <button type="submit">검색</button>
      </form>
      <div className={styles.selects}>
        <select
          aria-label="분류"
          value={query.category}
          onChange={(e) => go({ category: e.target.value as ListQuery["category"] })}
        >
          <option value="">전체 분류</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <select
          aria-label="정렬"
          value={query.sort}
          onChange={(e) => go({ sort: e.target.value as ListQuery["sort"] })}
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select
          aria-label="한 페이지에 보일 글 수"
          value={query.pageSize}
          onChange={(e) => go({ pageSize: Number(e.target.value) })}
        >
          {!PAGE_SIZE_OPTIONS.some((n) => n === query.pageSize) && (
            <option value={query.pageSize}>{query.pageSize}개씩</option>
          )}
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>{n}개씩</option>
          ))}
        </select>
      </div>
    </div>
  );
}
