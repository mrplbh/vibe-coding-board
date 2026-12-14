"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { toggleLike } from "@/app/likes/actions";
import { clientLog } from "@/lib/logger.client";
import styles from "./likes.module.css";

type Props = {
  postId: number;
  likeCount: number;
  liked: boolean;
  loggedIn: boolean;
};

// 게시물 좋아요 버튼. 누르면 바로 화면에 반영하고(낙관적 갱신), 서버 결과로 다시 맞춘다.
export default function LikeButton({ postId, likeCount, liked, loggedIn }: Props) {
  const [pending, startTransition] = useTransition();
  const [state, setOptimistic] = useOptimistic({ liked, likeCount });

  if (!loggedIn) {
    return (
      <Link href="/login" className={styles.like} title="로그인 후 좋아요를 누를 수 있어요" aria-label={`좋아요 ${likeCount}개, 로그인 후 사용 가능`}>
        <span aria-hidden="true">♡</span> {likeCount}
      </Link>
    );
  }

  function onClick() {
    const event = state.liked ? "like.delete" : "like.create";
    clientLog.info(`${event}.click`, { postId });
    startTransition(async () => {
      setOptimistic({ liked: !state.liked, likeCount: state.likeCount + (state.liked ? -1 : 1) });
      try {
        const result = await toggleLike(postId);
        if ("error" in result) {
          clientLog.warn(`${event}.fail`, { postId, message: result.error });
          window.alert(result.error);
        }
      } catch (error) {
        clientLog.error(`${event}.fail`, error, { postId });
        window.alert("처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-pressed={state.liked}
      aria-label={state.liked ? `좋아요 취소 (현재 ${state.likeCount}개)` : `좋아요 (현재 ${state.likeCount}개)`}
      className={`${styles.like} ${state.liked ? styles.liked : ""}`}
    >
      <span aria-hidden="true">{state.liked ? "♥" : "♡"}</span> {state.likeCount}
    </button>
  );
}
