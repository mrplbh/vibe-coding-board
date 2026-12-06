import { NextResponse, type NextRequest } from "next/server";
import { ensureMember, nicknameFromEmail } from "@/lib/auth";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

// 가입 확인 메일의 링크를 누르면 이 주소로 돌아온다.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code && getSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    const email = data.user?.email?.toLowerCase();

    if (!error && email) {
      const metaNickname = data.user?.user_metadata?.nickname;
      await ensureMember(
        email,
        typeof metaNickname === "string" && metaNickname ? metaNickname : nicknameFromEmail(email),
      );
      return NextResponse.redirect(`${origin}/`);
    }
  }

  return NextResponse.redirect(`${origin}/login`);
}
