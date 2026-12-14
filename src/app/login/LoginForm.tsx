"use client";

import { useActionState } from "react";
import PasswordInput from "@/components/PasswordInput";
import SubmitButton from "@/components/SubmitButton";
import styles from "@/components/form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import { login } from "./actions";

export default function LoginForm() {
  const [state, action] = useActionState(async (prev: FormState, formData: FormData) => {
    clientLog.info("auth.login.submit");
    const result = await login(prev, formData);
    if (result.error) clientLog.warn("auth.login.fail", { message: result.error });
    return result;
  }, initialFormState);

  return (
    <form action={action} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <label className={styles.field}>
        이메일
        <input name="email" type="email" autoComplete="email" defaultValue={state.values?.email} required />
      </label>
      <label className={styles.field}>
        비밀번호
        <PasswordInput name="password" autoComplete="current-password" required />
      </label>
      <SubmitButton pendingText="로그인하는 중…">로그인</SubmitButton>
    </form>
  );
}
