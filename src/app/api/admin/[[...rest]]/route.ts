import { adminGuard } from "@/lib/admin";
import { createRequestLogger } from "@/lib/logger.server";

// /api/admin 아래 없는 주소도 관리자가 아니면 403으로 막는다. (관리자에게는 404)
async function handle(request: Request) {
  const log = await createRequestLogger({ path: new URL(request.url).pathname });
  const forbidden = adminGuard(log, request.method);
  if (forbidden) return forbidden;
  log.warn("admin.request.reject", { reason: "not_found", method: request.method });
  return Response.json({ error: "없는 주소예요." }, { status: 404 });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
