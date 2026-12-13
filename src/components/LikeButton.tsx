"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { toggleLike } from "@/app/likes/actions";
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
    startTransition(async () => {
      setOptimistic({ liked: !state.liked, likeCount: state.likeCount + (state.liked ? -1 : 1) });
      const result = await toggleLike(postId);
      if ("error" in result) window.alert(result.error);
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
