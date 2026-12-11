"use client";

import { useActionState } from "react";
import { createComment } from "@/app/comments/actions";
import { initialFormState } from "@/lib/form-state";
import SubmitButton from "./SubmitButton";
import styles from "./comments.module.css";

// 글 아래 댓글 입력창. 등록에 성공하면 입력창이 비워진다.
export default function CommentForm({ postId }: { postId: number }) {
  const [state, formAction] = useActionState(createComment.bind(null, postId), initialFormState);

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <textarea
        name="content"
        maxLength={500}
        rows={2}
        placeholder="댓글을 입력하세요 (500자 이내)"
        aria-label="댓글 내용"
        defaultValue={state.values?.content ?? ""}
        required
      />
      <div className={styles.formActions}>
        <SubmitButton pendingText="등록 중…">댓글 등록</SubmitButton>
      </div>
    </form>
  );
}
