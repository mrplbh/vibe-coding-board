import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import HidePostToggle from "@/components/HidePostToggle";
import Pager from "@/components/Pager";
import { createRequestLogger } from "@/lib/logger.server";
import { getAdminPosts } from "@/lib/admin";
import { STATUSES, buildAdminHref, parseAdminQuery } from "@/lib/admin-query";
import { PAGE_SIZE_OPTIONS, Q_MAX, categoryLabel } from "@/lib/list-query";
import styles from "./admin.module.css";

export const metadata: Metadata = { title: "관리자 | 바이브코딩 게시판" };

const koreanTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "short",
  timeStyle: "short",
});

async function AdminPosts({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  // 관리자가 아니면(로그인 안 함 포함) 메인으로 보낸다.
  const log = await createRequestLogger({ path: "/admin" });
  if (!log.member?.isAdmin) {
    log.warn("admin.access.reject", { reason: log.member ? "not_admin" : "login_required", method: "GET" });
    redirect("/");
  }

  const query = parseAdminQuery(await searchParams);
  const { posts, total, totalPages } = await getAdminPosts(query);

  if (total > 0 && query.page > totalPages) {
    redirect(buildAdminHref({ ...query, page: totalPages }));
  }

  return (
    <>
      {/* 조회 버튼을 누르면 page=1로 돌아간다. */}
      <form action="/admin" className={styles.filters}>
        <input type="search" name="q" defaultValue={query.q} maxLength={Q_MAX} placeholder="제목·내용 검색" aria-label="검색어" />
        <select name="status" defaultValue={query.status} aria-label="상태">
          {STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select name="page_size" defaultValue={String(query.pageSize)} aria-label="페이지당 개수">
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>{n}개씩</option>
          ))}
        </select>
        <input type="hidden" name="page" value="1" />
        <button type="submit">조회</button>
      </form>

      <p className={styles.info}>
        {total > 0 ? `${total}개 중 ${query.page} / ${totalPages} 페이지` : "조건에 맞는 글이 없어요."}
        {total === 0 && (query.q || query.status !== "all") && (
          <>
            {" "}
            <Link href={buildAdminHref({ q: "", status: "all", page: 1, pageSize: query.pageSize })}>조건 초기화</Link>
          </>
        )}
      </p>

      {total > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>번호</th>
                <th>상태</th>
                <th>분류</th>
                <th>제목</th>
                <th>작성자</th>
                <th>댓글</th>
                <th>작성일</th>
                <th>삭제일</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((post) => (
                <tr key={post.id} className={post.deletedAt ? styles.hiddenRow : undefined}>
                  <td>{post.id}</td>
                  <td>
                    <span className={post.deletedAt ? styles.badgeHidden : styles.badgeVisible}>
                      {post.deletedAt ? "숨김" : "게시 중"}
                    </span>
                  </td>
                  <td>{categoryLabel(post.category)}</td>
                  <td className={styles.title}>{post.title}</td>
                  <td>{post.nickname}</td>
                  <td>{post.commentCount}</td>
                  <td>{koreanTime.format(new Date(post.createdAt))}</td>
                  <td>{post.deletedAt ? koreanTime.format(new Date(post.deletedAt)) : "-"}</td>
                  <td>
                    <HidePostToggle postId={post.id} hidden={!!post.deletedAt} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={query.page} totalPages={totalPages} href={(page) => buildAdminHref({ ...query, page })} />
    </>
  );
}

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <main className={styles.main}>
      <h1>관리자 · 글 관리</h1>
      <AdminNav current="posts" />
      <p className={styles.lead}>삭제된(숨김) 글까지 모두 보고, 숨기거나 되살릴 수 있어요.</p>
      <Suspense fallback={<p className={styles.lead}>불러오는 중…</p>}>
        <AdminPosts searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
