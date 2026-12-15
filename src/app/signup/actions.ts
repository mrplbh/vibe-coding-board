"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ensureMember } from "@/lib/auth";
import {
  clearVerifiedCookie,
  findAuthUserId,
  prismaVerificationStore as store,
  readVerifiedCookie,
  setVerifiedCookie,
} from "@/lib/email-verification";
import { text, type FormState } from "@/lib/form-state";
import { maskEmail } from "@/lib/log-format";
import { createRequestLogger, logActionError } from "@/lib/logger.server";
import { getMailEnv, sendCodeEmail } from "@/lib/mailer";
import { getPrisma } from "@/lib/prisma";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  checkPassword,
  checkVerified,
  isValidEmail,
  normalizeEmail,
  requestCode,
  sendFailMessage,
  verifyCode,
  verifyFailMessage,
} from "@/lib/verification-core";

// 회원가입은 3단계다. 1) 이메일로 인증코드 받기 2) 코드 확인 3) 닉네임·비밀번호 입력 후 가입

// 1단계: 인증코드 보내기
export async function sendSignupCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/signup", member: null });
  const email = normalizeEmail(text(formData, "email"));
  const values = { email };
  const masked = maskEmail(email);
  const reject = (reason: string) => {
    log.warn("auth.code.send.reject", { purpose: "signup", reason, email: masked });
    return { error: sendFailMessage(reason), values };
  };

  if (!isValidEmail(email)) return reject("invalid_email");
  if (!getMailEnv()) {
    log.error("auth.code.send", new Error("Gmail env missing"), { purpose: "signup", reason: "config_missing" });
    return { error: "메일 발송 설정(.env.local의 GMAIL_USER, GMAIL_APP_PASSWORD)이 비어 있어요.", values };
  }

  try {
    // 이미 가입된 이메일이면 코드를 보내지 않는다.
    const [member, authUserId] = await Promise.all([
      getPrisma().member.findUnique({ where: { email }, select: { id: true } }),
      findAuthUserId(email),
    ]);
    if (member || authUserId) return reject("duplicate_email");

    const result = await requestCode(store, {
      email,
      purpose: "signup",
      now: new Date(),
      send: (code) => sendCodeEmail(email, "signup", code, log),
    });
    if (!result.ok) return reject(result.reason);
    log.info("auth.code.send", { purpose: "signup", email: masked, verificationId: result.id });
    return { message: "인증코드를 보냈어요. 메일함을 확인해 주세요.", values, done: true };
  } catch (error) {
    return { error: logActionError(log, "auth.code.send", error, { purpose: "signup", email: masked }), values };
  }
}

// 2단계: 인증코드 확인
export async function verifySignupCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/signup", member: null });
  const email = normalizeEmail(text(formData, "email"));
  const code = text(formData, "code");
  const values = { email };
  const masked = maskEmail(email);

  try {
    const result = await verifyCode(store, { email, purpose: "signup", code, now: new Date() });
    if (!result.ok) {
      log.warn("auth.code.verify.reject", { purpose: "signup", reason: result.reason, email: masked, codeLength: code.length });
      return { error: verifyFailMessage(result.reason), values };
    }
    await setVerifiedCookie("signup", result.id, result.token);
    log.info("auth.code.verify", { purpose: "signup", email: masked, verificationId: result.id });
    return { message: "이메일 인증을 마쳤어요. 닉네임과 비밀번호를 정해 주세요.", values, done: true };
  } catch (error) {
    return { error: logActionError(log, "auth.code.verify", error, { purpose: "signup", email: masked }), values };
  }
}

// 3단계: 가입. 이메일은 인증을 마친 기록의 것을 쓴다(폼 값은 믿지 않음).
export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/signup", member: null });
  const nickname = text(formData, "nickname");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("passwordConfirm") ?? "");
  const values = { nickname };

  let email = "";
  try {
    const cookie = await readVerifiedCookie("signup");
    const verified = cookie
      ? await checkVerified(store, { ...cookie, purpose: "signup", now: new Date() })
      : ({ ok: false, reason: "not_verified" } as const);
    if (!verified.ok) {
      log.warn("auth.signup.reject", { reason: `verification_${verified.reason}` });
      return { error: verifyFailMessage(verified.reason), values };
    }
    email = verified.email;
    const masked = maskEmail(email);

    if (nickname.length < 2 || nickname.length > 20) {
      log.warn("auth.signup.reject", { reason: "invalid_nickname", email: masked, nicknameLength: nickname.length });
      return { error: "닉네임은 2~20자로 입력해 주세요.", values };
    }
    const problem = checkPassword(password, confirm);
    if (problem) {
      log.warn("auth.signup.reject", { reason: problem.code, email: masked });
      return { error: problem.message, values };
    }

    // 이메일은 이미 인증했으므로 확인 완료 상태로 계정을 만든다(Supabase 확인 메일을 따로 보내지 않음).
    log.debug("auth.signup.request", { email: masked });
    const { data, error } = await getSupabaseAdmin().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nickname },
    });
    if (error) {
      if (error.code === "email_exists" || error.status === 422) {
        log.warn("auth.signup.reject", { reason: "duplicate_email", email: masked });
        return { error: sendFailMessage("duplicate_email"), values };
      }
      if (error.code === "weak_password") {
        log.warn("auth.signup.reject", { reason: "weak_password", email: masked });
        return { error: "비밀번호가 너무 쉬워요. 더 길게 만들어 주세요.", values };
      }
      throw error;
    }

    const memberId = await ensureMember(email, nickname);
    log.setActor(memberId);
    await store.consume(cookie!.id, new Date());
    await clearVerifiedCookie("signup");
    log.info("auth.signup", { email: masked, authUserId: data.user?.id ?? null });

    // 바로 로그인 상태로 만든다.
    const supabase = await createSupabaseServerClient();
    const signIn = await supabase.auth.signInWithPassword({ email, password });
    if (signIn.error) {
      log.warn("auth.login.reject", { reason: "after_signup_failed", email: masked, code: signIn.error.code ?? null });
      return { message: "가입을 마쳤어요. 로그인해 주세요.", done: true };
    }
    log.info("auth.login", { email: masked, via: "signup" });
  } catch (error) {
    return { error: logActionError(log, "auth.signup", error, { email: maskEmail(email) }), values };
  }

  revalidatePath("/", "layout");
  redirect("/");
}
