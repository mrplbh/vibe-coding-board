"use server";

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
import { getSupabaseAdmin } from "@/lib/supabase/admin";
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

// 비밀번호 재설정은 3단계다. 1) 이메일로 인증코드 받기 2) 코드 확인 3) 새 비밀번호 정하기

// 가입 여부를 알려 주지 않도록, 없는 이메일이어도 같은 문구를 보여 준다(로그에는 실제 이유를 남김).
const SENT_MESSAGE = "가입된 이메일이면 인증코드를 보냈어요. 메일함을 확인해 주세요.";

export async function sendResetCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/forgot-password", member: null });
  const email = normalizeEmail(text(formData, "email"));
  const values = { email };
  const masked = maskEmail(email);

  if (!isValidEmail(email)) {
    log.warn("auth.code.send.reject", { purpose: "reset", reason: "invalid_email", email: masked });
    return { error: sendFailMessage("invalid_email"), values };
  }
  if (!getMailEnv()) {
    log.error("auth.code.send", new Error("Gmail env missing"), { purpose: "reset", reason: "config_missing" });
    return { error: "메일 발송 설정(.env.local의 GMAIL_USER, GMAIL_APP_PASSWORD)이 비어 있어요.", values };
  }

  try {
    if (!(await findAuthUserId(email))) {
      log.warn("auth.code.send.reject", { purpose: "reset", reason: "unknown_email", email: masked });
      return { message: SENT_MESSAGE, values, done: true };
    }
    const result = await requestCode(store, {
      email,
      purpose: "reset",
      now: new Date(),
      send: (code) => sendCodeEmail(email, "reset", code, log),
    });
    if (!result.ok) {
      log.warn("auth.code.send.reject", { purpose: "reset", reason: result.reason, email: masked });
      return { error: sendFailMessage(result.reason), values };
    }
    log.info("auth.code.send", { purpose: "reset", email: masked, verificationId: result.id });
    return { message: SENT_MESSAGE, values, done: true };
  } catch (error) {
    return { error: logActionError(log, "auth.code.send", error, { purpose: "reset", email: masked }), values };
  }
}

export async function verifyResetCode(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/forgot-password", member: null });
  const email = normalizeEmail(text(formData, "email"));
  const code = text(formData, "code");
  const values = { email };
  const masked = maskEmail(email);

  try {
    const result = await verifyCode(store, { email, purpose: "reset", code, now: new Date() });
    if (!result.ok) {
      log.warn("auth.code.verify.reject", { purpose: "reset", reason: result.reason, email: masked, codeLength: code.length });
      return { error: verifyFailMessage(result.reason), values };
    }
    await setVerifiedCookie("reset", result.id, result.token);
    log.info("auth.code.verify", { purpose: "reset", email: masked, verificationId: result.id });
    return { message: "이메일 인증을 마쳤어요. 새 비밀번호를 정해 주세요.", values, done: true };
  } catch (error) {
    return { error: logActionError(log, "auth.code.verify", error, { purpose: "reset", email: masked }), values };
  }
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const log = await createRequestLogger({ path: "/forgot-password", member: null });
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("passwordConfirm") ?? "");

  let email = "";
  try {
    const cookie = await readVerifiedCookie("reset");
    const verified = cookie
      ? await checkVerified(store, { ...cookie, purpose: "reset", now: new Date() })
      : ({ ok: false, reason: "not_verified" } as const);
    if (!verified.ok) {
      log.warn("auth.password.reset.reject", { reason: `verification_${verified.reason}` });
      return { error: verifyFailMessage(verified.reason) };
    }
    email = verified.email;
    const masked = maskEmail(email);

    const problem = checkPassword(password, confirm);
    if (problem) {
      log.warn("auth.password.reset.reject", { reason: problem.code, email: masked });
      return { error: problem.message };
    }

    const userId = await findAuthUserId(email);
    if (!userId) {
      log.warn("auth.password.reset.reject", { reason: "unknown_email", email: masked });
      return { error: verifyFailMessage("not_verified") };
    }

    log.debug("auth.password.reset.request", { email: masked });
    const { error } = await getSupabaseAdmin().auth.admin.updateUserById(userId, { password });
    if (error) {
      if (error.code === "weak_password" || error.code === "same_password") {
        log.warn("auth.password.reset.reject", { reason: error.code, email: masked });
        return {
          error:
            error.code === "same_password"
              ? "이전과 다른 비밀번호를 정해 주세요."
              : "비밀번호가 너무 쉬워요. 더 길게 만들어 주세요.",
        };
      }
      throw error;
    }

    await store.consume(cookie!.id, new Date());
    await clearVerifiedCookie("reset");
    log.info("auth.password.reset", { email: masked });
    return { message: "비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.", done: true };
  } catch (error) {
    return { error: logActionError(log, "auth.password.reset", error, { email: maskEmail(email) }) };
  }
}
