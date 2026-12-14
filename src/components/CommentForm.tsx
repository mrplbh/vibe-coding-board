"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createComment } from "@/app/comments/actions";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import SubmitButton from "./SubmitButton";
import formStyles from "./form.module.css";
import styles from "./comments.module.css";

const COMMENT_MAX = 1000;

// 비로그인 상태: 입력칸과 버튼을 막고 안내 문구만 보여 준다. (서버에서도 다시 막는다)
function GuestCommentForm() {
  return (
    <div className={styles.form}>
      <textarea rows={2} placeholder="로그인 후 사용 가능합니다." aria-label="댓글 내용" disabled />
      <div className={styles.formActions}>
        <Link href="/login" className={styles.loginLink}>로그인</Link>
        <button type="button" className={formStyles.primary} disabled>댓글 등록</button>
      </div>
    </div>
  );
}

// 글 아래 댓글 입력창. 등록에 성공하면 입력창이 비워진다.
export default function CommentForm({ postId, loggedIn }: { postId: number; loggedIn: boolean }) {
  if (!loggedIn) return <GuestCommentForm />;
  return <MemberCommentForm postId={postId} />;
}

function MemberCommentForm({ postId }: { postId: number }) {
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    clientLog.info("comment.create.submit", { postId });
    const result = await createComment(postId, prev, formData);
    if (result.error) clientLog.warn("comment.create.fail", { postId, message: result.error });
    return result;
  }, initialFormState);

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <p className={styles.error} role="alert">{state.error}</p>}
      <textarea
        name="content"
        maxLength={COMMENT_MAX}
        rows={2}
        placeholder={`댓글을 입력하세요 (${COMMENT_MAX.toLocaleString()}자 이내)`}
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
