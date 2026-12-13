import type { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { adminMethodNotAllowed, forbiddenResponse, getAdmin, setPostHidden } from "@/lib/admin";

// PATCH /api/admin/posts/:id  본문 { "hidden": true }  → 숨김(Soft Delete), false → 되살리기
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/posts/[id]">) {
  const admin = await getAdmin();
  if (!admin) return forbiddenResponse();

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  if (typeof body?.hidden !== "boolean") {
    return Response.json({ error: "hidden 값(true/false)이 필요해요." }, { status: 400 });
  }

  const found = await setPostHidden(Number(id), body.hidden, admin.id);
  if (!found) return Response.json({ error: "글을 찾을 수 없어요." }, { status: 404 });

  revalidatePath("/");
  return Response.json({ id: Number(id), hidden: body.hidden });
}

export { adminMethodNotAllowed as GET, adminMethodNotAllowed as POST, adminMethodNotAllowed as PUT, adminMethodNotAllowed as DELETE };
