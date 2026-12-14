import Link from "next/link";
import { Suspense } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import BoardControls from "@/components/BoardControls";
import CommentForm from "@/components/CommentForm";
import CommentItem from "@/components/CommentItem";
import DeletePostButton from "@/components/DeletePostButton";
import LikeButton from "@/components/LikeButton";
import ReportButton from "@/components/ReportButton";
import likeStyles from "@/components/likes.module.css";
import commentStyles from "@/components/comments.module.css";
import attachmentStyles from "@/components/attachments.module.css";
import { formatBytes } from "@/lib/attachment-options";
import Pager from "@/components/Pager";
import controlStyles from "@/components/board-controls.module.css";
import actionStyles from "@/components/post-actions.module.css";
import styles from "@/app/page.module.css";
import { getCurrentMember } from "@/lib/auth";
import { createRequestLogger } from "@/lib/logger.server";
import { getBoard } from "@/lib/board";
import {
  DEFAULT_SORT,
  buildListHref,
  categoryLabel,
  hasConditions,
  parseListQuery,
} from "@/lib/list-query";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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

async function Board({ basePath, searchParams }: { basePath: string; searchParams: SearchParams }) {
  const query = parseListQuery(await searchParams);

  let board;
  let member;
  try {
    // 내가 누른 좋아요를 표시하려면 회원 정보가 먼저 필요하다.
    member = await getCurrentMember();
    board = await getBoard(query, member?.id);
  } catch (error) {
    // Next.js 내부 신호(미리 그리기 중단 등)는 오류가 아니므로 다시 던지고, 진짜 오류만 기록한다.
    unstable_rethrow(error);
    const log = await createRequestLogger({ path: basePath, member: null });
    log.error("post.list", error, {
      qLength: query.q.length,
      category: query.category || null,
      sort: query.sort,
      page: query.page,
    });
    return (
      <p className={styles.notice}>
        데이터베이스에 연결하지 못했어요. `.env.local`의 DB 주소를 확인하고 서버를 다시 켜 주세요.
      </p>
    );
  }

  // 글이 줄어 없는 페이지를 보고 있으면 마지막 페이지로 옮긴다.
  if (board.total > 0 && query.page > board.totalPages) {
    redirect(buildListHref(basePath, { ...query, page: board.totalPages }));
  }

  const resetHref = buildListHref(basePath, {
    q: "",
    category: "",
    sort: DEFAULT_SORT,
    page: 1,
    pageSize: query.pageSize,
  });

  return (
    <>
      <p className={styles.summary}>
        {`회원 ${board.memberCount}명 · 게시물 ${board.postCount}개 · 댓글 ${board.commentCount}개`}
      </p>
      <BoardControls basePath={basePath} query={query} />
      {board.total > 0 && (
        <p className={styles.resultInfo}>
          {`${board.total}개 중 ${query.page} / ${board.totalPages} 페이지`}
        </p>
      )}
      {board.total === 0 &&
        (hasConditions(query) ? (
          <div className={controlStyles.empty}>
            <p>조건에 맞는 글이 없어요.</p>
            <Link href={resetHref} className={controlStyles.reset}>조건 초기화</Link>
          </div>
        ) : (
          <p className={styles.notice}>아직 글이 없어요. 첫 글을 남겨 보세요!</p>
        ))}
      <ul className={styles.posts}>
        {board.posts.map((post) => {
          const canEdit = !!member && (member.id === post.memberId || member.isAdmin);
          return (
            <li key={post.id}>
              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <span
                    className={`${controlStyles.category} ${post.category === "notice" ? controlStyles.categoryNotice : ""}`}
                  >
                    {categoryLabel(post.category)}
                  </span>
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
                {post.images.length > 0 && (
                  <div className={attachmentStyles.gallery}>
                    {post.images.map((image) => (
                      <a key={image.id} href={image.url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={image.url} alt={image.fileName} loading="lazy" />
                      </a>
                    ))}
                  </div>
                )}
                {post.files.length > 0 && (
                  <ul className={attachmentStyles.downloads}>
                    {post.files.map((file) => (
                      <li key={file.id}>
                        <a href={`${file.url}?download=1`} download={file.fileName}>
                          <span aria-hidden="true">📎</span> {file.fileName}
                          <small>{formatBytes(file.size)}</small>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <div className={likeStyles.footer}>
                  <LikeButton
                    postId={post.id}
                    likeCount={post.likeCount}
                    liked={post.likedByMe}
                    loggedIn={!!member}
                  />
                  {/* 신고는 로그인한 회원이 남의 글에만 할 수 있다. */}
                  {member && member.id !== post.memberId && (
                    <ReportButton postId={post.id} reported={post.reportedByMe} />
                  )}
                </div>
                <h3>댓글 {post.comments.length}개</h3>
                <ul className={commentStyles.list}>
                  {post.comments.map((comment) => (
                    <CommentItem
                      key={comment.id}
                      comment={comment}
                      canEdit={!!member && member.id === comment.memberId}
                      canDelete={!!member && (member.id === comment.memberId || member.isAdmin)}
                    />
                  ))}
                </ul>
                <CommentForm postId={post.id} loggedIn={!!member} />
              </article>
            </li>
          );
        })}
      </ul>
      <Pager
        page={query.page}
        totalPages={board.totalPages}
        href={(page) => buildListHref(basePath, { ...query, page })}
      />
    </>
  );
}

// 게시판 목록. "/"와 "/posts"에서 함께 쓴다.
export default function BoardList({ basePath, searchParams }: { basePath: string; searchParams: SearchParams }) {
  return (
    <main className={styles.main}>
      <h1>전체 글</h1>
      <Suspense fallback={<p className={styles.loading}>불러오는 중…</p>}>
        <Board basePath={basePath} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
