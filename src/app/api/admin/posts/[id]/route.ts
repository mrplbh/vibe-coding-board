import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adminGuard, adminMethodNotAllowed, setPostHidden } from "@/lib/admin";
import { createRequestLogger } from "@/lib/logger.server";

// PATCH /api/admin/posts/:id  본문 { "hidden": true }  → 숨김(Soft Delete), false → 되살리기
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/posts/[id]">) {
  const log = await createRequestLogger({ path: "/api/admin/posts/[id]" });
  const forbidden = adminGuard(log, "PATCH");
  if (forbidden) return forbidden;

  const { id } = await ctx.params;
  const postId = Number(id);
  const body = await request.json().catch(() => null);
  if (typeof body?.hidden !== "boolean") {
    log.warn("admin.post.update.reject", { reason: "invalid_body", postId: Number.isSafeInteger(postId) ? postId : null });
    return Response.json({ error: "hidden 값(true/false)이 필요해요." }, { status: 400 });
  }
  const event = body.hidden ? "admin.post.hide" : "admin.post.restore";

  try {
    const result = await setPostHidden(postId, body.hidden, log.actorId as number);
    if (!result.found) {
      log.warn(`${event}.reject`, { reason: "not_found", postId: Number.isSafeInteger(postId) ? postId : null });
      return Response.json({ error: "글을 찾을 수 없어요." }, { status: 404 });
    }
    if (!result.changed) log.warn(`${event}.reject`, { reason: "already_handled", postId });
    else log.info(event, { postId });
  } catch (error) {
    log.error(event, error, { postId });
    return Response.json({ error: "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", requestId: log.requestId }, { status: 500 });
  }

  revalidatePath("/");
  return Response.json({ id: postId, hidden: body.hidden });
}

export { adminMethodNotAllowed as GET, adminMethodNotAllowed as POST, adminMethodNotAllowed as PUT, adminMethodNotAllowed as DELETE };
