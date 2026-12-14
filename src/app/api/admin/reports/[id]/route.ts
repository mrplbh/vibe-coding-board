import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, adminMethodNotAllowed } from "@/lib/admin";
import { createRequestLogger } from "@/lib/logger.server";
import { handleReport } from "@/lib/reports";

const REASON_BY_STATUS: Record<number, string> = { 400: "invalid_id", 404: "not_found", 409: "already_handled" };

// PATCH /api/admin/reports/:id  본문 { "action": "resolve" }  → 글 숨김 + 처리 완료
//                                 { "action": "dismiss" }  → 반려
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/reports/[id]">) {
  const log = await createRequestLogger({ path: "/api/admin/reports/[id]" });
  const forbidden = adminGuard(log, "PATCH");
  if (forbidden) return forbidden;

  const { id } = await ctx.params;
  const reportId = Number(id);
  const body = await request.json().catch(() => null);
  if (body?.action !== "resolve" && body?.action !== "dismiss") {
    log.warn("admin.report.update.reject", { reason: "invalid_body", reportId: Number.isSafeInteger(reportId) ? reportId : null });
    return Response.json({ error: "action 값(resolve/dismiss)이 필요해요." }, { status: 400 });
  }
  const event = `admin.report.${body.action}`;

  try {
    log.debug(`${event}.tx`, { reportId });
    const result = await handleReport(reportId, body.action, log.actorId as number);
    if ("error" in result) {
      log.warn(`${event}.reject`, { reason: REASON_BY_STATUS[result.status] ?? "rejected", reportId: Number.isSafeInteger(reportId) ? reportId : null });
      return Response.json({ error: result.error }, { status: result.status });
    }
    log.info(event, { reportId, status: result.reportStatus, postHidden: result.hidden });
    revalidatePath("/");
    return Response.json({ id: reportId, status: result.reportStatus, postHidden: result.hidden });
  } catch (error) {
    log.error(event, error, { reportId });
    return Response.json({ error: "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", requestId: log.requestId }, { status: 500 });
  }
}

export { adminMethodNotAllowed as GET, adminMethodNotAllowed as POST, adminMethodNotAllowed as PUT, adminMethodNotAllowed as DELETE };
