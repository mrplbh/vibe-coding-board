import type { NextRequest } from "next/server";
import { adminMethodNotAllowed, forbidUnlessAdmin, getAdminPosts } from "@/lib/admin";
import { parseAdminQuery } from "@/lib/admin-query";

// GET /api/admin/posts?q=&status=all|visible|hidden&page=1&page_size=10
export async function GET(request: NextRequest) {
  const forbidden = await forbidUnlessAdmin();
  if (forbidden) return forbidden;

  const query = parseAdminQuery(Object.fromEntries(request.nextUrl.searchParams));
  const result = await getAdminPosts(query);
  return Response.json({ query, ...result });
}

export { adminMethodNotAllowed as POST, adminMethodNotAllowed as PUT, adminMethodNotAllowed as PATCH, adminMethodNotAllowed as DELETE };
