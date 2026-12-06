import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import DeletePostButton from "@/components/DeletePostButton";
import actionStyles from "@/components/post-actions.module.css";
import { getCurrentMember } from "@/lib/auth";
import { getBoard } from "@/lib/board";
import styles from "./page.module.css";

const koreanTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  dateStyle: "medium",
  timeStyle: "short",
});

function Author({ nickname, isAdmin }: { nickname: string; isAdmin: boolean }) {
  return (
    <span className={styles.author}>
      {nickname}
      {isAdmin && <span className={styles.badge}>관리자</span>}
    </span>
  );
}

async function Board() {
  // 빌드할 때가 아니라 사용자가 접속할 때 조회한다.
  await connection();

  let board;
  let member;
  try {
    [board, member] = await Promise.all([getBoard(), getCurrentMember()]);
  } catch (error) {
    console.error(error);
    return (
      <p className={styles.notice}>
        데이터베이스에 연결하지 못했어요. `.env.local`의 DB 주소를 확인하고 서버를 다시 켜 주세요.
      </p>
    );
  }

  return (
    <>
      <p className={styles.summary}>
        {`회원 ${board.memberCount}명 · 게시물 ${board.postCount}개 · 댓글 ${board.commentCount}개`}
      </p>
      {board.posts.length === 0 && (
        <p className={styles.notice}>아직 글이 없어요. 첫 글을 남겨 보세요!</p>
      )}
      <ul className={styles.posts}>
        {board.posts.map((post) => {
          const canEdit = !!member && (member.id === post.memberId || member.isAdmin);
          return (
            <li key={post.id}>
              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <h2>{post.title}</h2>
                  {canEdit && (
                    <div className={actionStyles.actions}>
                      <Link href={`/posts/${post.id}/edit`} className={actionStyles.action}>
                        수정
                      </Link>
                      <DeletePostButton postId={post.id} />
                    </div>
                  )}
                </div>
                <p className={styles.meta}>
                  <Author nickname={post.nickname} isAdmin={post.isAdmin} />
                  <time dateTime={post.createdAt.toISOString()}>
                    {koreanTime.format(post.createdAt)}
                  </time>
                  {post.isEdited && <span>(수정됨)</span>}
                </p>
                <p className={styles.content}>{post.content}</p>
                <h3>댓글 {post.comments.length}개</h3>
                <ul className={styles.comments}>
                  {post.comments.map((comment) => (
                    <li key={comment.id}>
                      <Author nickname={comment.nickname} isAdmin={comment.isAdmin} />
                      <span>{comment.content}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function Home() {
  return (
    <main className={styles.main}>
      <h1>전체 글</h1>
      <Suspense fallback={<p className={styles.loading}>불러오는 중…</p>}>
        <Board />
      </Suspense>
    </main>
  );
}
