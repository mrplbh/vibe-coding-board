"use client";

import { useActionState, useState, type ReactNode } from "react";
import SubmitButton from "@/components/SubmitButton";
import styles from "@/components/form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

type Props = {
  purpose: "signup" | "reset";
  sendAction: Action;
  verifyAction: Action;
  // 인증을 마친 뒤 보여 줄 마지막 단계(회원가입 정보 입력, 새 비밀번호 입력)
  children: (email: string) => ReactNode;
};

// 이메일 인증 1·2단계를 함께 쓰는 화면: 이메일로 6자리 코드 받기 → 코드 확인
export default function EmailCodeSteps({ purpose, sendAction, verifyAction, children }: Props) {
  const [step, setStep] = useState<"email" | "code" | "verified">("email");
  const [email, setEmail] = useState("");

  const [sendState, send] = useActionState(async (prev: FormState, formData: FormData) => {
    const resend = formData.get("resend") === "1";
    clientLog.info("auth.code.send.submit", { purpose, resend });
    const result = await sendAction(prev, formData);
    if (result.error) {
      clientLog.warn("auth.code.send.fail", { purpose, resend, message: result.error });
    } else if (result.done) {
      setEmail(result.values?.email ?? "");
      setStep("code");
    }
    return result;
  }, initialFormState);

  const [verifyState, verify] = useActionState(async (prev: FormState, formData: FormData) => {
    clientLog.info("auth.code.verify.submit", { purpose });
    const result = await verifyAction(prev, formData);
    if (result.error) clientLog.warn("auth.code.verify.fail", { purpose, message: result.error });
    else if (result.done) setStep("verified");
    return result;
  }, initialFormState);

  if (step === "verified") {
    return (
      <>
        {verifyState.message && <p className={styles.message} role="status">{verifyState.message}</p>}
        {children(email)}
      </>
    );
  }

  if (step === "email") {
    return (
      <form action={send} className={styles.form}>
        {sendState.error && <p className={styles.error} role="alert">{sendState.error}</p>}
        <label className={styles.field}>
          이메일
          <input name="email" type="email" autoComplete="email" defaultValue={sendState.values?.email ?? email} required />
          <span className={styles.hint}>입력한 주소로 6자리 인증코드를 보내 드려요.</span>
        </label>
        <SubmitButton pendingText="보내는 중…">인증코드 받기</SubmitButton>
      </form>
    );
  }

  return (
    <div className={styles.form}>
      {sendState.error ? (
        <p className={styles.error} role="alert">{sendState.error}</p>
      ) : (
        sendState.message && !verifyState.error && <p className={styles.message} role="status">{sendState.message}</p>
      )}
      {verifyState.error && <p className={styles.error} role="alert">{verifyState.error}</p>}

      <p className={styles.hint}>
        <strong>{email}</strong> 로 보낸 인증코드를 입력하세요. 10분 동안 쓸 수 있어요.{" "}
        <button type="button" className={styles.linkButton} onClick={() => setStep("email")}>
          이메일 바꾸기
        </button>
      </p>

      <form action={verify} className={styles.form}>
        <input type="hidden" name="email" value={email} />
        <label className={styles.field}>
          인증코드
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            placeholder="6자리 숫자"
            required
            autoFocus
          />
        </label>
        <SubmitButton pendingText="확인하는 중…">인증 확인</SubmitButton>
      </form>

      <form action={send}>
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="resend" value="1" />
        <button type="submit" className={styles.linkButton}>인증코드 다시 받기</button>
      </form>
    </div>
  );
}
