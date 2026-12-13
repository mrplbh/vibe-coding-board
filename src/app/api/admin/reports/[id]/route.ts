import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adminMethodNotAllowed, forbiddenResponse, getAdmin } from "@/lib/admin";
import { handleReport } from "@/lib/reports";

// PATCH /api/admin/reports/:id  본문 { "action": "resolve" }  → 글 숨김 + 처리 완료
//                                 { "action": "dismiss" }  → 반려
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/reports/[id]">) {
  const admin = await getAdmin();
  if (!admin) return forbiddenResponse();

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  if (body?.action !== "resolve" && body?.action !== "dismiss") {
    return Response.json({ error: "action 값(resolve/dismiss)이 필요해요." }, { status: 400 });
  }

  const result = await handleReport(Number(id), body.action, admin.id);
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status });

  revalidatePath("/");
  return Response.json({ id: Number(id), status: result.reportStatus, postHidden: result.hidden });
}

export { adminMethodNotAllowed as GET, adminMethodNotAllowed as POST, adminMethodNotAllowed as PUT, adminMethodNotAllowed as DELETE };
