"use client";

import Link from "next/link";
import { useActionState } from "react";
import SubmitButton from "./SubmitButton";
import styles from "./form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  pendingLabel: string;
  defaultTitle?: string;
  defaultContent?: string;
};

// 글쓰기와 글 수정에서 함께 쓰는 입력 폼
export default function PostForm({
  action,
  submitLabel,
  pendingLabel,
  defaultTitle = "",
  defaultContent = "",
}: Props) {
  const [state, formAction] = useActionState(action, initialFormState);

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <label className={styles.field}>
        제목
        <input name="title" type="text" maxLength={100} defaultValue={state.values?.title ?? defaultTitle} required />
      </label>
      <label className={styles.field}>
        내용
        <textarea name="content" maxLength={5000} defaultValue={state.values?.content ?? defaultContent} required />
      </label>
      <div className={styles.actions}>
        <Link href="/" className={styles.secondary}>취소</Link>
        <SubmitButton pendingText={pendingLabel}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
