"use client";

import Link from "next/link";
import { useActionState } from "react";
import SubmitButton from "./SubmitButton";
import styles from "./form.module.css";
import { initialFormState, type FormState } from "@/lib/form-state";
import { CATEGORIES } from "@/lib/list-query";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  pendingLabel: string;
  isAdmin: boolean;
  defaultCategory?: string;
  defaultTitle?: string;
  defaultContent?: string;
};

// 글쓰기와 글 수정에서 함께 쓰는 입력 폼
export default function PostForm({
  action,
  submitLabel,
  pendingLabel,
  isAdmin,
  defaultCategory = "free",
  defaultTitle = "",
  defaultContent = "",
}: Props) {
  const [state, formAction] = useActionState(action, initialFormState);
  const category = state.values?.category ?? defaultCategory;
  // 공지는 관리자만 고를 수 있다. (이미 공지인 글은 그대로 보여 준다)
  const options = CATEGORIES.filter((c) => c.value !== "notice" || isAdmin || category === "notice");

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <label className={styles.field}>
        분류
        <select name="category" defaultValue={category} key={category} required>
          {options.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </label>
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
