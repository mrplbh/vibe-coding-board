"use client";

import { deletePost } from "@/app/actions";
import { clientLog } from "@/lib/logger.client";
import styles from "./post-actions.module.css";

// 실수로 지우지 않도록 한 번 더 묻는다.
export default function DeletePostButton({ postId }: { postId: number }) {
  return (
    <form
      action={deletePost}
      onSubmit={(event) => {
        if (!window.confirm("이 글을 삭제할까요? 목록에서 사라지며, 관리자만 되살릴 수 있어요.")) {
          event.preventDefault();
          return;
        }
        clientLog.info("post.delete.submit", { postId });
      }}
    >
      <input type="hidden" name="postId" value={postId} />
      <button type="submit" className={`${styles.action} ${styles.danger}`}>
        삭제
      </button>
    </form>
  );
}
