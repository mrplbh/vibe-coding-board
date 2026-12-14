"use client";

import { useActionState, useState } from "react";
import { deleteComment, updateComment } from "@/app/comments/actions";
import { initialFormState, type FormState } from "@/lib/form-state";
import { clientLog } from "@/lib/logger.client";
import SubmitButton from "./SubmitButton";
import actionStyles from "./post-actions.module.css";
import styles from "./comments.module.css";

type Comment = {
  id: number;
  content: string;
  nickname: string;
  isAdmin: boolean;
  createdAt: Date;
};

const koreanTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "short",
  timeStyle: "short",
});

// 댓글 한 개. 수정 버튼은 작성자 본인에게만, 삭제 버튼은 작성자와 운영자에게 보인다.
export default function CommentItem({
  comment,
  canEdit,
  canDelete,
}: {
  comment: Comment;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, formAction] = useActionState(async (prev: FormState, formData: FormData) => {
    clientLog.info("comment.update.submit", { commentId: comment.id });
    const result = await updateComment(comment.id, prev, formData);
    if (result.error) clientLog.warn("comment.update.fail", { commentId: comment.id, message: result.error });
    else setEditing(false);
    return result;
  }, initialFormState);

  return (
    <li className={styles.item}>
      <div className={styles.head}>
        <span className={styles.author}>
          {comment.nickname}
          {comment.isAdmin && <span className={styles.badge}>관리자</span>}
        </span>
        <time className={styles.time} dateTime={comment.createdAt.toISOString()}>
          {koreanTime.format(comment.createdAt)}
        </time>
        {(canEdit || canDelete) && !editing && (
          <div className={actionStyles.actions}>
            {canEdit && (
              <button type="button" className={actionStyles.action} onClick={() => setEditing(true)}>
                수정
              </button>
            )}
            {canDelete && (
              <form
                action={deleteComment}
                onSubmit={(event) => {
                  if (!window.confirm("이 댓글을 삭제할까요? 되돌릴 수 없어요.")) {
                    event.preventDefault();
                    return;
                  }
                  clientLog.info("comment.delete.submit", { commentId: comment.id });
                }}
              >
                <input type="hidden" name="commentId" value={comment.id} />
                <button type="submit" className={`${actionStyles.action} ${actionStyles.danger}`}>
                  삭제
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <form action={formAction} className={styles.form}>
          {state.error && <p className={styles.error} role="alert">{state.error}</p>}
          <textarea
            name="content"
            maxLength={1000}
            rows={2}
            aria-label="댓글 수정"
            defaultValue={state.values?.content ?? comment.content}
            required
            autoFocus
          />
          <div className={styles.formActions}>
            <button type="button" className={actionStyles.action} onClick={() => setEditing(false)}>
              취소
            </button>
            <SubmitButton pendingText="저장 중…">저장</SubmitButton>
          </div>
        </form>
      ) : (
        <p className={styles.content}>{comment.content}</p>
      )}
    </li>
  );
}
