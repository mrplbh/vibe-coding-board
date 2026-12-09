import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import BoardControls from "@/components/BoardControls";
import DeletePostButton from "@/components/DeletePostButton";
import controlStyles from "@/components/board-controls.module.css";
import actionStyles from "@/components/post-actions.module.css";
import styles from "@/app/page.module.css";
import { getCurrentMember } from "@/lib/auth";
import { getBoard } from "@/lib/board";
import {
  DEFAULT_SORT,
  buildListHref,
  categoryLabel,
  hasConditions,
  parseListQuery,
  type ListQuery,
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

// 현재 페이지 앞뒤로 최대 2개씩 번호를 보여 준다.
function pageNumbers(page: number, totalPages: number) {
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function Pager({ basePath, query, totalPages }: { basePath: string; query: ListQuery; totalPages: number }) {
  if (totalPages <= 1) return null;
  const href = (page: number) => buildListHref(basePath, { ...query, page });
  const prev = query.page > 1;
  const next = query.page < totalPages;

  return (
    <nav aria-label="페이지">
      <ul className={controlStyles.pager}>
        <li>
          {prev ? <Link href={href(query.page - 1)}>이전</Link> : <span className={controlStyles.disabled}>이전</span>}
        </li>
        {pageNumbers(query.page, totalPages).map((n) => (
          <li key={n}>
            {n === query.page ? (
              <span aria-current="page">{n}</span>
            ) : (
              <Link href={href(n)}>{n}</Link>
            )}
          </li>
        ))}
        <li>
          {next ? <Link href={href(query.page + 1)}>다음</Link> : <span className={controlStyles.disabled}>다음</span>}
        </li>
      </ul>
    </nav>
  );
}

async function Board({ basePath, searchParams }: { basePath: string; searchParams: SearchParams }) {
  const query = parseListQuery(await searchParams);

  let board;
  let member;
  try {
    [board, member] = await Promise.all([getBoard(query), getCurrentMember()]);
  } catch (error) {
    console.error(error);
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
      <Pager basePath={basePath} query={query} totalPages={board.totalPages} />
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
