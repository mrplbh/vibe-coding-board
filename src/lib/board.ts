import "server-only";
import { getPrisma } from "./prisma";

const author = { select: { nickname: true, role: true } } as const;

export const TITLE_MAX = 100;
export const CONTENT_MAX = 5000;

export async function getBoard() {
  const prisma = getPrisma();

  const [memberCount, postCount, commentCount, posts] = await Promise.all([
    prisma.member.count(),
    prisma.post.count(),
    prisma.comment.count(),
    prisma.post.findMany({
      // 생성일시 기준 최신순(내림차순). 같은 시각이면 나중에 쓴 글(id 큰 것)이 위로 온다.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        member: author,
        comments: { orderBy: { id: "asc" }, include: { member: author } },
      },
    }),
  ]);

  return {
    memberCount,
    postCount,
    commentCount,
    // bigint id는 화면에 그대로 넘길 수 없어서 number로 바꾼다.
    posts: posts.map((post) => ({
      id: Number(post.id),
      memberId: Number(post.memberId),
      title: post.title,
      content: post.content,
      createdAt: post.createdAt,
      isEdited: post.updatedAt.getTime() - post.createdAt.getTime() > 1000,
      nickname: post.member.nickname,
      isAdmin: post.member.role === "admin",
      comments: post.comments.map((comment) => ({
        id: Number(comment.id),
        content: comment.content,
        nickname: comment.member.nickname,
        isAdmin: comment.member.role === "admin",
      })),
    })),
  };
}

// 수정 화면에 필요한 필드만 돌려준다. 없으면 null.
export async function getPostForEdit(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const post = await getPrisma().post.findUnique({
    where: { id: BigInt(id) },
    select: { id: true, memberId: true, title: true, content: true },
  });
  if (!post) return null;
  return {
    id: Number(post.id),
    memberId: Number(post.memberId),
    title: post.title,
    content: post.content,
  };
}

// 제목·내용 검사. 문제가 있으면 안내 문구를, 없으면 null을 돌려준다.
export function validatePost(title: string, content: string) {
  if (!title) return "제목을 입력해 주세요.";
  if (title.length > TITLE_MAX) return `제목은 ${TITLE_MAX}자 이하로 입력해 주세요.`;
  if (!content) return "내용을 입력해 주세요.";
  if (content.length > CONTENT_MAX) return `내용은 ${CONTENT_MAX}자 이하로 입력해 주세요.`;
  return null;
}
