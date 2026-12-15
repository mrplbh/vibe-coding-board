"use client";

import { useActionState } from "react";
import EmailCodeSteps from "@/components/EmailCodeSteps";
import PasswordInput from "@/components/PasswordInput";
import SubmitButton from "@/components/SubmitButton";
import styles from "@/components/form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import { sendSignupCode, signup, verifySignupCode } from "./actions";

// 3단계: 인증을 마친 이메일로 닉네임·비밀번호를 정해 가입한다.
function ProfileStep({ email }: { email: string }) {
  const [state, action] = useActionState(async (prev: FormState, formData: FormData) => {
    clientLog.info("auth.signup.submit");
    const result = await signup(prev, formData);
    if (result.error) clientLog.warn("auth.signup.fail", { message: result.error });
    return result;
  }, initialFormState);

  return (
    <form action={action} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      {state.message && <p className={styles.message} role="status">{state.message}</p>}
      <div className={styles.field}>
        이메일 (인증 완료)
        <span className={styles.readonly}>{email}</span>
      </div>
      <label className={styles.field}>
        닉네임
        <input name="nickname" type="text" minLength={2} maxLength={20} defaultValue={state.values?.nickname} required />
        <span className={styles.hint}>게시글에 보이는 이름이에요 (2~20자)</span>
      </label>
      <label className={styles.field}>
        비밀번호
        <PasswordInput name="password" autoComplete="new-password" minLength={6} required />
        <span className={styles.hint}>6자 이상</span>
      </label>
      <label className={styles.field}>
        비밀번호 확인
        <PasswordInput name="passwordConfirm" autoComplete="new-password" minLength={6} required />
      </label>
      <SubmitButton pendingText="가입하는 중…">회원가입</SubmitButton>
    </form>
  );
}

export default function SignupForm() {
  return (
    <EmailCodeSteps purpose="signup" sendAction={sendSignupCode} verifyAction={verifySignupCode}>
      {(email) => <ProfileStep email={email} />}
    </EmailCodeSteps>
  );
}
