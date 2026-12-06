import "server-only";
import { connection } from "next/server";
import { getPrisma } from "./prisma";
import { createSupabaseServerClient, getSupabaseEnv } from "./supabase/server";

export type CurrentMember = {
  id: number;
  nickname: string;
  isAdmin: boolean;
};

// 로그인한 Supabase 사용자를 게시판 회원(members)과 이메일로 연결해 돌려준다.
// 로그인하지 않았거나 로그인 설정이 비어 있으면 null.
export async function getCurrentMember(): Promise<CurrentMember | null> {
  // 로그인 상태는 접속할 때마다 확인한다. (빌드 때 결과가 굳지 않도록)
  await connection();
  if (!getSupabaseEnv()) return null;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims.email === "string" ? data.claims.email : null;
  if (!email) return null;

  const member = await getPrisma().member.findUnique({ where: { email } });
  if (!member) return null;

  return {
    id: Number(member.id),
    nickname: member.nickname,
    isAdmin: member.role === "admin",
  };
}

// 회원가입·로그인 직후 members 표에 회원이 없으면 만든다. 기존 회원 정보는 바꾸지 않는다.
export async function ensureMember(email: string, nickname: string) {
  await getPrisma().member.upsert({
    where: { email },
    update: {},
    create: { email, nickname },
  });
}

export function nicknameFromEmail(email: string) {
  return email.split("@")[0].slice(0, 20) || "회원";
}
