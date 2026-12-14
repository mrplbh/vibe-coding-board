"use client";

import { useActionState } from "react";
import PasswordInput from "@/components/PasswordInput";
import SubmitButton from "@/components/SubmitButton";
import styles from "@/components/form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import { signup } from "./actions";

export default function SignupForm() {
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
      <label className={styles.field}>
        이메일
        <input name="email" type="email" autoComplete="email" defaultValue={state.values?.email} required />
      </label>
      <label className={styles.field}>
        비밀번호
        <PasswordInput name="password" autoComplete="new-password" minLength={6} required />
        <span className={styles.hint}>6자 이상</span>
      </label>
      <label className={styles.field}>
        닉네임
        <input name="nickname" type="text" minLength={2} maxLength={20} defaultValue={state.values?.nickname} required />
        <span className={styles.hint}>게시글에 보이는 이름이에요 (2~20자)</span>
      </label>
      <SubmitButton pendingText="가입하는 중…">회원가입</SubmitButton>
    </form>
  );
}
