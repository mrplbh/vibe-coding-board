import "server-only";
import type { Prisma } from "@prisma/client";
import { changePostVisibility } from "./moderation";
import { getPrisma } from "./prisma";
import type { ReportQuery } from "./report-options";

// /admin/reports 목록. 상태별로 조회하고 전체 개수를 함께 가져온다. 삭제된(deleted_at) 신고는 뺀다.
export async function getAdminReports(query: ReportQuery) {
  const prisma = getPrisma();
  const where: Prisma.PostReportWhereInput = {
    deletedAt: null,
    ...(query.status !== "all" && { status: query.status }),
  };

  const [reports, total, pendingCount] = await Promise.all([
    prisma.postReport.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        post: { select: { id: true, title: true, deletedAt: true, member: { select: { nickname: true } } } },
        reporter: { select: { nickname: true } },
        handler: { select: { nickname: true } },
      },
    }),
    prisma.postReport.count({ where }),
    prisma.postReport.count({ where: { deletedAt: null, status: "pending" } }),
  ]);

  return {
    total,
    pendingCount,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    reports: reports.map((r) => ({
      id: Number(r.id),
      postId: Number(r.post.id),
      postTitle: r.post.title,
      postHidden: r.post.deletedAt !== null,
      author: r.post.member.nickname,
      reporter: r.reporter.nickname,
      reason: r.reason,
      detail: r.detail,
      status: r.status,
      handler: r.handler?.nickname ?? null,
      handledAt: r.handledAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

// 숨김·복구 이력 최근 목록 (신고 처리로 숨긴 글 포함)
export async function getRecentHideHistories(limit = 30) {
  const rows = await getPrisma().postHideHistory.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: {
      post: { select: { title: true, deletedAt: true } },
      actor: { select: { nickname: true } },
    },
  });
  return rows.map((h) => ({
    id: Number(h.id),
    postId: Number(h.postId),
    postTitle: h.post.title,
    postHidden: h.post.deletedAt !== null,
    action: h.action,
    source: h.source,
    reportId: h.reportId === null ? null : Number(h.reportId),
    actor: h.actor?.nickname ?? null,
    createdAt: h.createdAt.toISOString(),
  }));
}

export type HandleAction = "resolve" | "dismiss";

// 운영자 신고 처리.
// - resolve: 글을 숨기고(이력에 report로 기록) 신고를 처리 완료로 바꾼다.
//   같은 글에 걸린 다른 대기 신고도 함께 처리 완료로 바꾼다.
// - dismiss: 신고만 반려로 바꾸고 글은 그대로 둔다.
// 이미 처리된 신고면 오류 문구를 돌려준다.
export async function handleReport(reportId: number, action: HandleAction, adminId: number) {
  if (!Number.isSafeInteger(reportId) || reportId <= 0) return { error: "잘못된 요청이에요.", status: 400 };
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const report = await tx.postReport.findFirst({
      where: { id: BigInt(reportId), deletedAt: null },
      select: { id: true, postId: true, status: true },
    });
    if (!report) return { error: "신고를 찾을 수 없어요.", status: 404 };
    if (report.status !== "pending") return { error: "이미 처리된 신고예요.", status: 409 };

    const handled = { handledBy: BigInt(adminId), handledAt: new Date() };
    if (action === "dismiss") {
      await tx.postReport.update({ where: { id: report.id }, data: { status: "dismissed", ...handled } });
      return { status: 200, reportStatus: "dismissed", hidden: false };
    }

    const hidden = await changePostVisibility(tx, {
      postId: report.postId,
      hidden: true,
      source: "report",
      actorId: adminId,
      reportId: report.id,
    });
    await tx.postReport.updateMany({
      where: { postId: report.postId, status: "pending", deletedAt: null },
      data: { status: "resolved", ...handled },
    });
    return { status: 200, reportStatus: "resolved", hidden };
  });
}
