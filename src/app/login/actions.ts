"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ensureMember, nicknameFromEmail } from "@/lib/auth";
import { text, type FormState } from "@/lib/form-state";
import { maskEmail } from "@/lib/log-format";
import { createRequestLogger, logActionError } from "@/lib/logger.server";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  // 로그인 전이므로 회원 조회를 건너뛴다(성공하면 setActor로 채운다).
  const log = await createRequestLogger({ path: "/login", member: null });
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");
  const values = { email };
  const masked = maskEmail(email);

  if (!email || !password) {
    log.warn("auth.login.reject", { reason: "missing_field", email: masked });
    return { error: "이메일과 비밀번호를 입력해 주세요.", values };
  }
  if (!getSupabaseEnv()) {
    log.error("auth.login", new Error("Supabase env missing"), { reason: "config_missing" });
    return { error: "로그인 설정(.env.local의 Supabase 키)이 아직 비어 있어요.", values };
  }

  try {
    const supabase = await createSupabaseServerClient();
    log.debug("auth.login.request", { email: masked });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      // 화면 문구는 하나로 유지하고, 로그에는 실제 이유를 남긴다.
      if (error.code === "email_not_confirmed") {
        log.warn("auth.login.reject", { reason: "email_not_confirmed", email: masked });
        return { error: "메일함에서 가입 확인 링크를 먼저 눌러 주세요.", values };
      }
      if (error.code === "invalid_credentials") {
        log.warn("auth.login.reject", { reason: "invalid_credentials", email: masked });
        return { error: "이메일 또는 비밀번호가 올바르지 않아요.", values };
      }
      log.error("auth.login", error, { email: masked, code: error.code ?? null });
      return { error: log.userMessage("로그인에 실패했어요."), values };
    }

    // 대시보드에서 직접 만든 계정처럼 members에 없는 경우를 대비한다.
    const metaNickname = data.user.user_metadata?.nickname;
    const memberId = await ensureMember(
      email,
      typeof metaNickname === "string" && metaNickname ? metaNickname : nicknameFromEmail(email),
    );
    log.setActor(memberId);
    log.info("auth.login", { email: masked });
  } catch (error) {
    return { error: logActionError(log, "auth.login", error, { email: masked }), values };
  }

  revalidatePath("/", "layout");
  redirect("/");
}
