"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ensureMember } from "@/lib/auth";
import { text, type FormState } from "@/lib/form-state";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");
  const nickname = text(formData, "nickname");

  const values = { email, nickname };

  if (!EMAIL.test(email)) return { error: "이메일 형식을 확인해 주세요.", values };
  if (password.length < 6) return { error: "비밀번호는 6자 이상이어야 해요.", values };
  if (nickname.length < 2 || nickname.length > 20) {
    return { error: "닉네임은 2~20자로 입력해 주세요.", values };
  }
  if (!getSupabaseEnv()) {
    return { error: "로그인 설정(.env.local의 Supabase 키)이 아직 비어 있어요.", values };
  }

  const origin = (await headers()).get("origin") ?? "http://localhost:3200";
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { nickname },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });

  if (error) {
    if (error.code === "user_already_exists") return { error: "이미 가입된 이메일이에요.", values };
    if (error.code === "weak_password") return { error: "비밀번호가 너무 쉬워요. 더 길게 만들어 주세요.", values };
    if (error.code === "over_email_send_rate_limit") {
      return { error: "확인 메일을 너무 자주 보냈어요. 잠시 뒤 다시 시도해 주세요.", values };
    }
    return { error: `회원가입에 실패했어요. (${error.message})`, values };
  }

  // 게시판 회원 목록에도 등록한다.
  await ensureMember(email, nickname);

  // 이메일 확인이 꺼져 있으면 바로 로그인 상태가 된다.
  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/");
  }

  return {
    message: "가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.",
  };
}
