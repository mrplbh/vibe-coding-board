import "server-only";
import { createClient } from "@supabase/supabase-js";

// 관리자 권한(Supabase secret key) 클라이언트. 인증코드를 확인한 뒤 계정을 만들거나 비밀번호를 바꿀 때만 쓴다.
// 이 키는 서버에서만 쓰고, 화면·로그에 절대 내보내지 않는다.
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !key) {
    throw new Error("관리자 키가 비어 있습니다. .env.local의 SUPABASE_SECRET_KEY를 채우고 서버를 재시작하세요.");
  }
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
