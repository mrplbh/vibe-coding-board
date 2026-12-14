import type { NextRequest } from "next/server";
import { adminGuard, adminMethodNotAllowed, getAdminPosts } from "@/lib/admin";
import { parseAdminQuery } from "@/lib/admin-query";
import { createRequestLogger } from "@/lib/logger.server";

// GET /api/admin/posts?q=&status=all|visible|hidden&page=1&page_size=10
export async function GET(request: NextRequest) {
  const log = await createRequestLogger({ path: "/api/admin/posts" });
  const forbidden = adminGuard(log, "GET");
  if (forbidden) return forbidden;

  const query = parseAdminQuery(Object.fromEntries(request.nextUrl.searchParams));
  const filter = { qLength: query.q.length, status: query.status, page: query.page, pageSize: query.pageSize };
  try {
    const result = await getAdminPosts(query);
    log.debug("admin.post.list", { ...filter, total: result.total, count: result.posts.length });
    return Response.json({ query, ...result });
  } catch (error) {
    log.error("admin.post.list", error, filter);
    return Response.json({ error: "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", requestId: log.requestId }, { status: 500 });
  }
}

export { adminMethodNotAllowed as POST, adminMethodNotAllowed as PUT, adminMethodNotAllowed as PATCH, adminMethodNotAllowed as DELETE };
