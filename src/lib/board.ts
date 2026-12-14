import "server-only";
import type { Prisma } from "@prisma/client";
import { getPrisma } from "./prisma";
import { isCategory, type ListQuery, type Sort } from "./list-query";

const author = { select: { nickname: true, role: true } } as const;

export const TITLE_MAX = 100;
export const CONTENT_MAX = 5000;

// 같은 값이면 나중에 쓴 글(id 큰 것)이 위로 오도록 id를 마지막 기준으로 둔다.
const ORDER_BY: Record<Sort, Prisma.PostOrderByWithRelationInput[]> = {
  latest: [{ createdAt: "desc" }, { id: "desc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  comments: [{ comments: { _count: "desc" } }, { createdAt: "desc" }, { id: "desc" }],
  likes: [{ likeCount: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  title: [{ title: "asc" }, { id: "desc" }],
};

// memberId를 주면 그 회원이 각 글에 좋아요를 눌렀는지(likedByMe)도 함께 알려 준다.
export async function getBoard(query: ListQuery, memberId?: number) {
  const prisma = getPrisma();

  // 삭제(숨김)된 글은 빼고, 검색어는 제목·내용에서 대소문자 구분 없이 찾는다.
  const where: Prisma.PostWhereInput = {
    deletedAt: null,
    ...(query.category && { category: query.category }),
    ...(query.q && {
      OR: [
        { title: { contains: query.q, mode: "insensitive" } },
        { content: { contains: query.q, mode: "insensitive" } },
      ],
    }),
  };

  // 현재 페이지 목록과 같은 조건의 전체 개수를 동시에 조회한다.
  const [memberCount, postCount, commentCount, posts, total] = await Promise.all([
    prisma.member.count(),
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.comment.count({ where: { post: { deletedAt: null } } }),
    prisma.post.findMany({
      where,
      orderBy: ORDER_BY[query.sort],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        member: author,
        comments: { orderBy: { id: "asc" }, include: { member: author } },
        // 내가 누른 좋아요만 가져온다. (있으면 1건, 비로그인이면 0번 회원이라 항상 0건)
        likes: { where: { memberId: BigInt(memberId ?? 0) }, select: { id: true } },
        attachments: { orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] },
        // 내가 이 글을 이미 신고했는지 (있으면 1건)
        reports: { where: { reporterId: BigInt(memberId ?? 0), deletedAt: null }, select: { id: true } },
      },
    }),
    prisma.post.count({ where }),
  ]);

  return {
    memberCount,
    postCount,
    commentCount,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    // bigint id는 화면에 그대로 넘길 수 없어서 number로 바꾼다.
    posts: posts.map((post) => ({
      id: Number(post.id),
      memberId: Number(post.memberId),
      title: post.title,
      content: post.content,
      category: post.category,
      likeCount: post.likeCount,
      likedByMe: post.likes.length > 0,
      reportedByMe: post.reports.length > 0,
      images: post.attachments.filter((a) => a.kind === "image").map(toAttachmentView),
      files: post.attachments.filter((a) => a.kind === "file").map(toAttachmentView),
      createdAt: post.createdAt,
      isEdited: post.updatedAt.getTime() - post.createdAt.getTime() > 1000,
      nickname: post.member.nickname,
      isAdmin: post.member.role === "admin",
      comments: post.comments.map((comment) => ({
        id: Number(comment.id),
        memberId: Number(comment.memberId),
        content: comment.content,
        createdAt: comment.createdAt,
        nickname: comment.member.nickname,
        isAdmin: comment.member.role === "admin",
      })),
    })),
  };
}

type AttachmentRow = { id: bigint; kind: string; url: string; pathname: string; fileName: string; contentType: string; size: number };

function toAttachmentView(a: AttachmentRow) {
  return {
    id: Number(a.id),
    kind: a.kind as "image" | "file",
    url: a.url,
    pathname: a.pathname,
    fileName: a.fileName,
    contentType: a.contentType,
    size: a.size,
  };
}

// 수정 화면에 필요한 필드만 돌려준다. 없거나 삭제된 글이면 null.
export async function getPostForEdit(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const post = await getPrisma().post.findFirst({
    where: { id: BigInt(id), deletedAt: null },
    select: {
      id: true,
      memberId: true,
      title: true,
      content: true,
      category: true,
      attachments: { orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] },
    },
  });
  if (!post) return null;
  return {
    id: Number(post.id),
    memberId: Number(post.memberId),
    title: post.title,
    content: post.content,
    category: post.category,
    attachments: post.attachments.map(toAttachmentView),
  };
}

// 분류·제목·내용 검사. 문제가 있으면 { code(로그용 reason), message(화면 문구) }, 없으면 null.
// 공지는 관리자만 쓸 수 있다.
export function validatePost(category: string, title: string, content: string, isAdmin: boolean) {
  if (!isCategory(category)) return { code: "invalid_category", message: "분류를 선택해 주세요." };
  if (category === "notice" && !isAdmin) return { code: "notice_admin_only", message: "공지는 관리자만 쓸 수 있어요." };
  if (!title) return { code: "title_empty", message: "제목을 입력해 주세요." };
  if (title.length > TITLE_MAX) return { code: "title_too_long", message: `제목은 ${TITLE_MAX}자 이하로 입력해 주세요.` };
  if (!content) return { code: "content_empty", message: "내용을 입력해 주세요." };
  if (content.length > CONTENT_MAX) {
    return { code: "content_too_long", message: `내용은 ${CONTENT_MAX}자 이하로 입력해 주세요.` };
  }
  return null;
}
