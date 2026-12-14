"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ensureMember } from "@/lib/auth";
import { text, type FormState } from "@/lib/form-state";
import { maskEmail } from "@/lib/log-format";
import { createRequestLogger, logActionError } from "@/lib/logger.server";
import { createSupabaseServerClient, getSupabaseEnv } from "@/lib/supabase/server";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/signup", member: null });
  const email = text(formData, "email").toLowerCase();
  const password = text(formData, "password");
  const nickname = text(formData, "nickname");
  const values = { email, nickname };
  const masked = maskEmail(email);
  const reject = (reason: string, message: string) => {
    log.warn("auth.signup.reject", { reason, email: masked, nicknameLength: nickname.length });
    return { error: message, values };
  };

  if (!EMAIL.test(email)) return reject("invalid_email", "이메일 형식을 확인해 주세요.");
  if (password.length < 6) return reject("invalid_password", "비밀번호는 6자 이상이어야 해요.");
  if (nickname.length < 2 || nickname.length > 20) return reject("invalid_nickname", "닉네임은 2~20자로 입력해 주세요.");
  if (!getSupabaseEnv()) {
    log.error("auth.signup", new Error("Supabase env missing"), { reason: "config_missing" });
    return { error: "로그인 설정(.env.local의 Supabase 키)이 아직 비어 있어요.", values };
  }

  let hasSession = false;
  try {
    const origin = (await headers()).get("origin") ?? "http://localhost:3200";
    const supabase = await createSupabaseServerClient();
    log.debug("auth.signup.request", { email: masked });
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { nickname },
        emailRedirectTo: `${origin}/auth/callback`,
      },
    });

    if (error) {
      if (error.code === "user_already_exists") return reject("duplicate_email", "이미 가입된 이메일이에요.");
      if (error.code === "weak_password") return reject("weak_password", "비밀번호가 너무 쉬워요. 더 길게 만들어 주세요.");
      if (error.code === "over_email_send_rate_limit") {
        return reject("rate_limited", "확인 메일을 너무 자주 보냈어요. 잠시 뒤 다시 시도해 주세요.");
      }
      log.error("auth.signup", error, { email: masked, code: error.code ?? null });
      return { error: log.userMessage("회원가입에 실패했어요."), values };
    }

    // 게시판 회원 목록에도 등록한다.
    const memberId = await ensureMember(email, nickname);
    log.setActor(memberId);
    hasSession = Boolean(data.session);
    log.info("auth.signup", { email: masked, needsEmailConfirm: !hasSession });
  } catch (error) {
    return { error: logActionError(log, "auth.signup", error, { email: masked }), values };
  }

  // 이메일 확인이 꺼져 있으면 바로 로그인 상태가 된다.
  if (hasSession) {
    revalidatePath("/", "layout");
    redirect("/");
  }

  return {
    message: "가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.",
  };
}
