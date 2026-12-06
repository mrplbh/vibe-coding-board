"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ensureMember, nicknameFromEmail } from "@/lib/auth";
import { text, type FormState } from "@/lib/form-state";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");

  const values = { email };

  if (!email || !password) return { error: "이메일과 비밀번호를 입력해 주세요.", values };
  if (!getSupabaseEnv()) {
    return { error: "로그인 설정(.env.local의 Supabase 키)이 아직 비어 있어요.", values };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "메일함에서 가입 확인 링크를 먼저 눌러 주세요.", values };
    }
    if (error.code === "invalid_credentials") {
      return { error: "이메일 또는 비밀번호가 올바르지 않아요.", values };
    }
    return { error: `로그인에 실패했어요. (${error.message})`, values };
  }

  // 대시보드에서 직접 만든 계정처럼 members에 없는 경우를 대비한다.
  const metaNickname = data.user.user_metadata?.nickname;
  await ensureMember(
    email,
    typeof metaNickname === "string" && metaNickname ? metaNickname : nicknameFromEmail(email),
  );

  revalidatePath("/", "layout");
  redirect("/");
}
