import { NextResponse, type NextRequest } from "next/server";
import { ensureMember, nicknameFromEmail } from "@/lib/auth";
import { maskEmail } from "@/lib/log-format";
import { createRequestLogger } from "@/lib/logger.server";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

// 가입 확인 메일의 링크를 누르면 이 주소로 돌아온다.
export async function GET(request: NextRequest) {
  const log = await createRequestLogger({ path: "/auth/callback", member: null });
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (!code) {
    log.warn("auth.callback.reject", { reason: "missing_code" });
    return NextResponse.redirect(`${origin}/login`);
  }
  if (!getSupabaseEnv()) {
    log.error("auth.callback", new Error("Supabase env missing"), { reason: "config_missing" });
    return NextResponse.redirect(`${origin}/login`);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    const email = data.user?.email?.toLowerCase();
    if (error || !email) {
      log.warn("auth.callback.reject", { reason: error?.code ?? "no_email" });
      return NextResponse.redirect(`${origin}/login`);
    }
    const metaNickname = data.user?.user_metadata?.nickname;
    const memberId = await ensureMember(
      email,
      typeof metaNickname === "string" && metaNickname ? metaNickname : nicknameFromEmail(email),
    );
    log.setActor(memberId);
    log.info("auth.callback", { email: maskEmail(email) });
    return NextResponse.redirect(`${origin}/`);
  } catch (error) {
    log.error("auth.callback", error);
    return NextResponse.redirect(`${origin}/login`);
  }
}
