"use client";

import { useActionState } from "react";
import PasswordInput from "@/components/PasswordInput";
import SubmitButton from "@/components/SubmitButton";
import styles from "@/components/form.module.css";
import { initialFormState } from "@/lib/form-state";
import { login } from "./actions";

export default function LoginForm() {
  const [state, action] = useActionState(login, initialFormState);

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
