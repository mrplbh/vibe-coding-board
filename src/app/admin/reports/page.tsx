import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import AdminNav from "@/components/AdminNav";
import Pager from "@/components/Pager";
import ReportHandleButtons from "@/components/ReportHandleButtons";
import { createRequestLogger } from "@/lib/logger.server";
import { PAGE_SIZE_OPTIONS } from "@/lib/list-query";
import { REPORT_STATUSES, buildReportHref, parseReportQuery, reasonLabel, reportStatusLabel } from "@/lib/report-options";
import { getAdminReports, getRecentHideHistories } from "@/lib/reports";
import styles from "../admin.module.css";

export const metadata: Metadata = { title: "신고 관리 | 바이브코딩 게시판" };

const koreanTime = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });
const time = (iso: string) => koreanTime.format(new Date(iso));

const SOURCE_LABEL: Record<string, string> = { author: "작성자 삭제", admin: "관리자", report: "신고 처리" };

const STATUS_CLASS: Record<string, string> = {
  pending: styles.badgePending,
  resolved: styles.badgeVisible,
  dismissed: styles.badgeMuted,
};

async function Reports({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  const log = await createRequestLogger({ path: "/admin/reports" });
  if (!log.member?.isAdmin) {
    log.warn("admin.access.reject", { reason: log.member ? "not_admin" : "login_required", method: "GET" });
    redirect("/");
  }

  const query = parseReportQuery(await searchParams);
  const [{ reports, total, totalPages, pendingCount }, histories] = await Promise.all([
    getAdminReports(query),
    getRecentHideHistories(30),
  ]);

  if (total > 0 && query.page > totalPages) redirect(buildReportHref({ ...query, page: totalPages }));

  return (
    <>
      <form action="/admin/reports" className={styles.filters}>
        <select name="status" defaultValue={query.status} aria-label="처리 상태">
          <option value="all">전체</option>
          {REPORT_STATUSES.map((s) => (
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
        {`대기 중인 신고 ${pendingCount}건 · `}
        {total > 0 ? `${total}건 중 ${query.page} / ${totalPages} 페이지` : "조건에 맞는 신고가 없어요."}
      </p>

      {total > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>번호</th>
                <th>신고일</th>
                <th>글</th>
                <th>작성자</th>
                <th>신고자</th>
                <th>사유</th>
                <th>상세</th>
                <th>상태</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{time(r.createdAt)}</td>
                  <td className={styles.title}>
                    {r.postHidden && <span className={styles.badgeHidden}>숨김</span>} {r.postTitle}
                  </td>
                  <td>{r.author}</td>
                  <td>{r.reporter}</td>
                  <td>{reasonLabel(r.reason)}</td>
                  <td className={styles.detail}>{r.detail ?? "-"}</td>
                  <td>
                    <span className={STATUS_CLASS[r.status]}>{reportStatusLabel(r.status)}</span>
                  </td>
                  <td>
                    {r.status === "pending" ? (
                      <ReportHandleButtons reportId={r.id} />
                    ) : (
                      <span className={styles.handled}>
                        {r.handler ?? "-"} · {r.handledAt ? time(r.handledAt) : "-"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={query.page} totalPages={totalPages} href={(page) => buildReportHref({ ...query, page })} />

      <h2 className={styles.sectionTitle}>숨김·복구 이력 (최근 30건)</h2>
      {histories.length === 0 ? (
        <p className={styles.info}>아직 이력이 없어요.</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>일시</th>
                <th>글</th>
                <th>동작</th>
                <th>경로</th>
                <th>처리자</th>
                <th>현재 상태</th>
              </tr>
            </thead>
            <tbody>
              {histories.map((h) => (
                <tr key={h.id}>
                  <td>{time(h.createdAt)}</td>
                  <td className={styles.title}>{`#${h.postId} ${h.postTitle}`}</td>
                  <td>{h.action === "hide" ? "숨김" : "복구"}</td>
                  <td>
                    {SOURCE_LABEL[h.source] ?? h.source}
                    {h.reportId !== null && ` (신고 #${h.reportId})`}
                  </td>
                  <td>{h.actor ?? "-"}</td>
                  <td>
                    <span className={h.postHidden ? styles.badgeHidden : styles.badgeVisible}>
                      {h.postHidden ? "숨김" : "게시 중"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function AdminReportsPage(props: PageProps<"/admin/reports">) {
  return (
    <main className={styles.main}>
      <h1>관리자 · 신고 관리</h1>
      <AdminNav current="reports" />
      <p className={styles.lead}>신고를 확인하고 글을 숨기며 처리 완료하거나, 반려할 수 있어요.</p>
      <Suspense fallback={<p className={styles.lead}>불러오는 중…</p>}>
        <Reports searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
