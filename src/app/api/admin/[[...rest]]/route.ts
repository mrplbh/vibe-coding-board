import { forbidUnlessAdmin } from "@/lib/admin";

// /api/admin 아래 없는 주소도 관리자가 아니면 403으로 막는다. (관리자에게는 404)
async function handle() {
  const forbidden = await forbidUnlessAdmin();
  if (forbidden) return forbidden;
  return Response.json({ error: "없는 주소예요." }, { status: 404 });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
