"use client";

import Link from "next/link";
import { useActionState } from "react";
import EmailCodeSteps from "@/components/EmailCodeSteps";
import PasswordInput from "@/components/PasswordInput";
import SubmitButton from "@/components/SubmitButton";
import styles from "@/components/form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import { resetPassword, sendResetCode, verifyResetCode } from "./actions";

// 3단계: 새 비밀번호 정하기
function NewPasswordStep({ email }: { email: string }) {
  const [state, action] = useActionState(async (prev: FormState, formData: FormData) => {
    clientLog.info("auth.password.reset.submit");
    const result = await resetPassword(prev, formData);
    if (result.error) clientLog.warn("auth.password.reset.fail", { message: result.error });
    return result;
  }, initialFormState);

  if (state.done) {
    return (
      <div className={styles.form}>
        <p className={styles.message} role="status">{state.message}</p>
        <Link href="/login" className={styles.primary}>로그인하러 가기</Link>
      </div>
    );
  }

  return (
    <form action={action} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <div className={styles.field}>
        이메일 (인증 완료)
        <span className={styles.readonly}>{email}</span>
      </div>
      <label className={styles.field}>
        새 비밀번호
        <PasswordInput name="password" autoComplete="new-password" minLength={6} required />
        <span className={styles.hint}>6자 이상</span>
      </label>
      <label className={styles.field}>
        새 비밀번호 확인
        <PasswordInput name="passwordConfirm" autoComplete="new-password" minLength={6} required />
      </label>
      <SubmitButton pendingText="바꾸는 중…">비밀번호 바꾸기</SubmitButton>
    </form>
  );
}

export default function ForgotPasswordForm() {
  return (
    <EmailCodeSteps purpose="reset" sendAction={sendResetCode} verifyAction={verifyResetCode}>
      {(email) => <NewPasswordStep email={email} />}
    </EmailCodeSteps>
  );
}
