import "server-only";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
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

// 로그인 회원을 가져오되, DB 연결 실패 같은 오류는 null(비로그인 취급)로 바꾼다.
// 단, Next.js가 화면을 미리 그리다 멈출 때 쓰는 내부 신호(connection() 중단 등)는 삼키지 않고 다시 던진다.
// 삼키면 Next.js가 렌더링을 제대로 이어가지 못하고, 서버 로그에 오류로 찍힌다.
export async function getCurrentMemberOrNull(): Promise<CurrentMember | null> {
  try {
    return await getCurrentMember();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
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
