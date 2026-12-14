import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { logServer } from "@/lib/logger.server";

// 로그인(인증) 전용 Supabase 클라이언트. 데이터 조회에는 쓰지 않는다.
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

export async function createSupabaseServerClient() {
  const env = getSupabaseEnv();
  if (!env) {
    throw new Error(
      "로그인 설정이 비어 있습니다. `.env.local`의 NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 채우고 서버를 재시작하세요.",
    );
  }

  const cookieStore = await cookies();

  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy.ts가 맡으므로 정상 경로다.
          logServer({
            level: "debug",
            side: "server",
            event: "auth.cookie.skip",
            requestId: "unknown",
            actorId: null,
            path: "",
            meta: { count: cookiesToSet.length, reason: "server_component" },
          });
        }
      },
    },
  });
}
